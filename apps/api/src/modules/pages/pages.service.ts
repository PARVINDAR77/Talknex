import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CacheService } from '../../infrastructure/cache/cache.service';
import { WebsitePageModel, NavigationItemModel, WebsiteSettingModel } from '@talknex/shared';

@Injectable()
export class PagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService
  ) {}

  async getPageBySlug(slug: string): Promise<WebsitePageModel> {
    const cacheKey = `page:${slug}`;
    const cached = await this.cache.get<WebsitePageModel>(cacheKey);
    if (cached) return cached;

    const page = await this.prisma.websitePage.findUnique({
      where: { slug },
      include: {
        sections: {
          where: { isActive: true },
          orderBy: { orderIndex: 'asc' }
        }
      }
    });

    if (!page) {
      throw new NotFoundException(`Page with slug "${slug}" not found`);
    }

    await this.cache.set(cacheKey, page, 3600);
    return page as unknown as WebsitePageModel;
  }

  async getNavigation(): Promise<{
    header: NavigationItemModel[];
    footer: Record<string, NavigationItemModel[]>;
  }> {
    const cacheKey = 'navigation:all';
    const cached = await this.cache.get<{
      header: NavigationItemModel[];
      footer: Record<string, NavigationItemModel[]>;
    }>(cacheKey);
    if (cached) return cached;

    const items = await this.prisma.navigationItem.findMany({
      where: { isActive: true },
      orderBy: { orderIndex: 'asc' }
    });

    const header = items.filter((item) => item.menuLocation === 'HEADER');
    const footer = {
      product: items.filter((item) => item.menuLocation === 'FOOTER_PRODUCT'),
      useCases: items.filter((item) => item.menuLocation === 'FOOTER_USE_CASES'),
      resources: items.filter((item) => item.menuLocation === 'FOOTER_RESOURCES'),
      company: items.filter((item) => item.menuLocation === 'FOOTER_COMPANY')
    };

    const result = { header, footer } as unknown as {
      header: NavigationItemModel[];
      footer: Record<string, NavigationItemModel[]>;
    };

    await this.cache.set(cacheKey, result, 3600);
    return result;
  }

  async getWebsiteSettings(): Promise<WebsiteSettingModel> {
    const cacheKey = 'settings:default';
    const cached = await this.cache.get<WebsiteSettingModel>(cacheKey);
    if (cached) return cached;

    const settings = await this.prisma.websiteSetting.findFirst();
    if (!settings) {
      throw new NotFoundException('Website settings not initialized');
    }

    await this.cache.set(cacheKey, settings, 3600);
    return settings as unknown as WebsiteSettingModel;
  }

  async getPlatformStats(): Promise<{
    activePlansCount: number;
    activeUseCasesCount: number;
    activeIntegrationsCount: number;
    activeFaqsCount: number;
    publishedPostsCount: number;
    supportedLanguages: string[];
    supportedLanguagesCount: number;
    totalSipChannels: number;
    activeChannels: string[];
    totalCallsHandled: number;
    totalCallMinutes: number;
    measuredAvgLatencyMs: number | null;
    updatedAt: string;
  }> {
    const cacheKey = 'public:platform-stats';
    const cached = await this.cache.get<any>(cacheKey);
    if (cached) return cached;

    const [
      activePlansCount,
      activeUseCasesCount,
      activeIntegrationsCount,
      activeFaqsCount,
      publishedPostsCount,
      aiProviders,
      sipPools,
      telephonyCount,
      whatsappCount,
      callAgg
    ] = await Promise.all([
      this.prisma.pricingPlan.count({ where: { isActive: true } }),
      this.prisma.useCase.count({ where: { isActive: true } }),
      this.prisma.integration.count(),
      this.prisma.faq.count(),
      this.prisma.blogPost.count({ where: { status: 'PUBLISHED' } }),
      this.prisma.aiProvider.findMany({
        where: { isActive: true },
        select: { supportedLanguages: true }
      }),
      this.prisma.sipTrunkPool.findMany({
        where: { isActive: true },
        select: { maxChannels: true }
      }),
      this.prisma.telephonyProvider.count({ where: { isActive: true } }),
      this.prisma.whatsAppChannelConfig
        .count({ where: { isActive: true, callingEnabled: true } })
        .catch(() => 0),
      this.prisma.callRecord.aggregate({
        _count: { id: true },
        _sum: { durationSeconds: true },
        _avg: { latencyP50Ms: true }
      })
    ]);

    const langSet = new Set<string>();
    for (const provider of aiProviders) {
      if (Array.isArray(provider.supportedLanguages)) {
        for (const lang of provider.supportedLanguages) {
          const clean = String(lang || '').trim();
          if (clean) langSet.add(clean);
        }
      }
    }

    const totalSipChannels = sipPools.reduce((sum, p) => sum + (p.maxChannels || 0), 0);
    const activeChannels: string[] = [];
    if (totalSipChannels > 0 || telephonyCount > 0) activeChannels.push('Phone (SIP)');
    if (whatsappCount > 0 || activeIntegrationsCount > 0) activeChannels.push('WhatsApp Voice');
    activeChannels.push('Web Voice');

    const totalCallsHandled = Number(callAgg?._count?.id ?? 0);
    const totalCallMinutes = Math.round(Number(callAgg?._sum?.durationSeconds ?? 0) / 60);
    const rawLatency = callAgg?._avg?.latencyP50Ms;
    const measuredAvgLatencyMs =
      totalCallsHandled > 0 && typeof rawLatency === 'number' && rawLatency > 0
        ? Math.round(rawLatency)
        : null;

    const payload = {
      activePlansCount,
      activeUseCasesCount,
      activeIntegrationsCount,
      activeFaqsCount,
      publishedPostsCount,
      supportedLanguages: Array.from(langSet).sort(),
      supportedLanguagesCount: langSet.size,
      totalSipChannels,
      activeChannels,
      totalCallsHandled,
      totalCallMinutes,
      measuredAvgLatencyMs,
      updatedAt: new Date().toISOString()
    };

    await this.cache.set(cacheKey, payload, 60);
    return payload;
  }
}
