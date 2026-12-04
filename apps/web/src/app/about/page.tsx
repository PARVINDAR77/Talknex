import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { api, findSection } from '../../services/api';

export const dynamic = 'force-dynamic';

export default async function AboutPage() {
  const [page, stats, settings] = await Promise.all([
    api.getPageBySlug('about'),
    api.getPlatformStats(),
    api.getWebsiteSettings()
  ]);

  const hero = findSection(page, 'hero');
  const pillarsSection = findSection(page, 'pillars');
  const pillars: Array<{ title: string; description: string }> = Array.isArray(
    pillarsSection?.content?.items
  )
    ? pillarsSection!.content.items
    : [];

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#141311] pt-28 pb-24">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
        <div className="max-w-3xl space-y-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D94E28]">
            {hero?.content?.eyebrow || `About ${settings?.companyName || 'Emperor Smart Solutions'}`}
          </p>
          <h1 className="font-editorial text-4xl sm:text-6xl leading-[1.05]">
            {hero?.heading || 'Built in India for the way'}{' '}
            <span className="italic text-[#D94E28]">
              {hero?.subheading || 'India actually talks.'}
            </span>
          </h1>
          <p className="text-base sm:text-lg text-[#57534E] leading-relaxed">
            {hero?.content?.description || page?.description || ''}
          </p>
        </div>

        {/* Real Live Platform Capabilities from DB */}
        {stats && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 p-6 rounded-2xl bg-[#F3EFE8] border border-[#E6E0D6]">
            <div>
              <div className="font-mono text-2xl font-bold text-[#141311]">
                {stats.supportedLanguagesCount}
              </div>
              <div className="text-xs text-[#57534E] mt-1">Active AI languages</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-bold text-[#141311]">
                {stats.activeUseCasesCount}
              </div>
              <div className="text-xs text-[#57534E] mt-1">Industry playbooks</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-bold text-[#141311]">
                {stats.activeIntegrationsCount}
              </div>
              <div className="text-xs text-[#57534E] mt-1">Catalog integrations</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-bold text-[#141311]">
                {stats.measuredAvgLatencyMs
                  ? `${stats.measuredAvgLatencyMs} ms`
                  : `${stats.activeChannels.length} Channels`}
              </div>
              <div className="text-xs text-[#57534E] mt-1">
                {stats.measuredAvgLatencyMs ? 'Measured avg latency' : stats.activeChannels.join(' · ')}
              </div>
            </div>
          </div>
        )}

        {pillars.length > 0 && (
          <div className="space-y-6">
            <div>
              <h2 className="font-editorial text-3xl sm:text-4xl text-[#141311]">
                {pillarsSection?.heading || 'Our Engineering Principles'}
              </h2>
              {pillarsSection?.subheading ? (
                <p className="text-sm text-[#57534E] mt-1">{pillarsSection.subheading}</p>
              ) : null}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {pillars.map((item, idx) => (
                <div
                  key={idx}
                  className="p-7 rounded-2xl bg-white border border-[#E6E0D6] space-y-2.5"
                >
                  <div className="font-mono text-xs font-semibold text-[#D94E28]">0{idx + 1}</div>
                  <h3 className="text-lg font-bold text-[#141311]">{item.title}</h3>
                  <p className="text-sm text-[#57534E] leading-relaxed">{item.description}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="p-8 rounded-2xl bg-[#141311] text-[#FAF8F5] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-editorial text-2xl sm:text-3xl">
              {settings?.companyName || 'Emperor Smart Solutions'}
            </h2>
            <p className="text-sm text-[#CFC7BA] mt-1">
              {settings?.address || 'India'} · {settings?.supportEmail || 'support@talknex.com'}
            </p>
          </div>
          <Link
            href="/contact"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#FAF8F5] text-[#141311] text-sm font-semibold shrink-0 w-fit"
          >
            <span>Get in touch</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
