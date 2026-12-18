'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Building2,
  Users,
  Cpu,
  PhoneCall,
  Layers,
  Repeat,
  Receipt,
  BarChart3,
  Globe,
  Inbox,
  Activity,
  ShieldCheck,
  Settings,
  Crown,
  X,
  ExternalLink
} from 'lucide-react';

interface AdminSidebarProps {
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

const NAV_GROUPS = [
  {
    label: 'Core Operations',
    items: [
      { label: 'Overview', href: '/admin/overview', icon: LayoutDashboard },
      { label: 'Organizations', href: '/admin/organizations', icon: Building2 },
      { label: 'Users & Access', href: '/admin/users', icon: Users }
    ]
  },
  {
    label: 'Voice & Telecom',
    items: [
      { label: 'AI Providers', href: '/admin/ai-providers', icon: Cpu },
      { label: 'Telephony & SIP', href: '/admin/telephony-providers', icon: PhoneCall },
      { label: 'Usage & Analytics', href: '/admin/analytics', icon: BarChart3 }
    ]
  },
  {
    label: 'Revenue & Billing',
    items: [
      { label: 'Plans & Pricing', href: '/admin/plans', icon: Layers },
      { label: 'Subscriptions', href: '/admin/subscriptions', icon: Repeat },
      { label: 'Billing & Ledger', href: '/admin/billing', icon: Receipt }
    ]
  },
  {
    label: 'Growth & Website',
    items: [
      { label: 'Leads & Bookings', href: '/admin/leads', icon: Inbox },
      { label: 'Website Content', href: '/admin/cms', icon: Globe }
    ]
  },
  {
    label: 'Governance',
    items: [
      { label: 'System Health', href: '/admin/system-health', icon: Activity },
      { label: 'Audit Logs', href: '/admin/audit-logs', icon: ShieldCheck },
      { label: 'Settings', href: '/admin/settings', icon: Settings }
    ]
  }
];

export function AdminSidebar({ mobileOpen = false, onCloseMobile }: AdminSidebarProps) {
  const pathname = usePathname();

  const isActive = (route: string) => {
    if (route === '/admin/overview' && (pathname === '/admin' || pathname === '/admin/overview')) {
      return true;
    }
    return pathname === route || pathname?.startsWith(`${route}/`);
  };

  return (
    <>
      {/* Smooth Mobile Backdrop */}
      <div
        aria-hidden={!mobileOpen}
        onClick={onCloseMobile}
        className={`fixed inset-0 bg-[#141311]/55 backdrop-blur-xs z-40 lg:hidden transition-opacity duration-300 ${
          mobileOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      <aside
        aria-label="Super Admin Navigation"
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-[#141311] text-[#D6D1C7] flex flex-col justify-between border-r border-[#292622] shrink-0 select-none overflow-hidden transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] lg:static lg:h-screen lg:w-64 lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Top Brand Block */}
        <div className="shrink-0 px-5 h-16 border-b border-[#292622] flex items-center justify-between">
          <Link
            href="/admin/overview"
            onClick={onCloseMobile}
            className="flex items-center gap-3 min-w-0"
          >
            <div className="w-8 h-8 rounded-lg bg-[#D94E28] text-white flex items-center justify-center shrink-0 font-bold text-sm tracking-tight">
              TN
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[#FAF8F5] font-bold text-[15px] tracking-tight truncate">
                  Emperor Nexus
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#D94E28]/20 text-[#F49378]">
                  Admin
                </span>
              </div>
              <p className="text-[11px] text-[#9A9389] truncate">Platform Control Plane</p>
            </div>
          </Link>

          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-lg text-[#9A9389] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close navigation menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-[#7E776E]">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onCloseMobile}
                      className={`flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                        active
                          ? 'bg-[#D94E28] text-white font-semibold shadow-xs'
                          : 'text-[#C8C2B8] hover:text-white hover:bg-white/[0.07]'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-[#8F887E]'}`} />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom Platform Owner Card */}
        <div className="shrink-0 p-3 border-t border-[#292622] bg-[#100F0D] space-y-2">
          <Link
            href="/app"
            onClick={onCloseMobile}
            className="flex items-center justify-between px-3 py-2 rounded-lg text-xs text-[#C8C2B8] hover:text-white hover:bg-white/[0.07] transition-colors"
          >
            <span>Customer Portal</span>
            <ExternalLink className="w-3.5 h-3.5 text-[#8F887E]" />
          </Link>
          <div className="rounded-xl bg-[#1D1B18] border border-[#2D2A26] p-3 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#D94E28]/15 border border-[#D94E28]/30 flex items-center justify-center text-[#F49378] shrink-0">
              <Crown className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[#FAF8F5] text-xs font-semibold truncate">Emperor Smart Solutions</p>
              <p className="text-[10px] text-[#8F887E] truncate">Super Admin Console</p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
