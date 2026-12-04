import React from 'react';
import Link from 'next/link';
import {
  Bot,
  Sliders,
  Database,
  Languages,
  PhoneCall,
  Play,
  BarChart3,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  Cpu,
  Layers,
  Code
} from 'lucide-react';
import { CtaBanner } from '../../components/home/CtaBanner';
import { ScrollReveal } from '../../components/shared/ScrollReveal';

export const metadata = {
  title: 'How It Works — TalkNex AI Voice Onboarding Architecture',
  description: 'Understand the step-by-step setup to launch an autonomous AI voice bot for your business in minutes.'
};

export default function HowItWorksPage() {
  const steps = [
    {
      num: '01',
      title: 'Create Your Autonomous AI Agent',
      desc: 'Define your agent persona: Sales Qualifier, Customer Support Specialist, Patient Coordinator, or COD Verifier. Assign personality traits, tone of voice, and primary conversation objectives.',
      icon: Bot,
      color: 'bg-emerald-50 text-[#D94E28] border-emerald-200'
    },
    {
      num: '02',
      title: 'Configure Personality & Guardrails',
      desc: 'Establish strict conversational guardrails and tone policies (empathetic, professional, or consultative). Define exact fallback rules to prevent hallucinations.',
      icon: Sliders,
      color: 'bg-[#ECFDF3] text-[#166534] border-[#D1FAE5]'
    },
    {
      num: '03',
      title: 'Ingest Enterprise Knowledge (RAG)',
      desc: 'Upload FAQs, product brochures, real estate inventory sheets, or clinic schedules. TalkNex vectorizes documents for instant sub-100ms retrieval during live calls.',
      icon: Database,
      color: 'bg-[#FDF0EC] text-[#D94E28] border-[#F5D2C5]'
    },
    {
      num: '04',
      title: 'Select Voice & Regional Dialect',
      desc: 'Choose from human-like synthesized voice options. Select target languages (Hindi, Gujarati, English, Marathi, Tamil) and tune speaking speed and regional prosody.',
      icon: Languages,
      color: 'bg-[#F3EFE8] text-[#141311] border-[#E6E0D6]'
    },
    {
      num: '05',
      title: 'Connect Telephony & Telecom Headers',
      desc: 'Connect your existing business numbers via SIP trunking (Exotel, Tata, Airtel, Twilio) or provision TRAI-compliant 140-series commercial headers for outbound trust.',
      icon: PhoneCall,
      color: 'bg-[#F3EFE8] text-[#D94E28] border-[#E6E0D6]'
    },
    {
      num: '06',
      title: 'Launch Outbound Campaign or Enable Inbound',
      desc: 'Upload contact lists for immediate outreach or assign your AI agent to answer all incoming telephone lines 24/7 without wait queues.',
      icon: Play,
      color: 'bg-emerald-50 text-[#D94E28] border-emerald-200'
    },
    {
      num: '07',
      title: 'Monitor Live Calls & CRM Sync',
      desc: 'Watch real-time live transcripts, review call audio recordings, inspect buyer intent scores, and sync qualified leads directly into your CRM.',
      icon: BarChart3,
      color: 'bg-[#ECFDF3] text-[#166534] border-[#D1FAE5]'
    }
  ];

  return (
    <div className="bg-[#FAF8F5] min-h-screen">
      {/* Dark Hero Header */}
      <section className="relative pt-36 pb-24 bg-[#FAF8F5] text-[#141311] border-b border-[#E6E0D6] overflow-hidden ">

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#E6E0D6] shadow-paper text-xs font-semibold text-[#D94E28] mb-6 backdrop-blur-md">
            <Sparkles className="w-3.5 h-3.5" />
            <span>7-Step Deployment Architecture</span>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-editorial font-normal tracking-tight text-[#141311] mb-6">
            How TalkNex Works from{' '}
            <span className="italic text-[#D94E28]">
              Setup to Scale
            </span>
          </h1>

          <p className="text-base sm:text-lg text-[#57534E] max-w-3xl mx-auto leading-relaxed mb-10">
            Deploy enterprise AI voice automation in minutes without writing complex telephony code or managing server infrastructure.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/book-demo"
              className="px-8 py-3.5 rounded-full bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] text-sm font-bold shadow-paper hover:shadow-paper transition-all transform hover:-translate-y-0.5 inline-flex items-center gap-2"
            >
              <span>Build Your First Voice Agent</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Steps Timeline */}
      <section className="py-20 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="space-y-8 mb-20 relative before:absolute before:inset-0 before:left-8 before:w-0.5 before:bg-slate-200 before:hidden sm:before:block">
          {steps.map((s, idx) => {
            const Icon = s.icon;
            return (
              <ScrollReveal key={s.num} delay={idx * 60} direction="up">
                <div
                  className="p-8 sm:p-10 rounded-3xl bg-white border border-[#E6E0D6] shadow-soft-card flex flex-col sm:flex-row items-start gap-6 hover:border-[#CFC7BA] hover:shadow-lg transition-all duration-300 relative z-10"
                >
                  <div className="flex items-center gap-4 shrink-0">
                    <div className={`w-14 h-14 rounded-2xl ${s.color} border flex items-center justify-center text-xl font-extrabold font-mono shadow-sm`}>
                      {s.num}
                    </div>
                  </div>

                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <Icon className="w-4 h-4 text-[#D94E28]" />
                      <h2 className="text-lg sm:text-xl font-bold text-[#141311]">{s.title}</h2>
                    </div>
                    <p className="text-xs sm:text-sm text-[#57534E] leading-relaxed font-normal">
                      {s.desc}
                    </p>
                  </div>
                </div>
              </ScrollReveal>
            );
          })}
        </div>
      </section>

      {/* CTA Banner */}
      <CtaBanner />
    </div>
  );
}
