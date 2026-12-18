'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Play, Pause, Phone, MessageCircle, Mic, Code2, ArrowRight } from 'lucide-react';
import type { UseCaseModel } from '@talknex/shared';

type ConsoleMode = 'voice' | 'chat' | 'script';

interface LiveVoiceConsoleProps {
  useCases?: UseCaseModel[];
}

export function LiveVoiceConsole({ useCases = [] }: LiveVoiceConsoleProps) {
  const playableUseCases = useCases.filter(
    (u) => Array.isArray(u.sampleDialogue) && u.sampleDialogue.length > 0
  );

  const [selectedSlug, setSelectedSlug] = useState<string>(playableUseCases[0]?.slug || '');
  const [mode, setMode] = useState<ConsoleMode>('voice');
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeTurnIndex, setActiveTurnIndex] = useState(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const active =
    playableUseCases.find((u) => u.slug === selectedSlug) || playableUseCases[0] || null;
  const turns = Array.isArray(active?.sampleDialogue) ? active!.sampleDialogue : [];

  const stopPlayback = () => {
    setIsPlaying(false);
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  useEffect(() => {
    stopPlayback();
    setActiveTurnIndex(0);
    return () => stopPlayback();
  }, [selectedSlug, mode]);

  const speakTurn = (text: string, language?: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const langLower = String(language || '').toLowerCase();
    utterance.lang = langLower.includes('gujarati')
      ? 'gu-IN'
      : langLower.includes('hindi')
      ? 'hi-IN'
      : 'en-IN';
    utterance.rate = 1.0;
    window.speechSynthesis.speak(utterance);
  };

  const togglePlay = () => {
    if (!active || turns.length === 0) return;
    if (isPlaying) {
      stopPlayback();
      return;
    }

    setIsPlaying(true);
    let idx = 0;
    setActiveTurnIndex(0);
    speakTurn(turns[0]?.text || '', turns[0]?.language);

    timerRef.current = setInterval(() => {
      idx += 1;
      if (idx >= turns.length) {
        stopPlayback();
        return;
      }
      setActiveTurnIndex(idx);
      speakTurn(turns[idx]?.text || '', turns[idx]?.language);
    }, 4500);
  };

  const openLiveVoiceWidget = () => {
    stopPlayback();
    window.dispatchEvent(new CustomEvent('emperornexus:open-voice-widget'));
  };

  const benefits = Array.isArray(active?.benefits) ? active!.benefits.slice(0, 3) : [];

  return (
    <div className="bg-[#0B0B10] border border-white/[0.12] rounded-2xl shadow-obsidian-lg overflow-hidden">
      {/* Console Top Header */}
      <div className="px-5 py-3.5 bg-[#111118] border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span
            className={`w-2 h-2 rounded-full ${
              isPlaying ? 'bg-[#963DFF] animate-pulse' : 'bg-[#10B981]'
            }`}
          />
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#F5F5F7]">
            EmperorNexus Unified Console
          </span>
        </div>

        {/* 3-Pillar Mode Switcher */}
        <div className="inline-flex items-center p-0.5 rounded-full bg-[#050507] border border-white/[0.1]">
          <button
            type="button"
            onClick={() => setMode('voice')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
              mode === 'voice'
                ? 'bg-[#963DFF] text-white'
                : 'text-[#B4B4C2] hover:text-[#F5F5F7]'
            }`}
          >
            <Phone className="w-3 h-3" />
            <span>Voice Calls</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('chat')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
              mode === 'chat'
                ? 'bg-[#10B981] text-[#050507]'
                : 'text-[#B4B4C2] hover:text-[#F5F5F7]'
            }`}
          >
            <MessageCircle className="w-3 h-3" />
            <span>AI Chat</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('script')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
              mode === 'script'
                ? 'bg-white text-[#050507]'
                : 'text-[#B4B4C2] hover:text-[#F5F5F7]'
            }`}
          >
            <Code2 className="w-3 h-3" />
            <span>Script</span>
          </button>
        </div>
      </div>

      {/* Industry Selector Pills — Live from DB UseCase table */}
      {mode !== 'script' && playableUseCases.length > 0 && (
        <div className="px-5 py-3 border-b border-white/[0.08] flex items-center gap-2 overflow-x-auto no-scrollbar bg-[#07070A]">
          {playableUseCases.slice(0, 5).map((uc) => {
            const selected = uc.slug === active?.slug;
            return (
              <button
                key={uc.id || uc.slug}
                type="button"
                onClick={() => setSelectedSlug(uc.slug)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 transition-all cursor-pointer ${
                  selected
                    ? 'bg-[#963DFF]/20 text-[#F5F5F7] border border-[#963DFF]/60'
                    : 'bg-[#111118] text-[#B4B4C2] border border-white/[0.08] hover:text-[#F5F5F7]'
                }`}
              >
                {uc.industry}
              </button>
            );
          })}
        </div>
      )}

      {/* Body */}
      <div className="p-5 sm:p-6 space-y-5">
        {mode === 'script' ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-[#F5F5F7]">
                  1-Line Website Embed Script
                </div>
                <div className="text-xs text-[#7E7E92] mt-0.5">
                  Adds AI Chat, Live Voice Calls &amp; WhatsApp Call Now to any site
                </div>
              </div>
              <a
                href="#website-script"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#963DFF] hover:bg-[#7F22FE] text-white text-xs font-semibold transition-colors"
              >
                <span>Get Snippet</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>

            <pre className="p-4 rounded-xl bg-[#050507] border border-white/[0.1] font-mono text-xs text-[#B06EFF] overflow-x-auto leading-relaxed">
{`<script
  src="https://emperornexus.com/embed/widget.js"
  data-widget-key="enx_pub_your_workspace_key"
  async
></script>`}
            </pre>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="p-3 rounded-xl bg-[#111118] border border-white/[0.08]">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#B06EFF]">
                  Tab 1 · AI Chat
                </div>
                <p className="text-xs text-[#B4B4C2] mt-1">
                  Instant answers from your docs, pricing, and live lookups.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#111118] border border-white/[0.08]">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#10B981]">
                  Tab 2 · Call Now
                </div>
                <p className="text-xs text-[#B4B4C2] mt-1">
                  Sends WhatsApp &ldquo;Hi&rdquo; permission before calling.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#111118] border border-white/[0.08]">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#F5F5F7]">
                  Tab 3 · Live Voice
                </div>
                <p className="text-xs text-[#B4B4C2] mt-1">
                  One-click browser voice call in Hindi, Gujarati &amp; English.
                </p>
              </div>
            </div>
          </div>
        ) : active ? (
          <>
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-[#F5F5F7]">{active.title}</div>
                <div className="text-xs text-[#7E7E92] mt-0.5">
                  Channel:{' '}
                  {mode === 'chat'
                    ? 'Website & WhatsApp Unified AI Chat'
                    : 'Phone & WhatsApp AI Voice Call'}
                </div>
              </div>
              <button
                type="button"
                onClick={togglePlay}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#963DFF] hover:bg-[#7F22FE] text-white text-xs font-semibold transition-all active:scale-95 cursor-pointer shrink-0"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? 'Pause' : 'Play Sample'}</span>
              </button>
            </div>

            <div className="space-y-2.5 max-h-[240px] overflow-y-auto pr-1">
              {turns.map((turn: any, idx: number) => {
                const speakerLower = String(turn.speaker || '').toLowerCase();
                const isAgent =
                  speakerLower.includes('ai') ||
                  speakerLower.includes('agent') ||
                  speakerLower.includes('emperornexus') ||
                  speakerLower.includes('talknex');
                const cleanSpeaker = isAgent
                  ? String(turn.speaker || 'EmperorNexus AI').replace(/talknex/gi, 'EmperorNexus')
                  : turn.speaker;
                const isHighlighted = isPlaying && idx === activeTurnIndex;
                return (
                  <div
                    key={idx}
                    className={`p-3.5 rounded-xl text-[13.5px] leading-relaxed border transition-all ${
                      isHighlighted
                        ? 'border-[#963DFF] bg-[#963DFF]/15'
                        : isAgent
                        ? 'border-white/[0.08] bg-[#111118]'
                        : 'border-white/[0.06] bg-[#161620]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#7E7E92] mb-1">
                      <span className={isAgent ? 'text-[#B06EFF]' : 'text-[#10B981]'}>
                        {cleanSpeaker}
                      </span>
                      <span className="font-mono">
                        {turn.language || ''} {turn.time ? `· ${turn.time}` : ''}
                      </span>
                    </div>
                    <p className="text-[#F5F5F7]">{turn.text}</p>
                  </div>
                );
              })}
            </div>

            {benefits.length > 0 && (
              <div className="pt-4 border-t border-white/[0.08] grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {benefits.map((b, i) => (
                  <div
                    key={i}
                    className="px-3 py-2 rounded-lg bg-[#111118] border border-white/[0.08] text-[11.5px] text-[#B4B4C2] leading-snug"
                  >
                    {String(b)}
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="py-10 text-center space-y-3">
            <p className="text-sm text-[#B4B4C2]">
              Speak or chat directly with the live EmperorNexus assistant in Hindi, Gujarati, or English.
            </p>
          </div>
        )}

        <div className="pt-4 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <a
              href="#call-now"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#10B981] hover:underline"
            >
              <span>Request WhatsApp Call Now</span>
            </a>
            <Link
              href="/demo-studio"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B4B4C2] hover:text-[#F5F5F7]"
            >
              <span>Open 15-Industry Studio</span>
            </Link>
          </div>
          <button
            type="button"
            onClick={openLiveVoiceWidget}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#B06EFF] hover:text-[#963DFF] cursor-pointer"
          >
            <Mic className="w-3.5 h-3.5" />
            <span>Start live mic conversation &rarr;</span>
          </button>
        </div>
      </div>
    </div>
  );
}
