'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  Menu,
  X,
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

export function Header() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [openMenu, setOpenMenu] = useState<DropdownKey>(null);
  const [mounted, setMounted] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const closeTimerRef = useRef<NodeJS.Timeout | null>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const openDropdown = (key: DropdownKey) => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    setOpenMenu(key);
  };

  const scheduleClose = () => {
    closeTimerRef.current = setTimeout(() => setOpenMenu(null), 150);
  };

  useEffect(() => {
    setMounted(true);
    const onScroll = () => setScrolled(window.scrollY > 12);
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
    };
    document.addEventListener('mousedown', onOutside);

    return () => {
      window.removeEventListener('scroll', onScroll);
      unsub();
      document.removeEventListener('mousedown', onOutside);
    };
  }, []);

  const handleSignOut = async () => {
    setUserMenuOpen(false);
    setMobileOpen(false);
    await clearAuthSession();
  };

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-colors duration-200 ${
        scrolled
          ? 'bg-[#FAF8F5]/95 backdrop-blur-md border-b border-[#E6E0D6]'
          : 'bg-[#FAF8F5]/90 backdrop-blur-sm border-b border-[#E6E0D6]/70'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-[72px] flex items-center justify-between gap-6">
        <Logo variant="light" />

        {/* Desktop Nav — Calm 4-Link Editorial Bar */}
        <nav className="hidden lg:flex items-center gap-1" aria-label="Main navigation">
          {/* Product */}
          <div
            className="relative"
            onMouseEnter={() => openDropdown('product')}
            onMouseLeave={scheduleClose}
          >
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'product' ? null : 'product')}
              className="inline-flex items-center gap-1 px-3.5 py-2 text-sm font-medium text-[#3D3A35] hover:text-[#141311] rounded-full hover:bg-[#F3EFE8] transition-colors cursor-pointer"
            >
              <span>Product</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#78716C] transition-transform duration-150 ${
                  openMenu === 'product' ? 'rotate-180 text-[#141311]' : ''
                }`}
              />
            </button>

            {openMenu === 'product' && (
              <div
                className="absolute top-full left-0 pt-2.5 z-50"
                onMouseEnter={() => openDropdown('product')}
                onMouseLeave={scheduleClose}
              >
                <div className="w-[460px] p-3 bg-white border border-[#E6E0D6] rounded-2xl shadow-paper-lg grid grid-cols-2 gap-1">
                  {PRODUCT_ITEMS.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setOpenMenu(null)}
                      className="p-3 rounded-xl hover:bg-[#FAF8F5] transition-colors group"
                    >
                      <div className="text-sm font-semibold text-[#141311] group-hover:text-[#D94E28] transition-colors">
                        {item.label}
                      </div>
                      <div className="text-xs text-[#78716C] mt-0.5 leading-snug">{item.desc}</div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Solutions */}
          <div
            className="relative"
            onMouseEnter={() => openDropdown('solutions')}
            onMouseLeave={scheduleClose}
          >
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'solutions' ? null : 'solutions')}
              className="inline-flex items-center gap-1 px-3.5 py-2 text-sm font-medium text-[#3D3A35] hover:text-[#141311] rounded-full hover:bg-[#F3EFE8] transition-colors cursor-pointer"
            >
              <span>Solutions</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#78716C] transition-transform duration-150 ${
                  openMenu === 'solutions' ? 'rotate-180 text-[#141311]' : ''
                }`}
              />
            </button>

            {openMenu === 'solutions' && (
              <div
                className="absolute top-full left-0 pt-2.5 z-50"
                onMouseEnter={() => openDropdown('solutions')}
                onMouseLeave={scheduleClose}
              >
                <div className="w-[440px] p-3 bg-white border border-[#E6E0D6] rounded-2xl shadow-paper-lg grid grid-cols-2 gap-1">
                  {SOLUTION_ITEMS.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setOpenMenu(null)}
                      className="p-3 rounded-xl hover:bg-[#FAF8F5] transition-colors group"
                    >
                      <div className="text-sm font-semibold text-[#141311] group-hover:text-[#D94E28] transition-colors">
                        {item.label}
                      </div>
                      <div className="text-xs text-[#78716C] mt-0.5 leading-snug">{item.desc}</div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Pricing */}
          <Link
            href="/pricing"
            className="px-3.5 py-2 text-sm font-medium text-[#3D3A35] hover:text-[#141311] rounded-full hover:bg-[#F3EFE8] transition-colors"
          >
            Pricing
          </Link>

          {/* Resources */}
          <div
            className="relative"
            onMouseEnter={() => openDropdown('resources')}
            onMouseLeave={scheduleClose}
          >
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'resources' ? null : 'resources')}
              className="inline-flex items-center gap-1 px-3.5 py-2 text-sm font-medium text-[#3D3A35] hover:text-[#141311] rounded-full hover:bg-[#F3EFE8] transition-colors cursor-pointer"
            >
              <span>Resources</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#78716C] transition-transform duration-150 ${
                  openMenu === 'resources' ? 'rotate-180 text-[#141311]' : ''
                }`}
              />
            </button>

            {openMenu === 'resources' && (
              <div
                className="absolute top-full left-0 pt-2.5 z-50"
                onMouseEnter={() => openDropdown('resources')}
                onMouseLeave={scheduleClose}
              >
                <div className="w-[440px] p-3 bg-white border border-[#E6E0D6] rounded-2xl shadow-paper-lg grid grid-cols-2 gap-1">
                  {RESOURCE_ITEMS.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setOpenMenu(null)}
                      className="p-3 rounded-xl hover:bg-[#FAF8F5] transition-colors group"
                    >
                      <div className="text-sm font-semibold text-[#141311] group-hover:text-[#D94E28] transition-colors">
                        {item.label}
                      </div>
                      <div className="text-xs text-[#78716C] mt-0.5 leading-snug">{item.desc}</div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </nav>

        {/* Right Actions */}
        <div className="hidden lg:flex items-center gap-3">
          {mounted && authUser ? (
            <div className="relative" ref={userMenuRef}>
              <button
                type="button"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-2.5 pl-1.5 pr-3 py-1.5 rounded-full bg-white border border-[#E6E0D6] hover:border-[#CFC7BA] transition-colors cursor-pointer"
              >
                <span className="w-7 h-7 rounded-full bg-[#141311] text-[#FAF8F5] flex items-center justify-center text-xs font-bold">
                  {authUser.avatar || getUserInitials(authUser.name)}
                </span>
                <span className="text-sm font-semibold text-[#141311] max-w-[130px] truncate">
                  {authUser.name}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#78716C]" />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 top-full mt-2 w-60 p-2 bg-white border border-[#E6E0D6] rounded-2xl shadow-paper-lg z-50">
                  <div className="px-3 py-2 border-b border-[#E6E0D6] mb-1">
                    <div className="text-xs font-bold text-[#141311] truncate">{authUser.name}</div>
                    <div className="text-[11px] text-[#78716C] truncate">{authUser.email}</div>
                  </div>
                  <Link
                    href="/app"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#141311] hover:bg-[#FAF8F5]"
                  >
                    <LayoutDashboard className="w-3.5 h-3.5 text-[#D94E28]" />
                    <span>Open Workspace</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#B91C1C] hover:bg-red-50 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign out</span>
                  </button>
                </div>
              )}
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
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] text-sm font-semibold transition-colors"
              >
                <span>Start free</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </>
          )}
        </div>

        {/* Mobile Menu Button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="lg:hidden p-2 rounded-xl text-[#141311] hover:bg-[#F3EFE8] transition-colors cursor-pointer"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden bg-[#FAF8F5] border-b border-[#E6E0D6] px-4 py-5 space-y-5 max-h-[82vh] overflow-y-auto">
          <div className="space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C] px-2 pb-1">
              Product
            </div>
            {PRODUCT_ITEMS.slice(0, 4).map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="block px-2 py-2 rounded-lg text-sm font-semibold text-[#141311] hover:bg-[#F3EFE8]"
              >
                {item.label}
              </Link>
            ))}
          </div>

          <div className="space-y-1 pt-3 border-t border-[#E6E0D6]">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C] px-2 pb-1">
              Explore
            </div>
            <Link
              href="/use-cases"
              onClick={() => setMobileOpen(false)}
              className="block px-2 py-2 rounded-lg text-sm font-semibold text-[#141311] hover:bg-[#F3EFE8]"
            >
              Industry Solutions
            </Link>
            <Link
              href="/pricing"
              onClick={() => setMobileOpen(false)}
              className="block px-2 py-2 rounded-lg text-sm font-semibold text-[#141311] hover:bg-[#F3EFE8]"
            >
              Pricing
            </Link>
            <Link
              href="/how-it-works"
              onClick={() => setMobileOpen(false)}
              className="block px-2 py-2 rounded-lg text-sm font-semibold text-[#141311] hover:bg-[#F3EFE8]"
            >
              How It Works
            </Link>
            <Link
              href="/book-demo"
              onClick={() => setMobileOpen(false)}
              className="block px-2 py-2 rounded-lg text-sm font-semibold text-[#141311] hover:bg-[#F3EFE8]"
            >
              Book a Demo
            </Link>
          </div>

          <div className="pt-4 border-t border-[#E6E0D6] flex flex-col gap-2.5">
            {mounted && authUser ? (
              <>
                <Link
                  href="/app"
                  onClick={() => setMobileOpen(false)}
                  className="w-full py-3 rounded-full bg-[#141311] text-[#FAF8F5] text-sm font-semibold text-center"
                >
                  Open Workspace ({authUser.name})
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full py-2.5 rounded-full border border-[#E6E0D6] text-sm font-semibold text-[#B91C1C]"
                >
                  Sign out
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/register"
                  onClick={() => setMobileOpen(false)}
                  className="w-full py-3 rounded-full bg-[#141311] text-[#FAF8F5] text-sm font-semibold text-center"
                >
                  Start free workspace
                </Link>
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="w-full py-2.5 rounded-full bg-white border border-[#E6E0D6] text-[#141311] text-sm font-semibold text-center"
                >
                  Sign in
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
