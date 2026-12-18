import React from 'react';
import Link from 'next/link';
import { Check, ArrowRight } from 'lucide-react';
import { api, findSection } from '../../services/api';
import { PricingSection } from '../../components/home/PricingSection';
import { FaqSection } from '../../components/home/FaqSection';
import { CtaBanner } from '../../components/home/CtaBanner';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Pricing Plans — Emperor Nexus Voice Calling',
  description:
    'Simple, predictable monthly and annual plans for Emperor Nexus phone and WhatsApp voice agents.'
};

export default async function PricingPage() {
  const [plans, faqs, homePage] = await Promise.all([
    api.getPricingPlans(),
    api.getFaqs(),
    api.getPageBySlug('home')
  ]);
  const ctaSection = findSection(homePage, 'cta');

  return (
    <div className="bg-[#FAF8F5] min-h-screen text-[#141311]">
      <section className="pt-32 pb-14 sm:pt-36 sm:pb-16 bg-[#FAF8F5] border-b border-[#E6E0D6]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D94E28]">
            Transparent Plans · Zero Hidden Fees
          </p>
          <h1 className="font-editorial text-4xl sm:text-6xl text-[#141311] leading-[1.05]">
            Predictable pricing that scales{' '}
            <span className="italic text-[#D94E28]">with every call.</span>
          </h1>
          <p className="text-base text-[#57534E] max-w-2xl mx-auto leading-relaxed">
            Connect your business documents, launch phone and WhatsApp voice agents, and scale smoothly as your call volume grows.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 pt-2 text-xs font-medium text-[#3D3A35]">
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-[#166534]" />
              Live onboarding walkthrough
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-[#166534]" />
              No per-seat platform fees
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 text-[#166534]" />
              Switch or pause anytime
            </span>
          </div>
        </div>
      </section>

      <PricingSection initialPlans={plans} />

      <section className="py-12 bg-[#FAF8F5] border-b border-[#E6E0D6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="p-7 sm:p-8 rounded-2xl bg-white border border-[#E6E0D6] flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div>
              <h2 className="text-lg font-bold text-[#141311]">
                Want to compare every feature side by side?
              </h2>
              <p className="text-sm text-[#57534E] mt-1">
                Review included calling minutes, WhatsApp calling support, live human transfer, and integrations across all active tiers.
              </p>
            </div>
            <Link
              href="/pricing/compare"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] text-xs font-semibold shrink-0 w-fit transition-colors"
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
