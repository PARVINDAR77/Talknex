import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { CacheService } from '../../../infrastructure/cache/cache.service';
import {
  BlogPostModel,
  FaqModel,
  UseCaseModel,
  WebsitePageModel,
  ContentStatus
} from '@talknex/shared';

@Injectable()
export class AdminCmsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService
  ) {}

  async listPages(): Promise<WebsitePageModel[]> {
    const pages = await this.prisma.websitePage.findMany({
      orderBy: { createdAt: 'desc' },
      include: { sections: { orderBy: { orderIndex: 'asc' } } }
    });
    return pages as unknown as WebsitePageModel[];
  }

  async listBlogPosts(): Promise<BlogPostModel[]> {
    const posts = await this.prisma.blogPost.findMany({
      orderBy: { publishedAt: 'desc' },
      include: { author: true, category: true }
    });
    return posts as unknown as BlogPostModel[];
  }

  async createBlogPost(dto: Partial<BlogPostModel>): Promise<BlogPostModel> {
    if (!dto.title) {
      throw new BadRequestException('title is required');
    }

    const baseSlug = dto.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const slug = dto.slug || `${baseSlug || 'post'}-${Date.now().toString(36)}`;

    let authorId = dto.authorId;
    if (!authorId) {
      const defaultAuthor = await this.prisma.author.findFirst();
      if (!defaultAuthor) {
        throw new BadRequestException('authorId is required when no default author exists');
      }
      authorId = defaultAuthor.id;
    }

    let categoryId = dto.categoryId;
    if (!categoryId) {
      const defaultCategory = await this.prisma.blogCategory.findFirst();
      if (!defaultCategory) {
        throw new BadRequestException('categoryId is required when no default category exists');
      }
      categoryId = defaultCategory.id;
    }

    const created = await this.prisma.blogPost.create({
      data: {
        slug,
        title: dto.title,
        excerpt: dto.excerpt || '',
        content: dto.content || '',
        coverImageUrl: dto.coverImageUrl || null,
        readingTimeMinutes: dto.readingTimeMinutes || 5,
        authorId,
        categoryId,
        status: (dto.status || ContentStatus.PUBLISHED) as any,
        publishedAt: new Date()
      },
      include: { author: true, category: true }
    });

    await this.cache.invalidatePattern('blog:*');
    await this.prisma.auditLog.create({
      data: {
        action: 'CMS_BLOG_POST_CREATE',
        entityType: 'BlogPost',
        entityId: created.id,
        payload: { title: created.title }
      }
    });

    return created as unknown as BlogPostModel;
  }

  async listFaqs(): Promise<FaqModel[]> {
    const faqs = await this.prisma.faq.findMany({
      orderBy: [{ isFeatured: 'desc' }, { orderIndex: 'asc' }]
    });
    return faqs as unknown as FaqModel[];
  }

  async createFaq(dto: Partial<FaqModel>): Promise<FaqModel> {
    if (!dto.question || !dto.answer) {
      throw new BadRequestException('question and answer are required');
    }
    const count = await this.prisma.faq.count();
    const created = await this.prisma.faq.create({
      data: {
        question: dto.question,
        answer: dto.answer,
        category: dto.category || 'General',
        orderIndex: dto.orderIndex ?? count + 1,
        isFeatured: dto.isFeatured ?? false
      }
    });

    await this.cache.invalidatePattern('faqs:*');
    await this.prisma.auditLog.create({
      data: {
        action: 'CMS_FAQ_CREATE',
        entityType: 'Faq',
        entityId: created.id,
        payload: { question: created.question }
      }
    });

    return created as unknown as FaqModel;
  }

  async listUseCases(): Promise<UseCaseModel[]> {
    const list = await this.prisma.useCase.findMany({
      orderBy: { orderIndex: 'asc' }
    });
    return list as unknown as UseCaseModel[];
  }

  async revalidateWebsiteCache(): Promise<{
    success: boolean;
    clearedCaches: number;
    timestamp: string;
  }> {
    const cleared = await this.cache.invalidatePattern('*');
    await this.prisma.auditLog.create({
      data: {
        action: 'CMS_CACHE_PURGE_ALL',
        entityType: 'Cache',
        entityId: 'global',
        payload: { clearedCaches: cleared }
      }
    });
    return {
      success: true,
      clearedCaches: cleared,
      timestamp: new Date().toISOString()
    };
  }
}
