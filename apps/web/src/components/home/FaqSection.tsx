'use client';

import React, { useState } from 'react';
import { Plus, Minus } from 'lucide-react';
import type { FaqModel } from '@talknex/shared';

interface FaqSectionProps {
  initialFaqs?: FaqModel[];
}

const DEFAULT_FAQS = [
  {
    id: '1',
    question: 'Which Indian languages does TalkNex speak naturally?',
    answer:
      'TalkNex handles Hindi, Gujarati, Indian English, Hinglish, Marathi, Tamil, Telugu, Kannada, and Bengali — switching smoothly mid-sentence when callers mix languages.'
  },
  {
    id: '2',
    question: 'How do we train the voice agent on our business details?',
    answer:
      'Inside your TalkNex workspace, upload your brochures, pricing PDFs, FAQs, or paste your website URL. Your agent learns your exact offerings and answers customer questions accurately in minutes.'
  },
  {
    id: '3',
    question: 'Can TalkNex handle both normal phone calls and WhatsApp voice calls?',
    answer:
      'Yes. You can dial customers on regular Indian mobile numbers and also connect your official WhatsApp Business number so customers can call you directly on WhatsApp and receive brochures in the same chat.'
  },
  {
    id: '4',
    question: 'What happens when a customer asks to speak with a human?',
    answer:
      'You define the handover triggers — such as high-budget buyers or complex support requests. TalkNex transfers phone calls live to your sales rep or rings your team inside the TalkNex Live Inbox with the full conversation summary.'
  },
  {
    id: '5',
    question: 'Is TalkNex compliant with Indian calling rules and DND registries?',
    answer:
      'Yes. Outbound campaigns respect Indian commercial calling hours (9 AM to 9 PM IST), DND opt-out scrubbing, and official business caller IDs automatically.'
  }
];

export function FaqSection({ initialFaqs }: FaqSectionProps = {}) {
  const items = initialFaqs && initialFaqs.length > 0 ? initialFaqs : DEFAULT_FAQS;
  const [openId, setOpenId] = useState<string | null>(items[0]?.id || null);

  return (
    <section id="faq" className="py-20 sm:py-24 bg-white border-b border-[#E6E0D6]">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-12">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D94E28] mb-3">
            Frequently Asked Questions
          </p>
          <h2 className="font-editorial text-3xl sm:text-5xl text-[#141311] leading-[1.08]">
            Clear answers before{' '}
            <span className="italic">you launch</span>.
          </h2>
        </div>

        <div className="divide-y divide-[#E6E0D6] border-y border-[#E6E0D6]">
          {items.map((item) => {
            const isOpen = openId === item.id;
            return (
              <div key={item.id} className="py-5">
                <button
                  type="button"
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                  aria-expanded={isOpen}
                  className="w-full flex items-center justify-between gap-4 text-left cursor-pointer group"
                >
                  <span className="text-base sm:text-lg font-semibold text-[#141311] group-hover:text-[#D94E28] transition-colors">
                    {item.question}
                  </span>
                  <span className="w-7 h-7 rounded-full border border-[#E6E0D6] flex items-center justify-center text-[#57534E] shrink-0">
                    {isOpen ? <Minus className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                  </span>
                </button>
                {isOpen && (
                  <p className="mt-3.5 pr-8 text-sm sm:text-[15px] text-[#57534E] leading-relaxed">
                    {item.answer}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
