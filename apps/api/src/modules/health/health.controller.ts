import {
  Controller,
  Get,
  Header,
  Req,
  UnauthorizedException
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { Request } from 'express';
import * as crypto from 'node:crypto';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CacheService } from '../../infrastructure/cache/cache.service';
import {
  AuthenticatedUser,
  Public,
  RawResponse
} from '../../common/decorators/auth.decorators';
import { UserRole } from '@talknex/shared';

function escapePromLabel(val: unknown): string {
  return String(val ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/"/g, '\\"');
}

function constantTimeTokenMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

@ApiTags('Health')
@Public()
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService
  ) {}

  private assertMetricsAuthorized(req: Request): void {
    const authUser = (req as any).user as AuthenticatedUser | undefined;
    if (
      authUser &&
      (authUser.role === UserRole.SUPER_ADMIN || authUser.role === UserRole.ADMIN)
    ) {
      return;
    }

    const expectedSecret = (
      process.env.METRICS_BEARER_TOKEN ||
      process.env.INTERNAL_SERVICE_SECRET ||
      ''
    ).trim();
    const header = String(req.headers['authorization'] || '');
    const bearer = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const altHeader = String(req.headers['x-internal-service-secret'] || '').trim();
    const provided = bearer || altHeader;

    if (expectedSecret && provided && constantTimeTokenMatch(provided, expectedSecret)) {
      return;
    }

    throw new UnauthorizedException(
      'Metrics endpoint requires Super Admin session or internal service bearer token'
    );
  }

  @Get()
  @ApiOperation({ summary: 'Liveness probe' })
  @ApiResponse({ status: 200, description: 'Application is live' })
  checkLiveness() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime()
    };
  }

  @Get('ready')
  @ApiOperation({ summary: 'Readiness probe' })
  @ApiResponse({ status: 200, description: 'Services are ready' })
  async checkReadiness() {
    let dbStatus = 'disconnected';
    let dbLatencyMs: number | null = null;
    try {
      const start = Date.now();
      await this.prisma.$queryRaw`SELECT 1`;
      dbLatencyMs = Date.now() - start;
      dbStatus = 'connected';
    } catch {
      dbStatus = 'degraded_or_reconnecting';
    }

    const cacheStatus = this.cache.isReady() ? 'ready' : 'degraded';

    return {
      status: dbStatus === 'connected' ? 'ready' : 'degraded',
      database: dbStatus,
      databaseLatencyMs: dbLatencyMs,
      cache: cacheStatus,
      timestamp: new Date().toISOString()
    };
  }

  @Get('metrics')
  @RawResponse()
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  @ApiOperation({ summary: 'Prometheus metrics endpoint (Internal / Admin only)' })
  async getPrometheusMetrics(@Req() req: Request): Promise<string> {
    this.assertMetricsAuthorized(req);
    const prismaAny = this.prisma as any;

    const hasGroupBy = typeof prismaAny.callRecord?.groupBy === 'function';

    const [
      callGroups,
      callAgg,
      traiBlockedCount,
      dndBlockedCount,
      dlqPendingCount,
      dlqTotalCount,
      sipPools,
      telephonyAgg
    ] = await Promise.all([
      hasGroupBy
        ? prismaAny.callRecord
            .groupBy({
              by: ['channel', 'status'],
              _count: { id: true },
              _sum: { durationSeconds: true }
            })
            .catch(() => [])
        : this.prisma.callRecord
            .findMany({
              take: 5000,
              select: {
                channel: true,
                status: true,
                durationSeconds: true,
                billedPaise: true,
                costPaise: true
              }
            })
            .catch(() => []),
      this.prisma.callRecord
        .aggregate({
          _sum: { billedPaise: true, costPaise: true, durationSeconds: true }
        })
        .catch(() => ({ _sum: { billedPaise: 0n, costPaise: 0n, durationSeconds: 0 } })),
      prismaAny.auditLog
        ?.count?.({ where: { action: 'TRAI_WINDOW_BLOCKED' } })
        .catch(() => 0) ?? 0,
      prismaAny.campaignLead
        ?.count?.({ where: { isDndBlocked: true } })
        .catch(() => 0) ?? 0,
      prismaAny.webhookDelivery
        ?.count?.({ where: { status: { in: ['PENDING', 'RETRYING'] } } })
        .catch(() => 0) ?? 0,
      prismaAny.webhookDelivery
        ?.count?.({ where: { status: 'DLQ' } })
        .catch(() => 0) ?? 0,
      prismaAny.sipTrunkPool
        ?.findMany?.({ where: { isActive: true } })
        .catch(() => []) ?? [],
      this.prisma.telephonyProvider
        .aggregate({
          _sum: { activeChannels: true, concurrencyLimit: true },
          where: { isActive: true }
        })
        .catch(() => ({ _sum: { activeChannels: 0, concurrencyLimit: 0 } }))
    ]);

    const redisClient = this.cache.getClient();
    const sipActiveLines: string[] = [];
    const sipMaxLines: string[] = [];

    if (Array.isArray(sipPools) && sipPools.length > 0) {
      for (const pool of sipPools) {
        const poolId = escapePromLabel(pool.id);
        const poolName = escapePromLabel(pool.name || 'SipPool');
        const provider = escapePromLabel(pool.providerType || 'TATATELE');
        let activeCount = 0;
        if (redisClient) {
          try {
            const nowMs = Date.now();
            await redisClient.zremrangebyscore(`sip:pool:${pool.id}:leases`, '-inf', nowMs);
            activeCount = await redisClient.zcard(`sip:pool:${pool.id}:leases`);
          } catch {
            activeCount = 0;
          }
        }
        const labels = `pool_id="${poolId}",pool_name="${poolName}",provider="${provider}"`;
        sipActiveLines.push(`talknex_sip_trunk_active_channels{${labels}} ${activeCount}`);
        sipMaxLines.push(
          `talknex_sip_trunk_max_channels{${labels}} ${Number(pool.maxChannels ?? 0)}`
        );
      }
    } else {
      const sipActive = Number(telephonyAgg?._sum?.activeChannels ?? 0);
      const sipMax = Number(telephonyAgg?._sum?.concurrencyLimit ?? 0);
      const labels = 'pool_id="default",pool_name="Configured SIP Pool",provider="SIP"';
      sipActiveLines.push(`talknex_sip_trunk_active_channels{${labels}} ${sipActive}`);
      sipMaxLines.push(`talknex_sip_trunk_max_channels{${labels}} ${sipMax}`);
    }

    const channels = ['PSTN_SIP', 'WHATSAPP', 'WEB_WEBRTC'] as const;
    const statuses = ['COMPLETED', 'FAILED', 'BUSY', 'NO_ANSWER', 'IN_PROGRESS'] as const;

    const activeByChannel = new Map<string, number>();
    const totalByChannelStatus = new Map<string, number>();
    for (const ch of channels) {
      activeByChannel.set(ch, 0);
      for (const st of statuses) {
        totalByChannelStatus.set(`${ch}:${st}`, 0);
      }
    }

    let totalRevenuePaise = BigInt(callAgg?._sum?.billedPaise ?? 0);
    let totalCostPaise = BigInt(callAgg?._sum?.costPaise ?? 0);
    let totalSeconds = Number(callAgg?._sum?.durationSeconds ?? 0);

    if (hasGroupBy) {
      for (const g of callGroups as any[]) {
        const ch = String(g.channel || 'PSTN_SIP');
        const st = String(g.status || 'COMPLETED');
        const count = Number(g._count?.id ?? 0);
        if (st === 'IN_PROGRESS') {
          activeByChannel.set(ch, (activeByChannel.get(ch) ?? 0) + count);
        }
        totalByChannelStatus.set(`${ch}:${st}`, count);
      }
    } else {
      totalRevenuePaise = 0n;
      totalCostPaise = 0n;
      totalSeconds = 0;
      for (const call of callGroups as any[]) {
        const ch = String(call.channel || 'PSTN_SIP');
        const st = String(call.status || 'COMPLETED');
        if (st === 'IN_PROGRESS') {
          activeByChannel.set(ch, (activeByChannel.get(ch) ?? 0) + 1);
        }
        totalByChannelStatus.set(`${ch}:${st}`, (totalByChannelStatus.get(`${ch}:${st}`) ?? 0) + 1);
        totalRevenuePaise += BigInt(call.billedPaise ?? 0);
        totalCostPaise += BigInt(call.costPaise ?? 0);
        totalSeconds += Number(call.durationSeconds ?? 0);
      }
    }

    const callsActiveLines = Array.from(activeByChannel.entries()).map(
      ([ch, count]) => `talknex_calls_active{channel="${escapePromLabel(ch)}"} ${count}`
    );

    const callsTotalLines = Array.from(totalByChannelStatus.entries()).map(([key, count]) => {
      const [ch, st] = key.split(':');
      return `talknex_calls_total{channel="${escapePromLabel(ch)}",status="${escapePromLabel(st)}"} ${count}`;
    });

    const minutesLines = [
      `talknex_billing_minutes_total{scope="all"} ${Math.round(totalSeconds / 60)}`
    ];

    const lines = [
      '# HELP talknex_sip_trunk_active_channels Currently active SIP trunk channels',
      '# TYPE talknex_sip_trunk_active_channels gauge',
      ...sipActiveLines,
      '# HELP talknex_sip_trunk_max_channels Configured maximum SIP trunk channels',
      '# TYPE talknex_sip_trunk_max_channels gauge',
      ...sipMaxLines,
      '# HELP talknex_calls_active Active in-progress voice calls',
      '# TYPE talknex_calls_active gauge',
      ...callsActiveLines,
      '# HELP talknex_calls_total Total call records processed',
      '# TYPE talknex_calls_total counter',
      ...callsTotalLines,
      '# HELP talknex_trai_window_blocked_total Dialer attempts blocked by TRAI window',
      '# TYPE talknex_trai_window_blocked_total counter',
      `talknex_trai_window_blocked_total ${traiBlockedCount}`,
      '# HELP talknex_dnd_blocked_total Leads blocked by DND scrubbing',
      '# TYPE talknex_dnd_blocked_total counter',
      `talknex_dnd_blocked_total ${dndBlockedCount}`,
      '# HELP talknex_webhook_dlq_pending Pending or retrying webhook deliveries',
      '# TYPE talknex_webhook_dlq_pending gauge',
      `talknex_webhook_dlq_pending ${dlqPendingCount}`,
      '# HELP talknex_webhook_dlq_total Dead-lettered webhook deliveries',
      '# TYPE talknex_webhook_dlq_total counter',
      `talknex_webhook_dlq_total ${dlqTotalCount}`,
      '# HELP talknex_billing_revenue_paise_total Total billed call revenue in paise',
      '# TYPE talknex_billing_revenue_paise_total counter',
      `talknex_billing_revenue_paise_total ${totalRevenuePaise.toString()}`,
      '# HELP talknex_billing_estimated_cost_paise_total Total estimated call provider cost in paise',
      '# TYPE talknex_billing_estimated_cost_paise_total counter',
      `talknex_billing_estimated_cost_paise_total{component="total"} ${totalCostPaise.toString()}`,
      '# HELP talknex_billing_minutes_total Total billed call duration in minutes',
      '# TYPE talknex_billing_minutes_total counter',
      ...minutesLines
    ];

    return lines.join('\n') + '\n';
  }
}
