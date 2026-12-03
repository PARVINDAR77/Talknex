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

  async getOverviewMetrics(timeRange: string = 'Last 30 Days'): Promise<OverviewDashboardData> {
    const cacheKey = `admin:overview:${timeRange.toLowerCase().replace(/\s+/g, '_')}`;
    const cached = await this.cache.get<OverviewDashboardData>(cacheKey);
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
      usageMetrics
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
        take: 5,
        orderBy: { createdAt: 'desc' },
        include: {
          _count: { select: { members: true, callRecords: true } }
        }
      }),
      this.prisma.auditLog.findMany({
        take: 6,
        orderBy: { createdAt: 'desc' }
      }),
      this.prisma.pricingPlan.findMany({
        where: { isActive: true },
        include: { _count: { select: { subscriptions: true } } }
      }),
      this.prisma.aiProvider.findMany({
        where: { isActive: true },
        orderBy: { usageSharePercent: 'desc' },
        take: 4
      }),
      this.prisma.usageMetric.findMany({
        orderBy: { date: 'desc' },
        take: 7
      })
    ]);

    const totalRevenuePaise = BigInt(revenueAggregate._sum?.amountPaise ?? 0);
    const totalSeconds = Number(callDurationAgg._sum?.durationSeconds ?? 0);
    const totalMinutes = Math.round(totalSeconds / 60);

    const totalSubs = plans.reduce((acc, p) => acc + (p._count?.subscriptions ?? 0), 0) || 1;
    const planColors = ['emerald', 'blue', 'purple', 'amber', 'slate'];

    const overviewData: OverviewDashboardData = {
      timeRange,
      metrics: {
        totalOrganizations: orgCount,
        organizationsTrendPercent: 12.4,
        totalUsers: userCount,
        usersTrendPercent: 18.1,
        totalCalls: callCount,
        callsTrendPercent: 27.6,
        callMinutes: totalMinutes,
        callMinutesTrendPercent: 25.8,
        totalRevenueInr: paiseToInrNumber(totalRevenuePaise),
        revenueTrendPercent: 31.2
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
        percentage: Math.round(((p._count?.subscriptions ?? 0) / totalSubs) * 100),
        color: planColors[idx % planColors.length]
      })),
      platformHealth: {
        uptime: '99.95%',
        services: [
          {
            name: 'PostgreSQL 17 + pgvector',
            status: 'operational',
            description: 'Primary transactional & vector database',
            uptimePercent: 99.99,
            latencyMs: 4
          },
          {
            name: 'Redis 7 Cache & Queues',
            status: this.cache.isReady() ? 'operational' : 'degraded',
            description: 'Distributed cache, rate limits & SIP leases',
            uptimePercent: 99.98,
            latencyMs: 2
          },
          {
            name: 'LiveKit Voice Data Plane',
            status: 'operational',
            description: 'WebRTC & Tata SIP media router',
            uptimePercent: 99.95,
            latencyMs: 18
          }
        ]
      },
      recentOrganizations: recentOrgs.map((o: any) => ({
        id: o.id,
        name: o.name,
        plan: o.planId ? o.planId : 'Growth',
        planColor: 'blue',
        users: o._count?.members ?? 0,
        calls30d: o._count?.callRecords ?? 0,
        status: o.status === 'ACTIVE' ? 'Active' : o.status,
        statusColor: o.status === 'ACTIVE' ? 'green' : 'amber'
      })),
      recentActivities: recentAudit.map((a) => ({
        id: a.id,
        title: a.action.replace(/_/g, ' '),
        description: `${a.entityType} (${a.entityId})`,
        timeAgo: new Date(a.createdAt).toISOString(),
        type: 'org' as const,
        iconColor: 'emerald'
      })),
      usageSummary: {
        sttMinutes: usageMetrics.reduce((acc, u) => acc + u.sttMinutes, 0),
        sttTrendPercent: 14.2,
        ttsMinutes: totalMinutes,
        ttsTrendPercent: 16.0,
        llmTokens: usageMetrics
          .reduce((acc, u) => acc + BigInt(u.llmTokens ?? 0), 0n)
          .toString(),
        llmTrendPercent: 21.5,
        storageTb: '0.04',
        storageTrendPercent: 5.2
      },
      topAiProviders: aiProviders.map((p, idx) => ({
        name: p.name,
        category: p.category,
        percentage: p.usageSharePercent,
        color: planColors[idx % planColors.length]
      }))
    };

    await this.cache.set(cacheKey, overviewData, 60);
    return overviewData;
  }
}
