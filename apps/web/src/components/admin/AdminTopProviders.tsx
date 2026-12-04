'use client';

import React from 'react';
import Link from 'next/link';

export interface TopProviderRow {
  name: string;
  category: string;
  percentage: number;
  color: string;
}

export function AdminTopProviders({ providers }: { providers: TopProviderRow[] }) {
  return (
    <div className="bg-white rounded-2xl border border-[#E6E2DA] p-6 h-full flex flex-col justify-between">
      <div className="flex items-start justify-between gap-2 mb-4">
        <div>
          <h3 className="text-sm font-bold text-[#141311]">Active Voice AI Providers</h3>
          <p className="text-xs text-[#6B655D] mt-0.5">Priority routing engines online</p>
        </div>
        <Link href="/admin/ai-providers" className="text-xs font-semibold text-[#D94E28] hover:underline">
          Configure →
        </Link>
      </div>

      {!providers || providers.length === 0 ? (
        <p className="text-xs text-[#6B655D] py-6 text-center">No active providers configured.</p>
      ) : (
        <div className="space-y-3">
          {providers.map((p) => (
            <div key={`${p.name}-${p.category}`} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#141311] truncate pr-2">{p.name}</span>
                <span className="text-[11px] font-semibold text-[#6B655D] shrink-0">
                  {p.category} · {Math.round(p.percentage)}%
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-[#EFECE6] overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.min(100, Math.max(4, p.percentage))}%`,
                    backgroundColor: p.color || '#D94E28'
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
