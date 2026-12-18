import { HttpException, HttpStatus, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import * as crypto from 'node:crypto';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CacheService } from '../../infrastructure/cache/cache.service';
import { TelephonyService } from '../telephony/telephony.service';
import { SipPoolService } from '../telephony/sip-pool.service';
import { WhatsAppCallingService } from '../whatsapp-calling/whatsapp-calling.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { LeadsQualificationService } from '../leads-qualification/leads-qualification.service';
import { AdminAiProvidersService } from '../admin/services/admin-ai-providers.service';
import { ConvozaBridgeService } from '../convoza-bridge/convoza-bridge.service';
import { CAMPAIGNS_DIALER_QUEUE } from '../campaigns/campaigns.service';
import { CallStatus, VoiceChannel, normalizeVoiceAgentConfig } from '@talknex/shared';
import {
  BookAppointmentToolDto,
  CaptureQualifiedLeadToolDto,
  CreateVoiceTokenRequestDto,
  ScheduleCallbackToolDto,
  SendWhatsAppBrochureToolDto,
  ShowcaseChatRequestDto,
  TransferHumanToolDto,
  VoiceCallCompletedRequestDto,
  VoiceCallStartedRequestDto,
  WhatsAppTerminateMetaRequestDto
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
    private readonly adminAiProvidersService: AdminAiProvidersService,
    @Optional() @InjectQueue(CAMPAIGNS_DIALER_QUEUE) private readonly dialerQueue?: Queue,
    @Optional() private readonly convozaBridge?: ConvozaBridgeService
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

    const items = agents
      .map((a: any) => {
        const org = orgById.get(a.organizationId);
        return {
          id: a.id,
          name: a.name,
          industry: a.industry,
          organizationName: org?.name ?? 'EmperorNexus Showcase',
          organizationSlug: org?.slug ?? null,
          languagePrimary: a.languagePrimary,
          supportedLanguages: Array.isArray(a.supportedLanguages) ? a.supportedLanguages : [a.languagePrimary],
          greetingMessage: a.greetingMessage,
          voiceId: a.voiceId,
          sampleQuestions: Array.isArray(a.sampleQuestions) ? a.sampleQuestions : [],
          knowledgeTopics: docsByOrg.get(a.organizationId) ?? []
        };
      })
      .sort((a, b) => {
        const aFlagship =
          a.organizationSlug === 'emperor-nexus'
            ? 0
            : a.organizationSlug === 'emperor-smart-solutions'
              ? 1
              : 2;
        const bFlagship =
          b.organizationSlug === 'emperor-nexus'
            ? 0
            : b.organizationSlug === 'emperor-smart-solutions'
              ? 1
              : 2;
        return aFlagship - bFlagship;
      });

    return {
      sandboxMode,
      activeStack,
      total: items.length,
      items
    };
  }

  async getInternalRuntimeProviders() {
    return this.adminAiProvidersService.getRuntimeProvidersForVoiceEngine();
  }

  private static readonly ALLOWED_PREVIEW_VOICES = new Set([
    'priya',
    'ritu',
    'suhani',
    'simran',
    'tanya',
    'ishita',
    'shubh',
    'rohan',
    'kabir'
  ]);

  async getVoicePreviewAudio(
    voiceIdRaw: string,
    languageRaw?: string
  ): Promise<{ buffer: Buffer; mimeType: string; cached: boolean }> {
    const voiceId = (voiceIdRaw || 'priya').trim().toLowerCase();
    if (!VoiceService.ALLOWED_PREVIEW_VOICES.has(voiceId)) {
      throw new HttpException(`Unsupported voice preview '${voiceId}'`, HttpStatus.BAD_REQUEST);
    }
    const language = (languageRaw || 'hi-IN').trim().slice(0, 16) || 'hi-IN';
    const voiceEngineUrl = this.configService
      .get<string>('VOICE_ENGINE_URL', 'http://voice-engine:8081')
      .replace(/\/$/, '');
    const internalSecret = this.configService.get<string>('INTERNAL_SERVICE_SECRET', '');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(`${voiceEngineUrl}/internal/voice-preview`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-TalkNex-Internal-Secret': internalSecret
        },
        body: JSON.stringify({ voiceId, language }),
        signal: controller.signal
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new HttpException(
          `Voice preview unavailable (${res.status}): ${text.slice(0, 120)}`,
          HttpStatus.BAD_GATEWAY
        );
      }
      const data = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
        cached?: boolean;
      };
      if (!data.audioBase64) {
        throw new HttpException('Empty voice preview audio', HttpStatus.BAD_GATEWAY);
      }
      return {
        buffer: Buffer.from(data.audioBase64, 'base64'),
        mimeType: data.mimeType || 'audio/wav',
        cached: Boolean(data.cached)
      };
    } finally {
      clearTimeout(timer);
    }
  }

  private async dispatchLiveKitAgent(params: {
    roomName: string;
    callRecordId: string;
    organizationId: string;
    agentId?: string | null;
    language: string;
    voiceId?: string;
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
            voiceId: params.voiceId ?? null,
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
    const roomName = `emperornexus-web-${crypto.randomUUID().slice(0, 12)}`;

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

    const agentName = agent?.name ?? 'EmperorNexus AI Assistant';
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

    const requestedVoiceId =
      dto.voiceId && VoiceService.ALLOWED_PREVIEW_VOICES.has(dto.voiceId.trim().toLowerCase())
        ? dto.voiceId.trim().toLowerCase()
        : undefined;

    let dispatched = false;
    if (!tokenRes.sandboxMode) {
      dispatched = await this.dispatchLiveKitAgent({
        roomName,
        callRecordId,
        organizationId,
        agentId: agent?.id ?? dto.agentId ?? null,
        language,
        voiceId: requestedVoiceId,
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
        stt: runtimeProviders.stt[0]?.name ?? 'Groq Whisper Large v3 Turbo',
        llm: runtimeProviders.llm[0]?.name ?? 'Groq GPT-OSS 20B',
        tts: runtimeProviders.tts[0]?.name ?? 'Microsoft Indian Neural TTS'
      }
    };
  }

  async showcaseChat(
    dto: ShowcaseChatRequestDto,
    options: { organizationId?: string; userId?: string; callerLabel?: string } = {}
  ) {
    let agent: any = null;
    if (options.organizationId) {
      agent = await this.prisma.voiceAgent.findFirst({
        where: { id: dto.agentId, organizationId: options.organizationId }
      });
    }
    if (!agent) {
      agent = await this.prisma.voiceAgent.findFirst({
        where: { id: dto.agentId, isPublicShowcase: true, isActive: true }
      });
    }
    if (!agent) {
      throw new NotFoundException(`Voice agent '${dto.agentId}' not found`);
    }

    const [org, chunks, docs, runtimeProviders] = await Promise.all([
      this.prisma.organization.findUnique({
        where: { id: agent.organizationId },
        select: { id: true, name: true, industry: true }
      }),
      this.prisma.knowledgeChunk.findMany({
        where: { organizationId: agent.organizationId },
        select: { id: true, documentId: true, content: true },
        take: 40
      }),
      this.prisma.knowledgeDocument.findMany({
        where: { organizationId: agent.organizationId, status: 'READY' },
        select: { id: true, title: true }
      }),
      this.adminAiProvidersService.getRuntimeProvidersForVoiceEngine()
    ]);

    const docTitleById = new Map(docs.map((d) => [d.id, d.title]));
    const lastUserMsg =
      [...dto.messages].reverse().find((m) => m.role === 'user')?.content || '';
    const queryWords = lastUserMsg
      .toLowerCase()
      .split(/[^a-z0-9\u0900-\u097F\u0A80-\u0AFF]+/)
      .filter((w) => w.length >= 2);

    const rankedChunks = chunks
      .map((c) => {
        const lower = c.content.toLowerCase();
        const score = queryWords.reduce((acc, w) => acc + (lower.includes(w) ? 1 : 0), 0);
        return { ...c, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);

    const ragContext = rankedChunks.map((c) => `- ${c.content}`).join('\n');
    const knowledgeSources = Array.from(
      new Set(rankedChunks.map((c) => docTitleById.get(c.documentId)).filter(Boolean))
    ) as string[];

    const language = dto.language || agent.languagePrimary || 'hi-IN';
    const systemInstruction = [
      agent.systemPrompt,
      `Business Name: ${org?.name || 'EmperorNexus Client'} (${agent.industry}).`,
      `Preferred Language: ${language}. Mirror the caller's language naturally (Hindi, Gujarati, Hinglish, or Indian English).`,
      'Keep replies concise (2 to 4 natural spoken sentences) with accurate figures strictly from the Grounded Business Knowledge below. Do not use markdown tables or asterisks.',
      ragContext ? `Grounded Business Knowledge:\n${ragContext}` : ''
    ]
      .filter(Boolean)
      .join('\n\n');

    const llmCandidates = runtimeProviders.llm.filter((p) => Boolean(p.apiKey));
    const startMs = Date.now();
    let answer = '';
    let usedProvider = llmCandidates[0] || runtimeProviders.llm[0] || null;
    let usedModel = usedProvider?.defaultModel || 'openai/gpt-oss-20b';
    let promptTokens = Math.ceil((systemInstruction.length + lastUserMsg.length) / 4);
    let completionTokens = 60;
    let fallbackUsed = false;

    for (let i = 0; i < llmCandidates.length; i++) {
      const candidate = llmCandidates[i];
      if (!candidate.apiKey) continue;
      const adapter = candidate.adapterId.toLowerCase();
      const model = candidate.defaultModel || (adapter.includes('groq') ? 'openai/gpt-oss-20b' : adapter.includes('gemini') ? 'gemini-2.5-flash' : 'gpt-4o-mini');

      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 12000);

        if (adapter.includes('groq') || adapter.includes('openai')) {
          const url = adapter.includes('groq')
            ? 'https://api.groq.com/openai/v1/chat/completions'
            : 'https://api.openai.com/v1/chat/completions';
          const res = await fetch(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${candidate.apiKey}`
            },
            body: JSON.stringify({
              model,
              messages: [
                { role: 'system', content: systemInstruction },
                ...dto.messages.slice(-10).map((m) => ({ role: m.role, content: m.content }))
              ],
              temperature: 0.3,
              max_tokens: 260
            }),
            signal: controller.signal
          });
          clearTimeout(timeout);
          if (!res.ok) continue;
          const json: any = await res.json();
          const content = json?.choices?.[0]?.message?.content?.trim();
          if (content) {
            answer = content;
            usedProvider = candidate;
            usedModel = model;
            promptTokens = Number(json?.usage?.prompt_tokens ?? promptTokens);
            completionTokens = Number(json?.usage?.completion_tokens ?? Math.ceil(content.length / 4));
            fallbackUsed = i > 0;
            break;
          }
        } else if (adapter.includes('gemini')) {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(candidate.apiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: systemInstruction }] },
                contents: dto.messages.slice(-10).map((m) => ({
                  role: m.role === 'assistant' ? 'model' : 'user',
                  parts: [{ text: m.content }]
                })),
                generationConfig: { temperature: 0.3, maxOutputTokens: 260 }
              }),
              signal: controller.signal
            }
          );
          clearTimeout(timeout);
          if (!res.ok) continue;
          const json: any = await res.json();
          const parts = json?.candidates?.[0]?.content?.parts || [];
          const content = parts.map((p: any) => p.text || '').join('').trim();
          if (content) {
            answer = content;
            usedProvider = candidate;
            usedModel = model;
            completionTokens = Math.ceil(content.length / 4);
            fallbackUsed = i > 0;
            break;
          }
        }
      } catch (err) {
        this.logger.warn(
          `Showcase chat candidate ${candidate.adapterId} failed: ${err instanceof Error ? err.message : err}`
        );
      }
    }

    if (!answer) {
      answer =
        rankedChunks[0]?.content.slice(0, 320) ||
        agent.greetingMessage ||
        `Namaste! Thank you for contacting ${org?.name || agent.name}. How can I assist you today?`;
    }

    const latencyMs = Math.max(1, Date.now() - startMs);

    // Attribute LLM usage immediately to Super Admin quota ledger & "Who Used How Much"
    if (usedProvider) {
      await this.adminAiProvidersService
        .recordUsageEvents({
          organizationId: agent.organizationId,
          userId: options.userId,
          callerLabel: options.callerLabel,
          agentId: agent.id,
          llmAdapter: usedProvider.adapterId,
          llmInputTokens: promptTokens,
          llmOutputTokens: completionTokens,
          fallbackUsed
        })
        .catch(() => {});
    }

    return {
      answer,
      agentName: agent.name,
      industry: agent.industry,
      organizationName: org?.name || 'EmperorNexus Showcase',
      providerName: usedProvider?.name || 'Grounded Knowledge',
      model: usedModel,
      latencyMs,
      knowledgeSources
    };
  }

  async getInternalAgentConfig(organizationId: string, agentId?: string) {
    if (agentId) {
      const agent = await this.prisma.voiceAgent.findFirst({
        where: { id: agentId, organizationId }
      });
      if (agent) {
        return { ...agent, voiceConfig: normalizeVoiceAgentConfig((agent as any).voiceConfig) };
      }
      const showcase = await this.prisma.voiceAgent.findFirst({
        where: { id: agentId, isPublicShowcase: true, isActive: true }
      });
      if (showcase) {
        return { ...showcase, voiceConfig: normalizeVoiceAgentConfig((showcase as any).voiceConfig) };
      }
    }

    const firstActive = await this.prisma.voiceAgent.findFirst({
      where: { organizationId, isActive: true },
      orderBy: { createdAt: 'asc' }
    });
    if (firstActive) {
      return { ...firstActive, voiceConfig: normalizeVoiceAgentConfig((firstActive as any).voiceConfig) };
    }

    if (this.configService.get<string>('VOICE_SANDBOX_MODE', 'true') === 'true') {
      return {
        id: agentId || 'sandbox-agent',
        organizationId,
        name: 'EmperorNexus Sandbox Agent',
        industry: 'Enterprise',
        languagePrimary: 'hi-IN',
        supportedLanguages: ['hi-IN', 'gu-IN', 'en-IN'],
        systemPrompt:
          'You are a polite, concise Indian enterprise AI voice assistant speaking Hindi, Hinglish, Gujarati, or English.',
        greetingMessage:
          'नमस्ते! मैं EmperorNexus AI असिस्टेंट बोल रही हूँ। बताइए मैं आपकी क्या सहायता कर सकती हूँ?',
        sttProvider: 'deepgram_nova2',
        llmProvider: 'groq_llama3',
        ttsProvider: 'sarvam_tts',
        voiceId: 'anushka',
        voiceConfig: normalizeVoiceAgentConfig(undefined),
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
        agentName: agent?.name ?? 'EmperorNexus AI Agent',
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

  async captureQualifiedLead(dto: CaptureQualifiedLeadToolDto) {
    const cleanPhone = dto.phoneNumber.trim();
    const cleanName = dto.customerName.trim();
    const tempRaw = (dto.leadTemperature || 'HOT').toUpperCase();
    const temperature = (tempRaw === 'HOT' || tempRaw === 'WARM' || tempRaw === 'COLD' ? tempRaw : 'WARM') as any;
    const score = temperature === 'HOT' ? 92 : temperature === 'WARM' ? 75 : 45;

    // 1. Update CallRecord with the confirmed caller name + mobile number
    const existingCall = await this.prisma.callRecord.findFirst({
      where: { id: dto.callRecordId, organizationId: dto.organizationId }
    });
    if (existingCall) {
      await this.prisma.callRecord.update({
        where: { id: existingCall.id },
        data: {
          callerNumber: cleanPhone,
          callerLabel: `${cleanName} (${cleanPhone})`
        }
      });
    }

    // 2. Ensure an Inbound Sales Inquiries campaign exists so CampaignLead always lands in /app/leads
    let campaignId = dto.campaignId ?? existingCall?.campaignId ?? null;
    if (!campaignId) {
      const existingCamp = await this.prisma.campaign.findFirst({
        where: { organizationId: dto.organizationId, name: 'Inbound AI Sales Inquiries' }
      });
      if (existingCamp) {
        campaignId = existingCamp.id;
      } else {
        const fallbackAgentId =
          dto.agentId ??
          existingCall?.agentId ??
          (
            await this.prisma.voiceAgent.findFirst({
              where: { organizationId: dto.organizationId },
              select: { id: true }
            })
          )?.id;
        if (fallbackAgentId) {
          const createdCamp = await this.prisma.campaign.create({
            data: {
              organizationId: dto.organizationId,
              agentId: fallbackAgentId,
              name: 'Inbound AI Sales Inquiries',
              channel: (dto.channel || VoiceChannel.WEB_WEBRTC) as any,
              status: 'RUNNING' as any,
              totalLeads: 0,
              completedLeads: 0
            }
          });
          campaignId = createdCamp.id;
        }
      }
    }

    // 3. Upsert verified CampaignLead
    let campaignLeadId = dto.campaignLeadId ?? existingCall?.campaignLeadId ?? null;
    if (campaignId && !campaignLeadId) {
      const existingLead = await this.prisma.campaignLead.findFirst({
        where: { organizationId: dto.organizationId, campaignId, phoneNumber: cleanPhone }
      });
      if (existingLead) {
        await this.prisma.campaignLead.update({
          where: { id: existingLead.id },
          data: {
            name: cleanName,
            status: 'COMPLETED' as any,
            attempts: { increment: 1 },
            lastAttemptAt: new Date()
          }
        });
        campaignLeadId = existingLead.id;
      } else {
        const createdLead = await this.prisma.campaignLead.create({
          data: {
            organizationId: dto.organizationId,
            campaignId,
            name: cleanName,
            phoneNumber: cleanPhone,
            status: 'COMPLETED' as any,
            attempts: 1,
            lastAttemptAt: new Date()
          }
        });
        campaignLeadId = createdLead.id;
        await this.prisma.campaign.update({
          where: { id: campaignId },
          data: { totalLeads: { increment: 1 }, completedLeads: { increment: 1 } }
        });
      }
    }

    if (existingCall && campaignLeadId && existingCall.campaignLeadId !== campaignLeadId) {
      await this.prisma.callRecord.update({
        where: { id: existingCall.id },
        data: { campaignId, campaignLeadId }
      });
    }

    // 4. Upsert LeadQualification linked to the CallRecord (visible immediately in /app/leads)
    let qualificationId: string | null = null;
    if (existingCall) {
      const extractedData = {
        customerName: cleanName,
        phoneNumber: cleanPhone,
        phoneVerified: Boolean(dto.phoneConfirmed),
        companyName: dto.companyName || null,
        serviceInterest: dto.serviceInterest || 'Custom Software',
        preferredSlot: dto.preferredSlot || null,
        channel: dto.channel || existingCall.channel
      };
      const existingQual = await this.prisma.leadQualification.findUnique({
        where: { callRecordId: existingCall.id }
      });
      if (existingQual) {
        const updated = await this.prisma.leadQualification.update({
          where: { id: existingQual.id },
          data: {
            campaignLeadId,
            temperature,
            score,
            budget: dto.budgetRange || existingQual.budget,
            need: dto.serviceInterest || existingQual.need,
            timeline: dto.timeline || existingQual.timeline,
            summary: dto.projectSummary || existingQual.summary,
            nextAction: dto.preferredSlot
              ? `Discovery call booked: ${dto.preferredSlot} · Send WhatsApp summary to ${cleanPhone}`
              : `Send custom scope & WhatsApp portfolio to ${cleanPhone}`,
            extractedData
          }
        });
        qualificationId = updated.id;
      } else {
        const created = await this.prisma.leadQualification.create({
          data: {
            organizationId: dto.organizationId,
            callRecordId: existingCall.id,
            campaignLeadId,
            temperature,
            score,
            budget: dto.budgetRange || null,
            authority: dto.companyName ? `Decision Maker (${dto.companyName})` : 'Direct Inquiry',
            need: dto.serviceInterest || 'Custom Software',
            timeline: dto.timeline || null,
            languageDetected: 'hinglish',
            summary:
              dto.projectSummary ||
              `${cleanName} enquired about ${dto.serviceInterest || 'software development'} (${cleanPhone}).`,
            nextAction: dto.preferredSlot
              ? `Discovery call booked: ${dto.preferredSlot} · Send WhatsApp summary to ${cleanPhone}`
              : `Send custom scope & WhatsApp portfolio to ${cleanPhone}`,
            extractedData,
            crmSyncStatus: 'SYNCED'
          }
        });
        qualificationId = created.id;
      }
    }

    await this.prisma.auditLog.create({
      data: {
        action: 'VOICE_VERIFIED_LEAD_CAPTURED',
        entityType: 'CallRecord',
        entityId: dto.callRecordId,
        payload: {
          organizationId: dto.organizationId,
          customerName: cleanName,
          phoneNumber: cleanPhone,
          phoneConfirmed: Boolean(dto.phoneConfirmed),
          companyName: dto.companyName ?? null,
          serviceInterest: dto.serviceInterest ?? null,
          budgetRange: dto.budgetRange ?? null,
          timeline: dto.timeline ?? null,
          preferredSlot: dto.preferredSlot ?? null,
          leadTemperature: temperature,
          campaignLeadId,
          qualificationId
        }
      }
    });

    await this.webhooksService.enqueueEvent(dto.organizationId, 'lead.qualified.verified', {
      callRecordId: dto.callRecordId,
      campaignLeadId,
      qualificationId,
      customerName: cleanName,
      phoneNumber: cleanPhone,
      phoneConfirmed: Boolean(dto.phoneConfirmed),
      companyName: dto.companyName ?? null,
      serviceInterest: dto.serviceInterest ?? null,
      budgetRange: dto.budgetRange ?? null,
      timeline: dto.timeline ?? null,
      preferredSlot: dto.preferredSlot ?? null,
      projectSummary: dto.projectSummary ?? null,
      leadTemperature: temperature
    });

    return {
      saved: true,
      phoneVerified: Boolean(dto.phoneConfirmed),
      callRecordId: dto.callRecordId,
      campaignLeadId,
      qualificationId,
      customerName: cleanName,
      phoneNumber: cleanPhone,
      leadTemperature: temperature
    };
  }

  async scheduleCallback(dto: ScheduleCallbackToolDto) {
    const parsedTime = new Date(dto.scheduledForIso);
    const scheduledDate = Number.isNaN(parsedTime.getTime())
      ? new Date(Date.now() + (dto.delayMinutes || 120) * 60_000)
      : parsedTime;
    const cleanReason = (dto.reason || 'Caller busy — requested callback later').trim().slice(0, 300);

    const existingCall = await this.prisma.callRecord.findFirst({
      where: { id: dto.callRecordId, organizationId: dto.organizationId }
    });

    const cleanPhone = (dto.phoneNumber || existingCall?.callerNumber || '').trim();
    const cleanName = (dto.customerName || existingCall?.callerLabel || 'Prospect').trim().slice(0, 100);

    if (existingCall) {
      await this.prisma.callRecord.update({
        where: { id: existingCall.id },
        data: { endedReason: 'CALLBACK_SCHEDULED' }
      });
    }

    let campaignId = dto.campaignId || existingCall?.campaignId || null;
    let campaignLeadId = dto.campaignLeadId || existingCall?.campaignLeadId || null;

    if (campaignLeadId) {
      const lead = await this.prisma.campaignLead.findFirst({
        where: { id: campaignLeadId, organizationId: dto.organizationId }
      });
      if (lead) {
        const prevFields = (lead.customFields as Record<string, unknown>) || {};
        await this.prisma.campaignLead.update({
          where: { id: lead.id },
          data: {
            status: 'PENDING',
            nextRetryAt: scheduledDate,
            customFields: {
              ...prevFields,
              callbackScheduledAt: scheduledDate.toISOString(),
              callbackLabelIst: dto.scheduledLabelIst,
              callbackReason: cleanReason,
              lastCallRecordId: dto.callRecordId
            }
          }
        });
        campaignId = lead.campaignId;
      }
    } else if (cleanPhone && cleanPhone !== 'web-demo-visitor') {
      const agentId = dto.agentId || existingCall?.agentId || null;
      if (!campaignId && agentId) {
        const existingCampaign = await this.prisma.campaign.findFirst({
          where: { organizationId: dto.organizationId, agentId },
          orderBy: { createdAt: 'asc' }
        });
        if (existingCampaign) {
          campaignId = existingCampaign.id;
        } else {
          const createdCampaign = await this.prisma.campaign.create({
            data: {
              organizationId: dto.organizationId,
              agentId,
              name: 'Inbound Voice Inquiries & Callbacks',
              channel: VoiceChannel.WEB_WEBRTC,
              status: 'RUNNING',
              totalLeads: 0,
              completedLeads: 0
            }
          });
          campaignId = createdCampaign.id;
        }
      }

      if (campaignId) {
        const existingLead = await this.prisma.campaignLead.findFirst({
          where: {
            organizationId: dto.organizationId,
            campaignId,
            phoneNumber: cleanPhone
          }
        });
        const callbackFields = {
          callbackScheduledAt: scheduledDate.toISOString(),
          callbackLabelIst: dto.scheduledLabelIst,
          callbackReason: cleanReason,
          lastCallRecordId: dto.callRecordId
        };
        if (existingLead) {
          const prevFields = (existingLead.customFields as Record<string, unknown>) || {};
          await this.prisma.campaignLead.update({
            where: { id: existingLead.id },
            data: {
              name: cleanName || existingLead.name,
              status: 'PENDING',
              nextRetryAt: scheduledDate,
              customFields: { ...prevFields, ...callbackFields }
            }
          });
          campaignLeadId = existingLead.id;
        } else {
          const createdLead = await this.prisma.campaignLead.create({
            data: {
              organizationId: dto.organizationId,
              campaignId,
              name: cleanName,
              phoneNumber: cleanPhone,
              status: 'PENDING',
              nextRetryAt: scheduledDate,
              customFields: callbackFields
            }
          });
          campaignLeadId = createdLead.id;
          await this.prisma.campaign.update({
            where: { id: campaignId },
            data: { totalLeads: { increment: 1 } }
          });
        }
      }
    }

    if (existingCall) {
      const existingQual = await this.prisma.leadQualification.findUnique({
        where: { callRecordId: existingCall.id }
      });
      const nextAction = `Callback scheduled for ${dto.scheduledLabelIst} · ${cleanReason}`;
      const callbackExtracted = {
        customerName: cleanName,
        phoneNumber: cleanPhone || null,
        callbackScheduledAt: scheduledDate.toISOString(),
        callbackLabelIst: dto.scheduledLabelIst,
        callbackReason: cleanReason
      };
      if (existingQual) {
        const prevExtracted = (existingQual.extractedData as Record<string, unknown>) || {};
        await this.prisma.leadQualification.update({
          where: { id: existingQual.id },
          data: {
            campaignLeadId: campaignLeadId || existingQual.campaignLeadId,
            nextAction,
            extractedData: { ...prevExtracted, ...callbackExtracted }
          }
        });
      } else {
        await this.prisma.leadQualification.create({
          data: {
            organizationId: dto.organizationId,
            callRecordId: existingCall.id,
            campaignLeadId,
            temperature: 'WARM',
            score: 65,
            summary: `${cleanName} requested a callback for ${dto.scheduledLabelIst} (${cleanReason}).`,
            nextAction,
            extractedData: callbackExtracted,
            crmSyncStatus: 'PENDING'
          }
        });
      }
    }

    // For live outbound PSTN_SIP or WHATSAPP campaign leads, enqueue a delayed BullMQ redial job!
    let autoRedialQueued = false;
    const effectiveChannel = dto.channel || existingCall?.channel || VoiceChannel.WEB_WEBRTC;
    const delayMs = Math.max(0, scheduledDate.getTime() - Date.now());
    if (
      this.dialerQueue &&
      campaignId &&
      campaignLeadId &&
      (effectiveChannel === VoiceChannel.PSTN_SIP || effectiveChannel === VoiceChannel.WHATSAPP)
    ) {
      try {
        await this.dialerQueue.add(
          'dial-lead',
          {
            organizationId: dto.organizationId,
            campaignId,
            leadId: campaignLeadId
          },
          {
            delay: Math.max(60_000, delayMs),
            jobId: `callback-${campaignLeadId}-${scheduledDate.getTime()}`,
            attempts: 3,
            backoff: { type: 'exponential', delay: 30_000 },
            removeOnComplete: 500,
            removeOnFail: 500
          }
        );
        autoRedialQueued = true;
      } catch (queueErr) {
        this.logger.warn(`Unable to enqueue delayed callback redial: ${String(queueErr)}`);
      }
    }

    await this.prisma.auditLog.create({
      data: {
        action: 'VOICE_CALLBACK_SCHEDULED',
        entityType: 'CallRecord',
        entityId: dto.callRecordId,
        payload: {
          organizationId: dto.organizationId,
          campaignId,
          campaignLeadId,
          customerName: cleanName,
          phoneNumber: cleanPhone || null,
          scheduledForIso: scheduledDate.toISOString(),
          scheduledLabelIst: dto.scheduledLabelIst,
          reason: cleanReason,
          channel: effectiveChannel,
          autoRedialQueued
        }
      }
    });

    await this.webhooksService.enqueueEvent(dto.organizationId, 'callback.scheduled', {
      callRecordId: dto.callRecordId,
      campaignId,
      campaignLeadId,
      customerName: cleanName,
      phoneNumber: cleanPhone || null,
      scheduledForIso: scheduledDate.toISOString(),
      scheduledLabelIst: dto.scheduledLabelIst,
      reason: cleanReason,
      autoRedialQueued
    });

    return {
      scheduled: true,
      callRecordId: dto.callRecordId,
      campaignId,
      campaignLeadId,
      scheduledForIso: scheduledDate.toISOString(),
      scheduledLabelIst: dto.scheduledLabelIst,
      autoRedialQueued
    };
  }

  async sendWhatsAppBrochure(dto: SendWhatsAppBrochureToolDto) {
    if (dto.assetType || dto.caption || !dto.templateName || dto.templateName === 'brochure_followup') {
      return this.whatsAppService.sendBrandAssets({
        organizationId: dto.organizationId,
        toNumber: dto.phoneNumber,
        assetType: dto.assetType || 'plan_brochure',
        caption: dto.caption,
        callRecordId: dto.callRecordId
      });
    }
    return this.whatsAppService.sendPostCallBrochure(
      dto.organizationId,
      dto.phoneNumber,
      dto.templateName,
      dto.callRecordId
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

  async terminateWhatsAppMetaCall(dto: WhatsAppTerminateMetaRequestDto) {
    if (!this.convozaBridge) {
      return { pushed: false, reason: 'bridge_unavailable' };
    }
    return this.convozaBridge.pushWhatsAppTerminateToConvoza(dto.organizationId, {
      sessionId: dto.sessionId,
      callRecordId: dto.callRecordId,
      reason: dto.reason
    });
  }
}
