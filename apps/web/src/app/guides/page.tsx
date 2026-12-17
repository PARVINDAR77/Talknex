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
    <div className="min-h-screen bg-[#F5F4F0] text-[#141311] pt-28 pb-24">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        <div className="max-w-3xl space-y-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#6D28D9]">
            {cleanCopy(section?.content?.eyebrow, 'Guides & Playbooks')}
          </p>
          <h1 className="font-editorial text-4xl sm:text-6xl leading-[1.05]">
            {cleanCopy(section?.heading, 'Practical guides for launching')}{' '}
            <span className="text-[#6D28D9]">
              {cleanCopy(section?.subheading, 'voice, chat & website embeds.')}
            </span>
          </h1>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {items.map((item, idx) => (
            <Link
              key={idx}
              href={item.href || '/resources'}
              className="p-7 rounded-2xl bg-white border border-[#E4DFD5] hover:border-[#141311]/50 flex flex-col justify-between transition-all group"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#736E66]">
                  <span className="text-[#6D28D9]">{cleanCopy(item.category)}</span>
                  {item.readTime ? <span>{item.readTime}</span> : null}
                </div>
                <h2 className="text-xl font-bold text-[#141311] group-hover:text-[#6D28D9] transition-colors">
                  {cleanCopy(item.title)}
                </h2>
                <p className="text-sm text-[#4B4742] leading-relaxed">
                  {cleanCopy(item.description)}
                </p>
              </div>
              <div className="pt-5 mt-5 border-t border-[#E4DFD5] inline-flex items-center gap-1.5 text-xs font-bold text-[#141311] group-hover:text-[#6D28D9]">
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
