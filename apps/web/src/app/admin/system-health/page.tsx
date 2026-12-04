'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Activity,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Server,
  Clock
} from 'lucide-react';
import { AdminLayout } from '../../../components/admin/AdminLayout';
import {
  AdminErrorBanner,
  AdminSkeletonRows,
  StatusPill,
  formatDateTime
} from '../../../components/admin/AdminPrimitives';
import { adminApi, AdminHealthResponse } from '../../../services/admin';

export default function AdminSystemHealthPage() {
  const [health, setHealth] = useState<AdminHealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getSystemHealth();
      setHealth(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to probe platform services.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  const formatUptime = (secs: number) => {
    const hrs = Math.floor(secs / 3600);
    const mins = Math.floor((secs % 3600) / 60);
    return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m ${secs % 60}s`;
  };

  return (
    <AdminLayout
      title="System Health"
      subtitle="Live probes across the control plane, data cluster, voice media router, and agent runtime."
    >
      <div className="space-y-5 pb-8">
        {error && <AdminErrorBanner message={error} onRetry={loadHealth} />}

        <div className="bg-white rounded-2xl border border-[#E6E2DA] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] flex items-center justify-center text-[#166534]">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-[#141311]">Platform Diagnostics</h2>
                {health && <StatusPill status={health.status === 'healthy' ? 'OPERATIONAL' : health.status} />}
              </div>
              <p className="text-xs text-[#57534E] mt-0.5">
                {health
                  ? `Service uptime ${formatUptime(health.uptimeSeconds)} · Last checked ${formatDateTime(health.timestamp)}`
                  : 'Running live service probes...'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={loadHealth}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#141311] hover:bg-[#262421] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Run Live Check
          </button>
        </div>

        {loading && !health ? (
          <AdminSkeletonRows rows={5} />
        ) : health ? (
          <>
            {/* Service Probes Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {health.services.map((svc) => (
                <div
                  key={svc.id}
                  className="bg-white rounded-2xl border border-[#E6E2DA] p-5 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      {svc.status === 'operational' ? (
                        <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                      ) : svc.status === 'degraded' ? (
                        <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                      )}
                      <div>
                        <h3 className="text-sm font-bold text-[#141311]">{svc.name}</h3>
                        <p className="text-[11px] text-[#78716C]">{svc.cluster}</p>
                      </div>
                    </div>
                    <StatusPill status={svc.status} />
                  </div>
                  <div className="pt-2 border-t border-[#EFECE6] flex items-center justify-between text-xs">
                    <span className="text-[#57534E] truncate">{svc.detail}</span>
                    <span className="font-bold text-[#141311] tabular-nums shrink-0 ml-2">
                      {svc.latencyMs !== null ? `${svc.latencyMs}ms` : '—'}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Process Resources & Recent Events */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="bg-white rounded-2xl border border-[#E6E2DA] p-6 space-y-3 text-xs">
                <h3 className="text-sm font-bold text-[#141311] flex items-center gap-2">
                  <Server className="w-4 h-4 text-[#D94E28]" />
                  Runtime Footprint
                </h3>
                <div className="space-y-2.5 pt-1">
                  <div className="flex justify-between">
                    <span className="text-[#57534E]">Resident Memory</span>
                    <span className="font-bold text-[#141311] tabular-nums">
                      {health.system.memoryRssMb} MB
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#57534E]">Heap Allocated</span>
                    <span className="font-bold text-[#141311] tabular-nums">
                      {health.system.heapUsedMb} / {health.system.heapTotalMb} MB
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#57534E]">Active SIP Pools</span>
                    <span className="font-bold text-[#141311] tabular-nums">
                      {health.activeSipPools}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#57534E]">Voice Mode</span>
                    <span className="font-bold text-[#D94E28]">
                      {health.sandboxMode ? 'Showcase / Sandbox' : 'Live Carrier'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-2 bg-white rounded-2xl border border-[#E6E2DA] p-6 space-y-3">
                <h3 className="text-sm font-bold text-[#141311] flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#D94E28]" />
                  Recent Operational Events
                </h3>
                {health.recentEvents.length === 0 ? (
                  <p className="text-xs text-[#78716C] py-4">No recent platform events logged.</p>
                ) : (
                  <div className="divide-y divide-[#EFECE6] text-xs">
                    {health.recentEvents.map((ev) => (
                      <div key={ev.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <span className="font-semibold text-[#141311] capitalize">
                            {ev.event.toLowerCase()}
                          </span>
                          <span className="text-[#78716C]">
                            {' '}
                            · {ev.node} · {ev.actor}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#78716C] shrink-0">
                          {formatDateTime(ev.time)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        ) : null}
      </div>
    </AdminLayout>
  );
}
