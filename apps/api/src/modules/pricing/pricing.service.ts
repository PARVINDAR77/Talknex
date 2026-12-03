import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CacheService } from '../../infrastructure/cache/cache.service';
import { PricingPlanModel } from '@talknex/shared';

@Injectable()
export class PricingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService
  ) {}

  async getAllPlans(): Promise<PricingPlanModel[]> {
    const cacheKey = 'pricing:plans:all';
    const cached = await this.cache.get<PricingPlanModel[]>(cacheKey);
    if (cached) return cached;

    const plans = await this.prisma.pricingPlan.findMany({
      where: { isActive: true },
      orderBy: { displayOrder: 'asc' },
      include: {
        featureAssignments: {
          include: { feature: true },
          orderBy: { feature: { orderIndex: 'asc' } }
        }
      }
    });

    const mapped = plans.map((p) => ({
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

    await this.cache.set(cacheKey, mapped, 3600);
    return mapped;
  }

  async getPlanBySlug(slug: string): Promise<PricingPlanModel> {
    const cacheKey = `pricing:plan:${slug}`;
    const cached = await this.cache.get<PricingPlanModel>(cacheKey);
    if (cached) return cached;

    const plan = await this.prisma.pricingPlan.findUnique({
      where: { slug },
      include: {
        featureAssignments: {
          include: { feature: true },
          orderBy: { feature: { orderIndex: 'asc' } }
        }
      }
    });

    if (!plan) {
      throw new NotFoundException(`Pricing plan with slug "${slug}" not found`);
    }

    const mapped = {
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

    await this.cache.set(cacheKey, mapped, 3600);
    return mapped;
  }

  async getComparisonMatrix() {
    const cacheKey = 'pricing:compare:matrix';
    const cached = await this.cache.get<any>(cacheKey);
    if (cached) return cached;

    const plans = await this.getAllPlans();
    const features = await this.prisma.pricingFeature.findMany({
      orderBy: { orderIndex: 'asc' }
    });

    let categories: Array<{
      category: string;
      features: Array<{
        id: string;
        name: string;
        description: string | null;
        planValues: Array<{
          planSlug: string;
          planName: string;
          isIncluded: boolean;
          valueText: string | null;
        }>;
      }>;
    }> = [];

    if (features.length > 0) {
      const grouped = new Map<string, typeof features>();
      for (const feat of features) {
        const list = grouped.get(feat.category) ?? [];
        list.push(feat);
        grouped.set(feat.category, list);
      }

      categories = Array.from(grouped.entries()).map(([category, catFeatures]) => ({
        category,
        features: catFeatures.map((feat) => ({
          id: feat.id,
          name: feat.name,
          description: feat.description ?? null,
          planValues: plans.map((p) => {
            const assign = p.features?.find((f) => f.featureId === feat.id);
            return {
              planSlug: String(p.slug),
              planName: p.name,
              isIncluded: assign?.isIncluded ?? false,
              valueText: assign?.valueText ?? null
            };
          })
        }))
      }));
    } else {
      categories = [
        {
          category: 'Calling & Capacity',
          features: [
            {
              id: 'feat_minutes',
              name: 'Included Call Minutes',
              description: 'Outbound and inbound connected voice minutes',
              planValues: plans.map((p) => ({
                planSlug: String(p.slug),
                planName: p.name,
                isIncluded: true,
                valueText:
                  p.callMinutesIncluded > 0
                    ? `${p.callMinutesIncluded.toLocaleString('en-IN')} mins/mo`
                    : 'Custom'
              }))
            },
            {
              id: 'feat_agents',
              name: 'Active AI Voice Agents',
              description: 'Independent autonomous bots with unique personas',
              planValues: plans.map((p) => ({
                planSlug: String(p.slug),
                planName: p.name,
                isIncluded: true,
                valueText:
                  p.voiceAgentsLimit === 0
                    ? 'Unlimited'
                    : p.voiceAgentsLimit >= 100
                    ? 'Unlimited Agents'
                    : `${p.voiceAgentsLimit} Agents`
              }))
            }
          ]
        },
        {
          category: 'Channels & Integrations',
          features: [
            {
              id: 'feat_whatsapp',
              name: 'WhatsApp Business Voice Calling',
              description: 'Inbound & callback WhatsApp voice integration',
              planValues: plans.map((p) => ({
                planSlug: String(p.slug),
                planName: p.name,
                isIncluded: p.slug !== 'starter',
                valueText: p.slug === 'starter' ? null : 'Included'
              }))
            },
            {
              id: 'feat_crm',
              name: 'Lead Capture & CRM Webhooks',
              description: 'Sync call recordings, transcripts, and scores',
              planValues: plans.map((p) => ({
                planSlug: String(p.slug),
                planName: p.name,
                isIncluded: p.slug !== 'starter',
                valueText: p.slug === 'starter' ? 'CSV Export' : 'Real-Time Sync'
              }))
            }
          ]
        }
      ];
    }

    const matrix = {
      plans: plans.map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        tagline: p.tagline,
        monthlyPriceInr: p.monthlyPriceInr,
        yearlyPriceInr: p.yearlyPriceInr,
        callMinutesIncluded: p.callMinutesIncluded,
        voiceAgentsLimit: p.voiceAgentsLimit,
        isPopular: p.isPopular,
        ctaText: p.ctaText,
        ctaHref: p.ctaHref
      })),
      categories
    };

    await this.cache.set(cacheKey, matrix, 3600);
    return matrix;
  }
}
