'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Bot,
  BookOpen,
  Megaphone,
  Target,
  PhoneCall,
  Inbox,
  Wallet,
  Blocks,
  Settings,
  Users,
  X,
  LogOut,
  Building2
} from 'lucide-react';
import type { AuthUser } from '../../services/auth';

interface PortalSidebarProps {
  user: AuthUser;
  pendingTransfers?: number;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  onLogout: () => void;
}

export function PortalSidebar({
  user,
  pendingTransfers = 0,
  mobileOpen = false,
  onCloseMobile,
  onLogout
}: PortalSidebarProps) {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === '/app') return pathname === '/app';
    return pathname === href || pathname?.startsWith(`${href}/`);
  };

  const navGroups = [
    {
      label: 'Core',
      items: [
        { label: 'Overview', href: '/app', icon: LayoutDashboard },
        { label: 'AI Agents', href: '/app/agents', icon: Bot },
        { label: 'Knowledge Base', href: '/app/knowledge', icon: BookOpen },
        { label: 'Campaigns', href: '/app/campaigns', icon: Megaphone },
        { label: 'Qualified Leads', href: '/app/leads', icon: Target }
      ]
    },
    {
      label: 'Management',
      items: [
        { label: 'Call Logs', href: '/app/calls', icon: PhoneCall },
        {
          label: 'Live Inbox',
          href: '/app/inbox',
          icon: Inbox,
          badge: pendingTransfers > 0 ? pendingTransfers : undefined
        },
        { label: 'Wallet & Usage', href: '/app/wallet', icon: Wallet },
        { label: 'Team', href: '/app/team', icon: Users }
      ]
    }
  ];

  const systemItems = [
    { label: 'Integrations', href: '/app/integrations', icon: Blocks },
    { label: 'Settings', href: '/app/settings', icon: Settings }
  ];

  const renderLink = (item: {
    label: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }) => {
    const Icon = item.icon;
    const active = isActive(item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={onCloseMobile}
        className={`flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
          active
            ? 'bg-[#141311] text-[#FAF8F5]'
            : 'text-[#57534E] hover:text-[#141311] hover:bg-[#FAF8F5]'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#D94E28]' : 'text-[#78716C]'}`} />
          <span className="truncate">{item.label}</span>
        </div>
        {typeof item.badge === 'number' && item.badge > 0 && (
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
              active ? 'bg-[#D94E28] text-white' : 'bg-[#FDF0EC] text-[#BF3F1D]'
            }`}
          >
            {item.badge}
          </span>
        )}
      </Link>
    );
  };

  return (
    <>
      <div
        aria-hidden={!mobileOpen}
        className={`fixed inset-0 bg-[#141311]/45 backdrop-blur-sm z-40 lg:hidden transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          mobileOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onCloseMobile}
      />

      <aside
        id="portal-mobile-sidebar"
        className={`
          fixed inset-y-0 left-0 z-50 w-72 bg-white text-[#57534E] flex flex-col justify-between border-r border-[#E6E0D6] shrink-0 select-none transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]
          lg:static lg:h-screen lg:w-64 lg:sticky lg:top-0 lg:translate-x-0
          ${mobileOpen ? 'translate-x-0 shadow-paper-lg' : '-translate-x-full lg:translate-x-0'}
        `}
      >
        <div className="shrink-0 px-5 py-4 border-b border-[#E6E0D6] flex items-center justify-between">
          <Link href="/app" className="flex items-center gap-2.5 min-w-0" onClick={onCloseMobile}>
            <span className="inline-flex items-center gap-[2px] h-6" aria-hidden="true">
              <span className="w-[2.5px] h-2.5 rounded-full bg-[#D94E28]/65" />
              <span className="w-[2.5px] h-5 rounded-full bg-[#D94E28]" />
              <span className="w-[2.5px] h-3.5 rounded-full bg-[#D94E28]/80" />
            </span>
            <div className="min-w-0">
              <div className="text-[#141311] font-extrabold text-base tracking-tight truncate">Emperor Nexus</div>
              <div className="flex items-center gap-1 text-[11px] text-[#78716C] truncate">
                <Building2 className="w-3 h-3 text-[#D94E28] shrink-0" />
                <span className="truncate">{user.company || 'My Workspace'}</span>
              </div>
            </div>
          </Link>

          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-lg text-[#78716C] hover:text-[#141311] hover:bg-[#FAF8F5] cursor-pointer"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto no-scrollbar">
          {navGroups.map((group) => (
            <div key={group.label} className="space-y-1">
              <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#78716C]">
                {group.label}
              </div>
              {group.items.map(renderLink)}
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-[#E6E0D6] px-3 py-3 space-y-3 bg-[#FAF8F5]/70">
          <div className="space-y-1">
            <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#78716C]">
              System
            </div>
            {systemItems.map(renderLink)}
          </div>

          <div className="pt-2 border-t border-[#E6E0D6] flex items-center justify-between gap-2 px-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#141311] text-[#FAF8F5] flex items-center justify-center text-xs font-bold shrink-0">
                {user.avatar || 'U'}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#141311] truncate">{user.name}</div>
                <div className="text-[10px] text-[#78716C] truncate">{user.email}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              title="Sign Out"
              aria-label="Sign Out"
              className="p-1.5 rounded-lg text-[#78716C] hover:text-[#B91C1C] hover:bg-red-50 transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
