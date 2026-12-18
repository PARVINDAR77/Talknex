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
    <div className="min-h-screen bg-[#F5F4F0] text-[#141311] pt-28 pb-24">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        <div className="max-w-3xl space-y-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#6D28D9]">
            {cleanCopy(section?.content?.eyebrow, 'Careers')}
          </p>
          <h1 className="font-editorial text-4xl sm:text-6xl leading-[1.05]">
            {cleanCopy(section?.heading, 'Build the future of')}{' '}
            <span className="text-[#6D28D9]">
              {cleanCopy(section?.subheading, 'conversational voice & chat.')}
            </span>
          </h1>
          <p className="text-base text-[#4B4742] leading-relaxed">
            {cleanCopy(section?.content?.description || page?.description)}
          </p>
        </div>

        {items.length === 0 ? (
          <div className="p-10 rounded-2xl bg-white border border-[#E4DFD5] text-center text-sm text-[#4B4742]">
            No open roles listed right now. Reach out via our Contact page to share your profile.
          </div>
        ) : (
          <div className="space-y-4">
            {items.map((role, idx) => (
              <div
                key={idx}
                className="p-7 rounded-2xl bg-white border border-[#E4DFD5] flex flex-col md:flex-row md:items-center justify-between gap-5"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#736E66]">
                    <span className="text-[#6D28D9]">{role.department}</span>
                    <span>·</span>
                    <span>{role.location}</span>
                    <span>·</span>
                    <span>{role.type}</span>
                  </div>
                  <h2 className="text-xl font-bold text-[#141311]">{cleanCopy(role.title)}</h2>
                  <p className="text-sm text-[#4B4742] max-w-2xl">{cleanCopy(role.summary)}</p>
                </div>
                <Link
                  href={`/contact?subject=${encodeURIComponent(`Application: ${role.title}`)}`}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white text-xs font-semibold shrink-0 w-fit"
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
