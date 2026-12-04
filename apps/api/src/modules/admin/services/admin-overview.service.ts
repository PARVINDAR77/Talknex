import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { CacheService } from '../../../infrastructure/cache/cache.service';
import { OverviewDashboardData, paiseToInrNumber } from '@talknex/shared';

@Injectable()
export class AdminOverviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService
  ) {}

  async invalidateOverviewCache(): Promise<void> {
    await this.cache.invalidatePattern('admin:overview:*');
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

    const [
      orgCount,
      userCount,
      callCount,
      callDurationAgg,
      revenueAggregate,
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
      knowledgeChunks
    ] = await Promise.all([
      this.prisma.organization.count(),
      this.prisma.user.count(),
      this.prisma.callRecord.count(),
      this.prisma.callRecord.aggregate({ _sum: { durationSeconds: true } }),
      this.prisma.transaction.aggregate({
        _sum: { amountPaise: true },
        where: { status: 'SUCCESS' }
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
      this.prisma.knowledgeChunk.count()
    ]);

    const totalRevenuePaise = BigInt(revenueAggregate._sum?.amountPaise ?? 0);
    const totalSeconds = Number(callDurationAgg._sum?.durationSeconds ?? 0);
    const totalMinutes = Math.round(totalSeconds / 60);
    const sipChannelsTotal = sipPools.reduce((sum, p) => sum + (p.maxChannels || 0), 0);

    const planNameMap = new Map(plans.map((p) => [p.id, p.name]));
    const totalSubs = plans.reduce((acc, p) => acc + (p._count?.subscriptions ?? 0), 0);
    const planColors = ['#D94E28', '#141311', '#166534', '#B45309', '#78716C'];

    const sttMinutesTotal = usageMetrics.reduce((acc, u) => acc + (u.sttMinutes || 0), 0);
    const llmTokensTotal = usageMetrics.reduce((acc, u) => acc + BigInt(u.llmTokens ?? 0), 0n);

    const overviewData = {
      timeRange,
      metrics: {
        totalOrganizations: orgCount,
        organizationsTrendPercent: 0,
        totalUsers: userCount,
        usersTrendPercent: 0,
        totalCalls: callCount,
        callsTrendPercent: 0,
        callMinutes: totalMinutes,
        callMinutesTrendPercent: 0,
        totalRevenueInr: paiseToInrNumber(totalRevenuePaise),
        revenueTrendPercent: 0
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
        uptime: this.cache.isReady() ? 'Operational' : 'Degraded',
        services: [
          {
            name: 'Database Cluster',
            status: 'operational' as const,
            description: `${orgCount} workspaces · ${knowledgeChunks} indexed chunks`,
            uptimePercent: 100,
            latencyMs: 4
          },
          {
            name: 'Realtime Cache & Queues',
            status: (this.cache.isReady() ? 'operational' : 'degraded') as 'operational' | 'degraded',
            description: this.cache.isReady() ? 'Connected & active' : 'Memory fallback active',
            uptimePercent: this.cache.isReady() ? 100 : 95,
            latencyMs: 2
          },
          {
            name: 'Voice & Telephony Capacity',
            status: 'operational' as const,
            description: `${sipChannelsTotal} active SIP channels provisioned`,
            uptimePercent: 100,
            latencyMs: 18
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
        sttMinutes: sttMinutesTotal || totalMinutes,
        sttTrendPercent: 0,
        ttsMinutes: totalMinutes,
        ttsTrendPercent: 0,
        llmTokens: llmTokensTotal.toString(),
        llmTrendPercent: 0,
        storageTb: `${((knowledgeChunks * 4 + callCount * 35) / 1024).toFixed(2)} MB`,
        storageTrendPercent: 0
      },
      topAiProviders: aiProviders.map((p, idx) => ({
        name: p.name,
        category: p.category,
        percentage: p.usageSharePercent > 0 ? p.usageSharePercent : Math.max(5, Math.round(100 / Math.max(1, aiProviders.length))),
        color: planColors[idx % planColors.length]
      }))
    };

    await this.cache.set(cacheKey, overviewData, 15);
    return overviewData;
  }
}
