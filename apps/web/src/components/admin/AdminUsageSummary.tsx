'use client';

import React from 'react';
import { Mic, Volume2, Sparkles, HardDrive } from 'lucide-react';

export interface UsageSummaryData {
  sttMinutes: number;
  ttsMinutes: number;
  llmTokens: string;
  storageTb: string;
}

export function AdminUsageSummary({ usage }: { usage: UsageSummaryData }) {
  const items = [
    { label: 'Speech Recognition', value: `${(usage?.sttMinutes ?? 0).toLocaleString('en-IN')} mins`, icon: Mic },
    { label: 'Voice Synthesis', value: `${(usage?.ttsMinutes ?? 0).toLocaleString('en-IN')} mins`, icon: Volume2 },
    {
      label: 'AI Response Tokens',
      value: Number(usage?.llmTokens ?? 0).toLocaleString('en-IN'),
      icon: Sparkles
    },
    { label: 'Knowledge & Audio Store', value: usage?.storageTb || '0.00 MB', icon: HardDrive }
  ];

  return (
    <div className="bg-white rounded-2xl border border-[#E6E2DA] p-6 h-full">
      <div className="mb-4">
        <h3 className="text-sm font-bold text-[#141311]">Voice Pipeline Consumption</h3>
        <p className="text-xs text-[#6B655D] mt-0.5">Cumulative metered usage across workspaces</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="rounded-xl bg-[#FAF8F5] border border-[#EFECE6] p-3.5">
              <div className="flex items-center gap-2 text-[#6B655D]">
                <Icon className="w-3.5 h-3.5 text-[#D94E28]" />
                <span className="text-[11px] font-medium truncate">{item.label}</span>
              </div>
              <p className="text-base font-bold text-[#141311] mt-2">{item.value}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
