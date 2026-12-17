import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { WebsitePageSectionData } from '../../services/api';

interface StepItem {
  number?: string;
  num?: string;
  title: string;
  description: string;
}

export function HowItWorksSection({ section }: { section?: WebsitePageSectionData | null }) {
  const content = (section?.content || {}) as Record<string, any>;
  const rawSteps: StepItem[] = Array.isArray(content.steps) ? content.steps : [];

  const steps: StepItem[] =
    rawSteps.length > 0
      ? rawSteps.map((s) => ({
          ...s,
          title: String(s.title || '').replace(/talknex/gi, 'EmperorNexus'),
          description: String(s.description || '').replace(/talknex/gi, 'EmperorNexus')
        }))
      : [
          {
            number: '01',
            title: 'Upload Your Knowledge & Rules',
            description:
              'Add your website URL, pricing brochures, FAQs, and live order or booking lookup endpoints into one shared workspace.'
          },
          {
            number: '02',
            title: 'Paste 1 Script or Connect Phone & WhatsApp',
            description:
              'Copy your 1-line website embed script, allowlist your domain, and pair your Indian phone line or WhatsApp Business number.'
          },
          {
            number: '03',
            title: 'Go Live Across Voice, Chat & Call Now',
            description:
              'Visitors chat instantly, confirm WhatsApp Call Now permission, or hold live AI voice conversations synced directly to your CRM.'
          }
        ];

  return (
    <section className="py-20 sm:py-24 bg-[#050507] border-b border-white/[0.08]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-14">
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#B06EFF] mb-3">
              {String(content.eyebrow || 'Three Simple Steps').replace(/talknex/gi, 'EmperorNexus')}
            </p>
            <h2 className="font-editorial text-3xl sm:text-5xl text-[#F5F5F7] leading-[1.08]">
              {String(section?.heading || 'From sign-up to live calls, chat,').replace(/talknex/gi, 'EmperorNexus')}{' '}
              {section?.subheading ? (
                <span className="text-[#963DFF]">
                  {String(section.subheading).replace(/talknex/gi, 'EmperorNexus')}
                </span>
              ) : (
                <span className="text-[#963DFF]">and website embed in minutes</span>
              )}
            </h2>
          </div>

          <Link
            href="/register"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#963DFF] hover:bg-[#7F22FE] text-white text-sm font-semibold shadow-glow-violet transition-colors w-fit"
          >
            <span>Create your first agent</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-0 md:divide-x md:divide-white/[0.08] border-t border-white/[0.08] pt-10">
          {steps.map((step, idx) => (
            <div key={step.title} className={idx > 0 ? 'md:pl-10 md:pr-6' : 'md:pr-10'}>
              <div className="font-mono text-xs font-semibold text-[#B06EFF] mb-4 tabular-nums">
                {step.number || step.num || `0${idx + 1}`}
              </div>
              <h3 className="text-xl font-bold text-[#F5F5F7] mb-3">{step.title}</h3>
              <p className="text-sm text-[#B4B4C2] leading-relaxed">{step.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
