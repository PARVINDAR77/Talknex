'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Check, ArrowRight } from 'lucide-react';
import type { PricingPlanModel } from '@talknex/shared';

interface PricingSectionProps {
  initialPlans?: PricingPlanModel[];
  compact?: boolean;
}

function formatInr(num: number): string {
  const str = Math.round(num).toString();
  if (str.length <= 3) return str;
  const last3 = str.slice(-3);
  const remaining = str.slice(0, -3);
  return `${remaining.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${last3}`;
}

export function PricingSection({ initialPlans = [] }: PricingSectionProps = {}) {
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');

  const visiblePlans = initialPlans.filter((p) => p.monthlyPriceInr > 0 && p.isActive !== false).slice(0, 4);
  const enterprisePlan = initialPlans.find((p) => p.slug === 'enterprise' || p.monthlyPriceInr === 0);

  if (visiblePlans.length === 0) {
    return (
      <section id="pricing" className="scroll-mt-24 py-20 sm:py-24 bg-white border-b border-[#E6E0D6]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D94E28] mb-3">
            Transparent Pricing
          </p>
          <h2 className="font-editorial text-3xl sm:text-5xl text-[#141311] leading-[1.08] mb-4">
            Plans are being updated.
          </h2>
          <p className="text-sm text-[#57534E] mb-6">
            Contact our team for current workspace plans and custom volume pricing.
          </p>
          <Link
            href="/contact"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#141311] text-[#FAF8F5] text-sm font-semibold"
          >
            <span>Talk to Sales</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section id="pricing" className="scroll-mt-24 py-20 sm:py-24 bg-white border-b border-[#E6E0D6]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D94E28] mb-3">
              Transparent Pricing
            </p>
            <h2 className="font-editorial text-3xl sm:text-5xl text-[#141311] leading-[1.08]">
              Simple plans built to scale{' '}
              <span className="italic">with your call volume</span>.
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Billing cycle"
            className="inline-flex items-center p-1 rounded-full bg-[#F3EFE8] border border-[#E6E0D6] w-fit"
          >
            <button
              type="button"
              role="tab"
              aria-selected={billingCycle === 'monthly'}
              onClick={() => setBillingCycle('monthly')}
              className={`px-4 py-2 rounded-full text-xs font-semibold transition-all duration-200 cursor-pointer ${
                billingCycle === 'monthly'
                  ? 'bg-[#141311] text-[#FAF8F5] shadow-sm'
                  : 'text-[#57534E] hover:text-[#141311]'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={billingCycle === 'yearly'}
              onClick={() => setBillingCycle('yearly')}
              className={`px-4 py-2 rounded-full text-xs font-semibold transition-all duration-200 cursor-pointer inline-flex items-center gap-1.5 ${
                billingCycle === 'yearly'
                  ? 'bg-[#141311] text-[#FAF8F5] shadow-sm'
                  : 'text-[#57534E] hover:text-[#141311]'
              }`}
            >
              <span>Annual</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {visiblePlans.map((plan) => {
            const isFeatured = Boolean(plan.isPopular);
            const displayMonthly =
              billingCycle === 'yearly' && plan.yearlyPriceInr > 0
                ? Math.round(plan.yearlyPriceInr / 12)
                : plan.monthlyPriceInr;

            const featureTexts = (plan.features || [])
              .filter((f) => f.isIncluded)
              .slice(0, 6)
              .map((f) => {
                const featName = (f as any).feature?.name || '';
                if (f.valueText && featName) return `${featName}: ${f.valueText}`;
                return f.valueText || featName;
              })
              .filter(Boolean);

            const displayFeatures =
              featureTexts.length > 0
                ? featureTexts
                : [
                    `${plan.callMinutesIncluded.toLocaleString('en-IN')} calling minutes / month`,
                    `${plan.voiceAgentsLimit} AI Voice Agents`
                  ];

            return (
              <div
                key={plan.id || plan.slug}
                className={`rounded-2xl p-6 flex flex-col justify-between border transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 ${
                  isFeatured
                    ? 'bg-[#141311] text-[#FAF8F5] border-[#141311] shadow-paper-lg'
                    : 'bg-[#FAF8F5] text-[#141311] border-[#E6E0D6] hover:border-[#CFC7BA] hover:shadow-paper'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <h3 className="text-lg font-bold">{plan.name}</h3>
                    {isFeatured && (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#D94E28] text-white text-[10px] font-bold uppercase tracking-wider">
                        Most Popular
                      </span>
                    )}
                  </div>

                  <p
                    className={`text-xs leading-relaxed min-h-[36px] ${
                      isFeatured ? 'text-[#CFC7BA]' : 'text-[#57534E]'
                    }`}
                  >
                    {plan.tagline}
                  </p>

                  <div className="my-6 pb-6 border-b border-current/10">
                    <div
                      key={`${plan.slug}-${billingCycle}`}
                      className="flex items-baseline gap-1 tabular-nums animate-editorial-in"
                    >
                      <span className="font-editorial text-4xl sm:text-[42px] leading-none">
                        ₹{formatInr(displayMonthly)}
                      </span>
                      <span
                        className={`text-xs ${isFeatured ? 'text-[#A8A095]' : 'text-[#78716C]'}`}
                      >
                        / month
                      </span>
                    </div>
                    <div
                      className={`text-[11px] mt-1.5 font-mono tabular-nums ${
                        isFeatured ? 'text-[#A8A095]' : 'text-[#78716C]'
                      }`}
                    >
                      {plan.callMinutesIncluded.toLocaleString('en-IN')} mins · {plan.voiceAgentsLimit} agents
                    </div>
                  </div>

                  <ul className="space-y-3 text-xs">
                    {displayFeatures.map((text, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <Check
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            isFeatured ? 'text-[#D94E28]' : 'text-[#166534]'
                          }`}
                        />
                        <span className={isFeatured ? 'text-[#EAE4D9]' : 'text-[#3D3A35]'}>
                          {text}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href={plan.ctaHref || `/register?plan=${plan.slug}`}
                  className={`group mt-8 w-full py-3 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] ${
                    isFeatured
                      ? 'bg-[#FAF8F5] hover:bg-white text-[#141311]'
                      : 'bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5]'
                  }`}
                >
                  <span>{plan.ctaText || 'Get Started'}</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                </Link>
              </div>
            );
          })}
        </div>

        {/* Dynamic Enterprise Callout Row from DB */}
        {enterprisePlan && (
          <div className="mt-8 p-6 rounded-2xl bg-[#F3EFE8] border border-[#E6E0D6] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-sm font-bold text-[#141311]">{enterprisePlan.name}</div>
              <p className="text-xs sm:text-sm text-[#57534E] mt-0.5">{enterprisePlan.tagline}</p>
            </div>
            <Link
              href={enterprisePlan.ctaHref || '/contact?subject=Enterprise+Volume'}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white hover:bg-[#FAF8F5] border border-[#E6E0D6] text-xs font-semibold text-[#141311] shrink-0 w-fit transition-colors"
            >
              <span>{enterprisePlan.ctaText || 'Talk to Sales'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
