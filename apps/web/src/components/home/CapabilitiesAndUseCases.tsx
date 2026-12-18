'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Check } from 'lucide-react';
import type { UseCaseModel } from '@talknex/shared';

interface CapabilitiesAndUseCasesProps {
  useCases?: UseCaseModel[];
}

export function CapabilitiesAndUseCases({ useCases = [] }: CapabilitiesAndUseCasesProps) {
  const [selectedSlug, setSelectedSlug] = useState<string>(useCases[0]?.slug || '');

  if (useCases.length === 0) {
    return null;
  }

  const active = useCases.find((u) => u.slug === selectedSlug) || useCases[0];
  const benefits = Array.isArray(active.benefits) ? active.benefits : [];
  const dialogue = Array.isArray(active.sampleDialogue) ? active.sampleDialogue.slice(0, 3) : [];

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
            <span>Explore all {useCases.length} industries</span>
            <ArrowUpRight className="w-4 h-4" />
          </Link>
        </div>

        {/* Clean Hairline Selector Pills — Driven by Live UseCase DB Rows */}
        <div
          role="tablist"
          aria-label="Select industry playbook"
          className="flex flex-nowrap sm:flex-wrap gap-2 pb-6 sm:pb-8 border-b border-[#E6E0D6] overflow-x-auto no-scrollbar -mx-1 px-1"
        >
          {useCases.map((item) => {
            const isSelected = item.slug === active.slug;
            return (
              <button
                key={item.id || item.slug}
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
                {item.industry}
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
              {active.title}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm">
              <div className="p-4 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6]">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#78716C] mb-1.5">
                  The Bottleneck
                </div>
                <p className="text-[#57534E] leading-relaxed">{active.problemStatement}</p>
              </div>
              <div className="p-4 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6]">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#D94E28] mb-1.5">
                  How Emperor Nexus Solves It
                </div>
                <p className="text-[#141311] leading-relaxed">{active.solutionOverview}</p>
              </div>
            </div>

            {benefits.length > 0 && (
              <ul className="space-y-2.5 pt-1">
                {benefits.map((outcome, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-sm text-[#3D3A35]">
                    <span className="w-5 h-5 rounded-full bg-[#ECFDF3] text-[#166534] flex items-center justify-center shrink-0 mt-0.5">
                      <Check className="w-3 h-3" />
                    </span>
                    <span>{String(outcome)}</span>
                  </li>
                ))}
              </ul>
            )}

            <div className="pt-2">
              <Link
                href={`/use-cases/${active.slug}`}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#D94E28] hover:text-[#BF3F1D] transition-colors"
              >
                <span>Read the {active.industry} playbook</span>
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          {/* Right Live Playbook Sample Exchange */}
          <div className="lg:col-span-5 bg-[#FAF8F5] border border-[#E6E0D6] rounded-2xl p-6 space-y-5">
            <div className="pb-4 border-b border-[#E6E0D6] flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#D94E28]">
                  {active.industry}
                </div>
                <div className="text-sm font-semibold text-[#141311] mt-0.5">
                  Configured Playbook Script
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-white border border-[#E6E0D6] text-[11px] font-mono text-[#57534E]">
                {dialogue.length} turns
              </span>
            </div>

            <div className="space-y-3">
              {dialogue.map((turn: any, idx: number) => {
                const isAgent =
                  String(turn.speaker || '').toLowerCase().includes('ai') ||
                  String(turn.speaker || '').toLowerCase().includes('talknex') ||
                  String(turn.speaker || '').toLowerCase().includes('agent');
                return (
                  <div
                    key={idx}
                    className={`p-3.5 rounded-xl text-sm leading-relaxed ${
                      isAgent
                        ? 'bg-white border border-[#E6E0D6] text-[#141311]'
                        : 'bg-[#ECE6DC] text-[#141311]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#78716C] mb-1">
                      <span>{turn.speaker}</span>
                      {turn.language ? <span>{turn.language}</span> : null}
                    </div>
                    <p>{turn.text}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
