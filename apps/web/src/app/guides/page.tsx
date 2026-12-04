import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { api, findSection } from '../../services/api';

export const dynamic = 'force-dynamic';

export default async function GuidesPage() {
  const page = await api.getPageBySlug('guides');
  const section = findSection(page, 'guides');
  const items: Array<{
    category: string;
    readTime?: string;
    title: string;
    description: string;
    href: string;
  }> = Array.isArray(section?.content?.items) ? section!.content.items : [];

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#141311] pt-28 pb-24">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        <div className="max-w-3xl space-y-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D94E28]">
            {section?.content?.eyebrow || 'Guides & Playbooks'}
          </p>
          <h1 className="font-editorial text-4xl sm:text-6xl leading-[1.05]">
            {section?.heading || 'Practical guides for launching'}{' '}
            <span className="italic text-[#D94E28]">
              {section?.subheading || 'reliable voice operations.'}
            </span>
          </h1>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {items.map((item, idx) => (
            <Link
              key={idx}
              href={item.href || '/resources'}
              className="p-7 rounded-2xl bg-white border border-[#E6E0D6] hover:border-[#CFC7BA] flex flex-col justify-between transition-all hover:shadow-paper group"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#78716C]">
                  <span className="text-[#D94E28]">{item.category}</span>
                  {item.readTime ? <span>{item.readTime}</span> : null}
                </div>
                <h2 className="text-xl font-bold text-[#141311] group-hover:text-[#D94E28] transition-colors">
                  {item.title}
                </h2>
                <p className="text-sm text-[#57534E] leading-relaxed">{item.description}</p>
              </div>
              <div className="pt-5 mt-5 border-t border-[#E6E0D6] inline-flex items-center gap-1.5 text-xs font-bold text-[#141311] group-hover:text-[#D94E28]">
                <span>Read guide</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
