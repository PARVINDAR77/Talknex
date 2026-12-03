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
        { label: 'Wallet & Usage', href: '/app/wallet', icon: Wallet }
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
        className={`flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
          active
            ? 'bg-[#00f59b] text-[#060b18] font-bold shadow-sm shadow-[#00f59b]/25'
            : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <Icon className="w-4 h-4 shrink-0" />
          <span className="truncate">{item.label}</span>
        </div>
        {typeof item.badge === 'number' && item.badge > 0 && (
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
              active ? 'bg-[#060b18] text-[#00f59b]' : 'bg-rose-500 text-white'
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
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/80 backdrop-blur-sm z-40 lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`
          fixed inset-y-0 left-0 z-50 w-72 bg-[#060b18] text-slate-300 flex flex-col justify-between border-r border-slate-800/80 shrink-0 select-none transition-transform duration-300 ease-in-out
          lg:static lg:h-screen lg:w-64 lg:sticky lg:top-0 lg:translate-x-0
          ${mobileOpen ? 'translate-x-0 shadow-2xl shadow-black/90' : '-translate-x-full lg:translate-x-0'}
        `}
      >
        <div className="shrink-0 px-5 py-4 border-b border-slate-800/70 flex items-center justify-between">
          <Link href="/app" className="flex items-center gap-3 min-w-0" onClick={onCloseMobile}>
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#00f59b] to-[#00d284] flex items-center justify-center text-[#060b18] font-black text-sm shadow-md shadow-[#00f59b]/20 shrink-0">
              TN
            </div>
            <div className="min-w-0">
              <div className="text-white font-bold text-base tracking-tight truncate">TalkNex</div>
              <div className="flex items-center gap-1 text-[11px] text-slate-400 truncate">
                <Building2 className="w-3 h-3 text-emerald-400 shrink-0" />
                <span className="truncate">{user.company || 'My Workspace'}</span>
              </div>
            </div>
          </Link>

          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto no-scrollbar">
          {navGroups.map((group) => (
            <div key={group.label} className="space-y-1">
              <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {group.label}
              </div>
              {group.items.map(renderLink)}
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-slate-800/70 px-3 py-3 space-y-3 bg-[#060b18]">
          <div className="space-y-1">
            <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              System
            </div>
            {systemItems.map(renderLink)}
          </div>

          <div className="pt-2 border-t border-slate-800/70 flex items-center justify-between gap-2 px-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#00f59b]/15 border border-[#00f59b]/30 text-[#00f59b] flex items-center justify-center text-xs font-extrabold shrink-0">
                {user.avatar || 'U'}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">{user.name}</div>
                <div className="text-[10px] text-slate-400 truncate">{user.email}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              title="Sign Out"
              aria-label="Sign Out"
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
