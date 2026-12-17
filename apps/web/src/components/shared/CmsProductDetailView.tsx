import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { api, findSection } from '../../services/api';

function cleanCopy(val: string | null | undefined, fallback = ''): string {
  return (val || fallback)
    .replace(/talknex/gi, 'EmperorNexus')
    .replace(/emperor smart solutions/gi, 'EmperorNexus');
}

export async function CmsProductDetailView({ slug }: { slug: string }) {
  const [page, stats] = await Promise.all([
    api.getPageBySlug(slug),
    api.getPlatformStats()
  ]);

  const overview = findSection(page, 'overview');
  const content = (overview?.content || {}) as Record<string, any>;
  const features: Array<{ title: string; description: string }> = Array.isArray(content.features)
    ? content.features
    : [];

  return (
    <div className="min-h-screen bg-[#F5F4F0] text-[#141311] pt-28 pb-24">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
        <Link
          href="/product"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4B4742] hover:text-[#141311]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Product Suite</span>
        </Link>

        <div className="max-w-3xl space-y-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#6D28D9]">
            {cleanCopy(content.eyebrow || page?.title, 'EmperorNexus Platform')}
          </p>
          <h1 className="font-editorial text-4xl sm:text-6xl leading-[1.05]">
            {cleanCopy(overview?.heading || page?.title, 'EmperorNexus Module')}{' '}
            {overview?.subheading ? (
              <span className="text-[#6D28D9]">{cleanCopy(overview.subheading)}</span>
            ) : null}
          </h1>
          <p className="text-base sm:text-lg text-[#4B4742] leading-relaxed">
            {cleanCopy(content.description || page?.description)}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href="/register"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white text-sm font-semibold shadow-[0_10px_28px_-10px_rgba(20,19,17,0.35)] transition-colors"
            >
              <span>Start free workspace</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/book-demo"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white border border-[#DFD9CE] hover:border-[#141311]/50 text-[#141311] text-sm font-semibold transition-colors"
            >
              <span>Book live walkthrough</span>
            </Link>
          </div>
        </div>

        {stats && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 p-6 rounded-2xl bg-[#F5F4F0] border border-[#E4DFD5]">
            <div>
              <div className="font-mono text-xl font-bold text-[#141311]">
                {stats.supportedLanguagesCount > 0 ? stats.supportedLanguagesCount : 'Multilingual'}
              </div>
              <div className="text-xs text-[#736E66] mt-0.5">Active AI languages</div>
            </div>
            <div>
              <div className="font-mono text-xl font-bold text-[#141311]">
                {stats.activeChannels.length}
              </div>
              <div className="text-xs text-[#736E66] mt-0.5">
                {stats.activeChannels.join(' · ') || 'Voice & chat channels'}
              </div>
            </div>
            <div>
              <div className="font-mono text-xl font-bold text-[#141311]">
                {stats.activeIntegrationsCount}
              </div>
              <div className="text-xs text-[#736E66] mt-0.5">Catalog integrations</div>
            </div>
            <div>
              <div className="font-mono text-xl font-bold text-[#0F766E]">
                {stats.measuredAvgLatencyMs
                  ? `${stats.measuredAvgLatencyMs} ms`
                  : `${stats.activePlansCount} Plans`}
              </div>
              <div className="text-xs text-[#736E66] mt-0.5">
                {stats.measuredAvgLatencyMs ? 'Measured avg latency' : 'Active workspace tiers'}
              </div>
            </div>
          </div>
        )}

        {features.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {features.map((feat, idx) => (
              <div
                key={idx}
                className="p-7 rounded-2xl bg-white border border-[#E4DFD5] space-y-3"
              >
                <div className="w-8 h-8 rounded-full bg-[#0F766E]/10 text-[#0F766E] flex items-center justify-center">
                  <Check className="w-4 h-4" />
                </div>
                <h2 className="text-lg font-bold text-[#141311]">{cleanCopy(feat.title)}</h2>
                <p className="text-sm text-[#4B4742] leading-relaxed">
                  {cleanCopy(feat.description)}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
