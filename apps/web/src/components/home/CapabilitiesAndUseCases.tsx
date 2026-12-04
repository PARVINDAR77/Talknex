'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Check } from 'lucide-react';

interface Playbook {
  slug: string;
  name: string;
  headline: string;
  problem: string;
  solution: string;
  metric: string;
  metricLabel: string;
  outcomes: string[];
  sample: { speaker: string; line: string }[];
}

const PLAYBOOKS: Playbook[] = [
  {
    slug: 'real-estate',
    name: 'Real Estate',
    headline: 'Call portal inquiries in 15 seconds and book confirmed site visits.',
    problem: 'Four out of five property buyers lose interest when sales teams call back hours later.',
    solution:
      'TalkNex dials every MagicBricks, 99acres, or Meta Ad inquiry immediately, verifies budget, BHK preference, and possession timeline, then sends the brochure and Google Maps pin on WhatsApp.',
    metric: '3.2×',
    metricLabel: 'more qualified site visits booked',
    outcomes: [
      'Verifies budget, preferred tower, and loan readiness automatically',
      'Locks site-visit calendar slots with your relationship managers',
      'Transfers high-intent buyers live to your senior sales desk'
    ],
    sample: [
      { speaker: 'Buyer', line: '2 BHK ya 3 BHK ke rate aur possession kab hai?' },
      { speaker: 'TalkNex', line: '3 BHK 72 lakh se start hota hai aur December mein possession hai. Kya Saturday 3 PM site visit book kar dein?' }
    ]
  },
  {
    slug: 'ecommerce',
    name: 'E-commerce COD',
    headline: 'Verify Cash-on-Delivery orders before shipping and slash RTO losses.',
    problem: 'Unverified COD orders and fake addresses wipe out up to 30% of D2C shipping margins.',
    solution:
      'Every new COD checkout triggers a friendly 20-second confirmation call in the shopper’s language to confirm delivery intent, pin code, and time slot before your warehouse packs the box.',
    metric: '38%',
    metricLabel: 'reduction in Return-to-Origin freight',
    outcomes: [
      'Confirms buyer intent and full address within minutes of checkout',
      'Offers instant UPI prepaid discount link on WhatsApp',
      'Tags confirmed or cancelled orders directly inside Shopify & WooCommerce'
    ],
    sample: [
      { speaker: 'TalkNex', line: 'Namaste! Aapka ₹1,899 ka Cash on Delivery order confirm karna tha. Kya hum aaj dispatch kar dein?' },
      { speaker: 'Shopper', line: 'Haan dispatch kar dijiye, shaam ko delivery best rahegi.' }
    ]
  },
  {
    slug: 'healthcare',
    name: 'Healthcare',
    headline: 'Fill clinic calendars and cut patient no-shows without overloading reception.',
    problem: 'Front desks miss calls during peak OPD hours while 25% of booked patients forget follow-ups.',
    solution:
      'TalkNex answers clinic phone lines 24/7, checks doctor availability, confirms appointments, and runs polite morning reminder calls with WhatsApp clinic directions.',
    metric: '45%',
    metricLabel: 'fewer missed patient appointments',
    outcomes: [
      'Zero hold time for incoming patient booking and lab report queries',
      'Reschedules cancelled slots automatically so doctor hours stay full',
      'Warm, calm regional speech in Hindi, Gujarati, Marathi, and English'
    ],
    sample: [
      { speaker: 'Patient', line: 'Dr. Sharma ke paas kal subah ka slot mil sakta hai kya?' },
      { speaker: 'TalkNex', line: 'Kal subah 10:30 aur 11:45 khali hai. Kaunsa time aapke liye convenient rahega?' }
    ]
  },
  {
    slug: 'education',
    name: 'Education',
    headline: 'Counsel every admissions inquiry during peak intake season — zero wait.',
    problem: 'Admission counselors cannot return thousands of student inquiries fast enough during peak months.',
    solution:
      'TalkNex explains eligibility, syllabus, fees, and EMI plans naturally over phone and WhatsApp, qualifying serious applicants and booking counselor sessions.',
    metric: '42%',
    metricLabel: 'higher inquiry-to-counseling conversion',
    outcomes: [
      'Answers course, placement, and scholarship FAQs from your official brochure',
      'Dispatches syllabus PDFs and admission links on WhatsApp immediately',
      'Routes ready applicants straight to senior academic advisors'
    ],
    sample: [
      { speaker: 'Student', line: 'Data Science program ki eligibility aur EMI options kya hain?' },
      { speaker: 'TalkNex', line: 'Graduation mein 60% required hai aur zero-cost EMI available hai. Kya main counselor call schedule kar doon?' }
    ]
  },
  {
    slug: 'automotive',
    name: 'Automotive',
    headline: 'Book showroom test drives and automate periodic service reminders.',
    problem: 'Car buyers compare three dealerships at once — the first showroom to respond wins the test drive.',
    solution:
      'TalkNex calls digital showroom leads within seconds, confirms preferred variant and home/showroom test-drive time, and runs timely 6-month service reminders.',
    metric: '3.4×',
    metricLabel: 'increase in completed test drives',
    outcomes: [
      'Captures variant, fuel type, exchange vehicle, and showroom preference',
      'Automates insurance renewal and service pickup reminders',
      'Syncs directly with dealership CRM and sales manager calendars'
    ],
    sample: [
      { speaker: 'Buyer', line: 'Weekend par electric SUV ka test drive mil sakta hai?' },
      { speaker: 'TalkNex', line: 'Saturday 11:30 AM showroom ya home test drive available hai — aap kya prefer karenge?' }
    ]
  }
];

export function CapabilitiesAndUseCases() {
  const [selectedSlug, setSelectedSlug] = useState<string>(PLAYBOOKS[0].slug);
  const active = PLAYBOOKS.find((p) => p.slug === selectedSlug) || PLAYBOOKS[0];

  return (
    <section className="py-20 sm:py-24 bg-white border-b border-[#E6E0D6]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10 sm:mb-12">
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D94E28] mb-3">
              Industry Playbooks
            </p>
            <h2 className="font-editorial text-3xl sm:text-5xl text-[#141311] leading-[1.08]">
              Trained on your business rules,{' '}
              <span className="italic">built for Indian teams</span>.
            </h2>
          </div>

          <Link
            href="/use-cases"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#141311] hover:text-[#D94E28] transition-colors shrink-0"
          >
            <span>Explore all industries</span>
            <ArrowUpRight className="w-4 h-4" />
          </Link>
        </div>

        {/* Clean Hairline Selector Pills — Horizontal Scroll on Mobile */}
        <div
          role="tablist"
          aria-label="Select industry playbook"
          className="flex flex-nowrap sm:flex-wrap gap-2 pb-6 sm:pb-8 border-b border-[#E6E0D6] overflow-x-auto no-scrollbar -mx-1 px-1"
        >
          {PLAYBOOKS.map((item) => {
            const isSelected = item.slug === active.slug;
            return (
              <button
                key={item.slug}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedSlug(item.slug)}
                className={`px-4 py-2 rounded-full text-sm font-semibold transition-all duration-200 active:scale-[0.98] shrink-0 cursor-pointer ${
                  isSelected
                    ? 'bg-[#141311] text-[#FAF8F5] shadow-sm'
                    : 'bg-[#FAF8F5] text-[#57534E] border border-[#E6E0D6] hover:border-[#CFC7BA] hover:text-[#141311]'
                }`}
              >
                {item.name}
              </button>
            );
          })}
        </div>

        {/* Active Playbook Editorial Detail */}
        <div
          key={active.slug}
          role="tabpanel"
          className="pt-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start animate-editorial-in"
        >
          <div className="lg:col-span-7 space-y-6">
            <h3 className="font-editorial text-2xl sm:text-4xl text-[#141311] leading-tight">
              {active.headline}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm">
              <div className="p-4 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6]">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#78716C] mb-1.5">
                  The Bottleneck
                </div>
                <p className="text-[#57534E] leading-relaxed">{active.problem}</p>
              </div>
              <div className="p-4 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6]">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#D94E28] mb-1.5">
                  How TalkNex Solves It
                </div>
                <p className="text-[#141311] leading-relaxed">{active.solution}</p>
              </div>
            </div>

            <ul className="space-y-2.5 pt-1">
              {active.outcomes.map((outcome) => (
                <li key={outcome} className="flex items-start gap-2.5 text-sm text-[#3D3A35]">
                  <span className="w-5 h-5 rounded-full bg-[#ECFDF3] text-[#166534] flex items-center justify-center shrink-0 mt-0.5">
                    <Check className="w-3 h-3" />
                  </span>
                  <span>{outcome}</span>
                </li>
              ))}
            </ul>

            <div className="pt-2">
              <Link
                href={`/use-cases/${active.slug}`}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#D94E28] hover:text-[#BF3F1D] transition-colors"
              >
                <span>Read the {active.name} playbook</span>
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          {/* Right Outcome Card + Sample Exchange */}
          <div className="lg:col-span-5 bg-[#FAF8F5] border border-[#E6E0D6] rounded-2xl p-6 space-y-6">
            <div className="pb-5 border-b border-[#E6E0D6]">
              <div className="font-editorial text-5xl text-[#141311] tabular-nums">
                {active.metric}
              </div>
              <div className="text-sm text-[#57534E] mt-1">{active.metricLabel}</div>
            </div>

            <div className="space-y-3">
              <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#78716C]">
                Sample Call Exchange
              </div>
              {active.sample.map((turn, idx) => (
                <div
                  key={idx}
                  className={`p-3.5 rounded-xl text-sm leading-relaxed ${
                    turn.speaker === 'TalkNex'
                      ? 'bg-white border border-[#E6E0D6] text-[#141311]'
                      : 'bg-[#ECE6DC] text-[#141311]'
                  }`}
                >
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#78716C] mb-1">
                    {turn.speaker}
                  </div>
                  <p>{turn.line}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
