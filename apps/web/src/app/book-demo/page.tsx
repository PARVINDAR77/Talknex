'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Languages,
  Bot,
  ShieldCheck,
  PhoneCall,
  Building2,
  User,
  Mail,
  Phone,
  Volume2,
  Check,
  Headphones,
  Zap,
  Award,
  Radio,
  Square
} from 'lucide-react';
import { api } from '../../services/api';
import { CtaBanner } from '../../components/home/CtaBanner';
import { ScrollReveal } from '../../components/shared/ScrollReveal';

function parseDateCard(dateStr: string, fallbackDay?: string) {
  try {
    const [year, month, day] = dateStr.split('-').map(Number);
    const d = new Date(year, month - 1, day);
    const dayOfWeek = d.toLocaleDateString('en-US', { weekday: 'short' });
    const monthName = d.toLocaleDateString('en-US', { month: 'short' });
    const fullWeekday = d.toLocaleDateString('en-US', { weekday: 'long' });
    return {
      dayOfWeek: fallbackDay || dayOfWeek,
      dayNumber: day,
      monthName,
      fullWeekday,
      year,
      formattedLabel: `${fullWeekday}, ${day} ${monthName} ${year}`
    };
  } catch {
    return {
      dayOfWeek: fallbackDay || 'Date',
      dayNumber: 1,
      monthName: '',
      fullWeekday: fallbackDay || '',
      year: 2026,
      formattedLabel: dateStr
    };
  }
}

function getSlotPeriod(slot: string): 'Morning' | 'Afternoon' | 'Evening' {
  if (slot.includes('AM')) return 'Morning';
  const hour = parseInt(slot.split(':')[0], 10);
  if (hour < 5 || hour === 12) return 'Afternoon';
  return 'Evening';
}

const DEMO_LANGUAGES = [
  { id: 'Hindi', label: 'Hindi', native: 'हिंदी' },
  { id: 'Indian English', label: 'Indian English', native: 'English' },
  { id: 'Hinglish', label: 'Hinglish', native: 'Hindi + Eng' },
  { id: 'Gujarati', label: 'Gujarati', native: 'ગુજરાતી' },
  { id: 'Marathi', label: 'Marathi', native: 'मराठी' }
];

const CALL_VOLUMES = [
  '< 5,000 mins/mo',
  '5K – 25K mins/mo',
  '25K – 100K mins/mo',
  '100K+ mins (Enterprise)'
];

const AUDIO_SAMPLES = [
  {
    lang: 'Hindi',
    native: 'हिंदी',
    langCode: 'hi-IN',
    text: 'नमस्ते! मैं EmperorNexus AI बोल रही हूँ। क्या आप रियल एस्टेट साइट विजिट या लाइव डेमो बुक करना चाहते हैं?'
  },
  {
    lang: 'Indian English',
    native: 'English',
    langCode: 'en-IN',
    text: 'Hello! I am calling from EmperorNexus AI. Let us walk through AI voice calls, website chat, and script setup.'
  },
  {
    lang: 'Gujarati',
    native: 'ગુજરાતી',
    langCode: 'gu-IN',
    text: 'નમસ્તે! હું EmperorNexus AI તરફથી વાત કરું છું. તમારી અપોઇન્ટમેન્ટ અને કૉલ ફ્લો કન્ફર્મ કરવા કૉલ કર્યો છે.'
  }
];

export default function BookDemoPage() {
  const [availability, setAvailability] = useState<{
    timeZone: string;
    availableDates: Array<{ date: string; dayName: string; slots: string[] }>;
  }>({
    timeZone: 'Asia/Kolkata (IST)',
    availableDates: []
  });
  const [loadingAvailability, setLoadingAvailability] = useState<boolean>(true);

  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedSlot, setSelectedSlot] = useState<string>('');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('Hindi');
  const [selectedVolume, setSelectedVolume] = useState<string>('5K – 25K mins/mo');
  const [activeAudioSample, setActiveAudioSample] = useState<number>(0);
  const [isPlayingAudio, setIsPlayingAudio] = useState<boolean>(false);

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    company: '',
    industry: 'Real Estate',
    requirements: '',
    consent: true,
    honeypot: ''
  });

  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadAvailability() {
      setLoadingAvailability(true);
      try {
        const data = await api.getDemoAvailability();
        if (!active) return;
        if (data && Array.isArray(data.availableDates) && data.availableDates.length > 0) {
          setAvailability(data);
          setSelectedDate(data.availableDates[0].date);
          if (data.availableDates[0].slots && data.availableDates[0].slots.length > 0) {
            setSelectedSlot(data.availableDates[0].slots[0]);
          }
        }
      } catch {
        // Empty state handled cleanly
      } finally {
        if (active) setLoadingAvailability(false);
      }
    }
    loadAvailability();
    return () => {
      active = false;
    };
  }, []);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const handleStopAudio = () => {
    if (previewTimerRef.current) {
      clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setIsPlayingAudio(false);
  };

  const handlePlayAudio = (idx?: number) => {
    if (typeof window === 'undefined') return;
    const targetIdx = typeof idx === 'number' ? idx : activeAudioSample;
    const sample = AUDIO_SAMPLES[targetIdx];

    if (isPlayingAudio && targetIdx === activeAudioSample) {
      handleStopAudio();
      return;
    }

    handleStopAudio();
    setActiveAudioSample(targetIdx);
    setIsPlayingAudio(true);

    const audioSlug = sample.langCode === 'hi-IN' ? 'hi' : sample.langCode === 'gu-IN' ? 'gu' : 'en';
    try {
      const audio = new Audio(`/audio/real-estate-${audioSlug}.mp3`);
      audioRef.current = audio;
      audio.onended = () => setIsPlayingAudio(false);
      audio.play().catch(() => {});
    } catch {}

    previewTimerRef.current = setTimeout(() => {
      setIsPlayingAudio(false);
    }, 5500);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDate || !selectedSlot) {
      setError('Please select a demonstration date and time slot.');
      return;
    }
    if (!formData.phone.trim()) {
      setError('Please provide a valid phone number for the live voice demonstration.');
      return;
    }

    setError(null);
    setLoading(true);

    const fullRequirements = [
      `Language preference: ${selectedLanguage}`,
      `Expected Volume: ${selectedVolume}`,
      formData.requirements ? `Notes: ${formData.requirements}` : ''
    ]
      .filter(Boolean)
      .join(' | ');

    try {
      await api.submitDemoBooking({
        name: formData.name,
        email: formData.email,
        phone: formData.phone.startsWith('+91') ? formData.phone : `+91 ${formData.phone}`,
        company: formData.company,
        industry: formData.industry,
        preferredDate: selectedDate,
        preferredTime: selectedSlot,
        timeZone: availability.timeZone,
        requirements: fullRequirements,
        consent: formData.consent,
        honeypot: formData.honeypot
      });
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to schedule demo. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const currentDateObj = availability.availableDates.find((d) => d.date === selectedDate);
  const currentFormatted = parseDateCard(selectedDate, currentDateObj?.dayName);

  return (
    <div className="bg-[#F5F4F0] min-h-screen overflow-x-hidden text-[#141311]">
      <section className="pt-32 pb-16 sm:pt-36 sm:pb-20 bg-[#F5F4F0] border-b border-[#E4DFD5]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#6D28D9] mb-3">
            Interactive 1-on-1 Live Walkthrough
          </p>

          <h1 className="font-editorial text-4xl sm:text-5xl lg:text-6xl text-[#141311] mb-5 leading-[1.06]">
            Book a Live EmperorNexus{' '}
            <span className="text-[#6D28D9]">Platform Walkthrough</span>
          </h1>

          <p className="text-base sm:text-lg text-[#4B4742] max-w-3xl mx-auto leading-relaxed mb-8">
            Hear EmperorNexus live on your own phone or WhatsApp. Test natural turn-taking, website chat, and 1-line script embedding tailored to your business.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-[#4B4742]">
            <div className="px-4 py-2 rounded-full bg-white border border-[#DFD9CE] flex items-center gap-2">
              <PhoneCall className="w-3.5 h-3.5 text-[#6D28D9]" />
              <span><strong className="text-[#141311]">Live Voice Call</strong> to Your Number</span>
            </div>
            <div className="px-4 py-2 rounded-full bg-white border border-[#DFD9CE] flex items-center gap-2">
              <Headphones className="w-3.5 h-3.5 text-[#6D28D9]" />
              <span><strong className="text-[#141311]">Solutions Specialist</strong> 1-on-1</span>
            </div>
            <div className="px-4 py-2 rounded-full bg-white border border-[#DFD9CE] flex items-center gap-2">
              <Languages className="w-3.5 h-3.5 text-[#0F766E]" />
              <span><strong className="text-[#141311]">Hindi · Gujarati · English</strong> Live</span>
            </div>
          </div>
        </div>
      </section>

      <section className="py-14 sm:py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 overflow-x-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          <div className="lg:col-span-5 space-y-6">
            <ScrollReveal direction="up" delay={60} className="space-y-6">
              <div className="p-7 sm:p-8 rounded-3xl bg-white text-[#141311] border border-[#DFD9CE] shadow-[0_24px_64px_-20px_rgba(20,19,17,0.26)]">
                <div className="flex items-center justify-between mb-4">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#111114]/15 border border-[#6D28D9]/25 text-[10px] font-bold uppercase tracking-widest text-[#6D28D9]">
                    <Zap className="w-3 h-3" />
                    <span>Live 30-Min Agenda</span>
                  </span>
                  <span className="text-[11px] font-mono text-[#736E66]">
                    Complimentary · No Pitch
                  </span>
                </div>

                <h2 className="font-editorial text-2xl sm:text-3xl text-[#141311] mb-2">
                  What Happens in Your Live Demo?
                </h2>
                <p className="text-xs text-[#4B4742] leading-relaxed mb-6">
                  Instead of slide decks, we spend the session testing real phone calls, WhatsApp Call Now permission flows, and website chat live.
                </p>

                <div className="space-y-5 text-xs">
                  <div className="flex items-start gap-3.5">
                    <div className="w-9 h-9 rounded-xl bg-[#111114]/15 border border-[#6D28D9]/25 text-[#6D28D9] flex items-center justify-center font-mono font-bold shrink-0">
                      01
                    </div>
                    <div>
                      <div className="font-bold text-[#141311] text-sm mb-1 flex items-center gap-2">
                        <span>Live Phone &amp; WhatsApp Test</span>
                        <span className="text-[10px] font-semibold text-[#6D28D9] bg-[#F5F4F0] px-2 py-0.5 rounded-full">
                          Min 0–10
                        </span>
                      </div>
                      <p className="text-[#736E66] leading-relaxed">
                        EmperorNexus connects to your mobile live. Interrupt mid-sentence, mix Hinglish or Gujarati, and test natural conversation flow.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3.5">
                    <div className="w-9 h-9 rounded-xl bg-[#F5F4F0] border border-[#DFD9CE] text-[#141311] flex items-center justify-center font-mono font-bold shrink-0">
                      02
                    </div>
                    <div>
                      <div className="font-bold text-[#141311] text-sm mb-1 flex items-center gap-2">
                        <span>Custom Playbook &amp; Script Run</span>
                        <span className="text-[10px] font-semibold text-[#4B4742] bg-[#F5F4F0] px-2 py-0.5 rounded-full">
                          Min 10–20
                        </span>
                      </div>
                      <p className="text-[#736E66] leading-relaxed">
                        We configure your use case — website chat, Call Now callback, site visits, clinic reminders, or order lookups.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3.5">
                    <div className="w-9 h-9 rounded-xl bg-[#F5F4F0] border border-[#DFD9CE] text-[#141311] flex items-center justify-center font-mono font-bold shrink-0">
                      03
                    </div>
                    <div>
                      <div className="font-bold text-[#141311] text-sm mb-1 flex items-center gap-2">
                        <span>Embed Script &amp; CRM Review</span>
                        <span className="text-[10px] font-semibold text-[#4B4742] bg-[#F5F4F0] px-2 py-0.5 rounded-full">
                          Min 20–30
                        </span>
                      </div>
                      <p className="text-[#736E66] leading-relaxed">
                        Walk through copying the 1-line website embed script, allowlisting domains, and mapping CRM webhooks.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-8 pt-6 border-t border-[#E4DFD5] flex items-center gap-4">
                  <div className="w-11 h-11 rounded-2xl bg-[#111114] flex items-center justify-center text-white shrink-0">
                    <Bot className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-bold text-[#141311] flex items-center gap-1.5">
                      <span>EmperorNexus Onboarding Team</span>
                      <Award className="w-3.5 h-3.5 text-[#6D28D9] shrink-0" />
                    </div>
                    <div className="text-[11px] text-[#736E66]">
                      Dedicated product &amp; voice specialists
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-6 rounded-3xl bg-white border border-[#E4DFD5]">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Volume2 className="w-4 h-4 text-[#6D28D9]" />
                    <span className="text-xs font-bold text-[#141311]">
                      Sample Call Scripts (Indian Languages)
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-[#0F766E] bg-[#0F766E]/10 border border-[#0F766E]/25 px-2 py-0.5 rounded-full font-bold">
                    Live Audio
                  </span>
                </div>

                <p className="text-[11px] text-[#4B4742] leading-relaxed mb-4">
                  Preview how naturally EmperorNexus greets and qualifies callers in each language:
                </p>

                <div className="grid grid-cols-3 gap-2 mb-4">
                  {AUDIO_SAMPLES.map((sample, idx) => (
                    <button
                      key={sample.lang}
                      type="button"
                      onClick={() => handlePlayAudio(idx)}
                      className={`p-2 rounded-xl text-center border text-xs transition-all cursor-pointer ${
                        activeAudioSample === idx
                          ? 'border-[#141311] bg-[#111114] text-white font-bold'
                          : 'border-[#DFD9CE] bg-[#F5F4F0] text-[#4B4742] hover:text-[#141311]'
                      }`}
                    >
                      <div className="text-[10px] opacity-80">{sample.native}</div>
                      <div className="text-[11px] font-bold mt-0.5 truncate flex items-center justify-center gap-1">
                        {isPlayingAudio && activeAudioSample === idx && (
                          <Radio className="w-2.5 h-2.5 text-[#0F766E] animate-pulse" />
                        )}
                        <span>{sample.lang}</span>
                      </div>
                    </button>
                  ))}
                </div>

                <div className="p-4 rounded-2xl bg-[#F5F4F0] text-[#141311] border border-[#E4DFD5]">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-mono text-[#6D28D9] flex items-center gap-1.5 font-semibold">
                      <Radio className={`w-3 h-3 ${isPlayingAudio ? 'animate-pulse text-[#0F766E]' : 'text-[#736E66]'}`} />
                      <span>{isPlayingAudio ? `Playing (${AUDIO_SAMPLES[activeAudioSample].lang})…` : 'Interactive Preview'}</span>
                    </span>
                    <span className="text-[10px] font-mono text-[#736E66]">Natural Turn-Taking</span>
                  </div>

                  <p className="text-xs text-[#4B4742] italic leading-relaxed mb-3.5">
                    &ldquo;{AUDIO_SAMPLES[activeAudioSample].text}&rdquo;
                  </p>

                  <div className="flex items-center justify-between pt-3 border-t border-[#E4DFD5]">
                    <button
                      type="button"
                      onClick={() => handlePlayAudio(activeAudioSample)}
                      className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition-all active:scale-[0.98] cursor-pointer ${
                        isPlayingAudio
                          ? 'bg-red-600 hover:bg-red-700 text-white'
                          : 'bg-[#111114] hover:bg-[#6D28D9] text-white'
                      }`}
                    >
                      {isPlayingAudio ? (
                        <>
                          <Square className="w-3.5 h-3.5 fill-current" />
                          <span>Stop Preview</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>Preview ({AUDIO_SAMPLES[activeAudioSample].lang})</span>
                        </>
                      )}
                    </button>

                    <div className="flex items-center gap-1 h-5" aria-hidden="true">
                      {[14, 20, 10, 18, 12, 20, 15, 18, 11].map((h, i) => (
                        <span
                          key={i}
                          className={`w-[3px] rounded-full bg-[#111114] transition-all ${
                            isPlayingAudio ? 'acoustic-bar' : 'opacity-35'
                          }`}
                          style={{
                            height: isPlayingAudio ? `${h}px` : '4px',
                            animationDelay: `${(i % 5) * 0.12}s`
                          }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-white border border-[#E4DFD5] space-y-3">
                <div className="text-xs font-bold text-[#141311] flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#0F766E]" />
                  <span>Compliance &amp; Guarantees</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px] text-[#4B4742]">
                  <div className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                    <span>TRAI 140 Compliant</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                    <span>DPDP Act Aligned</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                    <span>Zero Credit Card Needed</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                    <span>100% Free Consultation</span>
                  </div>
                </div>
              </div>
            </ScrollReveal>
          </div>

          <div className="lg:col-span-7">
            <ScrollReveal direction="left" delay={200}>
              <div className="p-6 sm:p-10 rounded-3xl bg-white border border-[#DFD9CE] shadow-[0_24px_64px_-20px_rgba(20,19,17,0.26)]">
                {success ? (
                  <div className="text-center py-10 space-y-6">
                    <div className="w-20 h-20 rounded-full bg-[#0F766E]/10 text-[#0F766E] flex items-center justify-center mx-auto">
                      <CheckCircle2 className="w-11 h-11" />
                    </div>

                    <div>
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0F766E]/10 text-[#0F766E] text-xs font-bold uppercase tracking-wider mb-2">
                        Demonstration Reserved
                      </span>
                      <h3 className="text-2xl sm:text-3xl font-extrabold text-[#141311]">
                        We Look Forward to Calling You!
                      </h3>
                      <p className="text-sm text-[#4B4742] max-w-md mx-auto leading-relaxed mt-2">
                        Thank you, <strong className="text-[#141311]">{formData.name}</strong>. Your 1-on-1 live demonstration is confirmed.
                      </p>
                    </div>

                    <div className="max-w-md mx-auto p-5 rounded-2xl bg-[#F5F4F0] border border-[#E4DFD5] text-left space-y-3">
                      <div className="flex items-center justify-between pb-3 border-b border-[#E4DFD5]">
                        <span className="text-xs text-[#736E66]">Date &amp; Time:</span>
                        <span className="text-xs font-bold text-[#141311] flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-[#6D28D9]" />
                          {currentFormatted.formattedLabel} • {selectedSlot} IST
                        </span>
                      </div>
                      <div className="flex items-center justify-between pb-3 border-b border-[#E4DFD5]">
                        <span className="text-xs text-[#736E66]">Phone to Call:</span>
                        <span className="text-xs font-bold text-[#141311] flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-[#0F766E]" />
                          {formData.phone}
                        </span>
                      </div>
                      <div className="flex items-center justify-between pb-3 border-b border-[#E4DFD5]">
                        <span className="text-xs text-[#736E66]">Language Test:</span>
                        <span className="text-xs font-bold text-[#141311]">{selectedLanguage}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-[#736E66]">Session Host:</span>
                        <span className="text-xs font-bold text-[#6D28D9]">
                          EmperorNexus Solutions Specialist
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSuccess(false);
                        setFormData({
                          name: '',
                          email: '',
                          phone: '',
                          company: '',
                          industry: 'Real Estate',
                          requirements: '',
                          consent: true,
                          honeypot: ''
                        });
                      }}
                      className="px-6 py-2.5 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white text-xs font-bold transition-all cursor-pointer"
                    >
                      Schedule Another Demonstration
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#E4DFD5]">
                      <div>
                        <h3 className="text-xl sm:text-2xl font-extrabold text-[#141311] tracking-tight">
                          Select Demonstration Slot
                        </h3>
                        <p className="text-xs text-[#736E66] mt-0.5">
                          Times displayed in <strong className="text-[#4B4742]">{availability.timeZone}</strong>
                        </p>
                      </div>

                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F5F4F0] border border-[#DFD9CE] text-[#4B4742] text-xs font-semibold self-start sm:self-auto">
                        <Clock className="w-3.5 h-3.5 text-[#6D28D9]" />
                        <span>30 Min Session</span>
                      </div>
                    </div>

                    {error && (
                      <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 text-xs flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{error}</span>
                      </div>
                    )}

                    <div>
                      <div className="flex items-center justify-between mb-2.5">
                        <label className="text-xs font-bold text-[#141311] flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-[#6D28D9]" />
                          <span>1. Select Date (Next 10 Business Days)</span>
                        </label>
                        <span className="text-[11px] font-semibold text-[#736E66]">
                          {currentFormatted.monthName} {currentFormatted.year}
                        </span>
                      </div>

                      {loadingAvailability ? (
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <div
                              key={i}
                              className="h-24 rounded-2xl border border-[#E4DFD5] bg-[#F5F4F0] animate-pulse"
                            />
                          ))}
                        </div>
                      ) : availability.availableDates.length === 0 ? (
                        <div className="p-4 rounded-2xl border border-[#E4DFD5] bg-[#F5F4F0] text-xs text-[#4B4742]">
                          Live scheduling slots are temporarily unavailable. Please use our Contact page or Call Now section.
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                          {availability.availableDates.map((d, idx) => {
                            const dateMeta = parseDateCard(d.date, d.dayName);
                            const isSelected = selectedDate === d.date;

                            return (
                              <button
                                key={d.date}
                                type="button"
                                onClick={() => {
                                  setSelectedDate(d.date);
                                  if (d.slots && d.slots.length > 0) {
                                    setSelectedSlot(d.slots[0]);
                                  }
                                }}
                                className={`relative p-3 rounded-2xl border text-center transition-all duration-200 group cursor-pointer ${
                                  isSelected
                                    ? 'bg-[#111114] text-white border-[#141311] shadow-[0_10px_28px_-10px_rgba(20,19,17,0.35)] -translate-y-0.5'
                                    : 'bg-[#F5F4F0] text-[#4B4742] border-[#DFD9CE] hover:border-[#141311]/50'
                                }`}
                              >
                                {idx === 0 && (
                                  <span className="absolute -top-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-[#0F766E] text-white text-[9px] font-bold tracking-wider uppercase whitespace-nowrap">
                                    Earliest
                                  </span>
                                )}
                                <div className="text-[11px] font-bold uppercase tracking-wider opacity-80">
                                  {dateMeta.dayOfWeek}
                                </div>
                                <div className="text-xl font-extrabold my-0.5 tracking-tight text-[#141311]">
                                  {dateMeta.dayNumber}
                                </div>
                                <div className="text-[10px] font-semibold opacity-75">
                                  {dateMeta.monthName}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {currentDateObj && (
                      <div>
                        <div className="flex items-center justify-between mb-2.5">
                          <label className="text-xs font-bold text-[#141311] flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-[#6D28D9]" />
                            <span>2. Select Time Slot (IST)</span>
                          </label>
                          <span className="text-[11px] font-semibold text-[#0F766E] bg-[#0F766E]/10 px-2 py-0.5 rounded-full">
                            {currentDateObj.slots.length} Slots Available
                          </span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                          {currentDateObj.slots.map((slot) => {
                            const isSelected = selectedSlot === slot;
                            const period = getSlotPeriod(slot);

                            return (
                              <button
                                key={slot}
                                type="button"
                                onClick={() => setSelectedSlot(slot)}
                                className={`py-3 px-3.5 rounded-xl border text-xs transition-all flex items-center justify-between cursor-pointer ${
                                  isSelected
                                    ? 'bg-[#111114] text-white border-[#141311] font-bold -translate-y-0.5'
                                    : 'bg-[#F5F4F0] text-[#4B4742] border-[#DFD9CE] hover:border-[#141311]/50 font-medium'
                                }`}
                              >
                                <span className="text-xs tracking-tight">{slot}</span>
                                <span
                                  className={`text-[10px] px-2 py-0.5 rounded-md font-semibold ${
                                    isSelected
                                      ? 'bg-white/20 text-white'
                                      : 'bg-white text-[#736E66]'
                                  }`}
                                >
                                  {period}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="p-3.5 rounded-2xl bg-[#111114]/15 border border-[#6D28D9]/25 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-[#111114] text-white flex items-center justify-center shrink-0 font-bold">
                          <Check className="w-4 h-4" />
                        </div>
                        <div className="truncate">
                          <div className="text-xs font-bold text-[#141311] truncate">
                            {currentFormatted.formattedLabel} • {selectedSlot} (IST)
                          </div>
                          <div className="text-[11px] text-[#4B4742] truncate">
                            Live Voice Test Call Included • 30 Minutes
                          </div>
                        </div>
                      </div>
                      <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-[#111114] text-white text-[10px] font-extrabold uppercase tracking-wider shrink-0">
                        Active Slot
                      </span>
                    </div>

                    <div className="pt-4 border-t border-[#E4DFD5] space-y-4">
                      <div className="text-xs font-bold uppercase tracking-wider text-[#736E66]">
                        3. Contact &amp; Demonstration Details
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-[#4B4742] mb-1">
                            Your Full Name <span className="text-red-600">*</span>
                          </label>
                          <div className="relative">
                            <User className="w-4 h-4 text-[#736E66] absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              required
                              value={formData.name}
                              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                              placeholder="e.g. Rakesh Patel"
                              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F5F4F0] border border-[#D6D0C4] text-xs text-[#141311] placeholder:text-[#736E66] focus:outline-none focus:border-[#141311]"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[#4B4742] mb-1">
                            Work Email Address <span className="text-red-600">*</span>
                          </label>
                          <div className="relative">
                            <Mail className="w-4 h-4 text-[#736E66] absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="email"
                              required
                              value={formData.email}
                              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                              placeholder="rakesh@company.com"
                              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F5F4F0] border border-[#D6D0C4] text-xs text-[#141311] placeholder:text-[#736E66] focus:outline-none focus:border-[#141311]"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-[#4B4742] mb-1">
                            Phone Number to Call Live <span className="text-red-600">*</span>
                          </label>
                          <div className="flex">
                            <span className="inline-flex items-center px-3 rounded-l-xl border border-r-0 border-[#D6D0C4] bg-[#F5F4F0] text-[#4B4742] text-xs font-bold">
                              +91
                            </span>
                            <input
                              type="tel"
                              required
                              value={formData.phone}
                              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                              placeholder="98765 43210"
                              className="w-full px-4 py-2.5 rounded-r-xl bg-[#F5F4F0] border border-[#D6D0C4] text-xs text-[#141311] placeholder:text-[#736E66] focus:outline-none focus:border-[#141311]"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[#4B4742] mb-1">
                            Company / Brand Name <span className="text-red-600">*</span>
                          </label>
                          <div className="relative">
                            <Building2 className="w-4 h-4 text-[#736E66] absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              required
                              value={formData.company}
                              onChange={(e) => setFormData({ ...formData, company: e.target.value })}
                              placeholder="Apex Realty Pvt Ltd"
                              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F5F4F0] border border-[#D6D0C4] text-xs text-[#141311] placeholder:text-[#736E66] focus:outline-none focus:border-[#141311]"
                            />
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#4B4742] mb-1">
                          Primary Industry <span className="text-red-600">*</span>
                        </label>
                        <select
                          value={formData.industry}
                          onChange={(e) => setFormData({ ...formData, industry: e.target.value })}
                          className="w-full px-4 py-2.5 rounded-xl bg-[#F5F4F0] border border-[#D6D0C4] text-xs text-[#141311] focus:outline-none focus:border-[#141311]"
                        >
                          <option value="Real Estate">Real Estate &amp; Property Developers</option>
                          <option value="Healthcare">Healthcare &amp; Hospitals</option>
                          <option value="Education">Education &amp; EdTech</option>
                          <option value="E-commerce">E-commerce &amp; D2C</option>
                          <option value="Automotive">Automotive Dealerships</option>
                          <option value="Banking & Finance">Banking, Lending &amp; Insurance</option>
                          <option value="Hospitality">Hotels &amp; Travel</option>
                          <option value="Other">Other Workflow</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#4B4742] mb-1.5">
                          Preferred AI Demonstration Language
                        </label>
                        <div className="flex flex-wrap gap-2">
                          {DEMO_LANGUAGES.map((lang) => (
                            <button
                              key={lang.id}
                              type="button"
                              onClick={() => setSelectedLanguage(lang.id)}
                              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                                selectedLanguage === lang.id
                                  ? 'bg-[#111114] text-white border-[#141311]'
                                  : 'bg-[#F5F4F0] text-[#4B4742] border-[#DFD9CE] hover:border-[#141311]/50'
                              }`}
                            >
                              <span>{lang.label}</span>
                              <span className="text-[10px] opacity-75 ml-1">({lang.native})</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#4B4742] mb-1.5">
                          Estimated Monthly Calling Volume
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {CALL_VOLUMES.map((vol) => (
                            <button
                              key={vol}
                              type="button"
                              onClick={() => setSelectedVolume(vol)}
                              className={`py-2 px-2.5 rounded-xl text-center border text-[11px] font-medium transition-all cursor-pointer ${
                                selectedVolume === vol
                                  ? 'bg-[#0F766E]/10 text-[#0F766E] border-[#10B981] font-bold'
                                  : 'bg-[#F5F4F0] text-[#4B4742] border-[#DFD9CE] hover:border-white/[0.25]'
                              }`}
                            >
                              {vol}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#4B4742] mb-1">
                          Specific Workflows or Integrations to Test (Optional)
                        </label>
                        <textarea
                          rows={2}
                          value={formData.requirements}
                          onChange={(e) => setFormData({ ...formData, requirements: e.target.value })}
                          placeholder="e.g. Website script embed, WhatsApp Call Now, and Zoho CRM sync..."
                          className="w-full px-4 py-2.5 rounded-xl bg-[#F5F4F0] border border-[#D6D0C4] text-xs text-[#141311] placeholder:text-[#736E66] focus:outline-none focus:border-[#141311]"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading || !selectedDate || !selectedSlot}
                      className="w-full py-4 px-6 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white text-sm font-semibold shadow-[0_10px_28px_-10px_rgba(20,19,17,0.35)] transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                    >
                      {loading ? (
                        <div className="flex items-center gap-2">
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          <span>Locking in Your Demonstration Slot...</span>
                        </div>
                      ) : (
                        <>
                          <span>
                            Lock In Live Demo on {currentFormatted.dayOfWeek}, {currentFormatted.dayNumber} {currentFormatted.monthName} ({selectedSlot} IST)
                          </span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>

                    <p className="text-[11px] text-center text-[#736E66]">
                      No credit card required. Confirmation and calendar invite dispatched immediately.
                    </p>
                  </form>
                )}
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      <CtaBanner />
    </div>
  );
}
