'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ExternalLink, Menu, Plus, Wallet } from 'lucide-react';
import {
  AuthUser,
  clearAuthSession,
  fetchCurrentSession,
  getAuthUser,
  subscribeAuth
} from '../../services/auth';
import { portalApi } from '../../services/portal';
import { PortalSidebar } from './PortalSidebar';

export function PortalLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [walletInr, setWalletInr] = useState<number | null>(null);
  const [pendingTransfers, setPendingTransfers] = useState(0);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    let cancelled = false;
    const verify = async () => {
      const session = await fetchCurrentSession();
      if (cancelled) return;

      const current = getAuthUser();
      if (!session || !current) {
        setUser(null);
        setChecking(false);
        const safeNext = pathname && pathname.startsWith('/app') ? `?next=${encodeURIComponent(pathname)}` : '';
        router.replace(`/login${safeNext}`);
        return;
      }

      setUser(current);
      setChecking(false);

      // Hydrate header wallet balance & live inbox badge quietly
      portalApi
        .getWalletSummary()
        .then((w) => {
          if (!cancelled && w) setWalletInr(w.walletBalanceInr);
        })
        .catch(() => {});

      portalApi
        .listInboxTransfers()
        .then((items) => {
          if (!cancelled && Array.isArray(items)) {
            setPendingTransfers(items.filter((i) => i.status !== 'ACCEPTED').length);
          }
        })
        .catch(() => {});
    };

    verify();
    const unsub = subscribeAuth(() => {
      const latest = getAuthUser();
      if (!latest) {
        setUser(null);
        router.replace('/login');
      } else {
        setUser(latest);
      }
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, [pathname, router]);

  const handleLogout = async () => {
    await clearAuthSession();
    router.replace('/login');
  };

  if (checking) {
    return (
      <div className="min-h-screen bg-[#040814] text-white flex items-center justify-center bg-tech-grid">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-2 border-[#00f59b] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-slate-400">Loading your TalkNex workspace...</p>
        </div>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="flex h-screen bg-[#050a17] text-white font-sans antialiased relative overflow-hidden">
      <PortalSidebar
        user={user}
        pendingTransfers={pendingTransfers}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onLogout={handleLogout}
      />

      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden relative z-10">
        <header className="h-16 bg-[#060b18]/90 border-b border-slate-800/80 px-4 sm:px-6 lg:px-8 flex items-center justify-between shrink-0 backdrop-blur-xl">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-1 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/60"
              aria-label="Open Workspace Menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold text-white truncate">
                {user.company || 'TalkNex Client Workspace'}
              </h1>
              <p className="text-[11px] text-slate-400 hidden sm:block truncate">
                Dual-channel AI voice operations &amp; lead management
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <Link
              href="/app/wallet"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 transition-colors tabular-nums"
              title="Wallet Balance"
            >
              <Wallet className="w-3.5 h-3.5 text-[#00f59b]" />
              <span>
                {walletInr !== null ? `₹${walletInr.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'Wallet'}
              </span>
            </Link>

            <Link
              href="/app/agents/new"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#00f59b] hover:bg-[#00d284] text-[#060b18] text-xs font-extrabold transition-all shadow-sm"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span className="hidden sm:inline">New AI Agent</span>
            </Link>

            <Link
              href="/"
              target="_blank"
              className="hidden md:inline-flex items-center gap-1 p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/60 text-xs"
              title="Open Public Website"
            >
              <ExternalLink className="w-4 h-4" />
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
