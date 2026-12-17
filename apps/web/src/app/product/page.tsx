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

export default async function ProductOverviewPage() {
  const [page, stats] = await Promise.all([
    api.getPageBySlug('product'),
    api.getPlatformStats()
  ]);

  const modulesSection = findSection(page, 'modules');
  const content = (modulesSection?.content || {}) as Record<string, any>;
  const items: Array<{
    slug: string;
    href: string;
    badge?: string;
    title: string;
    description: string;
    capabilities?: string[];
  }> = Array.isArray(content.items) ? content.items : [];

  return (
    <div className="min-h-screen bg-[#F5F4F0] text-[#141311] pt-28 pb-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        <div className="max-w-3xl space-y-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#6D28D9]">
            {cleanCopy(content.eyebrow, 'Product Suite')}
          </p>
          <h1 className="font-editorial text-4xl sm:text-6xl leading-[1.05]">
            {cleanCopy(modulesSection?.heading, 'One unified platform for every')}{' '}
            <span className="text-[#6D28D9]">
              {cleanCopy(modulesSection?.subheading, 'voice & chat conversation.')}
            </span>
          </h1>
          <p className="text-base text-[#4B4742] leading-relaxed">
            {cleanCopy(content.description || page?.description)}
          </p>

          {stats && (
            <div className="flex flex-wrap gap-3 pt-2 text-xs font-mono">
              <span className="px-3.5 py-1.5 rounded-full bg-white border border-[#DFD9CE]">
                <strong className="text-[#6D28D9]">{stats.supportedLanguagesCount}</strong> active languages
              </span>
              <span className="px-3.5 py-1.5 rounded-full bg-white border border-[#DFD9CE]">
                <strong className="text-[#6D28D9]">{stats.activeIntegrationsCount}</strong> integrations
              </span>
              <span className="px-3.5 py-1.5 rounded-full bg-white border border-[#DFD9CE]">
                <strong className="text-[#6D28D9]">{stats.activeUseCasesCount}</strong> industry playbooks
              </span>
              {stats.measuredAvgLatencyMs ? (
                <span className="px-3.5 py-1.5 rounded-full bg-white border border-[#DFD9CE]">
                  <strong className="text-[#0F766E]">{stats.measuredAvgLatencyMs}ms</strong> measured avg latency
                </span>
              ) : null}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((item) => (
            <Link
              key={item.slug || item.href}
              href={item.href}
              className="bg-white border border-[#E4DFD5] hover:border-[#141311]/50 rounded-2xl p-7 flex flex-col justify-between transition-all group"
            >
              <div className="space-y-4">
                {item.badge ? (
                  <span className="inline-block px-3 py-1 rounded-full bg-[#111114]/15 border border-[#6D28D9]/25 text-[#6D28D9] text-[10.5px] font-bold uppercase tracking-wider">
                    {cleanCopy(item.badge)}
                  </span>
                ) : null}
                <h2 className="text-xl font-bold text-[#141311] group-hover:text-[#6D28D9] transition-colors">
                  {cleanCopy(item.title)}
                </h2>
                <p className="text-sm text-[#4B4742] leading-relaxed">
                  {cleanCopy(item.description)}
                </p>
                {Array.isArray(item.capabilities) && item.capabilities.length > 0 && (
                  <ul className="space-y-2 pt-3 border-t border-[#E4DFD5]">
                    {item.capabilities.map((cap, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-[#4B4742]">
                        <Check className="w-3.5 h-3.5 text-[#0F766E] shrink-0 mt-0.5" />
                        <span>{cleanCopy(cap)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="pt-6 mt-6 border-t border-[#E4DFD5] inline-flex items-center gap-1.5 text-xs font-bold text-[#141311] group-hover:text-[#6D28D9]">
                <span>Explore module</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
