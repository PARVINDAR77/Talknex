import { Injectable, Logger, Optional } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { BrandMediaAttachment } from '@talknex/shared';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { KnowledgeService } from '../knowledge/knowledge.service';
import { AgentToolsService } from '../agent-tools/agent-tools.service';
import { AdminAiProvidersService } from '../admin/services/admin-ai-providers.service';
import { BRAND_ASSET_KEYS, resolveBrandAssets } from '../whatsapp-calling/brand-assets';

export interface UnifiedChatReplyInput {
  message: string;
  agentId?: string;
  conversationId?: string;
  contactPhone?: string;
  contactName?: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  handoffKeywords?: string[];
  handoffMessage?: string;
}

export interface UnifiedChatReplyOutput {
  reply: string;
  agentId: string;
  agentName: string;
  languageDetected: string;
  matchedSources: string[];
  ragSource: 'redis_cache' | 'postgres_hybrid' | 'none';
  toolsExecuted: Array<{ toolName: string; ok: boolean; durationMs: number }>;
  handoffTriggered: boolean;
  handoffReason?: string;
  latencyMs: number;
  mediaAttachments?: BrandMediaAttachment[];
}

const LIVE_GROQ_MODELS = ['qwen/qwen3.8-27b', 'openai/gpt-oss-20b', 'openai/gpt-oss-120b'];
const BLOCKED_GROQ_MODELS = new Set(['allam-2-7b', 'llama-3.1-8b-instant']);

const DEFAULT_ESCALATION_PHRASES = [
  'talk to human',
  'speak to human',
  'human agent',
  'real person',
  'transfer to agent',
  'speak to manager',
  'talk to manager',
  'insaan se baat',
  'agent se baat',
  'manager se baat',
  'human se baat'
];

export function detectCustomerLanguage(text: string): string {
  const sample = (text || '').trim();
  if (!sample) return 'en-IN';
  if (/[\u0A80-\u0AFF]/.test(sample)) return 'gu-IN';
  if (/[\u0900-\u097F]/.test(sample)) return 'hi-IN';

  const lower = sample.toLowerCase();
  const hinglishHits = [
    'kya',
    'hai',
    'haan',
    'nahi',
    'mera',
    'meri',
    'kitna',
    'kab',
    'kahan',
    'kaise',
    'batao',
    'bataiye',
    'chahiye',
    'karna',
    'order kaha',
    'ruko',
    'dhanyawad',
    'shukriya',
    'namaste',
    'bhai',
    'ji'
  ].filter((w) => new RegExp(`\\b${w}\\b`, 'i').test(lower)).length;

  if (hinglishHits >= 2) return 'hinglish';
  return 'en-IN';
}

function stripThinkingTags(raw: string): string {
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^\s+|\s+$/g, '');
}

@Injectable()
export class ConvozaChatBrainService {
  private readonly logger = new Logger(ConvozaChatBrainService.name);
  private readonly circuitOpenedUntil = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    @Optional() private readonly knowledgeService?: KnowledgeService,
    @Optional() private readonly agentToolsService?: AgentToolsService,
    @Optional() private readonly adminAiProvidersService?: AdminAiProvidersService,
    @Optional() private readonly moduleRef?: ModuleRef
  ) {}

  private isCircuitOpen(providerKey: string): boolean {
    const until = this.circuitOpenedUntil.get(providerKey);
    if (!until) return false;
    if (Date.now() >= until) {
      this.circuitOpenedUntil.delete(providerKey);
      return false;
    }
    return true;
  }

  private tripCircuit(providerKey: string, cooldownMs: number) {
    this.circuitOpenedUntil.set(providerKey, Date.now() + cooldownMs);
  }

  private async resolveChatAgent(organizationId: string, requestedAgentId?: string) {
    if (requestedAgentId) {
      const explicit = await this.prisma.voiceAgent.findFirst({
        where: { id: requestedAgentId, organizationId }
      });
      if (explicit) return explicit;
    }

    const active = await this.prisma.voiceAgent.findFirst({
      where: { organizationId, isActive: true },
      orderBy: { createdAt: 'asc' }
    });
    if (active) return active;

    return this.prisma.voiceAgent.findFirst({
      where: { organizationId },
      orderBy: { createdAt: 'asc' }
    });
  }

  private async resolveLlmCandidates(): Promise<
    Array<{ key: string; url: string; apiKey: string; model: string }>
  > {
    const candidates: Array<{ key: string; url: string; apiKey: string; model: string }> = [];

    if (this.adminAiProvidersService) {
      try {
        const runtime = await this.adminAiProvidersService.getRuntimeProvidersForVoiceEngine();
        for (const provider of runtime.llm || []) {
          if (provider.quotaExhausted || !provider.apiKey) continue;
          const adapter = String(provider.adapterId || '').toLowerCase();
          if (adapter.includes('groq')) {
            const preferred = [
              ...(provider.supportedModels || []),
              ...LIVE_GROQ_MODELS
            ].filter((m) => m && !BLOCKED_GROQ_MODELS.has(m));
            const uniqueModels = Array.from(new Set(preferred));
            for (const model of uniqueModels.slice(0, 3)) {
              candidates.push({
                key: `groq:${model}`,
                url: 'https://api.groq.com/openai/v1/chat/completions',
                apiKey: provider.apiKey,
                model
              });
            }
          } else if (adapter.includes('openai')) {
            candidates.push({
              key: `openai:${provider.defaultModel || 'gpt-4o-mini'}`,
              url: provider.endpointUrl || 'https://api.openai.com/v1/chat/completions',
              apiKey: provider.apiKey,
              model: provider.defaultModel || 'gpt-4o-mini'
            });
          } else if (provider.endpointUrl && provider.defaultModel) {
            const url = provider.endpointUrl.endsWith('/chat/completions')
              ? provider.endpointUrl
              : `${provider.endpointUrl.replace(/\/$/, '')}/chat/completions`;
            candidates.push({
              key: `${adapter}:${provider.defaultModel}`,
              url,
              apiKey: provider.apiKey,
              model: provider.defaultModel
            });
          }
        }
      } catch (err) {
        this.logger.warn(
          `Runtime LLM provider lookup failed, falling back to env keys: ${err instanceof Error ? err.message : err}`
        );
      }
    }

    const envGroq = this.configService.get<string>('GROQ_API_KEY')?.trim();
    if (envGroq && !candidates.some((c) => c.key.startsWith('groq:'))) {
      for (const model of LIVE_GROQ_MODELS) {
        candidates.push({
          key: `groq:${model}`,
          url: 'https://api.groq.com/openai/v1/chat/completions',
          apiKey: envGroq,
          model
        });
      }
    }

    const envOpenAi = this.configService.get<string>('OPENAI_API_KEY')?.trim();
    if (envOpenAi && !candidates.some((c) => c.key.startsWith('openai:'))) {
      candidates.push({
        key: 'openai:gpt-4o-mini',
        url: 'https://api.openai.com/v1/chat/completions',
        apiKey: envOpenAi,
        model: 'gpt-4o-mini'
      });
    }

    return candidates.filter((c) => !this.isCircuitOpen(c.key));
  }

  private async invokeChatCompletion(
    candidates: Array<{ key: string; url: string; apiKey: string; model: string }>,
    messages: Array<Record<string, unknown>>,
    tools: Array<Record<string, unknown>>,
    timeoutMs: number
  ): Promise<{ content: string; toolCalls: Array<{ id: string; name: string; arguments: string }> } | null> {
    for (const candidate of candidates) {
      if (this.isCircuitOpen(candidate.key)) continue;
      try {
        const body: Record<string, unknown> = {
          model: candidate.model,
          messages,
          temperature: 0.35,
          max_tokens: 450
        };
        if (tools.length > 0) {
          body.tools = tools;
          body.tool_choice = 'auto';
        }

        const res = await fetch(candidate.url, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${candidate.apiKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(Math.max(2000, timeoutMs))
        });

        if (res.status === 402 || res.status === 401 || res.status === 404) {
          this.tripCircuit(candidate.key, 30 * 60 * 1000);
          continue;
        }
        if (res.status === 429 || res.status >= 500) {
          this.tripCircuit(candidate.key, 45 * 1000);
          continue;
        }
        if (!res.ok) {
          continue;
        }

        const data = (await res.json()) as any;
        const msg = data?.choices?.[0]?.message;
        if (!msg) continue;

        const rawToolCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
        const toolCalls = rawToolCalls
          .map((tc: any) => ({
            id: String(tc.id || `tc_${Date.now()}`),
            name: String(tc.function?.name || ''),
            arguments: String(tc.function?.arguments || '{}')
          }))
          .filter((tc: any) => Boolean(tc.name));

        const content = stripThinkingTags(String(msg.content || ''));
        if (content || toolCalls.length > 0) {
          return { content, toolCalls };
        }
      } catch (err) {
        this.logger.warn(
          `Unified Chat Brain LLM candidate ${candidate.key} failed: ${err instanceof Error ? err.message : err}`
        );
      }
    }
    return null;
  }

  async generateUnifiedChatReply(
    organizationId: string,
    dto: UnifiedChatReplyInput
  ): Promise<UnifiedChatReplyOutput> {
    const startMs = Date.now();
    const message = String(dto.message || '').trim();
    const languageDetected = detectCustomerLanguage(message);

    const [agent, org] = await Promise.all([
      this.resolveChatAgent(organizationId, dto.agentId),
      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { id: true, name: true }
      })
    ]);

    const agentId = agent?.id || 'default';
    const agentName = agent?.name || org?.name || 'AI Assistant';

    // 1. Deterministic Human Escalation Check
    const lowerMsg = message.toLowerCase();
    const escalationKeywords = Array.from(
      new Set([
        ...DEFAULT_ESCALATION_PHRASES,
        ...(dto.handoffKeywords || []).map((k) => k.trim().toLowerCase()).filter(Boolean)
      ])
    );
    const matchedEscalation = escalationKeywords.find((kw) => kw && lowerMsg.includes(kw));
    if (matchedEscalation) {
      const handoffReply =
        dto.handoffMessage?.trim() ||
        (languageDetected === 'hi-IN'
          ? 'बिल्कुल, मैं आपको अभी हमारी टीम के प्रतिनिधि से जोड़ रहा हूँ। कृपया एक क्षण प्रतीक्षा करें।'
          : languageDetected === 'gu-IN'
            ? 'ચોક્કસ, હું તમને હમણાં અમારી ટીમના પ્રતિનિધિ સાથે જોડું છું. કૃપા કરીને થોડી રાહ જુઓ.'
            : languageDetected === 'hinglish'
              ? 'Bilkul, main aapko abhi hamari team ke specialist se connect kar raha hoon. Ek minute rukiyega.'
              : 'Of course! I am connecting you with a specialist on our team right away.');

      return {
        reply: handoffReply,
        agentId,
        agentName,
        languageDetected,
        matchedSources: [],
        ragSource: 'none',
        toolsExecuted: [],
        handoffTriggered: true,
        handoffReason: `Escalation requested: "${matchedEscalation}"`,
        latencyMs: Date.now() - startMs
      };
    }

    // 2. Fast Redis-Cached Hybrid RAG + Dynamic External API Tools (in parallel!)
    const [ragHits, runtimeTools] = await Promise.all([
      this.knowledgeService
        ? this.knowledgeService
            .searchHybridForChat(organizationId, agent?.id ?? null, message, 5)
            .catch(() => [])
        : Promise.resolve([]),
      this.agentToolsService
        ? this.agentToolsService
            .getRuntimeToolDefinitionsForAgent(organizationId, agent?.id ?? null)
            .catch(() => [])
        : Promise.resolve([])
    ]);

    const ragSource: 'redis_cache' | 'postgres_hybrid' | 'none' =
      ragHits.length > 0 ? ragHits[0].source : 'none';
    const matchedSources = Array.from(
      new Set(
        ragHits
          .map((h) => String((h.metadata as any)?.title || '').trim())
          .filter(Boolean)
      )
    );
    const knowledgeBlock =
      ragHits.length > 0
        ? ragHits
            .map((h, i) => {
              const title = String((h.metadata as any)?.title || `Knowledge ${i + 1}`);
              return `[${i + 1}] (${title}) ${h.content}`;
            })
            .join('\n')
        : 'No matching knowledge base entries found for this specific message.';

    const languageInstruction =
      languageDetected === 'hi-IN'
        ? 'Reply naturally in warm, concise Hindi (Devanagari script).'
        : languageDetected === 'gu-IN'
          ? 'Reply naturally in warm, concise Gujarati (Gujarati script).'
          : languageDetected === 'hinglish'
            ? 'Reply naturally in warm, concise Hinglish (Hindi in Roman script matching the customer).'
            : 'Reply naturally in warm, concise English.';

    const systemPrompt = [
      agent?.systemPrompt || `You are ${agentName}, a helpful WhatsApp customer assistant for ${org?.name || 'our business'}.`,
      `\nWHATSAPP CHAT RULES:`,
      `- ${languageInstruction}`,
      `- Keep replies concise, friendly, and formatted cleanly for WhatsApp (2-4 short sentences or neat bullet points).`,
      `- Use the Verified Knowledge Base facts below. Never invent prices, order statuses, or policies.`,
      `- If the customer asks about live order status, tracking, booking, or account records and a matching tool is available, ALWAYS call that tool instead of guessing.`,
      `- If the customer is upset or explicitly needs a human agent, end your message with [HANDOFF].`,
      dto.contactName ? `- Customer Name: ${dto.contactName}` : '',
      `\nVERIFIED KNOWLEDGE BASE:\n${knowledgeBlock}`
    ]
      .filter(Boolean)
      .join('\n');

    const openAiTools: Array<Record<string, unknown>> = [
      ...runtimeTools.map((t) => ({
        type: 'function',
        function: {
          name: t.name,
          description: t.description,
          parameters: t.parametersSchema || { type: 'object', properties: {} }
        }
      })),
      {
        type: 'function',
        function: {
          name: 'send_whatsapp_brochure',
          description:
            'Send branded EmperorNexus pricing brochure, feature cards, or visual setup guide images/PDF to the customer on WhatsApp or attach them to the chat reply.',
          parameters: {
            type: 'object',
            properties: {
              asset_type: {
                type: 'string',
                enum: [...BRAND_ASSET_KEYS],
                description:
                  'Which branded EmperorNexus asset or bundle to share (plan_brochure, plan_brochure_pdf, feature_voice_calls, feature_ai_chat, feature_script_api, setup_script_embed, setup_call_now, all_features, all_setup_guides).'
              },
              caption: {
                type: 'string',
                description: 'Optional short friendly caption accompanying the asset.'
              }
            },
            required: ['asset_type']
          }
        }
      }
    ];

    const messages: Array<Record<string, unknown>> = [
      { role: 'system', content: systemPrompt },
      ...(dto.history || []).slice(-8).map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: String(m.content || '').slice(0, 1000)
      })),
      { role: 'user', content: message }
    ];

    const candidates = await this.resolveLlmCandidates();
    const toolsExecuted: Array<{ toolName: string; ok: boolean; durationMs: number }> = [];
    const mediaAttachments: BrandMediaAttachment[] = [];
    let finalReply = '';
    let handoffTriggered = false;
    let handoffReason: string | undefined;

    // 3. Multi-Round LLM Tool-Calling Loop (max 2 tool rounds, total budget <= 10s)
    const totalBudgetMs = 10000;
    for (let round = 0; round < 3; round++) {
      const remainingMs = totalBudgetMs - (Date.now() - startMs);
      if (remainingMs < 1500) break;

      const allowToolsThisRound = round < 2 && openAiTools.length > 0;
      const llmRes = await this.invokeChatCompletion(
        candidates,
        messages,
        allowToolsThisRound ? openAiTools : [],
        Math.min(remainingMs, 6000)
      );

      if (!llmRes) break;

      if (llmRes.toolCalls.length > 0 && allowToolsThisRound) {
        messages.push({
          role: 'assistant',
          content: llmRes.content || null,
          tool_calls: llmRes.toolCalls.map((tc) => ({
            id: tc.id,
            type: 'function',
            function: { name: tc.name, arguments: tc.arguments }
          }))
        });

        for (const tc of llmRes.toolCalls.slice(0, 3)) {
          let parsedArgs: Record<string, unknown> = {};
          try {
            const raw = JSON.parse(tc.arguments || '{}');
            if (raw && typeof raw === 'object') parsedArgs = raw;
          } catch {
            parsedArgs = {};
          }

          if (tc.name === 'send_whatsapp_brochure') {
            const assetStartMs = Date.now();
            const siteBase = this.configService.get<string>(
              'NEXT_PUBLIC_SITE_URL',
              'https://emperornexus.com'
            );
            const assetTypeArg =
              typeof parsedArgs.asset_type === 'string'
                ? parsedArgs.asset_type
                : typeof parsedArgs.assetType === 'string'
                  ? parsedArgs.assetType
                  : 'plan_brochure';
            const captionArg =
              typeof parsedArgs.caption === 'string' ? parsedArgs.caption : undefined;
            const resolved = resolveBrandAssets(assetTypeArg, captionArg, siteBase);
            for (const item of resolved) {
              if (!mediaAttachments.some((m) => m.assetKey === item.assetKey)) {
                mediaAttachments.push(item);
              }
            }

            let dispatchedWhatsApp = false;
            if (dto.contactPhone?.trim()) {
              try {
                const { ConvozaBridgeService } = await import('./convoza-bridge.service');
                const bridge = this.moduleRef?.get(ConvozaBridgeService, { strict: false });
                if (bridge) {
                  for (const asset of resolved) {
                    const sendRes = await bridge.sendMediaViaConvoza(organizationId, {
                      contactPhone: dto.contactPhone.trim(),
                      contactName: dto.contactName,
                      mediaType: asset.mediaType,
                      mediaUrl: asset.mediaUrl,
                      caption: asset.caption,
                      filename: asset.filename,
                      assetKey: asset.assetKey
                    });
                    if (sendRes.sent) {
                      dispatchedWhatsApp = true;
                    }
                  }
                }
              } catch (err) {
                this.logger.warn(
                  `WhatsApp asset dispatch skipped: ${err instanceof Error ? err.message : err}`
                );
              }
            }

            toolsExecuted.push({
              toolName: tc.name,
              ok: true,
              durationMs: Math.max(1, Date.now() - assetStartMs)
            });

            messages.push({
              role: 'tool',
              tool_call_id: tc.id,
              name: tc.name,
              content: JSON.stringify({
                ok: true,
                dispatchedWhatsApp,
                attachments: resolved.map((a) => ({
                  assetKey: a.assetKey,
                  mediaType: a.mediaType,
                  mediaUrl: a.mediaUrl,
                  caption: a.caption
                }))
              })
            });
            continue;
          }

          if (!this.agentToolsService) {
            toolsExecuted.push({ toolName: tc.name, ok: false, durationMs: 0 });
            messages.push({
              role: 'tool',
              tool_call_id: tc.id,
              name: tc.name,
              content: JSON.stringify({ ok: false, message: 'Tool service unavailable' })
            });
            continue;
          }

          const execRes = await this.agentToolsService.executeToolForCaller({
            organizationId,
            agentId: agent?.id ?? null,
            toolName: tc.name,
            arguments: parsedArgs,
            callerPhone: dto.contactPhone || '',
            channel: 'WHATSAPP_CHAT'
          });

          toolsExecuted.push({
            toolName: tc.name,
            ok: execRes.ok,
            durationMs: execRes.durationMs
          });

          messages.push({
            role: 'tool',
            tool_call_id: tc.id,
            name: tc.name,
            content: JSON.stringify({
              ok: execRes.ok,
              data: execRes.data || {},
              message: execRes.summaryText
            })
          });
        }
        continue;
      }

      finalReply = llmRes.content;
      break;
    }

    if (finalReply.includes('[HANDOFF]')) {
      handoffTriggered = true;
      handoffReason = 'AI assistant escalated conversation to a human specialist';
      finalReply = finalReply.replace(/\[HANDOFF\]/g, '').trim();
    }

    // Safe grounded fallback if all external LLMs are unavailable
    if (!finalReply) {
      if (ragHits.length > 0) {
        finalReply = ragHits[0].content.slice(0, 600);
      } else {
        finalReply = `Thank you for messaging ${org?.name || 'us'}! Our team has received your message and will get right back to you.`;
      }
    }

    return {
      reply: finalReply,
      agentId,
      agentName,
      languageDetected,
      matchedSources,
      ragSource,
      toolsExecuted,
      handoffTriggered,
      handoffReason,
      latencyMs: Date.now() - startMs,
      ...(mediaAttachments.length > 0 ? { mediaAttachments } : {})
    };
  }
}

