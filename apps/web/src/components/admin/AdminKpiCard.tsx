'use client';

import React from 'react';
import Link from 'next/link';
import { LucideIcon, ArrowUpRight } from 'lucide-react';

interface AdminKpiCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  subtext?: string;
  icon: LucideIcon;
  href?: string;
  accent?: 'terracotta' | 'charcoal' | 'emerald' | 'amber';
}

const ACCENTS = {
  terracotta: 'bg-[#FDF1EC] text-[#D94E28] border-[#F4C7B8]',
  charcoal: 'bg-[#F3EFE8] text-[#141311] border-[#E6E2DA]',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  amber: 'bg-amber-50 text-amber-700 border-amber-200'
};

export function AdminKpiCard({
  title,
  value,
  subtitle,
  subtext,
  icon: Icon,
  href,
  accent = 'charcoal'
}: AdminKpiCardProps) {
  const helper = subtitle || subtext || 'Live platform total';
  const inner = (
    <div className="bg-white rounded-2xl border border-[#E6E2DA] p-5 hover:border-[#D94E28]/60 hover:shadow-sm transition-all h-full flex flex-col justify-between group">
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-semibold text-[#6B655D]">{title}</span>
        <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${ACCENTS[accent]}`}>
          <Icon className="w-4 h-4" />
        </div>
      </div>

      <div className="mt-4">
        <p className="text-2xl font-bold text-[#141311] tracking-tight">{value}</p>
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <span className="text-[11px] text-[#7A736A] truncate">{helper}</span>
          {href && (
            <ArrowUpRight className="w-3.5 h-3.5 text-[#8A837A] group-hover:text-[#D94E28] transition-colors shrink-0" />
          )}
        </div>
      </div>
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block h-full">
        {inner}
      </Link>
    );
  }
  return inner;
}
