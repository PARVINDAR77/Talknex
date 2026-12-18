import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'node:crypto';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CallNowService } from '../call-now/call-now.service';
import { ConvozaChatBrainService } from '../convoza-bridge/convoza-chat-brain.service';
import { VoiceService } from '../voice/voice.service';
import { normalizeOriginUrl } from './guards/widget-auth.guard';
import {
  UpsertWebsiteWidgetDto,
  WidgetCallNowDto,
  WidgetChatDto,
  WidgetVoiceTokenDto
} from './dto/widget.dto';

function generateWidgetPublicKey(): string {
  return `enx_pub_${crypto.randomBytes(12).toString('hex')}`;
}

@Injectable()
export class WidgetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly callNowService: CallNowService,
    private readonly chatBrainService: ConvozaChatBrainService,
    private readonly voiceService: VoiceService
  ) {}

  private buildEmbedSnippet(publicKey: string): string {
    const siteBase = (
      this.configService.get<string>('NEXT_PUBLIC_SITE_URL') || 'https://emperornexus.com'
    )
      .trim()
      .replace(/\/+$/, '');
    return `<script\n  src="${siteBase}/embed/widget.js"\n  data-widget-key="${publicKey}"\n  async\n></script>`;
  }

  private async verifyAgentInOrganization(organizationId: string, agentId: string) {
    const agent = await this.prisma.voiceAgent.findFirst({
      where: { id: agentId, organizationId, isActive: true }
    });
    if (!agent) {
      throw new NotFoundException(`Active voice agent '${agentId}' not found in workspace`);
    }
    return agent;
  }

  async getPublicConfig(widgetConfig: any) {
    const [org, defaultAgent] = await Promise.all([
      this.prisma.organization.findUnique({
        where: { id: widgetConfig.organizationId },
        select: { id: true, name: true }
      }),
      widgetConfig.defaultAgentId
        ? this.prisma.voiceAgent.findFirst({
            where: {
              id: widgetConfig.defaultAgentId,
              organizationId: widgetConfig.organizationId,
              isActive: true
            }
          })
        : this.prisma.voiceAgent.findFirst({
            where: {
              organizationId: widgetConfig.organizationId,
              isActive: true
            },
            orderBy: { createdAt: 'asc' }
          })
    ]);

    return {
      publicKey: widgetConfig.publicKey,
      organizationName: org?.name ?? 'EmperorNexus Workspace',
      brandTitle: widgetConfig.brandTitle,
      welcomeMessage: widgetConfig.welcomeMessage,
      accentColor: widgetConfig.accentColor,
      position: widgetConfig.position,
      enableVoiceCall: Boolean(widgetConfig.enableVoiceCall),
      enableAiChat: Boolean(widgetConfig.enableAiChat),
      enableCallNow: Boolean(widgetConfig.enableCallNow),
      defaultAgent: defaultAgent
        ? {
            id: defaultAgent.id,
            name: defaultAgent.name,
            languagePrimary: defaultAgent.languagePrimary,
            supportedLanguages: Array.isArray(defaultAgent.supportedLanguages)
              ? defaultAgent.supportedLanguages
              : [defaultAgent.languagePrimary]
          }
        : null
    };
  }

  async handleChat(widgetConfig: any, dto: WidgetChatDto) {
    if (!widgetConfig.enableAiChat) {
      throw new ForbiddenException('AI chat is disabled for this website widget');
    }

    const targetAgentId = dto.agentId || widgetConfig.defaultAgentId || undefined;
    if (dto.agentId) {
      await this.verifyAgentInOrganization(widgetConfig.organizationId, dto.agentId);
    }

    const result = await this.chatBrainService.generateUnifiedChatReply(
      widgetConfig.organizationId,
      {
        message: dto.message,
        history: dto.history,
        contactName: dto.visitorName,
        contactPhone: dto.visitorPhone,
        agentId: targetAgentId
      }
    );

    return {
      reply: result.reply,
      agentId: result.agentId,
      agentName: result.agentName,
      languageDetected: result.languageDetected,
      matchedSources: result.matchedSources,
      toolsExecuted: result.toolsExecuted,
      latencyMs: result.latencyMs,
      mediaAttachments: result.mediaAttachments
    };
  }

  async createVoiceToken(widgetConfig: any, dto: WidgetVoiceTokenDto, clientIp?: string) {
    if (!widgetConfig.enableVoiceCall) {
      throw new ForbiddenException('Voice calling is disabled for this website widget');
    }

    let agentId = dto.agentId || widgetConfig.defaultAgentId || undefined;
    if (dto.agentId) {
      const verified = await this.verifyAgentInOrganization(
        widgetConfig.organizationId,
        dto.agentId
      );
      agentId = verified.id;
    } else if (!agentId) {
      const firstActive = await this.prisma.voiceAgent.findFirst({
        where: { organizationId: widgetConfig.organizationId, isActive: true },
        orderBy: { createdAt: 'asc' }
      });
      agentId = firstActive?.id;
    }

    return this.voiceService.createWidgetOrTestToken(
      {
        agentId,
        callerName: dto.callerName?.trim() || 'Website Visitor',
        language: dto.language,
        voiceId: dto.voiceId
      },
      {
        organizationId: widgetConfig.organizationId,
        callerLabel: dto.callerName?.trim() || 'Website Widget Visitor',
        clientIp,
        isAuthenticatedTenant: false
      }
    );
  }

  async createCallNow(widgetConfig: any, dto: WidgetCallNowDto, sourceOrigin?: string | null) {
    if (!widgetConfig.enableCallNow) {
      throw new ForbiddenException('Call Now is disabled for this website widget');
    }

    if (dto.agentId) {
      await this.verifyAgentInOrganization(widgetConfig.organizationId, dto.agentId);
    }

    return this.callNowService.createPermissionRequest({
      organizationId: widgetConfig.organizationId,
      agentId: dto.agentId || widgetConfig.defaultAgentId || undefined,
      name: dto.name,
      phone: dto.phone,
      topic: dto.topic,
      preferredChannel: dto.preferredChannel,
      idempotencyKey: dto.idempotencyKey,
      source: 'EMBED_WIDGET',
      sourceOrigin: sourceOrigin ?? null
    });
  }

  async getCallNowStatus(widgetConfig: any, requestId: string) {
    return this.callNowService.getPublicStatus(requestId, widgetConfig.organizationId);
  }

  private async ensurePortalConfig(organizationId: string) {
    let config = await this.prisma.websiteWidgetConfig.findUnique({
      where: { organizationId }
    });

    if (!config) {
      const firstAgent = await this.prisma.voiceAgent.findFirst({
        where: { organizationId, isActive: true },
        orderBy: { createdAt: 'asc' }
      });
      config = await this.prisma.websiteWidgetConfig.create({
        data: {
          organizationId,
          defaultAgentId: firstAgent?.id ?? null,
          publicKey: generateWidgetPublicKey(),
          enabled: true,
          allowedOrigins: [],
          allowAnyOrigin: false,
          brandTitle: 'EmperorNexus AI',
          welcomeMessage:
            'Hi! Ask a question, start a voice call, or request a callback on WhatsApp.',
          accentColor: '#963DFF',
          position: 'right',
          enableVoiceCall: true,
          enableAiChat: true,
          enableCallNow: true
        }
      });
    }

    return config;
  }

  private async formatPortalResponse(organizationId: string, config: any) {
    const availableAgents = await this.prisma.voiceAgent.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        name: true,
        languagePrimary: true,
        isActive: true
      }
    });

    const apiBaseUrl = (
      this.configService.get<string>('NEXT_PUBLIC_SITE_URL') || 'https://emperornexus.com'
    )
      .trim()
      .replace(/\/+$/, '');

    return {
      config,
      embedSnippet: this.buildEmbedSnippet(config.publicKey),
      apiBaseUrl,
      availableAgents
    };
  }

  async getPortalConfig(organizationId: string) {
    const config = await this.ensurePortalConfig(organizationId);
    return this.formatPortalResponse(organizationId, config);
  }

  async upsertPortalConfig(organizationId: string, dto: UpsertWebsiteWidgetDto) {
    const existing = await this.ensurePortalConfig(organizationId);

    if (dto.defaultAgentId) {
      const owned = await this.prisma.voiceAgent.findFirst({
        where: { id: dto.defaultAgentId, organizationId }
      });
      if (!owned) {
        throw new NotFoundException(
          `Voice agent '${dto.defaultAgentId}' not found in this workspace`
        );
      }
    }

    let sanitizedOrigins: string[] | undefined;
    if (dto.allowedOrigins !== undefined) {
      const normalizedSet = new Set<string>();
      for (const rawOrigin of dto.allowedOrigins) {
        const norm = normalizeOriginUrl(rawOrigin);
        if (!norm) {
          throw new BadRequestException(
            `Invalid origin '${rawOrigin}'. Each allowed origin must be a valid http:// or https:// URL.`
          );
        }
        normalizedSet.add(norm);
      }
      sanitizedOrigins = Array.from(normalizedSet);
    }

    const updated = await this.prisma.websiteWidgetConfig.update({
      where: { id: existing.id },
      data: {
        ...(dto.defaultAgentId !== undefined ? { defaultAgentId: dto.defaultAgentId } : {}),
        ...(dto.enabled !== undefined ? { enabled: dto.enabled } : {}),
        ...(sanitizedOrigins !== undefined ? { allowedOrigins: sanitizedOrigins } : {}),
        ...(dto.allowAnyOrigin !== undefined ? { allowAnyOrigin: dto.allowAnyOrigin } : {}),
        ...(dto.brandTitle !== undefined ? { brandTitle: dto.brandTitle.trim() } : {}),
        ...(dto.welcomeMessage !== undefined
          ? { welcomeMessage: dto.welcomeMessage.trim() }
          : {}),
        ...(dto.accentColor !== undefined ? { accentColor: dto.accentColor.trim() } : {}),
        ...(dto.position !== undefined ? { position: dto.position } : {}),
        ...(dto.enableVoiceCall !== undefined ? { enableVoiceCall: dto.enableVoiceCall } : {}),
        ...(dto.enableAiChat !== undefined ? { enableAiChat: dto.enableAiChat } : {}),
        ...(dto.enableCallNow !== undefined ? { enableCallNow: dto.enableCallNow } : {})
      }
    });

    return this.formatPortalResponse(organizationId, updated);
  }

  async rotatePublicKey(organizationId: string) {
    const existing = await this.ensurePortalConfig(organizationId);
    const updated = await this.prisma.websiteWidgetConfig.update({
      where: { id: existing.id },
      data: { publicKey: generateWidgetPublicKey() }
    });
    return this.formatPortalResponse(organizationId, updated);
  }
}
