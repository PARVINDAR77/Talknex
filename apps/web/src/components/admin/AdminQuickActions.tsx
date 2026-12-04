'use client';

import React from 'react';
import Link from 'next/link';
import { Building2, Wallet, PhoneCall, Globe, Inbox, Settings } from 'lucide-react';

const ACTIONS = [
  { label: 'New Organization', desc: 'Onboard workspace & owner', href: '/admin/organizations?create=1', icon: Building2 },
  { label: 'Adjust Wallet', desc: 'Credit or debit org balance', href: '/admin/billing', icon: Wallet },
  { label: 'Carriers & SIP Pools', desc: 'Manage channel pools', href: '/admin/telephony-providers', icon: PhoneCall },
  { label: 'Website CMS', desc: 'Publish blogs & FAQs', href: '/admin/cms', icon: Globe },
  { label: 'Inbound Leads', desc: 'Review demos & enquiries', href: '/admin/leads', icon: Inbox },
  { label: 'Launch Data Hygiene', desc: 'Inspect demo & reset tools', href: '/admin/settings', icon: Settings }
];

export function AdminQuickActions() {
  return (
    <div className="bg-white rounded-2xl border border-[#E6E2DA] p-6 h-full">
      <div className="mb-4">
        <h3 className="text-sm font-bold text-[#141311]">Quick Controls</h3>
        <p className="text-xs text-[#6B655D] mt-0.5">Direct jump to high-frequency workflows</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {ACTIONS.map((a) => {
          const Icon = a.icon;
          return (
            <Link
              key={a.label}
              href={a.href}
              className="flex items-start gap-3 p-3 rounded-xl border border-[#EFECE6] bg-[#FAF8F5] hover:border-[#D94E28]/60 hover:bg-white transition-all group"
            >
              <div className="w-8 h-8 rounded-lg bg-white border border-[#E6E2DA] flex items-center justify-center text-[#141311] group-hover:text-[#D94E28] shrink-0">
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#141311] truncate">{a.label}</p>
                <p className="text-[11px] text-[#6B655D] truncate">{a.desc}</p>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
