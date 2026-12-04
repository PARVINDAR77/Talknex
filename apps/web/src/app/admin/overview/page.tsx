'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Building2,
  Users,
  PhoneCall,
  IndianRupee,
  Bot,
  Inbox,
  RefreshCw,
  Calendar
} from 'lucide-react';
import { AdminLayout } from '../../../components/admin/AdminLayout';
import { AdminKpiCard } from '../../../components/admin/AdminKpiCard';
import { AdminAreaChart } from '../../../components/admin/AdminAreaChart';
import { AdminDonutChart } from '../../../components/admin/AdminDonutChart';
import { AdminPlatformHealth } from '../../../components/admin/AdminPlatformHealth';
import { AdminOrganizationsTable } from '../../../components/admin/AdminOrganizationsTable';
import { AdminActivitiesList } from '../../../components/admin/AdminActivitiesList';
import { AdminUsageSummary } from '../../../components/admin/AdminUsageSummary';
import { AdminTopProviders } from '../../../components/admin/AdminTopProviders';
import { AdminQuickActions } from '../../../components/admin/AdminQuickActions';
import { AdminErrorBanner, formatInr } from '../../../components/admin/AdminPrimitives';
import { adminApi, AdminOverviewResponse } from '../../../services/admin';

const TIME_RANGES = ['Today', 'Last 7 Days', 'Last 30 Days', 'Last 90 Days'];

export default function AdminOverviewPage() {
  const [timeRange, setTimeRange] = useState('Last 30 Days');
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getOverview(timeRange);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load platform overview.');
    } finally {
      setLoading(false);
    }
  }, [timeRange]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const m = data?.metrics;
  const ops = data?.operationalCounts;

  return (
    <AdminLayout
      title="Platform Overview"
      subtitle="Live command center across all customer workspaces, voice capacity, and billing."
    >
      <div className="space-y-6 pb-8">
        {/* Top Action Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[#141311] tracking-tight">Executive Summary</h2>
            <p className="text-xs text-[#57534E] mt-0.5">
              Every figure below reads live from the production database with zero simulated placeholders.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="inline-flex items-center gap-1.5 bg-white border border-[#E6E2DA] rounded-xl px-3 py-1.5 text-xs">
              <Calendar className="w-3.5 h-3.5 text-[#57534E]" />
              <select
                value={timeRange}
                onChange={(e) => setTimeRange(e.target.value)}
                aria-label="Time range"
                className="bg-transparent text-[#141311] font-semibold focus:outline-none cursor-pointer"
              >
                {TIME_RANGES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={loadOverview}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#141311] hover:bg-[#262421] text-[#FAF8F5] text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh Live
            </button>
          </div>
        </div>

        {error && <AdminErrorBanner message={error} onRetry={loadOverview} />}

        {/* 6 Clickable Executive KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          <AdminKpiCard
            title="Organizations"
            value={loading ? '—' : (m?.totalOrganizations ?? 0).toLocaleString('en-IN')}
            subtext={`${ops?.runningCampaigns ?? 0} live campaigns`}
            icon={Building2}
            href="/admin/organizations"
            accent="terracotta"
          />
          <AdminKpiCard
            title="Total Users"
            value={loading ? '—' : (m?.totalUsers ?? 0).toLocaleString('en-IN')}
            subtext="Admins & customer members"
            icon={Users}
            href="/admin/users"
            accent="charcoal"
          />
          <AdminKpiCard
            title="Calls Handled"
            value={loading ? '—' : (m?.totalCalls ?? 0).toLocaleString('en-IN')}
            subtext={`${(m?.callMinutes ?? 0).toLocaleString('en-IN')} total mins`}
            icon={PhoneCall}
            href="/admin/analytics"
            accent="charcoal"
          />
          <AdminKpiCard
            title="Settled Revenue"
            value={loading ? '—' : formatInr(m?.totalRevenueInr ?? 0)}
            subtext="Verified paid invoices & top-ups"
            icon={IndianRupee}
            href="/admin/billing"
            accent="emerald"
          />
          <AdminKpiCard
            title="Active Voice Agents"
            value={loading ? '—' : (ops?.activeAgents ?? 0).toLocaleString('en-IN')}
            subtext={`${ops?.sipChannelsTotal ?? 0} SIP channels ready`}
            icon={Bot}
            href="/admin/telephony-providers"
            accent="charcoal"
          />
          <AdminKpiCard
            title="Pending Leads"
            value={
              loading
                ? '—'
                : ((ops?.pendingDemoBookings ?? 0) + (ops?.newContactEnquiries ?? 0)).toLocaleString('en-IN')
            }
            subtext={`${ops?.hotLeads ?? 0} hot voice leads`}
            icon={Inbox}
            href="/admin/leads"
            accent="amber"
          />
        </div>

        {/* Row 2: Daily Call Volume + Subscriptions Distribution */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2">
            <AdminAreaChart data={data?.callTrend ?? []} />
          </div>
          <div>
            <AdminDonutChart data={data?.subscriptionDistribution ?? []} />
          </div>
        </div>

        {/* Row 3: Customer Workspaces + Platform Health */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2">
            <AdminOrganizationsTable organizations={data?.recentOrganizations ?? []} />
          </div>
          <div>
            <AdminPlatformHealth
              uptime={data?.platformHealth?.uptime}
              services={data?.platformHealth?.services ?? []}
            />
          </div>
        </div>

        {/* Row 4: Usage Consumption + Active AI Engines + Recent Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <AdminUsageSummary
            usage={
              data?.usageSummary ?? {
                sttMinutes: 0,
                sttTrendPercent: 0,
                ttsMinutes: 0,
                ttsTrendPercent: 0,
                llmTokens: '0',
                llmTrendPercent: 0,
                storageTb: '0.00 MB',
                storageTrendPercent: 0
              }
            }
          />
          <AdminTopProviders providers={data?.topAiProviders ?? []} />
          <AdminActivitiesList activities={data?.recentActivities ?? []} />
        </div>

        {/* Row 5: Quick Operational Actions */}
        <AdminQuickActions />
      </div>
    </AdminLayout>
  );
}
