import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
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
      orderBy: [{ slug: 'asc' }],
      include: { sections: { orderBy: { orderIndex: 'asc' } } }
    });
    return pages as unknown as WebsitePageModel[];
  }

  async createPage(dto: {
    slug: string;
    title: string;
    description?: string;
    metaTitle?: string;
    metaDescription?: string;
    status?: ContentStatus;
  }) {
    const slug = dto.slug.trim().toLowerCase().replace(/[^a-z0-9-/]+/g, '-');
    const created = await this.prisma.websitePage.create({
      data: {
        slug,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        metaTitle: dto.metaTitle?.trim() || dto.title.trim(),
        metaDescription: dto.metaDescription?.trim() || dto.description?.trim() || null,
        status: (dto.status || ContentStatus.PUBLISHED) as any
      },
      include: { sections: { orderBy: { orderIndex: 'asc' } } }
    });
    await this.cache.invalidatePattern('page:*');
    await this.prisma.auditLog.create({
      data: {
        action: 'CMS_PAGE_CREATE',
        entityType: 'WebsitePage',
        entityId: created.id,
        payload: { slug: created.slug, title: created.title }
      }
    });
    return created;
  }

  async updatePage(
    id: string,
    dto: {
      title?: string;
      description?: string;
      metaTitle?: string;
      metaDescription?: string;
      status?: ContentStatus;
    }
  ) {
    const existing = await this.prisma.websitePage.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Page '${id}' not found`);
    const updated = await this.prisma.websitePage.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.metaTitle !== undefined ? { metaTitle: dto.metaTitle } : {}),
        ...(dto.metaDescription !== undefined ? { metaDescription: dto.metaDescription } : {}),
        ...(dto.status !== undefined ? { status: dto.status as any } : {})
      },
      include: { sections: { orderBy: { orderIndex: 'asc' } } }
    });
    await this.cache.invalidatePattern('page:*');
    await this.prisma.auditLog.create({
      data: {
        action: 'CMS_PAGE_UPDATE',
        entityType: 'WebsitePage',
        entityId: id,
        payload: { slug: updated.slug, title: updated.title }
      }
    });
    return updated;
  }

  async createPageSection(
    pageId: string,
    dto: {
      sectionKey: string;
      heading: string;
      subheading?: string;
      content: Record<string, unknown>;
      orderIndex?: number;
      isActive?: boolean;
    }
  ) {
    const page = await this.prisma.websitePage.findUnique({ where: { id: pageId } });
    if (!page) throw new NotFoundException(`Page '${pageId}' not found`);
    const count = await this.prisma.pageSection.count({ where: { pageId } });
    const created = await this.prisma.pageSection.create({
      data: {
        pageId,
        sectionKey: dto.sectionKey.trim(),
        heading: dto.heading.trim(),
        subheading: dto.subheading ?? null,
        content: dto.content as any,
        orderIndex: dto.orderIndex ?? count + 1,
        isActive: dto.isActive ?? true
      }
    });
    await this.cache.invalidatePattern('page:*');
    await this.prisma.auditLog.create({
      data: {
        action: 'CMS_PAGE_SECTION_CREATE',
        entityType: 'PageSection',
        entityId: created.id,
        payload: { pageSlug: page.slug, sectionKey: created.sectionKey }
      }
    });
    return created;
  }

  async updatePageSection(
    pageId: string,
    sectionId: string,
    dto: {
      heading?: string;
      subheading?: string;
      content?: Record<string, unknown>;
      orderIndex?: number;
      isActive?: boolean;
    }
  ) {
    const existing = await this.prisma.pageSection.findFirst({
      where: { id: sectionId, pageId },
      include: { page: { select: { slug: true } } }
    });
    if (!existing) throw new NotFoundException(`Section '${sectionId}' not found on page`);
    const updated = await this.prisma.pageSection.update({
      where: { id: sectionId },
      data: {
        ...(dto.heading !== undefined ? { heading: dto.heading } : {}),
        ...(dto.subheading !== undefined ? { subheading: dto.subheading } : {}),
        ...(dto.content !== undefined ? { content: dto.content as any } : {}),
        ...(dto.orderIndex !== undefined ? { orderIndex: dto.orderIndex } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {})
      }
    });
    await this.cache.invalidatePattern('page:*');
    await this.prisma.auditLog.create({
      data: {
        action: 'CMS_PAGE_SECTION_UPDATE',
        entityType: 'PageSection',
        entityId: sectionId,
        payload: { pageSlug: existing.page?.slug ?? pageId, sectionKey: existing.sectionKey }
      }
    });
    return updated;
  }

  async deletePageSection(pageId: string, sectionId: string) {
    const existing = await this.prisma.pageSection.findFirst({
      where: { id: sectionId, pageId }
    });
    if (!existing) throw new NotFoundException(`Section '${sectionId}' not found`);
    await this.prisma.pageSection.delete({ where: { id: sectionId } });
    await this.cache.invalidatePattern('page:*');
    return { success: true };
  }

  async listNavigation() {
    return this.prisma.navigationItem.findMany({
      orderBy: [{ menuLocation: 'asc' }, { orderIndex: 'asc' }]
    });
  }

  async createNavigationItem(dto: {
    label: string;
    href: string;
    menuLocation: string;
    orderIndex?: number;
    isActive?: boolean;
  }) {
    const created = await this.prisma.navigationItem.create({
      data: {
        label: dto.label.trim(),
        href: dto.href.trim(),
        menuLocation: dto.menuLocation as any,
        orderIndex: dto.orderIndex ?? 0,
        isActive: dto.isActive ?? true
      }
    });
    await this.cache.invalidatePattern('navigation:*');
    return created;
  }

  async updateNavigationItem(
    id: string,
    dto: {
      label?: string;
      href?: string;
      menuLocation?: string;
      orderIndex?: number;
      isActive?: boolean;
    }
  ) {
    const existing = await this.prisma.navigationItem.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Navigation item '${id}' not found`);
    const updated = await this.prisma.navigationItem.update({
      where: { id },
      data: {
        ...(dto.label !== undefined ? { label: dto.label.trim() } : {}),
        ...(dto.href !== undefined ? { href: dto.href.trim() } : {}),
        ...(dto.menuLocation !== undefined ? { menuLocation: dto.menuLocation as any } : {}),
        ...(dto.orderIndex !== undefined ? { orderIndex: dto.orderIndex } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {})
      }
    });
    await this.cache.invalidatePattern('navigation:*');
    return updated;
  }

  async deleteNavigationItem(id: string) {
    const existing = await this.prisma.navigationItem.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Navigation item '${id}' not found`);
    await this.prisma.navigationItem.delete({ where: { id } });
    await this.cache.invalidatePattern('navigation:*');
    return { success: true };
  }

  async listIntegrations() {
    return this.prisma.integration.findMany({
      orderBy: [{ orderIndex: 'asc' }, { name: 'asc' }]
    });
  }

  async createIntegration(dto: {
    slug: string;
    name: string;
    category: string;
    description: string;
    status?: string;
    capabilities?: string[];
    connectionGuide: string;
    orderIndex?: number;
  }) {
    const created = await this.prisma.integration.create({
      data: {
        slug: dto.slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
        name: dto.name.trim(),
        category: dto.category.trim(),
        description: dto.description.trim(),
        status: (dto.status || 'AVAILABLE') as any,
        capabilities: (dto.capabilities || []) as any,
        connectionGuide: dto.connectionGuide.trim(),
        orderIndex: dto.orderIndex ?? 0
      }
    });
    await this.cache.invalidatePattern('integrations:*');
    await this.cache.del('public:platform-stats');
    return created;
  }

  async updateIntegration(
    id: string,
    dto: {
      name?: string;
      category?: string;
      description?: string;
      status?: string;
      capabilities?: string[];
      connectionGuide?: string;
      orderIndex?: number;
    }
  ) {
    const existing = await this.prisma.integration.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Integration '${id}' not found`);
    const updated = await this.prisma.integration.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.category !== undefined ? { category: dto.category.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.status !== undefined ? { status: dto.status as any } : {}),
        ...(dto.capabilities !== undefined ? { capabilities: dto.capabilities as any } : {}),
        ...(dto.connectionGuide !== undefined ? { connectionGuide: dto.connectionGuide.trim() } : {}),
        ...(dto.orderIndex !== undefined ? { orderIndex: dto.orderIndex } : {})
      }
    });
    await this.cache.invalidatePattern('integrations:*');
    await this.cache.del('public:platform-stats');
    return updated;
  }

  async deleteIntegration(id: string) {
    const existing = await this.prisma.integration.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Integration '${id}' not found`);
    await this.prisma.integration.delete({ where: { id } });
    await this.cache.invalidatePattern('integrations:*');
    await this.cache.del('public:platform-stats');
    return { success: true };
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

  async updateBlogPost(id: string, dto: Partial<BlogPostModel>) {
    const existing = await this.prisma.blogPost.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Blog post '${id}' not found`);

    const updated = await this.prisma.blogPost.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.excerpt !== undefined ? { excerpt: dto.excerpt } : {}),
        ...(dto.content !== undefined ? { content: dto.content } : {}),
        ...(dto.status !== undefined ? { status: dto.status as any } : {}),
        ...(dto.readingTimeMinutes !== undefined ? { readingTimeMinutes: dto.readingTimeMinutes } : {})
      },
      include: { author: true, category: true }
    });

    await this.cache.invalidatePattern('blog:*');
    await this.prisma.auditLog.create({
      data: {
        action: 'CMS_BLOG_POST_UPDATE',
        entityType: 'BlogPost',
        entityId: id,
        payload: { title: updated.title, status: updated.status }
      }
    });
    return updated;
  }

  async deleteBlogPost(id: string) {
    const existing = await this.prisma.blogPost.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Blog post '${id}' not found`);
    await this.prisma.blogPost.delete({ where: { id } });
    await this.cache.invalidatePattern('blog:*');
    await this.prisma.auditLog.create({
      data: {
        action: 'CMS_BLOG_POST_DELETE',
        entityType: 'BlogPost',
        entityId: id,
        payload: { title: existing.title }
      }
    });
    return { success: true };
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

  async updateFaq(id: string, dto: Partial<FaqModel>) {
    const existing = await this.prisma.faq.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`FAQ '${id}' not found`);

    const updated = await this.prisma.faq.update({
      where: { id },
      data: {
        ...(dto.question !== undefined ? { question: dto.question } : {}),
        ...(dto.answer !== undefined ? { answer: dto.answer } : {}),
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(dto.isFeatured !== undefined ? { isFeatured: dto.isFeatured } : {})
      }
    });

    await this.cache.invalidatePattern('faqs:*');
    await this.prisma.auditLog.create({
      data: {
        action: 'CMS_FAQ_UPDATE',
        entityType: 'Faq',
        entityId: id,
        payload: { question: updated.question }
      }
    });
    return updated;
  }

  async deleteFaq(id: string) {
    const existing = await this.prisma.faq.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`FAQ '${id}' not found`);
    await this.prisma.faq.delete({ where: { id } });
    await this.cache.invalidatePattern('faqs:*');
    await this.prisma.auditLog.create({
      data: {
        action: 'CMS_FAQ_DELETE',
        entityType: 'Faq',
        entityId: id
      }
    });
    return { success: true };
  }

  async listUseCases(): Promise<UseCaseModel[]> {
    const list = await this.prisma.useCase.findMany({
      orderBy: { orderIndex: 'asc' }
    });
    return list as unknown as UseCaseModel[];
  }

  async createUseCase(dto: {
    slug: string;
    title: string;
    industry: string;
    summary: string;
    problemStatement: string;
    solutionOverview: string;
    sampleDialogue?: any[];
    benefits?: string[];
    orderIndex?: number;
    isActive?: boolean;
  }) {
    const created = await this.prisma.useCase.create({
      data: {
        slug: dto.slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
        title: dto.title.trim(),
        industry: dto.industry.trim(),
        summary: dto.summary.trim(),
        problemStatement: dto.problemStatement.trim(),
        solutionOverview: dto.solutionOverview.trim(),
        sampleDialogue: (dto.sampleDialogue || []) as any,
        benefits: (dto.benefits || []) as any,
        orderIndex: dto.orderIndex ?? 0,
        isActive: dto.isActive ?? true
      }
    });
    await this.cache.invalidatePattern('use-cases:*');
    await this.cache.del('public:platform-stats');
    return created;
  }

  async updateUseCase(
    id: string,
    dto: {
      title?: string;
      industry?: string;
      summary?: string;
      problemStatement?: string;
      solutionOverview?: string;
      sampleDialogue?: any[];
      benefits?: string[];
      orderIndex?: number;
      isActive?: boolean;
    }
  ) {
    const existing = await this.prisma.useCase.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Use case '${id}' not found`);
    const updated = await this.prisma.useCase.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.industry !== undefined ? { industry: dto.industry } : {}),
        ...(dto.summary !== undefined ? { summary: dto.summary } : {}),
        ...(dto.problemStatement !== undefined ? { problemStatement: dto.problemStatement } : {}),
        ...(dto.solutionOverview !== undefined ? { solutionOverview: dto.solutionOverview } : {}),
        ...(dto.sampleDialogue !== undefined ? { sampleDialogue: dto.sampleDialogue as any } : {}),
        ...(dto.benefits !== undefined ? { benefits: dto.benefits as any } : {}),
        ...(dto.orderIndex !== undefined ? { orderIndex: dto.orderIndex } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {})
      }
    });
    await this.cache.invalidatePattern('use-cases:*');
    await this.cache.del('public:platform-stats');
    await this.prisma.auditLog.create({
      data: {
        action: 'CMS_USE_CASE_UPDATE',
        entityType: 'UseCase',
        entityId: id,
        payload: { title: updated.title, isActive: updated.isActive }
      }
    });
    return updated;
  }

  async deleteUseCase(id: string) {
    const existing = await this.prisma.useCase.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Use case '${id}' not found`);
    await this.prisma.useCase.delete({ where: { id } });
    await this.cache.invalidatePattern('use-cases:*');
    await this.cache.del('public:platform-stats');
    return { success: true };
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
