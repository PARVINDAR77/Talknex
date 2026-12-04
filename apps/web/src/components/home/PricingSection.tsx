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

const DEFAULT_PLANS: PricingPlanModel[] = [
  {
    id: '1',
    slug: 'starter',
    name: 'Starter',
    monthlyPriceInr: 2999,
    yearlyPriceInr: 28790,
    callMinutesIncluded: 750,
    voiceAgentsLimit: 2,
    isPopular: false,
    ctaText: 'Start Starter',
    ctaHref: '/register?plan=starter',
    displayOrder: 1,
    isActive: true,
    tagline: 'For small teams automating follow-up calls.',
    features: [
      { id: '1', planId: '1', featureId: 'f1', isIncluded: true, valueText: '750 calling minutes / month' },
      { id: '2', planId: '1', featureId: 'f2', isIncluded: true, valueText: '2 AI Voice Agents' },
      { id: '3', planId: '1', featureId: 'f3', isIncluded: true, valueText: 'Inbound & Outbound Campaigns' },
      { id: '4', planId: '1', featureId: 'f4', isIncluded: true, valueText: 'Recordings & Full Transcripts' }
    ]
  },
  {
    id: '2',
    slug: 'growth',
    name: 'Growth',
    monthlyPriceInr: 7999,
    yearlyPriceInr: 76790,
    callMinutesIncluded: 2500,
    voiceAgentsLimit: 5,
    isPopular: true,
    ctaText: 'Start Free Trial',
    ctaHref: '/register?plan=growth',
    displayOrder: 2,
    isActive: true,
    tagline: 'Most popular for sales & lead qualification teams.',
    features: [
      { id: '5', planId: '2', featureId: 'f1', isIncluded: true, valueText: '2,500 calling minutes / month' },
      { id: '6', planId: '2', featureId: 'f2', isIncluded: true, valueText: '5 AI Voice Agents' },
      { id: '7', planId: '2', featureId: 'f3', isIncluded: true, valueText: 'Phone + WhatsApp Calling' },
      { id: '8', planId: '2', featureId: 'f4', isIncluded: true, valueText: 'Hot/Warm/Cold Lead Scoring & CRM Sync' },
      { id: '9', planId: '2', featureId: 'f5', isIncluded: true, valueText: 'Document & Website Knowledge Training' }
    ]
  },
  {
    id: '3',
    slug: 'business',
    name: 'Business',
    monthlyPriceInr: 19999,
    yearlyPriceInr: 191990,
    callMinutesIncluded: 7500,
    voiceAgentsLimit: 15,
    isPopular: false,
    ctaText: 'Choose Business',
    ctaHref: '/register?plan=business',
    displayOrder: 3,
    isActive: true,
    tagline: 'High-volume outreach with live human handoff.',
    features: [
      { id: '10', planId: '3', featureId: 'f1', isIncluded: true, valueText: '7,500 calling minutes / month' },
      { id: '11', planId: '3', featureId: 'f2', isIncluded: true, valueText: '15 AI Voice Agents' },
      { id: '12', planId: '3', featureId: 'f3', isIncluded: true, valueText: 'Live Human Call Transfer' },
      { id: '13', planId: '3', featureId: 'f4', isIncluded: true, valueText: 'Priority Calling Concurrency' },
      { id: '14', planId: '3', featureId: 'f5', isIncluded: true, valueText: 'Custom CRM & Calendar Sync' }
    ]
  },
  {
    id: '4',
    slug: 'scale',
    name: 'Scale',
    monthlyPriceInr: 49999,
    yearlyPriceInr: 479990,
    callMinutesIncluded: 22000,
    voiceAgentsLimit: 50,
    isPopular: false,
    ctaText: 'Choose Scale',
    ctaHref: '/register?plan=scale',
    displayOrder: 4,
    isActive: true,
    tagline: 'For agencies and high-throughput call operations.',
    features: [
      { id: '15', planId: '4', featureId: 'f1', isIncluded: true, valueText: '22,000 calling minutes / month' },
      { id: '16', planId: '4', featureId: 'f2', isIncluded: true, valueText: 'Unlimited Voice Agents' },
      { id: '17', planId: '4', featureId: 'f3', isIncluded: true, valueText: 'Dedicated Calling Channels' },
      { id: '18', planId: '4', featureId: 'f4', isIncluded: true, valueText: 'Multi-Workspace Team Access' },
      { id: '19', planId: '4', featureId: 'f5', isIncluded: true, valueText: 'Dedicated Onboarding Specialist' }
    ]
  }
];

export function PricingSection({ initialPlans }: PricingSectionProps = {}) {
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');

  const rawPlans = initialPlans && initialPlans.length > 0 ? initialPlans : DEFAULT_PLANS;
  const visiblePlans = rawPlans.filter((p) => p.monthlyPriceInr > 0).slice(0, 4);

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

          {/* Monthly / Yearly Toggle */}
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
              <span className="px-1.5 py-0.5 rounded-full bg-[#FDF0EC] text-[#BF3F1D] text-[10px] font-bold">
                Save 20%
              </span>
            </button>
          </div>
        </div>

        {/* Full-Width Spacious 4-Tier Editorial Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {visiblePlans.map((plan) => {
            const isFeatured = plan.isPopular || plan.slug === 'growth';
            const displayMonthly =
              billingCycle === 'yearly'
                ? Math.round((plan.yearlyPriceInr || plan.monthlyPriceInr * 12 * 0.8) / 12)
                : plan.monthlyPriceInr;

            const featureTexts =
              plan.features && plan.features.length > 0
                ? plan.features.map((f) => f.valueText || '').filter(Boolean)
                : [
                    `${plan.callMinutesIncluded.toLocaleString('en-IN')} calling minutes / month`,
                    `${plan.voiceAgentsLimit} AI Voice Agents`,
                    'Phone & WhatsApp Calling',
                    'Recordings & Transcripts'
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
                      {plan.callMinutesIncluded.toLocaleString('en-IN')} mins included
                    </div>
                  </div>

                  <ul className="space-y-3 text-xs">
                    {featureTexts.map((text, idx) => (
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

        {/* Calm Enterprise Callout Row */}
        <div className="mt-8 p-6 rounded-2xl bg-[#F3EFE8] border border-[#E6E0D6] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-sm font-bold text-[#141311]">
              Running 50,000 to 1,00,000+ calls a day?
            </div>
            <p className="text-xs sm:text-sm text-[#57534E] mt-0.5">
              Enterprise plans include dedicated calling channels, custom voice cloning, and guaranteed uptime commitments.
            </p>
          </div>
          <Link
            href="/contact?subject=Enterprise+Volume"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white hover:bg-[#FAF8F5] border border-[#E6E0D6] text-xs font-semibold text-[#141311] shrink-0 w-fit transition-colors"
          >
            <span>Talk to Sales</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}
