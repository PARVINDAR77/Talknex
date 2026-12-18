'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Check, ArrowRight, FileText } from 'lucide-react';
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

  const visiblePlans = initialPlans
    .filter((p) => p.monthlyPriceInr > 0 && p.isActive !== false)
    .slice(0, 4);
  const enterprisePlan = initialPlans.find(
    (p) => p.slug === 'enterprise' || p.monthlyPriceInr === 0
  );

  if (visiblePlans.length === 0) {
    return (
      <section id="pricing" className="scroll-mt-24 py-20 sm:py-24 bg-white border-b border-[#E4DFD5]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#736E66] mb-3">
            Transparent Pricing
          </p>
          <h2 className="font-editorial text-4xl sm:text-5xl text-[#141311] leading-[1.06] mb-4">
            Plans are being updated.
          </h2>
          <p className="text-sm text-[#4B4742] mb-6">
            Contact our team for current workspace plans and custom volume pricing.
          </p>
          <Link
            href="/contact"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#111114] text-white text-sm font-semibold"
          >
            <span>Talk to Sales</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section id="pricing" className="scroll-mt-24 py-20 sm:py-28 bg-white border-b border-[#E4DFD5]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div className="max-w-2xl space-y-3">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#736E66]">
              Transparent Pricing
            </p>
            <h2 className="font-editorial text-4xl sm:text-5xl text-[#141311] leading-[1.04]">
              Simple plans built to scale{' '}
              <span className="italic text-[#6D28D9]">with every call &amp; chat.</span>
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href="/brand/emperornexus-plan-brochure.pdf"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FAF9F6] border border-[#DFD9CE] hover:border-[#141311] text-xs font-semibold text-[#141311] transition-colors"
            >
              <FileText className="w-3.5 h-3.5 text-[#6D28D9]" />
              <span>Plan Brochure PDF</span>
            </a>

            <div
              role="tablist"
              aria-label="Billing cycle"
              className="inline-flex items-center p-1 rounded-full bg-[#F5F4F0] border border-[#E4DFD5] w-fit"
            >
              {[
                { id: 'monthly' as const, label: 'Monthly' },
                { id: 'yearly' as const, label: 'Annual (Save 20%)' }
              ].map((opt) => {
                const active = billingCycle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setBillingCycle(opt.id)}
                    className={`relative px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                      active ? 'text-white' : 'text-[#4B4742] hover:text-[#141311]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="pricing-billing-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="absolute inset-0 rounded-full bg-[#111114]"
                      />
                    )}
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}
            </div>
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
                    `${plan.voiceAgentsLimit} AI Voice & Chat Agents`
                  ];

            return (
              <div
                key={plan.id || plan.slug}
                className={`rounded-[24px] p-6 flex flex-col justify-between border transition-all duration-200 hover:-translate-y-0.5 ${
                  isFeatured
                    ? 'bg-[#111114] text-white border-[#111114] shadow-[0_28px_64px_-28px_rgba(20,19,17,0.48)]'
                    : 'bg-[#FAF9F6] text-[#141311] border-[#E4DFD5] hover:border-[#BDB5A6]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <h3 className="text-lg font-bold">{plan.name}</h3>
                    {isFeatured && (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#6D28D9] text-white text-[10px] font-bold uppercase tracking-wider">
                        Most Popular
                      </span>
                    )}
                  </div>

                  <p
                    className={`text-xs leading-relaxed min-h-[36px] ${
                      isFeatured ? 'text-[#B8B4AC]' : 'text-[#5E5952]'
                    }`}
                  >
                    {plan.tagline}
                  </p>

                  <div
                    className={`my-6 pb-6 border-b ${
                      isFeatured ? 'border-white/10' : 'border-[#E4DFD5]'
                    }`}
                  >
                    <div className="flex items-baseline gap-1 tabular-nums">
                      <span className="font-editorial text-[44px] leading-none">
                        ₹{formatInr(displayMonthly)}
                      </span>
                      <span
                        className={`text-xs ${
                          isFeatured ? 'text-[#A8A49B]' : 'text-[#736E66]'
                        }`}
                      >
                        / month
                      </span>
                    </div>
                    <div
                      className={`text-[11px] mt-1.5 font-mono tabular-nums ${
                        isFeatured ? 'text-[#B8B4AC]' : 'text-[#736E66]'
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
                            isFeatured ? 'text-[#C4A5FF]' : 'text-[#0F766E]'
                          }`}
                        />
                        <span className={isFeatured ? 'text-[#DDD9D0]' : 'text-[#4B4742]'}>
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
                      ? 'bg-white hover:bg-[#ECE8DF] text-[#141311]'
                      : 'bg-[#111114] hover:bg-[#6D28D9] text-white'
                  }`}
                >
                  <span>{plan.ctaText || 'Get Started'}</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                </Link>
              </div>
            );
          })}
        </div>

        {enterprisePlan && (
          <div className="mt-8 p-6 sm:p-7 rounded-2xl bg-[#F5F4F0] border border-[#E4DFD5] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-base font-bold text-[#141311]">{enterprisePlan.name}</div>
              <p className="text-xs sm:text-sm text-[#4B4742] mt-0.5">{enterprisePlan.tagline}</p>
            </div>
            <Link
              href={enterprisePlan.ctaHref || '/contact?subject=Enterprise+Volume'}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-xs font-semibold text-white shrink-0 w-fit transition-colors"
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
