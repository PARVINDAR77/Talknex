import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { parse as parseCsv } from 'csv-parse/sync';
import * as crypto from 'node:crypto';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CacheService } from '../../infrastructure/cache/cache.service';
import { WalletService } from '../wallet/wallet.service';
import { TelephonyService } from '../telephony/telephony.service';
import { SipPoolService } from '../telephony/sip-pool.service';
import { WhatsAppCallingService } from '../whatsapp-calling/whatsapp-calling.service';
import {
  CallStatus,
  CampaignLeadModel,
  CampaignLeadStatus,
  CampaignModel,
  CampaignStatus,
  VoiceChannel,
  isWithinTraiCallingWindow,
  normalizeIndianPhoneE164
} from '@talknex/shared';
import { CreateCampaignDto, ImportCampaignLeadsDto } from '@talknex/contracts';

export const CAMPAIGNS_DIALER_QUEUE = 'campaigns-dialer';

export interface DialLeadJobData {
  organizationId: string;
  campaignId: string;
  leadId: string;
  amdResult?: 'HUMAN' | 'MACHINE' | 'UNKNOWN';
  outcome?: 'ANSWERED' | 'NO_ANSWER' | 'BUSY';
}

@Injectable()
export class CampaignsService {
  private readonly logger = new Logger(CampaignsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly cacheService: CacheService,
    private readonly walletService: WalletService,
    private readonly telephonyService: TelephonyService,
    private readonly sipPoolService: SipPoolService,
    private readonly whatsAppService: WhatsAppCallingService,
    @Optional() @InjectQueue(CAMPAIGNS_DIALER_QUEUE) private readonly dialerQueue?: Queue
  ) {}

  private mapCampaign(row: any): CampaignModel {
    return {
      id: row.id,
      organizationId: row.organizationId,
      agentId: row.agentId,
      agentName: row.agent?.name,
      name: row.name,
      channel: row.channel as VoiceChannel,
      enableWhatsAppFallback: Boolean(row.enableWhatsAppFallback),
      status: row.status as CampaignStatus,
      traiWindowStartIst: row.traiWindowStartIst ?? '09:00',
      traiWindowEndIst: row.traiWindowEndIst ?? '21:00',
      maxConcurrency: row.maxConcurrency ?? 10,
      maxRetries: row.maxRetries ?? 2,
      totalLeads: row.totalLeads ?? 0,
      completedLeads: row.completedLeads ?? 0,
      scheduledAt: row.scheduledAt ?? null,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt
    };
  }

  private mapLead(row: any): CampaignLeadModel {
    return {
      id: row.id,
      organizationId: row.organizationId,
      campaignId: row.campaignId,
      name: row.name,
      phoneNumber: row.phoneNumber,
      email: row.email ?? null,
      customFields: (row.customFields as Record<string, unknown>) ?? null,
      dndChecked: Boolean(row.dndChecked),
      isDndBlocked: Boolean(row.isDndBlocked),
      optedOut: Boolean(row.optedOut),
      status: row.status as CampaignLeadStatus,
      attempts: row.attempts ?? 0,
      lastAttemptAt: row.lastAttemptAt ?? null,
      nextRetryAt: row.nextRetryAt ?? null,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt
    };
  }

  async listCampaigns(organizationId: string, status?: CampaignStatus) {
    const where: Record<string, unknown> = { organizationId };
    if (status) {
      where.status = status;
    }

    const rows = await this.prisma.campaign.findMany({
      where,
      include: { agent: true },
      orderBy: { createdAt: 'desc' }
    });
    return rows.map((r) => this.mapCampaign(r));
  }

  async createCampaign(organizationId: string, dto: CreateCampaignDto): Promise<CampaignModel> {
    const agent = await this.prisma.voiceAgent.findFirst({
      where: { id: dto.agentId, organizationId }
    });
    if (!agent) {
      throw new NotFoundException(`Voice agent '${dto.agentId}' not found in workspace`);
    }

    const created = await this.prisma.campaign.create({
      data: {
        organizationId,
        agentId: agent.id,
        name: dto.name.trim(),
        channel: (dto.channel || VoiceChannel.PSTN_SIP) as any,
        enableWhatsAppFallback: dto.enableWhatsAppFallback ?? true,
        status: dto.scheduledAt ? (CampaignStatus.SCHEDULED as any) : (CampaignStatus.DRAFT as any),
        traiWindowStartIst: dto.traiWindowStartIst || '09:00',
        traiWindowEndIst: dto.traiWindowEndIst || '21:00',
        maxConcurrency: dto.maxConcurrency ?? 10,
        maxRetries: dto.maxRetries ?? 2,
        scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null
      },
      include: { agent: true }
    });

    return this.mapCampaign(created);
  }

  async updateCampaign(
    organizationId: string,
    campaignId: string,
    patch: Partial<CreateCampaignDto> & { status?: CampaignStatus }
  ): Promise<CampaignModel> {
    const existing = await this.prisma.campaign.findFirst({
      where: { id: campaignId, organizationId }
    });
    if (!existing) {
      throw new NotFoundException(`Campaign '${campaignId}' not found`);
    }

    const updated = await this.prisma.campaign.update({
      where: { id: campaignId },
      data: {
        ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
        ...(patch.channel !== undefined ? { channel: patch.channel as any } : {}),
        ...(patch.enableWhatsAppFallback !== undefined
          ? { enableWhatsAppFallback: patch.enableWhatsAppFallback }
          : {}),
        ...(patch.traiWindowStartIst !== undefined
          ? { traiWindowStartIst: patch.traiWindowStartIst }
          : {}),
        ...(patch.traiWindowEndIst !== undefined
          ? { traiWindowEndIst: patch.traiWindowEndIst }
          : {}),
        ...(patch.maxConcurrency !== undefined ? { maxConcurrency: patch.maxConcurrency } : {}),
        ...(patch.maxRetries !== undefined ? { maxRetries: patch.maxRetries } : {}),
        ...(patch.status !== undefined ? { status: patch.status as any } : {})
      },
      include: { agent: true }
    });

    return this.mapCampaign(updated);
  }

  private getBlockedDndSet(): Set<string> {
    const raw = this.configService.get<string>('DND_BLOCKED_NUMBERS', '');
    return new Set(
      raw
        .split(',')
        .map((n) => n.trim())
        .filter(Boolean)
        .map((n) => normalizeIndianPhoneE164(n))
    );
  }

  async importLeadsCsvBuffer(
    organizationId: string,
    campaignId: string,
    csvBuffer: Buffer
  ) {
    if (!csvBuffer || csvBuffer.length === 0) {
      throw new BadRequestException('CSV file is empty');
    }

    let records: Array<Record<string, string>>;
    try {
      records = parseCsv(csvBuffer, {
        columns: true,
        skip_empty_lines: true,
        trim: true
      });
    } catch (err) {
      throw new BadRequestException(
        `Invalid CSV format: ${err instanceof Error ? err.message : 'parse error'}`
      );
    }

    const leads = records
      .map((row) => {
        const phone =
          row.phoneNumber || row.phone || row.mobile || row.Phone || row.Mobile || '';
        const name = row.name || row.full_name || row.Name || 'Prospect';
        const email = row.email || row.Email || undefined;
        const dndFlag = String(row.dnd || row.isDnd || '').toLowerCase() === 'true';
        const optedOutFlag = String(row.optedOut || row.opted_out || '').toLowerCase() === 'true';
        return {
          name: name.trim(),
          phoneNumber: phone.trim(),
          email: email?.trim() || undefined,
          customFields: {
            ...row,
            dnd: dndFlag,
            optedOut: optedOutFlag
          }
        };
      })
      .filter((l) => l.phoneNumber.length >= 10);

    if (leads.length === 0) {
      throw new BadRequestException('No valid lead rows with phone numbers found in CSV');
    }

    return this.importLeads(organizationId, campaignId, { leads });
  }

  async importLeads(
    organizationId: string,
    campaignId: string,
    dto: ImportCampaignLeadsDto
  ) {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id: campaignId, organizationId }
    });
    if (!campaign) {
      throw new NotFoundException(`Campaign '${campaignId}' not found`);
    }

    const optedOutRows = await this.prisma.campaignLead.findMany({
      where: { organizationId, optedOut: true }
    });
    const optedOutNumbers = new Set(optedOutRows.map((r) => r.phoneNumber));
    const dndBlocklist = this.getBlockedDndSet();

    let importedCount = 0;
    let dndBlockedCount = 0;
    let optedOutCount = 0;
    const createdLeads: CampaignLeadModel[] = [];

    for (const item of dto.leads) {
      const normalizedPhone = normalizeIndianPhoneE164(item.phoneNumber);
      const custom = (item.customFields || {}) as Record<string, unknown>;
      const customOptedOut =
        custom.optedOut === true || String(custom.optedOut ?? '').toLowerCase() === 'true';
      const customDnd =
        custom.dnd === true || String(custom.dnd ?? '').toLowerCase() === 'true';
      const isOptedOut = optedOutNumbers.has(normalizedPhone) || customOptedOut;
      const isDndBlocked =
        !isOptedOut && (dndBlocklist.has(normalizedPhone) || customDnd);

      const status = isOptedOut
        ? CampaignLeadStatus.OPTED_OUT
        : isDndBlocked
          ? CampaignLeadStatus.DND_BLOCKED
          : CampaignLeadStatus.PENDING;

      if (isOptedOut) optedOutCount += 1;
      else if (isDndBlocked) dndBlockedCount += 1;
      else importedCount += 1;

      const created = await this.prisma.campaignLead.create({
        data: {
          organizationId,
          campaignId,
          name: item.name.trim(),
          phoneNumber: normalizedPhone,
          email: item.email ?? null,
          customFields: item.customFields ? (item.customFields as any) : null,
          dndChecked: true,
          isDndBlocked,
          optedOut: isOptedOut,
          status: status as any
        }
      });
      createdLeads.push(this.mapLead(created));
    }

    const totalLeads = await this.prisma.campaignLead.count({
      where: { campaignId, organizationId }
    });
    await this.prisma.campaign.update({
      where: { id: campaignId },
      data: { totalLeads }
    });

    return {
      campaignId,
      totalLeads,
      eligibleCount: importedCount,
      dndBlockedCount,
      optedOutCount,
      leads: createdLeads
    };
  }

  async startCampaign(
    organizationId: string,
    campaignId: string,
    now: Date = new Date()
  ) {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id: campaignId, organizationId },
      include: { agent: true }
    });
    if (!campaign) {
      throw new NotFoundException(`Campaign '${campaignId}' not found`);
    }

    if (
      campaign.channel === VoiceChannel.PSTN_SIP &&
      !isWithinTraiCallingWindow(
        now,
        campaign.traiWindowStartIst || '09:00',
        campaign.traiWindowEndIst || '21:00'
      )
    ) {
      throw new BadRequestException(
        `TRAI calling window (${campaign.traiWindowStartIst || '09:00'}–${campaign.traiWindowEndIst || '21:00'} IST) is currently closed for PSTN dialing`
      );
    }

    const wallet = await this.walletService.getWalletSummary(organizationId);
    const minReservePaise = this.computeMinReservePaise(
      campaign.agent?.creditMultiplierBps ?? 100
    );
    if (BigInt(wallet.availablePaise) < minReservePaise) {
      throw new ConflictException(
        'Insufficient available wallet balance to start campaign dialing'
      );
    }

    const updated = await this.prisma.campaign.update({
      where: { id: campaignId },
      data: { status: CampaignStatus.RUNNING as any },
      include: { agent: true }
    });

    const pendingLeads = await this.prisma.campaignLead.findMany({
      where: {
        campaignId,
        organizationId,
        status: CampaignLeadStatus.PENDING,
        isDndBlocked: false,
        optedOut: false
      },
      orderBy: { createdAt: 'asc' }
    });

    let queuedCount = 0;
    for (const lead of pendingLeads) {
      await this.prisma.campaignLead.update({
        where: { id: lead.id },
        data: { status: CampaignLeadStatus.QUEUED as any }
      });

      if (this.dialerQueue && this.cacheService.isRedisActive()) {
        try {
          await this.dialerQueue.add(
            'dial-lead',
            {
              organizationId,
              campaignId,
              leadId: lead.id
            } satisfies DialLeadJobData,
            {
              attempts: Math.max(1, (campaign.maxRetries ?? 2) + 1),
              backoff: { type: 'exponential', delay: 15_000 },
              removeOnComplete: true
            }
          );
          queuedCount += 1;
          continue;
        } catch (err) {
          this.logger.warn(
            `BullMQ dial enqueue failed: ${err instanceof Error ? err.message : err}`
          );
        }
      }
      queuedCount += 1;
    }

    return {
      campaign: this.mapCampaign(updated),
      queuedLeads: queuedCount
    };
  }

  async pauseCampaign(organizationId: string, campaignId: string): Promise<CampaignModel> {
    const existing = await this.prisma.campaign.findFirst({
      where: { id: campaignId, organizationId }
    });
    if (!existing) {
      throw new NotFoundException(`Campaign '${campaignId}' not found`);
    }

    const updated = await this.prisma.campaign.update({
      where: { id: campaignId },
      data: { status: CampaignStatus.PAUSED as any },
      include: { agent: true }
    });
    return this.mapCampaign(updated);
  }

  computeNextTraiWindowStart(now: Date = new Date(), startIst = '09:00'): Date {
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(startIst.trim());
    const startHour = match ? Number(match[1]) : 9;
    const startMin = match ? Number(match[2]) : 0;
    const istOffsetMs = 330 * 60_000;
    const istNow = new Date(now.getTime() + istOffsetMs);
    let targetUtcMs =
      Date.UTC(
        istNow.getUTCFullYear(),
        istNow.getUTCMonth(),
        istNow.getUTCDate(),
        startHour,
        startMin,
        0,
        0
      ) - istOffsetMs;
    if (targetUtcMs <= now.getTime()) {
      targetUtcMs += 24 * 60 * 60 * 1000;
    }
    return new Date(targetUtcMs);
  }

  async dispatchPendingLeads(
    organizationId: string,
    campaignId: string,
    limit = 25
  ): Promise<number> {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id: campaignId, organizationId, status: CampaignStatus.RUNNING }
    });
    if (!campaign) return 0;

    const pendingLeads = await this.prisma.campaignLead.findMany({
      where: {
        campaignId,
        organizationId,
        status: CampaignLeadStatus.PENDING,
        isDndBlocked: false,
        optedOut: false
      },
      take: limit,
      orderBy: { createdAt: 'asc' }
    });

    let count = 0;
    for (const lead of pendingLeads) {
      await this.prisma.campaignLead.update({
        where: { id: lead.id },
        data: { status: CampaignLeadStatus.QUEUED as any }
      });
      if (this.dialerQueue && this.cacheService.isRedisActive()) {
        await this.dialerQueue
          .add(
            'dial-lead',
            { organizationId, campaignId, leadId: lead.id } satisfies DialLeadJobData,
            {
              attempts: Math.max(1, (campaign.maxRetries ?? 2) + 1),
              backoff: { type: 'exponential', delay: 15_000 },
              removeOnComplete: true
            }
          )
          .catch(() => {});
      }
      count += 1;
    }
    return count;
  }

  private computeMinReservePaise(multiplierBps: number): bigint {
    const baseRatePaise = BigInt(
      Number(this.configService.get<string>('BASE_CALL_RATE_PAISE_PER_MIN', '200')) || 200
    );
    return (baseRatePaise * BigInt(multiplierBps || 100)) / 100n;
  }

  async processDialJob(job: DialLeadJobData, now: Date = new Date()) {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id: job.campaignId, organizationId: job.organizationId },
      include: { agent: true }
    });
    if (!campaign || campaign.status !== CampaignStatus.RUNNING) {
      return { dialed: false, reason: 'CAMPAIGN_NOT_RUNNING' };
    }

    const lead = await this.prisma.campaignLead.findFirst({
      where: {
        id: job.leadId,
        campaignId: job.campaignId,
        organizationId: job.organizationId
      }
    });
    if (!lead) {
      return { dialed: false, reason: 'LEAD_NOT_FOUND' };
    }
    if (lead.isDndBlocked || lead.optedOut) {
      await this.prisma.campaignLead.update({
        where: { id: lead.id },
        data: {
          status: (lead.optedOut
            ? CampaignLeadStatus.OPTED_OUT
            : CampaignLeadStatus.DND_BLOCKED) as any
        }
      });
      return {
        dialed: false,
        reason: lead.optedOut ? 'OPTED_OUT' : 'DND_BLOCKED'
      };
    }

    // 1. Enforce TRAI 09:00-21:00 IST window for PSTN calls
    if (
      campaign.channel === VoiceChannel.PSTN_SIP &&
      !isWithinTraiCallingWindow(
        now,
        campaign.traiWindowStartIst || '09:00',
        campaign.traiWindowEndIst || '21:00'
      )
    ) {
      const nextWindowAt = this.computeNextTraiWindowStart(
        now,
        campaign.traiWindowStartIst || '09:00'
      );
      await this.prisma.campaignLead.update({
        where: { id: lead.id },
        data: {
          status: CampaignLeadStatus.PENDING as any,
          nextRetryAt: nextWindowAt
        }
      });

      const delayMs = Math.max(1000, nextWindowAt.getTime() - now.getTime());
      if (this.dialerQueue && this.cacheService.isRedisActive()) {
        await this.dialerQueue
          .add(
            'dial-lead',
            {
              organizationId: job.organizationId,
              campaignId: job.campaignId,
              leadId: job.leadId
            } satisfies DialLeadJobData,
            {
              delay: delayMs,
              attempts: Math.max(1, (campaign.maxRetries ?? 2) + 1),
              backoff: { type: 'exponential', delay: 15_000 },
              removeOnComplete: true
            }
          )
          .catch(() => {});
      }

      return {
        dialed: false,
        reason: 'OUTSIDE_TRAI_WINDOW',
        nextRetryAt: nextWindowAt.toISOString(),
        retryDelayMs: delayMs
      };
    }

    // 2. Atomic wallet reservation pre-check
    const callRecordId = crypto.randomUUID();
    const roomName = `dial-${callRecordId.slice(0, 12)}`;
    const multiplierBps = campaign.agent?.creditMultiplierBps ?? 100;
    const minReservePaise = this.computeMinReservePaise(multiplierBps);

    try {
      await this.walletService.reserveCallFunds({
        organizationId: job.organizationId,
        amountPaise: minReservePaise,
        idempotencyKey: `call-reserve:${callRecordId}`,
        callRecordId,
        multiplierBps,
        description: `Pre-dial reserve for campaign '${campaign.name}'`
      });
    } catch {
      await this.prisma.campaign.update({
        where: { id: campaign.id },
        data: { status: CampaignStatus.PAUSED as any }
      });
      await this.prisma.campaignLead.update({
        where: { id: lead.id },
        data: { status: CampaignLeadStatus.PENDING as any }
      });
      return { dialed: false, reason: 'INSUFFICIENT_WALLET_BALANCE' };
    }

    // 3. Acquire SIP channel lease & dial (or WhatsApp call)
    const nextAttempt = (lead.attempts ?? 0) + 1;
    await this.prisma.campaignLead.update({
      where: { id: lead.id },
      data: {
        status: CampaignLeadStatus.DIALING as any,
        attempts: nextAttempt,
        lastAttemptAt: now
      }
    });

    const callRecord = await this.prisma.callRecord.create({
      data: {
        id: callRecordId,
        organizationId: job.organizationId,
        agentId: campaign.agentId,
        campaignId: campaign.id,
        campaignLeadId: lead.id,
        livekitRoomName: roomName,
        callerNumber: lead.phoneNumber,
        agentName: campaign.agent?.name ?? 'TalkNex AI Agent',
        direction: 'outbound',
        channel: campaign.channel as any,
        status: CallStatus.IN_PROGRESS as any,
        sttProvider: campaign.agent?.sttProvider ?? 'sarvam',
        llmProvider: campaign.agent?.llmProvider ?? 'gemini_flash',
        ttsProvider: campaign.agent?.ttsProvider ?? 'azure_neural',
        startedAt: now
      }
    });

    let sipDialResult: { poolId?: string; sipCallId?: string } = {};
    if (campaign.channel === VoiceChannel.PSTN_SIP) {
      try {
        sipDialResult = await this.telephonyService.dialOutboundSipParticipant({
          organizationId: job.organizationId,
          callRecordId: callRecord.id,
          roomName,
          toNumber: lead.phoneNumber,
          agentId: campaign.agentId,
          campaignId: campaign.id,
          campaignLeadId: lead.id
        });
      } catch (err) {
        await this.walletService.settleCallReservation({
          organizationId: job.organizationId,
          reservedAmountPaise: minReservePaise,
          actualBilledPaise: 0n,
          idempotencyKey: `call-settle:${callRecord.id}`,
          callRecordId: callRecord.id,
          multiplierBps,
          description: 'SIP channel unavailable release'
        });
        await this.prisma.callRecord.update({
          where: { id: callRecord.id },
          data: { status: CallStatus.FAILED as any, endedReason: 'SIP_POOL_BUSY', endedAt: now }
        });
        await this.prisma.campaignLead.update({
          where: { id: lead.id },
          data: { status: CampaignLeadStatus.PENDING as any }
        });
        return {
          dialed: false,
          reason: err instanceof Error ? err.message : 'SIP_POOL_BUSY'
        };
      }
    } else if (campaign.channel === VoiceChannel.WHATSAPP) {
      await this.whatsAppService.sendCallPermissionRequest(
        job.organizationId,
        lead.phoneNumber
      );
    }

    // 4. Handle AMD / missed-call fallback if simulated/reported on dial
    if (job.amdResult === 'MACHINE' || job.outcome === 'NO_ANSWER' || job.outcome === 'BUSY') {
      if (sipDialResult.poolId) {
        await this.sipPoolService.releaseLease(sipDialResult.poolId, callRecord.id);
      }
      await this.walletService.settleCallReservation({
        organizationId: job.organizationId,
        reservedAmountPaise: minReservePaise,
        actualBilledPaise: 0n,
        idempotencyKey: `call-settle:${callRecord.id}`,
        callRecordId: callRecord.id,
        multiplierBps,
        description: `Call ${job.amdResult === 'MACHINE' ? 'AMD MACHINE' : job.outcome} release`
      });

      const leadNextStatus =
        job.outcome === 'BUSY'
          ? CampaignLeadStatus.BUSY
          : CampaignLeadStatus.NO_ANSWER;

      await this.prisma.callRecord.update({
        where: { id: callRecord.id },
        data: {
          status: (job.outcome === 'BUSY' ? CallStatus.BUSY : CallStatus.NO_ANSWER) as any,
          amdResult: job.amdResult ?? 'UNKNOWN',
          endedReason: job.amdResult === 'MACHINE' ? 'AMD_MACHINE' : job.outcome,
          endedAt: new Date()
        }
      });

      await this.prisma.campaignLead.update({
        where: { id: lead.id },
        data: {
          status: leadNextStatus as any,
          nextRetryAt:
            nextAttempt <= (campaign.maxRetries ?? 2)
              ? new Date(now.getTime() + 30 * 60 * 1000)
              : null
        }
      });

      let whatsappFallback: unknown = null;
      if (campaign.enableWhatsAppFallback) {
        whatsappFallback = await this.whatsAppService.sendMissedCallCallbackTemplate(
          job.organizationId,
          lead.phoneNumber,
          lead.name
        );
      }

      return {
        dialed: true,
        callRecordId: callRecord.id,
        amdResult: job.amdResult ?? null,
        outcome: job.outcome ?? 'NO_ANSWER',
        whatsappFallbackTriggered: Boolean(campaign.enableWhatsAppFallback),
        whatsappFallback
      };
    }

    return {
      dialed: true,
      callRecordId: callRecord.id,
      roomName,
      channel: campaign.channel,
      sipCallId: sipDialResult.sipCallId ?? null,
      poolId: sipDialResult.poolId ?? null
    };
  }
}
