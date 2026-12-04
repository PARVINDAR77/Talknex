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
}
