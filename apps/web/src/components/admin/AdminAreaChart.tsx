'use client';

import React, { useState } from 'react';

export interface CallTrendPoint {
  date: string;
  totalCalls: number;
  callMinutes: number;
}

export function AdminAreaChart({
  data,
  timeRange = 'Last 30 Days',
  onTimeRangeChange
}: {
  data: CallTrendPoint[];
  timeRange?: string;
  onTimeRangeChange?: (range: string) => void;
}) {
  const [metric, setMetric] = useState<'totalCalls' | 'callMinutes'>('totalCalls');

  const points = data && data.length > 0 ? data : [];
  const maxVal = Math.max(
    1,
    ...points.map((p) => (metric === 'totalCalls' ? p.totalCalls : p.callMinutes))
  );

  return (
    <div className="bg-white rounded-2xl border border-[#E6E2DA] p-6 h-full flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h3 className="text-sm font-bold text-[#141311]">Call Volume & Minutes</h3>
          <p className="text-xs text-[#6B655D] mt-0.5">
            Daily platform voice traffic across all workspaces
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl bg-[#FAF8F5] border border-[#E6E2DA] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setMetric('totalCalls')}
              className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                metric === 'totalCalls'
                  ? 'bg-[#141311] text-white'
                  : 'text-[#6B655D] hover:text-[#141311]'
              }`}
            >
              Calls
            </button>
            <button
              type="button"
              onClick={() => setMetric('callMinutes')}
              className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                metric === 'callMinutes'
                  ? 'bg-[#141311] text-white'
                  : 'text-[#6B655D] hover:text-[#141311]'
              }`}
            >
              Minutes
            </button>
          </div>

          {onTimeRangeChange && (
            <select
              value={timeRange}
              onChange={(e) => onTimeRangeChange(e.target.value)}
              aria-label="Time range"
              className="bg-[#FAF8F5] border border-[#E6E2DA] rounded-xl px-2.5 py-1.5 text-xs font-medium text-[#141311] focus:outline-none focus:border-[#D94E28]"
            >
              <option value="Last 7 Days">Last 7 Days</option>
              <option value="Last 30 Days">Last 30 Days</option>
              <option value="Last 90 Days">Last 90 Days</option>
            </select>
          )}
        </div>
      </div>

      {points.length === 0 ? (
        <div className="flex-1 min-h-[200px] flex flex-col items-center justify-center rounded-xl bg-[#FAF8F5] border border-dashed border-[#DED9CE] text-center px-4">
          <p className="text-xs font-semibold text-[#141311]">No call traffic recorded yet</p>
          <p className="text-[11px] text-[#6B655D] mt-1">
            Daily bars appear here automatically once workspaces run outbound or inbound voice calls.
          </p>
        </div>
      ) : (
        <div className="flex-1 min-h-[200px] flex items-end gap-2 pt-4">
          {points.map((pt) => {
            const val = metric === 'totalCalls' ? pt.totalCalls : pt.callMinutes;
            const heightPct = Math.max(6, Math.round((val / maxVal) * 100));
            return (
              <div key={pt.date} className="flex-1 flex flex-col items-center gap-2 group min-w-0">
                <span className="text-[10px] font-bold text-[#141311] opacity-80 group-hover:opacity-100">
                  {val}
                </span>
                <div className="w-full h-36 flex items-end justify-center">
                  <div
                    className="w-full max-w-[36px] rounded-t-lg bg-[#D94E28] group-hover:bg-[#141311] transition-colors"
                    style={{ height: `${heightPct}%` }}
                    title={`${pt.date}: ${pt.totalCalls} calls · ${pt.callMinutes} mins`}
                  />
                </div>
                <span className="text-[10px] text-[#7A736A] truncate max-w-full">
                  {pt.date.slice(5)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
