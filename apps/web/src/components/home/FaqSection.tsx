'use client';

import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import type { FaqModel } from '@talknex/shared';

interface FaqSectionProps {
  initialFaqs?: FaqModel[];
}

function cleanText(text: string | null | undefined): string {
  return String(text || '').replace(/talknex/gi, 'EmperorNexus');
}

export function FaqSection({ initialFaqs = [] }: FaqSectionProps = {}) {
  const [openId, setOpenId] = useState<string | null>(initialFaqs[0]?.id || null);

  if (initialFaqs.length === 0) {
    return null;
  }

  return (
    <section id="faq" className="scroll-mt-24 py-20 sm:py-28 bg-[#F5F4F0] border-b border-[#E4DFD5]">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-12">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#736E66] mb-3">
            Frequently Asked Questions
          </p>
          <h2 className="font-editorial text-4xl sm:text-5xl text-[#141311] leading-[1.04]">
            Clear answers before <span className="italic text-[#6D28D9]">you go live.</span>
          </h2>
        </div>

        <div className="divide-y divide-[#DFD9CE] border-y border-[#DFD9CE]">
          {initialFaqs.map((item) => {
            const isOpen = openId === item.id;
            const panelId = `faq-panel-${item.id}`;
            return (
              <div key={item.id} className="py-5">
                <button
                  type="button"
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  className="w-full flex items-center justify-between gap-4 text-left cursor-pointer group"
                >
                  <span
                    className={`text-base sm:text-lg font-semibold transition-colors ${
                      isOpen ? 'text-[#6D28D9]' : 'text-[#141311] group-hover:text-[#6D28D9]'
                    }`}
                  >
                    {cleanText(item.question)}
                  </span>
                  <span
                    className={`w-8 h-8 rounded-full border flex items-center justify-center shrink-0 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isOpen
                        ? 'bg-[#111114] border-[#111114] text-white'
                        : 'bg-white border-[#D6D0C4] text-[#4B4742] group-hover:border-[#141311] group-hover:text-[#141311]'
                    }`}
                  >
                    <Plus
                      className={`w-4 h-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        isOpen ? 'rotate-45' : 'rotate-0'
                      }`}
                    />
                  </span>
                </button>
                <div
                  id={panelId}
                  role="region"
                  aria-hidden={!isOpen}
                  className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div className="overflow-hidden">
                    <p className="pt-3.5 pr-8 text-sm sm:text-[15px] text-[#4B4742] leading-relaxed">
                      {cleanText(item.answer)}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
