'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight, Code2, MessageSquare, PhoneCall, ShieldCheck } from 'lucide-react';
import type { WebsitePageSectionData } from '../../services/api';

if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger);
}

const PIPELINE_CHAPTERS = [
  {
    step: '01',
    tag: '60-Second Install',
    title: 'Paste one script line on your website',
    description:
      'Add our lightweight script tag before </body> on WordPress, Shopify, React, or custom HTML. No extra plugins, no layout breaks, and domain allowlisting keeps every key protected.',
    icon: Code2,
    metric: '1 line · Zero rebuild'
  },
  {
    step: '02',
    tag: 'Unified Customer Entry',
    title: 'Visitors chat instantly or request Call Now',
    description:
      'Every visitor chooses how they prefer to connect: ask instant questions in website AI chat, speak directly in browser voice, or enter their mobile number for an instant callback.',
    icon: MessageSquare,
    metric: 'Chat + Voice + Call Now'
  },
  {
    step: '03',
    tag: 'WhatsApp Permission First',
    title: 'A polite WhatsApp “Hi” asks permission before calling',
    description:
      'Instead of cold-ringing visitors unannounced, EmperorNexus sends an immediate WhatsApp greeting asking to confirm. Only an affirmative YES unlocks the AI voice call.',
    icon: ShieldCheck,
    metric: 'Zero spam · 100% opt-in'
  },
  {
    step: '04',
    tag: 'Autonomous Conversion',
    title: 'Natural Hindi, Gujarati & English voice calls + instant brochure',
    description:
      'Your AI consultant answers pricing and order questions from your documents, qualifies buyer intent, books appointments, and shares your branded plan brochure and setup guides on WhatsApp.',
    icon: PhoneCall,
    metric: '24/7 multilingual desk'
  }
];

export function ScrollyPipelineSection({ section }: { section?: WebsitePageSectionData | null }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || !containerRef.current) return undefined;

    const ctx = gsap.context(() => {
      const cards = gsap.utils.toArray<HTMLElement>('[data-pipeline-step]');
      cards.forEach((card, idx) => {
        gsap.fromTo(
          card,
          { opacity: 0.45, y: 20 },
          {
            opacity: 1,
            y: 0,
            duration: 0.55,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: card,
              start: 'top 72%',
              end: 'bottom 45%',
              onEnter: () => setActiveIndex(idx),
              onEnterBack: () => setActiveIndex(idx)
            }
          }
        );
      });
    }, containerRef);

    return () => ctx.revert();
  }, []);

  const heading =
    section?.heading && !/talknex/i.test(section.heading)
      ? section.heading
      : 'One brain across voice calls, chat, and';
  const subheading =
    section?.subheading && !/talknex/i.test(section.subheading)
      ? section.subheading
      : 'every page of your website.';

  return (
    <section
      ref={containerRef}
      id="how-it-works"
      className="py-20 sm:py-28 bg-white border-b border-[#E4DFD5]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-14">
          <div className="max-w-2xl space-y-3">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#736E66]">
              03 / How EmperorNexus Works
            </p>
            <h2 className="font-editorial text-4xl sm:text-5xl text-[#141311] leading-[1.04]">
              {heading} <span className="italic text-[#6D28D9]">{subheading}</span>
            </h2>
          </div>

          <Link
            href="/register"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors w-fit"
          >
            <span>Create Your First Agent</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left Sticky Editorial Visual & Active Stage Readout */}
          <div className="lg:col-span-5 lg:sticky lg:top-28 space-y-5">
            <div className="rounded-[24px] overflow-hidden border border-[#E4DFD5] bg-[#F5F4F0] shadow-[0_24px_60px_-32px_rgba(20,19,17,0.2)]">
              <div className="aspect-[16/10] w-full overflow-hidden">
                <img
                  src="/editorial/omnichannel-desk-editorial.jpg"
                  alt="EmperorNexus sunlit executive desk with frosted glass acoustic wave prism"
                  width={1408}
                  height={768}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-5 sm:p-6 bg-[#FAF9F6] border-t border-[#E4DFD5]">
                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.12em] text-[#736E66]">
                  <span>Active Stage</span>
                  <span className="text-[#6D28D9] font-semibold">
                    {PIPELINE_CHAPTERS[activeIndex].step} / 04
                  </span>
                </div>
                <p className="mt-2 text-base font-bold text-[#141311]">
                  {PIPELINE_CHAPTERS[activeIndex].title}
                </p>
                <p className="mt-1 text-xs text-[#4B4742]">
                  {PIPELINE_CHAPTERS[activeIndex].metric}
                </p>
              </div>
            </div>
          </div>

          {/* Right Scroll-Choreographed 4 Chapters */}
          <div className="lg:col-span-7 space-y-4">
            {PIPELINE_CHAPTERS.map((item, idx) => {
              const Icon = item.icon;
              const isActive = idx === activeIndex;
              return (
                <div
                  key={item.step}
                  data-pipeline-step={item.step}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className={`rounded-2xl p-6 sm:p-7 border transition-all duration-300 ${
                    isActive
                      ? 'bg-[#FAF9F6] border-[#141311] shadow-[0_18px_40px_-28px_rgba(20,19,17,0.22)]'
                      : 'bg-white border-[#E4DFD5] hover:border-[#CFC9BD]'
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <div
                      className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 transition-colors ${
                        isActive
                          ? 'bg-[#111114] text-white'
                          : 'bg-[#F5F4F0] text-[#141311] border border-[#E4DFD5]'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#6D28D9]">
                          {item.step} · {item.tag}
                        </span>
                        <span className="font-mono text-[11px] text-[#736E66]">
                          {item.metric}
                        </span>
                      </div>
                      <h3 className="text-lg sm:text-xl font-bold text-[#141311] leading-snug">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm sm:text-[15px] text-[#4B4742] leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
