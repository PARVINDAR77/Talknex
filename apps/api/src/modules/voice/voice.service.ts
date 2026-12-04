import { HttpException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'node:crypto';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CacheService } from '../../infrastructure/cache/cache.service';
import { TelephonyService } from '../telephony/telephony.service';
import { SipPoolService } from '../telephony/sip-pool.service';
import { WhatsAppCallingService } from '../whatsapp-calling/whatsapp-calling.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { LeadsQualificationService } from '../leads-qualification/leads-qualification.service';
import { AdminAiProvidersService } from '../admin/services/admin-ai-providers.service';
import { CallStatus, VoiceChannel } from '@talknex/shared';
import {
  BookAppointmentToolDto,
  CreateVoiceTokenRequestDto,
  SendWhatsAppBrochureToolDto,
  TransferHumanToolDto,
  VoiceCallCompletedRequestDto,
  VoiceCallStartedRequestDto
} from './dto/voice.dto';

@Injectable()
export class VoiceService {
  private readonly logger = new Logger(VoiceService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly cacheService: CacheService,
    private readonly telephonyService: TelephonyService,
    private readonly sipPoolService: SipPoolService,
    private readonly whatsAppService: WhatsAppCallingService,
    private readonly webhooksService: WebhooksService,
    private readonly leadsQualificationService: LeadsQualificationService,
    private readonly adminAiProvidersService: AdminAiProvidersService
  ) {}

  async listShowcaseAgents(industry?: string) {
    const where: Record<string, any> = {
      isPublicShowcase: true,
      isActive: true
    };
    if (industry && industry !== 'ALL') {
      where.industry = { contains: industry, mode: 'insensitive' };
    }

    const [agents, orgs, kbDocs, runtimeProviders] = await Promise.all([
      this.prisma.voiceAgent.findMany({
        where,
        orderBy: { createdAt: 'asc' }
      }),
      this.prisma.organization.findMany({
        select: { id: true, name: true, slug: true, industry: true }
      }),
      this.prisma.knowledgeDocument.findMany({
        where: { status: 'READY' },
        select: { id: true, organizationId: true, title: true }
      }),
      this.adminAiProvidersService.getRuntimeProvidersForVoiceEngine()
    ]);

    const orgById = new Map(orgs.map((o) => [o.id, o]));
    const docsByOrg = new Map<string, string[]>();
    for (const d of kbDocs) {
      const list = docsByOrg.get(d.organizationId) ?? [];
      list.push(d.title);
      docsByOrg.set(d.organizationId, list);
    }

    const activeStack = {
      stt: runtimeProviders.stt[0]?.name ?? 'Deepgram Nova-2',
      llm: runtimeProviders.llm[0]?.name ?? 'Groq Ultra-Fast',
      tts: runtimeProviders.tts[0]?.name ?? 'Sarvam Bulbul v2'
    };

    const sandboxMode = this.telephonyService.isSandboxMode();

    return {
      sandboxMode,
      activeStack,
      total: agents.length,
      items: agents.map((a: any) => {
        const org = orgById.get(a.organizationId);
        return {
          id: a.id,
          name: a.name,
          industry: a.industry,
          organizationName: org?.name ?? 'TalkNex Showcase',
          organizationSlug: org?.slug ?? null,
          languagePrimary: a.languagePrimary,
          supportedLanguages: Array.isArray(a.supportedLanguages) ? a.supportedLanguages : [a.languagePrimary],
          greetingMessage: a.greetingMessage,
          voiceId: a.voiceId,
          sampleQuestions: Array.isArray(a.sampleQuestions) ? a.sampleQuestions : [],
          knowledgeTopics: docsByOrg.get(a.organizationId) ?? []
        };
      })
    };
  }

  async getInternalRuntimeProviders() {
    return this.adminAiProvidersService.getRuntimeProvidersForVoiceEngine();
  }

  private async dispatchLiveKitAgent(params: {
    roomName: string;
    callRecordId: string;
    organizationId: string;
    agentId?: string | null;
    language: string;
    userId?: string;
    callerLabel?: string;
    maxDurationSeconds: number;
  }): Promise<boolean> {
    const voiceEngineUrl = this.configService
      .get<string>('VOICE_ENGINE_URL', 'http://voice-engine:8000')
      .replace(/\/$/, '');
    const internalSecret = this.configService.get<string>('INTERNAL_SERVICE_SECRET', '');

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(`${voiceEngineUrl}/internal/dispatch`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-TalkNex-Internal-Secret': internalSecret
        },
        body: JSON.stringify({
          callRecordId: params.callRecordId,
          organizationId: params.organizationId,
          agentId: params.agentId ?? null,
          roomName: params.roomName,
          channel: VoiceChannel.WEB_WEBRTC,
          callerNumber: params.callerLabel || 'web-webrtc',
          participantIdentity: 'web-caller',
          metadata: {
            language: params.language,
            userId: params.userId ?? null,
            callerLabel: params.callerLabel ?? null,
            maxDurationSeconds: params.maxDurationSeconds
          }
        }),
        signal: controller.signal
      });
      clearTimeout(timer);
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        this.logger.warn(`Voice engine dispatch returned HTTP ${res.status}: ${text}`);
        return false;
      }
      return true;
    } catch (err) {
      this.logger.warn(
        `Voice engine dispatch failed for room ${params.roomName}: ${err instanceof Error ? err.message : err}`
      );
      return false;
    }
  }

  async createWidgetOrTestToken(
    dto: CreateVoiceTokenRequestDto,
    options: {
      organizationId?: string;
      userId?: string;
      callerLabel?: string;
      clientIp?: string;
      isAuthenticatedTenant?: boolean;
    } = {}
  ) {
    // Public guest IP hourly rate limit (prevents free-tier abuse while letting authenticated tenants test freely)
    if (!options.isAuthenticatedTenant && options.clientIp) {
      const rateKey = `voice:public_demo_limit:${options.clientIp}`;
      const count = await this.cacheService.incrWithExpiry(rateKey, 3600);
      const maxPerHour = Number(this.configService.get<string>('PUBLIC_VOICE_DEMO_MAX_PER_HOUR', '12')) || 12;
      if (count > maxPerHour) {
        throw new HttpException(
          'Hourly live voice demo limit reached. Please try again in an hour or sign in for extended workspace testing.',
          HttpStatus.TOO_MANY_REQUESTS
        );
      }
    }

    const maxDurationSeconds = options.isAuthenticatedTenant ? 600 : 180;
    const roomName = `talknex-web-${crypto.randomUUID().slice(0, 12)}`;

    let agent: any = null;
    if (dto.agentId) {
      if (options.organizationId) {
        agent = await this.prisma.voiceAgent.findFirst({
          where: { id: dto.agentId, organizationId: options.organizationId }
        });
      }
      if (!agent) {
        // Allow public showcase agents to be invoked by any visitor or admin from /demo-studio
        agent = await this.prisma.voiceAgent.findFirst({
          where: { id: dto.agentId, isPublicShowcase: true, isActive: true }
        });
      }
      if (!agent) {
        throw new NotFoundException(`Voice agent '${dto.agentId}' not found`);
      }
    }

    const agentName = agent?.name ?? 'TalkNex AI Assistant';
    const organizationId = agent?.organizationId ?? options.organizationId ?? 'public-showcase';
    const language = dto.language || agent?.languagePrimary || 'hi-IN';

    // Pre-create CallRecord for real organizations so per-user/org attribution works even if call disconnects early
    let callRecordId = `web-${crypto.randomUUID().slice(0, 12)}`;
    if (organizationId && organizationId !== 'public-showcase') {
      const createdCall = await this.prisma.callRecord.create({
        data: {
          organizationId,
          agentId: agent?.id ?? null,
          userId: options.userId ?? null,
          callerLabel: options.callerLabel ?? dto.callerName?.trim() ?? 'Website Visitor',
          livekitRoomName: roomName,
          callerNumber: options.callerLabel ?? dto.callerName?.trim() ?? 'web-webrtc',
          agentName,
          direction: 'inbound',
          channel: (dto.channel || VoiceChannel.WEB_WEBRTC) as any,
          status: CallStatus.IN_PROGRESS as any,
          sttProvider: agent?.sttProvider ?? 'deepgram_nova2',
          llmProvider: agent?.llmProvider ?? 'groq_llama3',
          ttsProvider: agent?.ttsProvider ?? 'sarvam_tts',
          startedAt: new Date()
        }
      });
      callRecordId = createdCall.id;
    }

    const identity = `web-${crypto.randomUUID().slice(0, 8)}`;
    const tokenRes = await this.telephonyService.createLiveKitRoomToken({
      roomName,
      identity,
      name: dto.callerName?.trim() || options.callerLabel || 'Website Visitor',
      ttlSeconds: maxDurationSeconds,
      metadata: {
        callRecordId,
        organizationId,
        agentId: agent?.id ?? dto.agentId ?? null,
        userId: options.userId ?? null,
        callerLabel: options.callerLabel ?? null,
        channel: dto.channel || VoiceChannel.WEB_WEBRTC,
        language,
        maxDurationSeconds
      }
    });

    let dispatched = false;
    if (!tokenRes.sandboxMode) {
      dispatched = await this.dispatchLiveKitAgent({
        roomName,
        callRecordId,
        organizationId,
        agentId: agent?.id ?? dto.agentId ?? null,
        language,
        userId: options.userId,
        callerLabel: options.callerLabel,
        maxDurationSeconds
      });
    }

    const runtimeProviders = await this.adminAiProvidersService.getRuntimeProvidersForVoiceEngine();

    return {
      callRecordId,
      roomName,
      token: tokenRes.token,
      livekitUrl: tokenRes.livekitUrl,
      sandboxMode: tokenRes.sandboxMode,
      mode: tokenRes.sandboxMode ? ('sandbox' as const) : ('livekit' as const),
      dispatched,
      maxDurationSeconds,
      agentName,
      industry: agent?.industry ?? 'Enterprise',
      greetingMessage: agent?.greetingMessage ?? null,
      activeProviders: {
        stt: runtimeProviders.stt[0]?.name ?? 'Deepgram Nova-2',
        llm: runtimeProviders.llm[0]?.name ?? 'Groq Ultra-Fast',
        tts: runtimeProviders.tts[0]?.name ?? 'Sarvam Bulbul v2'
      }
    };
  }

  async getInternalAgentConfig(organizationId: string, agentId?: string) {
    if (agentId) {
      const agent = await this.prisma.voiceAgent.findFirst({
        where: { id: agentId, organizationId }
      });
      if (agent) {
        return agent;
      }
      const showcase = await this.prisma.voiceAgent.findFirst({
        where: { id: agentId, isPublicShowcase: true, isActive: true }
      });
      if (showcase) {
        return showcase;
      }
    }

    const firstActive = await this.prisma.voiceAgent.findFirst({
      where: { organizationId, isActive: true },
      orderBy: { createdAt: 'asc' }
    });
    if (firstActive) {
      return firstActive;
    }

    if (this.configService.get<string>('VOICE_SANDBOX_MODE', 'true') === 'true') {
      return {
        id: agentId || 'sandbox-agent',
        organizationId,
        name: 'TalkNex Sandbox Agent',
        industry: 'Enterprise',
        languagePrimary: 'hi-IN',
        supportedLanguages: ['hi-IN', 'gu-IN', 'en-IN'],
        systemPrompt:
          'You are a polite, concise Indian enterprise AI voice assistant speaking Hindi, Hinglish, Gujarati, or English.',
        greetingMessage:
          'नमस्ते! मैं TalkNex AI असिस्टेंट बोल रही हूँ। बताइए मैं आपकी क्या सहायता कर सकती हूँ?',
        sttProvider: 'deepgram_nova2',
        llmProvider: 'groq_llama3',
        ttsProvider: 'sarvam_tts',
        voiceId: 'anushka',
        creditMultiplierBps: 100,
        allowWhatsAppTransfer: true,
        transferPhoneNumber: null,
        isActive: true
      };
    }

    throw new NotFoundException('Voice agent configuration not found');
  }

  async markCallStarted(dto: VoiceCallStartedRequestDto) {
    if (dto.channel === VoiceChannel.PSTN_SIP) {
      this.sipPoolService.ensureHeartbeatForCall(dto.callRecordId);
    }

    const existing = await this.prisma.callRecord.findUnique({
      where: { id: dto.callRecordId }
    });

    if (existing) {
      return this.prisma.callRecord.update({
        where: { id: existing.id },
        data: {
          status: CallStatus.IN_PROGRESS as any,
          livekitRoomName: dto.livekitRoomName,
          ...(dto.userId ? { userId: dto.userId } : {}),
          ...(dto.callerLabel ? { callerLabel: dto.callerLabel } : {}),
          startedAt: existing.startedAt ?? new Date()
        }
      });
    }

    const agent = dto.agentId
      ? await this.prisma.voiceAgent.findFirst({
          where: { id: dto.agentId, organizationId: dto.organizationId }
        })
      : null;

    return this.prisma.callRecord.create({
      data: {
        id: dto.callRecordId,
        organizationId: dto.organizationId,
        agentId: agent?.id ?? dto.agentId ?? null,
        userId: dto.userId ?? null,
        callerLabel: dto.callerLabel ?? dto.callerNumber ?? null,
        campaignId: dto.campaignId ?? null,
        campaignLeadId: dto.campaignLeadId ?? null,
        livekitRoomName: dto.livekitRoomName,
        callerNumber: dto.callerNumber || 'unknown',
        agentName: agent?.name ?? 'TalkNex AI Agent',
        direction: 'inbound',
        channel: dto.channel as any,
        status: CallStatus.IN_PROGRESS as any,
        sttProvider: agent?.sttProvider ?? 'deepgram_nova2',
        llmProvider: agent?.llmProvider ?? 'groq_llama3',
        ttsProvider: agent?.ttsProvider ?? 'sarvam_tts',
        startedAt: new Date()
      }
    });
  }

  async markCallCompleted(dto: VoiceCallCompletedRequestDto) {
    const result = await this.leadsQualificationService.enqueueOrProcessPostCall(dto as any);

    // Record per-provider usage & update live remaining free-tier quota counters
    const existingCall = await this.prisma.callRecord
      .findUnique({ where: { id: dto.callRecordId } })
      .catch(() => null);

    const turns = Array.isArray(dto.turns) ? dto.turns : [];
    const estimatedInputTokens = turns.reduce((acc, t) => acc + Math.ceil((t.text?.length ?? 0) / 4), 0) + 250;
    const estimatedOutputTokens = turns
      .filter((t) => t.speaker === 'AGENT')
      .reduce((acc, t) => acc + Math.ceil((t.text?.length ?? 0) / 4), 0);
    const estimatedTtsChars = turns
      .filter((t) => t.speaker === 'AGENT')
      .reduce((acc, t) => acc + (t.text?.length ?? 0), 0);

    const usage = dto.providerUsage || {};
    await this.adminAiProvidersService
      .recordUsageEvents({
        callRecordId: dto.callRecordId,
        organizationId: dto.organizationId,
        userId: dto.userId ?? existingCall?.userId ?? undefined,
        callerLabel: dto.callerLabel ?? existingCall?.callerLabel ?? undefined,
        agentId: dto.agentId ?? existingCall?.agentId ?? undefined,
        sttAdapter: usage.sttAdapter ?? dto.sttProvider,
        sttSeconds: usage.sttSeconds ?? Math.max(0, dto.durationSeconds || 0),
        llmAdapter: usage.llmAdapter ?? dto.llmProvider,
        llmInputTokens: usage.llmInputTokens ?? estimatedInputTokens,
        llmOutputTokens: usage.llmOutputTokens ?? estimatedOutputTokens,
        ttsAdapter: usage.ttsAdapter ?? dto.ttsProvider,
        ttsCharacters: usage.ttsCharacters ?? estimatedTtsChars,
        fallbackUsed: usage.fallbackUsed,
        fallbackReason: usage.fallbackReason
      })
      .catch((err) => {
        this.logger.warn(
          `Provider usage attribution failed for call ${dto.callRecordId}: ${err instanceof Error ? err.message : err}`
        );
      });

    return result;
  }

  async bookAppointment(dto: BookAppointmentToolDto) {
    await this.prisma.auditLog.create({
      data: {
        action: 'VOICE_APPOINTMENT_BOOKED',
        entityType: 'CallRecord',
        entityId: dto.callRecordId,
        payload: {
          organizationId: dto.organizationId,
          agentId: dto.agentId ?? null,
          campaignLeadId: dto.campaignLeadId ?? null,
          customerName: dto.customerName,
          phoneNumber: dto.phoneNumber ?? null,
          preferredSlot: dto.preferredSlot,
          notes: dto.notes ?? ''
        }
      }
    });

    await this.webhooksService.enqueueEvent(dto.organizationId, 'appointment.booked', {
      callRecordId: dto.callRecordId,
      customerName: dto.customerName,
      phoneNumber: dto.phoneNumber ?? null,
      preferredSlot: dto.preferredSlot,
      notes: dto.notes ?? ''
    });

    return {
      booked: true,
      callRecordId: dto.callRecordId,
      customerName: dto.customerName,
      preferredSlot: dto.preferredSlot
    };
  }

  async sendWhatsAppBrochure(dto: SendWhatsAppBrochureToolDto) {
    return this.whatsAppService.sendPostCallBrochure(
      dto.organizationId,
      dto.phoneNumber,
      dto.templateName || 'brochure_followup'
    );
  }

  async transferHuman(dto: TransferHumanToolDto) {
    let targetPhone = dto.targetPhone;
    const callRecord = await this.prisma.callRecord.findFirst({
      where: { id: dto.callRecordId, organizationId: dto.organizationId }
    });

    if (!targetPhone && dto.channel === VoiceChannel.PSTN_SIP && callRecord?.agentId) {
      const agent = await this.prisma.voiceAgent.findFirst({
        where: { id: callRecord.agentId, organizationId: dto.organizationId }
      });
      targetPhone = agent?.transferPhoneNumber ?? undefined;
    }

    return this.telephonyService.transferHumanCall({
      callRecordId: dto.callRecordId,
      organizationId: dto.organizationId,
      roomName: dto.roomName,
      channel: dto.channel,
      participantIdentity: dto.participantIdentity,
      targetPhone,
      reason: dto.reason,
      callerNumber: callRecord?.callerNumber,
      agentName: callRecord?.agentName,
      sipReferExecuted: dto.sipReferExecuted
    });
  }
}
