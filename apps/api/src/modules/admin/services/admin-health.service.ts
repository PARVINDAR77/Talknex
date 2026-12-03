import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { CacheService } from '../../../infrastructure/cache/cache.service';

@Injectable()
export class AdminHealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService
  ) {}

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

    const overallStatus =
      dbStatus === 'operational' && redisStatus === 'operational'
        ? 'healthy'
        : dbStatus === 'down'
        ? 'unhealthy'
        : 'degraded';

    return {
      status: overallStatus,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      services: [
        {
          name: 'API Control Plane',
          status: 'operational',
          latencyMs: 0,
          version: '1.0.0'
        },
        {
          name: 'PostgreSQL Database Engine',
          status: dbStatus,
          latencyMs: dbLatencyMs
        },
        {
          name: 'Redis Cache & Rate Limiter',
          status: redisStatus,
          mode: redisActive ? 'redis' : 'bounded_lru_fallback',
          latencyMs: redisLatencyMs,
          memoryEntries: this.cache.getMemorySize()
        }
      ],
      system: {
        memoryRssMb: Math.round(memUsage.rss / 1024 / 1024),
        heapUsedMb: Math.round(memUsage.heapUsed / 1024 / 1024),
        nodeVersion: process.version,
        platform: process.platform
      }
    };
  }
}
