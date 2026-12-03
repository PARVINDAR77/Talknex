import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CacheService } from '../../infrastructure/cache/cache.service';
import { BlogPostModel, BlogCategoryModel } from '@talknex/shared';

@Injectable()
export class BlogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService
  ) {}

  async getPosts(page = 1, limit = 9, categorySlug?: string) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(50, Math.max(1, Number(limit) || 9));
    const skip = (safePage - 1) * safeLimit;
    const where: any = { status: 'PUBLISHED' };
    if (categorySlug) {
      where.category = { slug: categorySlug };
    }

    const [total, posts] = await Promise.all([
      this.prisma.blogPost.count({ where }),
      this.prisma.blogPost.findMany({
        where,
        skip,
        take: safeLimit,
        orderBy: { publishedAt: 'desc' },
        include: { author: true, category: true }
      })
    ]);

    const totalPages = Math.max(1, Math.ceil(total / safeLimit));
    return {
      __isEnvelope: true,
      success: true,
      statusCode: 200,
      data: posts as unknown as BlogPostModel[],
      pagination: {
        total,
        page: safePage,
        limit: safeLimit,
        totalPages,
        hasNextPage: safePage < totalPages,
        hasPrevPage: safePage > 1
      }
    };
  }

  async getPostBySlug(slug: string): Promise<BlogPostModel> {
    const cacheKey = `blog:post:${slug}`;
    const cached = await this.cache.get<BlogPostModel>(cacheKey);
    if (cached) return cached;

    const post = await this.prisma.blogPost.findUnique({
      where: { slug },
      include: { author: true, category: true }
    });

    if (!post || post.status !== 'PUBLISHED') {
      throw new NotFoundException(`Blog post "${slug}" not found`);
    }

    await this.cache.set(cacheKey, post, 600);
    return post as unknown as BlogPostModel;
  }

  async getCategories(): Promise<BlogCategoryModel[]> {
    const cacheKey = 'blog:categories:all';
    const cached = await this.cache.get<BlogCategoryModel[]>(cacheKey);
    if (cached) return cached;

    const categories = await this.prisma.blogCategory.findMany({
      include: {
        _count: {
          select: { posts: { where: { status: 'PUBLISHED' } } }
        }
      }
    });

    const mapped = categories.map((c: any) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description,
      postCount: c._count?.posts ?? 0
    }));

    await this.cache.set(cacheKey, mapped, 3600);
    return mapped;
  }

  async getRelatedPosts(slug: string, limit = 3): Promise<BlogPostModel[]> {
    const posts = await this.prisma.blogPost.findMany({
      where: { status: 'PUBLISHED', slug: { not: slug } },
      take: Math.min(10, Math.max(1, limit)),
      orderBy: { publishedAt: 'desc' },
      include: { author: true, category: true }
    });
    return posts as unknown as BlogPostModel[];
  }
}
