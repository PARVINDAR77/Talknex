'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, TrendingUp } from 'lucide-react';

function formatInr(amount: number): string {
  const rounded = Math.max(0, Math.round(amount));
  const str = rounded.toString();
  if (str.length <= 3) return `₹${str}`;
  const last3 = str.slice(-3);
  const rest = str.slice(0, -3);
  return `₹${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${last3}`;
}

export function RevenueLeakCalculator() {
  const [monthlyInquiries, setMonthlyInquiries] = useState(400);
  const [missedPercent, setMissedPercent] = useState(32);
  const [avgDealValue, setAvgDealValue] = useState(18000);

  const missedLeads = Math.round((monthlyInquiries * missedPercent) / 100);
  // Conservative 12% close rate on captured warm inquiries
  const monthlyRecovered = missedLeads * 0.12 * avgDealValue;
  const yearlyRecovered = monthlyRecovered * 12;
  const threeShiftHumanDeskMonthly = 135000;

  return (
    <section className="py-20 sm:py-28 bg-[#F5F4F0] border-b border-[#E4DFD5]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* Left: Problem -> Agitation Editorial Framing */}
          <div className="lg:col-span-5 space-y-5">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#736E66]">
              02 / Cost of Slow Replies
            </p>
            <h2 className="font-editorial text-4xl sm:text-5xl text-[#141311] leading-[1.03]">
              Every missed after-hours call goes to{' '}
              <span className="italic text-[#6D28D9]">your faster competitor.</span>
            </h2>
            <p className="text-[15.5px] text-[#4B4742] leading-relaxed">
              When a visitor submits a contact form at 9:30 PM or gets voicemail during rush hour,
              78% buy from the first business that answers clearly. Slide your real numbers to see
              what 24/7 AI voice and WhatsApp response recovers.
            </p>

            <div className="pt-3 grid grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-white border border-[#E4DFD5]">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#736E66]">
                  24/7 Human Desk (3 Shifts)
                </p>
                <p className="mt-1.5 font-mono text-xl font-semibold text-[#141311] tabular-nums">
                  {formatInr(threeShiftHumanDeskMonthly)}
                  <span className="text-xs font-normal text-[#736E66]">/mo</span>
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-[#111114] text-white border border-[#111114]">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#B8B4AC]">
                  EmperorNexus Starter
                </p>
                <p className="mt-1.5 font-mono text-xl font-semibold text-white tabular-nums">
                  ₹2,999
                  <span className="text-xs font-normal text-[#B8B4AC]">/mo</span>
                </p>
              </div>
            </div>
          </div>

          {/* Right: Interactive Loss-Aversion Calculator Card */}
          <div className="lg:col-span-7">
            <div className="editorial-card rounded-[28px] p-6 sm:p-9 space-y-7">
              <div className="space-y-6">
                <div>
                  <div className="flex items-center justify-between text-sm mb-2.5">
                    <label htmlFor="roi-inquiries" className="font-semibold text-[#141311]">
                      Monthly website &amp; phone inquiries
                    </label>
                    <span className="font-mono text-sm font-semibold text-[#141311] tabular-nums bg-[#F5F4F0] px-2.5 py-0.5 rounded-md border border-[#E4DFD5]">
                      {monthlyInquiries.toLocaleString('en-IN')} / mo
                    </span>
                  </div>
                  <input
                    id="roi-inquiries"
                    type="range"
                    min={50}
                    max={2500}
                    step={50}
                    value={monthlyInquiries}
                    onChange={(e) => setMonthlyInquiries(Number(e.target.value))}
                    className="w-full editorial-slider"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-sm mb-2.5">
                    <label htmlFor="roi-missed" className="font-semibold text-[#141311]">
                      Inquiries missed or delayed past 5 minutes
                    </label>
                    <span className="font-mono text-sm font-semibold text-[#6D28D9] tabular-nums bg-[#6D28D9]/[0.07] px-2.5 py-0.5 rounded-md border border-[#6D28D9]/20">
                      {missedPercent}% ({missedLeads} leads)
                    </span>
                  </div>
                  <input
                    id="roi-missed"
                    type="range"
                    min={10}
                    max={70}
                    step={2}
                    value={missedPercent}
                    onChange={(e) => setMissedPercent(Number(e.target.value))}
                    className="w-full editorial-slider"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-sm mb-2.5">
                    <label htmlFor="roi-deal" className="font-semibold text-[#141311]">
                      Average customer order or deal value
                    </label>
                    <span className="font-mono text-sm font-semibold text-[#141311] tabular-nums bg-[#F5F4F0] px-2.5 py-0.5 rounded-md border border-[#E4DFD5]">
                      {formatInr(avgDealValue)}
                    </span>
                  </div>
                  <input
                    id="roi-deal"
                    type="range"
                    min={2000}
                    max={150000}
                    step={2000}
                    value={avgDealValue}
                    onChange={(e) => setAvgDealValue(Number(e.target.value))}
                    className="w-full editorial-slider"
                  />
                </div>
              </div>

              {/* Live Output Band */}
              <div className="rounded-2xl bg-[#FAF9F6] border border-[#E4DFD5] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.12em] text-[#0F766E] font-semibold">
                    <TrendingUp className="w-3.5 h-3.5" />
                    <span>Estimated Revenue Recovered (12% Close Rate)</span>
                  </div>
                  <div className="mt-2 flex items-baseline gap-3">
                    <span className="font-editorial text-4xl sm:text-5xl text-[#141311] tabular-nums">
                      {formatInr(monthlyRecovered)}
                    </span>
                    <span className="text-xs font-medium text-[#736E66]">/ month</span>
                  </div>
                  <p className="text-xs text-[#4B4742] mt-1 tabular-nums">
                    That is <strong className="text-[#141311]">{formatInr(yearlyRecovered)}/year</strong>{' '}
                    captured automatically from inquiries your team never has to chase manually.
                  </p>
                </div>

                <Link
                  href="#call-now"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors shrink-0"
                >
                  <span>Test It On Your Phone</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
