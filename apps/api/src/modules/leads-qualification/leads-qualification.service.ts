import {
  Injectable,
  Logger,
  NotFoundException,
  Optional
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CacheService } from '../../infrastructure/cache/cache.service';
import { WalletService } from '../wallet/wallet.service';
import { WhatsAppCallingService } from '../whatsapp-calling/whatsapp-calling.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { SipPoolService } from '../telephony/sip-pool.service';
import { ConvozaBridgeService } from '../convoza-bridge/convoza-bridge.service';
import {
  CallStatus,
  CampaignLeadStatus,
  LeadQualificationModel,
  LeadTemperature,
  VoiceChannel
} from '@talknex/shared';
import {
  VoiceEngineCallCompletedDto,
  VoiceEngineQualificationPayload,
  VoiceEngineTurnPayload
} from '@talknex/contracts';
import { resolveAgentCreditMultiplierBps } from '@talknex/config';

export const POST_CALL_QUEUE = 'post-call-pipeline';

@Injectable()
export class LeadsQualificationService {
  private readonly logger = new Logger(LeadsQualificationService.name);
  private s3Client: S3Client | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly cacheService: CacheService,
    private readonly walletService: WalletService,
    private readonly whatsAppService: WhatsAppCallingService,
    private readonly webhooksService: WebhooksService,
    private readonly sipPoolService: SipPoolService,
    @Optional() @InjectQueue(POST_CALL_QUEUE) private readonly postCallQueue?: Queue,
    @Optional() private readonly convozaBridge?: ConvozaBridgeService
  ) {}

  private getS3Client(): { client: S3Client; bucket: string } | null {
    const isSandbox = this.configService.get<string>('VOICE_SANDBOX_MODE', 'true') === 'true';
    const bucket = this.configService.get<string>('AWS_S3_RECORDINGS_BUCKET')?.trim();
    const accessKeyId = this.configService.get<string>('AWS_ACCESS_KEY_ID')?.trim();
    const secretAccessKey = this.configService.get<string>('AWS_SECRET_ACCESS_KEY')?.trim();
    const region = this.configService.get<string>('AWS_REGION', 'ap-south-1');

    if (isSandbox || !bucket || !accessKeyId || !secretAccessKey) {
      return null;
    }

    if (!this.s3Client) {
      this.s3Client = new S3Client({
        region,
        credentials: { accessKeyId, secretAccessKey }
      });
    }
    return { client: this.s3Client, bucket };
  }

  async generateRecordingSignedUrl(s3Key?: string | null): Promise<string | null> {
    if (!s3Key) return null;
    const s3 = this.getS3Client();
    if (!s3) {
      return null;
    }
    try {
      const command = new GetObjectCommand({
        Bucket: s3.bucket,
        Key: s3Key
      });
      return await getSignedUrl(s3.client, command, { expiresIn: 300 });
    } catch (err) {
      this.logger.warn(
        `Failed to sign S3 recording URL: ${err instanceof Error ? err.message : err}`
      );
      return null;
    }
  }

  private mapQualification(row: any): LeadQualificationModel {
    return {
      id: row.id,
      organizationId: row.organizationId,
      callRecordId: row.callRecordId,
      campaignLeadId: row.campaignLeadId ?? null,
      temperature: row.temperature as LeadTemperature,
      score: row.score,
      budget: row.budget ?? null,
      authority: row.authority ?? null,
      need: row.need ?? null,
      timeline: row.timeline ?? null,
      languageDetected: row.languageDetected ?? null,
      summary: row.summary,
      nextAction: row.nextAction,
      extractedData: (row.extractedData as Record<string, unknown>) || {},
      crmSyncStatus: row.crmSyncStatus,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt
    };
  }

  private heuristicQualify(turns: VoiceEngineTurnPayload[]): VoiceEngineQualificationPayload {
    const userLines = turns
      .filter((t) => t.speaker === 'USER' && t.text?.trim())
      .map((t) => t.text.trim());

    if (userLines.length === 0) {
      return {
        temperature: LeadTemperature.COLD,
        score: 10,
        languageDetected: 'en',
        summary: 'No customer response recorded.',
        nextAction: 'Trigger missed-call WhatsApp follow-up template.',
        extractedData: {}
      };
    }

    const combined = userLines.join(' ').toLowerCase();

    const coldCues = ['not interested', 'wrong number', 'stop calling', 'nahi chahiye', 'नहीं चाहिए', 'રસ નથી'];
    const hotCues = ['book', 'confirm', 'schedule', 'site visit', 'brochure', 'बुक', 'विज़िट', 'બુક'];

    const isCold = coldCues.some((c) => combined.includes(c));
    const isHot = !isCold && hotCues.some((c) => combined.includes(c));
    const budgetMatch = combined.match(/(?:₹|rs\.?|inr)?\s*\d+(?:[.,]\d+)?\s*(?:cr|crore|lakh|lac|k)/i);
    const budget = budgetMatch ? budgetMatch[0].trim() : null;

    let score = 45;
    if (isCold) score = 15;
    else if (isHot) score = budget ? 88 : 78;
    else if (budget) score = 68;

    const temperature =
      isCold || score < 40
        ? LeadTemperature.COLD
        : score >= 75
          ? LeadTemperature.HOT
          : LeadTemperature.WARM;

    const timeline = combined.includes('tomorrow') || combined.includes('kal') || combined.includes('कल')
      ? 'Tomorrow'
      : combined.includes('today') || combined.includes('aaj') || combined.includes('आज')
        ? 'Today'
        : null;

    return {
      temperature,
      score,
      budget,
      authority: null,
      need: null,
      timeline,
      languageDetected: /[\u0A80-\u0AFF]/.test(combined)
        ? 'gu'
        : /[\u0900-\u097F]/.test(combined)
          ? 'hi'
          : 'en',
      summary:
        temperature === LeadTemperature.HOT
          ? 'High-intent prospect requesting follow-up or booking.'
          : temperature === LeadTemperature.WARM
            ? 'Engaged prospect evaluating details.'
            : 'Low-intent or opted-out contact.',
      nextAction:
        temperature === LeadTemperature.HOT
          ? 'Assign closer and send WhatsApp confirmation.'
          : temperature === LeadTemperature.WARM
            ? 'Send WhatsApp brochure and schedule follow-up.'
            : 'Suppress immediate outbound retries.',
      extractedData: { budget, timeline }
    };
  }

  async enqueueOrProcessPostCall(payload: VoiceEngineCallCompletedDto) {
    if (this.postCallQueue && this.cacheService.isRedisActive()) {
      try {
        const job = await this.postCallQueue.add('finalize-call', payload, {
          attempts: 3,
          backoff: { type: 'exponential', delay: 3000 },
          removeOnComplete: true
        });
        return { queued: true, jobId: job.id, callRecordId: payload.callRecordId };
      } catch (err) {
        this.logger.warn(
          `BullMQ post-call enqueue failed, executing directly: ${err instanceof Error ? err.message : err}`
        );
      }
    }

    return this.processPostCall(payload);
  }

  async processPostCall(payload: VoiceEngineCallCompletedDto) {
    const existingCall = await this.prisma.callRecord.findUnique({
      where: { id: payload.callRecordId }
    });

    const agent = payload.agentId
      ? await this.prisma.voiceAgent.findFirst({
          where: { id: payload.agentId, organizationId: payload.organizationId }
        })
      : null;

    const finalCallStatus =
      payload.endedReason === 'NO_ANSWER'
        ? CallStatus.NO_ANSWER
        : payload.endedReason === 'BUSY'
          ? CallStatus.BUSY
          : payload.endedReason === 'FAILED'
            ? CallStatus.FAILED
            : CallStatus.COMPLETED;

    const recordingUrl = await this.generateRecordingSignedUrl(payload.recordingS3Key);

    const callRecord = existingCall
      ? await this.prisma.callRecord.update({
          where: { id: existingCall.id },
          data: {
            status: finalCallStatus as any,
            durationSeconds: Math.max(0, Math.round(payload.durationSeconds || 0)),
            sttProvider: payload.sttProvider ?? existingCall.sttProvider,
            llmProvider: payload.llmProvider ?? existingCall.llmProvider,
            ttsProvider: payload.ttsProvider ?? existingCall.ttsProvider,
            amdResult: payload.amdResult ?? existingCall.amdResult,
            endedReason: payload.endedReason ?? 'COMPLETED',
            latencyP50Ms: payload.latencyP50Ms ?? existingCall.latencyP50Ms,
            recordingS3Key: payload.recordingS3Key ?? existingCall.recordingS3Key,
            recordingUrl: recordingUrl ?? existingCall.recordingUrl,
            endedAt: new Date()
          }
        })
      : await this.prisma.callRecord.create({
          data: {
            id: payload.callRecordId,
            organizationId: payload.organizationId,
            agentId: agent?.id ?? payload.agentId ?? null,
            campaignId: payload.campaignId ?? null,
            campaignLeadId: payload.campaignLeadId ?? null,
            livekitRoomName: payload.livekitRoomName,
            callerNumber: 'web-webrtc',
            agentName: agent?.name ?? 'TalkNex AI Agent',
            direction: 'outbound',
            channel: (payload.channel || VoiceChannel.WEB_WEBRTC) as any,
            durationSeconds: Math.max(0, Math.round(payload.durationSeconds || 0)),
            status: finalCallStatus as any,
            sttProvider: payload.sttProvider ?? agent?.sttProvider ?? 'sandbox',
            llmProvider: payload.llmProvider ?? agent?.llmProvider ?? 'sandbox',
            ttsProvider: payload.ttsProvider ?? agent?.ttsProvider ?? 'sandbox',
            amdResult: payload.amdResult ?? 'HUMAN',
            endedReason: payload.endedReason ?? 'COMPLETED',
            latencyP50Ms: payload.latencyP50Ms ?? null,
            recordingS3Key: payload.recordingS3Key ?? null,
            recordingUrl,
            startedAt: new Date(Date.now() - Math.max(1, payload.durationSeconds || 1) * 1000),
            endedAt: new Date()
          }
        });

    // Release SIP pool lease & stop heartbeat timer if held
    await this.sipPoolService.releaseLeaseByCallId(callRecord.id);
    const pools = await this.sipPoolService.listPoolsForOrganization(payload.organizationId);
    for (const pool of pools) {
      await this.sipPoolService.releaseLease(pool.id, callRecord.id);
    }

    // Persist transcript turns idempotently
    const existingTurns = await this.prisma.callTranscriptTurn.count({
      where: { callRecordId: callRecord.id }
    });
    if (existingTurns === 0 && Array.isArray(payload.turns)) {
      for (const turn of payload.turns) {
        await this.prisma.callTranscriptTurn.create({
          data: {
            callRecordId: callRecord.id,
            organizationId: payload.organizationId,
            turnIndex: turn.turnIndex,
            speaker: turn.speaker,
            text: turn.text,
            language: turn.language ?? null,
            vadMs: turn.vadMs ?? null,
            sttMs: turn.sttMs ?? null,
            ragMs: turn.ragMs ?? null,
            llmTtftMs: turn.llmTtftMs ?? null,
            ttsTtfbMs: turn.ttsTtfbMs ?? null
          }
        });
      }
    }

    // Qualification
    const qual = payload.qualification ?? this.heuristicQualify(payload.turns || []);
    const clampedScore = Math.max(0, Math.min(100, Math.round(qual.score ?? 50)));

    const savedQual = await this.prisma.leadQualification.upsert({
      where: { callRecordId: callRecord.id },
      update: {
        temperature: qual.temperature as any,
        score: clampedScore,
        budget: qual.budget ?? null,
        authority: qual.authority ?? null,
        need: qual.need ?? null,
        timeline: qual.timeline ?? null,
        languageDetected: qual.languageDetected ?? null,
        summary: qual.summary,
        nextAction: qual.nextAction,
        extractedData: (qual.extractedData || {}) as any
      },
      create: {
        organizationId: payload.organizationId,
        callRecordId: callRecord.id,
        campaignLeadId: payload.campaignLeadId ?? callRecord.campaignLeadId ?? null,
        temperature: qual.temperature as any,
        score: clampedScore,
        budget: qual.budget ?? null,
        authority: qual.authority ?? null,
        need: qual.need ?? null,
        timeline: qual.timeline ?? null,
        languageDetected: qual.languageDetected ?? null,
        summary: qual.summary,
        nextAction: qual.nextAction,
        extractedData: (qual.extractedData || {}) as any,
        crmSyncStatus: 'PENDING'
      }
    });

    // ACID Wallet Settlement (integer paise + credit multiplier 100/160/250 bps)
    const multiplierBps =
      agent?.creditMultiplierBps ??
      resolveAgentCreditMultiplierBps(
        payload.llmProvider || 'sandbox',
        payload.ttsProvider || 'sandbox'
      );
    const baseRatePaise = BigInt(
      Number(this.configService.get<string>('BASE_CALL_RATE_PAISE_PER_MIN', '200')) || 200
    );
    const billableMinutes =
      payload.durationSeconds > 0 ? BigInt(Math.max(1, Math.ceil(payload.durationSeconds / 60))) : 0n;
    const actualBilledPaise =
      (billableMinutes * baseRatePaise * BigInt(multiplierBps)) / 100n;
    const estimatedCostPaise = (actualBilledPaise * 40n) / 100n;

    const reserveKey = `call-reserve:${callRecord.id}`;
    const reserveEntry = await this.prisma.walletLedgerEntry.findUnique({
      where: {
        idempotencyKey_accountCode: {
          idempotencyKey: reserveKey,
          accountCode: `ORG_RESERVE:${payload.organizationId}`
        }
      }
    });
    const reservedAmountPaise = reserveEntry ? BigInt(reserveEntry.deltaPaise) : 0n;

    let settlement: any = { debitedPaise: '0', balanceAfterPaise: '0' };
    if (actualBilledPaise > 0n || reservedAmountPaise > 0n) {
      settlement = await this.walletService.settleCallReservation({
        organizationId: payload.organizationId,
        reservedAmountPaise,
        actualBilledPaise,
        idempotencyKey: `call-settle:${callRecord.id}`,
        callRecordId: callRecord.id,
        multiplierBps,
        description: `Voice call settlement (${billableMinutes.toString()}m @ ${(multiplierBps / 100).toFixed(1)}x)`
      });
    }

    await this.prisma.callRecord.update({
      where: { id: callRecord.id },
      data: {
        billedPaise: BigInt(settlement.debitedPaise || actualBilledPaise),
        costPaise: estimatedCostPaise
      }
    });

    // Update CampaignLead + trigger WhatsApp follow-up / missed-call fallback
    let resolvedLeadName: string | undefined;
    const campaignLeadId = payload.campaignLeadId ?? callRecord.campaignLeadId;
    if (campaignLeadId) {
      const leadStatus =
        finalCallStatus === CallStatus.NO_ANSWER
          ? CampaignLeadStatus.NO_ANSWER
          : finalCallStatus === CallStatus.BUSY
            ? CampaignLeadStatus.BUSY
            : finalCallStatus === CallStatus.FAILED
              ? CampaignLeadStatus.FAILED
              : CampaignLeadStatus.COMPLETED;

      const lead = await this.prisma.campaignLead.findUnique({
        where: { id: campaignLeadId },
        include: { campaign: true }
      });

      if (lead) {
        resolvedLeadName = lead.name || undefined;
        await this.prisma.campaignLead.update({
          where: { id: lead.id },
          data: { status: leadStatus as any }
        });

        if (lead.campaign && leadStatus === CampaignLeadStatus.COMPLETED) {
          await this.prisma.campaign.update({
            where: { id: lead.campaign.id },
            data: { completedLeads: (lead.campaign.completedLeads ?? 0) + 1 }
          });
        }

        if (
          lead.campaign?.enableWhatsAppFallback &&
          (payload.amdResult === 'MACHINE' ||
            leadStatus === CampaignLeadStatus.NO_ANSWER ||
            leadStatus === CampaignLeadStatus.BUSY)
        ) {
          await this.whatsAppService.sendMissedCallCallbackTemplate(
            payload.organizationId,
            lead.phoneNumber,
            lead.name,
            callRecord.id
          );
        } else if (qual.temperature === LeadTemperature.HOT) {
          await this.whatsAppService.sendPostCallBrochure(
            payload.organizationId,
            lead.phoneNumber,
            'brochure_followup',
            callRecord.id
          );
        }
      }
    }

    // Enqueue CRM webhooks
    await this.webhooksService.enqueueEvent(payload.organizationId, 'lead.qualified', {
      qualification: this.mapQualification(savedQual),
      callRecordId: callRecord.id,
      durationSeconds: callRecord.durationSeconds,
      billedPaise: String(settlement.debitedPaise || actualBilledPaise)
    });

    // Push signed post-call summary to paired CONVOZA workspace (non-blocking)
    if (this.convozaBridge) {
      const extracted = (savedQual.extractedData || {}) as Record<string, unknown>;
      const extractedCustomerName =
        typeof extracted.customerName === 'string' && extracted.customerName.trim()
          ? extracted.customerName.trim()
          : null;
      const extractedCompany =
        typeof extracted.company === 'string' && extracted.company.trim()
          ? extracted.company.trim()
          : typeof extracted.companyName === 'string' && extracted.companyName.trim()
            ? extracted.companyName.trim()
            : null;
      const extractedEmail =
        typeof extracted.email === 'string' && extracted.email.trim()
          ? extracted.email.trim()
          : null;

      const contactName =
        extractedCustomerName ||
        resolvedLeadName ||
        callRecord.callerLabel ||
        undefined;

      const rawTurns = this.prisma.callTranscriptTurn?.findMany
        ? await this.prisma.callTranscriptTurn
            .findMany({
              where: { callRecordId: callRecord.id },
              orderBy: { turnIndex: 'asc' },
              take: 120
            })
            .catch(() => [])
        : [];

      const transcriptTurns = Array.isArray(rawTurns)
        ? rawTurns.map((t: any) => ({
            turnIndex: t.turnIndex,
            speaker: t.speaker,
            text: t.text,
            language: t.language ?? null,
            createdAt:
              t.createdAt instanceof Date
                ? t.createdAt.toISOString()
                : typeof t.createdAt === 'string'
                  ? t.createdAt
                  : undefined
          }))
        : [];

      const extractedDetails = {
        customerName: extractedCustomerName,
        company: extractedCompany,
        email: extractedEmail,
        budget:
          savedQual.budget ??
          (typeof extracted.budget === 'string' && extracted.budget.trim()
            ? extracted.budget.trim()
            : null),
        authority:
          savedQual.authority ??
          (typeof extracted.authority === 'string' && extracted.authority.trim()
            ? extracted.authority.trim()
            : null),
        need:
          savedQual.need ??
          (typeof extracted.need === 'string' && extracted.need.trim()
            ? extracted.need.trim()
            : null),
        timeline:
          savedQual.timeline ??
          (typeof extracted.timeline === 'string' && extracted.timeline.trim()
            ? extracted.timeline.trim()
            : null),
        languageDetected:
          savedQual.languageDetected ??
          (typeof extracted.languageDetected === 'string' && extracted.languageDetected.trim()
            ? extracted.languageDetected.trim()
            : null)
      };

      await this.convozaBridge
        .pushCallSummaryToConvoza(payload.organizationId, {
          callRecordId: callRecord.id,
          sessionId: callRecord.livekitRoomName || undefined,
          contactPhone: callRecord.callerNumber,
          contactName,
          agentName: callRecord.agentName,
          channel: String(callRecord.channel),
          status: finalCallStatus,
          durationSeconds: callRecord.durationSeconds,
          summary: savedQual.summary,
          temperature: String(savedQual.temperature),
          score: savedQual.score,
          nextAction: savedQual.nextAction,
          recordingUrl: callRecord.recordingUrl ?? null,
          endedReason: callRecord.endedReason ?? null,
          extractedDetails,
          transcriptTurns
        })
        .catch(() => {});
    }

    return {
      callRecordId: callRecord.id,
      qualification: this.mapQualification(savedQual),
      billedPaise: String(settlement.debitedPaise || actualBilledPaise),
      balanceAfterPaise: settlement.balanceAfterPaise
    };
  }

  async listQualifiedLeads(
    organizationId: string,
    params: { temperature?: string; page?: number; limit?: number; search?: string } = {}
  ) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 20));

    const where: Record<string, any> = { organizationId };
    const tempFilter = (params.temperature || '').toUpperCase();
    if (tempFilter === 'CALLBACKS') {
      where.OR = [
        { callRecord: { endedReason: 'CALLBACK_SCHEDULED' } },
        { nextAction: { contains: 'Callback', mode: 'insensitive' } }
      ];
    } else if (
      tempFilter === LeadTemperature.HOT ||
      tempFilter === LeadTemperature.WARM ||
      tempFilter === LeadTemperature.COLD
    ) {
      where.temperature = tempFilter;
    }
    if (params.search?.trim()) {
      const q = params.search.trim();
      const searchConds = [
        { summary: { contains: q, mode: 'insensitive' } },
        { nextAction: { contains: q, mode: 'insensitive' } },
        { need: { contains: q, mode: 'insensitive' } },
        { budget: { contains: q, mode: 'insensitive' } },
        { campaignLead: { name: { contains: q, mode: 'insensitive' } } },
        { campaignLead: { phoneNumber: { contains: q, mode: 'insensitive' } } },
        { callRecord: { callerNumber: { contains: q, mode: 'insensitive' } } }
      ];
      if (where.OR) {
        where.AND = [{ OR: where.OR }, { OR: searchConds }];
        delete where.OR;
      } else {
        where.OR = searchConds;
      }
    }

    const [total, rows] = await Promise.all([
      this.prisma.leadQualification.count({ where }),
      this.prisma.leadQualification.findMany({
        where,
        include: {
          callRecord: { include: { turns: { orderBy: { turnIndex: 'asc' } } } },
          campaignLead: true
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit
      })
    ]);

    const items = await Promise.all(
      rows.map(async (row) => {
        const mapped = this.mapQualification(row);
        const extracted = (mapped.extractedData || {}) as Record<string, any>;
        const leadFields = ((row.campaignLead?.customFields as Record<string, any>) || {});
        const signedUrl = row.callRecord?.recordingS3Key
          ? await this.generateRecordingSignedUrl(row.callRecord.recordingS3Key)
          : row.callRecord?.recordingUrl ?? null;

        const phoneNumber =
          (typeof extracted.phoneNumber === 'string' && extracted.phoneNumber) ||
          row.campaignLead?.phoneNumber ||
          row.callRecord?.callerNumber ||
          '';

        const leadName =
          (typeof extracted.customerName === 'string' && extracted.customerName) ||
          row.campaignLead?.name ||
          row.callRecord?.callerLabel ||
          row.callRecord?.callerNumber ||
          'Inbound Caller';

        const callbackLabelIst =
          (typeof extracted.callbackLabelIst === 'string' && extracted.callbackLabelIst) ||
          (typeof leadFields.callbackLabelIst === 'string' && leadFields.callbackLabelIst) ||
          null;

        const callbackScheduledAt =
          (typeof extracted.callbackScheduledAt === 'string' && extracted.callbackScheduledAt) ||
          (row.campaignLead?.nextRetryAt ? row.campaignLead.nextRetryAt.toISOString() : null);

        return {
          ...mapped,
          leadName,
          phoneNumber,
          callerNumber: phoneNumber,
          phoneVerified: Boolean(extracted.phoneVerified || leadFields.phoneVerified),
          companyName: extracted.companyName || leadFields.companyName || null,
          serviceInterest: extracted.serviceInterest || leadFields.serviceInterest || row.need || null,
          preferredSlot: extracted.preferredSlot || leadFields.preferredSlot || null,
          callbackLabelIst,
          callbackScheduledAt,
          callbackReason: extracted.callbackReason || leadFields.callbackReason || null,
          endedReason: row.callRecord?.endedReason ?? null,
          agentName: row.callRecord?.agentName ?? null,
          callCreatedAt: row.callRecord?.createdAt ?? row.createdAt,
          callDurationSeconds: row.callRecord?.durationSeconds ?? 0,
          channel: row.callRecord?.channel ?? VoiceChannel.PSTN_SIP,
          recordingUrl: signedUrl,
          turns: row.callRecord?.turns ?? [],
          callRecord: {
            id: row.callRecord?.id ?? row.callRecordId,
            callerNumber: phoneNumber,
            agentName: row.callRecord?.agentName ?? null,
            endedReason: row.callRecord?.endedReason ?? null,
            durationSeconds: row.callRecord?.durationSeconds ?? 0,
            recordingUrl: signedUrl,
            turns: row.callRecord?.turns ?? []
          }
        };
      })
    );

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit))
    };
  }

  async syncLeadToCrm(organizationId: string, qualificationId: string) {
    const qual = await this.prisma.leadQualification.findFirst({
      where: { id: qualificationId, organizationId },
      include: { callRecord: true, campaignLead: true }
    });
    if (!qual) {
      throw new NotFoundException(`Qualified lead '${qualificationId}' not found`);
    }

    const deliveries = await this.webhooksService.enqueueEvent(
      organizationId,
      'lead.qualified',
      {
        qualification: this.mapQualification(qual),
        leadName: qual.campaignLead?.name ?? qual.callRecord?.callerNumber ?? null,
        phoneNumber: qual.campaignLead?.phoneNumber ?? qual.callRecord?.callerNumber ?? null
      }
    );

    await this.prisma.leadQualification.update({
      where: { id: qual.id },
      data: { crmSyncStatus: deliveries.length > 0 ? 'QUEUED' : 'NO_ENDPOINTS' }
    });

    return {
      qualificationId: qual.id,
      crmSyncStatus: deliveries.length > 0 ? 'QUEUED' : 'NO_ENDPOINTS',
      deliveriesCount: deliveries.length
    };
  }
}
