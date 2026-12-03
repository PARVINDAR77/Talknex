import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import FileType from 'file-type';
import pdfParse from 'pdf-parse';
import mammoth from 'mammoth';
import * as path from 'node:path';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CacheService } from '../../infrastructure/cache/cache.service';
import {
  KnowledgeDocStatus,
  KnowledgeDocumentModel,
  KnowledgeSourceType
} from '@talknex/shared';
import { CreateKnowledgeTextDto, CrawlKnowledgeUrlDto } from '@talknex/contracts';
import { safeOutboundFetch } from '../webhooks/ssrf.util';
import {
  EMBEDDING_DIMENSIONS,
  chunkDocumentText,
  deterministicSandboxEmbed,
  formatPgVectorLiteral
} from './embedding.util';

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx', '.txt']);

@Injectable()
export class KnowledgeService {
  private readonly logger = new Logger(KnowledgeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cacheService: CacheService,
    private readonly configService: ConfigService
  ) {}

  private mapDocument(doc: any): KnowledgeDocumentModel {
    return {
      id: doc.id,
      organizationId: doc.organizationId,
      agentId: doc.agentId ?? null,
      title: doc.title,
      sourceType: doc.sourceType as KnowledgeSourceType,
      sourceUrl: doc.sourceUrl ?? null,
      storageKey: doc.storageKey ?? null,
      status: doc.status as KnowledgeDocStatus,
      chunkCount: doc.chunkCount ?? 0,
      errorMessage: doc.errorMessage ?? null,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt
    };
  }

  async embedText(text: string): Promise<number[]> {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY')?.trim();
    const isSandbox = this.configService.get<string>('VOICE_SANDBOX_MODE', 'true') === 'true';

    if (apiKey && !isSandbox) {
      try {
        const res = await fetch('https://api.openai.com/v1/embeddings', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: 'text-embedding-3-small',
            input: text,
            dimensions: EMBEDDING_DIMENSIONS
          }),
          signal: AbortSignal.timeout(8000)
        });
        if (res.ok) {
          const data = (await res.json()) as any;
          const vec = data?.data?.[0]?.embedding;
          if (Array.isArray(vec) && vec.length === EMBEDDING_DIMENSIONS) {
            return vec.map(Number);
          }
        }
      } catch (err) {
        this.logger.warn(
          `OpenAI embedding failed, falling back to deterministic embedder: ${err instanceof Error ? err.message : err}`
        );
      }
    }

    return deterministicSandboxEmbed(text, EMBEDDING_DIMENSIONS);
  }

  private async verifyAgentOwnership(organizationId: string, agentId?: string | null) {
    if (!agentId) return;
    const agent = await this.prisma.voiceAgent.findFirst({
      where: { id: agentId, organizationId }
    });
    if (!agent) {
      throw new NotFoundException(`Voice agent '${agentId}' not found in workspace`);
    }
  }

  async listDocuments(organizationId: string, agentId?: string) {
    const where: Record<string, unknown> = { organizationId };
    if (agentId) {
      where.agentId = agentId;
    }

    const docs = await this.prisma.knowledgeDocument.findMany({
      where,
      orderBy: { createdAt: 'desc' }
    });
    return docs.map((d) => this.mapDocument(d));
  }

  async deleteDocument(organizationId: string, documentId: string): Promise<{ deleted: true }> {
    const existing = await this.prisma.knowledgeDocument.findFirst({
      where: { id: documentId, organizationId }
    });
    if (!existing) {
      throw new NotFoundException(`Knowledge document '${documentId}' not found`);
    }

    await this.prisma.knowledgeChunk.deleteMany({
      where: { documentId, organizationId }
    });
    await this.prisma.knowledgeDocument.delete({
      where: { id: documentId }
    });

    await this.refreshHotFactsCache(organizationId, existing.agentId ?? null);
    return { deleted: true };
  }

  async refreshHotFactsCache(organizationId: string, agentId: string | null): Promise<void> {
    const chunks = await this.prisma.knowledgeChunk.findMany({
      where: {
        organizationId,
        ...(agentId ? { OR: [{ agentId }, { agentId: null }] } : {})
      },
      orderBy: { createdAt: 'desc' },
      take: 25
    });

    const facts = chunks.map((c) => ({
      id: c.id,
      document_id: c.documentId,
      content: c.content,
      metadata: (c.metadata as Record<string, unknown>) || {}
    }));

    const key = `hotfacts:${organizationId}:${agentId || 'global'}`;
    await this.cacheService.set(key, { facts }, 3600);
  }

  private async indexDocumentChunks(params: {
    documentId: string;
    organizationId: string;
    agentId: string | null;
    title: string;
    sourceType: KnowledgeSourceType;
    rawText: string;
  }): Promise<KnowledgeDocumentModel> {
    const chunks = chunkDocumentText(params.rawText);
    if (chunks.length === 0) {
      const failed = await this.prisma.knowledgeDocument.update({
        where: { id: params.documentId },
        data: {
          status: KnowledgeDocStatus.FAILED as any,
          errorMessage: 'No readable text content found to index'
        }
      });
      throw new BadRequestException(failed.errorMessage);
    }

    for (let i = 0; i < chunks.length; i++) {
      const content = chunks[i];
      const embedding = await this.embedText(content);
      const vectorLiteral = formatPgVectorLiteral(embedding);

      const createdChunk = await this.prisma.knowledgeChunk.create({
        data: {
          organizationId: params.organizationId,
          agentId: params.agentId,
          documentId: params.documentId,
          chunkIndex: i,
          content,
          metadata: {
            title: params.title,
            sourceType: params.sourceType,
            chunkIndex: i,
            totalChunks: chunks.length
          }
        }
      });

      await this.prisma.$executeRaw`
        UPDATE knowledge_chunks
        SET embedding = ${vectorLiteral}::vector
        WHERE id = ${createdChunk.id}
      `;
    }

    const ready = await this.prisma.knowledgeDocument.update({
      where: { id: params.documentId },
      data: {
        status: KnowledgeDocStatus.READY as any,
        chunkCount: chunks.length,
        errorMessage: null
      }
    });

    await this.refreshHotFactsCache(params.organizationId, params.agentId);
    return this.mapDocument(ready);
  }

  async ingestTextOrFaq(
    organizationId: string,
    dto: CreateKnowledgeTextDto
  ): Promise<KnowledgeDocumentModel> {
    await this.verifyAgentOwnership(organizationId, dto.agentId);

    const sourceType =
      dto.sourceType === 'FAQ' || (dto.faqPairs && dto.faqPairs.length > 0)
        ? KnowledgeSourceType.FAQ
        : KnowledgeSourceType.TEXT;

    let combinedText = dto.content?.trim() || '';
    if (dto.faqPairs && dto.faqPairs.length > 0) {
      const faqText = dto.faqPairs
        .map((p) => `Q: ${p.question.trim()}\nA: ${p.answer.trim()}`)
        .join('\n\n');
      combinedText = combinedText ? `${combinedText}\n\n${faqText}` : faqText;
    }

    const doc = await this.prisma.knowledgeDocument.create({
      data: {
        organizationId,
        agentId: dto.agentId ?? null,
        title: dto.title.trim(),
        sourceType: sourceType as any,
        status: KnowledgeDocStatus.PROCESSING as any,
        chunkCount: 0
      }
    });

    return this.indexDocumentChunks({
      documentId: doc.id,
      organizationId,
      agentId: dto.agentId ?? null,
      title: dto.title.trim(),
      sourceType,
      rawText: combinedText
    });
  }

  async ingestUrl(
    organizationId: string,
    dto: CrawlKnowledgeUrlDto
  ): Promise<KnowledgeDocumentModel> {
    await this.verifyAgentOwnership(organizationId, dto.agentId);

    const res = await safeOutboundFetch(dto.url, {
      method: 'GET',
      headers: {
        'User-Agent': 'TalkNexKnowledgeCrawler/1.0 (+https://talknex.com)',
        Accept: 'text/html,text/plain,application/xhtml+xml'
      }
    });

    if (!res.ok) {
      throw new BadRequestException(`Failed to fetch URL (HTTP ${res.status})`);
    }

    const htmlOrText = await res.text();
    const extracted = this.extractReadableTextFromHtml(htmlOrText);

    const doc = await this.prisma.knowledgeDocument.create({
      data: {
        organizationId,
        agentId: dto.agentId ?? null,
        title: dto.title.trim(),
        sourceType: KnowledgeSourceType.URL as any,
        sourceUrl: dto.url.trim(),
        status: KnowledgeDocStatus.PROCESSING as any,
        chunkCount: 0
      }
    });

    return this.indexDocumentChunks({
      documentId: doc.id,
      organizationId,
      agentId: dto.agentId ?? null,
      title: dto.title.trim(),
      sourceType: KnowledgeSourceType.URL,
      rawText: extracted
    });
  }

  async ingestUploadedFile(
    organizationId: string,
    file: { originalname: string; mimetype: string; buffer: Buffer; size: number },
    options: { title?: string; agentId?: string } = {}
  ): Promise<KnowledgeDocumentModel> {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException('Uploaded file is empty');
    }
    if (file.buffer.length > MAX_UPLOAD_BYTES) {
      throw new BadRequestException('File exceeds maximum allowed size of 15 MB');
    }

    await this.verifyAgentOwnership(organizationId, options.agentId);

    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      throw new BadRequestException(
        'Unsupported file extension. Only .pdf, .docx, and .txt files are allowed.'
      );
    }

    const detected = await FileType.fromBuffer(file.buffer);
    let sourceType: KnowledgeSourceType;
    let extractedText = '';

    if (ext === '.pdf') {
      if (detected?.mime !== 'application/pdf') {
        throw new BadRequestException('Invalid PDF file signature (magic-byte check failed)');
      }
      sourceType = KnowledgeSourceType.PDF;
      const parsed = await pdfParse(file.buffer);
      extractedText = parsed?.text || '';
    } else if (ext === '.docx') {
      const allowedDocxMimes = new Set([
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/zip'
      ]);
      if (!detected || !allowedDocxMimes.has(detected.mime)) {
        throw new BadRequestException('Invalid DOCX file signature (magic-byte check failed)');
      }
      sourceType = KnowledgeSourceType.DOCX;
      const parsed = await mammoth.extractRawText({ buffer: file.buffer });
      extractedText = parsed?.value || '';
    } else {
      // .txt plain text verification: reject binary magic bytes & embedded script/HTML payloads
      if (detected) {
        throw new BadRequestException(
          `Binary file detected (${detected.mime}) disguised as .txt`
        );
      }
      if (file.buffer.includes(0x00)) {
        throw new BadRequestException('Binary null bytes are not permitted in .txt uploads');
      }
      const text = file.buffer.toString('utf8');
      if (/<\s*(script|iframe|\?php|!doctype\s+html)/i.test(text)) {
        throw new BadRequestException('Executable or HTML markup is not permitted in .txt uploads');
      }
      sourceType = KnowledgeSourceType.TEXT;
      extractedText = text;
    }

    const safeTitle =
      options.title?.trim() ||
      path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9 _.-]/g, '').trim() ||
      'Uploaded Knowledge Document';

    const doc = await this.prisma.knowledgeDocument.create({
      data: {
        organizationId,
        agentId: options.agentId ?? null,
        title: safeTitle,
        sourceType: sourceType as any,
        status: KnowledgeDocStatus.PROCESSING as any,
        chunkCount: 0
      }
    });

    return this.indexDocumentChunks({
      documentId: doc.id,
      organizationId,
      agentId: options.agentId ?? null,
      title: safeTitle,
      sourceType,
      rawText: extractedText
    });
  }

  private extractReadableTextFromHtml(html: string): string {
    return html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/\s+/g, ' ')
      .trim();
  }
}
