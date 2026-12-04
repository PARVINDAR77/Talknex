import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { CacheService } from '../../../infrastructure/cache/cache.service';

@Injectable()
export class AdminHealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService
  ) {}

  private async probeHttp(url: string): Promise<{ status: 'operational' | 'degraded' | 'down'; latencyMs: number | null; detail: string }> {
    const start = Date.now();
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2500);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);
      const latencyMs = Date.now() - start;
      if (res.ok || res.status < 500) {
        return { status: latencyMs > 1200 ? 'degraded' : 'operational', latencyMs, detail: `HTTP ${res.status}` };
      }
      return { status: 'degraded', latencyMs, detail: `HTTP ${res.status}` };
    } catch {
      return { status: 'down', latencyMs: null, detail: 'Unreachable' };
    }
  }

  async getHealthStatus() {
    const memUsage = process.memoryUsage();

    let dbStatus: 'operational' | 'degraded' | 'down' = 'down';
    let dbLatencyMs: number | null = null;
    try {
      const start = Date.now();
      await this.prisma.$queryRaw`SELECT 1`;
      dbLatencyMs = Date.now() - start;
      dbStatus = dbLatencyMs > 1000 ? 'degraded' : 'operational';
    } catch {
      dbStatus = 'down';
    }

    const redisActive = this.cache.isRedisActive();
    let redisStatus: 'operational' | 'degraded' = redisActive ? 'operational' : 'degraded';
    let redisLatencyMs: number | null = null;
    const redisClient = this.cache.getClient();
    if (redisClient) {
      try {
        const rStart = Date.now();
        await redisClient.ping();
        redisLatencyMs = Date.now() - rStart;
      } catch {
        redisStatus = 'degraded';
      }
    }

    const voiceEngineUrl = (process.env.VOICE_ENGINE_URL || 'http://voice-engine:8081').replace(/\/$/, '');
    const livekitUrl = (process.env.LIVEKIT_HTTP_URL || process.env.LIVEKIT_URL || 'http://livekit:7880')
      .replace(/^wss?:\/\//i, 'http://')
      .replace(/\/$/, '');

    const [voiceProbe, livekitProbe, activeSipPools, recentAudit] = await Promise.all([
      this.probeHttp(`${voiceEngineUrl}/health`),
      this.probeHttp(`${livekitUrl}/`),
      this.prisma.sipTrunkPool.count({ where: { isActive: true } }),
      this.prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 8 })
    ]);

    const overallStatus =
      dbStatus === 'down'
        ? 'unhealthy'
        : dbStatus === 'operational' && redisStatus === 'operational'
        ? 'healthy'
        : 'degraded';

    return {
      status: overallStatus,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      sandboxMode: process.env.VOICE_SANDBOX_MODE === 'true',
      activeSipPools,
      services: [
        {
          id: 'api',
          name: 'Control Plane Service',
          cluster: 'Core Backend',
          status: 'operational',
          latencyMs: 1,
          detail: `Uptime ${Math.floor(process.uptime() / 60)}m · Node ${process.version}`
        },
        {
          id: 'db',
          name: 'Primary Database',
          cluster: 'Transactional & Knowledge Store',
          status: dbStatus,
          latencyMs: dbLatencyMs,
          detail: dbLatencyMs !== null ? `Query verified in ${dbLatencyMs}ms` : 'Connection failed'
        },
        {
          id: 'cache',
          name: 'Session & Queue Cache',
          cluster: 'Rate Limits & Dialer Leases',
          status: redisStatus,
          latencyMs: redisLatencyMs,
          detail: redisActive ? 'Distributed cache online' : 'Local memory fallback active'
        },
        {
          id: 'livekit',
          name: 'Live Voice Media Router',
          cluster: 'WebRTC & SIP Signaling',
          status: livekitProbe.status,
          latencyMs: livekitProbe.latencyMs,
          detail: `${livekitProbe.detail} · ${activeSipPools} active SIP pool(s)`
        },
        {
          id: 'voice-engine',
          name: 'AI Voice Agent Runtime',
          cluster: 'STT / LLM / TTS Pipeline',
          status: voiceProbe.status,
          latencyMs: voiceProbe.latencyMs,
          detail: voiceProbe.detail
        }
      ],
      system: {
        memoryRssMb: Math.round(memUsage.rss / 1024 / 1024),
        heapUsedMb: Math.round(memUsage.heapUsed / 1024 / 1024),
        heapTotalMb: Math.round(memUsage.heapTotal / 1024 / 1024),
        nodeVersion: process.version,
        platform: process.platform
      },
      recentEvents: recentAudit.map((a) => ({
        id: a.id,
        time: a.createdAt,
        node: a.entityType,
        event: a.action.replace(/_/g, ' '),
        actor: a.actorEmail || 'system'
      }))
    };
  }
}
