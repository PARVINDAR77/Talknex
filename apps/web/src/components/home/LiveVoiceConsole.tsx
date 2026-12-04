'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, Phone, MessageCircle, Check, Mic } from 'lucide-react';

type IndustryKey = 'real-estate' | 'ecommerce' | 'healthcare';
type LanguageKey = 'hindi' | 'gujarati' | 'english';
type ChannelKey = 'phone' | 'whatsapp';

interface DialogueTurn {
  speaker: 'agent' | 'customer';
  text: string;
  atSecond: number;
}

interface Scenario {
  durationSec: number;
  score: number;
  grade: 'HOT' | 'QUALIFIED';
  turns: DialogueTurn[];
  fields: { label: string; value: string; revealAt: number }[];
}

const SCENARIOS: Record<IndustryKey, Record<LanguageKey, Scenario>> = {
  'real-estate': {
    hindi: {
      durationSec: 24,
      score: 91,
      grade: 'HOT',
      turns: [
        {
          speaker: 'agent',
          text: 'Namaste Rahul ji, TalkNex Properties se baat kar rahi hoon — SG Highway par 3 BHK ke liye aapne enquiry ki thi?',
          atSecond: 0
        },
        {
          speaker: 'customer',
          text: 'Haan ji, budget around 75 lakhs hai, Saturday afternoon visit kar sakte hain.',
          atSecond: 7
        },
        {
          speaker: 'agent',
          text: 'Bahut badhiya! Saturday 3:00 PM ka slot confirm kar diya hai aur brochure WhatsApp par bhej diya hai.',
          atSecond: 14
        }
      ],
      fields: [
        { label: 'Budget', value: '₹75L', revealAt: 8 },
        { label: 'Need', value: '3 BHK · SG Highway', revealAt: 2 },
        { label: 'Site Visit', value: 'Sat 3:00 PM', revealAt: 15 },
        { label: 'WhatsApp', value: 'Brochure Sent', revealAt: 18 }
      ]
    },
    gujarati: {
      durationSec: 24,
      score: 93,
      grade: 'HOT',
      turns: [
        {
          speaker: 'agent',
          text: 'નમસ્તે પટેલ સાહેબ! એસ.જી. હાઈવે પર 3 BHK ફ્લેટની ઈન્ક્વાયરી માટે કૉલ કર્યો છે — તમારું બજેટ કેટલું છે?',
          atSecond: 0
        },
        {
          speaker: 'customer',
          text: 'અમારું બજેટ 80 લાખ આસપાસ છે, શનિવારે બપોરે સાઈટ વિઝિટ થઈ શકે?',
          atSecond: 7
        },
        {
          speaker: 'agent',
          text: 'ચોક્કસ! શનિવાર બપોરે 3:00 વાગ્યાની વિઝિટ બુક કરી દીધી છે અને બ્રોશર WhatsApp પર મોકલી આપ્યું છે.',
          atSecond: 14
        }
      ],
      fields: [
        { label: 'Budget', value: '₹80L', revealAt: 8 },
        { label: 'Need', value: '3 BHK · Ahmedabad', revealAt: 2 },
        { label: 'Site Visit', value: 'Sat 3:00 PM', revealAt: 15 },
        { label: 'WhatsApp', value: 'Brochure Sent', revealAt: 18 }
      ]
    },
    english: {
      durationSec: 22,
      score: 90,
      grade: 'HOT',
      turns: [
        {
          speaker: 'agent',
          text: 'Hello Rahul, calling from Horizon Realty about your 3 BHK inquiry on SG Highway. Are you looking to move in this quarter?',
          atSecond: 0
        },
        {
          speaker: 'customer',
          text: 'Yes, my budget is around 75 lakhs. Saturday afternoon works well for a site tour.',
          atSecond: 7
        },
        {
          speaker: 'agent',
          text: 'Confirmed for Saturday at 3:00 PM. I have also sent the floor plan and pin to your WhatsApp.',
          atSecond: 14
        }
      ],
      fields: [
        { label: 'Budget', value: '₹75L', revealAt: 8 },
        { label: 'Need', value: '3 BHK · Ready to Move', revealAt: 2 },
        { label: 'Site Visit', value: 'Sat 3:00 PM', revealAt: 15 },
        { label: 'WhatsApp', value: 'Floor Plan Sent', revealAt: 17 }
      ]
    }
  },
  ecommerce: {
    hindi: {
      durationSec: 20,
      score: 96,
      grade: 'QUALIFIED',
      turns: [
        {
          speaker: 'agent',
          text: 'Namaste Priya ji, LoomCraft se bol rahi hoon — aapka ₹2,499 ka Cash on Delivery order confirm karne ke liye call kiya hai.',
          atSecond: 0
        },
        {
          speaker: 'customer',
          text: 'Haan confirm hai, bas delivery shaam 5 baje ke baad karwana.',
          atSecond: 7
        },
        {
          speaker: 'agent',
          text: 'Noted Priya ji! Shaam ka slot lock kar diya hai aur tracking link WhatsApp par share ho gaya hai.',
          atSecond: 13
        }
      ],
      fields: [
        { label: 'Order', value: '₹2,499 · COD', revealAt: 2 },
        { label: 'Status', value: 'Confirmed', revealAt: 8 },
        { label: 'Slot', value: 'After 5:00 PM', revealAt: 10 },
        { label: 'WhatsApp', value: 'Tracking Sent', revealAt: 15 }
      ]
    },
    gujarati: {
      durationSec: 20,
      score: 95,
      grade: 'QUALIFIED',
      turns: [
        {
          speaker: 'agent',
          text: 'નમસ્તે પ્રિયાબેન, LoomCraft તરફથી તમારો ₹2,499 નો કેશ ઓન ડિલિવરી ઓર્ડર કન્ફર્મ કરવા કૉલ કર્યો છે.',
          atSecond: 0
        },
        {
          speaker: 'customer',
          text: 'હા ઓર્ડર કન્ફર્મ છે, સાંજે 5 વાગ્યા પછી ડિલિવરી મોકલજો.',
          atSecond: 7
        },
        {
          speaker: 'agent',
          text: 'સરસ! સાંજનો સ્લોટ નોંધી લીધો છે અને ટ્રેકિંગ લિંક WhatsApp પર મોકલી દીધી છે.',
          atSecond: 13
        }
      ],
      fields: [
        { label: 'Order', value: '₹2,499 · COD', revealAt: 2 },
        { label: 'Status', value: 'Confirmed', revealAt: 8 },
        { label: 'Slot', value: 'After 5:00 PM', revealAt: 10 },
        { label: 'WhatsApp', value: 'Tracking Sent', revealAt: 15 }
      ]
    },
    english: {
      durationSec: 20,
      score: 96,
      grade: 'QUALIFIED',
      turns: [
        {
          speaker: 'agent',
          text: 'Hi Priya, calling from LoomCraft to verify your ₹2,499 Cash on Delivery order before dispatch.',
          atSecond: 0
        },
        {
          speaker: 'customer',
          text: 'Yes, please ship it. Delivery after 5 PM at my Andheri address works best.',
          atSecond: 7
        },
        {
          speaker: 'agent',
          text: 'Confirmed for evening delivery. Your live tracking link has been sent on WhatsApp.',
          atSecond: 13
        }
      ],
      fields: [
        { label: 'Order', value: '₹2,499 · COD', revealAt: 2 },
        { label: 'Status', value: 'Verified', revealAt: 8 },
        { label: 'Window', value: 'Post 5:00 PM', revealAt: 10 },
        { label: 'WhatsApp', value: 'Tracking Sent', revealAt: 15 }
      ]
    }
  },
  healthcare: {
    hindi: {
      durationSec: 21,
      score: 94,
      grade: 'QUALIFIED',
      turns: [
        {
          speaker: 'agent',
          text: 'Namaste Amit ji, CarePlus Clinic se bol rahi hoon — kal subah Dr. Sharma ke saath appointment confirm karni thi.',
          atSecond: 0
        },
        {
          speaker: 'customer',
          text: 'Haan, 11:30 baje ka slot theek rahega.',
          atSecond: 7
        },
        {
          speaker: 'agent',
          text: '11:30 AM book ho gaya hai. Clinic location aur token number WhatsApp par bhej diya hai.',
          atSecond: 13
        }
      ],
      fields: [
        { label: 'Doctor', value: 'Dr. Sharma', revealAt: 2 },
        { label: 'Slot', value: 'Tomorrow 11:30 AM', revealAt: 8 },
        { label: 'Token', value: '#A-14 Locked', revealAt: 14 },
        { label: 'WhatsApp', value: 'Reminder Sent', revealAt: 16 }
      ]
    },
    gujarati: {
      durationSec: 21,
      score: 94,
      grade: 'QUALIFIED',
      turns: [
        {
          speaker: 'agent',
          text: 'નમસ્તે અમિતભાઈ, CarePlus ક્લિનિકમાંથી આવતીકાલે ડૉ. શર્માની એપોઇન્ટમેન્ટ કન્ફર્મ કરવા કૉલ કર્યો છે.',
          atSecond: 0
        },
        {
          speaker: 'customer',
          text: 'હા, સવારે 11:30 વાગ્યાનો સમય મારા માટે અનુકૂળ રહેશે.',
          atSecond: 7
        },
        {
          speaker: 'agent',
          text: '11:30 નો સ્લોટ બુક થઈ ગયો છે અને ક્લિનિક લોકેશન WhatsApp પર મોકલી દીધું છે.',
          atSecond: 13
        }
      ],
      fields: [
        { label: 'Doctor', value: 'Dr. Sharma', revealAt: 2 },
        { label: 'Slot', value: 'Tomorrow 11:30 AM', revealAt: 8 },
        { label: 'Token', value: '#A-14 Locked', revealAt: 14 },
        { label: 'WhatsApp', value: 'Location Sent', revealAt: 16 }
      ]
    },
    english: {
      durationSec: 21,
      score: 94,
      grade: 'QUALIFIED',
      turns: [
        {
          speaker: 'agent',
          text: 'Hello Amit, calling from CarePlus Clinic to confirm your consultation with Dr. Sharma tomorrow morning.',
          atSecond: 0
        },
        {
          speaker: 'customer',
          text: 'Yes, 11:30 AM works perfectly for me.',
          atSecond: 7
        },
        {
          speaker: 'agent',
          text: 'Booked for 11:30 AM. I have shared your token and clinic directions on WhatsApp.',
          atSecond: 13
        }
      ],
      fields: [
        { label: 'Doctor', value: 'Dr. Sharma', revealAt: 2 },
        { label: 'Slot', value: 'Tomorrow 11:30 AM', revealAt: 8 },
        { label: 'Token', value: '#A-14 Locked', revealAt: 14 },
        { label: 'WhatsApp', value: 'Directions Sent', revealAt: 16 }
      ]
    }
  }
};

const WAVEFORM_HEIGHTS = [
  16, 26, 40, 22, 52, 34, 66, 28, 46, 74, 58, 30, 82, 48, 64, 92, 54, 70, 38,
  86, 60, 44, 76, 36, 62, 88, 52, 72, 40, 56, 32, 48, 28, 38, 22, 16
];

const INDUSTRY_LABELS: { key: IndustryKey; label: string }[] = [
  { key: 'real-estate', label: 'Real Estate' },
  { key: 'ecommerce', label: 'E-commerce COD' },
  { key: 'healthcare', label: 'Healthcare' }
];

const LANGUAGE_LABELS: { key: LanguageKey; label: string }[] = [
  { key: 'hindi', label: 'Hindi' },
  { key: 'gujarati', label: 'Gujarati' },
  { key: 'english', label: 'English' }
];

function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `0:${String(s).padStart(2, '0')}`;
}

export function LiveVoiceConsole() {
  const [industry, setIndustry] = useState<IndustryKey>('real-estate');
  const [language, setLanguage] = useState<LanguageKey>('hindi');
  const [channel, setChannel] = useState<ChannelKey>('phone');
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const scenario = SCENARIOS[industry][language];

  const stopPlayback = () => {
    setIsPlaying(false);
    setElapsed(0);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
  };

  useEffect(() => {
    stopPlayback();
  }, [industry, language, channel]);

  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setElapsed((prev) => {
        if (prev + 0.5 >= scenario.durationSec) {
          setIsPlaying(false);
          return scenario.durationSec;
        }
        return prev + 0.5;
      });
    }, 500);
    return () => clearInterval(interval);
  }, [isPlaying, scenario.durationSec]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const handleTogglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
      if (audioRef.current) audioRef.current.pause();
      return;
    }

    if (elapsed >= scenario.durationSec) {
      setElapsed(0);
    }
    setIsPlaying(true);

    // Optional studio MP3 drop-in support: if /audio/<industry>-<language>.mp3 exists, play it cleanly
    try {
      const clipPath = `/audio/${industry}-${language}.mp3`;
      const audio = new Audio(clipPath);
      audioRef.current = audio;
      audio.play().catch(() => {
        // No static MP3 dropped in yet — synchronized visual playback runs smoothly without OS speechSynthesis
      });
    } catch {
      // Visual synchronized timeline continues
    }
  };

  const progressRatio = Math.min(1, elapsed / scenario.durationSec);
  const visibleTurns = isPlaying || elapsed > 0
    ? scenario.turns.filter((t) => elapsed >= t.atSecond)
    : scenario.turns.slice(0, 2);

  const handleOpenLiveWidget = () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('talknex:open-voice-widget'));
    }
  };

  const handleScrub = (ratio: number) => {
    const clamped = Math.max(0, Math.min(1, ratio));
    const targetSec = Math.round(clamped * scenario.durationSec);
    setElapsed(targetSec);
    if (audioRef.current && audioRef.current.duration && Number.isFinite(audioRef.current.duration)) {
      try {
        audioRef.current.currentTime = clamped * audioRef.current.duration;
      } catch {
        // Ignore seek error if audio metadata not ready
      }
    }
  };

  return (
    <div className="bg-white border border-[#E6E0D6] rounded-[24px] shadow-paper-lg overflow-hidden">
      {/* Top Bar: Industry Tabs + Channel Toggle */}
      <div className="px-4 sm:px-5 pt-4 pb-3.5 border-b border-[#E6E0D6] flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5">
        <div
          role="tablist"
          aria-label="Choose industry call sample"
          className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0"
        >
          {INDUSTRY_LABELS.map((item) => {
            const active = industry === item.key;
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setIndustry(item.key)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all duration-200 active:scale-[0.97] shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#141311] text-[#FAF8F5]'
                    : 'bg-[#F3EFE8] text-[#57534E] hover:text-[#141311]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div
          role="tablist"
          aria-label="Select voice channel"
          className="inline-flex items-center p-0.5 rounded-full bg-[#F3EFE8] border border-[#E6E0D6] w-fit"
        >
          <button
            type="button"
            role="tab"
            aria-selected={channel === 'phone'}
            onClick={() => setChannel('phone')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all duration-200 cursor-pointer ${
              channel === 'phone'
                ? 'bg-[#141311] text-[#FAF8F5]'
                : 'text-[#57534E] hover:text-[#141311]'
            }`}
          >
            <Phone className="w-3 h-3" />
            <span>Phone Call</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={channel === 'whatsapp'}
            onClick={() => setChannel('whatsapp')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all duration-200 cursor-pointer ${
              channel === 'whatsapp'
                ? 'bg-[#166534] text-white'
                : 'text-[#57534E] hover:text-[#141311]'
            }`}
          >
            <MessageCircle className="w-3 h-3" />
            <span>WhatsApp</span>
          </button>
        </div>
      </div>

      {/* Acoustic Waveform + Interactive Scrub Rail + Controls */}
      <div className="px-5 pt-5 pb-4 space-y-4">
        <div className="space-y-2">
          <div
            role="slider"
            tabIndex={0}
            aria-label="Audio sample timeline"
            aria-valuemin={0}
            aria-valuemax={scenario.durationSec}
            aria-valuenow={elapsed}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              handleScrub((e.clientX - rect.left) / rect.width);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') handleScrub((elapsed + 3) / scenario.durationSec);
              if (e.key === 'ArrowLeft') handleScrub((elapsed - 3) / scenario.durationSec);
            }}
            className="h-16 flex items-center justify-between gap-[3px] sm:gap-[4px] px-1 cursor-pointer group"
          >
            {WAVEFORM_HEIGHTS.map((heightPct, idx) => {
              const barPosition = idx / WAVEFORM_HEIGHTS.length;
              const passed = isPlaying || elapsed > 0 ? barPosition <= progressRatio : idx < 18;
              const isAccentBar = idx % 3 !== 0;

              return (
                <span
                  key={idx}
                  style={{
                    height: `${Math.max(14, Math.round((heightPct / 100) * 58))}px`,
                    animationDelay: `${(idx % 7) * 0.11}s`
                  }}
                  className={`w-[3px] sm:w-[3.5px] rounded-full transition-colors duration-200 ${
                    isPlaying ? 'acoustic-bar' : ''
                  } ${
                    passed
                      ? isAccentBar
                        ? 'bg-[#D94E28]'
                        : 'bg-[#141311]'
                      : 'bg-[#E6E0D6] group-hover:bg-[#CFC7BA]'
                  }`}
                />
              );
            })}
          </div>
          <div className="h-[3px] w-full rounded-full bg-[#F3EFE8] overflow-hidden">
            <div
              className="h-full bg-[#D94E28] rounded-full transition-[width] duration-300 ease-linear"
              style={{ width: `${Math.round((isPlaying || elapsed > 0 ? progressRatio : 0.42) * 100)}%` }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePlay}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#E6E0D6] hover:border-[#141311] text-xs font-semibold text-[#141311] transition-colors cursor-pointer tabular-nums"
            >
              {isPlaying ? (
                <Pause className="w-3.5 h-3.5 text-[#D94E28] fill-[#D94E28]" />
              ) : (
                <Play className="w-3.5 h-3.5 text-[#D94E28] fill-[#D94E28]" />
              )}
              <span>
                {isPlaying
                  ? `Playing · ${formatSeconds(elapsed)} / ${formatSeconds(scenario.durationSec)}`
                  : `Play sample · ${formatSeconds(scenario.durationSec)}`}
              </span>
            </button>

            <button
              type="button"
              onClick={handleOpenLiveWidget}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FDF0EC] hover:bg-[#FBE0D7] text-[#BF3F1D] text-xs font-semibold transition-colors cursor-pointer"
            >
              <Mic className="w-3 h-3" />
              <span>Speak live</span>
            </button>
          </div>

          <div className="inline-flex items-center gap-1">
            {LANGUAGE_LABELS.map((lang) => {
              const active = language === lang.key;
              return (
                <button
                  key={lang.key}
                  type="button"
                  onClick={() => setLanguage(lang.key)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#141311] text-[#FAF8F5]'
                      : 'bg-[#F3EFE8] text-[#57534E] hover:text-[#141311]'
                  }`}
                >
                  {lang.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Conversation Dialogue Bubbles */}
        <div
          key={`${industry}-${language}-${channel}`}
          className="space-y-2.5 pt-1 min-h-[156px] animate-editorial-in"
        >
          {visibleTurns.map((turn, idx) => {
            const isAgent = turn.speaker === 'agent';
            return (
              <div
                key={`${industry}-${language}-${idx}`}
                className={`flex animate-turn-in ${isAgent ? 'justify-start' : 'justify-end'}`}
              >
                <div
                  className={`max-w-[88%] px-3.5 py-2.5 rounded-2xl text-[13px] leading-relaxed ${
                    isAgent
                      ? 'bg-[#FAF8F5] border border-[#E6E0D6] text-[#141311] rounded-tl-sm'
                      : 'bg-[#EAE4D9] text-[#141311] rounded-tr-sm'
                  }`}
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#78716C] mb-0.5">
                    {isAgent
                      ? channel === 'whatsapp'
                        ? 'TalkNex · WhatsApp Voice'
                        : 'TalkNex Agent'
                      : 'Customer'}
                  </div>
                  <p>{turn.text}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Docked Live Qualified Lead Strip */}
      <div className="px-5 py-3.5 bg-[#F3EFE8] border-t border-[#E6E0D6] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#166534]" />
            <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#141311]">
              Live Qualified Lead
            </span>
          </div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#166534] text-white text-[11px] font-mono font-semibold tabular-nums">
            {scenario.grade} &middot; {scenario.score}/100
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {scenario.fields.map((field) => {
            const revealed = !isPlaying || elapsed >= field.revealAt;
            return (
              <span
                key={field.label}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] border transition-opacity duration-200 ${
                  revealed
                    ? 'bg-white border-[#E6E0D6] text-[#141311] opacity-100'
                    : 'bg-[#FAF8F5] border-[#E6E0D6] text-[#78716C] opacity-45'
                }`}
              >
                <span className="text-[#78716C]">{field.label}:</span>
                <span className="font-semibold">{field.value}</span>
                {field.label === 'WhatsApp' && revealed && (
                  <Check className="w-3 h-3 text-[#166534]" />
                )}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
