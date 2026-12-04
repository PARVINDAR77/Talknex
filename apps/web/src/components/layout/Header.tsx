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
import {
  getAuthUser,
  fetchCurrentSession,
  clearAuthSession,
  subscribeAuth,
  getUserInitials,
  AuthUser
} from '../../services/auth';

const PRODUCT_ITEMS = [
  { label: 'AI Voice Agents', desc: 'Natural Hindi, Gujarati & English calling', href: '/product/ai-voice-agents' },
  { label: 'Outbound Campaigns', desc: 'Call thousands of leads within seconds', href: '/product/outbound-calling' },
  { label: 'Inbound Receptionist', desc: 'Answer every customer call 24/7', href: '/product/inbound-calling' },
  { label: 'Lead Qualification', desc: 'Score buyers and sync to your CRM', href: '/product/lead-qualification' },
  { label: 'Appointment Booking', desc: 'Confirm visits directly on your calendar', href: '/product/appointment-booking' },
  { label: 'Integrations', desc: 'WhatsApp, Zoho, HubSpot, Sheets & more', href: '/integrations' }
];

const SOLUTION_ITEMS = [
  { label: 'Real Estate', desc: 'Instant site-visit qualification', href: '/use-cases/real-estate' },
  { label: 'E-commerce COD', desc: 'Confirm orders and cut return losses', href: '/use-cases/ecommerce' },
  { label: 'Healthcare', desc: 'Clinic bookings & patient reminders', href: '/use-cases/healthcare' },
  { label: 'Education', desc: 'Student admissions & counseling calls', href: '/use-cases/education' },
  { label: 'Automotive', desc: 'Test drives & service reminders', href: '/use-cases/automotive' },
  { label: 'All Industries', desc: 'Explore every vertical playbook', href: '/use-cases' }
];

const RESOURCE_ITEMS = [
  { label: 'How It Works', desc: 'Launch your first agent in 3 steps', href: '/how-it-works' },
  { label: 'Compare Plans', desc: 'Side-by-side plan features', href: '/pricing/compare' },
  { label: 'Case Studies', desc: 'Measured results from Indian teams', href: '/case-studies' },
  { label: 'Blog & Guides', desc: 'Playbooks and voice calling insights', href: '/blog' },
  { label: 'FAQ', desc: 'Clear answers on setup and compliance', href: '/faq' },
  { label: 'About & Contact', desc: 'Reach the Emperor Smart Solutions team', href: '/contact' }
];

type DropdownKey = 'product' | 'solutions' | 'resources' | null;
type MobileSectionKey = 'product' | 'solutions' | 'resources' | null;

export function Header() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileAccordion, setMobileAccordion] = useState<MobileSectionKey>('product');
  const [scrolled, setScrolled] = useState(false);
  const [openMenu, setOpenMenu] = useState<DropdownKey>(null);
  const [mounted, setMounted] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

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

  // Close menus on route navigation
  useEffect(() => {
    setMobileOpen(false);
    setOpenMenu(null);
    setUserMenuOpen(false);
  }, [pathname]);

  // Lock body scroll & notify floating widgets while mobile drawer is open
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('talknex:mobile-nav-state', { detail: { open: mobileOpen } }));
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
    items: typeof PRODUCT_ITEMS,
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
              ? 'text-[#141311] bg-[#F3EFE8]/85'
              : 'text-[#3D3A35] hover:text-[#141311] hover:bg-[#F3EFE8]'
          }`}
        >
          {isActive && (
            <span className="w-1.5 h-1.5 rounded-full bg-[#D94E28] mr-0.5" aria-hidden="true" />
          )}
          <span>{label}</span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-[#78716C] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isOpen ? 'rotate-180 text-[#141311]' : ''
            }`}
          />
        </button>

        {/* Smooth Always-Mounted Dropdown Panel */}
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
            className={`${widthClass} p-3 bg-white border border-[#E6E0D6] rounded-2xl shadow-paper-lg grid grid-cols-2 gap-1`}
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
                    itemActive ? 'bg-[#FAF8F5]' : 'hover:bg-[#FAF8F5]'
                  }`}
                >
                  <div
                    className={`text-sm font-semibold transition-colors ${
                      itemActive
                        ? 'text-[#D94E28]'
                        : 'text-[#141311] group-hover:text-[#D94E28]'
                    }`}
                  >
                    {item.label}
                  </div>
                  <div className="text-xs text-[#78716C] mt-0.5 leading-snug">{item.desc}</div>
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
    items: typeof PRODUCT_ITEMS
  ) => {
    const isOpen = mobileAccordion === key;
    return (
      <div className="border-b border-[#E6E0D6]">
        <button
          type="button"
          onClick={() => setMobileAccordion(isOpen ? null : key)}
          aria-expanded={isOpen}
          className="w-full py-3.5 px-1 flex items-center justify-between text-left cursor-pointer"
        >
          <span className="text-sm font-bold text-[#141311]">{title}</span>
          <ChevronDown
            className={`w-4 h-4 text-[#78716C] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isOpen ? 'rotate-180 text-[#D94E28]' : ''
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
                        ? 'bg-white border border-[#E6E0D6] text-[#D94E28]'
                        : 'text-[#141311] hover:bg-[#F3EFE8]'
                    }`}
                  >
                    <div className="text-sm font-semibold">{item.label}</div>
                    <div className="text-[11px] text-[#78716C] mt-0.5">{item.desc}</div>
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
            ? 'bg-[#FAF8F5]/96 backdrop-blur-md border-b border-[#E6E0D6] shadow-[0_4px_20px_-14px_rgba(20,19,17,0.14)]'
            : 'bg-[#FAF8F5]/90 backdrop-blur-sm border-b border-[#E6E0D6]/70'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-[72px] flex items-center justify-between gap-6">
          <Logo variant="light" />

          {/* Desktop Nav — Calm 4-Link Editorial Bar */}
          <nav
            ref={navRef}
            className="hidden lg:flex items-center gap-1"
            aria-label="Main navigation"
          >
            {renderDesktopMenu('product', 'Product', PRODUCT_ITEMS, Boolean(isProductActive), 'w-[460px]')}
            {renderDesktopMenu('solutions', 'Solutions', SOLUTION_ITEMS, Boolean(isSolutionsActive), 'w-[440px]')}

            <Link
              href="/pricing"
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-full transition-colors ${
                isPricingActive
                  ? 'text-[#141311] bg-[#F3EFE8]/85'
                  : 'text-[#3D3A35] hover:text-[#141311] hover:bg-[#F3EFE8]'
              }`}
            >
              {isPricingActive && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#D94E28]" aria-hidden="true" />
              )}
              <span>Pricing</span>
            </Link>

            {renderDesktopMenu('resources', 'Resources', RESOURCE_ITEMS, Boolean(isResourcesActive), 'w-[440px]')}
          </nav>

          {/* Right Actions */}
          <div className="hidden lg:flex items-center gap-3">
            {mounted && authUser ? (
              <div className="relative" ref={userMenuRef}>
                <button
                  type="button"
                  onClick={() => setUserMenuOpen((prev) => !prev)}
                  aria-expanded={userMenuOpen}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-2.5 pl-1.5 pr-3 py-1.5 rounded-full bg-white border border-[#E6E0D6] hover:border-[#CFC7BA] transition-all active:scale-[0.98] cursor-pointer"
                >
                  <span className="w-7 h-7 rounded-full bg-[#141311] text-[#FAF8F5] flex items-center justify-center text-xs font-bold">
                    {authUser.avatar || getUserInitials(authUser.name)}
                  </span>
                  <span className="text-sm font-semibold text-[#141311] max-w-[130px] truncate">
                    {authUser.name}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-[#78716C] transition-transform duration-200 ${
                      userMenuOpen ? 'rotate-180 text-[#141311]' : ''
                    }`}
                  />
                </button>

                <div
                  role="menu"
                  aria-hidden={!userMenuOpen}
                  className={`absolute right-0 top-full mt-2 w-60 p-2 bg-white border border-[#E6E0D6] rounded-2xl shadow-paper-lg z-50 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] origin-top-right ${
                    userMenuOpen
                      ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
                      : 'opacity-0 -translate-y-1.5 scale-[0.98] pointer-events-none'
                  }`}
                >
                  <div className="px-3 py-2 border-b border-[#E6E0D6] mb-1">
                    <div className="text-xs font-bold text-[#141311] truncate">{authUser.name}</div>
                    <div className="text-[11px] text-[#78716C] truncate">{authUser.email}</div>
                  </div>
                  <Link
                    href="/app"
                    tabIndex={userMenuOpen ? 0 : -1}
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#141311] hover:bg-[#FAF8F5] transition-colors"
                  >
                    <LayoutDashboard className="w-3.5 h-3.5 text-[#D94E28]" />
                    <span>Open Workspace</span>
                  </Link>
                  <button
                    type="button"
                    tabIndex={userMenuOpen ? 0 : -1}
                    onClick={handleSignOut}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#B91C1C] hover:bg-red-50 transition-colors cursor-pointer"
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
                  className="px-4 py-2 text-sm font-semibold text-[#3D3A35] hover:text-[#141311] transition-colors"
                >
                  Sign in
                </Link>
                <Link
                  href="/register"
                  className="group inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] text-sm font-semibold transition-all active:scale-[0.98]"
                >
                  <span>Start free</span>
                  <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </Link>
              </>
            )}
          </div>

          {/* Animated 3-Bar -> X Mobile Hamburger Button */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="lg:hidden relative w-11 h-11 rounded-xl flex items-center justify-center text-[#141311] hover:bg-[#F3EFE8] active:scale-95 transition-all cursor-pointer"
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

      {/* Mobile Drawer Scrim Backdrop (Always Mounted for Smooth Fade) */}
      <div
        aria-hidden={!mobileOpen}
        onClick={() => setMobileOpen(false)}
        className={`fixed inset-0 top-[72px] z-[55] bg-[#141311]/40 backdrop-blur-[2px] lg:hidden transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          mobileOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Mobile Animated Slide-Down Navigation Drawer */}
      <div
        id="mobile-nav-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Mobile navigation"
        aria-hidden={!mobileOpen}
        className={`fixed top-[72px] inset-x-0 z-[60] lg:hidden bg-[#FAF8F5] border-b border-[#E6E0D6] shadow-paper-lg max-h-[calc(100dvh-72px)] overflow-y-auto transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          mobileOpen
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 -translate-y-4 pointer-events-none'
        }`}
      >
        <div className="px-5 py-4 space-y-1">
          {renderMobileAccordion('product', 'Product', PRODUCT_ITEMS)}
          {renderMobileAccordion('solutions', 'Solutions', SOLUTION_ITEMS)}

          <div className="border-b border-[#E6E0D6]">
            <Link
              href="/pricing"
              tabIndex={mobileOpen ? 0 : -1}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center justify-between py-3.5 px-1 text-sm font-bold transition-colors ${
                isPricingActive ? 'text-[#D94E28]' : 'text-[#141311] hover:text-[#D94E28]'
              }`}
            >
              <span>Pricing</span>
              <ArrowUpRight className="w-4 h-4 text-[#78716C]" />
            </Link>
          </div>

          {renderMobileAccordion('resources', 'Resources', RESOURCE_ITEMS)}

          <div className="pt-4 pb-2 flex flex-col gap-2.5">
            {mounted && authUser ? (
              <>
                <Link
                  href="/app"
                  tabIndex={mobileOpen ? 0 : -1}
                  onClick={() => setMobileOpen(false)}
                  className="w-full py-3 rounded-full bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] text-sm font-semibold text-center transition-all active:scale-[0.99]"
                >
                  Open Workspace ({authUser.name})
                </Link>
                <button
                  type="button"
                  tabIndex={mobileOpen ? 0 : -1}
                  onClick={handleSignOut}
                  className="w-full py-2.5 rounded-full bg-white border border-[#E6E0D6] text-sm font-semibold text-[#B91C1C] cursor-pointer"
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
                  className="w-full py-3 rounded-full bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] text-sm font-semibold text-center transition-all active:scale-[0.99]"
                >
                  Start free workspace
                </Link>
                <div className="grid grid-cols-2 gap-2.5">
                  <Link
                    href="/login"
                    tabIndex={mobileOpen ? 0 : -1}
                    onClick={() => setMobileOpen(false)}
                    className="py-2.5 rounded-full bg-white border border-[#E6E0D6] text-[#141311] text-sm font-semibold text-center"
                  >
                    Sign in
                  </Link>
                  <Link
                    href="/book-demo"
                    tabIndex={mobileOpen ? 0 : -1}
                    onClick={() => setMobileOpen(false)}
                    className="py-2.5 rounded-full bg-[#FDF0EC] border border-[#F5D2C5] text-[#BF3F1D] text-sm font-semibold text-center"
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
