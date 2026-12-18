'use client';

import React from 'react';
import Link from 'next/link';
import { Mic, ArrowRight } from 'lucide-react';
import type { UseCaseModel } from '@talknex/shared';
import type { PublicPlatformStats, WebsitePageSectionData } from '../../services/api';
import { LiveVoiceConsole } from './LiveVoiceConsole';

interface HeroProps {
  section?: WebsitePageSectionData | null;
  stats?: PublicPlatformStats | null;
  useCases?: UseCaseModel[];
}

export function Hero({ section, stats, useCases = [] }: HeroProps) {
  const openLiveVoiceWidget = () => {
    window.dispatchEvent(new CustomEvent('talknex:open-voice-widget'));
  };

  const content = (section?.content || {}) as Record<string, any>;
  const eyebrow =
    typeof content.eyebrow === 'string' && content.eyebrow
      ? content.eyebrow
      : 'Phone & WhatsApp Voice Agents · Built for India';
  const heading = section?.heading || 'Every lead called in seconds, in the';
  const subheading = section?.subheading || 'language they trust.';
  const description =
    typeof content.description === 'string' && content.description
      ? content.description
      : 'Natural Hindi, Gujarati, and English voice agents that qualify buyers, book visits, and follow up on WhatsApp — automatically.';
  const primaryLabel =
    typeof content.primaryCtaLabel === 'string' && content.primaryCtaLabel
      ? content.primaryCtaLabel
      : 'Start free workspace';
  const primaryHref =
    typeof content.primaryCtaHref === 'string' && content.primaryCtaHref
      ? content.primaryCtaHref
      : '/register';
  const secondaryLabel =
    typeof content.secondaryCtaLabel === 'string' && content.secondaryCtaLabel
      ? content.secondaryCtaLabel
      : 'Talk to Emperor Nexus live';

  const channelsText =
    stats?.activeChannels && stats.activeChannels.length > 0
      ? stats.activeChannels.join(' + ')
      : 'Phone + WhatsApp';

  const languagesCount = stats?.supportedLanguagesCount ?? 0;

  return (
    <section className="pt-28 pb-16 sm:pt-32 sm:pb-20 lg:pt-36 lg:pb-24 bg-[#FAF8F5] border-b border-[#E6E0D6]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Column (5 cols): Calm Editorial Typography + Distinct CTAs */}
          <div className="lg:col-span-5 space-y-6">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#78716C]">
              {eyebrow}
            </p>

            <h1 className="font-editorial text-[46px] sm:text-[56px] lg:text-[62px] text-[#141311] leading-[1.03] tracking-[-0.025em]">
              {heading}{' '}
              <span className="italic text-[#D94E28]">{subheading}</span>
            </h1>

            <p className="text-[15.5px] sm:text-base text-[#57534E] leading-relaxed max-w-lg">
              {description}
            </p>

            {/* Two Distinct Working CTAs */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href={primaryHref}
                className="group inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] text-sm font-semibold transition-all active:scale-[0.98]"
              >
                <span>{primaryLabel}</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>

              <button
                type="button"
                onClick={openLiveVoiceWidget}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-white hover:bg-[#F3EFE8] border border-[#E6E0D6] hover:border-[#CFC7BA] text-[#141311] text-sm font-semibold transition-all active:scale-[0.98] cursor-pointer"
              >
                <Mic className="w-4 h-4 text-[#D94E28]" />
                <span>{secondaryLabel}</span>
              </button>
            </div>

            {/* Minimal Hairline-Divided Trust Strip — 100% Live API Telemetry */}
            <div className="pt-5 border-t border-[#E6E0D6] flex flex-wrap items-center gap-x-5 gap-y-2 text-[12.5px] text-[#3D3A35] font-medium">
              {stats?.measuredAvgLatencyMs ? (
                <span className="font-mono tabular-nums text-[#141311]">
                  {stats.measuredAvgLatencyMs}ms avg latency
                </span>
              ) : (
                <span className="text-[#141311]">Live voice pipeline</span>
              )}
              <span className="text-[#CFC7BA]" aria-hidden="true">|</span>
              <span>
                {languagesCount > 0
                  ? `${languagesCount} active languages`
                  : 'Hindi · Gujarati · English'}
              </span>
              <span className="text-[#CFC7BA]" aria-hidden="true">|</span>
              <span>{channelsText}</span>
            </div>
          </div>

          {/* Right Column (7 cols): Tactile Interactive Dual-Channel Voice Console */}
          <div className="lg:col-span-7">
            <LiveVoiceConsole useCases={useCases} />
          </div>
        </div>
      </div>
    </section>
  );
}
