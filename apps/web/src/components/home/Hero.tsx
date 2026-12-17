'use client';

import React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight, Mic } from 'lucide-react';
import type { UseCaseModel } from '@talknex/shared';
import type { PublicPlatformStats, WebsitePageSectionData } from '../../services/api';
import { HeroAcousticStage } from './HeroAcousticStage';

interface HeroProps {
  section?: WebsitePageSectionData | null;
  stats?: PublicPlatformStats | null;
  useCases?: UseCaseModel[];
}

function sanitizeHeroCopy(value: unknown, fallback: string): string {
  if (typeof value !== 'string' || !value.trim()) return fallback;
  const lower = value.toLowerCase();
  if (lower.includes('talknex') || lower.includes('emperor smart solutions')) {
    return fallback;
  }
  return value;
}

export function Hero({ section, stats, useCases = [] }: HeroProps) {
  const openLiveVoiceWidget = () => {
    window.dispatchEvent(new CustomEvent('emperornexus:open-voice-widget'));
  };

  const content = (section?.content || {}) as Record<string, any>;
  const primaryLabel = sanitizeHeroCopy(content.primaryCtaLabel, 'Launch Your AI Desk');
  const primaryHref = sanitizeHeroCopy(content.primaryCtaHref, '/register');

  const channelsText =
    stats?.activeChannels && stats.activeChannels.length > 0
      ? stats.activeChannels.join(' · ')
      : 'Phone · WhatsApp · Web Script';

  const languagesCount = stats?.supportedLanguagesCount ?? 0;

  return (
    <section className="relative pt-28 pb-16 sm:pt-32 sm:pb-24 lg:pt-36 lg:pb-28 bg-[#F5F4F0] bg-gallery-grid border-b border-[#E4DFD5] overflow-hidden">
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center">
          {/* Left Column (5 cols): Sierra x Apple Editorial Typography + 1 Dominant CTA (Hick's Law) */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-5 space-y-6"
          >
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#736E66]">
              01 / Unified Voice, Chat &amp; Website Script
            </p>

            {/* Passes 8-Word Competitor Swap Test — Pure Ink + Italic Royal Amethyst, ZERO Rainbow Gradients */}
            <h1 className="font-editorial text-[46px] sm:text-[58px] lg:text-[64px] text-[#141311] leading-[0.98] tracking-[-0.025em]">
              Answer every visitor by voice, chat, and WhatsApp{' '}
              <span className="italic text-[#6D28D9]">in under a second.</span>
            </h1>

            <p className="text-[16px] sm:text-[17px] text-[#4B4742] leading-[1.62] max-w-lg">
              Paste one script line on your website to launch natural Hindi, Gujarati, and English
              AI voice calls, instant chat, and consent-first WhatsApp callbacks — all trained on
              your business documents.
            </p>

            {/* Hick's Law: 1 Dominant Primary Obsidian CTA + 1 Quiet Secondary Voice Trigger */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href={primaryHref}
                className="group inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white text-sm font-semibold shadow-[0_10px_28px_-10px_rgba(20,19,17,0.45)] transition-all duration-200 active:scale-[0.98]"
              >
                <span>{primaryLabel}</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>

              <button
                type="button"
                onClick={openLiveVoiceWidget}
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-full bg-white hover:bg-[#FAF9F6] border border-[#D6D0C4] hover:border-[#141311] text-[#141311] text-sm font-semibold transition-all active:scale-[0.98] cursor-pointer"
              >
                <Mic className="w-4 h-4 text-[#6D28D9]" />
                <span>Hear Riya Live</span>
              </button>
            </div>

            {/* Risk-Reversal Microcopy directly beneath CTA */}
            <p className="text-xs text-[#736E66]">
              No card required · Live on any website in 60 seconds · Instant WhatsApp brochure sharing
            </p>

            {/* Quiet Architectural Telemetry Strip */}
            <div className="pt-6 border-t border-[#E4DFD5] flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#4B4742]">
              {stats?.measuredAvgLatencyMs ? (
                <span className="font-mono font-semibold tabular-nums text-[#141311]">
                  {stats.measuredAvgLatencyMs}ms avg reply
                </span>
              ) : (
                <span className="font-medium text-[#141311]">Real-time voice &amp; chat</span>
              )}
              <span className="text-[#CFC9BD]" aria-hidden="true">
                /
              </span>
              <span>
                {languagesCount > 0
                  ? `${languagesCount} Indian & regional languages`
                  : 'Hindi · Gujarati · English'}
              </span>
              <span className="text-[#CFC9BD]" aria-hidden="true">
                /
              </span>
              <span>{channelsText}</span>
            </div>
          </motion.div>

          {/* Right Column (7 cols): Tactile Sculpture + Live Interactive Voice/CallNow/Script Stage */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-7"
          >
            <HeroAcousticStage
              useCases={useCases}
              onOpenVoiceWidget={openLiveVoiceWidget}
            />
          </motion.div>
        </div>
      </div>
    </section>
  );
}
