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
  const steps: StepItem[] = Array.isArray(content.steps) ? content.steps : [];

  if (!section && steps.length === 0) return null;

  return (
    <section className="py-20 sm:py-24 bg-[#FAF8F5] border-b border-[#E6E0D6]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-14">
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D94E28] mb-3">
              {content.eyebrow || 'Three Simple Steps'}
            </p>
            <h2 className="font-editorial text-3xl sm:text-5xl text-[#141311] leading-[1.08]">
              {section?.heading || 'From sign-up to your first live call'}{' '}
              {section?.subheading ? <span className="italic">{section.subheading}</span> : null}
            </h2>
          </div>

          <Link
            href="/register"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] text-sm font-semibold transition-colors w-fit"
          >
            <span>Create your first agent</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-0 md:divide-x md:divide-[#E6E0D6] border-t border-[#E6E0D6] pt-10">
          {steps.map((step, idx) => (
            <div key={step.title} className={idx > 0 ? 'md:pl-10 md:pr-6' : 'md:pr-10'}>
              <div className="font-mono text-xs font-semibold text-[#D94E28] mb-4 tabular-nums">
                {step.number || step.num || `0${idx + 1}`}
              </div>
              <h3 className="text-xl font-bold text-[#141311] mb-3">{step.title}</h3>
              <p className="text-sm text-[#57534E] leading-relaxed">{step.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
