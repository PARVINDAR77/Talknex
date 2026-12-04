'use client';

import React from 'react';
import Link from 'next/link';

export interface PlanDistItem {
  planName: string;
  count: number;
  percentage: number;
  color: string;
}

export function AdminDonutChart({ data }: { data: PlanDistItem[] }) {
  const totalSubs = (data || []).reduce((s, d) => s + (d.count || 0), 0);

  return (
    <div className="bg-white rounded-2xl border border-[#E6E2DA] p-6 h-full flex flex-col justify-between">
      <div className="flex items-start justify-between gap-2 mb-4">
        <div>
          <h3 className="text-sm font-bold text-[#141311]">Plan Distribution</h3>
          <p className="text-xs text-[#6B655D] mt-0.5">Active subscriptions by tier</p>
        </div>
        <Link
          href="/admin/subscriptions"
          className="text-xs font-semibold text-[#D94E28] hover:underline"
        >
          Manage →
        </Link>
      </div>

      <div className="my-2 flex items-center justify-between rounded-xl bg-[#FAF8F5] border border-[#EFECE6] px-4 py-3">
        <span className="text-xs text-[#6B655D]">Total Subscriptions</span>
        <span className="text-xl font-bold text-[#141311]">{totalSubs}</span>
      </div>

      {data.length === 0 ? (
        <p className="text-xs text-[#6B655D] py-6 text-center">No active pricing tiers configured.</p>
      ) : (
        <div className="space-y-3 mt-3">
          {data.map((item) => (
            <div key={item.planName} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#141311] flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: item.color || '#D94E28' }}
                  />
                  {item.planName}
                </span>
                <span className="text-[#6B655D]">
                  <strong className="text-[#141311]">{item.count}</strong> ({item.percentage}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#EFECE6] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${item.percentage}%`,
                    backgroundColor: item.color || '#D94E28'
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
