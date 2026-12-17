import React from 'react';
import { Cookie } from 'lucide-react';
import { CtaBanner } from '../../components/home/CtaBanner';

export const metadata = {
  title: 'Cookie Policy — EmperorNexus',
  description: 'How EmperorNexus uses essential cookies and consent preferences to keep your workspace secure and reliable.'
};

export default function CookiePolicyPage() {
  return (
    <div className="bg-[#F5F4F0] text-[#141311] min-h-screen">
      <section className="relative pt-36 pb-20 bg-[#F5F4F0] border-b border-[#E4DFD5]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#6D28D9]/25 text-xs font-semibold text-[#6D28D9] mb-4">
            <Cookie className="w-3.5 h-3.5" />
            <span>Browser Governance</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-editorial font-bold tracking-tight text-[#141311] mb-4">
            Cookie Policy
          </h1>
          <p className="text-base text-[#4B4742] max-w-2xl mx-auto leading-relaxed">
            How EmperorNexus uses essential cookies and optional analytics preferences.
          </p>
        </div>
      </section>

      <section className="py-16 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="p-8 sm:p-14 rounded-3xl bg-white border border-[#E4DFD5] mb-16">
          <div className="flex items-center justify-between pb-6 mb-6 border-b border-[#E4DFD5] text-xs text-[#736E66]">
            <span>Platform: EmperorNexus (emperornexus.com)</span>
            <span>Last Updated: December 2026</span>
          </div>

          <div className="max-w-none text-xs sm:text-sm text-[#4B4742] leading-relaxed space-y-6">
            <p>
              This Cookie Policy explains how EmperorNexus uses cookies and similar browser preferences when you visit emperornexus.com or use your EmperorNexus workspace.
            </p>

            <h2 className="text-lg font-bold text-[#141311] mt-6 mb-2">1. Essential Security &amp; Session Cookies</h2>
            <p>
              These cookies are strictly necessary to keep you signed in securely, protect account forms, and maintain reliable platform routing. They remain active so core workspace features work properly.
            </p>

            <h2 className="text-lg font-bold text-[#141311] mt-6 mb-2">2. Performance &amp; Analytics Cookies</h2>
            <p>
              With your consent, we collect aggregated performance diagnostics to monitor page load speed, voice call clarity, and usability improvements.
            </p>

            <h2 className="text-lg font-bold text-[#141311] mt-6 mb-2">3. Managing Your Preferences</h2>
            <p>
              You can manage cookie choices anytime from our consent banner or configure your browser settings. For privacy questions, contact{' '}
              <a href="mailto:privacy@emperornexus.com" className="text-[#6D28D9] font-semibold underline">
                privacy@emperornexus.com
              </a>.
            </p>
          </div>
        </div>

        <CtaBanner />
      </section>
    </div>
  );
}
