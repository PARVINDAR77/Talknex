'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowUpRight, Check, Code2, Copy, Mic, PhoneCall, Volume2 } from 'lucide-react';
import type { UseCaseModel } from '@talknex/shared';

interface HeroAcousticStageProps {
  useCases?: UseCaseModel[];
  onOpenVoiceWidget: () => void;
}

const QUICK_SNIPPET = `<script src="https://emperornexus.com/embed/widget.js" data-widget-key="enx_pub_your_key" async></script>`;

export function HeroAcousticStage({
  useCases = [],
  onOpenVoiceWidget
}: HeroAcousticStageProps) {
  const [activeMode, setActiveMode] = useState<'voice' | 'callnow' | 'script'>('voice');
  const [copied, setCopied] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return undefined;

    const canvas = canvasRef.current;
    const container = stageRef.current;
    if (!canvas || !container) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let rafId = 0;
    let visible = true;
    let t = 0;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const observer = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.1 }
    );
    observer.observe(container);
    window.addEventListener('resize', resize);

    const draw = () => {
      if (visible) {
        const width = container.clientWidth;
        const height = container.clientHeight;
        ctx.clearRect(0, 0, width, height);

        const cx = width * 0.5 + pointerRef.current.x * 14;
        const cy = height * 0.44 + pointerRef.current.y * 10;
        const baseRadius = Math.min(width, height) * 0.25;

        // Subtle interactive 3D-projected concentric acoustic rings hovering over sculpture
        for (let ring = 0; ring < 4; ring++) {
          const r = baseRadius * (0.68 + ring * 0.22);
          ctx.beginPath();
          const segments = 96;
          for (let i = 0; i <= segments; i++) {
            const theta = (i / segments) * Math.PI * 2;
            const wave =
              Math.sin(theta * 3 + t * (1.25 + ring * 0.22)) * (3.5 + ring * 1.4) +
              Math.cos(theta * 5 - t * 0.9) * 2.2;
            const px = cx + Math.cos(theta) * (r + wave);
            const py = cy + Math.sin(theta) * ((r + wave) * 0.78);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.strokeStyle =
            ring === 1
              ? 'rgba(109, 40, 217, 0.28)'
              : ring === 2
                ? 'rgba(15, 118, 110, 0.22)'
                : 'rgba(20, 19, 17, 0.14)';
          ctx.lineWidth = ring === 1 ? 1.5 : 1;
          ctx.stroke();
        }
        t += 0.018;
      }
      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, []);

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(QUICK_SNIPPET);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const featuredIndustry = useCases[0]?.industry || 'Sales & Support';

  return (
    <div
      ref={stageRef}
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        pointerRef.current = {
          x: ((e.clientX - rect.left) / rect.width - 0.5) * 2,
          y: ((e.clientY - rect.top) / rect.height - 0.5) * 2
        };
      }}
      onMouseLeave={() => {
        pointerRef.current = { x: 0, y: 0 };
      }}
      className="relative rounded-[28px] overflow-hidden bg-[#ECE8DF] border border-[#DFD9CE] shadow-[0_32px_80px_-36px_rgba(20,19,17,0.28)]"
    >
      {/* Instant SSR Editorial Hero Photography (LCP <= 1.2s) */}
      <div className="relative aspect-[4/3] sm:aspect-[16/11] w-full overflow-hidden">
        <img
          src="/editorial/hero-acoustic-sculpture.jpg"
          alt="EmperorNexus acoustic ceramic and smoked glass voice sculpture on travertine stone"
          width={1408}
          height={1056}
          className="w-full h-full object-cover object-center scale-[1.01]"
        />

        {/* Subtle interactive acoustic wave canvas layered cleanly over sculpture */}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full"
        />

        {/* Soft bottom gradient legibility veil */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#141311]/55 via-[#141311]/15 to-transparent"
        />

        {/* Top Live Status Pill */}
        <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FAF9F6]/92 backdrop-blur-md border border-white/60 shadow-sm text-[11px] font-medium text-[#141311]">
            <span className="w-2 h-2 rounded-full bg-[#0F766E] animate-pulse" />
            <span className="font-mono uppercase tracking-[0.08em] text-[10px] text-[#4B4742]">
              Riya · Live Desk
            </span>
            <span className="text-[#BDB5A6]">|</span>
            <span className="text-[#141311] font-semibold">{featuredIndustry}</span>
          </div>

          <Link
            href="/demo-studio"
            className="hidden sm:inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#111114]/90 hover:bg-[#111114] backdrop-blur-md text-white text-[11px] font-semibold transition-colors"
          >
            <span>15 Industry Voices</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Bottom Floating Frosted-Paper Interactive Command Dock */}
        <div className="absolute inset-x-4 bottom-4">
          <div className="rounded-2xl bg-[#FAF9F6]/95 backdrop-blur-xl border border-white/80 shadow-[0_20px_48px_-16px_rgba(20,19,17,0.32)] p-3.5 sm:p-4 space-y-3">
            {/* Tactile Segmented Mode Switcher (framer-motion layoutId) */}
            <div
              role="tablist"
              aria-label="Preview EmperorNexus capabilities"
              className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#ECE8DF]"
            >
              {[
                { id: 'voice' as const, label: 'AI Voice', icon: Mic },
                { id: 'callnow' as const, label: 'Call Now', icon: PhoneCall },
                { id: 'script' as const, label: '1-Line Script', icon: Code2 }
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveMode(tab.id)}
                    className={`relative flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      active ? 'text-[#141311]' : 'text-[#5E5952] hover:text-[#141311]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="hero-stage-tab"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="absolute inset-0 rounded-lg bg-white shadow-sm border border-[#E4DFD5]"
                      />
                    )}
                    <Icon className="relative z-10 w-3.5 h-3.5" />
                    <span className="relative z-10 truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Active Mode Interactive Body */}
            <AnimatePresence mode="wait">
              {activeMode === 'voice' && (
                <motion.div
                  key="voice"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-0.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex items-center gap-[3px] h-8 px-2.5 rounded-xl bg-[#111114] shrink-0">
                      {[0.4, 0.9, 0.65, 1, 0.55, 0.85, 0.45].map((h, i) => (
                        <span
                          key={i}
                          className="w-[2.5px] rounded-full bg-white animate-acoustic"
                          style={{ height: `${Math.round(h * 18)}px`, animationDelay: `${i * 0.12}s` }}
                        />
                      ))}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#141311] truncate">
                        Speak live in Hindi, Gujarati, Hinglish, or English
                      </p>
                      <p className="text-[11px] text-[#736E66] truncate">
                        Natural barge-in · Books demos · Sends brochures on WhatsApp
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenVoiceWidget}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors shrink-0 cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Talk Live Now</span>
                  </button>
                </motion.div>
              )}

              {activeMode === 'callnow' && (
                <motion.div
                  key="callnow"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-0.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#141311]">
                      Consent-first WhatsApp &ldquo;Hi&rdquo; before every AI voice call
                    </p>
                    <p className="text-[11px] text-[#736E66]">
                      Visitor taps Call Now → receives WhatsApp greeting → replies YES → AI rings instantly.
                    </p>
                  </div>
                  <a
                    href="#call-now"
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-[#0F766E] hover:bg-[#0B5E58] text-white text-xs font-semibold transition-colors shrink-0"
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    <span>Try Call Now</span>
                  </a>
                </motion.div>
              )}

              {activeMode === 'script' && (
                <motion.div
                  key="script"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[#111114] px-3 py-2"
                >
                  <code className="font-mono text-[11px] text-[#E6E2DA] truncate">
                    {QUICK_SNIPPET}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopySnippet}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                  >
                    {copied ? <Check className="w-3 h-3 text-[#10B981]" /> : <Copy className="w-3 h-3" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}
