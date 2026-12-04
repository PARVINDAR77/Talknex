import React from 'react';
import Link from 'next/link';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { api, findSection } from '../../services/api';

export const dynamic = 'force-dynamic';

export default async function CompliancePage() {
  const page = await api.getPageBySlug('compliance');
  const section = findSection(page, 'pillars');
  const items: Array<{ title: string; description: string }> = Array.isArray(
    section?.content?.items
  )
    ? section!.content.items
    : [];

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#141311] pt-28 pb-24">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        <div className="max-w-3xl space-y-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D94E28]">
            {section?.content?.eyebrow || 'Trust & Compliance'}
          </p>
          <h1 className="font-editorial text-4xl sm:text-6xl leading-[1.05]">
            {section?.heading || 'Engineered for Indian telecom'}{' '}
            <span className="italic text-[#D94E28]">
              {section?.subheading || 'and privacy compliance.'}
            </span>
          </h1>
          <p className="text-base text-[#57534E] leading-relaxed">
            {section?.content?.description || page?.description || ''}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {items.map((item, idx) => (
            <div
              key={idx}
              className="p-7 rounded-2xl bg-white border border-[#E6E0D6] space-y-3"
            >
              <div className="w-9 h-9 rounded-xl bg-[#ECFDF3] text-[#166534] flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <h2 className="text-lg font-bold text-[#141311]">{item.title}</h2>
              <p className="text-sm text-[#57534E] leading-relaxed">{item.description}</p>
            </div>
          ))}
        </div>

        <div className="p-7 rounded-2xl bg-white border border-[#E6E0D6] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#141311]">Need compliance documentation?</h2>
            <p className="text-sm text-[#57534E] mt-0.5">
              Review our Privacy Policy and Data Protection disclosures or contact our team.
            </p>
          </div>
          <div className="flex gap-3">
            <Link
              href="/data-protection"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#FAF8F5] border border-[#E6E0D6] text-xs font-semibold text-[#141311]"
            >
              <span>Data Protection</span>
            </Link>
            <Link
              href="/contact"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#141311] text-[#FAF8F5] text-xs font-semibold"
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
