import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CacheService } from '../../infrastructure/cache/cache.service';
import { UseCaseModel } from '@talknex/shared';

@Injectable()
export class UseCasesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService
  ) {}

  async getAll(): Promise<UseCaseModel[]> {
    const cacheKey = 'use_cases:all';
    const cached = await this.cache.get<UseCaseModel[]>(cacheKey);
    if (cached) return cached;

    const list = await this.prisma.useCase.findMany({
      where: { isActive: true },
      orderBy: { orderIndex: 'asc' }
    });

    await this.cache.set(cacheKey, list, 3600);
    return list as unknown as UseCaseModel[];
  }

  async getBySlug(slug: string): Promise<UseCaseModel> {
    const cacheKey = `use_cases:${slug}`;
    const cached = await this.cache.get<UseCaseModel>(cacheKey);
    if (cached) return cached;

    const uc = await this.prisma.useCase.findUnique({
      where: { slug }
    });

    if (!uc || !uc.isActive) {
      throw new NotFoundException(`Use case "${slug}" not found`);
    }

    await this.cache.set(cacheKey, uc, 3600);
    return uc as unknown as UseCaseModel;
  }
}
