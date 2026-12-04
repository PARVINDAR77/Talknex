import React from 'react';
import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { api, findSection } from '../../services/api';

export const dynamic = 'force-dynamic';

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
    <div className="min-h-screen bg-[#FAF8F5] text-[#141311] pt-28 pb-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        <div className="max-w-3xl space-y-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D94E28]">
            {content.eyebrow || 'Product Suite'}
          </p>
          <h1 className="font-editorial text-4xl sm:text-6xl leading-[1.05]">
            {modulesSection?.heading || 'One voice platform for every'}{' '}
            <span className="italic text-[#D94E28]">
              {modulesSection?.subheading || 'customer conversation.'}
            </span>
          </h1>
          <p className="text-base text-[#57534E] leading-relaxed">
            {content.description || page?.description || ''}
          </p>

          {stats && (
            <div className="flex flex-wrap gap-3 pt-2 text-xs font-mono">
              <span className="px-3.5 py-1.5 rounded-full bg-white border border-[#E6E0D6]">
                <strong className="text-[#D94E28]">{stats.supportedLanguagesCount}</strong> active languages
              </span>
              <span className="px-3.5 py-1.5 rounded-full bg-white border border-[#E6E0D6]">
                <strong className="text-[#D94E28]">{stats.activeIntegrationsCount}</strong> integrations
              </span>
              <span className="px-3.5 py-1.5 rounded-full bg-white border border-[#E6E0D6]">
                <strong className="text-[#D94E28]">{stats.activeUseCasesCount}</strong> industry playbooks
              </span>
              {stats.measuredAvgLatencyMs ? (
                <span className="px-3.5 py-1.5 rounded-full bg-white border border-[#E6E0D6]">
                  <strong className="text-[#D94E28]">{stats.measuredAvgLatencyMs}ms</strong> measured avg latency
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
              className="bg-white border border-[#E6E0D6] hover:border-[#CFC7BA] rounded-2xl p-7 flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:shadow-paper group"
            >
              <div className="space-y-4">
                {item.badge ? (
                  <span className="inline-block px-3 py-1 rounded-full bg-[#FDF0EC] text-[#BF3F1D] text-[10.5px] font-bold uppercase tracking-wider">
                    {item.badge}
                  </span>
                ) : null}
                <h2 className="text-xl font-bold text-[#141311] group-hover:text-[#D94E28] transition-colors">
                  {item.title}
                </h2>
                <p className="text-sm text-[#57534E] leading-relaxed">{item.description}</p>
                {Array.isArray(item.capabilities) && item.capabilities.length > 0 && (
                  <ul className="space-y-2 pt-3 border-t border-[#E6E0D6]">
                    {item.capabilities.map((cap, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-[#3D3A35]">
                        <Check className="w-3.5 h-3.5 text-[#166534] shrink-0 mt-0.5" />
                        <span>{cap}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="pt-6 mt-6 border-t border-[#E6E0D6] inline-flex items-center gap-1.5 text-xs font-bold text-[#141311] group-hover:text-[#D94E28]">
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
