import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'node:crypto';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { TelephonyService } from '../telephony/telephony.service';
import { SipPoolService } from '../telephony/sip-pool.service';
import { WhatsAppCallingService } from '../whatsapp-calling/whatsapp-calling.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { LeadsQualificationService } from '../leads-qualification/leads-qualification.service';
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
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly telephonyService: TelephonyService,
    private readonly sipPoolService: SipPoolService,
    private readonly whatsAppService: WhatsAppCallingService,
    private readonly webhooksService: WebhooksService,
    private readonly leadsQualificationService: LeadsQualificationService
  ) {}

  async createWidgetOrTestToken(
    dto: CreateVoiceTokenRequestDto,
    options: { organizationId?: string; isAuthenticatedTenant?: boolean } = {}
  ) {
    const maxDurationSeconds = options.isAuthenticatedTenant ? 600 : 180;
    const roomName = `talknex-web-${crypto.randomUUID().slice(0, 12)}`;

    let agentName = 'TalkNex AI Assistant';
    let organizationId = options.organizationId || 'public-showcase';

    if (dto.agentId && options.organizationId) {
      const agent = await this.prisma.voiceAgent.findFirst({
        where: { id: dto.agentId, organizationId: options.organizationId }
      });
      if (!agent) {
        throw new NotFoundException(`Voice agent '${dto.agentId}' not found`);
      }
      agentName = agent.name;
      organizationId = agent.organizationId;
    }

    const identity = `web-${crypto.randomUUID().slice(0, 8)}`;
    const tokenRes = await this.telephonyService.createLiveKitRoomToken({
      roomName,
      identity,
      name: dto.callerName?.trim() || 'Website Visitor',
      ttlSeconds: maxDurationSeconds,
      metadata: {
        organizationId,
        agentId: dto.agentId ?? null,
        channel: dto.channel || VoiceChannel.WEB_WEBRTC,
        language: dto.language || 'hi-IN',
        maxDurationSeconds
      }
    });

    return {
      roomName,
      token: tokenRes.token,
      livekitUrl: tokenRes.livekitUrl,
      sandboxMode: tokenRes.sandboxMode,
      mode: tokenRes.sandboxMode ? ('sandbox' as const) : ('livekit' as const),
      maxDurationSeconds,
      agentName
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
        sttProvider: 'sarvam',
        llmProvider: 'gemini_flash',
        ttsProvider: 'azure_neural',
        voiceId: 'hi-IN-SwaraNeural',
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
        campaignId: dto.campaignId ?? null,
        campaignLeadId: dto.campaignLeadId ?? null,
        livekitRoomName: dto.livekitRoomName,
        callerNumber: dto.callerNumber || 'unknown',
        agentName: agent?.name ?? 'TalkNex AI Agent',
        direction: 'inbound',
        channel: dto.channel as any,
        status: CallStatus.IN_PROGRESS as any,
        sttProvider: agent?.sttProvider ?? 'sarvam',
        llmProvider: agent?.llmProvider ?? 'gemini_flash',
        ttsProvider: agent?.ttsProvider ?? 'azure_neural',
        startedAt: new Date()
      }
    });
  }

  async markCallCompleted(dto: VoiceCallCompletedRequestDto) {
    return this.leadsQualificationService.enqueueOrProcessPostCall(dto as any);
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
