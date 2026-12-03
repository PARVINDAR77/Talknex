import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { SearchResultsResponse, SearchResultItem } from '@talknex/contracts';

@Injectable()
export class SearchService {
  constructor(private readonly prisma: PrismaService) {}

  async search(query: string): Promise<SearchResultsResponse> {
    const q = query ? query.trim() : '';
    if (!q || q.length < 2) {
      throw new BadRequestException('Search query must be at least 2 characters long');
    }

    const [blogPosts, useCases, faqs, integrations] = await Promise.all([
      this.prisma.blogPost.findMany({
        where: {
          status: 'PUBLISHED',
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { excerpt: { contains: q, mode: 'insensitive' } },
            { content: { contains: q, mode: 'insensitive' } }
          ]
        },
        take: 5
      }),
      this.prisma.useCase.findMany({
        where: {
          isActive: true,
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { industry: { contains: q, mode: 'insensitive' } },
            { summary: { contains: q, mode: 'insensitive' } }
          ]
        },
        take: 5
      }),
      this.prisma.faq.findMany({
        where: {
          OR: [
            { question: { contains: q, mode: 'insensitive' } },
            { answer: { contains: q, mode: 'insensitive' } }
          ]
        },
        take: 5
      }),
      this.prisma.integration.findMany({
        where: {
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { description: { contains: q, mode: 'insensitive' } }
          ]
        },
        take: 5
      })
    ]);

    const items: SearchResultItem[] = [
      ...blogPosts.map((b) => ({
        id: b.id,
        type: 'blog' as const,
        title: b.title,
        snippet: b.excerpt,
        url: `/blog/${b.slug}`
      })),
      ...useCases.map((u) => ({
        id: u.id,
        type: 'use_case' as const,
        title: `${u.industry}: ${u.title}`,
        snippet: u.summary,
        url: `/use-cases/${u.slug}`
      })),
      ...faqs.map((f) => ({
        id: f.id,
        type: 'faq' as const,
        title: f.question,
        snippet: f.answer.substring(0, 160) + '...',
        url: '/#faq'
      })),
      ...integrations.map((i) => ({
        id: i.id,
        type: 'integration' as const,
        title: `${i.name} Integration`,
        snippet: i.description,
        url: `/integrations/${i.slug}`
      }))
    ];

    return {
      query: q,
      totalResults: items.length,
      items
    };
  }
}
