import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CacheService } from '../../infrastructure/cache/cache.service';
import { FaqModel } from '@talknex/shared';

@Injectable()
export class FaqService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService
  ) {}

  async getAll(category?: string): Promise<FaqModel[]> {
    const cacheKey = category ? `faqs:cat:${category}` : 'faqs:all';
    const cached = await this.cache.get<FaqModel[]>(cacheKey);
    if (cached) return cached;

    const where = category ? { category } : {};
    const faqs = await this.prisma.faq.findMany({
      where,
      orderBy: [{ isFeatured: 'desc' }, { orderIndex: 'asc' }]
    });

    await this.cache.set(cacheKey, faqs, 3600);
    return faqs as unknown as FaqModel[];
  }
}
