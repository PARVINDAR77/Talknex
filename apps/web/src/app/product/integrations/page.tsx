import React from 'react';
import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { api, findSection } from '../../../services/api';

export const dynamic = 'force-dynamic';

export default async function ProductIntegrationsPage() {
  const [page, integrations] = await Promise.all([
    api.getPageBySlug('product-integrations'),
    api.getIntegrations()
  ]);

  const overview = findSection(page, 'overview');

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#141311] pt-28 pb-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        <div className="max-w-3xl space-y-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D94E28]">
            {overview?.content?.eyebrow || 'Connected Stack'}
          </p>
          <h1 className="font-editorial text-4xl sm:text-6xl leading-[1.05]">
            {overview?.heading || 'Plug voice calling directly into'}{' '}
            <span className="italic text-[#D94E28]">
              {overview?.subheading || 'the tools your team already uses.'}
            </span>
          </h1>
          <p className="text-base text-[#57534E] leading-relaxed">
            {overview?.content?.description ||
              'Connect your CRM, calendar, store, and custom webhooks directly inside your Emperor Nexus workspace.'}
          </p>
          <div className="inline-flex items-center gap-3 pt-2 text-xs font-mono text-[#57534E]">
            <span className="px-3 py-1.5 rounded-full bg-white border border-[#E6E0D6] text-[#141311] font-semibold">
              {integrations.length} active integrations in catalog
            </span>
          </div>
        </div>

        {integrations.length === 0 ? (
          <div className="p-10 rounded-2xl bg-white border border-[#E6E0D6] text-center text-sm text-[#57534E]">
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
                  className="bg-white border border-[#E6E0D6] hover:border-[#CFC7BA] rounded-2xl p-6 flex flex-col justify-between transition-all hover:shadow-paper group"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FAF8F5] border border-[#E6E0D6] text-[10px] font-bold uppercase tracking-wider text-[#57534E]">
                        {item.category}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#166534]">
                        {item.status}
                      </span>
                    </div>
                    <h2 className="text-lg font-bold text-[#141311] group-hover:text-[#D94E28] transition-colors">
                      {item.name}
                    </h2>
                    <p className="text-sm text-[#57534E] leading-relaxed">{item.description}</p>
                    {caps.length > 0 && (
                      <ul className="space-y-1.5 pt-2">
                        {caps.slice(0, 3).map((cap, idx) => (
                          <li key={idx} className="flex items-center gap-2 text-xs text-[#3D3A35]">
                            <Check className="w-3.5 h-3.5 text-[#166534] shrink-0" />
                            <span>{String(cap)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="pt-5 mt-5 border-t border-[#E6E0D6] inline-flex items-center gap-1.5 text-xs font-bold text-[#141311] group-hover:text-[#D94E28]">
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
