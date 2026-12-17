import React from 'react';
import Link from 'next/link';
import { Check, ArrowRight } from 'lucide-react';
import { api, findSection } from '../../services/api';
import { PricingSection } from '../../components/home/PricingSection';
import { FaqSection } from '../../components/home/FaqSection';
import { CtaBanner } from '../../components/home/CtaBanner';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Pricing Plans — EmperorNexus',
  description:
    'Simple, predictable monthly and annual plans for EmperorNexus AI voice calls, AI chat, and website script integration.'
};

export default async function PricingPage() {
  const [plans, faqs, homePage] = await Promise.all([
    api.getPricingPlans(),
    api.getFaqs(),
    api.getPageBySlug('home')
  ]);
  const ctaSection = findSection(homePage, 'cta');

  return (
    <div className="bg-[#F5F4F0] min-h-screen text-[#141311]">
      <section className="pt-32 pb-14 sm:pt-36 sm:pb-16 bg-[#F5F4F0] bg-gallery-grid border-b border-[#E4DFD5]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-5">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#736E66]">
            Transparent Plans · Zero Hidden Fees
          </p>
          <h1 className="font-editorial text-5xl sm:text-6xl text-[#141311] leading-[1.03]">
            Predictable pricing that scales{' '}
            <span className="italic text-[#6D28D9]">with every call &amp; chat.</span>
          </h1>
          <p className="text-base text-[#4B4742] max-w-2xl mx-auto leading-relaxed">
            Connect your business documents, launch phone, WhatsApp, and website AI agents, and scale smoothly as your volume grows.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 pt-2 text-xs font-medium text-[#4B4742]">
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-[#0F766E]" />
              Live onboarding walkthrough
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-[#0F766E]" />
              Includes 1-line website embed script
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-[#0F766E]" />
              Switch or pause anytime
            </span>
          </div>
        </div>
      </section>

      <PricingSection initialPlans={plans} />

      <section className="py-12 bg-[#F5F4F0] border-b border-[#E4DFD5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="p-7 sm:p-8 rounded-2xl bg-white border border-[#E4DFD5] flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div>
              <h2 className="text-lg font-bold text-[#141311]">
                Want to compare every feature side by side?
              </h2>
              <p className="text-sm text-[#4B4742] mt-1">
                Review included calling minutes, WhatsApp calling support, website embed options, and integrations across all active tiers.
              </p>
            </div>
            <Link
              href="/pricing/compare"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white text-xs font-semibold shrink-0 w-fit transition-colors"
            >
              <span>Compare All Features</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </section>

      <FaqSection initialFaqs={faqs} />
      <CtaBanner section={ctaSection} />
    </div>
  );
}
