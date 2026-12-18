import React from 'react';
import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { api, findSection } from '../../services/api';

export const dynamic = 'force-dynamic';

export default async function CaseStudiesPage() {
  const page = await api.getPageBySlug('case-studies');
  const section = findSection(page, 'blueprints');
  const items: Array<{
    industry: string;
    title: string;
    challenge: string;
    workflow: string;
    outcomes?: string[];
  }> = Array.isArray(section?.content?.items) ? section!.content.items : [];

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#141311] pt-28 pb-24">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        <div className="max-w-3xl space-y-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D94E28]">
            {section?.content?.eyebrow || 'Deployment Blueprints'}
          </p>
          <h1 className="font-editorial text-4xl sm:text-6xl leading-[1.05]">
            {section?.heading || 'Operational blueprints across'}{' '}
            <span className="italic text-[#D94E28]">
              {section?.subheading || 'high-touch Indian industries.'}
            </span>
          </h1>
          <p className="text-base text-[#57534E] leading-relaxed">
            {section?.content?.description || page?.description || ''}
          </p>
        </div>

        {items.length === 0 ? (
          <div className="p-10 rounded-2xl bg-white border border-[#E6E0D6] text-center text-sm text-[#57534E]">
            No deployment blueprints are published yet.
          </div>
        ) : (
          <div className="space-y-6">
            {items.map((item, idx) => (
              <div
                key={idx}
                className="p-8 rounded-2xl bg-white border border-[#E6E0D6] space-y-6"
              >
                <div className="space-y-2">
                  <span className="inline-block px-3 py-1 rounded-full bg-[#FDF0EC] text-[#BF3F1D] text-[11px] font-bold uppercase tracking-wider">
                    {item.industry}
                  </span>
                  <h2 className="font-editorial text-2xl sm:text-3xl text-[#141311]">
                    {item.title}
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-sm">
                  <div className="p-4 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6]">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#78716C] mb-1.5">
                      Operational Bottleneck
                    </div>
                    <p className="text-[#57534E] leading-relaxed">{item.challenge}</p>
                  </div>
                  <div className="p-4 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6]">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#D94E28] mb-1.5">
                      Configured Emperor Nexus Workflow
                    </div>
                    <p className="text-[#141311] leading-relaxed">{item.workflow}</p>
                  </div>
                </div>

                {Array.isArray(item.outcomes) && item.outcomes.length > 0 && (
                  <ul className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
                    {item.outcomes.map((o, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-[#3D3A35]">
                        <Check className="w-4 h-4 text-[#166534] shrink-0 mt-0.5" />
                        <span>{o}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="p-8 rounded-2xl bg-[#141311] text-[#FAF8F5] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-editorial text-2xl sm:text-3xl">
              Want to map your exact calling workflow?
            </h2>
            <p className="text-sm text-[#CFC7BA] mt-1">
              Schedule a live walkthrough tailored to your team’s scripts and CRM.
            </p>
          </div>
          <Link
            href="/book-demo"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#FAF8F5] text-[#141311] text-sm font-semibold shrink-0 w-fit"
          >
            <span>Book live demo</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
