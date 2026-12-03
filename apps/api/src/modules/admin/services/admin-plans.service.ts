import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { CacheService } from '../../../infrastructure/cache/cache.service';
import { PricingPlanModel } from '@talknex/shared';

@Injectable()
export class AdminPlansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService
  ) {}

  async listPlans(): Promise<PricingPlanModel[]> {
    const plans = await this.prisma.pricingPlan.findMany({
      orderBy: { displayOrder: 'asc' },
      include: { featureAssignments: { include: { feature: true } } }
    });

    return plans.map((p) => ({
      ...p,
      features: (p.featureAssignments || []).map((fa) => ({
        id: fa.id,
        planId: fa.planId,
        featureId: fa.featureId,
        isIncluded: fa.isIncluded,
        valueText: fa.valueText,
        feature: fa.feature
      }))
    })) as unknown as PricingPlanModel[];
  }

  async getPlanById(id: string): Promise<PricingPlanModel> {
    const plan = await this.prisma.pricingPlan.findFirst({
      where: { OR: [{ id }, { slug: id }] },
      include: { featureAssignments: { include: { feature: true } } }
    });
    if (!plan) {
      throw new NotFoundException(`Plan '${id}' not found`);
    }
    return {
      ...plan,
      features: (plan.featureAssignments || []).map((fa) => ({
        id: fa.id,
        planId: fa.planId,
        featureId: fa.featureId,
        isIncluded: fa.isIncluded,
        valueText: fa.valueText,
        feature: fa.feature
      }))
    } as unknown as PricingPlanModel;
  }

  async updatePlan(
    id: string,
    updates: Partial<PricingPlanModel>
  ): Promise<PricingPlanModel> {
    const existing = await this.getPlanById(id);

    const updated = await this.prisma.pricingPlan.update({
      where: { id: existing.id },
      data: {
        ...(updates.name !== undefined ? { name: updates.name } : {}),
        ...(updates.tagline !== undefined ? { tagline: updates.tagline } : {}),
        ...(updates.monthlyPriceInr !== undefined
          ? { monthlyPriceInr: updates.monthlyPriceInr }
          : {}),
        ...(updates.yearlyPriceInr !== undefined
          ? { yearlyPriceInr: updates.yearlyPriceInr }
          : {}),
        ...(updates.callMinutesIncluded !== undefined
          ? { callMinutesIncluded: updates.callMinutesIncluded }
          : {}),
        ...(updates.voiceAgentsLimit !== undefined
          ? { voiceAgentsLimit: updates.voiceAgentsLimit }
          : {}),
        ...(updates.isPopular !== undefined ? { isPopular: updates.isPopular } : {}),
        ...(updates.ctaText !== undefined ? { ctaText: updates.ctaText } : {}),
        ...(updates.ctaHref !== undefined ? { ctaHref: updates.ctaHref } : {}),
        ...(updates.isActive !== undefined ? { isActive: updates.isActive } : {})
      }
    });

    await this.cache.invalidatePattern('pricing:*');
    await this.prisma.auditLog.create({
      data: {
        action: 'PLAN_UPDATE',
        entityType: 'PricingPlan',
        entityId: existing.id,
        payload: updates as any
      }
    });

    return this.getPlanById(updated.id);
  }
}
