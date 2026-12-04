import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { paiseToInrNumber } from '@talknex/shared';

@Injectable()
export class AdminAnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  private resolveCutoff(timeRange: string): Date {
    const now = Date.now();
    switch (timeRange) {
      case '24 Hours':
      case 'Today':
        return new Date(now - 24 * 60 * 60 * 1000);
      case 'Last 7 Days':
        return new Date(now - 7 * 24 * 60 * 60 * 1000);
      case 'Last 90 Days':
        return new Date(now - 90 * 24 * 60 * 60 * 1000);
      case 'Last 30 Days':
      default:
        return new Date(now - 30 * 24 * 60 * 60 * 1000);
    }
  }

  async getAnalytics(timeRange = 'Last 30 Days') {
    const cutoff = this.resolveCutoff(timeRange);

    const [
      calls,
      turnAgg,
      languageGroups,
      usageMetrics,
      leadTempGroups,
      aiProviders
    ] = await Promise.all([
      this.prisma.callRecord.findMany({
        where: { createdAt: { gte: cutoff } },
        select: {
          id: true,
          channel: true,
          status: true,
          durationSeconds: true,
          latencyP50Ms: true,
          costPaise: true,
          billedPaise: true,
          sttProvider: true,
          llmProvider: true,
          ttsProvider: true,
          createdAt: true
        }
      }),
      this.prisma.callTranscriptTurn.aggregate({
        where: { createdAt: { gte: cutoff } },
        _avg: {
          vadMs: true,
          sttMs: true,
          ragMs: true,
          llmTtftMs: true,
          ttsTtfbMs: true
        },
        _count: { id: true }
      }),
      this.prisma.leadQualification.groupBy({
        by: ['languageDetected'],
        where: { createdAt: { gte: cutoff } },
        _count: { id: true }
      }),
      this.prisma.usageMetric.findMany({
        where: { date: { gte: cutoff } },
        orderBy: { date: 'asc' }
      }),
      this.prisma.leadQualification.groupBy({
        by: ['temperature'],
        where: { createdAt: { gte: cutoff } },
        _count: { id: true }
      }),
      this.prisma.aiProvider.findMany({
        orderBy: [{ category: 'asc' }, { priority: 'asc' }]
      })
    ]);

    const totalCalls = calls.length;
    const totalSeconds = calls.reduce((sum, c) => sum + (c.durationSeconds || 0), 0);
    const totalMinutes = Math.round(totalSeconds / 60);
    const avgDurationSeconds = totalCalls > 0 ? Math.round(totalSeconds / totalCalls) : 0;

    const totalCostPaise = calls.reduce((sum, c) => sum + BigInt(c.costPaise ?? 0), 0n);
    const totalBilledPaise = calls.reduce((sum, c) => sum + BigInt(c.billedPaise ?? 0), 0n);
    const totalCostInr = paiseToInrNumber(totalCostPaise);
    const totalBilledInr = paiseToInrNumber(totalBilledPaise);
    const grossMarginPercent =
      totalBilledInr > 0
        ? Math.round(((totalBilledInr - totalCostInr) / totalBilledInr) * 1000) / 10
        : 0;

    const latencyValues = calls
      .map((c) => c.latencyP50Ms)
      .filter((v): v is number => typeof v === 'number' && v > 0)
      .sort((a, b) => a - b);
    const avgLatencyMs =
      latencyValues.length > 0
        ? Math.round(latencyValues.reduce((a, b) => a + b, 0) / latencyValues.length)
        : 0;
    const p95LatencyMs =
      latencyValues.length > 0
        ? latencyValues[Math.min(latencyValues.length - 1, Math.floor(latencyValues.length * 0.95))]
        : 0;

    const vadMs = Math.round(turnAgg._avg.vadMs ?? 0);
    const sttMs = Math.round(turnAgg._avg.sttMs ?? 0);
    const ragMs = Math.round(turnAgg._avg.ragMs ?? 0);
    const llmTtftMs = Math.round(turnAgg._avg.llmTtftMs ?? 0);
    const ttsTtfbMs = Math.round(turnAgg._avg.ttsTtfbMs ?? 0);
    const pipelineTotalMs = vadMs + sttMs + ragMs + llmTtftMs + ttsTtfbMs;

    const latencyBreakdown = [
      { stage: 'Voice Activity Detection (VAD)', ms: vadMs },
      { stage: 'Speech-to-Text (STT)', ms: sttMs },
      { stage: 'Knowledge Retrieval (RAG)', ms: ragMs },
      { stage: 'LLM First Token (TTFT)', ms: llmTtftMs },
      { stage: 'Voice Synthesis (TTS)', ms: ttsTtfbMs }
    ].map((item) => ({
      ...item,
      share: pipelineTotalMs > 0 ? Math.round((item.ms / pipelineTotalMs) * 1000) / 10 : 0
    }));

    const channelMap = new Map<string, { calls: number; seconds: number; billedPaise: bigint }>();
    for (const c of calls) {
      const cur = channelMap.get(c.channel) || { calls: 0, seconds: 0, billedPaise: 0n };
      cur.calls += 1;
      cur.seconds += c.durationSeconds || 0;
      cur.billedPaise += BigInt(c.billedPaise ?? 0);
      channelMap.set(c.channel, cur);
    }

    const channelBreakdown = ['PSTN_SIP', 'WHATSAPP', 'WEB_WEBRTC'].map((ch) => {
      const stat = channelMap.get(ch) || { calls: 0, seconds: 0, billedPaise: 0n };
      return {
        channel: ch,
        calls: stat.calls,
        minutes: Math.round(stat.seconds / 60),
        billedInr: paiseToInrNumber(stat.billedPaise),
        sharePercent: totalCalls > 0 ? Math.round((stat.calls / totalCalls) * 100) : 0
      };
    });

    const totalLangCount = languageGroups.reduce((s, g) => s + g._count.id, 0);
    const languageBreakdown = languageGroups
      .map((g) => ({
        language: g.languageDetected || 'unspecified',
        count: g._count.id,
        sharePercent: totalLangCount > 0 ? Math.round((g._count.id / totalLangCount) * 100) : 0
      }))
      .sort((a, b) => b.count - a.count);

    const providerCallCounts = new Map<string, { calls: number; costPaise: bigint }>();
    for (const c of calls) {
      for (const adapter of [c.sttProvider, c.llmProvider, c.ttsProvider]) {
        if (!adapter) continue;
        const cur = providerCallCounts.get(adapter) || { calls: 0, costPaise: 0n };
        cur.calls += 1;
        cur.costPaise += BigInt(c.costPaise ?? 0) / 3n;
        providerCallCounts.set(adapter, cur);
      }
    }

    const providerEconomics = aiProviders.map((p) => {
      const usage = providerCallCounts.get(p.adapterId) || { calls: 0, costPaise: 0n };
      return {
        id: p.id,
        name: p.name,
        category: p.category,
        adapterId: p.adapterId,
        callsHandled: usage.calls,
        estimatedCostInr: paiseToInrNumber(usage.costPaise),
        unitRate: p.estimatedCostPerUnit,
        latencyMs: p.latencyMs,
        status: p.status,
        isActive: p.isActive
      };
    });

    const totalTokens = usageMetrics.reduce((s, u) => s + BigInt(u.llmTokens ?? 0), 0n);

    return {
      timeRange,
      summary: {
        totalCalls,
        totalMinutes,
        avgDurationSeconds,
        avgLatencyMs,
        p95LatencyMs,
        totalCostInr,
        totalBilledInr,
        grossMarginPercent,
        blendedCostPerMinInr: totalMinutes > 0 ? Math.round((totalCostInr / totalMinutes) * 100) / 100 : 0,
        totalLlmTokens: totalTokens.toString(),
        totalTranscriptTurns: turnAgg._count.id
      },
      leadTemperatures: {
        HOT: leadTempGroups.find((g) => g.temperature === 'HOT')?._count.id ?? 0,
        WARM: leadTempGroups.find((g) => g.temperature === 'WARM')?._count.id ?? 0,
        COLD: leadTempGroups.find((g) => g.temperature === 'COLD')?._count.id ?? 0
      },
      channelBreakdown,
      languageBreakdown,
      latencyBreakdown,
      providerEconomics,
      dailyTrend: usageMetrics.map((m) => ({
        date: new Date(m.date).toISOString().slice(0, 10),
        callsCount: m.callsCount,
        callMinutes: m.callMinutes,
        revenueInr: paiseToInrNumber(BigInt(m.revenuePaise ?? 0))
      }))
    };
  }

  async getUsageAttribution(timeRange = 'Last 30 Days') {
    const cutoff = this.resolveCutoff(timeRange);

    const [providers, usageEvents, calls, orgs, users, agents] = await Promise.all([
      this.prisma.aiProvider.findMany({
        orderBy: [{ category: 'asc' }, { isDefault: 'desc' }, { priority: 'asc' }]
      }),
      this.prisma.providerUsageEvent.findMany({
        where: { createdAt: { gte: cutoff } },
        orderBy: { createdAt: 'desc' }
      }),
      this.prisma.callRecord.findMany({
        where: { createdAt: { gte: cutoff } },
        select: {
          id: true,
          organizationId: true,
          agentId: true,
          agentName: true,
          userId: true,
          callerLabel: true,
          callerNumber: true,
          channel: true,
          durationSeconds: true,
          latencyP50Ms: true,
          costPaise: true,
          billedPaise: true,
          createdAt: true
        },
        orderBy: { createdAt: 'desc' }
      }),
      this.prisma.organization.findMany({
        select: { id: true, name: true, slug: true, industry: true }
      }),
      this.prisma.user.findMany({
        select: { id: true, name: true, email: true, role: true }
      }),
      this.prisma.voiceAgent.findMany({
        select: { id: true, name: true, industry: true, organizationId: true, isPublicShowcase: true }
      })
    ]);

    const orgById = new Map(orgs.map((o) => [o.id, o]));
    const userById = new Map(users.map((u) => [u.id, u]));
    const agentById = new Map(agents.map((a) => [a.id, a]));
    const providerById = new Map(providers.map((p) => [p.id, p]));

    // 1. Provider limits & utilization
    const eventsByProvider = new Map<string, { count: number; fallbacks: number; rangeUnits: number; rangeCostInr: number }>();
    for (const ev of usageEvents) {
      const cur = eventsByProvider.get(ev.providerId) || { count: 0, fallbacks: 0, rangeUnits: 0, rangeCostInr: 0 };
      cur.count += 1;
      if (ev.isFallback) cur.fallbacks += 1;
      cur.rangeUnits += Number(ev.unitsUsed ?? 0);
      cur.rangeCostInr += Number(ev.estimatedCostInr ?? 0);
      eventsByProvider.set(ev.providerId, cur);
    }

    const providerLimits = providers.map((p: any) => {
      const creditLimitUnits = Number(p.creditLimitUnits ?? 0);
      const usedUnits = Number(p.usedUnits ?? 0);
      const creditLimitInr = Number(p.creditLimitInr ?? 0);
      const usedCostInr = Number(p.usedCostInr ?? 0);
      const remainingUnits = creditLimitUnits > 0 ? Math.max(0, Number((creditLimitUnits - usedUnits).toFixed(2))) : null;
      const remainingInr = creditLimitInr > 0 ? Math.max(0, Number((creditLimitInr - usedCostInr).toFixed(2))) : null;
      const unitPct = creditLimitUnits > 0 ? (usedUnits / creditLimitUnits) * 100 : 0;
      const inrPct = creditLimitInr > 0 ? (usedCostInr / creditLimitInr) * 100 : 0;
      const utilizationPercent =
        creditLimitUnits > 0 || creditLimitInr > 0
          ? Math.min(100, Math.round(Math.max(unitPct, inrPct) * 10) / 10)
          : 0;
      const quotaStatus =
        creditLimitUnits === 0 && creditLimitInr === 0
          ? 'UNLIMITED'
          : utilizationPercent >= 100
            ? 'EXHAUSTED'
            : utilizationPercent >= 80
              ? 'WARNING_80'
              : 'OK';
      const evStat = eventsByProvider.get(p.id) || { count: 0, fallbacks: 0, rangeUnits: 0, rangeCostInr: 0 };

      return {
        id: p.id,
        name: p.name,
        category: p.category,
        adapterId: p.adapterId,
        accountEmail: p.accountEmail ?? null,
        unitType: p.unitType ?? 'minutes',
        isDefault: Boolean(p.isDefault),
        isActive: Boolean(p.isActive),
        autoFailover: p.autoFailover !== false,
        keyConfigured: Boolean(p.apiKeyEncrypted),
        apiKeyMasked: p.apiKeyMasked,
        creditLimitUnits,
        usedUnits,
        remainingUnits,
        creditLimitInr,
        usedCostInr,
        remainingInr,
        utilizationPercent,
        quotaStatus,
        eventsInPeriod: evStat.count,
        fallbackTriggers: evStat.fallbacks,
        periodUnits: Math.round(evStat.rangeUnits * 100) / 100,
        periodCostInr: Math.round(evStat.rangeCostInr * 100) / 100
      };
    });

    // 2. Per-organization attribution
    const orgAgg = new Map<string, {
      organizationId: string;
      organizationName: string;
      industry: string;
      calls: number;
      totalSeconds: number;
      sttMinutes: number;
      llmTokens: number;
      ttsCharacters: number;
      providerCostInr: number;
      billedInr: number;
      lastActivityAt: string | null;
    }>();

    const ensureOrg = (orgId: string) => {
      let entry = orgAgg.get(orgId);
      if (!entry) {
        const org = orgById.get(orgId);
        entry = {
          organizationId: orgId,
          organizationName: org?.name ?? orgId,
          industry: org?.industry ?? 'General',
          calls: 0,
          totalSeconds: 0,
          sttMinutes: 0,
          llmTokens: 0,
          ttsCharacters: 0,
          providerCostInr: 0,
          billedInr: 0,
          lastActivityAt: null
        };
        orgAgg.set(orgId, entry);
      }
      return entry;
    };

    for (const c of calls) {
      const entry = ensureOrg(c.organizationId);
      entry.calls += 1;
      entry.totalSeconds += c.durationSeconds || 0;
      entry.billedInr += paiseToInrNumber(BigInt(c.billedPaise ?? 0));
      const iso = new Date(c.createdAt).toISOString();
      if (!entry.lastActivityAt || iso > entry.lastActivityAt) entry.lastActivityAt = iso;
    }

    for (const ev of usageEvents) {
      if (!ev.organizationId) continue;
      const entry = ensureOrg(ev.organizationId);
      if (ev.category === 'STT') entry.sttMinutes += Number(ev.unitsUsed ?? 0);
      if (ev.category === 'LLM') entry.llmTokens += Number(ev.unitsUsed ?? 0);
      if (ev.category === 'TTS') entry.ttsCharacters += Number(ev.unitsUsed ?? 0);
      entry.providerCostInr += Number(ev.estimatedCostInr ?? 0);
      const iso = new Date(ev.createdAt).toISOString();
      if (!entry.lastActivityAt || iso > entry.lastActivityAt) entry.lastActivityAt = iso;
    }

    const byOrganization = Array.from(orgAgg.values())
      .map((o) => ({
        ...o,
        totalMinutes: Math.round((o.totalSeconds / 60) * 10) / 10,
        sttMinutes: Math.round(o.sttMinutes * 100) / 100,
        llmTokens: Math.round(o.llmTokens),
        ttsCharacters: Math.round(o.ttsCharacters),
        providerCostInr: Math.round(o.providerCostInr * 100) / 100,
        billedInr: Math.round(o.billedInr * 100) / 100
      }))
      .sort((a, b) => b.calls - a.calls || b.providerCostInr - a.providerCostInr);

    // 3. Per-user / public visitor attribution
    const userAgg = new Map<string, {
      actorKey: string;
      userId: string | null;
      displayName: string;
      emailOrIp: string;
      actorType: 'REGISTERED_USER' | 'PUBLIC_VISITOR';
      calls: number;
      totalSeconds: number;
      providerCostInr: number;
      totalUnits: number;
      industries: Set<string>;
      lastActiveAt: string | null;
    }>();

    const ensureActor = (userId: string | null | undefined, callerLabel: string | null | undefined, orgId: string) => {
      const user = userId ? userById.get(userId) : null;
      const actorKey = user ? `user:${user.id}` : `visitor:${callerLabel || 'Public Demo Visitor'}`;
      let entry = userAgg.get(actorKey);
      if (!entry) {
        entry = {
          actorKey,
          userId: user?.id ?? null,
          displayName: user?.name ?? (callerLabel || 'Public Demo Visitor'),
          emailOrIp: user?.email ?? (callerLabel || 'Public Studio'),
          actorType: user ? 'REGISTERED_USER' : 'PUBLIC_VISITOR',
          calls: 0,
          totalSeconds: 0,
          providerCostInr: 0,
          totalUnits: 0,
          industries: new Set<string>(),
          lastActiveAt: null
        };
        userAgg.set(actorKey, entry);
      }
      const org = orgById.get(orgId);
      if (org?.industry) entry.industries.add(org.industry);
      return entry;
    };

    for (const c of calls) {
      const entry = ensureActor(c.userId, c.callerLabel || c.callerNumber, c.organizationId);
      entry.calls += 1;
      entry.totalSeconds += c.durationSeconds || 0;
      const iso = new Date(c.createdAt).toISOString();
      if (!entry.lastActiveAt || iso > entry.lastActiveAt) entry.lastActiveAt = iso;
    }

    for (const ev of usageEvents) {
      const entry = ensureActor(ev.userId, ev.callerLabel, ev.organizationId || 'public-showcase');
      entry.providerCostInr += Number(ev.estimatedCostInr ?? 0);
      entry.totalUnits += Number(ev.unitsUsed ?? 0);
      const iso = new Date(ev.createdAt).toISOString();
      if (!entry.lastActiveAt || iso > entry.lastActiveAt) entry.lastActiveAt = iso;
    }

    const byUser = Array.from(userAgg.values())
      .map((u) => ({
        actorKey: u.actorKey,
        userId: u.userId,
        displayName: u.displayName,
        emailOrIp: u.emailOrIp,
        actorType: u.actorType,
        calls: u.calls,
        totalMinutes: Math.round((u.totalSeconds / 60) * 10) / 10,
        providerCostInr: Math.round(u.providerCostInr * 100) / 100,
        industries: Array.from(u.industries),
        lastActiveAt: u.lastActiveAt
      }))
      .sort((a, b) => b.calls - a.calls || b.providerCostInr - a.providerCostInr);

    // 4. Per-agent breakdown
    const agentAgg = new Map<string, {
      agentId: string;
      agentName: string;
      industry: string;
      organizationName: string;
      isPublicShowcase: boolean;
      calls: number;
      totalSeconds: number;
      latencySum: number;
      latencyCount: number;
      providerCostInr: number;
    }>();

    for (const a of agents) {
      const org = orgById.get(a.organizationId);
      agentAgg.set(a.id, {
        agentId: a.id,
        agentName: a.name,
        industry: a.industry,
        organizationName: org?.name ?? a.organizationId,
        isPublicShowcase: Boolean(a.isPublicShowcase),
        calls: 0,
        totalSeconds: 0,
        latencySum: 0,
        latencyCount: 0,
        providerCostInr: 0
      });
    }

    for (const c of calls) {
      if (!c.agentId) continue;
      const entry = agentAgg.get(c.agentId);
      if (!entry) continue;
      entry.calls += 1;
      entry.totalSeconds += c.durationSeconds || 0;
      if (typeof c.latencyP50Ms === 'number' && c.latencyP50Ms > 0) {
        entry.latencySum += c.latencyP50Ms;
        entry.latencyCount += 1;
      }
    }

    for (const ev of usageEvents) {
      if (!ev.agentId) continue;
      const entry = agentAgg.get(ev.agentId);
      if (entry) {
        entry.providerCostInr += Number(ev.estimatedCostInr ?? 0);
      }
    }

    const byAgent = Array.from(agentAgg.values())
      .map((a) => ({
        agentId: a.agentId,
        agentName: a.agentName,
        industry: a.industry,
        organizationName: a.organizationName,
        isPublicShowcase: a.isPublicShowcase,
        calls: a.calls,
        totalMinutes: Math.round((a.totalSeconds / 60) * 10) / 10,
        avgLatencyMs: a.latencyCount > 0 ? Math.round(a.latencySum / a.latencyCount) : 0,
        providerCostInr: Math.round(a.providerCostInr * 100) / 100
      }))
      .sort((a, b) => b.calls - a.calls || a.industry.localeCompare(b.industry));

    const recentEvents = usageEvents.slice(0, 30).map((ev) => {
      const prov = providerById.get(ev.providerId);
      const org = ev.organizationId ? orgById.get(ev.organizationId) : null;
      const user = ev.userId ? userById.get(ev.userId) : null;
      const agent = ev.agentId ? agentById.get(ev.agentId) : null;
      return {
        id: ev.id,
        providerName: prov?.name ?? ev.providerId,
        category: ev.category,
        adapterId: ev.adapterId,
        organizationName: org?.name ?? ev.organizationId ?? 'Public Showcase',
        actor: user?.email ?? ev.callerLabel ?? 'Public Visitor',
        agentName: agent?.name ?? null,
        unitsUsed: ev.unitsUsed,
        unitType: ev.unitType,
        estimatedCostInr: ev.estimatedCostInr,
        isFallback: ev.isFallback,
        createdAt: ev.createdAt
      };
    });

    return {
      timeRange,
      totals: {
        activeProviders: providers.filter((p) => p.isActive).length,
        exhaustedProviders: providerLimits.filter((p) => p.quotaStatus === 'EXHAUSTED').length,
        totalCalls: calls.length,
        totalMinutes: Math.round((calls.reduce((s, c) => s + (c.durationSeconds || 0), 0) / 60) * 10) / 10,
        totalProviderCostInr: Math.round(usageEvents.reduce((s, e) => s + Number(e.estimatedCostInr ?? 0), 0) * 100) / 100,
        uniqueActors: byUser.length
      },
      providerLimits,
      byOrganization,
      byUser,
      byAgent,
      recentEvents
    };
  }
}
