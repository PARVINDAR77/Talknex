import React from 'react';
import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { api, findSection } from '../../../services/api';

export const dynamic = 'force-dynamic';

function cleanCopy(val: string | null | undefined, fallback = ''): string {
  return (val || fallback)
    .replace(/talknex/gi, 'EmperorNexus')
    .replace(/emperor smart solutions/gi, 'EmperorNexus');
}

export default async function ProductIntegrationsPage() {
  const [page, integrations] = await Promise.all([
    api.getPageBySlug('product-integrations'),
    api.getIntegrations()
  ]);

  const overview = findSection(page, 'overview');

  return (
    <div className="min-h-screen bg-[#F5F4F0] text-[#141311] pt-28 pb-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        <div className="max-w-3xl space-y-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#6D28D9]">
            {cleanCopy(overview?.content?.eyebrow, 'Connected Stack')}
          </p>
          <h1 className="font-editorial text-4xl sm:text-6xl leading-[1.05]">
            {cleanCopy(overview?.heading, 'Plug AI voice & chat directly into')}{' '}
            <span className="text-[#6D28D9]">
              {cleanCopy(overview?.subheading, 'the tools your team already uses.')}
            </span>
          </h1>
          <p className="text-base text-[#4B4742] leading-relaxed">
            {cleanCopy(
              overview?.content?.description,
              'Connect your website via our 1-line script, plus your CRM, calendar, store, and custom webhooks inside your EmperorNexus workspace.'
            )}
          </p>
          <div className="inline-flex items-center gap-3 pt-2 text-xs font-mono text-[#4B4742]">
            <span className="px-3 py-1.5 rounded-full bg-white border border-[#DFD9CE] text-[#141311] font-semibold">
              {integrations.length} active integrations in catalog
            </span>
          </div>
        </div>

        {integrations.length === 0 ? (
          <div className="p-10 rounded-2xl bg-white border border-[#E4DFD5] text-center text-sm text-[#4B4742]">
            No integrations published yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {integrations.map((item) => {
              const caps = Array.isArray(item.capabilities) ? item.capabilities : [];
              return (
                <Link
                  key={item.id || item.slug}
                  href={`/integrations/${item.slug}`}
                  className="bg-white border border-[#E4DFD5] hover:border-[#141311]/50 rounded-2xl p-6 flex flex-col justify-between transition-all group"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#F5F4F0] border border-[#DFD9CE] text-[10px] font-bold uppercase tracking-wider text-[#4B4742]">
                        {item.category}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#0F766E]">
                        {item.status}
                      </span>
                    </div>
                    <h2 className="text-lg font-bold text-[#141311] group-hover:text-[#6D28D9] transition-colors">
                      {cleanCopy(item.name)}
                    </h2>
                    <p className="text-sm text-[#4B4742] leading-relaxed">
                      {cleanCopy(item.description)}
                    </p>
                    {caps.length > 0 && (
                      <ul className="space-y-1.5 pt-2">
                        {caps.slice(0, 3).map((cap, idx) => (
                          <li key={idx} className="flex items-center gap-2 text-xs text-[#4B4742]">
                            <Check className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                            <span>{cleanCopy(String(cap))}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="pt-5 mt-5 border-t border-[#E4DFD5] inline-flex items-center gap-1.5 text-xs font-bold text-[#141311] group-hover:text-[#6D28D9]">
                    <span>View setup guide</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
