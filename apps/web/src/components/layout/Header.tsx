'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ChevronDown,
  ArrowUpRight,
  LogOut,
  LayoutDashboard
} from 'lucide-react';
import { Logo } from '../shared/Logo';
import type { NavigationResponse } from '../../services/api';
import {
  getAuthUser,
  fetchCurrentSession,
  clearAuthSession,
  subscribeAuth,
  getUserInitials,
  isAdminRole,
  AuthUser
} from '../../services/auth';

interface NavMenuItem {
  label: string;
  href: string;
  desc?: string;
}

type DropdownKey = 'product' | 'solutions' | 'resources' | null;
type MobileSectionKey = 'product' | 'solutions' | 'resources' | null;

export function Header({ navigation }: { navigation?: NavigationResponse | null }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileAccordion, setMobileAccordion] = useState<MobileSectionKey>('product');
  const [scrolled, setScrolled] = useState(false);
  const [openMenu, setOpenMenu] = useState<DropdownKey>(null);
  const [mounted, setMounted] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const productItems: NavMenuItem[] = (navigation?.footer?.product || []).map((item) => ({
    label: item.label,
    href: item.href
  }));
  const solutionItems: NavMenuItem[] = (navigation?.footer?.useCases || []).map((item) => ({
    label: item.label,
    href: item.href
  }));
  const resourceItems: NavMenuItem[] = (navigation?.footer?.resources || []).map((item) => ({
    label: item.label,
    href: item.href
  }));
  const pricingNav = navigation?.header?.find((h) => h.href === '/pricing');

  const closeTimerRef = useRef<NodeJS.Timeout | null>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);

  const openDropdown = (key: DropdownKey) => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    setOpenMenu(key);
  };

  const scheduleClose = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => setOpenMenu(null), 160);
  };

  useEffect(() => {
    setMobileOpen(false);
    setOpenMenu(null);
    setUserMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('emperornexus:mobile-nav-state', { detail: { open: mobileOpen } })
      );
    }
    if (typeof document === 'undefined' || !mobileOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileOpen]);

  useEffect(() => {
    setMounted(true);
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });

    const current = getAuthUser();
    if (current) {
      setAuthUser(current);
    } else {
      fetchCurrentSession().then((s) => {
        if (s) setAuthUser(getAuthUser());
      });
    }

    const unsub = subscribeAuth(() => setAuthUser(getAuthUser()));

    const onOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
        setOpenMenu(null);
        setUserMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('scroll', onScroll);
      unsub();
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKeyDown);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const handleSignOut = async () => {
    setUserMenuOpen(false);
    setMobileOpen(false);
    await clearAuthSession();
  };

  const isProductActive = pathname?.startsWith('/product') || pathname?.startsWith('/integrations');
  const isSolutionsActive = pathname?.startsWith('/use-cases');
  const isPricingActive = pathname === '/pricing' || pathname?.startsWith('/pricing/');
  const isDemoActive = pathname === '/demo-studio';
  const isResourcesActive =
    pathname?.startsWith('/how-it-works') ||
    pathname?.startsWith('/case-studies') ||
    pathname?.startsWith('/blog') ||
    pathname?.startsWith('/faq') ||
    pathname?.startsWith('/guides') ||
    pathname?.startsWith('/resources') ||
    pathname?.startsWith('/about') ||
    pathname?.startsWith('/contact');

  const renderDesktopMenu = (
    key: Exclude<DropdownKey, null>,
    label: string,
    items: NavMenuItem[],
    isActive: boolean,
    widthClass: string
  ) => {
    const isOpen = openMenu === key;
    return (
      <div
        className="relative"
        onMouseEnter={() => openDropdown(key)}
        onMouseLeave={scheduleClose}
      >
        <button
          type="button"
          onClick={() => setOpenMenu(isOpen ? null : key)}
          aria-expanded={isOpen}
          aria-haspopup="menu"
          className={`relative inline-flex items-center gap-1 px-3.5 py-2 text-sm font-medium rounded-full transition-colors cursor-pointer ${
            isOpen || isActive
              ? 'text-[#141311] bg-[#ECE8DF]'
              : 'text-[#4B4742] hover:text-[#141311] hover:bg-[#ECE8DF]/70'
          }`}
        >
          {isActive && (
            <span className="w-1.5 h-1.5 rounded-full bg-[#6D28D9] mr-0.5" aria-hidden="true" />
          )}
          <span>{label}</span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-[#736E66] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isOpen ? 'rotate-180 text-[#141311]' : ''
            }`}
          />
        </button>

        <div
          role="menu"
          aria-hidden={!isOpen}
          onMouseEnter={() => openDropdown(key)}
          onMouseLeave={scheduleClose}
          className={`absolute top-full left-0 pt-2.5 z-50 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] origin-top-left ${
            isOpen
              ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
              : 'opacity-0 -translate-y-1.5 scale-[0.98] pointer-events-none'
          }`}
        >
          <div
            className={`${widthClass} p-3 bg-white border border-[#E4DFD5] rounded-2xl shadow-[0_24px_60px_-24px_rgba(20,19,17,0.2)] grid grid-cols-2 gap-1`}
          >
            {items.map((item) => {
              const itemActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  tabIndex={isOpen ? 0 : -1}
                  onClick={() => setOpenMenu(null)}
                  className={`p-3 rounded-xl transition-colors group ${
                    itemActive ? 'bg-[#F5F4F0]' : 'hover:bg-[#FAF9F6]'
                  }`}
                >
                  <div
                    className={`text-sm font-semibold transition-colors ${
                      itemActive
                        ? 'text-[#6D28D9]'
                        : 'text-[#141311] group-hover:text-[#6D28D9]'
                    }`}
                  >
                    {item.label}
                  </div>
                  {item.desc ? (
                    <div className="text-xs text-[#736E66] mt-0.5 leading-snug">{item.desc}</div>
                  ) : null}
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const renderMobileAccordion = (
    key: Exclude<MobileSectionKey, null>,
    title: string,
    items: NavMenuItem[]
  ) => {
    const isOpen = mobileAccordion === key;
    return (
      <div className="border-b border-[#E4DFD5]">
        <button
          type="button"
          onClick={() => setMobileAccordion(isOpen ? null : key)}
          aria-expanded={isOpen}
          className="w-full py-3.5 px-1 flex items-center justify-between text-left cursor-pointer"
        >
          <span className="text-sm font-bold text-[#141311]">{title}</span>
          <ChevronDown
            className={`w-4 h-4 text-[#736E66] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isOpen ? 'rotate-180 text-[#6D28D9]' : ''
            }`}
          />
        </button>
        <div
          className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isOpen ? 'grid-rows-[1fr] opacity-100 pb-3' : 'grid-rows-[0fr] opacity-0'
          }`}
        >
          <div className="overflow-hidden">
            <div className="grid grid-cols-1 gap-1 pl-1">
              {items.map((item) => {
                const itemActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    tabIndex={mobileOpen && isOpen ? 0 : -1}
                    onClick={() => setMobileOpen(false)}
                    className={`block px-3 py-2.5 rounded-xl transition-colors ${
                      itemActive
                        ? 'bg-[#F5F4F0] border border-[#E4DFD5] text-[#6D28D9]'
                        : 'text-[#141311] hover:bg-[#FAF9F6]'
                    }`}
                  >
                    <div className="text-sm font-semibold">{item.label}</div>
                    {item.desc ? <div className="text-[11px] text-[#736E66] mt-0.5">{item.desc}</div> : null}
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 z-[60] transition-all duration-300 ${
          scrolled || mobileOpen
            ? 'bg-[#F5F4F0]/94 backdrop-blur-xl border-b border-[#E4DFD5] shadow-[0_8px_30px_-18px_rgba(20,19,17,0.16)]'
            : 'bg-[#F5F4F0]/80 backdrop-blur-md border-b border-transparent'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-[74px] flex items-center justify-between gap-6">
          <Logo variant="light" />

          <nav
            ref={navRef}
            className="hidden lg:flex items-center gap-1"
            aria-label="Main navigation"
          >
            {productItems.length > 0 ? (
              renderDesktopMenu('product', 'Product', productItems, Boolean(isProductActive), 'w-[440px]')
            ) : (
              <Link href="/product" className="px-3.5 py-2 text-sm font-medium text-[#4B4742] hover:text-[#141311]">
                Product
              </Link>
            )}
            {solutionItems.length > 0 ? (
              renderDesktopMenu('solutions', 'Solutions', solutionItems, Boolean(isSolutionsActive), 'w-[420px]')
            ) : (
              <Link href="/use-cases" className="px-3.5 py-2 text-sm font-medium text-[#4B4742] hover:text-[#141311]">
                Solutions
              </Link>
            )}

            <Link
              href={pricingNav?.href || '/pricing'}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-full transition-colors ${
                isPricingActive
                  ? 'text-[#141311] bg-[#ECE8DF]'
                  : 'text-[#4B4742] hover:text-[#141311] hover:bg-[#ECE8DF]/70'
              }`}
            >
              {isPricingActive && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#6D28D9]" aria-hidden="true" />
              )}
              <span>{pricingNav?.label || 'Pricing'}</span>
            </Link>

            <Link
              href="/demo-studio"
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-full transition-colors ${
                isDemoActive
                  ? 'text-[#141311] bg-[#ECE8DF]'
                  : 'text-[#4B4742] hover:text-[#141311] hover:bg-[#ECE8DF]/70'
              }`}
            >
              {isDemoActive && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#0F766E]" aria-hidden="true" />
              )}
              <span>Live Studio</span>
            </Link>

            {resourceItems.length > 0 ? (
              renderDesktopMenu('resources', 'Resources', resourceItems, Boolean(isResourcesActive), 'w-[420px]')
            ) : (
              <Link href="/resources" className="px-3.5 py-2 text-sm font-medium text-[#4B4742] hover:text-[#141311]">
                Resources
              </Link>
            )}
          </nav>

          <div className="hidden lg:flex items-center gap-3">
            {mounted && authUser && !isAdminRole(authUser) ? (
              <div className="relative" ref={userMenuRef}>
                <button
                  type="button"
                  onClick={() => setUserMenuOpen((prev) => !prev)}
                  aria-expanded={userMenuOpen}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-2.5 pl-1.5 pr-3 py-1.5 rounded-full bg-white border border-[#DFD9CE] hover:border-[#141311] transition-all active:scale-[0.98] cursor-pointer"
                >
                  <span className="w-7 h-7 rounded-full bg-[#111114] text-white flex items-center justify-center text-xs font-bold">
                    {authUser.avatar || getUserInitials(authUser.name)}
                  </span>
                  <span className="text-sm font-semibold text-[#141311] max-w-[130px] truncate">
                    {authUser.name}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-[#736E66] transition-transform duration-200 ${
                      userMenuOpen ? 'rotate-180 text-[#141311]' : ''
                    }`}
                  />
                </button>

                <div
                  role="menu"
                  aria-hidden={!userMenuOpen}
                  className={`absolute right-0 top-full mt-2 w-60 p-2 bg-white border border-[#E4DFD5] rounded-2xl shadow-[0_24px_60px_-24px_rgba(20,19,17,0.2)] z-50 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] origin-top-right ${
                    userMenuOpen
                      ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
                      : 'opacity-0 -translate-y-1.5 scale-[0.98] pointer-events-none'
                  }`}
                >
                  <div className="px-3 py-2 border-b border-[#E4DFD5] mb-1">
                    <div className="text-xs font-bold text-[#141311] truncate">{authUser.name}</div>
                    <div className="text-[11px] text-[#736E66] truncate">{authUser.email}</div>
                  </div>
                  <Link
                    href="/app"
                    tabIndex={userMenuOpen ? 0 : -1}
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#141311] hover:bg-[#F5F4F0] transition-colors"
                  >
                    <LayoutDashboard className="w-3.5 h-3.5 text-[#6D28D9]" />
                    <span>Open Workspace</span>
                  </Link>
                  <button
                    type="button"
                    tabIndex={userMenuOpen ? 0 : -1}
                    onClick={handleSignOut}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign out</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                <Link
                  href="/login"
                  className="px-4 py-2 text-sm font-semibold text-[#4B4742] hover:text-[#141311] transition-colors"
                >
                  Sign in
                </Link>
                <Link
                  href="/register"
                  className="group inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white text-sm font-semibold transition-all active:scale-[0.98]"
                >
                  <span>Start free</span>
                  <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="lg:hidden relative w-11 h-11 rounded-xl flex items-center justify-center text-[#141311] hover:bg-[#ECE8DF] active:scale-95 transition-all cursor-pointer"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-drawer"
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
        </div>
      </header>

      <div
        aria-hidden={!mobileOpen}
        onClick={() => setMobileOpen(false)}
        className={`fixed inset-0 top-[74px] z-[55] bg-[#141311]/35 backdrop-blur-xs lg:hidden transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          mobileOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      <div
        id="mobile-nav-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Mobile navigation"
        aria-hidden={!mobileOpen}
        className={`fixed top-[74px] inset-x-0 z-[60] lg:hidden bg-[#FAF9F6] border-b border-[#E4DFD5] shadow-[0_24px_60px_-24px_rgba(20,19,17,0.22)] max-h-[calc(100dvh-74px)] overflow-y-auto transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          mobileOpen
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 -translate-y-4 pointer-events-none'
        }`}
      >
        <div className="px-5 py-4 space-y-1">
          {productItems.length > 0 && renderMobileAccordion('product', 'Product', productItems)}
          {solutionItems.length > 0 && renderMobileAccordion('solutions', 'Solutions', solutionItems)}

          <div className="border-b border-[#E4DFD5]">
            <Link
              href={pricingNav?.href || '/pricing'}
              tabIndex={mobileOpen ? 0 : -1}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center justify-between py-3.5 px-1 text-sm font-bold transition-colors ${
                isPricingActive ? 'text-[#6D28D9]' : 'text-[#141311] hover:text-[#6D28D9]'
              }`}
            >
              <span>{pricingNav?.label || 'Pricing'}</span>
              <ArrowUpRight className="w-4 h-4 text-[#736E66]" />
            </Link>
          </div>

          <div className="border-b border-[#E4DFD5]">
            <Link
              href="/demo-studio"
              tabIndex={mobileOpen ? 0 : -1}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center justify-between py-3.5 px-1 text-sm font-bold transition-colors ${
                isDemoActive ? 'text-[#0F766E]' : 'text-[#141311] hover:text-[#6D28D9]'
              }`}
            >
              <span>Live Voice Studio</span>
              <ArrowUpRight className="w-4 h-4 text-[#736E66]" />
            </Link>
          </div>

          {resourceItems.length > 0 && renderMobileAccordion('resources', 'Resources', resourceItems)}

          <div className="pt-4 pb-2 flex flex-col gap-2.5">
            {mounted && authUser && !isAdminRole(authUser) ? (
              <>
                <Link
                  href="/app"
                  tabIndex={mobileOpen ? 0 : -1}
                  onClick={() => setMobileOpen(false)}
                  className="w-full py-3 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white text-sm font-semibold text-center transition-all active:scale-[0.99]"
                >
                  Open Workspace ({authUser.name})
                </Link>
                <button
                  type="button"
                  tabIndex={mobileOpen ? 0 : -1}
                  onClick={handleSignOut}
                  className="w-full py-2.5 rounded-full bg-white border border-[#D6D0C4] text-sm font-semibold text-red-600 cursor-pointer"
                >
                  Sign out
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/register"
                  tabIndex={mobileOpen ? 0 : -1}
                  onClick={() => setMobileOpen(false)}
                  className="w-full py-3 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white text-sm font-semibold text-center transition-all active:scale-[0.99]"
                >
                  Start free workspace
                </Link>
                <div className="grid grid-cols-2 gap-2.5">
                  <Link
                    href="/login"
                    tabIndex={mobileOpen ? 0 : -1}
                    onClick={() => setMobileOpen(false)}
                    className="py-2.5 rounded-full bg-white border border-[#D6D0C4] text-[#141311] text-sm font-semibold text-center"
                  >
                    Sign in
                  </Link>
                  <Link
                    href="/book-demo"
                    tabIndex={mobileOpen ? 0 : -1}
                    onClick={() => setMobileOpen(false)}
                    className="py-2.5 rounded-full bg-[#ECE8DF] border border-[#D6D0C4] text-[#141311] text-sm font-semibold text-center"
                  >
                    Book Demo
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
