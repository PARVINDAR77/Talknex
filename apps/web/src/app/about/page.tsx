import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { api, findSection } from '../../services/api';

export const dynamic = 'force-dynamic';

function cleanCopy(val: string | null | undefined, fallback = ''): string {
  const s = (val || fallback).trim();
  return s
    .replace(/talknex/gi, 'EmperorNexus')
    .replace(/emperor smart solutions/gi, 'EmperorNexus');
}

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

  const supportEmail =
    settings?.supportEmail && !settings.supportEmail.toLowerCase().includes('talknex')
      ? settings.supportEmail
      : 'support@emperornexus.com';

  return (
    <div className="min-h-screen bg-[#F5F4F0] text-[#141311] pt-28 pb-24">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
        <div className="max-w-3xl space-y-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#6D28D9]">
            {cleanCopy(hero?.content?.eyebrow, 'About EmperorNexus')}
          </p>
          <h1 className="font-editorial text-4xl sm:text-6xl leading-[1.05]">
            {cleanCopy(hero?.heading, 'Built for the way modern')}{' '}
            <span className="text-[#6D28D9]">
              {cleanCopy(hero?.subheading, 'teams talk and sell.')}
            </span>
          </h1>
          <p className="text-base sm:text-lg text-[#4B4742] leading-relaxed">
            {cleanCopy(
              hero?.content?.description || page?.description,
              'EmperorNexus unifies AI voice calls, AI website & WhatsApp chat, and a 1-line copy-paste website script into one production platform.'
            )}
          </p>
        </div>

        {stats && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 p-6 rounded-2xl bg-[#F5F4F0] border border-[#E4DFD5]">
            <div>
              <div className="font-mono text-2xl font-bold text-[#141311]">
                {stats.supportedLanguagesCount}
              </div>
              <div className="text-xs text-[#736E66] mt-1">Active AI languages</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-bold text-[#141311]">
                {stats.activeUseCasesCount}
              </div>
              <div className="text-xs text-[#736E66] mt-1">Industry playbooks</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-bold text-[#141311]">
                {stats.activeIntegrationsCount}
              </div>
              <div className="text-xs text-[#736E66] mt-1">Catalog integrations</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-bold text-[#0F766E]">
                {stats.measuredAvgLatencyMs
                  ? `${stats.measuredAvgLatencyMs} ms`
                  : `${stats.activeChannels.length} Channels`}
              </div>
              <div className="text-xs text-[#736E66] mt-1">
                {stats.measuredAvgLatencyMs ? 'Measured avg latency' : stats.activeChannels.join(' · ')}
              </div>
            </div>
          </div>
        )}

        {pillars.length > 0 && (
          <div className="space-y-6">
            <div>
              <h2 className="font-editorial text-3xl sm:text-4xl text-[#141311]">
                {cleanCopy(pillarsSection?.heading, 'Our Core Principles')}
              </h2>
              {pillarsSection?.subheading ? (
                <p className="text-sm text-[#4B4742] mt-1">
                  {cleanCopy(pillarsSection.subheading)}
                </p>
              ) : null}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {pillars.map((item, idx) => (
                <div
                  key={idx}
                  className="p-7 rounded-2xl bg-white border border-[#E4DFD5] space-y-2.5"
                >
                  <div className="font-mono text-xs font-semibold text-[#6D28D9]">0{idx + 1}</div>
                  <h3 className="text-lg font-bold text-[#141311]">{cleanCopy(item.title)}</h3>
                  <p className="text-sm text-[#4B4742] leading-relaxed">
                    {cleanCopy(item.description)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="p-8 rounded-2xl bg-white border border-[#6D28D9]/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-editorial text-2xl sm:text-3xl text-[#141311]">
              EmperorNexus
            </h2>
            <p className="text-sm text-[#4B4742] mt-1">
              {settings?.address || 'India'} · {supportEmail}
            </p>
          </div>
          <Link
            href="/contact"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white text-sm font-semibold shrink-0 w-fit transition-colors"
          >
            <span>Get in touch</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
