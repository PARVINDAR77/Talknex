'use client';

import React from 'react';
import Link from 'next/link';
import { Activity, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';

interface HealthService {
  name: string;
  status: 'operational' | 'degraded' | 'down';
  description: string;
  uptimePercent: number;
  latencyMs: number;
}

export function AdminPlatformHealth({
  uptime = 'Operational',
  services
}: {
  uptime?: string;
  services: HealthService[];
}) {
  return (
    <div className="bg-white rounded-2xl border border-[#E6E2DA] p-6 h-full flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-bold text-[#141311]">Platform Health</h3>
            <p className="text-xs text-[#57534E] mt-0.5">Core services & carrier readiness</p>
          </div>
          <Link
            href="/admin/system-health"
            className="text-xs font-semibold text-[#D94E28] hover:underline"
          >
            Diagnostics →
          </Link>
        </div>

        <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] flex items-center justify-between text-xs">
          <span className="font-semibold text-[#166534] flex items-center gap-2">
            <Activity className="w-4 h-4" />
            Overall Status
          </span>
          <span className="font-bold text-[#166534]">{uptime}</span>
        </div>

        <div className="space-y-2.5">
          {services.map((svc) => (
            <div
              key={svc.name}
              className="p-3 rounded-xl bg-[#FAF8F5] border border-[#EFECE6] flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                {svc.status === 'operational' ? (
                  <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                ) : svc.status === 'degraded' ? (
                  <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#141311] truncate">{svc.name}</p>
                  <p className="text-[11px] text-[#57534E] truncate mt-0.5">{svc.description}</p>
                </div>
              </div>
              <span className="text-[11px] font-semibold text-[#57534E] tabular-nums shrink-0">
                {svc.latencyMs}ms
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
