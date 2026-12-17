'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Search,
  LogOut,
  ShieldCheck,
  ChevronDown,
  ExternalLink,
  Settings
} from 'lucide-react';
import { getAdminUser, clearAdminSession, AuthUser } from '../../services/auth';

interface AdminHeaderProps {
  title?: string;
  subtitle?: string;
  mobileOpen?: boolean;
  onToggleMobileSidebar?: () => void;
}

export function AdminHeader({
  title = 'Platform Overview',
  subtitle = 'Manage organizations, subscriptions, telecom routes, and live operations.',
  mobileOpen = false,
  onToggleMobileSidebar
}: AdminHeaderProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [adminUser, setAdminUser] = useState<AuthUser | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setAdminUser(getAdminUser());
    const handleOutsideClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    router.push(`/admin/organizations?search=${encodeURIComponent(q)}`);
  };

  const handleLogout = async () => {
    await clearAdminSession();
    router.replace('/admin/login');
  };

  const adminName = adminUser?.name || 'Platform Administrator';
  const adminEmail = adminUser?.email || 'admin@emperornexus.com';
  const adminAvatar =
    adminUser?.avatar ||
    adminName
      .split(' ')
      .slice(0, 2)
      .map((p) => p[0])
      .join('')
      .toUpperCase();

  return (
    <header className="h-16 bg-white border-b border-[#E6E2DA] px-4 sm:px-6 lg:px-8 flex items-center justify-between shrink-0 sticky top-0 z-30">
      {/* Left: Animated Morphing Hamburger + Page Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onToggleMobileSidebar}
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="lg:hidden relative w-10 h-10 -ml-1.5 rounded-xl flex items-center justify-center text-[#141311] hover:bg-[#F3EFE8] transition-colors shrink-0 cursor-pointer"
        >
          <span className="sr-only">Toggle navigation</span>
          <span
            className={`absolute block w-5 h-[2px] bg-[#141311] rounded-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              mobileOpen ? 'rotate-45 translate-y-0' : '-translate-y-[6px]'
            }`}
          />
          <span
            className={`absolute block w-5 h-[2px] bg-[#141311] rounded-full transition-all duration-200 ${
              mobileOpen ? 'opacity-0 scale-x-50' : 'opacity-100 scale-x-100'
            }`}
          />
          <span
            className={`absolute block w-5 h-[2px] bg-[#141311] rounded-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              mobileOpen ? '-rotate-45 translate-y-0' : 'translate-y-[6px]'
            }`}
          />
        </button>

        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-bold text-[#141311] leading-tight truncate">
            {title}
          </h1>
          <p className="text-xs text-[#6B655D] mt-0.5 hidden sm:block truncate max-w-xl">
            {subtitle}
          </p>
        </div>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-3">
        <form onSubmit={handleSearchSubmit} className="relative w-56 hidden md:block">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#8A837A]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Find organization..."
            className="w-full bg-[#FAF8F5] border border-[#E6E2DA] rounded-xl pl-9 pr-3 py-1.5 text-xs text-[#141311] placeholder-[#8A837A] focus:outline-none focus:border-[#963DFF] focus:bg-white transition-colors"
          />
        </form>

        <Link
          href="/"
          target="_blank"
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E6E2DA] text-xs font-medium text-[#4A453E] hover:text-[#141311] hover:bg-[#FAF8F5] transition-colors"
        >
          <span>Live Site</span>
          <ExternalLink className="w-3 h-3" />
        </Link>

        {/* Admin Profile Menu */}
        <div className="relative pl-2 border-l border-[#E6E2DA]" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className="flex items-center gap-2.5 p-1.5 rounded-xl hover:bg-[#FAF8F5] transition-colors cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-[#141311] text-[#FAF8F5] font-bold text-xs flex items-center justify-center shrink-0">
              {adminAvatar}
            </div>
            <div className="text-left hidden lg:block">
              <p className="text-xs font-semibold text-[#141311] leading-tight truncate max-w-[140px]">
                {adminName}
              </p>
              <p className="text-[11px] text-[#963DFF] font-medium">Super Admin</p>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-[#6B655D]" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-full mt-2 w-64 rounded-2xl bg-white border border-[#E6E2DA] shadow-xl py-2 z-50">
              <div className="px-4 py-2.5 border-b border-[#EFECE6]">
                <p className="text-xs font-bold text-[#141311] truncate">{adminName}</p>
                <p className="text-[11px] text-[#6B655D] truncate mt-0.5">{adminEmail}</p>
                <span className="mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FDF1EC] text-[#B83B1A] text-[10px] font-semibold">
                  <ShieldCheck className="w-3 h-3" />
                  <span>Full Platform Access</span>
                </span>
              </div>

              <div className="px-2 py-1 space-y-0.5 text-xs">
                <Link
                  href="/admin/settings"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl text-[#4A453E] hover:text-[#141311] hover:bg-[#FAF8F5] transition-colors"
                >
                  <Settings className="w-3.5 h-3.5 text-[#6B655D]" />
                  <span>Platform Settings</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-rose-700 hover:bg-rose-50 transition-colors text-left cursor-pointer font-semibold"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
