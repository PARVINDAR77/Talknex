import { Controller, Get, Header } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CacheService } from '../../infrastructure/cache/cache.service';
import { Public, RawResponse } from '../../common/decorators/auth.decorators';

function escapePromLabel(val: unknown): string {
  return String(val ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/"/g, '\\"');
}

@ApiTags('Health')
@Public()
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService
  ) {}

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
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      dbStatus = 'connected';
    } catch {
      dbStatus = 'degraded_or_reconnecting';
    }

    const cacheStatus = this.cache.isReady() ? 'ready' : 'degraded';

    return {
      status: 'ready',
      database: dbStatus,
      cache: cacheStatus,
      timestamp: new Date().toISOString()
    };
  }

  @Get('metrics')
  @RawResponse()
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  @ApiOperation({ summary: 'Prometheus metrics endpoint' })
  async getPrometheusMetrics(): Promise<string> {
    const prismaAny = this.prisma as any;

    const [
      calls,
      voiceAgents,
      traiBlockedCount,
      dndBlockedCount,
      dlqPendingCount,
      dlqTotalCount,
      sipPools,
      telephonyAgg
    ] = await Promise.all([
      this.prisma.callRecord
        .findMany({
          select: {
            channel: true,
            status: true,
            agentId: true,
            billedPaise: true,
            costPaise: true,
            durationSeconds: true
          }
        })
        .catch(() => []),
      prismaAny.voiceAgent
        ?.findMany?.({ select: { id: true, creditMultiplierBps: true } })
        .catch(() => []) ?? [],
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
      const labels = 'pool_id="default",pool_name="Tata Tele 30-Ch Mumbai",provider="TATATELE"';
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

    const agentMultiplierMap = new Map<string, number>();
    if (Array.isArray(voiceAgents)) {
      for (const agent of voiceAgents) {
        agentMultiplierMap.set(agent.id, Number(agent.creditMultiplierBps ?? 100));
      }
    }

    const secondsByMultiplier = new Map<string, number>([
      ['100', 0],
      ['160', 0],
      ['250', 0]
    ]);

    let totalRevenuePaise = 0n;
    let totalCostPaise = 0n;

    for (const call of calls as any[]) {
      const ch = String(call.channel || 'PSTN_SIP');
      const st = String(call.status || 'COMPLETED');
      if (st === 'IN_PROGRESS') {
        activeByChannel.set(ch, (activeByChannel.get(ch) ?? 0) + 1);
      }
      const csKey = `${ch}:${st}`;
      totalByChannelStatus.set(csKey, (totalByChannelStatus.get(csKey) ?? 0) + 1);

      totalRevenuePaise += BigInt(call.billedPaise ?? 0);
      totalCostPaise += BigInt(call.costPaise ?? 0);

      const bps = call.agentId
        ? String(agentMultiplierMap.get(call.agentId) ?? 100)
        : '100';
      const bucket = secondsByMultiplier.has(bps) ? bps : '100';
      secondsByMultiplier.set(
        bucket,
        (secondsByMultiplier.get(bucket) ?? 0) + Number(call.durationSeconds ?? 0)
      );
    }

    const callsActiveLines = Array.from(activeByChannel.entries()).map(
      ([ch, count]) => `talknex_calls_active{channel="${escapePromLabel(ch)}"} ${count}`
    );

    const callsTotalLines = Array.from(totalByChannelStatus.entries()).map(([key, count]) => {
      const [ch, st] = key.split(':');
      return `talknex_calls_total{channel="${escapePromLabel(ch)}",status="${escapePromLabel(st)}"} ${count}`;
    });

    const minutesLines = Array.from(secondsByMultiplier.entries()).map(
      ([bps, secs]) =>
        `talknex_billing_minutes_total{multiplier_bps="${escapePromLabel(bps)}"} ${Math.round(secs / 60)}`
    );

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
