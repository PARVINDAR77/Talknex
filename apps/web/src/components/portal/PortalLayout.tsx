'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ExternalLink, Plus, Wallet } from 'lucide-react';
import {
  AuthUser,
  clearAuthSession,
  fetchCurrentSession,
  getAuthUser,
  isAdminRole,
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
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const verify = async () => {
      const session = await fetchCurrentSession(true);
      if (cancelled) return;

      const current = getAuthUser();
      if (!session || !current || isAdminRole(current)) {
        setUser(null);
        setChecking(false);
        const safeNext = pathname && pathname.startsWith('/app') ? `?next=${encodeURIComponent(pathname)}` : '';
        router.replace(`/login${safeNext}`);
        return;
      }

      setUser(current);
      setChecking(false);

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
      <div className="min-h-screen bg-[#FAF8F5] text-[#141311] flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 rounded-full bg-[#963DFF]/15 border border-[#963DFF]/30 flex items-center justify-center mx-auto">
            <div className="w-4 h-4 border-2 border-[#963DFF] border-t-transparent rounded-full animate-spin" />
          </div>
          <p className="text-xs text-[#57534E]">Loading your EmperorNexus workspace...</p>
        </div>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="flex h-screen bg-[#FAF8F5] text-[#141311] font-sans antialiased relative overflow-hidden">
      <PortalSidebar
        user={user}
        pendingTransfers={pendingTransfers}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onLogout={handleLogout}
      />

      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden relative z-10">
        <header className="h-16 bg-white/95 border-b border-[#E6E0D6] px-4 sm:px-6 lg:px-8 flex items-center justify-between shrink-0 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              className="lg:hidden relative w-10 h-10 -ml-1 rounded-xl flex items-center justify-center text-[#141311] hover:bg-[#F3EFE8] active:scale-95 transition-all cursor-pointer"
              aria-label={mobileOpen ? 'Close Workspace Menu' : 'Open Workspace Menu'}
              aria-expanded={mobileOpen}
              aria-controls="portal-mobile-sidebar"
            >
              <span className="relative w-5 h-4 block" aria-hidden="true">
                <span
                  className={`absolute left-0 top-1/2 -mt-[1px] h-[2px] w-5 rounded-full bg-[#141311] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    mobileOpen ? 'translate-y-0 rotate-45' : '-translate-y-[6px] rotate-0'
                  }`}
                />
                <span
                  className={`absolute left-0 top-1/2 -mt-[1px] h-[2px] w-5 rounded-full bg-[#141311] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    mobileOpen ? 'opacity-0 scale-x-0' : 'opacity-100 scale-x-100'
                  }`}
                />
                <span
                  className={`absolute left-0 top-1/2 -mt-[1px] h-[2px] w-5 rounded-full bg-[#141311] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    mobileOpen ? 'translate-y-0 -rotate-45' : 'translate-y-[6px] rotate-0'
                  }`}
                />
              </span>
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-[#141311] truncate">
                {user.company || 'EmperorNexus Workspace'}
              </h1>
              <p className="text-[11px] text-[#78716C] hidden sm:block truncate">
                AI voice calls, chat &amp; website integration
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <Link
              href="/app/wallet"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FAF8F5] hover:bg-[#F3EFE8] border border-[#E6E0D6] text-xs font-semibold text-[#141311] transition-colors tabular-nums"
              title="Wallet Balance"
            >
              <Wallet className="w-3.5 h-3.5 text-[#963DFF]" />
              <span>
                {walletInr !== null
                  ? `₹${walletInr.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                  : 'Wallet'}
              </span>
            </Link>

            <Link
              href="/app/agents/new"
              aria-label="New Agent"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] text-xs font-semibold transition-all active:scale-[0.98]"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">New Agent</span>
            </Link>

            <Link
              href="/"
              className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium text-[#57534E] hover:text-[#141311] hover:bg-[#F3EFE8] transition-colors"
              title="View Public Website"
            >
              <span>Website</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </main>
      </div>
    </div>
  );
}
