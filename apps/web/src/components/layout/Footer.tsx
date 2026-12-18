'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react';
import type { WebsiteSettingModel } from '@talknex/shared';
import { Logo } from '../shared/Logo';
import { api, NavigationResponse } from '../../services/api';

interface FooterProps {
  navigation?: NavigationResponse | null;
  settings?: WebsiteSettingModel | null;
}

export function Footer({ navigation, settings }: FooterProps) {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !email.includes('@')) return;
    setStatus('loading');
    setErrorMsg('');
    try {
      await api.subscribeNewsletter({ email, sourcePage: 'footer' });
      setStatus('success');
      setEmail('');
    } catch {
      setStatus('error');
      setErrorMsg('Could not subscribe right now. Please try again in a moment.');
    }
  };

  const productLinks = navigation?.footer?.product ?? [];
  const useCaseLinks = navigation?.footer?.useCases ?? [];
  const companyLinks = (navigation?.footer?.company ?? []).filter(
    (item) =>
      !item.href.includes('privacy-policy') &&
      !item.href.includes('terms-of-service') &&
      !item.href.includes('cookie-policy')
  );

  const brandName = settings?.brandName || 'Emperor Nexus';
  const companyName = settings?.companyName || 'Emperor Smart Solutions';
  const tagline = settings?.tagline || '';

  return (
    <footer className="bg-[#F3EFE8] border-t border-[#E6E0D6] text-[#57534E]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 pb-12 border-b border-[#E6E0D6]">
          {/* Brand Column (Driven by WebsiteSetting API) */}
          <div className="lg:col-span-4 space-y-4">
            <Logo variant="light" showTagline />
            {tagline ? (
              <p className="text-sm text-[#57534E] leading-relaxed max-w-sm">{tagline}</p>
            ) : null}
            <p className="text-xs text-[#78716C]">
              Built by <span className="text-[#141311] font-semibold">{companyName}</span>
            </p>
            {settings?.supportEmail ? (
              <p className="text-xs text-[#78716C]">
                <a
                  href={`mailto:${settings.supportEmail}`}
                  className="hover:text-[#D94E28] transition-colors"
                >
                  {settings.supportEmail}
                </a>
                {settings.contactPhone ? ` · ${settings.contactPhone}` : ''}
              </p>
            ) : null}
          </div>

          {/* Product Links (Driven by NavigationItem API) */}
          <div className="lg:col-span-2">
            <h4 className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#141311] mb-4">
              Product
            </h4>
            <ul className="space-y-2.5 text-sm">
              {productLinks.slice(0, 6).map((item) => (
                <li key={item.id || item.href}>
                  <Link href={item.href} className="hover:text-[#D94E28] transition-colors">
                    {item.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/pricing" className="hover:text-[#D94E28] transition-colors">
                  Pricing
                </Link>
              </li>
            </ul>
          </div>

          {/* Solutions Links (Driven by NavigationItem API) */}
          <div className="lg:col-span-2">
            <h4 className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#141311] mb-4">
              Solutions
            </h4>
            <ul className="space-y-2.5 text-sm">
              {useCaseLinks.slice(0, 5).map((item) => (
                <li key={item.id || item.href}>
                  <Link href={item.href} className="hover:text-[#D94E28] transition-colors">
                    {item.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  href="/use-cases"
                  className="text-[#141311] font-semibold hover:text-[#D94E28] transition-colors"
                >
                  All Industries &rarr;
                </Link>
              </li>
            </ul>
          </div>

          {/* Company & Newsletter */}
          <div className="lg:col-span-4 space-y-4">
            <h4 className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#141311]">
              Product Updates
            </h4>
            <p className="text-sm text-[#57534E]">
              Occasional notes on Indian voice calling playbooks and new releases.
            </p>
            <form onSubmit={handleSubscribe} className="max-w-sm space-y-2">
              <div className="flex items-center bg-white border border-[#E6E0D6] rounded-full p-1 focus-within:border-[#141311] transition-colors">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  required
                  className="flex-1 bg-transparent px-3.5 py-1.5 text-xs text-[#141311] placeholder:text-[#78716C] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={status === 'loading'}
                  aria-label="Subscribe to newsletter"
                  className="w-8 h-8 rounded-full bg-[#141311] hover:bg-[#D94E28] text-[#FAF8F5] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {status === 'success' && (
                <div className="flex items-center gap-1.5 text-xs text-[#166534] font-medium animate-editorial-in">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>You&apos;re subscribed.</span>
                </div>
              )}
              {status === 'error' && (
                <div className="flex items-center gap-1.5 text-xs text-[#B91C1C] font-medium animate-editorial-in">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </form>

            <div className="flex flex-wrap gap-x-5 gap-y-2 pt-2 text-xs text-[#78716C]">
              {companyLinks.slice(0, 5).map((item) => (
                <Link
                  key={item.id || item.href}
                  href={item.href}
                  className="hover:text-[#141311] transition-colors"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#78716C]">
          <div>
            &copy; {new Date().getFullYear()} {brandName} by {companyName}. All rights reserved.
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/privacy-policy" className="hover:text-[#141311] transition-colors">
              Privacy Policy
            </Link>
            <Link href="/terms-of-service" className="hover:text-[#141311] transition-colors">
              Terms of Service
            </Link>
            <Link href="/cookie-policy" className="hover:text-[#141311] transition-colors">
              Cookie Policy
            </Link>
            <Link href="/data-protection" className="hover:text-[#141311] transition-colors">
              Data Protection
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
