'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart3,
  PhoneCall,
  Gauge,
  IndianRupee,
  TrendingUp,
  RefreshCw,
  Calendar,
  Building2,
  Users,
  Bot,
  Cpu
} from 'lucide-react';
import { AdminLayout } from '../../../components/admin/AdminLayout';
import { AdminKpiCard } from '../../../components/admin/AdminKpiCard';
import {
  AdminEmptyState,
  AdminErrorBanner,
  AdminSkeletonRows,
  StatusPill,
  formatInr
} from '../../../components/admin/AdminPrimitives';
import {
  adminApi,
  AdminAnalyticsResponse,
  AdminUsageAttributionResponse
} from '../../../services/admin';

const RANGES = ['24 Hours', 'Last 7 Days', 'Last 30 Days', 'Last 90 Days'];

export default function AdminAnalyticsPage() {
  const [timeRange, setTimeRange] = useState('Last 30 Days');
  const [data, setData] = useState<AdminAnalyticsResponse | null>(null);
  const [attribution, setAttribution] = useState<AdminUsageAttributionResponse | null>(null);
  const [attrTab, setAttrTab] = useState<'limits' | 'orgs' | 'users' | 'agents'>('limits');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, attr] = await Promise.all([
        adminApi.getAnalytics(timeRange),
        adminApi.getUsageAttribution(timeRange)
      ]);
      setData(res);
      setAttribution(attr);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load analytics.');
    } finally {
      setLoading(false);
    }
  }, [timeRange]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const s = data?.summary;

  return (
    <AdminLayout
      title="Usage, Free Limits & Attribution"
      subtitle="See live remaining free-tier credits, who used how much across every business and visitor, and real-time voice speed."
    >
      <div className="space-y-6 pb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-[#57534E]">
            Live numbers computed from every completed voice session, active engine quota, and organization record.
          </p>
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1.5 bg-white border border-[#E6E2DA] rounded-xl px-3 py-1.5 text-xs">
              <Calendar className="w-3.5 h-3.5 text-[#57534E]" />
              <select
                value={timeRange}
                onChange={(e) => setTimeRange(e.target.value)}
                className="bg-transparent font-semibold text-[#141311] focus:outline-none cursor-pointer"
              >
                {RANGES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={loadAnalytics}
              className="p-2 rounded-xl border border-[#E6E2DA] bg-white hover:bg-[#FAF8F5] text-[#57534E] cursor-pointer"
              aria-label="Refresh analytics"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {error && <AdminErrorBanner message={error} onRetry={loadAnalytics} />}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <AdminKpiCard
            title="Calls Analyzed"
            value={loading ? '—' : (s?.totalCalls ?? 0).toLocaleString('en-IN')}
            subtext={`${s?.totalMinutes ?? 0} mins · ${attribution?.totals.uniqueActors ?? 0} unique callers`}
            icon={PhoneCall}
            accent="terracotta"
          />
          <AdminKpiCard
            title="Avg Response Speed"
            value={loading ? '—' : s?.avgLatencyMs ? `${s.avgLatencyMs}ms` : '0ms'}
            subtext={`P95 speed: ${s?.p95LatencyMs ?? 0}ms`}
            icon={Gauge}
            accent="charcoal"
          />
          <AdminKpiCard
            title="Metered Call Billing"
            value={loading ? '—' : formatInr(s?.totalBilledInr ?? 0)}
            subtext={`Tracked provider cost: ${formatInr(attribution?.totals.totalProviderCostInr ?? s?.totalCostInr ?? 0)}`}
            icon={IndianRupee}
            accent="emerald"
          />
          <AdminKpiCard
            title="Gross Call Margin"
            value={loading ? '—' : `${s?.grossMarginPercent ?? 0}%`}
            subtext={`${attribution?.totals.exhaustedProviders ?? 0} provider(s) at quota cap`}
            icon={TrendingUp}
            accent="amber"
          />
        </div>

        {/* Who Used How Much & Remaining Free-Tier Quotas */}
        <div className="bg-white rounded-2xl border border-[#E6E2DA] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EFECE6] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#141311]">
                Live Free-Tier Limits &amp; Who Used How Much
              </h2>
              <p className="text-xs text-[#57534E]">
                Monitor remaining provider balances alongside exact per-business, per-user, and per-agent consumption.
              </p>
            </div>
            <div className="inline-flex rounded-xl bg-[#FAF8F5] border border-[#E6E2DA] p-1 text-xs self-start">
              {[
                { key: 'limits', label: 'Provider Limits', icon: Cpu },
                { key: 'orgs', label: 'By Business', icon: Building2 },
                { key: 'users', label: 'By User / Visitor', icon: Users },
                { key: 'agents', label: 'By AI Model', icon: Bot }
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setAttrTab(t.key as any)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer transition-colors ${
                      attrTab === t.key ? 'bg-[#141311] text-white' : 'text-[#57534E] hover:text-[#141311]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {loading ? (
            <div className="p-6">
              <AdminSkeletonRows rows={4} />
            </div>
          ) : attrTab === 'limits' ? (
            <div className="p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {(attribution?.providerLimits || []).map((p) => (
                <div
                  key={p.id}
                  className="p-4 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA] space-y-2.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#6B655D]">
                        {p.category} {p.isDefault ? '· ACTIVE DEFAULT' : ''}
                      </span>
                      <p className="font-bold text-[#141311] text-sm">{p.name}</p>
                      {p.accountEmail && (
                        <p className="text-[11px] text-[#57534E]">{p.accountEmail}</p>
                      )}
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        p.quotaStatus === 'EXHAUSTED'
                          ? 'bg-red-100 text-red-800'
                          : p.quotaStatus === 'WARNING_80'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {p.quotaStatus === 'UNLIMITED'
                        ? 'Open'
                        : p.quotaStatus === 'EXHAUSTED'
                          ? 'Exhausted'
                          : `${(100 - p.utilizationPercent).toFixed(0)}% left`}
                    </span>
                  </div>

                  {p.quotaStatus !== 'UNLIMITED' && (
                    <div className="h-2 w-full rounded-full bg-[#E6E2DA] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          p.quotaStatus === 'EXHAUSTED'
                            ? 'bg-red-600'
                            : p.quotaStatus === 'WARNING_80'
                              ? 'bg-amber-500'
                              : 'bg-emerald-600'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(p.utilizationPercent > 0 ? 4 : 0, p.utilizationPercent))}%` }}
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-[#57534E] tabular-nums">
                    <div>
                      Used: <strong className="text-[#141311]">{p.usedUnits.toLocaleString('en-IN')} {p.unitType}</strong>
                    </div>
                    <div className="text-right">
                      {p.creditLimitInr > 0 ? (
                        <>
                          Left: <strong className="text-[#141311]">₹{(p.remainingInr ?? 0).toLocaleString('en-IN')}</strong>
                        </>
                      ) : (
                        <>Events: <strong className="text-[#141311]">{p.eventsInPeriod}</strong></>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : attrTab === 'orgs' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-[#FAF8F5] text-[#57534E] border-b border-[#EFECE6]">
                    <th className="py-3 px-5 font-semibold">Business / Organization</th>
                    <th className="py-3 px-4 font-semibold">Industry</th>
                    <th className="py-3 px-4 font-semibold text-right">Calls</th>
                    <th className="py-3 px-4 font-semibold text-right">Minutes</th>
                    <th className="py-3 px-4 font-semibold text-right">LLM Tokens</th>
                    <th className="py-3 px-4 font-semibold text-right">TTS Chars</th>
                    <th className="py-3 px-5 font-semibold text-right">Est. Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE6]">
                  {(attribution?.byOrganization || []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-[#78716C]">
                        No organization usage logged in this period yet.
                      </td>
                    </tr>
                  ) : (
                    (attribution?.byOrganization || []).map((o) => (
                      <tr key={o.organizationId} className="hover:bg-[#FAF8F5]">
                        <td className="py-3 px-5 font-semibold text-[#141311]">{o.organizationName}</td>
                        <td className="py-3 px-4 text-[#57534E]">{o.industry}</td>
                        <td className="py-3 px-4 text-right font-semibold tabular-nums">{o.calls}</td>
                        <td className="py-3 px-4 text-right tabular-nums">{o.totalMinutes}m</td>
                        <td className="py-3 px-4 text-right tabular-nums">{o.llmTokens.toLocaleString('en-IN')}</td>
                        <td className="py-3 px-4 text-right tabular-nums">{o.ttsCharacters.toLocaleString('en-IN')}</td>
                        <td className="py-3 px-5 text-right font-bold tabular-nums">{formatInr(o.providerCostInr)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : attrTab === 'users' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-[#FAF8F5] text-[#57534E] border-b border-[#EFECE6]">
                    <th className="py-3 px-5 font-semibold">User / Demo Visitor</th>
                    <th className="py-3 px-4 font-semibold">Type</th>
                    <th className="py-3 px-4 font-semibold">Industries Tested</th>
                    <th className="py-3 px-4 font-semibold text-right">Calls</th>
                    <th className="py-3 px-4 font-semibold text-right">Minutes</th>
                    <th className="py-3 px-5 font-semibold text-right">Est. Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE6]">
                  {(attribution?.byUser || []).length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-[#78716C]">
                        No user or visitor voice sessions recorded in this period yet.
                      </td>
                    </tr>
                  ) : (
                    (attribution?.byUser || []).map((u) => (
                      <tr key={u.actorKey} className="hover:bg-[#FAF8F5]">
                        <td className="py-3 px-5">
                          <div className="font-semibold text-[#141311]">{u.displayName}</div>
                          <div className="text-[11px] text-[#6B655D]">{u.emailOrIp}</div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              u.actorType === 'REGISTERED_USER'
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-[#FAF8F5] text-[#57534E] border border-[#E6E2DA]'
                            }`}
                          >
                            {u.actorType === 'REGISTERED_USER' ? 'Workspace User' : 'Studio Visitor'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-[#57534E]">
                          {u.industries.slice(0, 3).join(', ') || 'General'}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold tabular-nums">{u.calls}</td>
                        <td className="py-3 px-4 text-right tabular-nums">{u.totalMinutes}m</td>
                        <td className="py-3 px-5 text-right font-bold tabular-nums">{formatInr(u.providerCostInr)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-[#FAF8F5] text-[#57534E] border-b border-[#EFECE6]">
                    <th className="py-3 px-5 font-semibold">AI Voice Model</th>
                    <th className="py-3 px-4 font-semibold">Industry &amp; Business</th>
                    <th className="py-3 px-4 font-semibold text-right">Calls</th>
                    <th className="py-3 px-4 font-semibold text-right">Minutes</th>
                    <th className="py-3 px-4 font-semibold text-right">Avg Speed</th>
                    <th className="py-3 px-5 font-semibold text-right">Est. Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE6]">
                  {(attribution?.byAgent || []).map((a) => (
                    <tr key={a.agentId} className="hover:bg-[#FAF8F5]">
                      <td className="py-3 px-5">
                        <div className="font-semibold text-[#141311]">{a.agentName}</div>
                        {a.isPublicShowcase && (
                          <span className="text-[10px] font-bold text-[#D94E28]">Live Studio Showcase</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-[#57534E]">
                        <div>{a.industry}</div>
                        <div className="text-[11px] text-[#78716C]">{a.organizationName}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums">{a.calls}</td>
                      <td className="py-3 px-4 text-right tabular-nums">{a.totalMinutes}m</td>
                      <td className="py-3 px-4 text-right tabular-nums">
                        {a.avgLatencyMs ? `${a.avgLatencyMs}ms` : '—'}
                      </td>
                      <td className="py-3 px-5 text-right font-bold tabular-nums">{formatInr(a.providerCostInr)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {loading ? (
          <AdminSkeletonRows rows={4} />
        ) : !data || data.summary.totalCalls === 0 ? (
          <AdminEmptyState
            icon={BarChart3}
            title="No call telemetry in this period"
            description="Once voice agents complete live conversations, channel mix, stage latency, and provider economics appear automatically."
          />
        ) : (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Channel Mix */}
              <div className="bg-white rounded-2xl border border-[#E6E2DA] p-6 space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-[#141311]">Channel Distribution</h3>
                  <p className="text-xs text-[#57534E]">Direct phone lines vs WhatsApp Calling vs Live Browser Voice</p>
                </div>
                <div className="space-y-3">
                  {data.channelBreakdown.map((ch) => (
                    <div key={ch.channel} className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#141311]">
                          {ch.channel === 'PSTN_SIP'
                            ? 'Direct Phone Trunk'
                            : ch.channel === 'WHATSAPP'
                              ? 'WhatsApp Voice Calling'
                              : 'Browser Live Voice'}
                        </span>
                        <span className="text-[#57534E] tabular-nums">
                          {ch.calls} calls · {ch.minutes}m · {formatInr(ch.billedInr)} ({ch.sharePercent}%)
                        </span>
                      </div>
                      <div className="h-2 w-full bg-[#F5F3EF] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#D94E28] rounded-full"
                          style={{ width: `${Math.max(ch.calls > 0 ? 6 : 0, ch.sharePercent)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Pipeline Turn Latency */}
              <div className="bg-white rounded-2xl border border-[#E6E2DA] p-6 space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-[#141311]">Turn-by-Turn Latency Breakdown</h3>
                  <p className="text-xs text-[#57534E]">
                    Measured across {data.summary.totalTranscriptTurns} recorded conversation turns
                  </p>
                </div>
                <div className="space-y-3">
                  {data.latencyBreakdown.map((st) => (
                    <div key={st.stage} className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#141311]">{st.stage}</span>
                        <span className="font-bold text-[#141311] tabular-nums">
                          {st.ms}ms ({st.share}%)
                        </span>
                      </div>
                      <div className="h-2 w-full bg-[#F5F3EF] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#141311] rounded-full"
                          style={{ width: `${Math.max(st.ms > 0 ? 5 : 0, st.share)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Lead Qualification & Languages */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-white rounded-2xl border border-[#E6E2DA] p-6 space-y-4">
                <h3 className="text-sm font-bold text-[#141311]">Lead Qualification Breakdown</h3>
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#BBF7D0]">
                    <p className="text-xs font-semibold text-[#166534]">HOT Leads</p>
                    <p className="text-2xl font-bold text-[#166534] mt-1 tabular-nums">
                      {data.leadTemperatures.HOT}
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-[#FFFBEB] border border-[#FDE68A]">
                    <p className="text-xs font-semibold text-[#B45309]">WARM Leads</p>
                    <p className="text-2xl font-bold text-[#B45309] mt-1 tabular-nums">
                      {data.leadTemperatures.WARM}
                    </p>
                  </div>
                  <div className="p-4 rounded-xl bg-[#F5F3EF] border border-[#E6E2DA]">
                    <p className="text-xs font-semibold text-[#57534E]">COLD Leads</p>
                    <p className="text-2xl font-bold text-[#141311] mt-1 tabular-nums">
                      {data.leadTemperatures.COLD}
                    </p>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#E6E2DA] p-6 space-y-4">
                <h3 className="text-sm font-bold text-[#141311]">Detected Caller Languages</h3>
                {data.languageBreakdown.length === 0 ? (
                  <p className="text-xs text-[#78716C]">No language detections logged yet.</p>
                ) : (
                  <div className="space-y-2.5 text-xs">
                    {data.languageBreakdown.map((l) => (
                      <div
                        key={l.language}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-[#FAF8F5] border border-[#EFECE6]"
                      >
                        <span className="font-bold uppercase text-[#141311]">{l.language}</span>
                        <span className="text-[#57534E] tabular-nums">
                          {l.count} qualified calls ({l.sharePercent}%)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Provider Usage Table */}
            <div className="bg-white rounded-2xl border border-[#E6E2DA] overflow-hidden">
              <div className="px-6 py-4 border-b border-[#EFECE6]">
                <h3 className="text-sm font-bold text-[#141311]">Voice Engine Utilization &amp; Unit Rates</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-[#FAF8F5] text-[#57534E] border-b border-[#EFECE6]">
                      <th className="py-3 px-6 font-semibold">Engine</th>
                      <th className="py-3 px-4 font-semibold">Stage</th>
                      <th className="py-3 px-4 font-semibold text-right">Calls Handled</th>
                      <th className="py-3 px-4 font-semibold text-right">Rate / Unit</th>
                      <th className="py-3 px-4 font-semibold text-right">Est. Direct Cost</th>
                      <th className="py-3 px-6 font-semibold text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE6]">
                    {data.providerEconomics.map((p) => (
                      <tr key={p.id} className="hover:bg-[#FAF8F5]">
                        <td className="py-3 px-6 font-semibold text-[#141311]">{p.name}</td>
                        <td className="py-3 px-4 text-[#57534E]">{p.category}</td>
                        <td className="py-3 px-4 text-right font-semibold tabular-nums">
                          {p.callsHandled}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums">
                          ₹{p.unitRate.toFixed(2)}
                        </td>
                        <td className="py-3 px-4 text-right font-bold tabular-nums">
                          {formatInr(p.estimatedCostInr)}
                        </td>
                        <td className="py-3 px-6 text-right">
                          <StatusPill status={p.isActive ? p.status : 'INACTIVE'} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </AdminLayout>
  );
}
