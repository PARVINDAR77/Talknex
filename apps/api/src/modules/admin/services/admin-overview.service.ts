import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { CacheService } from '../../../infrastructure/cache/cache.service';
import { OverviewDashboardData, paiseToInrNumber } from '@talknex/shared';

function calcTrendPercent(current: number, previous: number): number {
  if (previous <= 0) {
    return current > 0 ? 100 : 0;
  }
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

function resolveWindowMs(timeRange: string): number {
  switch (timeRange) {
    case '24 Hours':
    case 'Today':
      return 24 * 60 * 60 * 1000;
    case 'Last 7 Days':
      return 7 * 24 * 60 * 60 * 1000;
    case 'Last 90 Days':
      return 90 * 24 * 60 * 60 * 1000;
    case 'Last 30 Days':
    default:
      return 30 * 24 * 60 * 60 * 1000;
  }
}

@Injectable()
export class AdminOverviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService
  ) {}

  async invalidateOverviewCache(): Promise<void> {
    await this.cache.invalidatePattern('admin:overview:*');
  }

  private async probeDatabase(): Promise<{ ok: boolean; latencyMs: number }> {
    const start = Date.now();
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { ok: true, latencyMs: Math.max(1, Date.now() - start) };
    } catch {
      return { ok: false, latencyMs: Math.max(1, Date.now() - start) };
    }
  }

  private async probeRedis(): Promise<{ ok: boolean; latencyMs: number }> {
    const client = this.cache.getClient();
    if (!client) {
      return { ok: false, latencyMs: 0 };
    }
    const start = Date.now();
    try {
      await client.ping();
      return { ok: true, latencyMs: Math.max(1, Date.now() - start) };
    } catch {
      return { ok: false, latencyMs: Math.max(1, Date.now() - start) };
    }
  }

  private async probeVoiceEngine(): Promise<{ ok: boolean; latencyMs: number; label: string }> {
    const voiceUrl = (process.env.VOICE_ENGINE_URL || '').trim();
    if (!voiceUrl || process.env.NODE_ENV === 'test') {
      return { ok: true, latencyMs: 0, label: 'Standby / Local mode' };
    }
    const start = Date.now();
    try {
      const target = `${voiceUrl.replace(/\/$/, '')}/health`;
      const res = await fetch(target, { signal: AbortSignal.timeout(2000) });
      const latencyMs = Math.max(1, Date.now() - start);
      return {
        ok: res.ok,
        latencyMs,
        label: res.ok ? `Voice engine reachable (${latencyMs}ms)` : `HTTP ${res.status}`
      };
    } catch {
      return {
        ok: false,
        latencyMs: Math.max(1, Date.now() - start),
        label: 'Voice engine unreachable'
      };
    }
  }

  async getOverviewMetrics(
    timeRange: string = 'Last 30 Days'
  ): Promise<
    OverviewDashboardData & {
      operationalCounts: {
        activeAgents: number;
        runningCampaigns: number;
        hotLeads: number;
        pendingDemoBookings: number;
        newContactEnquiries: number;
        sipChannelsTotal: number;
        knowledgeChunks: number;
      };
    }
  > {
    const cacheKey = `admin:overview:${timeRange.toLowerCase().replace(/\s+/g, '_')}`;
    const cached = await this.cache.get<any>(cacheKey);
    if (cached) return cached;

    const windowMs = resolveWindowMs(timeRange);
    const now = Date.now();
    const currentStart = new Date(now - windowMs);
    const prevStart = new Date(now - windowMs * 2);

    const [
      orgCount,
      orgCurr,
      orgPrev,
      userCount,
      userCurr,
      userPrev,
      callCount,
      callCurrAgg,
      callPrevAgg,
      callDurationAgg,
      revenueAggregate,
      revCurrAgg,
      revPrevAgg,
      recentOrgs,
      recentAudit,
      plans,
      aiProviders,
      usageMetrics,
      activeAgents,
      runningCampaigns,
      hotLeads,
      pendingDemoBookings,
      newContactEnquiries,
      sipPools,
      knowledgeChunks,
      dbSizeBytes,
      dbProbe,
      redisProbe,
      voiceProbe
    ] = await Promise.all([
      this.prisma.organization.count(),
      this.prisma.organization.count({ where: { createdAt: { gte: currentStart } } }),
      this.prisma.organization.count({
        where: { createdAt: { gte: prevStart, lt: currentStart } }
      }),
      this.prisma.user.count(),
      this.prisma.user.count({ where: { createdAt: { gte: currentStart } } }),
      this.prisma.user.count({
        where: { createdAt: { gte: prevStart, lt: currentStart } }
      }),
      this.prisma.callRecord.count(),
      this.prisma.callRecord.aggregate({
        _count: { id: true },
        _sum: { durationSeconds: true },
        where: { createdAt: { gte: currentStart } }
      }),
      this.prisma.callRecord.aggregate({
        _count: { id: true },
        _sum: { durationSeconds: true },
        where: { createdAt: { gte: prevStart, lt: currentStart } }
      }),
      this.prisma.callRecord.aggregate({ _sum: { durationSeconds: true } }),
      this.prisma.transaction.aggregate({
        _sum: { amountPaise: true },
        where: { status: 'SUCCESS' }
      }),
      this.prisma.transaction.aggregate({
        _sum: { amountPaise: true },
        where: { status: 'SUCCESS', createdAt: { gte: currentStart } }
      }),
      this.prisma.transaction.aggregate({
        _sum: { amountPaise: true },
        where: { status: 'SUCCESS', createdAt: { gte: prevStart, lt: currentStart } }
      }),
      this.prisma.organization.findMany({
        take: 6,
        orderBy: { createdAt: 'desc' },
        include: {
          _count: { select: { members: true, callRecords: true, voiceAgents: true } },
          subscriptions: {
            take: 1,
            orderBy: { updatedAt: 'desc' },
            include: { plan: { select: { name: true } } }
          }
        }
      }),
      this.prisma.auditLog.findMany({
        take: 8,
        orderBy: { createdAt: 'desc' }
      }),
      this.prisma.pricingPlan.findMany({
        where: { isActive: true },
        orderBy: { displayOrder: 'asc' },
        include: { _count: { select: { subscriptions: true } } }
      }),
      this.prisma.aiProvider.findMany({
        where: { isActive: true },
        orderBy: [{ priority: 'asc' }, { usageSharePercent: 'desc' }],
        take: 6
      }),
      this.prisma.usageMetric.findMany({
        orderBy: { date: 'desc' },
        take: 14
      }),
      this.prisma.voiceAgent.count({ where: { isActive: true } }),
      this.prisma.campaign.count({ where: { status: 'RUNNING' } }),
      this.prisma.leadQualification.count({ where: { temperature: 'HOT' } }),
      this.prisma.demoBooking.count({ where: { status: 'CONFIRMED' } }),
      this.prisma.contactEnquiry.count({ where: { status: 'NEW' } }),
      this.prisma.sipTrunkPool.findMany({ where: { isActive: true }, select: { maxChannels: true } }),
      this.prisma.knowledgeChunk.count(),
      this.prisma
        .$queryRaw<Array<{ size_bytes: bigint | number }>>`SELECT pg_database_size(current_database()) AS size_bytes`
        .then((rows) => Number(rows?.[0]?.size_bytes ?? 0))
        .catch(() => 0),
      this.probeDatabase(),
      this.probeRedis(),
      this.probeVoiceEngine()
    ]);

    const totalRevenuePaise = BigInt(revenueAggregate._sum?.amountPaise ?? 0);
    const totalSeconds = Number(callDurationAgg._sum?.durationSeconds ?? 0);
    const totalMinutes = Math.round(totalSeconds / 60);
    const sipChannelsTotal = sipPools.reduce((sum, p) => sum + (p.maxChannels || 0), 0);

    const currCalls = Number(callCurrAgg._count?.id ?? 0);
    const prevCalls = Number(callPrevAgg._count?.id ?? 0);
    const currMins = Math.round(Number(callCurrAgg._sum?.durationSeconds ?? 0) / 60);
    const prevMins = Math.round(Number(callPrevAgg._sum?.durationSeconds ?? 0) / 60);
    const currRev = paiseToInrNumber(BigInt(revCurrAgg._sum?.amountPaise ?? 0));
    const prevRev = paiseToInrNumber(BigInt(revPrevAgg._sum?.amountPaise ?? 0));

    const planNameMap = new Map(plans.map((p) => [p.id, p.name]));
    const totalSubs = plans.reduce((acc, p) => acc + (p._count?.subscriptions ?? 0), 0);
    const planColors = ['#D94E28', '#141311', '#166534', '#B45309', '#78716C'];

    const sttMinutesTotal = usageMetrics.reduce((acc, u) => acc + (u.sttMinutes || 0), 0);
    const llmTokensTotal = usageMetrics.reduce((acc, u) => acc + BigInt(u.llmTokens ?? 0), 0n);
    const realStorageBytes = Number(dbSizeBytes ?? 0);
    const formattedStorage =
      realStorageBytes >= 1024 * 1024 * 1024
        ? `${(realStorageBytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
        : `${(realStorageBytes / (1024 * 1024)).toFixed(2)} MB`;

    const allHealthy = dbProbe.ok && redisProbe.ok && voiceProbe.ok;

    const overviewData = {
      timeRange,
      metrics: {
        totalOrganizations: orgCount,
        organizationsTrendPercent: calcTrendPercent(orgCurr, orgPrev),
        totalUsers: userCount,
        usersTrendPercent: calcTrendPercent(userCurr, userPrev),
        totalCalls: callCount,
        callsTrendPercent: calcTrendPercent(currCalls, prevCalls),
        callMinutes: totalMinutes,
        callMinutesTrendPercent: calcTrendPercent(currMins, prevMins),
        totalRevenueInr: paiseToInrNumber(totalRevenuePaise),
        revenueTrendPercent: calcTrendPercent(currRev, prevRev)
      },
      operationalCounts: {
        activeAgents,
        runningCampaigns,
        hotLeads,
        pendingDemoBookings,
        newContactEnquiries,
        sipChannelsTotal,
        knowledgeChunks
      },
      callTrend: usageMetrics
        .slice()
        .reverse()
        .map((m) => ({
          date: new Date(m.date).toISOString().slice(0, 10),
          totalCalls: m.callsCount,
          callMinutes: m.callMinutes
        })),
      subscriptionDistribution: plans.map((p, idx) => ({
        planName: p.name,
        count: p._count?.subscriptions ?? 0,
        percentage: totalSubs > 0 ? Math.round(((p._count?.subscriptions ?? 0) / totalSubs) * 100) : 0,
        color: planColors[idx % planColors.length]
      })),
      platformHealth: {
        uptime: allHealthy ? 'Operational' : 'Degraded',
        services: [
          {
            name: 'Database Cluster',
            status: (dbProbe.ok ? 'operational' : 'degraded') as 'operational' | 'degraded',
            description: `${orgCount} workspaces · ${knowledgeChunks} indexed chunks`,
            uptimePercent: dbProbe.ok ? 100 : 0,
            latencyMs: dbProbe.latencyMs
          },
          {
            name: 'Realtime Cache & Queues',
            status: (redisProbe.ok ? 'operational' : 'degraded') as 'operational' | 'degraded',
            description: redisProbe.ok ? 'Connected & active' : 'Cache degraded',
            uptimePercent: redisProbe.ok ? 100 : 0,
            latencyMs: redisProbe.latencyMs
          },
          {
            name: 'Voice & Telephony Capacity',
            status: (voiceProbe.ok ? 'operational' : 'degraded') as 'operational' | 'degraded',
            description: `${sipChannelsTotal} active SIP channels · ${voiceProbe.label}`,
            uptimePercent: voiceProbe.ok ? 100 : 0,
            latencyMs: voiceProbe.latencyMs
          }
        ]
      },
      recentOrganizations: recentOrgs.map((o: any) => ({
        id: o.id,
        name: o.name,
        plan: o.subscriptions?.[0]?.plan?.name || (o.planId ? planNameMap.get(o.planId) : null) || 'Unassigned',
        planColor: 'terracotta',
        users: o._count?.members ?? 0,
        calls30d: o._count?.callRecords ?? 0,
        status: o.status,
        statusColor: o.status === 'ACTIVE' ? 'green' : 'amber'
      })),
      recentActivities: recentAudit.map((a) => ({
        id: a.id,
        title: a.action.replace(/_/g, ' '),
        description: a.actorEmail ? `${a.entityType} · ${a.actorEmail}` : `${a.entityType} (${a.entityId.slice(0, 12)})`,
        timeAgo: new Date(a.createdAt).toISOString(),
        type: 'org' as const,
        iconColor: 'terracotta'
      })),
      usageSummary: {
        sttMinutes: sttMinutesTotal,
        sttTrendPercent: calcTrendPercent(currMins, prevMins),
        ttsMinutes: totalMinutes,
        ttsTrendPercent: calcTrendPercent(currMins, prevMins),
        llmTokens: llmTokensTotal.toString(),
        llmTrendPercent: calcTrendPercent(currCalls, prevCalls),
        storageTb: formattedStorage,
        storageTrendPercent: 0
      },
      topAiProviders: aiProviders.map((p, idx) => ({
        name: p.name,
        category: p.category,
        percentage: Math.round(Number(p.usageSharePercent || 0)),
        color: planColors[idx % planColors.length]
      }))
    };

    await this.cache.set(cacheKey, overviewData, 15);
    return overviewData;
  }
}
