'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowUpRight, Check, Mic } from 'lucide-react';
import type { UseCaseModel } from '@talknex/shared';

interface CapabilitiesAndUseCasesProps {
  useCases?: UseCaseModel[];
}

function cleanText(text: string | null | undefined): string {
  return String(text || '').replace(/talknex/gi, 'EmperorNexus');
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
    <section className="py-20 sm:py-28 bg-[#F5F4F0] border-b border-[#E4DFD5]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10 sm:mb-12">
          <div className="max-w-2xl space-y-3">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#736E66]">
              06 / Live Industry Playbooks
            </p>
            <h2 className="font-editorial text-4xl sm:text-5xl text-[#141311] leading-[1.04]">
              Trained on your business rules,{' '}
              <span className="italic text-[#6D28D9]">built for real teams.</span>
            </h2>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              href="/demo-studio"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Test Live Voices</span>
            </Link>
            <Link
              href="/use-cases"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#141311] hover:text-[#6D28D9] transition-colors"
            >
              <span>All {useCases.length} industries</span>
              <ArrowUpRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Select industry playbook"
          className="flex flex-nowrap sm:flex-wrap gap-2 pb-6 sm:pb-8 border-b border-[#E4DFD5] overflow-x-auto no-scrollbar -mx-1 px-1"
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
                className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all duration-200 shrink-0 cursor-pointer ${
                  isSelected
                    ? 'bg-[#111114] text-white shadow-sm'
                    : 'bg-white text-[#4B4742] border border-[#DFD9CE] hover:border-[#141311] hover:text-[#141311]'
                }`}
              >
                {item.industry}
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={active.slug}
            role="tabpanel"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22 }}
            className="pt-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start"
          >
            <div className="lg:col-span-7 space-y-6">
              <h3 className="font-editorial text-3xl sm:text-4xl text-[#141311] leading-tight">
                {cleanText(active.title)}
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="p-5 rounded-2xl bg-white border border-[#E4DFD5]">
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#736E66] mb-2">
                    The Bottleneck
                  </div>
                  <p className="text-[#4B4742] leading-relaxed">{cleanText(active.problemStatement)}</p>
                </div>
                <div className="p-5 rounded-2xl bg-[#FAF9F6] border border-[#6D28D9]/25">
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#6D28D9] mb-2">
                    With EmperorNexus
                  </div>
                  <p className="text-[#141311] leading-relaxed">{cleanText(active.solutionOverview)}</p>
                </div>
              </div>

              {benefits.length > 0 && (
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {benefits.slice(0, 4).map((b: any, i: number) => {
                    const label = typeof b === 'string' ? b : b?.title || b?.label || '';
                    if (!label) return null;
                    return (
                      <li key={i} className="flex items-start gap-2.5 text-sm text-[#141311]">
                        <Check className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />
                        <span>{cleanText(label)}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="lg:col-span-5">
              <div className="editorial-card rounded-[24px] p-6 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#E4DFD5]">
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#736E66] font-semibold">
                    Sample Live Conversation
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0F766E]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#0F766E]" />
                    {active.industry}
                  </span>
                </div>

                {dialogue.length > 0 ? (
                  <div className="space-y-3">
                    {dialogue.map((turn: any, idx: number) => {
                      const isAgent =
                        String(turn.speaker || turn.role || '').toLowerCase().includes('ai') ||
                        String(turn.speaker || turn.role || '').toLowerCase().includes('agent');
                      return (
                        <div
                          key={idx}
                          className={`rounded-2xl p-3.5 text-xs sm:text-[13px] leading-relaxed ${
                            isAgent
                              ? 'bg-[#111114] text-[#F5F4F0]'
                              : 'bg-[#F5F4F0] text-[#141311] border border-[#E4DFD5]'
                          }`}
                        >
                          <div
                            className={`font-mono text-[10px] uppercase tracking-wider mb-1 ${
                              isAgent ? 'text-[#B8B4AC]' : 'text-[#736E66]'
                            }`}
                          >
                            {isAgent ? 'EmperorNexus AI' : 'Customer'}
                          </div>
                          <p>{cleanText(turn.text || turn.message)}</p>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-[#4B4742]">
                    Open Live Voice Studio to speak directly with our trained {active.industry} AI assistant.
                  </p>
                )}

                <Link
                  href="/demo-studio"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-[#F5F4F0] hover:bg-[#111114] hover:text-white border border-[#D6D0C4] text-xs font-semibold text-[#141311] transition-colors"
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Try {active.industry} Live in Browser</span>
                </Link>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}
