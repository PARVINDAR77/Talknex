import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CacheService } from '../../infrastructure/cache/cache.service';
import { WalletService } from '../wallet/wallet.service';
import { TelephonyService } from '../telephony/telephony.service';
import { LeadsQualificationService } from '../leads-qualification/leads-qualification.service';
import {
  CallRecordModel,
  CampaignStatus,
  LeadTemperature,
  VoiceAgentModel,
  VoiceChannel,
  paiseToInrNumber
} from '@talknex/shared';
import { resolveAgentCreditMultiplierBps } from '@talknex/config';
import {
  CreateAgentRequestDto,
  UpdateAgentRequestDto,
  UpdateOrgSettingsRequestDto
} from './dto/app-portal.dto';

@Injectable()
export class AppPortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cacheService: CacheService,
    private readonly walletService: WalletService,
    private readonly telephonyService: TelephonyService,
    private readonly leadsQualificationService: LeadsQualificationService
  ) {}

  private mapAgent(row: any): VoiceAgentModel {
    return {
      id: row.id,
      organizationId: row.organizationId,
      name: row.name,
      industry: row.industry,
      languagePrimary: row.languagePrimary,
      supportedLanguages: Array.isArray(row.supportedLanguages)
        ? (row.supportedLanguages as string[])
        : [],
      systemPrompt: row.systemPrompt,
      greetingMessage: row.greetingMessage,
      sttProvider: row.sttProvider,
      llmProvider: row.llmProvider,
      ttsProvider: row.ttsProvider,
      voiceId: row.voiceId,
      creditMultiplierBps: row.creditMultiplierBps ?? 100,
      allowWhatsAppTransfer: Boolean(row.allowWhatsAppTransfer),
      transferPhoneNumber: row.transferPhoneNumber ?? null,
      isActive: Boolean(row.isActive),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt
    };
  }

  private async mapCallRecord(row: any): Promise<CallRecordModel> {
    const costPaise = BigInt(row.costPaise ?? 0);
    const billedPaise = BigInt(row.billedPaise ?? 0);
    const signedRecordingUrl = row.recordingS3Key
      ? await this.leadsQualificationService.generateRecordingSignedUrl(row.recordingS3Key)
      : row.recordingUrl ?? null;

    return {
      id: row.id,
      organizationId: row.organizationId,
      agentId: row.agentId ?? null,
      campaignId: row.campaignId ?? null,
      campaignLeadId: row.campaignLeadId ?? null,
      livekitRoomName: row.livekitRoomName ?? null,
      callerNumber: row.callerNumber,
      agentName: row.agentName,
      direction: row.direction,
      channel: row.channel as VoiceChannel,
      durationSeconds: row.durationSeconds ?? 0,
      status: row.status,
      sttProvider: row.sttProvider ?? null,
      ttsProvider: row.ttsProvider ?? null,
      llmProvider: row.llmProvider ?? null,
      recordingS3Key: row.recordingS3Key ?? null,
      recordingUrl: signedRecordingUrl,
      amdResult: row.amdResult ?? null,
      endedReason: row.endedReason ?? null,
      latencyP50Ms: row.latencyP50Ms ?? null,
      costPaise: costPaise.toString(),
      billedPaise: billedPaise.toString(),
      costInr: paiseToInrNumber(costPaise),
      billedInr: paiseToInrNumber(billedPaise),
      startedAt: row.startedAt ?? null,
      endedAt: row.endedAt ?? null,
      createdAt: row.createdAt,
      turns: row.turns ?? undefined,
      qualification: row.qualification ?? undefined
    };
  }

  async getOverview(organizationId: string) {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setUTCHours(0, 0, 0, 0);
    sevenDaysAgo.setUTCDate(sevenDaysAgo.getUTCDate() - 6);

    const [
      wallet,
      agentsCount,
      runningCampaignsCount,
      totalCallsCount,
      hotLeadsCount,
      recentCallsRaw,
      inboxTransfers,
      trendCalls,
      trendQualifications
    ] = await Promise.all([
      this.walletService.getWalletSummary(organizationId),
      this.prisma.voiceAgent.count({ where: { organizationId, isActive: true } }),
      this.prisma.campaign.count({
        where: { organizationId, status: CampaignStatus.RUNNING }
      }),
      this.prisma.callRecord.count({ where: { organizationId } }),
      this.prisma.leadQualification.count({
        where: { organizationId, temperature: LeadTemperature.HOT }
      }),
      this.prisma.callRecord.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
        take: 8
      }),
      this.telephonyService.getInboxTransfers(organizationId),
      this.prisma.callRecord.findMany({
        where: { organizationId, createdAt: { gte: sevenDaysAgo } },
        select: { id: true, createdAt: true }
      }),
      this.prisma.leadQualification.findMany({
        where: { organizationId, createdAt: { gte: sevenDaysAgo } },
        select: { id: true, createdAt: true }
      })
    ]);

    const pendingTransfers = inboxTransfers.filter((t) => t.status === 'RINGING');
    const urgentActions: Array<{
      id: string;
      type: string;
      title: string;
      description: string;
      href: string;
      actionLabel: string;
      severity: 'high' | 'medium';
    }> = [];

    if (BigInt(wallet.availablePaise) < 50000n) {
      urgentActions.push({
        id: 'low-wallet',
        type: 'WALLET',
        title: `Low wallet balance (${wallet.availableInr.toFixed(2)} INR available)`,
        description: 'Top up your workspace wallet to keep outbound AI campaigns running without interruption.',
        href: '/app/wallet',
        actionLabel: 'Top Up Wallet',
        severity: 'high'
      });
    }
    if (pendingTransfers.length > 0) {
      urgentActions.push({
        id: 'pending-transfers',
        type: 'INBOX',
        title: `${pendingTransfers.length} live WhatsApp transfer request(s) waiting`,
        description: 'A customer requested to speak with a human advisor in the live browser inbox.',
        href: '/app/inbox',
        actionLabel: 'Open Live Inbox',
        severity: 'high'
      });
    }
    if (agentsCount === 0) {
      urgentActions.push({
        id: 'no-agents',
        type: 'AGENT',
        title: 'Create your first AI Voice Agent',
        description: 'Configure your agent language, knowledge base, and voice in 3 quick steps.',
        href: '/app/agents/new',
        actionLabel: 'Create Agent',
        severity: 'medium'
      });
    }

    const callVolumeTrend: Array<{
      date: string;
      label: string;
      totalCalls: number;
      qualifiedLeads: number;
    }> = [];
    for (let i = 0; i < 7; i++) {
      const day = new Date(sevenDaysAgo);
      day.setUTCDate(sevenDaysAgo.getUTCDate() + i);
      const dayIso = day.toISOString().slice(0, 10);
      const dayLabel = day.toLocaleDateString('en-IN', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC'
      });
      const dayCalls = trendCalls.filter(
        (c) => new Date(c.createdAt).toISOString().slice(0, 10) === dayIso
      ).length;
      const dayQuals = trendQualifications.filter(
        (q) => new Date(q.createdAt).toISOString().slice(0, 10) === dayIso
      ).length;
      callVolumeTrend.push({
        date: dayIso,
        label: dayLabel,
        totalCalls: dayCalls,
        qualifiedLeads: dayQuals
      });
    }

    const urgentQueue = urgentActions.map((item) => ({
      id: item.id,
      severity: item.severity,
      title: item.title,
      description: item.description,
      href: item.href,
      actionLabel: item.actionLabel
    }));

    const recentCalls = await Promise.all(
      recentCallsRaw.map((c) => this.mapCallRecord(c))
    );

    return {
      kpis: {
        activeAgents: agentsCount,
        runningCampaigns: runningCampaignsCount,
        totalCalls: totalCallsCount,
        hotLeads: hotLeadsCount,
        pendingTransfers: pendingTransfers.length,
        walletBalancePaise: wallet.walletBalancePaise,
        walletBalanceInr: wallet.walletBalanceInr,
        availableInr: wallet.availableInr
      },
      urgentActions,
      urgentQueue,
      callVolumeTrend,
      recentCalls
    };
  }

  async listAgents(organizationId: string): Promise<VoiceAgentModel[]> {
    const rows = await this.prisma.voiceAgent.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' }
    });
    return rows.map((r) => this.mapAgent(r));
  }

  async createAgent(
    organizationId: string,
    dto: CreateAgentRequestDto
  ): Promise<VoiceAgentModel> {
    const multiplierBps = resolveAgentCreditMultiplierBps(
      dto.llmProvider,
      dto.ttsProvider
    );

    const created = await this.prisma.voiceAgent.create({
      data: {
        organizationId,
        name: dto.name.trim(),
        industry: dto.industry.trim(),
        languagePrimary: dto.languagePrimary.trim(),
        supportedLanguages: dto.supportedLanguages,
        systemPrompt: dto.systemPrompt.trim(),
        greetingMessage: dto.greetingMessage.trim(),
        sttProvider: dto.sttProvider,
        llmProvider: dto.llmProvider,
        ttsProvider: dto.ttsProvider,
        voiceId: dto.voiceId.trim(),
        creditMultiplierBps: multiplierBps,
        allowWhatsAppTransfer: dto.allowWhatsAppTransfer ?? true,
        transferPhoneNumber: dto.transferPhoneNumber?.trim() || null,
        isActive: true
      }
    });

    return this.mapAgent(created);
  }

  async updateAgent(
    organizationId: string,
    agentId: string,
    dto: UpdateAgentRequestDto
  ): Promise<VoiceAgentModel> {
    const existing = await this.prisma.voiceAgent.findFirst({
      where: { id: agentId, organizationId }
    });
    if (!existing) {
      throw new NotFoundException(`Voice agent '${agentId}' not found`);
    }

    const nextLlm = dto.llmProvider ?? existing.llmProvider;
    const nextTts = dto.ttsProvider ?? existing.ttsProvider;
    const multiplierBps = resolveAgentCreditMultiplierBps(nextLlm, nextTts);

    const updated = await this.prisma.voiceAgent.update({
      where: { id: agentId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.industry !== undefined ? { industry: dto.industry.trim() } : {}),
        ...(dto.languagePrimary !== undefined
          ? { languagePrimary: dto.languagePrimary.trim() }
          : {}),
        ...(dto.supportedLanguages !== undefined
          ? { supportedLanguages: dto.supportedLanguages }
          : {}),
        ...(dto.systemPrompt !== undefined
          ? { systemPrompt: dto.systemPrompt.trim() }
          : {}),
        ...(dto.greetingMessage !== undefined
          ? { greetingMessage: dto.greetingMessage.trim() }
          : {}),
        ...(dto.sttProvider !== undefined ? { sttProvider: dto.sttProvider } : {}),
        ...(dto.llmProvider !== undefined ? { llmProvider: dto.llmProvider } : {}),
        ...(dto.ttsProvider !== undefined ? { ttsProvider: dto.ttsProvider } : {}),
        ...(dto.voiceId !== undefined ? { voiceId: dto.voiceId.trim() } : {}),
        ...(dto.allowWhatsAppTransfer !== undefined
          ? { allowWhatsAppTransfer: dto.allowWhatsAppTransfer }
          : {}),
        ...(dto.transferPhoneNumber !== undefined
          ? { transferPhoneNumber: dto.transferPhoneNumber?.trim() || null }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        creditMultiplierBps: multiplierBps
      }
    });

    return this.mapAgent(updated);
  }

  async deleteAgent(organizationId: string, agentId: string): Promise<{ deleted: true }> {
    const existing = await this.prisma.voiceAgent.findFirst({
      where: { id: agentId, organizationId }
    });
    if (!existing) {
      throw new NotFoundException(`Voice agent '${agentId}' not found`);
    }
    await this.prisma.voiceAgent.delete({ where: { id: agentId } });
    return { deleted: true };
  }

  async listCalls(
    organizationId: string,
    params: { page?: number; limit?: number; channel?: VoiceChannel } = {}
  ) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 20));

    const where: Record<string, unknown> = { organizationId };
    if (params.channel) {
      where.channel = params.channel;
    }

    const [total, rows] = await Promise.all([
      this.prisma.callRecord.count({ where }),
      this.prisma.callRecord.findMany({
        where,
        include: { turns: true, qualification: true },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit
      })
    ]);

    const items = await Promise.all(rows.map((r) => this.mapCallRecord(r)));
    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit))
    };
  }

  private orgPrefsCacheKey(organizationId: string): string {
    return `org:prefs:${organizationId}`;
  }

  private async getOrgDialerPrefs(organizationId: string): Promise<{
    traiWindowStartIst: string;
    traiWindowEndIst: string;
    dndScrubbingEnabled: boolean;
  }> {
    const cached = await this.cacheService.get<{
      traiWindowStartIst: string;
      traiWindowEndIst: string;
      dndScrubbingEnabled: boolean;
    }>(this.orgPrefsCacheKey(organizationId));
    if (cached) {
      return cached;
    }

    const latestAudit = await this.prisma.auditLog.findFirst({
      where: {
        action: 'ORG_SETTINGS_UPDATED',
        entityType: 'Organization',
        entityId: organizationId
      },
      orderBy: { createdAt: 'desc' }
    });

    const payload = (latestAudit?.payload as Record<string, any>) || {};
    return {
      traiWindowStartIst:
        typeof payload.traiWindowStartIst === 'string' ? payload.traiWindowStartIst : '09:00',
      traiWindowEndIst:
        typeof payload.traiWindowEndIst === 'string' ? payload.traiWindowEndIst : '21:00',
      dndScrubbingEnabled:
        payload.dndScrubbingEnabled !== undefined
          ? Boolean(payload.dndScrubbingEnabled)
          : true
    };
  }

  async getSettings(organizationId: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId }
    });
    if (!org) {
      throw new NotFoundException(`Organization '${organizationId}' not found`);
    }

    const prefs = await this.getOrgDialerPrefs(organizationId);
    const walletBalancePaise = BigInt(org.walletBalancePaise ?? 0);
    const reservedPaise = BigInt(org.reservedPaise ?? 0);
    return {
      id: org.id,
      name: org.name,
      organizationName: org.name,
      slug: org.slug,
      businessEmail: org.businessEmail,
      phone: org.phone ?? null,
      industry: org.industry,
      status: org.status,
      traiWindowStartIst: prefs.traiWindowStartIst,
      traiWindowEndIst: prefs.traiWindowEndIst,
      dndScrubbingEnabled: prefs.dndScrubbingEnabled,
      walletBalancePaise: walletBalancePaise.toString(),
      reservedPaise: reservedPaise.toString(),
      walletBalanceInr: paiseToInrNumber(walletBalancePaise),
      createdAt: org.createdAt,
      updatedAt: org.updatedAt
    };
  }

  async updateSettings(
    organizationId: string,
    dto: UpdateOrgSettingsRequestDto,
    userId?: string
  ) {
    const existing = await this.prisma.organization.findUnique({
      where: { id: organizationId }
    });
    if (!existing) {
      throw new NotFoundException(`Organization '${organizationId}' not found`);
    }

    const resolvedName = dto.organizationName ?? dto.name;
    const hasOrgField =
      resolvedName !== undefined ||
      dto.industry !== undefined ||
      dto.businessEmail !== undefined ||
      dto.phone !== undefined;
    const hasPrefField =
      dto.traiWindowStartIst !== undefined ||
      dto.traiWindowEndIst !== undefined ||
      dto.dndScrubbingEnabled !== undefined;
    const hasPasswordChange = dto.newPassword !== undefined;

    if (!hasOrgField && !hasPrefField && !hasPasswordChange) {
      throw new BadRequestException('No updatable fields provided');
    }

    if (hasPasswordChange) {
      if (!userId) {
        throw new BadRequestException('Authenticated user required to update password');
      }
      if (!dto.currentPassword) {
        throw new BadRequestException('Current password is required to set a new password');
      }
      const user = await this.prisma.user.findUnique({ where: { id: userId } });
      if (!user) {
        throw new NotFoundException('User account not found');
      }
      const validCurrent = await argon2.verify(user.passwordHash, dto.currentPassword);
      if (!validCurrent) {
        throw new ForbiddenException('Current password is incorrect');
      }
      const nextHash = await argon2.hash(dto.newPassword!, {
        type: argon2.argon2id,
        memoryCost: 19456,
        timeCost: 2,
        parallelism: 1
      });
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash: nextHash,
          tokenVersion: (user.tokenVersion ?? 1) + 1
        }
      });
    }

    if (hasOrgField) {
      await this.prisma.organization.update({
        where: { id: organizationId },
        data: {
          ...(resolvedName !== undefined ? { name: resolvedName.trim() } : {}),
          ...(dto.industry !== undefined ? { industry: dto.industry.trim() } : {}),
          ...(dto.businessEmail !== undefined
            ? { businessEmail: dto.businessEmail.trim().toLowerCase() }
            : {}),
          ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {})
        }
      });
    }

    if (hasPrefField) {
      const currentPrefs = await this.getOrgDialerPrefs(organizationId);
      const nextPrefs = {
        traiWindowStartIst: dto.traiWindowStartIst ?? currentPrefs.traiWindowStartIst,
        traiWindowEndIst: dto.traiWindowEndIst ?? currentPrefs.traiWindowEndIst,
        dndScrubbingEnabled:
          dto.dndScrubbingEnabled ?? currentPrefs.dndScrubbingEnabled
      };
      await this.cacheService.set(
        this.orgPrefsCacheKey(organizationId),
        nextPrefs,
        30 * 24 * 3600
      );
      await this.prisma.auditLog.create({
        data: {
          action: 'ORG_SETTINGS_UPDATED',
          entityType: 'Organization',
          entityId: organizationId,
          actorId: userId ?? null,
          payload: nextPrefs
        }
      });
    }

    return this.getSettings(organizationId);
  }
}
