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
}
