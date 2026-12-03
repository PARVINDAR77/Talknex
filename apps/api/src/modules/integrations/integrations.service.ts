import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CacheService } from '../../infrastructure/cache/cache.service';
import { IntegrationModel } from '@talknex/shared';

@Injectable()
export class IntegrationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService
  ) {}

  async getAll(): Promise<IntegrationModel[]> {
    const cacheKey = 'integrations:all';
    const cached = await this.cache.get<IntegrationModel[]>(cacheKey);
    if (cached) return cached;

    const list = await this.prisma.integration.findMany({
      orderBy: { orderIndex: 'asc' }
    });

    await this.cache.set(cacheKey, list, 3600);
    return list as unknown as IntegrationModel[];
  }

  async getBySlug(slug: string): Promise<IntegrationModel> {
    const cacheKey = `integrations:${slug}`;
    const cached = await this.cache.get<IntegrationModel>(cacheKey);
    if (cached) return cached;

    const item = await this.prisma.integration.findUnique({
      where: { slug }
    });

    if (!item) {
      throw new NotFoundException(`Integration "${slug}" not found`);
    }

    await this.cache.set(cacheKey, item, 3600);
    return item as unknown as IntegrationModel;
  }
}
