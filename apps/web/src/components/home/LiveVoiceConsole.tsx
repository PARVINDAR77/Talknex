'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, Phone, MessageCircle, Mic } from 'lucide-react';
import type { UseCaseModel } from '@talknex/shared';

type ChannelKey = 'phone' | 'whatsapp';

interface LiveVoiceConsoleProps {
  useCases?: UseCaseModel[];
}

export function LiveVoiceConsole({ useCases = [] }: LiveVoiceConsoleProps) {
  const playableUseCases = useCases.filter(
    (u) => Array.isArray(u.sampleDialogue) && u.sampleDialogue.length > 0
  );

  const [selectedSlug, setSelectedSlug] = useState<string>(playableUseCases[0]?.slug || '');
  const [channel, setChannel] = useState<ChannelKey>('phone');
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
  }, [selectedSlug, channel]);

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
    window.dispatchEvent(new CustomEvent('talknex:open-voice-widget'));
  };

  const benefits = Array.isArray(active?.benefits) ? active!.benefits.slice(0, 3) : [];

  return (
    <div className="bg-white border border-[#E6E0D6] rounded-2xl shadow-paper-lg overflow-hidden">
      {/* Console Top Header */}
      <div className="px-5 py-3.5 bg-[#FAF8F5] border-b border-[#E6E0D6] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span
            className={`w-2 h-2 rounded-full ${
              isPlaying ? 'bg-[#D94E28] animate-pulse' : 'bg-[#166534]'
            }`}
          />
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#141311]">
            Interactive Playbook Preview
          </span>
        </div>

        {/* Channel Selector */}
        <div className="inline-flex items-center p-0.5 rounded-full bg-[#F3EFE8] border border-[#E6E0D6]">
          <button
            type="button"
            onClick={() => setChannel('phone')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
              channel === 'phone'
                ? 'bg-[#141311] text-[#FAF8F5]'
                : 'text-[#57534E] hover:text-[#141311]'
            }`}
          >
            <Phone className="w-3 h-3" />
            <span>Phone SIP</span>
          </button>
          <button
            type="button"
            onClick={() => setChannel('whatsapp')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
              channel === 'whatsapp'
                ? 'bg-[#166534] text-white'
                : 'text-[#57534E] hover:text-[#141311]'
            }`}
          >
            <MessageCircle className="w-3 h-3" />
            <span>WhatsApp Voice</span>
          </button>
        </div>
      </div>

      {/* Industry Selector Pills — Live from DB UseCase table */}
      {playableUseCases.length > 0 && (
        <div className="px-5 py-3 border-b border-[#E6E0D6] flex items-center gap-2 overflow-x-auto no-scrollbar">
          {playableUseCases.slice(0, 5).map((uc) => {
            const selected = uc.slug === active?.slug;
            return (
              <button
                key={uc.id || uc.slug}
                type="button"
                onClick={() => setSelectedSlug(uc.slug)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 transition-all cursor-pointer ${
                  selected
                    ? 'bg-[#141311] text-[#FAF8F5]'
                    : 'bg-[#FAF8F5] text-[#57534E] border border-[#E6E0D6] hover:text-[#141311]'
                }`}
              >
                {uc.industry}
              </button>
            );
          })}
        </div>
      )}

      {/* Dialogue Transcript Body */}
      <div className="p-5 sm:p-6 space-y-5">
        {active ? (
          <>
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-[#141311]">{active.title}</div>
                <div className="text-xs text-[#78716C] mt-0.5">
                  Channel: {channel === 'whatsapp' ? 'WhatsApp Business Calling' : 'Indian SIP Phone Line'}
                </div>
              </div>
              <button
                type="button"
                onClick={togglePlay}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#D94E28] hover:bg-[#BF3F1D] text-white text-xs font-semibold transition-all active:scale-95 cursor-pointer shrink-0"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? 'Pause' : 'Play Sample'}</span>
              </button>
            </div>

            <div className="space-y-2.5 max-h-[240px] overflow-y-auto pr-1">
              {turns.map((turn: any, idx: number) => {
                const isAgent =
                  String(turn.speaker || '').toLowerCase().includes('ai') ||
                  String(turn.speaker || '').toLowerCase().includes('agent') ||
                  String(turn.speaker || '').toLowerCase().includes('talknex');
                const isHighlighted = isPlaying && idx === activeTurnIndex;
                return (
                  <div
                    key={idx}
                    className={`p-3.5 rounded-xl text-[13.5px] leading-relaxed border transition-all ${
                      isHighlighted
                        ? 'border-[#D94E28] bg-[#FDF0EC]/60'
                        : isAgent
                        ? 'border-[#E6E0D6] bg-[#FAF8F5]'
                        : 'border-[#E6E0D6] bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#78716C] mb-1">
                      <span className={isAgent ? 'text-[#D94E28]' : 'text-[#141311]'}>
                        {turn.speaker}
                      </span>
                      <span className="font-mono">
                        {turn.language || ''} {turn.time ? `· ${turn.time}` : ''}
                      </span>
                    </div>
                    <p className="text-[#141311]">{turn.text}</p>
                  </div>
                );
              })}
            </div>

            {benefits.length > 0 && (
              <div className="pt-4 border-t border-[#E6E0D6] grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {benefits.map((b, i) => (
                  <div
                    key={i}
                    className="px-3 py-2 rounded-lg bg-[#FAF8F5] border border-[#E6E0D6] text-[11.5px] text-[#3D3A35] leading-snug"
                  >
                    {String(b)}
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="py-10 text-center space-y-3">
            <p className="text-sm text-[#57534E]">
              Try speaking directly with the live Emperor Nexus voice assistant in Hindi, Gujarati, or English.
            </p>
          </div>
        )}

        <div className="pt-4 border-t border-[#E6E0D6] flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-[#78716C]">
            Want to test real two-way voice responses right now?
          </span>
          <button
            type="button"
            onClick={openLiveVoiceWidget}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#D94E28] hover:text-[#BF3F1D] cursor-pointer"
          >
            <Mic className="w-3.5 h-3.5" />
            <span>Start live mic conversation &rarr;</span>
          </button>
        </div>
      </div>
    </div>
  );
}
