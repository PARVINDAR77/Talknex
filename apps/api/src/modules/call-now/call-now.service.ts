import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  Optional
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'node:crypto';
import {
  CallNowStatus,
  CallStatus,
  VoiceChannel,
  isValidE164Phone,
  isWithinTraiCallingWindow,
  normalizeIndianPhoneE164
} from '@talknex/shared';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CacheService } from '../../infrastructure/cache/cache.service';
import { WhatsAppCallingService } from '../whatsapp-calling/whatsapp-calling.service';
import { ConvozaBridgeService } from '../convoza-bridge/convoza-bridge.service';
import { TelephonyService } from '../telephony/telephony.service';

const CALL_NOW_EXPIRY_MS = 30 * 60 * 1000;
const CALL_NOW_PHONE_COOLDOWN_SEC = 120;

export type ReplyClassification = 'CONFIRM' | 'DECLINE' | 'AMBIGUOUS';

export function classifyWhatsAppCallPermissionReply(input: {
  messageText?: string;
  interactiveReplyId?: string;
  interactiveReplyTitle?: string;
  callPermissionResponse?: string;
}): ReplyClassification {
  const perm = String(input.callPermissionResponse || '').trim().toLowerCase();
  if (perm === 'accept') return 'CONFIRM';
  if (perm === 'reject') return 'DECLINE';

  const replyId = String(input.interactiveReplyId || '').trim().toLowerCase();
  if (replyId.startsWith('call_now_no')) return 'DECLINE';
  if (replyId.startsWith('call_now_yes')) return 'CONFIRM';

  const text = String(input.messageText || input.interactiveReplyTitle || '')
    .trim()
    .replace(/[!.,?]+$/g, '')
    .trim();
  if (!text) return 'AMBIGUOUS';

  if (
    /^(?:no|nope|nahi|nah|mat|cancel|stop|busy|don'?t call|not now|ना|ના|નહીં|નહી|नहीं|नही|मत)(?![\p{L}\p{N}\p{M}_])/iu.test(
      text
    )
  ) {
    return 'DECLINE';
  }

  if (
    /^(?:yes|yeah|yep|yup|haan|haanji|ha|ji|ok|okay|confirm|confirmed|call|call me|call now|start|sure|go ahead|please call|हाँ|हां|जी|હા|ચોક્કસ)(?![\p{L}\p{N}\p{M}_])/iu.test(
      text
    )
  ) {
    return 'CONFIRM';
  }

  return 'AMBIGUOUS';
}

export interface CreateCallNowParams {
  organizationId?: string;
  agentId?: string;
  name: string;
  phone: string;
  topic?: string;
  preferredChannel?: 'WHATSAPP' | 'PSTN_SIP';
  idempotencyKey?: string;
  source?: 'WEBSITE' | 'EMBED_WIDGET';
  sourceOrigin?: string | null;
}

export interface HandleInboundWhatsAppReplyParams {
  organizationId: string;
  contactPhone: string;
  messageText?: string;
  interactiveReplyId?: string;
  interactiveReplyTitle?: string;
  callPermissionResponse?: string;
  whatsappMessageId?: string;
}

@Injectable()
export class CallNowService implements OnModuleInit {
  private readonly logger = new Logger(CallNowService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly cacheService: CacheService,
    private readonly whatsAppService: WhatsAppCallingService,
    private readonly telephonyService: TelephonyService,
    @Optional() private readonly convozaBridge?: ConvozaBridgeService
  ) {}

  onModuleInit() {
    this.whatsAppService.registerInboundMessageHandler(async (payload) =>
      this.handleInboundWhatsAppReply(payload)
    );
  }

  private async resolveFlagshipOrganization() {
    const bySlugNexus = await this.prisma.organization.findUnique({
      where: { slug: 'emperor-nexus' }
    });
    if (bySlugNexus) return bySlugNexus;

    const byLegacySlug = await this.prisma.organization.findUnique({
      where: { slug: 'emperor-smart-solutions' }
    });
    if (byLegacySlug) return byLegacySlug;

    const showcaseAgent = await this.prisma.voiceAgent.findFirst({
      where: { isPublicShowcase: true, isActive: true },
      orderBy: { createdAt: 'asc' }
    });
    if (showcaseAgent) {
      const org = await this.prisma.organization.findUnique({
        where: { id: showcaseAgent.organizationId }
      });
      if (org) return org;
    }

    const firstOrg = await this.prisma.organization.findFirst({
      where: { status: 'ACTIVE' },
      orderBy: { createdAt: 'asc' }
    });
    if (!firstOrg) {
      throw new NotFoundException('No active workspace available for Call Now');
    }
    return firstOrg;
  }

  private async resolveOrganizationAndAgent(
    requestedOrgId?: string,
    requestedAgentId?: string
  ) {
    const org = requestedOrgId
      ? await this.prisma.organization.findUnique({ where: { id: requestedOrgId } })
      : await this.resolveFlagshipOrganization();

    if (!org) {
      throw new NotFoundException('Workspace not found');
    }

    let agent: any = null;
    if (requestedAgentId) {
      agent = await this.prisma.voiceAgent.findFirst({
        where: { id: requestedAgentId, organizationId: org.id, isActive: true }
      });
      if (!agent) {
        throw new NotFoundException(
          `Active voice agent '${requestedAgentId}' not found in workspace`
        );
      }
    } else {
      agent =
        (await this.prisma.voiceAgent.findFirst({
          where: { organizationId: org.id, isPublicShowcase: true, isActive: true },
          orderBy: { createdAt: 'asc' }
        })) ||
        (await this.prisma.voiceAgent.findFirst({
          where: { organizationId: org.id, isActive: true },
          orderBy: { createdAt: 'asc' }
        }));
    }

    return { org, agent };
  }

  async createPermissionRequest(params: CreateCallNowParams) {
    const cleanName = String(params.name || '').trim();
    if (cleanName.length < 2 || cleanName.length > 100) {
      throw new BadRequestException('Name must be between 2 and 100 characters');
    }

    const phoneNormalized = normalizeIndianPhoneE164(params.phone);
    if (!isValidE164Phone(phoneNormalized)) {
      throw new BadRequestException(
        'Enter a valid phone number with country code (or 10-digit Indian mobile)'
      );
    }

    const { org, agent } = await this.resolveOrganizationAndAgent(
      params.organizationId,
      params.agentId
    );
    const organizationId = org.id;
    const preferredChannel =
      params.preferredChannel === 'PSTN_SIP' ? 'PSTN_SIP' : 'WHATSAPP';
    const cleanIdempotencyKey = params.idempotencyKey?.trim() || null;

    // 1. Idempotency key deduplication
    if (cleanIdempotencyKey) {
      const existingByKey = await this.prisma.callNowRequest.findFirst({
        where: {
          organizationId,
          idempotencyKey: cleanIdempotencyKey
        }
      });
      if (existingByKey) {
        return {
          requestId: existingByKey.id,
          status: existingByKey.status,
          preferredChannel: existingByKey.preferredChannel,
          whatsappSent: Boolean(existingByKey.whatsappMessageId),
          deduplicated: true,
          createdAt: new Date(existingByKey.createdAt).toISOString(),
          expiresAt: new Date(existingByKey.expiresAt).toISOString(),
          message:
            'WhatsApp permission request already sent. Reply YES on WhatsApp to start your AI voice call.'
        };
      }
    }

    const now = new Date();

    // 2. Active pending deduplication for same (organizationId, phoneNormalized)
    const activePending = await this.prisma.callNowRequest.findFirst({
      where: {
        organizationId,
        phoneNormalized,
        status: CallNowStatus.PENDING_WHATSAPP_PERMISSION,
        expiresAt: { gt: now }
      },
      orderBy: { createdAt: 'desc' }
    });

    if (activePending) {
      return {
        requestId: activePending.id,
        status: activePending.status,
        preferredChannel: activePending.preferredChannel,
        whatsappSent: Boolean(activePending.whatsappMessageId),
        deduplicated: true,
        createdAt: new Date(activePending.createdAt).toISOString(),
        expiresAt: new Date(activePending.expiresAt).toISOString(),
        message:
          'Permission request already sent on WhatsApp. Reply YES on WhatsApp to start your AI voice call.'
      };
    }

    // 3. Per-phone 120s Redis cooldown against WhatsApp bombing
    const cooldownKey = `callnow:cooldown:${organizationId}:${phoneNormalized}`;
    const existingCooldown = await this.cacheService.getRaw(cooldownKey);
    if (existingCooldown) {
      throw new HttpException(
        'A WhatsApp permission request was recently sent to this number. Please wait 2 minutes before requesting again.',
        HttpStatus.TOO_MANY_REQUESTS
      );
    }

    const expiresAt = new Date(now.getTime() + CALL_NOW_EXPIRY_MS);
    const created = await this.prisma.callNowRequest.create({
      data: {
        organizationId,
        agentId: agent?.id ?? null,
        visitorName: cleanName,
        phoneNormalized,
        topic: params.topic?.trim() ? params.topic.trim().slice(0, 500) : null,
        source: params.source || 'WEBSITE',
        sourceOrigin: params.sourceOrigin || null,
        idempotencyKey: cleanIdempotencyKey,
        status: CallNowStatus.PENDING_WHATSAPP_PERMISSION as any,
        preferredChannel,
        expiresAt
      }
    });

    await this.cacheService.set(cooldownKey, '1', CALL_NOW_PHONE_COOLDOWN_SEC);

    // 4. Template-first WhatsApp "Hi" permission greeting (ZERO outbound voice call placed yet!)
    let whatsappSent = false;
    let whatsappMessageId: string | null = null;
    try {
      const waRes = await this.whatsAppService.sendCallNowPermissionGreeting({
        organizationId,
        toNumber: phoneNormalized,
        visitorName: cleanName,
        brandName: org.name || 'EmperorNexus',
        callNowRequestId: created.id
      });
      whatsappSent = Boolean(waRes.sent);
      whatsappMessageId = waRes.messageId || null;

      if (whatsappMessageId) {
        await this.prisma.callNowRequest.update({
          where: { id: created.id },
          data: { whatsappMessageId }
        });
      }
    } catch (err) {
      this.logger.warn(
        `Failed to dispatch Call Now WhatsApp greeting for ${created.id}: ${err instanceof Error ? err.message : err}`
      );
    }

    await this.prisma.auditLog
      .create({
        data: {
          action: 'CALL_NOW_PERMISSION_REQUESTED',
          entityType: 'CallNowRequest',
          entityId: created.id,
          payload: {
            organizationId,
            agentId: agent?.id ?? null,
            preferredChannel,
            source: params.source || 'WEBSITE',
            whatsappSent
          }
        }
      })
      .catch(() => {});

    return {
      requestId: created.id,
      status: created.status,
      preferredChannel: created.preferredChannel,
      whatsappSent,
      deduplicated: false,
      createdAt: new Date(created.createdAt).toISOString(),
      expiresAt: new Date(created.expiresAt).toISOString(),
      message: whatsappSent
        ? 'Hi sent on WhatsApp! Reply YES on WhatsApp to start your AI voice call.'
        : 'Callback request registered. Reply YES on WhatsApp once received to start your call.'
    };
  }

  async getPublicStatus(requestId: string, organizationId?: string) {
    const row = await this.prisma.callNowRequest.findFirst({
      where: {
        id: requestId,
        ...(organizationId ? { organizationId } : {})
      }
    });
    if (!row) {
      throw new NotFoundException('Call Now request not found');
    }

    // Strict zero-PII response: never return visitorName, phoneNormalized, or topic
    return {
      requestId: row.id,
      status: row.status,
      preferredChannel: row.preferredChannel,
      whatsappSent: Boolean(row.whatsappMessageId),
      createdAt: new Date(row.createdAt).toISOString(),
      expiresAt: new Date(row.expiresAt).toISOString(),
      callRecordId: row.callRecordId ?? null
    };
  }

  private async callVoiceEngineInternal<T>(
    path: string,
    body: Record<string, unknown>,
    timeoutMs = 10_000
  ): Promise<T> {
    const voiceEngineUrl = this.configService
      .get<string>('VOICE_ENGINE_URL', 'http://voice-engine:8081')
      .replace(/\/+$/, '');
    const internalSecret = this.configService.get<string>('INTERNAL_SERVICE_SECRET', '');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${voiceEngineUrl}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-TalkNex-Internal-Secret': internalSecret
        },
        body: JSON.stringify(body),
        signal: controller.signal
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new BadGatewayException(
          `Voice engine ${path} returned HTTP ${res.status}: ${text.slice(0, 200)}`
        );
      }
      return (await res.json()) as T;
    } finally {
      clearTimeout(timer);
    }
  }

  private async dispatchLiveKitAgentBestEffort(params: {
    callRecordId: string;
    organizationId: string;
    agentId: string;
    roomName: string;
    channel: VoiceChannel;
    callerNumber: string;
    contactName?: string;
    topic?: string | null;
    language: string;
    voiceId?: string;
  }): Promise<boolean> {
    if (this.configService.get<string>('NODE_ENV') === 'test') {
      return false;
    }

    const voiceEngineUrl = this.configService
      .get<string>('VOICE_ENGINE_URL', 'http://voice-engine:8081')
      .replace(/\/+$/, '');
    const internalSecret = this.configService.get<string>('INTERNAL_SERVICE_SECRET', '');

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(`${voiceEngineUrl}/internal/dispatch`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-TalkNex-Internal-Secret': internalSecret
        },
        body: JSON.stringify({
          callRecordId: params.callRecordId,
          organizationId: params.organizationId,
          agentId: params.agentId,
          roomName: params.roomName,
          channel: params.channel,
          callerNumber: params.callerNumber,
          participantIdentity: `sip-${params.callRecordId}`,
          metadata: {
            source: 'call_now',
            language: params.language,
            voiceId: params.voiceId ?? null,
            callerLabel: params.contactName ?? null,
            conversationContext: params.topic ?? null
          }
        }),
        signal: controller.signal
      });
      clearTimeout(timer);
      return res.ok;
    } catch {
      return false;
    }
  }

  async handleInboundWhatsAppReply(input: HandleInboundWhatsAppReplyParams) {
    const phoneNormalized = normalizeIndianPhoneE164(input.contactPhone);
    if (!isValidE164Phone(phoneNormalized)) {
      return { handled: false, reason: 'invalid_phone', callInitiated: false };
    }

    const pendingReq = await this.prisma.callNowRequest.findFirst({
      where: {
        organizationId: input.organizationId,
        phoneNormalized,
        status: CallNowStatus.PENDING_WHATSAPP_PERMISSION as any
      },
      orderBy: { createdAt: 'desc' }
    });

    if (!pendingReq) {
      return { handled: false, reason: 'no_pending_request', callInitiated: false };
    }

    const now = new Date();
    if (new Date(pendingReq.expiresAt).getTime() <= now.getTime()) {
      await this.prisma.callNowRequest.updateMany({
        where: {
          id: pendingReq.id,
          status: CallNowStatus.PENDING_WHATSAPP_PERMISSION as any
        },
        data: { status: CallNowStatus.EXPIRED as any }
      });
      return {
        handled: true,
        requestId: pendingReq.id,
        status: CallNowStatus.EXPIRED,
        callInitiated: false
      };
    }

    const replySnippet = String(
      input.messageText || input.interactiveReplyTitle || input.interactiveReplyId || ''
    )
      .trim()
      .slice(0, 500);

    const decision = classifyWhatsAppCallPermissionReply(input);

    if (decision === 'DECLINE') {
      const updated = await this.prisma.callNowRequest.updateMany({
        where: {
          id: pendingReq.id,
          status: CallNowStatus.PENDING_WHATSAPP_PERMISSION as any
        },
        data: {
          status: CallNowStatus.DECLINED as any,
          declinedAt: now,
          whatsappReplyText: replySnippet || 'NO'
        }
      });

      return {
        handled: true,
        requestId: pendingReq.id,
        status: CallNowStatus.DECLINED,
        duplicate: updated.count === 0,
        callInitiated: false
      };
    }

    if (decision === 'AMBIGUOUS') {
      return {
        handled: false,
        requestId: pendingReq.id,
        status: CallNowStatus.PENDING_WHATSAPP_PERMISSION,
        callInitiated: false,
        reason: 'awaiting_explicit_confirmation'
      };
    }

    // Atomic Claim Guard — guarantees exactly ONE outbound call even on concurrent/duplicate YES replies
    const claim = await this.prisma.callNowRequest.updateMany({
      where: {
        id: pendingReq.id,
        status: CallNowStatus.PENDING_WHATSAPP_PERMISSION as any,
        expiresAt: { gt: now }
      },
      data: {
        status: CallNowStatus.CONFIRMED as any,
        confirmedAt: now,
        whatsappReplyText: replySnippet || 'YES'
      }
    });

    if (claim.count === 0) {
      return {
        handled: true,
        requestId: pendingReq.id,
        duplicate: true,
        callInitiated: false
      };
    }

    // Resolve active VoiceAgent
    const agent = pendingReq.agentId
      ? await this.prisma.voiceAgent.findFirst({
          where: {
            id: pendingReq.agentId,
            organizationId: pendingReq.organizationId,
            isActive: true
          }
        })
      : await this.prisma.voiceAgent.findFirst({
          where: { organizationId: pendingReq.organizationId, isActive: true },
          orderBy: { createdAt: 'asc' }
        });

    if (!agent) {
      await this.prisma.callNowRequest.update({
        where: { id: pendingReq.id },
        data: {
          status: CallNowStatus.CALL_FAILED as any,
          errorReason: 'NO_ACTIVE_AGENT'
        }
      });
      return {
        handled: true,
        requestId: pendingReq.id,
        status: CallNowStatus.CALL_FAILED,
        callInitiated: false,
        errorReason: 'NO_ACTIVE_AGENT'
      };
    }

    const channel =
      pendingReq.preferredChannel === 'PSTN_SIP'
        ? VoiceChannel.PSTN_SIP
        : VoiceChannel.WHATSAPP;
    const sandboxMode = this.telephonyService.isSandboxMode();
    const isTestEnv = this.configService.get<string>('NODE_ENV') === 'test';

    if (channel === VoiceChannel.PSTN_SIP && !sandboxMode && !isWithinTraiCallingWindow(now)) {
      await this.prisma.callNowRequest.update({
        where: { id: pendingReq.id },
        data: {
          status: CallNowStatus.CALL_FAILED as any,
          errorReason: 'TRAI_WINDOW_BLOCKED'
        }
      });
      return {
        handled: true,
        requestId: pendingReq.id,
        status: CallNowStatus.CALL_FAILED,
        callInitiated: false,
        errorReason: 'TRAI_WINDOW_BLOCKED'
      };
    }

    const sessionId =
      channel === VoiceChannel.WHATSAPP
        ? `wa-callnow-${crypto.randomUUID().slice(0, 12)}`
        : `sip-callnow-${crypto.randomUUID().slice(0, 12)}`;

    const callRecord = await this.prisma.callRecord.create({
      data: {
        organizationId: pendingReq.organizationId,
        agentId: agent.id,
        agentName: agent.name,
        callerNumber: pendingReq.phoneNormalized,
        callerLabel: pendingReq.visitorName,
        direction: 'outbound',
        channel: channel as any,
        status: CallStatus.IN_PROGRESS as any,
        livekitRoomName: sessionId,
        sttProvider: agent.sttProvider ?? null,
        llmProvider: agent.llmProvider ?? null,
        ttsProvider: agent.ttsProvider ?? null,
        startedAt: now
      }
    });

    try {
      if (channel === VoiceChannel.WHATSAPP) {
        if (!sandboxMode && !isTestEnv && this.convozaBridge) {
          const offerRes = await this.callVoiceEngineInternal<{ sdpOffer: string }>(
            '/internal/whatsapp-webrtc/create-offer',
            {
              sessionId,
              callRecordId: callRecord.id,
              organizationId: pendingReq.organizationId,
              agentId: agent.id,
              callerNumber: pendingReq.phoneNormalized,
              contactName: pendingReq.visitorName,
              conversationContext: pendingReq.topic ?? null,
              reason: 'Call Now confirmed on WhatsApp'
            }
          );
          await this.convozaBridge.initiateWhatsAppCallViaConvoza(pendingReq.organizationId, {
            contactPhone: pendingReq.phoneNormalized,
            contactName: pendingReq.visitorName,
            sessionId,
            callRecordId: callRecord.id,
            sdpOffer: offerRes.sdpOffer,
            agentId: agent.id,
            callNowRequestId: pendingReq.id
          });
        }
      } else {
        // PSTN_SIP — never bridged from WhatsApp VoIP
        if (!sandboxMode) {
          await this.telephonyService.dialOutboundSipParticipant({
            organizationId: pendingReq.organizationId,
            callRecordId: callRecord.id,
            roomName: sessionId,
            toNumber: pendingReq.phoneNormalized,
            agentId: agent.id
          });
          await this.dispatchLiveKitAgentBestEffort({
            callRecordId: callRecord.id,
            organizationId: pendingReq.organizationId,
            agentId: agent.id,
            roomName: sessionId,
            channel: VoiceChannel.PSTN_SIP,
            callerNumber: pendingReq.phoneNormalized,
            contactName: pendingReq.visitorName,
            topic: pendingReq.topic,
            language: agent.languagePrimary || 'hi-IN',
            voiceId: agent.voiceId ?? undefined
          });
        }
      }

      const initiatedAt = new Date();
      await this.prisma.callNowRequest.update({
        where: { id: pendingReq.id },
        data: {
          status: CallNowStatus.CALL_INITIATED as any,
          callRecordId: callRecord.id,
          callInitiatedAt: initiatedAt
        }
      });

      await this.prisma.auditLog
        .create({
          data: {
            action: 'CALL_NOW_VOICE_CALL_INITIATED',
            entityType: 'CallNowRequest',
            entityId: pendingReq.id,
            payload: {
              organizationId: pendingReq.organizationId,
              callRecordId: callRecord.id,
              channel,
              sessionId,
              sandboxMode
            }
          }
        })
        .catch(() => {});

      return {
        handled: true,
        requestId: pendingReq.id,
        status: CallNowStatus.CALL_INITIATED,
        callInitiated: true,
        callRecordId: callRecord.id,
        channel
      };
    } catch (err) {
      const reason = err instanceof Error ? err.message.slice(0, 240) : 'CALL_INITIATION_FAILED';
      await this.prisma.callRecord
        .update({
          where: { id: callRecord.id },
          data: {
            status: CallStatus.FAILED as any,
            endedAt: new Date(),
            endedReason: reason
          }
        })
        .catch(() => {});

      await this.prisma.callNowRequest.update({
        where: { id: pendingReq.id },
        data: {
          status: CallNowStatus.CALL_FAILED as any,
          callRecordId: callRecord.id,
          errorReason: reason
        }
      });

      return {
        handled: true,
        requestId: pendingReq.id,
        status: CallNowStatus.CALL_FAILED,
        callInitiated: false,
        callRecordId: callRecord.id,
        errorReason: reason
      };
    }
  }
}
