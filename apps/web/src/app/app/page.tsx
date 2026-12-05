'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Flame,
  Inbox,
  Megaphone,
  PhoneCall,
  Plus,
  RefreshCw,
  Wallet
} from 'lucide-react';
import { portalApi, type PortalOverviewData } from '../../services/portal';

export default function PortalOverviewPage() {
  const [data, setData] = useState<PortalOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await portalApi.getOverview();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load workspace overview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  if (loading) {
    return (
      <div className="space-y-6 max-w-7xl mx-auto">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="h-28 rounded-2xl bg-white border border-[#E6E0D6] animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 h-72 rounded-2xl bg-white border border-[#E6E0D6] animate-pulse" />
          <div className="lg:col-span-4 h-72 rounded-2xl bg-white border border-[#E6E0D6] animate-pulse" />
        </div>
        <div className="h-60 rounded-2xl bg-white border border-[#E6E0D6] animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-xl mx-auto mt-12 p-6 rounded-2xl bg-white border border-red-200 text-center space-y-4">
        <AlertTriangle className="w-8 h-8 text-[#B91C1C] mx-auto" />
        <div>
          <h2 className="text-base font-bold text-[#141311]">Couldn&apos;t load workspace overview</h2>
          <p className="text-xs text-[#57534E] mt-1">{error}</p>
        </div>
        <button
          type="button"
          onClick={loadOverview}
          className="px-4 py-2 rounded-xl bg-[#141311] text-[#FAF8F5] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  const kpis = data?.kpis ?? {
    activeAgents: 0,
    runningCampaigns: 0,
    hotLeads: 0,
    totalCalls: 0,
    totalQualifiedLeads: 0,
    callbacksScheduled: 0,
    totalTalkMinutes: 0,
    walletBalanceInr: 0,
    pendingTransfers: 0
  };
  const trend = data?.callVolumeTrend ?? [];
  const maxTrendCalls = Math.max(1, ...trend.map((d) => d.totalCalls));
  const rawUrgent = data?.urgentQueue ?? data?.urgentActions ?? [];
  const urgentQueue = rawUrgent.map((item) => ({
    ...item,
    severity:
      item.severity === 'critical' || item.severity === 'high'
        ? ('critical' as const)
        : item.severity === 'warning' || item.severity === 'medium'
        ? ('warning' as const)
        : ('info' as const),
    actionLabel:
      item.actionLabel ||
      (item.type === 'WALLET'
        ? 'Top up'
        : item.type === 'INBOX'
        ? 'Open Inbox'
        : item.type === 'AGENT'
        ? 'Create Agent'
        : 'Resolve'),
    description: item.description ?? ''
  }));
  const recentCalls = data?.recentCalls ?? [];

  const kpiCards = [
    {
      label: 'Hot Qualified Leads',
      value: kpis.hotLeads.toLocaleString('en-IN'),
      hint: 'View HOT leads →',
      href: '/app/leads?temperature=HOT',
      icon: Flame,
      accent: 'text-[#B91C1C] bg-red-50 border-red-200'
    },
    {
      label: 'Running Campaigns',
      value: kpis.runningCampaigns.toLocaleString('en-IN'),
      hint: 'Manage active dialer →',
      href: '/app/campaigns?status=RUNNING',
      icon: Megaphone,
      accent: 'text-[#166534] bg-[#ECFDF3] border-[#D1FAE5]'
    },
    {
      label: 'Total Voice Sessions',
      value: kpis.totalCalls.toLocaleString('en-IN'),
      hint: `${kpis.totalTalkMinutes ?? 0} min · Inspect logs →`,
      href: '/app/calls',
      icon: PhoneCall,
      accent: 'text-[#D94E28] bg-[#FDF0EC] border-[#FADBD1]'
    },
    {
      label: 'Wallet Balance',
      value: `₹${kpis.walletBalanceInr.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      hint: 'Top up or view ledger →',
      href: '/app/wallet',
      icon: Wallet,
      accent: 'text-[#B45309] bg-amber-50 border-amber-200'
    },
    {
      label: 'Live Inbox Transfers',
      value: kpis.pendingTransfers.toLocaleString('en-IN'),
      hint: 'Open live handoffs →',
      href: '/app/inbox',
      icon: Inbox,
      accent: 'text-[#D94E28] bg-[#F3EFE8] border-[#E6E0D6]'
    }
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-[#141311] tracking-tight">Command Center Overview</h2>
          <p className="text-xs text-[#57534E] mt-0.5">
            Monitor active voice agents, campaign throughput, hot leads, and live WhatsApp transfers.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadOverview}
            className="px-3 py-2 rounded-xl bg-white hover:bg-[#FAF8F5] border border-[#E6E0D6] text-xs font-bold text-[#141311] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <Link
            href="/app/campaigns"
            className="px-3.5 py-2 rounded-xl bg-[#FAF8F5] hover:bg-[#F3EFE8] border border-[#E6E0D6] text-xs font-bold text-[#141311] transition-colors"
          >
            Launch Campaign
          </Link>
          <Link
            href="/app/agents/new"
            className="px-4 py-2 rounded-xl bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] text-xs font-extrabold inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Create AI Agent</span>
          </Link>
        </div>
      </div>

      {/* 5 Clickable KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              href={card.href}
              className="group bg-white hover:bg-[#FAF8F5] rounded-2xl p-4 sm:p-5 border border-[#E6E0D6] hover:border-[#CFC7BA] hover:shadow-paper hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#57534E]">{card.label}</span>
                <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${card.accent}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div>
                <div className="text-2xl font-extrabold text-[#141311] tabular-nums">{card.value}</div>
                <div className="text-[11px] font-semibold text-[#D94E28] mt-1 group-hover:translate-x-0.5 transition-transform">
                  {card.hint}
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Primary Signal Chart + Urgent Action Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 bg-white rounded-2xl p-5 border border-[#E6E0D6] space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#141311]">Call Volume &amp; Qualified Leads</h3>
              <p className="text-xs text-[#57534E]">Daily conversation throughput and conversion trend</p>
            </div>
            <Link href="/app/agents" className="text-xs font-semibold text-[#D94E28] hover:underline flex items-center gap-1">
              <Bot className="w-3.5 h-3.5" />
              <span>{kpis.activeAgents} Active Agents</span>
            </Link>
          </div>

          {trend.length === 0 ? (
            <div className="h-52 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] flex flex-col items-center justify-center text-center p-6 space-y-2">
              <PhoneCall className="w-7 h-7 text-[#78716C]" />
              <p className="text-xs font-semibold text-[#3D3A35]">No call volume recorded yet</p>
              <p className="text-[11px] text-[#78716C] max-w-sm">
                Create your first AI voice agent and run a test call or launch an outbound campaign to see live volume trends.
              </p>
              <Link
                href="/app/agents/new"
                className="mt-1 px-3.5 py-1.5 rounded-lg bg-[#141311] text-[#FAF8F5] text-xs font-extrabold"
              >
                Create First Agent
              </Link>
            </div>
          ) : (
            <div className="h-52 flex items-end gap-3 pt-4 px-2 bg-[#FAF8F5] rounded-xl border border-[#E6E0D6] p-4">
              {trend.map((pt) => {
                const totalHeight = Math.max(8, Math.round((pt.totalCalls / maxTrendCalls) * 140));
                const leadHeight = Math.max(4, Math.round((pt.qualifiedLeads / maxTrendCalls) * 140));
                return (
                  <div key={pt.date} className="flex-1 flex flex-col items-center gap-2 min-w-0">
                    <div className="w-full flex items-end justify-center gap-1 h-36">
                      <div
                        className="w-3 sm:w-4 rounded-t bg-[#141311]/85 transition-all"
                        style={{ height: `${totalHeight}px` }}
                        title={`${pt.totalCalls} calls`}
                      />
                      <div
                        className="w-3 sm:w-4 rounded-t bg-[#D94E28] transition-all"
                        style={{ height: `${leadHeight}px` }}
                        title={`${pt.qualifiedLeads} qualified leads`}
                      />
                    </div>
                    <span className="text-[10px] font-mono text-[#57534E] truncate max-w-full">{pt.date}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white rounded-2xl p-5 border border-[#E6E0D6] flex flex-col justify-between space-y-4">
          <div>
            <h3 className="text-sm font-bold text-[#141311]">Urgent Action Queue</h3>
            <p className="text-xs text-[#57534E]">Items requiring attention right now</p>
          </div>

          <div className="flex-1 space-y-2.5">
            {urgentQueue.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] text-xs text-[#57534E] text-center">
                All systems look healthy. No pending actions.
              </div>
            ) : (
              urgentQueue.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  className="block p-3 rounded-xl bg-[#FAF8F5] hover:bg-[#F3EFE8] border border-[#E6E0D6] hover:border-[#CFC7BA] transition-all space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#141311]">{item.title}</span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        item.severity === 'critical'
                          ? 'bg-rose-500/15 text-[#B91C1C]'
                          : item.severity === 'warning'
                          ? 'bg-amber-500/15 text-[#B45309]'
                          : 'bg-[#FDF0EC] text-[#BF3F1D]'
                      }`}
                    >
                      {item.actionLabel} →
                    </span>
                  </div>
                  <p className="text-[11px] text-[#57534E] leading-snug">{item.description || 'Action recommended for your workspace.'}</p>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Compact Recent Calls Feed */}
      <div className="bg-white rounded-2xl p-5 border border-[#E6E0D6] space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#141311]">Recent Calls</h3>
            <p className="text-xs text-[#57534E]">Latest conversations handled by your AI agents</p>
          </div>
          <Link
            href="/app/calls"
            className="text-xs font-bold text-[#D94E28] hover:underline inline-flex items-center gap-1"
          >
            <span>View All</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {recentCalls.length === 0 ? (
          <div className="p-8 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] text-center space-y-2">
            <p className="text-xs font-semibold text-[#3D3A35]">No calls logged yet</p>
            <p className="text-[11px] text-[#78716C]">
              Test an agent in your browser or start a campaign to see call transcripts and recordings here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E6E0D6] text-[#57534E]">
                  <th className="py-2.5 pr-4 font-semibold">Caller</th>
                  <th className="py-2.5 pr-4 font-semibold">Agent</th>
                  <th className="py-2.5 pr-4 font-semibold">Channel</th>
                  <th className="py-2.5 pr-4 font-semibold text-right">Duration</th>
                  <th className="py-2.5 pl-4 font-semibold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D6]">
                {recentCalls.slice(0, 6).map((call) => (
                  <tr key={call.id} className="hover:bg-[#FAF8F5]">
                    <td className="py-3 pr-4 font-mono font-semibold text-[#141311]">{call.callerNumber || 'Unknown'}</td>
                    <td className="py-3 pr-4 text-[#3D3A35]">{call.agentName || 'AI Voice Agent'}</td>
                    <td className="py-3 pr-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FAF8F5] border border-[#E6E0D6] text-[#3D3A35]">
                        {call.channel}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#3D3A35]">
                      {call.durationSeconds}s
                    </td>
                    <td className="py-3 pl-4 text-right">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#ECFDF3] text-[#D94E28] border border-[#D1FAE5]">
                        {call.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
