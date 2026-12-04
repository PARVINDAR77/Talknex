import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { api, findSection } from '../../services/api';

export const dynamic = 'force-dynamic';

export default async function CareersPage() {
  const page = await api.getPageBySlug('careers');
  const section = findSection(page, 'openings');
  const items: Array<{
    title: string;
    department: string;
    location: string;
    type: string;
    summary: string;
  }> = Array.isArray(section?.content?.items) ? section!.content.items : [];

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#141311] pt-28 pb-24">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        <div className="max-w-3xl space-y-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D94E28]">
            {section?.content?.eyebrow || 'Careers'}
          </p>
          <h1 className="font-editorial text-4xl sm:text-6xl leading-[1.05]">
            {section?.heading || 'Build the future of Indian'}{' '}
            <span className="italic text-[#D94E28]">
              {section?.subheading || 'conversational voice.'}
            </span>
          </h1>
          <p className="text-base text-[#57534E] leading-relaxed">
            {section?.content?.description || page?.description || ''}
          </p>
        </div>

        {items.length === 0 ? (
          <div className="p-10 rounded-2xl bg-white border border-[#E6E0D6] text-center text-sm text-[#57534E]">
            No open roles listed right now. Reach out via our Contact page to share your profile.
          </div>
        ) : (
          <div className="space-y-4">
            {items.map((role, idx) => (
              <div
                key={idx}
                className="p-7 rounded-2xl bg-white border border-[#E6E0D6] flex flex-col md:flex-row md:items-center justify-between gap-5"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#78716C]">
                    <span className="text-[#D94E28]">{role.department}</span>
                    <span>·</span>
                    <span>{role.location}</span>
                    <span>·</span>
                    <span>{role.type}</span>
                  </div>
                  <h2 className="text-xl font-bold text-[#141311]">{role.title}</h2>
                  <p className="text-sm text-[#57534E] max-w-2xl">{role.summary}</p>
                </div>
                <Link
                  href={`/contact?subject=${encodeURIComponent(`Application: ${role.title}`)}`}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#141311] text-[#FAF8F5] text-xs font-semibold shrink-0 w-fit"
                >
                  <span>Apply now</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
