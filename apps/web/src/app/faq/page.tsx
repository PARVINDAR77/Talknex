'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  HelpCircle,
  Search,
  ChevronDown,
  ShieldCheck,
  Zap,
  Languages,
  PhoneCall,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  Sliders
} from 'lucide-react';
import { CtaBanner } from '../../components/home/CtaBanner';
import { ScrollReveal } from '../../components/shared/ScrollReveal';

export default function FaqPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const categories = [
    { id: 'all', name: 'All Questions' },
    { id: 'architecture', name: 'Platform & Latency' },
    { id: 'languages', name: 'Indian Languages & Speech' },
    { id: 'telephony', name: 'Telephony & TRAI' },
    { id: 'pricing', name: 'Pricing & Plans' },
    { id: 'security', name: 'Security & DPDP' }
  ];

  const faqs = [
    {
      category: 'architecture',
      question: 'What is TalkNex and how does it replace traditional IVRs?',
      answer:
        'TalkNex is an enterprise AI conversational voice platform engineered by Emperor Smart Solutions. Unlike rigid press-1-for-sales interactive voice response (IVR) systems, TalkNex agents converse naturally in full-duplex human speech. Callers can speak casually, interrupt the agent at any millisecond, and receive instant, context-aware answers grounded in your enterprise knowledge base.'
    },
    {
      category: 'architecture',
      question: 'What is the end-to-end voice latency of a TalkNex agent?',
      answer:
        'TalkNex delivers sub-450ms end-to-end latency across Indian telecommunications networks. Our streaming pipeline processes audio in continuous speech segments: instant voice recognition converts speech in ~120ms, our knowledge engine retrieves your exact business answers in ~150ms, and natural voice synthesis begins playing audio back to the caller before the full sentence is finished.'
    },
    {
      category: 'languages',
      question: 'Does TalkNex support regional Indian languages like Hindi and Gujarati?',
      answer:
        'Yes. TalkNex is purpose-built for the Indian linguistic landscape, supporting Hindi, Gujarati, Marathi, Tamil, Telugu, Kannada, Bengali, and Indian English. Critically, our models excel at conversational code-mixing (Hinglish and Gujlish), recognizing spontaneous language switching in the middle of a sentence without losing conversational context.'
    },
    {
      category: 'languages',
      question: 'Can the AI agent handle conversational interruptions naturally?',
      answer:
        'Yes! TalkNex agents operate in full-duplex mode. When a caller begins speaking while the AI is talking, edge voice activity detection (VAD) instantly halts audio synthesis mid-word and immediately pivots the conversation to listen attentively to the caller’s new inquiry or clarification.'
    },
    {
      category: 'telephony',
      question: 'Can I use my existing business phone numbers or SIP trunks?',
      answer:
        'Absolutely. TalkNex supports Bring-Your-Own-Carrier (BYOC) telephony via SIP trunking. You can connect your existing business numbers from Tata Tele Business Services, Airtel IQ, Exotel, Twilio, or on-premise Asterisk PBX without migrating carriers.'
    },
    {
      category: 'telephony',
      question: 'How does TalkNex ensure compliance with TRAI regulations and 140-series headers?',
      answer:
        'TalkNex complies strictly with the Telecom Commercial Communications Customer Preference Regulations (TCCCPR) issued by TRAI. For outbound commercial outreach, we enforce automated real-time DND (Do-Not-Disturb) registry scrubbing, restrict dialing to the statutory 9:00 AM – 9:00 PM IST window, and route calls exclusively through verified 140-series commercial CLI prefixes.'
    },
    {
      category: 'pricing',
      question: 'How are call minutes counted and billed?',
      answer:
        'Billing is calculated strictly on connected call seconds rounded up to the nearest minute, with zero connection fees or hidden platform surcharges. Each subscription plan includes a bundle of monthly minutes, and unused minutes roll over on annual commitments.'
    },
    {
      category: 'pricing',
      question: 'What happens if we exceed our included plan call minutes?',
      answer:
        'You never face sudden service interruptions. Accounts configure an optional auto-recharge buffer or pay standard overage rates starting at ₹1.20 per minute. Real-time billing telemetry in the Super Admin dashboard alerts you before limits are reached.'
    },
    {
      category: 'security',
      question: 'How does TalkNex protect customer audio recordings and confidential transcripts?',
      answer:
        'All audio streams, call recordings, and transcripts are encrypted in transit and at rest. We adhere strictly to the Digital Personal Data Protection (DPDP) Act of India, hosting data within Indian cloud availability zones and providing automated redaction tools for sensitive personal and payment details.'
    },
    {
      category: 'security',
      question: 'Can TalkNex synchronize data with our existing CRM software?',
      answer:
        'Yes. TalkNex features native pre-built connectors for HubSpot, Salesforce, Zoho CRM, and LeadSquared, alongside real-time HTTPS webhooks. Immediately after each call finishes, structured lead parameters, BANT qualification scores, audio URLs, and full transcripts sync into your CRM within seconds.'
    }
  ];

  const filteredFaqs = faqs.filter((faq) => {
    const matchesCategory = selectedCategory === 'all' || faq.category === selectedCategory;
    const matchesSearch =
      faq.question.toLowerCase().includes(searchQuery.toLowerCase()) ||
      faq.answer.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="bg-[#FAF8F5] min-h-screen text-[#141311]">
      {/* Warm Editorial Light Hero Header */}
      <section className="pt-32 pb-16 sm:pt-36 sm:pb-20 bg-[#FAF8F5] border-b border-[#E6E0D6]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D94E28] mb-3">
            Platform Knowledge Base &amp; FAQ
          </p>

          <h1 className="font-editorial text-4xl sm:text-5xl lg:text-6xl text-[#141311] mb-5 leading-[1.06]">
            Frequently Asked{' '}
            <span className="italic text-[#D94E28]">Questions</span>
          </h1>

          <p className="text-base sm:text-lg text-[#57534E] max-w-2xl mx-auto leading-relaxed mb-8">
            Clear answers on Indian languages, calling speed, phone and WhatsApp setup, TRAI compliance, and transparent pricing.
          </p>

          <div className="max-w-xl mx-auto relative">
            <Search className="w-5 h-5 text-[#78716C] absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search questions (e.g. latency, Hindi, TRAI, CRM, pricing)..."
              className="w-full pl-12 pr-4 py-3.5 rounded-full bg-white border border-[#E6E0D6] text-[#141311] placeholder:text-[#78716C] text-sm focus:outline-none focus:border-[#141311] shadow-paper transition-colors"
            />
          </div>
        </div>
      </section>

      {/* Main FAQ Catalog */}
      <section className="py-16 sm:py-20 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Category Pills */}
        <div
          role="tablist"
          aria-label="FAQ categories"
          className="flex flex-nowrap sm:flex-wrap items-center sm:justify-center gap-2 mb-12 overflow-x-auto no-scrollbar pb-1"
        >
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={selectedCategory === c.id}
              onClick={() => setSelectedCategory(c.id)}
              className={`px-4 py-2 rounded-full text-xs font-semibold transition-all shrink-0 cursor-pointer ${
                selectedCategory === c.id
                  ? 'bg-[#141311] text-[#FAF8F5]'
                  : 'bg-white text-[#57534E] hover:text-[#141311] border border-[#E6E0D6] hover:border-[#CFC7BA]'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        {/* Smooth Animated Accordion Cards */}
        <div className="space-y-3 mb-20">
          {filteredFaqs.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-3xl border border-[#E6E0D6]">
              <p className="text-sm text-[#57534E] mb-4">No questions match your search query.</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                }}
                className="px-4 py-2 rounded-full bg-[#141311] text-[#FAF8F5] text-xs font-semibold cursor-pointer"
              >
                Reset Search
              </button>
            </div>
          ) : (
            filteredFaqs.map((faq, idx) => {
              const isOpen = openIndex === idx;
              const stepNum = String(idx + 1).padStart(2, '0');

              return (
                <div
                  key={idx}
                  className={`rounded-2xl transition-all duration-200 overflow-hidden bg-white border ${
                    isOpen
                      ? 'border-[#141311] shadow-paper'
                      : 'border-[#E6E0D6] hover:border-[#CFC7BA]'
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenIndex(isOpen ? null : idx)}
                    className="w-full px-5 sm:px-6 py-5 text-left flex items-center justify-between gap-4 transition-colors group cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5">
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center text-[11px] font-bold transition-colors shrink-0 tabular-nums ${
                          isOpen
                            ? 'bg-[#D94E28] text-white'
                            : 'bg-[#F3EFE8] text-[#57534E] group-hover:bg-[#FDF0EC] group-hover:text-[#D94E28]'
                        }`}
                      >
                        {stepNum}
                      </span>
                      <span
                        className={`text-sm sm:text-base font-semibold transition-colors ${
                          isOpen ? 'text-[#141311]' : 'text-[#141311] group-hover:text-[#D94E28]'
                        }`}
                      >
                        {faq.question}
                      </span>
                    </div>

                    <div
                      className={`w-8 h-8 rounded-full border flex items-center justify-center transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0 ${
                        isOpen
                          ? 'bg-[#141311] border-[#141311] text-[#FAF8F5] rotate-180'
                          : 'bg-[#FAF8F5] border-[#E6E0D6] text-[#57534E] group-hover:border-[#141311]'
                      }`}
                    >
                      <ChevronDown className="w-4 h-4" />
                    </div>
                  </button>

                  <div
                    className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                    }`}
                  >
                    <div className="overflow-hidden">
                      <div className="px-5 sm:px-6 pb-6 pt-2 text-xs sm:text-sm text-[#57534E] leading-relaxed border-t border-[#E6E0D6]">
                        <p>{faq.answer}</p>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Still Have Questions Box */}
        <div className="p-8 sm:p-10 rounded-3xl bg-[#141311] text-[#FAF8F5] shadow-paper-lg flex flex-col md:flex-row items-center justify-between gap-6 mb-20">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#D94E28] mb-1.5 block">
              Direct Team Support
            </span>
            <h3 className="font-editorial text-2xl sm:text-3xl text-[#FAF8F5]">
              Have a question not answered here?
            </h3>
            <p className="text-xs sm:text-sm text-[#CFC7BA] mt-1.5 max-w-xl">
              Speak directly with the Emperor Smart Solutions team for custom calling channels, regional voices, or enterprise rollouts.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href="/contact"
              className="px-6 py-3 rounded-full border border-white/20 hover:border-white/40 text-[#FAF8F5] font-semibold text-xs transition-colors"
            >
              Contact Team
            </Link>
            <Link
              href="/book-demo"
              className="px-6 py-3 rounded-full bg-[#D94E28] hover:bg-[#BF3F1D] text-white font-semibold text-xs transition-all active:scale-[0.98]"
            >
              Book Live Demo
            </Link>
          </div>
        </div>

        <CtaBanner />
      </section>
    </div>
  );
}

