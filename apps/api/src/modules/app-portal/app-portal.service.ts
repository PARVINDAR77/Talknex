import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException
} from '@nestjs/common';
import * as argon2 from 'argon2';
import * as crypto from 'node:crypto';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CacheService } from '../../infrastructure/cache/cache.service';
import { WalletService } from '../wallet/wallet.service';
import { TelephonyService } from '../telephony/telephony.service';
import { LeadsQualificationService } from '../leads-qualification/leads-qualification.service';
import {
  AuthProvider,
  CallRecordModel,
  CallStatus,
  CampaignStatus,
  LeadTemperature,
  OrgMemberRole,
  UserRole,
  VoiceAgentModel,
  VoiceChannel,
  normalizeVoiceAgentConfig,
  paiseToInrNumber
} from '@talknex/shared';
import { resolveAgentCreditMultiplierBps } from '@talknex/config';
import {
  CreateAgentRequestDto,
  InviteTeamMemberDto,
  SimulateAgentCallDto,
  UpdateAgentRequestDto,
  UpdateOrgSettingsRequestDto,
  UpdateTeamMemberDto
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
      voiceConfig: normalizeVoiceAgentConfig(row.voiceConfig),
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
      qualification: row.qualification ?? undefined,
      ...(row.callerLabel ? { callerLabel: row.callerLabel } : {}),
      ...(row.campaignLead
        ? {
            campaignLead: {
              id: row.campaignLead.id,
              name: row.campaignLead.name,
              phoneNumber: row.campaignLead.phoneNumber,
              status: row.campaignLead.status,
              nextRetryAt: row.campaignLead.nextRetryAt ?? null,
              customFields: row.campaignLead.customFields ?? null
            }
          }
        : {})
    } as CallRecordModel & {
      callerLabel?: string | null;
      campaignLead?: Record<string, unknown>;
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
      totalQualifiedLeadsCount,
      callbacksScheduledCount,
      callStatsRows,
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
      this.prisma.leadQualification.count({ where: { organizationId } }),
      this.prisma.callRecord.count({
        where: { organizationId, endedReason: 'CALLBACK_SCHEDULED' }
      }),
      this.prisma.callRecord.findMany({
        where: { organizationId },
        select: { durationSeconds: true, latencyP50Ms: true }
      }),
      this.prisma.callRecord.findMany({
        where: { organizationId },
        include: {
          turns: { orderBy: { turnIndex: 'asc' } },
          qualification: true
        },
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

    const totalDurationSeconds = callStatsRows.reduce((s, r) => s + (r.durationSeconds || 0), 0);
    const latencyValues = callStatsRows
      .map((r) => r.latencyP50Ms)
      .filter((v): v is number => typeof v === 'number' && v > 0);
    const avgLatencyMs =
      latencyValues.length > 0
        ? Math.round(latencyValues.reduce((a, b) => a + b, 0) / latencyValues.length)
        : 0;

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
        totalQualifiedLeads: totalQualifiedLeadsCount,
        callbacksScheduled: callbacksScheduledCount,
        totalTalkMinutes: Math.round((totalDurationSeconds / 60) * 10) / 10,
        avgLatencyMs,
        pendingTransfers: pendingTransfers.length,
        walletBalancePaise: wallet.walletBalancePaise,
        walletBalanceInr: wallet.walletBalanceInr,
        availableInr: wallet.availableInr
      },
      subscription: wallet.subscription ?? null,
      sandboxMode: process.env.VOICE_SANDBOX_MODE === 'true',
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
        voiceConfig: normalizeVoiceAgentConfig(dto.voiceConfig) as any,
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
        ...(dto.voiceConfig !== undefined
          ? {
              voiceConfig: normalizeVoiceAgentConfig({
                ...normalizeVoiceAgentConfig((existing as any).voiceConfig),
                ...dto.voiceConfig
              }) as any
            }
          : {}),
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
    params: {
      page?: number;
      limit?: number;
      channel?: VoiceChannel;
      search?: string;
      endedReason?: string;
    } = {}
  ) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 20));

    const where: Record<string, any> = { organizationId };
    if (params.channel && (params.channel as string) !== 'ALL') {
      where.channel = params.channel;
    }
    if (params.endedReason && params.endedReason !== 'ALL') {
      where.endedReason = params.endedReason;
    }
    if (params.search?.trim()) {
      const q = params.search.trim();
      where.OR = [
        { callerNumber: { contains: q, mode: 'insensitive' } },
        { callerLabel: { contains: q, mode: 'insensitive' } },
        { agentName: { contains: q, mode: 'insensitive' } },
        { endedReason: { contains: q, mode: 'insensitive' } }
      ];
    }

    const [total, rows, allOrgStats] = await Promise.all([
      this.prisma.callRecord.count({ where }),
      this.prisma.callRecord.findMany({
        where,
        include: {
          turns: { orderBy: { turnIndex: 'asc' } },
          qualification: true,
          campaignLead: true
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit
      }),
      this.prisma.callRecord.findMany({
        where: { organizationId },
        select: { status: true, endedReason: true, durationSeconds: true, latencyP50Ms: true }
      })
    ]);

    const totalSessions = allOrgStats.length;
    const completedCalls = allOrgStats.filter((r) => r.status === CallStatus.COMPLETED).length;
    const callbacksScheduled = allOrgStats.filter(
      (r) => r.endedReason === 'CALLBACK_SCHEDULED'
    ).length;
    const totalDurationSeconds = allOrgStats.reduce((s, r) => s + (r.durationSeconds || 0), 0);
    const lats = allOrgStats
      .map((r) => r.latencyP50Ms)
      .filter((v): v is number => typeof v === 'number' && v > 0);
    const avgLatencyMs =
      lats.length > 0 ? Math.round(lats.reduce((a, b) => a + b, 0) / lats.length) : 0;

    const items = await Promise.all(rows.map((r) => this.mapCallRecord(r)));
    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      summary: {
        totalSessions,
        completedCalls,
        callbacksScheduled,
        totalDurationSeconds,
        avgLatencyMs
      }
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

  // ==========================================
  // ACTIVE AI PROVIDERS (CONTROLLED BY SUPER ADMIN)
  // ==========================================

  async listActiveProviders() {
    const providers = await this.prisma.aiProvider.findMany({
      where: { isActive: true },
      orderBy: [{ category: 'asc' }, { priority: 'asc' }]
    });
    return providers.map((p) => ({
      id: p.id,
      adapterId: p.adapterId,
      name: p.name,
      category: p.category,
      supportedModels: p.supportedModels,
      supportedLanguages: p.supportedLanguages,
      latencyMs: p.latencyMs,
      priority: p.priority,
      status: p.status
    }));
  }

  // ==========================================
  // WORKSPACE TEAM MANAGEMENT
  // ==========================================

  async listTeamMembers(organizationId: string) {
    const members = await this.prisma.organizationMember.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'asc' },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            isActive: true,
            lastLoginAt: true,
            createdAt: true
          }
        }
      }
    });

    return members.map((m) => ({
      id: m.id,
      userId: m.userId,
      role: m.role,
      name: m.user.name,
      email: m.user.email,
      isActive: m.user.isActive,
      lastLoginAt: m.user.lastLoginAt,
      joinedAt: m.createdAt
    }));
  }

  async inviteTeamMember(organizationId: string, actorUserId: string, dto: InviteTeamMemberDto) {
    const email = dto.email.trim().toLowerCase();
    let user = await this.prisma.user.findUnique({ where: { email } });

    if (user) {
      const existingMember = await this.prisma.organizationMember.findUnique({
        where: { organizationId_userId: { organizationId, userId: user.id } }
      });
      if (existingMember) {
        throw new ConflictException(`'${email}' is already a member of this workspace`);
      }
    } else {
      const passwordHash = await argon2.hash(dto.password, {
        type: argon2.argon2id,
        memoryCost: 19456,
        timeCost: 2,
        parallelism: 1
      });
      user = await this.prisma.user.create({
        data: {
          email,
          name: dto.name.trim(),
          passwordHash,
          role: UserRole.CUSTOMER as any,
          authProvider: AuthProvider.LOCAL as any,
          isActive: true
        }
      });
    }

    const member = await this.prisma.organizationMember.create({
      data: {
        organizationId,
        userId: user.id,
        role: (dto.role || OrgMemberRole.MEMBER) as any
      },
      include: {
        user: {
          select: { id: true, name: true, email: true, isActive: true, lastLoginAt: true }
        }
      }
    });

    await this.cacheService.invalidatePattern('admin:overview:*');
    await this.prisma.auditLog.create({
      data: {
        action: 'TEAM_MEMBER_ADDED',
        entityType: 'OrganizationMember',
        entityId: member.id,
        actorId: actorUserId,
        payload: { organizationId, email, role: member.role }
      }
    });

    return {
      id: member.id,
      userId: member.userId,
      role: member.role,
      name: member.user.name,
      email: member.user.email,
      isActive: member.user.isActive,
      lastLoginAt: member.user.lastLoginAt,
      joinedAt: member.createdAt
    };
  }

  async updateTeamMember(
    organizationId: string,
    memberId: string,
    actorUserId: string,
    dto: UpdateTeamMemberDto
  ) {
    const member = await this.prisma.organizationMember.findFirst({
      where: { id: memberId, organizationId },
      include: { user: true }
    });
    if (!member) {
      throw new NotFoundException('Team member not found in workspace');
    }

    if (dto.role && member.role === 'OWNER' && dto.role !== OrgMemberRole.OWNER) {
      const ownerCount = await this.prisma.organizationMember.count({
        where: { organizationId, role: 'OWNER' }
      });
      if (ownerCount <= 1) {
        throw new BadRequestException('Workspace must retain at least one Owner');
      }
    }

    const updated = await this.prisma.organizationMember.update({
      where: { id: memberId },
      data: {
        ...(dto.role ? { role: dto.role as any } : {})
      },
      include: {
        user: { select: { id: true, name: true, email: true, isActive: true, lastLoginAt: true } }
      }
    });

    if (dto.isActive !== undefined && member.userId !== actorUserId) {
      await this.prisma.user.update({
        where: { id: member.userId },
        data: { isActive: dto.isActive }
      });
    }

    await this.prisma.auditLog.create({
      data: {
        action: 'TEAM_MEMBER_UPDATED',
        entityType: 'OrganizationMember',
        entityId: memberId,
        actorId: actorUserId,
        payload: { organizationId, ...dto }
      }
    });

    return {
      id: updated.id,
      userId: updated.userId,
      role: updated.role,
      name: updated.user.name,
      email: updated.user.email,
      isActive: dto.isActive !== undefined ? dto.isActive : updated.user.isActive,
      lastLoginAt: updated.user.lastLoginAt,
      joinedAt: updated.createdAt
    };
  }

  async removeTeamMember(organizationId: string, memberId: string, actorUserId: string) {
    const member = await this.prisma.organizationMember.findFirst({
      where: { id: memberId, organizationId }
    });
    if (!member) {
      throw new NotFoundException('Team member not found in workspace');
    }
    if (member.userId === actorUserId) {
      throw new BadRequestException('You cannot remove yourself from the workspace');
    }
    if (member.role === 'OWNER') {
      const ownerCount = await this.prisma.organizationMember.count({
        where: { organizationId, role: 'OWNER' }
      });
      if (ownerCount <= 1) {
        throw new BadRequestException('Cannot remove the sole workspace owner');
      }
    }

    await this.prisma.organizationMember.delete({ where: { id: memberId } });
    await this.prisma.auditLog.create({
      data: {
        action: 'TEAM_MEMBER_REMOVED',
        entityType: 'OrganizationMember',
        entityId: memberId,
        actorId: actorUserId,
        payload: { organizationId, removedUserId: member.userId }
      }
    });
    return { success: true };
  }

  // ==========================================
  // CAMPAIGN LEADS & DELETE
  // ==========================================

  async listCampaignLeads(organizationId: string, campaignId: string, page = 1, limit = 50) {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id: campaignId, organizationId }
    });
    if (!campaign) {
      throw new NotFoundException('Campaign not found in workspace');
    }

    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 50));

    const [total, items] = await Promise.all([
      this.prisma.campaignLead.count({ where: { campaignId, organizationId } }),
      this.prisma.campaignLead.findMany({
        where: { campaignId, organizationId },
        orderBy: { createdAt: 'desc' },
        skip: (safePage - 1) * safeLimit,
        take: safeLimit
      })
    ]);

    return {
      items,
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(total / safeLimit))
    };
  }

  async deleteCampaign(organizationId: string, campaignId: string) {
    const campaign = await this.prisma.campaign.findFirst({
      where: { id: campaignId, organizationId }
    });
    if (!campaign) {
      throw new NotFoundException('Campaign not found in workspace');
    }
    if (campaign.status === CampaignStatus.RUNNING) {
      throw new BadRequestException('Pause the running campaign before deleting it');
    }
    await this.prisma.campaign.delete({ where: { id: campaignId } });
    await this.cacheService.invalidatePattern('admin:overview:*');
    return { success: true };
  }

  // ==========================================
  // SANDBOX END-TO-END CALL SIMULATION (VOICE_SANDBOX_MODE=true)
  // ==========================================

  async simulateSandboxCall(organizationId: string, agentId: string, dto: SimulateAgentCallDto) {
    if (process.env.VOICE_SANDBOX_MODE !== 'true') {
      throw new ForbiddenException(
        'Sandbox call simulation is disabled in live production mode'
      );
    }

    const agent = await this.prisma.voiceAgent.findFirst({
      where: { id: agentId, organizationId }
    });
    if (!agent) {
      throw new NotFoundException(`Voice agent '${agentId}' not found in workspace`);
    }

    const callerName = dto.callerName?.trim() || 'Siddharth Kulkarni';
    const callerNumber = dto.callerNumber?.trim() || `+9198${Math.floor(10000000 + Math.random() * 89999999)}`;
    const channel = dto.channel || VoiceChannel.PSTN_SIP;
    const durationSeconds = 68 + Math.floor(Math.random() * 52);
    const multiplierBps = agent.creditMultiplierBps || 100;
    const billedMinutes = Math.max(1, Math.ceil(durationSeconds / 60));
    const billedPaise = BigInt(Math.round(billedMinutes * 320 * (multiplierBps / 100)));
    const costPaise = BigInt(Math.round(billedMinutes * 112));
    const roomName = `demo-room-sim-${crypto.randomBytes(4).toString('hex')}`;
    const now = new Date();
    const startedAt = new Date(now.getTime() - durationSeconds * 1000);

    // Execute real wallet reservation + settlement so ledger & balance stay 100% double-entry consistent
    const idempotencyKey = `sim-call-${roomName}`;
    await this.walletService.reserveCallFunds({
      organizationId,
      amountPaise: billedPaise,
      idempotencyKey,
      multiplierBps,
      description: `Sandbox test call hold (${agent.name})`
    });

    const callRecord = await this.prisma.callRecord.create({
      data: {
        organizationId,
        agentId: agent.id,
        livekitRoomName: roomName,
        callerNumber,
        agentName: agent.name,
        direction: 'outbound',
        channel: channel as any,
        durationSeconds,
        status: CallStatus.COMPLETED as any,
        sttProvider: agent.sttProvider,
        llmProvider: agent.llmProvider,
        ttsProvider: agent.ttsProvider,
        amdResult: 'HUMAN',
        endedReason: 'COMPLETED',
        latencyP50Ms: 395,
        costPaise,
        billedPaise,
        startedAt,
        endedAt: now
      }
    });

    await this.walletService.settleCallReservation({
      organizationId,
      reservedAmountPaise: billedPaise,
      actualBilledPaise: billedPaise,
      idempotencyKey,
      callRecordId: callRecord.id,
      multiplierBps,
      description: `Call charge (${durationSeconds}s · ${agent.name})`
    });

    const isGujarati = agent.languagePrimary.startsWith('gu');
    const isEnglish = agent.languagePrimary.startsWith('en');
    const detectedLang = isGujarati ? 'gu' : isEnglish ? 'en' : 'hi';

    await this.prisma.callTranscriptTurn.createMany({
      data: [
        {
          callRecordId: callRecord.id,
          organizationId,
          turnIndex: 1,
          speaker: 'AGENT',
          text: agent.greetingMessage,
          language: agent.languagePrimary,
          ttsTtfbMs: 112
        },
        {
          callRecordId: callRecord.id,
          organizationId,
          turnIndex: 2,
          speaker: 'USER',
          text: isEnglish
            ? `Hi, I am ${callerName}. Please share pricing details and earliest available appointment slot.`
            : `Namaste, main ${callerName} bol raha hoon. Pricing aur earliest slot ke baare mein batayiye.`,
          language: agent.languagePrimary,
          vadMs: 58,
          sttMs: 124
        },
        {
          callRecordId: callRecord.id,
          organizationId,
          turnIndex: 3,
          speaker: 'AGENT',
          text: isEnglish
            ? 'Certainly! We have a slot open tomorrow at 11:30 AM and I have sent our official brochure to your WhatsApp right now.'
            : 'Bilkul! Kal subah 11:30 AM ka slot khali hai, aur maine aapke WhatsApp par details bhej di hain. Kya main slot confirm kar doon?',
          language: agent.languagePrimary,
          ragMs: 21,
          llmTtftMs: 148,
          ttsTtfbMs: 108
        },
        {
          callRecordId: callRecord.id,
          organizationId,
          turnIndex: 4,
          speaker: 'USER',
          text: isEnglish ? 'Yes, please confirm 11:30 AM tomorrow.' : 'Haan ji, kal 11:30 AM confirm kar dijiye.',
          language: agent.languagePrimary,
          vadMs: 52,
          sttMs: 118
        }
      ]
    });

    const qualification = await this.prisma.leadQualification.create({
      data: {
        organizationId,
        callRecordId: callRecord.id,
        temperature: LeadTemperature.HOT as any,
        score: 91,
        budget: 'Verified Ready',
        authority: 'Decision Maker',
        need: `${agent.industry} Inquiry (${callerName})`,
        timeline: 'Tomorrow 11:30 AM Confirmed',
        languageDetected: detectedLang,
        summary: `${callerName} (${callerNumber}) confirmed interest during live conversation with ${agent.name} and booked tomorrow 11:30 AM slot.`,
        nextAction: 'Follow up with confirmed calendar slot & WhatsApp brochure',
        extractedData: { callerName, channel, simulatedInSandbox: true },
        crmSyncStatus: 'PENDING'
      }
    });

    const todayUtc = new Date();
    todayUtc.setUTCHours(0, 0, 0, 0);
    await this.prisma.usageMetric.upsert({
      where: { date: todayUtc },
      update: {
        callsCount: { increment: 1 },
        callMinutes: { increment: billedMinutes },
        sttMinutes: { increment: billedMinutes },
        ttsCharacters: { increment: 420n },
        llmTokens: { increment: 1250n },
        revenuePaise: { increment: billedPaise }
      },
      create: {
        date: todayUtc,
        callsCount: 1,
        callMinutes: billedMinutes,
        sttMinutes: billedMinutes,
        ttsCharacters: 420n,
        llmTokens: 1250n,
        revenuePaise: billedPaise
      }
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'SANDBOX_CALL_COMPLETED',
        entityType: 'CallRecord',
        entityId: callRecord.id,
        payload: { organizationId, agentName: agent.name, billedPaise: billedPaise.toString() }
      }
    });

    await this.cacheService.invalidatePattern('admin:overview:*');

    return {
      callRecord: await this.mapCallRecord(callRecord),
      qualification,
      debitedInr: paiseToInrNumber(billedPaise)
    };
  }
}
