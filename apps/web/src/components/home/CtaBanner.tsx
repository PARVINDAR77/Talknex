import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { WebsitePageSectionData } from '../../services/api';

function cleanCopy(value: unknown, fallback: string): string {
  if (typeof value !== 'string' || !value.trim()) return fallback;
  const lower = value.toLowerCase();
  if (lower.includes('talknex') || lower.includes('emperor smart solutions')) {
    return value.replace(/talknex/gi, 'EmperorNexus');
  }
  return value;
}

export function CtaBanner({ section }: { section?: WebsitePageSectionData | null }) {
  const content = (section?.content || {}) as Record<string, any>;
  const eyebrow = cleanCopy(content.eyebrow, 'Ready When You Are');
  const heading = cleanCopy(section?.heading, 'Launch your autonomous voice &');
  const subheading = cleanCopy(section?.subheading, 'website sales desk today.');
  const description = cleanCopy(
    content.description,
    'Upload your brochures, paste 1 script line on your website, and welcome every visitor with instant chat and WhatsApp-verified calling.'
  );
  const primaryLabel = cleanCopy(content.primaryCtaLabel, 'Start Free Workspace');
  const primaryHref = cleanCopy(content.primaryCtaHref, '/register');
  const secondaryLabel = cleanCopy(content.secondaryCtaLabel, 'Book Live Walkthrough');
  const secondaryHref = cleanCopy(content.secondaryCtaHref, '/book-demo');

  return (
    <section className="py-20 sm:py-24 bg-[#F5F4F0]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-[32px] bg-[#111114] text-[#F7F6F2] px-6 py-14 sm:px-14 sm:py-20 text-center space-y-6 shadow-[0_32px_80px_-36px_rgba(20,19,17,0.5)] border border-[#23232A]">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-[#B8B4AC]">
            {eyebrow}
          </p>
          <h2 className="font-editorial text-4xl sm:text-6xl leading-[1.03] tracking-[-0.02em] max-w-3xl mx-auto">
            {heading} <span className="italic text-[#C4A5FF]">{subheading}</span>
          </h2>
          <p className="text-sm sm:text-base text-[#B8B4AC] max-w-xl mx-auto leading-relaxed">
            {description}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href={primaryHref}
              className="group inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-white hover:bg-[#ECE8DF] text-[#141311] text-sm font-semibold transition-all active:scale-[0.98]"
            >
              <span>{primaryLabel}</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </Link>
            <Link
              href={secondaryHref}
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-transparent border border-white/20 hover:border-white/50 text-white text-sm font-semibold transition-all active:scale-[0.98]"
            >
              <span>{secondaryLabel}</span>
            </Link>
          </div>
          <p className="text-xs text-[#8E8A82]">
            No card required · Hindi, Gujarati &amp; English ready · Cancel anytime
          </p>
        </div>
      </div>
    </section>
  );
}
