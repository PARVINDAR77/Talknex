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

function cleanBrandValue(value: string | null | undefined, fallback: string): string {
  if (!value) return fallback;
  const lower = value.toLowerCase();
  if (lower.includes('talknex') || lower.includes('emperor smart solutions')) {
    return fallback;
  }
  return value;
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

  const brandName = cleanBrandValue(settings?.brandName, 'EmperorNexus');
  const supportEmail = cleanBrandValue(settings?.supportEmail, 'support@emperornexus.com');
  const tagline = cleanBrandValue(
    settings?.tagline,
    'Unified AI Voice Calls, AI Website & WhatsApp Chat, and Copy-Paste Script Platform.'
  );

  return (
    <footer className="bg-[#111114] border-t border-white/[0.08] text-[#B8B4AC]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-10">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 pb-12 border-b border-white/[0.08]">
          <div className="lg:col-span-4 space-y-4">
            <Logo variant="dark" showTagline />
            {tagline ? (
              <p className="text-sm text-[#B8B4AC] leading-relaxed max-w-sm">{tagline}</p>
            ) : null}
            <p className="text-xs text-[#8E8A82]">
              <a
                href={`mailto:${supportEmail}`}
                className="hover:text-white transition-colors"
              >
                {supportEmail}
              </a>
              {settings?.contactPhone ? ` · ${settings.contactPhone}` : ''}
            </p>
          </div>

          <div className="lg:col-span-2">
            <h4 className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-white mb-4">
              Product
            </h4>
            <ul className="space-y-2.5 text-sm">
              {productLinks.slice(0, 6).map((item) => (
                <li key={item.id || item.href}>
                  <Link href={item.href} className="hover:text-white transition-colors">
                    {item.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/pricing" className="hover:text-white transition-colors">
                  Pricing
                </Link>
              </li>
              <li>
                <Link href="/demo-studio" className="hover:text-white transition-colors">
                  Live Voice Studio
                </Link>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-2">
            <h4 className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-white mb-4">
              Solutions
            </h4>
            <ul className="space-y-2.5 text-sm">
              {useCaseLinks.slice(0, 5).map((item) => (
                <li key={item.id || item.href}>
                  <Link href={item.href} className="hover:text-white transition-colors">
                    {item.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  href="/use-cases"
                  className="text-white font-semibold hover:text-[#C4A5FF] transition-colors"
                >
                  All Industries &rarr;
                </Link>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-4 space-y-4">
            <h4 className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-white">
              Product Updates
            </h4>
            <p className="text-sm text-[#B8B4AC]">
              Release notes on AI voice calling, WhatsApp automation, and website embed tools.
            </p>
            <form onSubmit={handleSubscribe} className="max-w-sm space-y-2">
              <div className="flex items-center bg-[#18181D] border border-white/[0.12] rounded-full p-1 focus-within:border-white/40 transition-colors">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  required
                  className="flex-1 bg-transparent px-3.5 py-1.5 text-xs text-white placeholder:text-[#8E8A82] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={status === 'loading'}
                  aria-label="Subscribe to newsletter"
                  className="w-8 h-8 rounded-full bg-white hover:bg-[#ECE8DF] text-[#141311] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {status === 'success' && (
                <div className="flex items-center gap-1.5 text-xs text-[#10B981] font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>You&apos;re subscribed.</span>
                </div>
              )}
              {status === 'error' && (
                <div className="flex items-center gap-1.5 text-xs text-red-400 font-medium">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </form>

            <div className="flex flex-wrap gap-x-5 gap-y-2 pt-2 text-xs text-[#8E8A82]">
              {companyLinks.slice(0, 5).map((item) => (
                <Link
                  key={item.id || item.href}
                  href={item.href}
                  className="hover:text-white transition-colors"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Architectural Brand Signature */}
        <div className="py-8 border-b border-white/[0.06] overflow-hidden select-none">
          <div className="font-editorial text-[42px] sm:text-[76px] lg:text-[108px] leading-none tracking-[-0.03em] text-white/[0.08] text-center whitespace-nowrap">
            EmperorNexus
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#8E8A82]">
          <div>
            &copy; {new Date().getFullYear()} {brandName} (emperornexus.com). All rights reserved.
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/privacy-policy" className="hover:text-white transition-colors">
              Privacy Policy
            </Link>
            <Link href="/terms-of-service" className="hover:text-white transition-colors">
              Terms of Service
            </Link>
            <Link href="/cookie-policy" className="hover:text-white transition-colors">
              Cookie Policy
            </Link>
            <Link href="/data-protection" className="hover:text-white transition-colors">
              Data Protection
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
