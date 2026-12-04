import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { WebsitePageSectionData } from '../../services/api';

export function CtaBanner({ section }: { section?: WebsitePageSectionData | null }) {
  const content = (section?.content || {}) as Record<string, any>;
  const eyebrow = content.eyebrow || 'Ready When You Are';
  const heading = section?.heading || 'Ready to answer every call and reach';
  const subheading = section?.subheading || 'every lead automatically?';
  const description =
    content.description ||
    'Upload your brochure, test your agent live in the browser, and start calling leads across India in minutes.';
  const primaryLabel = content.primaryCtaLabel || 'Start free workspace';
  const primaryHref = content.primaryCtaHref || '/register';
  const secondaryLabel = content.secondaryCtaLabel || 'Book live demo';
  const secondaryHref = content.secondaryCtaHref || '/book-demo';

  return (
    <section className="py-20 sm:py-24 bg-[#141311] text-[#FAF8F5]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#D94E28]">
          {eyebrow}
        </p>
        <h2 className="font-editorial text-4xl sm:text-6xl leading-[1.05] tracking-[-0.02em]">
          {heading} <span className="italic text-[#D94E28]">{subheading}</span>
        </h2>
        <p className="text-sm sm:text-base text-[#CFC7BA] max-w-xl mx-auto leading-relaxed">
          {description}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-3">
          <Link
            href={primaryHref}
            className="group inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#FAF8F5] hover:bg-white text-[#141311] text-sm font-semibold transition-all active:scale-[0.98]"
          >
            <span>{primaryLabel}</span>
            <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </Link>
          <Link
            href={secondaryHref}
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full border border-white/20 hover:border-white/40 hover:bg-white/5 text-[#FAF8F5] text-sm font-semibold transition-all active:scale-[0.98]"
          >
            <span>{secondaryLabel}</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
