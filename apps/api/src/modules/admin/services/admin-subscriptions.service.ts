import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { CacheService } from '../../../infrastructure/cache/cache.service';
import { BillingCycle, SubscriptionStatus } from '@talknex/shared';

@Injectable()
export class AdminSubscriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService
  ) {}

  async listSubscriptions(query: {
    search?: string;
    status?: string;
    planSlug?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const search = query.search?.trim();

    const where: any = {};
    if (search) {
      where.OR = [
        { organization: { name: { contains: search, mode: 'insensitive' } } },
        { organization: { businessEmail: { contains: search, mode: 'insensitive' } } },
        { plan: { name: { contains: search, mode: 'insensitive' } } }
      ];
    }
    if (query.status && query.status !== 'ALL') {
      where.status = query.status;
    }
    if (query.planSlug && query.planSlug !== 'ALL') {
      where.plan = { slug: query.planSlug.toLowerCase() };
    }

    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [total, items] = await Promise.all([
      this.prisma.subscription.count({ where }),
      this.prisma.subscription.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { updatedAt: 'desc' },
        include: {
          organization: {
            select: {
              id: true,
              name: true,
              slug: true,
              industry: true,
              businessEmail: true,
              status: true,
              _count: { select: { voiceAgents: true, members: true } }
            }
          },
          plan: true
        }
      })
    ]);

    const orgIds = items.map((s) => s.organizationId);
    const callAggs = orgIds.length
      ? await this.prisma.callRecord.groupBy({
          by: ['organizationId'],
          where: {
            organizationId: { in: orgIds },
            createdAt: { gte: thirtyDaysAgo }
          },
          _sum: { durationSeconds: true },
          _count: { id: true }
        })
      : [];

    const usageMap = new Map(
      callAggs.map((c) => [
        c.organizationId,
        {
          minutesUsed: Math.ceil(Number(c._sum.durationSeconds ?? 0) / 60),
          calls30d: c._count.id
        }
      ])
    );

    return {
      items: items.map((sub) => {
        const usage = usageMap.get(sub.organizationId) ?? { minutesUsed: 0, calls30d: 0 };
        const amountInr =
          sub.billingCycle === 'YEARLY'
            ? sub.plan.yearlyPriceInr
            : sub.plan.monthlyPriceInr;
        return {
          id: sub.id,
          organizationId: sub.organizationId,
          organizationName: sub.organization.name,
          organizationIndustry: sub.organization.industry,
          organizationEmail: sub.organization.businessEmail,
          organizationStatus: sub.organization.status,
          planId: sub.planId,
          planSlug: sub.plan.slug,
          planName: sub.plan.name,
          amountInr,
          billingCycle: sub.billingCycle,
          status: sub.status,
          autoRenew: sub.autoRenew,
          currentPeriodStart: sub.currentPeriodStart,
          currentPeriodEnd: sub.currentPeriodEnd,
          minutesUsed: usage.minutesUsed,
          minutesLimit: sub.plan.callMinutesIncluded,
          calls30d: usage.calls30d,
          agentsActive: sub.organization._count.voiceAgents,
          voiceAgentsLimit: sub.plan.voiceAgentsLimit,
          createdAt: sub.createdAt,
          updatedAt: sub.updatedAt
        };
      }),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit))
    };
  }

  async createOrAssignSubscription(dto: {
    organizationId: string;
    planId: string;
    billingCycle?: BillingCycle;
    status?: SubscriptionStatus;
    durationDays?: number;
    autoRenew?: boolean;
  }) {
    const [org, plan] = await Promise.all([
      this.prisma.organization.findUnique({ where: { id: dto.organizationId } }),
      this.prisma.pricingPlan.findFirst({
        where: { OR: [{ id: dto.planId }, { slug: dto.planId }] }
      })
    ]);

    if (!org) throw new NotFoundException(`Organization '${dto.organizationId}' not found`);
    if (!plan) throw new NotFoundException(`Pricing plan '${dto.planId}' not found`);

    const cycle = dto.billingCycle || BillingCycle.MONTHLY;
    const days = dto.durationDays ?? (cycle === BillingCycle.YEARLY ? 365 : 30);
    const now = new Date();
    const periodEnd = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

    const existing = await this.prisma.subscription.findFirst({
      where: { organizationId: org.id },
      orderBy: { createdAt: 'desc' }
    });

    const sub = await this.prisma.$transaction(async (tx) => {
      const record = existing
        ? await tx.subscription.update({
            where: { id: existing.id },
            data: {
              planId: plan.id,
              billingCycle: cycle as any,
              status: (dto.status || SubscriptionStatus.ACTIVE) as any,
              currentPeriodStart: now,
              currentPeriodEnd: periodEnd,
              autoRenew: dto.autoRenew ?? true
            }
          })
        : await tx.subscription.create({
            data: {
              organizationId: org.id,
              planId: plan.id,
              billingCycle: cycle as any,
              status: (dto.status || SubscriptionStatus.ACTIVE) as any,
              currentPeriodStart: now,
              currentPeriodEnd: periodEnd,
              autoRenew: dto.autoRenew ?? true
            }
          });

      await tx.organization.update({
        where: { id: org.id },
        data: { planId: plan.id }
      });

      await tx.auditLog.create({
        data: {
          action: 'SUBSCRIPTION_ASSIGNED',
          entityType: 'Subscription',
          entityId: record.id,
          payload: {
            organizationId: org.id,
            organizationName: org.name,
            planSlug: plan.slug,
            billingCycle: cycle
          }
        }
      });

      return record;
    });

    await this.cache.invalidatePattern('admin:overview:*');
    return sub;
  }

  async updateSubscription(
    id: string,
    dto: {
      planId?: string;
      billingCycle?: BillingCycle;
      status?: SubscriptionStatus;
      autoRenew?: boolean;
      extendDays?: number;
    }
  ) {
    const existing = await this.prisma.subscription.findUnique({
      where: { id },
      include: { organization: true, plan: true }
    });
    if (!existing) throw new NotFoundException(`Subscription '${id}' not found`);

    let resolvedPlanId = existing.planId;
    if (dto.planId) {
      const plan = await this.prisma.pricingPlan.findFirst({
        where: { OR: [{ id: dto.planId }, { slug: dto.planId }] }
      });
      if (!plan) throw new BadRequestException(`Pricing plan '${dto.planId}' not found`);
      resolvedPlanId = plan.id;
    }

    let nextPeriodEnd = existing.currentPeriodEnd;
    if (dto.extendDays && dto.extendDays > 0) {
      const baseTime = Math.max(Date.now(), existing.currentPeriodEnd.getTime());
      nextPeriodEnd = new Date(baseTime + dto.extendDays * 24 * 60 * 60 * 1000);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const record = await tx.subscription.update({
        where: { id },
        data: {
          planId: resolvedPlanId,
          ...(dto.billingCycle ? { billingCycle: dto.billingCycle as any } : {}),
          ...(dto.status ? { status: dto.status as any } : {}),
          ...(dto.autoRenew !== undefined ? { autoRenew: dto.autoRenew } : {}),
          currentPeriodEnd: nextPeriodEnd
        },
        include: { plan: true, organization: true }
      });

      if (resolvedPlanId !== existing.planId) {
        await tx.organization.update({
          where: { id: existing.organizationId },
          data: { planId: resolvedPlanId }
        });
      }

      await tx.auditLog.create({
        data: {
          action: 'SUBSCRIPTION_UPDATE',
          entityType: 'Subscription',
          entityId: id,
          payload: dto as any
        }
      });

      return record;
    });

    await this.cache.invalidatePattern('admin:overview:*');
    return updated;
  }
}
