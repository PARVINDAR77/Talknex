import React from 'react';
import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { api, findSection } from '../../services/api';

export const dynamic = 'force-dynamic';

function cleanCopy(val: string | null | undefined, fallback = ''): string {
  return (val || fallback)
    .replace(/talknex/gi, 'EmperorNexus')
    .replace(/emperor smart solutions/gi, 'EmperorNexus');
}

export default async function PartnersPage() {
  const page = await api.getPageBySlug('partners');
  const section = findSection(page, 'tiers');
  const items: Array<{
    name: string;
    audience: string;
    description: string;
    benefits?: string[];
  }> = Array.isArray(section?.content?.items) ? section!.content.items : [];

  return (
    <div className="min-h-screen bg-[#F5F4F0] text-[#141311] pt-28 pb-24">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        <div className="max-w-3xl space-y-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#6D28D9]">
            {cleanCopy(section?.content?.eyebrow, 'Partner Program')}
          </p>
          <h1 className="font-editorial text-4xl sm:text-6xl leading-[1.05]">
            {cleanCopy(section?.heading, 'Grow your agency with')}{' '}
            <span className="text-[#6D28D9]">
              {cleanCopy(section?.subheading, 'autonomous voice & chat.')}
            </span>
          </h1>
          <p className="text-base text-[#4B4742] leading-relaxed">
            {cleanCopy(section?.content?.description || page?.description)}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {items.map((tier, idx) => (
            <div
              key={idx}
              className="p-7 rounded-2xl bg-white border border-[#E4DFD5] flex flex-col justify-between space-y-6"
            >
              <div className="space-y-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#6D28D9]">
                  {cleanCopy(tier.audience)}
                </div>
                <h2 className="text-xl font-bold text-[#141311]">{cleanCopy(tier.name)}</h2>
                <p className="text-sm text-[#4B4742] leading-relaxed">
                  {cleanCopy(tier.description)}
                </p>
                {Array.isArray(tier.benefits) && tier.benefits.length > 0 && (
                  <ul className="space-y-2 pt-3 border-t border-[#E4DFD5]">
                    {tier.benefits.map((b, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-[#4B4742]">
                        <Check className="w-3.5 h-3.5 text-[#0F766E] shrink-0 mt-0.5" />
                        <span>{cleanCopy(b)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <Link
                href={`/contact?subject=${encodeURIComponent(`Partner Inquiry: ${tier.name}`)}`}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white text-xs font-semibold"
              >
                <span>Apply as {cleanCopy(tier.name)}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
