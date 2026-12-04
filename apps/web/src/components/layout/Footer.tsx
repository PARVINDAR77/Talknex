'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react';
import { Logo } from '../shared/Logo';
import { api } from '../../services/api';

export function Footer() {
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

  return (
    <footer className="bg-[#F3EFE8] border-t border-[#E6E0D6] text-[#57534E]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 pb-12 border-b border-[#E6E0D6]">
          {/* Brand Column */}
          <div className="lg:col-span-4 space-y-4">
            <Logo variant="light" showTagline />
            <p className="text-sm text-[#57534E] leading-relaxed max-w-sm">
              Autonomous phone and WhatsApp voice agents built for Indian businesses — speaking natural Hindi, Gujarati, Hinglish, and English around the clock.
            </p>
            <p className="text-xs text-[#78716C]">
              Built by <span className="text-[#141311] font-semibold">Emperor Smart Solutions</span>
            </p>
          </div>

          {/* Product */}
          <div className="lg:col-span-2">
            <h4 className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#141311] mb-4">
              Product
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li><Link href="/product/ai-voice-agents" className="hover:text-[#D94E28] transition-colors">Voice Agents</Link></li>
              <li><Link href="/product/outbound-calling" className="hover:text-[#D94E28] transition-colors">Outbound Campaigns</Link></li>
              <li><Link href="/product/inbound-calling" className="hover:text-[#D94E28] transition-colors">Inbound Reception</Link></li>
              <li><Link href="/product/lead-qualification" className="hover:text-[#D94E28] transition-colors">Lead Qualification</Link></li>
              <li><Link href="/pricing" className="hover:text-[#D94E28] transition-colors">Pricing</Link></li>
            </ul>
          </div>

          {/* Solutions */}
          <div className="lg:col-span-2">
            <h4 className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#141311] mb-4">
              Solutions
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li><Link href="/use-cases/real-estate" className="hover:text-[#D94E28] transition-colors">Real Estate</Link></li>
              <li><Link href="/use-cases/ecommerce" className="hover:text-[#D94E28] transition-colors">E-commerce COD</Link></li>
              <li><Link href="/use-cases/healthcare" className="hover:text-[#D94E28] transition-colors">Healthcare</Link></li>
              <li><Link href="/use-cases/education" className="hover:text-[#D94E28] transition-colors">Education</Link></li>
              <li><Link href="/use-cases" className="text-[#141311] font-semibold hover:text-[#D94E28] transition-colors">All Industries &rarr;</Link></li>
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
              <Link href="/about" className="hover:text-[#141311] transition-colors">About</Link>
              <Link href="/contact" className="hover:text-[#141311] transition-colors">Contact</Link>
              <Link href="/book-demo" className="hover:text-[#141311] transition-colors">Book Demo</Link>
              <Link href="/compliance" className="hover:text-[#141311] transition-colors">Compliance</Link>
            </div>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#78716C]">
          <div>&copy; {new Date().getFullYear()} TalkNex by Emperor Smart Solutions. All rights reserved.</div>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/privacy-policy" className="hover:text-[#141311] transition-colors">Privacy Policy</Link>
            <Link href="/terms-of-service" className="hover:text-[#141311] transition-colors">Terms of Service</Link>
            <Link href="/cookie-policy" className="hover:text-[#141311] transition-colors">Cookie Policy</Link>
            <Link href="/data-protection" className="hover:text-[#141311] transition-colors">Data Protection</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
