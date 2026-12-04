'use client';

import React from 'react';
import Link from 'next/link';
import { History } from 'lucide-react';
import { formatRelativeDate } from './AdminPrimitives';

export interface ActivityRow {
  id: string;
  title: string;
  description: string;
  timeAgo: string;
}

export function AdminActivitiesList({ activities }: { activities: ActivityRow[] }) {
  return (
    <div className="bg-white rounded-2xl border border-[#E6E2DA] overflow-hidden h-full flex flex-col">
      <div className="px-6 py-4 border-b border-[#EFECE6] flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-[#141311]">Recent Platform Activity</h3>
          <p className="text-xs text-[#6B655D] mt-0.5">Latest recorded administrative & system events</p>
        </div>
        <Link
          href="/admin/audit-logs"
          className="text-xs font-semibold text-[#D94E28] hover:underline"
        >
          Audit Logs →
        </Link>
      </div>

      {!activities || activities.length === 0 ? (
        <div className="p-8 text-center flex-1 flex flex-col items-center justify-center">
          <History className="w-7 h-7 text-[#9A9389] mb-2" />
          <p className="text-xs font-semibold text-[#141311]">No activity events recorded yet</p>
          <p className="text-[11px] text-[#6B655D] mt-1">
            Events appear automatically when organizations, wallets, plans, or settings change.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-[#EFECE6] flex-1">
          {activities.map((item) => (
            <li key={item.id} className="px-5 py-3 flex items-start justify-between gap-3 hover:bg-[#FAF8F5]">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#141311] truncate">{item.title}</p>
                <p className="text-[11px] text-[#6B655D] truncate mt-0.5">{item.description}</p>
              </div>
              <span className="text-[11px] text-[#8A837A] whitespace-nowrap shrink-0">
                {formatRelativeDate(item.timeAgo)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
