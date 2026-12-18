import React from 'react';
import Link from 'next/link';
import { Cookie, Shield } from 'lucide-react';
import { CtaBanner } from '../../components/home/CtaBanner';

export const metadata = {
  title: 'Cookie Policy — Emperor Nexus & Emperor Smart Solutions',
  description: 'How Emperor Nexus uses session cookies and telemetry tokens to ensure reliable platform performance.'
};

export default function CookiePolicyPage() {
  return (
    <div className="bg-[#FAF8F5] min-h-screen">
      {/* Dark Hero Header */}
      <section className="relative pt-36 pb-20 bg-[#FAF8F5] text-[#141311] border-b border-[#E6E0D6] overflow-hidden ">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#E6E0D6] shadow-paper text-xs font-semibold text-[#D94E28] mb-4 backdrop-blur-md">
            <Cookie className="w-3.5 h-3.5" />
            <span>Browser Governance</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-editorial font-normal tracking-tight text-[#141311] mb-4">
            Cookie Policy
          </h1>
          <p className="text-base text-[#57534E] max-w-2xl mx-auto leading-relaxed">
            How Emperor Nexus uses essential cookies, authentication tokens, and performance telemetry.
          </p>
        </div>
      </section>

      {/* Main Content Card */}
      <section className="py-16 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="p-8 sm:p-14 rounded-3xl bg-white border border-[#E6E0D6] shadow-soft-card mb-16">
          <div className="flex items-center justify-between pb-6 mb-6 border-b border-slate-100 text-xs text-slate-500">
            <span>Platform: Emperor Nexus Cloud</span>
            <span>Last Updated: November 2026</span>
          </div>

          <div className="prose prose-slate max-w-none text-xs sm:text-sm text-slate-700 leading-relaxed space-y-6">
            <p>
              This Cookie Policy explains how Emperor Smart Solutions uses cookies and similar tracking technologies when you visit the Emperor Nexus marketing website and web platform.
            </p>

            <h2 className="text-lg font-bold text-[#141311] mt-6 mb-2">1. Essential Security & Session Cookies</h2>
            <p>
              These cookies are strictly necessary to keep you signed in securely, protect account forms, and maintain reliable platform routing. They cannot be disabled.
            </p>

            <h2 className="text-lg font-bold text-[#141311] mt-6 mb-2">2. Performance & Analytics Cookies</h2>
            <p>
              With your consent, we collect aggregated performance diagnostics to monitor page load speed, voice call quality, and usability improvements.
            </p>

            <h2 className="text-lg font-bold text-[#141311] mt-6 mb-2">3. Managing Your Preferences</h2>
            <p>
              You can configure your browser to refuse non-essential cookies. For detailed instructions, refer to your browser&apos;s privacy settings or contact{' '}
              <a href="mailto:privacy@talknex.com" className="text-[#D94E28] font-semibold underline">
                privacy@talknex.com
              </a>.
            </p>
          </div>
        </div>

        <CtaBanner />
      </section>
    </div>
  );
}
