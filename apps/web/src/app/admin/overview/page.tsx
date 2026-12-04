'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Building2,
  Users,
  PhoneCall,
  IndianRupee,
  Bot,
  Inbox,
  RefreshCw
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
import { AdminAlert, formatInr } from '../../../components/admin/AdminPrimitives';
import { adminApi, AdminOverviewResponse } from '../../../services/admin';

export default function AdminOverviewPage() {
  const [timeRange, setTimeRange] = useState('Last 30 Days');
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async (range: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getOverview(range);
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Unable to load platform overview metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview(timeRange);
  }, [timeRange, loadOverview]);

  const metrics = data?.metrics;
  const ops = data?.operationalCounts;

  return (
    <AdminLayout
      title="Platform Overview"
      subtitle="Live command center across all customer workspaces, voice capacity, leads, and revenue."
    >
      <div className="space-y-6">
        {/* Action bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B655D]">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#E6E2DA] font-medium text-[#141311]">
              Active Voice Agents: <strong>{ops?.activeAgents ?? 0}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#E6E2DA] font-medium text-[#141311]">
              Running Campaigns: <strong>{ops?.runningCampaigns ?? 0}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#E6E2DA] font-medium text-[#141311]">
              SIP Capacity: <strong>{ops?.sipChannelsTotal ?? 0} ch</strong>
            </span>
          </div>

          <button
            type="button"
            onClick={() => loadOverview(timeRange)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E6E2DA] text-xs font-semibold text-[#141311] hover:bg-[#FAF8F5] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Live Data</span>
          </button>
        </div>

        {error && <AdminAlert type="error" message={error} onRetry={() => loadOverview(timeRange)} />}

        {/* 6 Clickable Command-Center KPI Cards — ZERO fake fallbacks! */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4">
          <AdminKpiCard
            title="Organizations"
            value={loading && !metrics ? '…' : (metrics?.totalOrganizations ?? 0).toLocaleString('en-IN')}
            subtitle="Active customer workspaces"
            icon={Building2}
            href="/admin/organizations"
            accent="terracotta"
          />
          <AdminKpiCard
            title="Platform Users"
            value={loading && !metrics ? '…' : (metrics?.totalUsers ?? 0).toLocaleString('en-IN')}
            subtitle="Admins & tenant members"
            icon={Users}
            href="/admin/users"
            accent="charcoal"
          />
          <AdminKpiCard
            title="Total Calls"
            value={loading && !metrics ? '…' : (metrics?.totalCalls ?? 0).toLocaleString('en-IN')}
            subtitle={`${(metrics?.callMinutes ?? 0).toLocaleString('en-IN')} minutes total`}
            icon={PhoneCall}
            href="/admin/analytics"
            accent="charcoal"
          />
          <AdminKpiCard
            title="Gross Revenue"
            value={loading && !metrics ? '…' : formatInr(metrics?.totalRevenueInr ?? 0)}
            subtitle="Confirmed payments"
            icon={IndianRupee}
            href="/admin/billing"
            accent="emerald"
          />
          <AdminKpiCard
            title="Hot AI Leads"
            value={loading && !ops ? '…' : (ops?.hotLeads ?? 0).toLocaleString('en-IN')}
            subtitle="High-intent callers scored"
            icon={Bot}
            href="/admin/leads"
            accent="terracotta"
          />
          <AdminKpiCard
            title="Pending Demos"
            value={
              loading && !ops
                ? '…'
                : ((ops?.pendingDemoBookings ?? 0) + (ops?.newContactEnquiries ?? 0)).toLocaleString('en-IN')
            }
            subtitle={`${ops?.pendingDemoBookings ?? 0} demos · ${ops?.newContactEnquiries ?? 0} enquiries`}
            icon={Inbox}
            href="/admin/leads"
            accent="amber"
          />
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8">
            <AdminAreaChart
              data={data?.callTrend || []}
              timeRange={timeRange}
              onTimeRangeChange={setTimeRange}
            />
          </div>
          <div className="lg:col-span-4">
            <AdminDonutChart data={data?.subscriptionDistribution || []} />
          </div>
        </div>

        {/* Live Platform Health Strip */}
        <AdminPlatformHealth
          uptime={data?.platformHealth?.uptime || 'Operational'}
          services={data?.platformHealth?.services || []}
        />

        {/* Recent Workspaces + Activity Feed */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7">
            <AdminOrganizationsTable organizations={data?.recentOrganizations || []} />
          </div>
          <div className="lg:col-span-5">
            <AdminActivitiesList activities={data?.recentActivities || []} />
          </div>
        </div>

        {/* Bottom Operational Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4">
            <AdminUsageSummary
              usage={
                data?.usageSummary || {
                  sttMinutes: 0,
                  ttsMinutes: 0,
                  llmTokens: '0',
                  storageTb: '0.00 MB'
                }
              }
            />
          </div>
          <div className="lg:col-span-4">
            <AdminTopProviders providers={data?.topAiProviders || []} />
          </div>
          <div className="lg:col-span-4">
            <AdminQuickActions />
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
