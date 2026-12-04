'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart3,
  PhoneCall,
  Gauge,
  IndianRupee,
  TrendingUp,
  RefreshCw,
  Calendar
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
import { adminApi, AdminAnalyticsResponse } from '../../../services/admin';

const RANGES = ['24 Hours', 'Last 7 Days', 'Last 30 Days', 'Last 90 Days'];

export default function AdminAnalyticsPage() {
  const [timeRange, setTimeRange] = useState('Last 30 Days');
  const [data, setData] = useState<AdminAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getAnalytics(timeRange);
      setData(res);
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
      title="Usage & Analytics"
      subtitle="Real-time voice latency breakdown, channel mix, regional language distribution, and call economics."
    >
      <div className="space-y-6 pb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-[#57534E]">
            Computed directly from live call records, transcript turn timings, and metered charges.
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
            subtext={`${s?.totalMinutes ?? 0} mins · Avg ${s?.avgDurationSeconds ?? 0}s/call`}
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
            subtext={`Direct cost: ${formatInr(s?.totalCostInr ?? 0)}`}
            icon={IndianRupee}
            accent="emerald"
          />
          <AdminKpiCard
            title="Gross Call Margin"
            value={loading ? '—' : `${s?.grossMarginPercent ?? 0}%`}
            subtext={`Blended cost: ₹${(s?.blendedCostPerMinInr ?? 0).toFixed(2)}/min`}
            icon={TrendingUp}
            accent="amber"
          />
        </div>

        {loading ? (
          <AdminSkeletonRows rows={4} />
        ) : !data || data.summary.totalCalls === 0 ? (
          <AdminEmptyState
            icon={BarChart3}
            title="No call telemetry in this period"
            description="Once voice agents complete live or sandbox calls, channel mix, stage latency, and provider economics appear automatically."
          />
        ) : (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Channel Mix */}
              <div className="bg-white rounded-2xl border border-[#E6E2DA] p-6 space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-[#141311]">Channel Distribution</h3>
                  <p className="text-xs text-[#57534E]">Direct phone lines vs WhatsApp Calling vs Web</p>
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
                            : 'Browser Voice Preview'}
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
                <h3 className="text-sm font-bold text-[#141311]">Voice Engine Utilization & Unit Rates</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-[#FAF8F5] text-[#57534E] border-b border-[#EFECE6]">
                      <th className="py-3 px-6 font-semibold">Engine</th>
                      <th className="py-3 px-4 font-semibold">Stage</th>
                      <th className="py-3 px-4 font-semibold text-right">Calls Handled</th>
                      <th className="py-3 px-4 font-semibold text-right">Rate / Min</th>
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
