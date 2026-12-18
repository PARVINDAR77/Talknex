import React from 'react';
import Link from 'next/link';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { api, findSection } from '../../services/api';

export const dynamic = 'force-dynamic';

function cleanCopy(val: string | null | undefined, fallback = ''): string {
  return (val || fallback)
    .replace(/talknex/gi, 'EmperorNexus')
    .replace(/emperor smart solutions/gi, 'EmperorNexus');
}

export default async function CompliancePage() {
  const page = await api.getPageBySlug('compliance');
  const section = findSection(page, 'pillars');
  const items: Array<{ title: string; description: string }> = Array.isArray(
    section?.content?.items
  )
    ? section!.content.items
    : [];

  return (
    <div className="min-h-screen bg-[#F5F4F0] text-[#141311] pt-28 pb-24">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        <div className="max-w-3xl space-y-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#6D28D9]">
            {cleanCopy(section?.content?.eyebrow, 'Trust & Compliance')}
          </p>
          <h1 className="font-editorial text-4xl sm:text-6xl leading-[1.05]">
            {cleanCopy(section?.heading, 'Engineered for Indian telecom')}{' '}
            <span className="text-[#6D28D9]">
              {cleanCopy(section?.subheading, 'and privacy compliance.')}
            </span>
          </h1>
          <p className="text-base text-[#4B4742] leading-relaxed">
            {cleanCopy(section?.content?.description || page?.description)}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {items.map((item, idx) => (
            <div
              key={idx}
              className="p-7 rounded-2xl bg-white border border-[#E4DFD5] space-y-3"
            >
              <div className="w-9 h-9 rounded-xl bg-[#0F766E]/10 border border-[#0F766E]/25 text-[#0F766E] flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <h2 className="text-lg font-bold text-[#141311]">{cleanCopy(item.title)}</h2>
              <p className="text-sm text-[#4B4742] leading-relaxed">{cleanCopy(item.description)}</p>
            </div>
          ))}
        </div>

        <div className="p-7 rounded-2xl bg-white border border-[#DFD9CE] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#141311]">Need compliance documentation?</h2>
            <p className="text-sm text-[#4B4742] mt-0.5">
              Review our Privacy Policy and Data Protection disclosures or contact our team.
            </p>
          </div>
          <div className="flex gap-3">
            <Link
              href="/data-protection"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#FAF9F6] border border-[#DFD9CE] text-xs font-semibold text-[#141311]"
            >
              <span>Data Protection</span>
            </Link>
            <Link
              href="/contact"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white text-xs font-semibold"
            >
              <span>Contact Team</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
