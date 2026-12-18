import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { api, findSection } from '../../services/api';

export const dynamic = 'force-dynamic';

function cleanCopy(val: string | null | undefined, fallback = ''): string {
  return (val || fallback)
    .replace(/talknex/gi, 'EmperorNexus')
    .replace(/emperor smart solutions/gi, 'EmperorNexus');
}

export default async function HowItWorksPage() {
  const page = await api.getPageBySlug('how-it-works');
  const section = findSection(page, 'steps');
  const steps: Array<{ step?: string; title: string; description: string }> = Array.isArray(
    section?.content?.steps
  )
    ? section!.content.steps
    : [];

  return (
    <div className="min-h-screen bg-[#F5F4F0] text-[#141311] pt-28 pb-24">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        <div className="max-w-3xl space-y-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#6D28D9]">
            {cleanCopy(section?.content?.eyebrow, 'Platform Workflow')}
          </p>
          <h1 className="font-editorial text-4xl sm:text-6xl leading-[1.05]">
            {cleanCopy(section?.heading, 'Launch autonomous voice, chat & script')}{' '}
            <span className="text-[#6D28D9]">
              {cleanCopy(section?.subheading, 'in four clear steps.')}
            </span>
          </h1>
          <p className="text-base text-[#4B4742] leading-relaxed">
            {cleanCopy(page?.description)}
          </p>
        </div>

        <div className="space-y-5">
          {steps.map((item, idx) => (
            <div
              key={idx}
              className="p-7 rounded-2xl bg-white border border-[#E4DFD5] grid grid-cols-1 md:grid-cols-12 gap-5 items-start"
            >
              <div className="md:col-span-2 font-mono text-2xl font-bold text-[#6D28D9]">
                {item.step || `0${idx + 1}`}
              </div>
              <div className="md:col-span-10 space-y-2">
                <h2 className="text-xl font-bold text-[#141311]">{cleanCopy(item.title)}</h2>
                <p className="text-sm sm:text-base text-[#4B4742] leading-relaxed">
                  {cleanCopy(item.description)}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            href="/register"
            className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white text-sm font-semibold shadow-[0_10px_28px_-10px_rgba(20,19,17,0.35)]"
          >
            <span>Start free workspace</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/book-demo"
            className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-white border border-[#D6D0C4] text-[#141311] text-sm font-semibold"
          >
            <span>Book live demo</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
