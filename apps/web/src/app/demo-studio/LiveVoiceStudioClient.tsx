'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Room, RoomEvent, Track } from 'livekit-client';
import { VoiceChannel } from '@talknex/shared';
import {
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Search,
  Sparkles,
  Volume2,
  BookOpen,
  MessageSquare,
  Send,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  Play,
  Square
} from 'lucide-react';
import { portalApi } from '../../services/portal';

interface ShowcaseAgent {
  id: string;
  name: string;
  industry: string;
  organizationName: string;
  organizationSlug: string | null;
  languagePrimary: string;
  supportedLanguages: string[];
  greetingMessage: string;
  voiceId: string;
  sampleQuestions: string[];
  knowledgeTopics: string[];
}

interface TranscriptEntry {
  speaker: 'You' | 'Agent';
  text: string;
  latencyMs?: number;
  time: string;
}

const LANGUAGE_LABELS: Record<string, string> = {
  'hi-IN': 'Hindi / Hinglish',
  'gu-IN': 'Gujarati',
  'en-IN': 'Indian English',
  'mr-IN': 'Marathi',
  'ta-IN': 'Tamil',
  'te-IN': 'Telugu'
};

function formatLang(code: string): string {
  return LANGUAGE_LABELS[code] || code;
}

const MIC_CAPTURE_OPTIONS = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true
};

const FEMALE_VOICE_OPTIONS = [
  { id: 'priya', label: 'Priya · Young & Bright' },
  { id: 'ritu', label: 'Ritu · Lively & Sweet' },
  { id: 'suhani', label: 'Suhani · Soft & Gentle' },
  { id: 'simran', label: 'Simran · Warm & Friendly' },
  { id: 'tanya', label: 'Tanya · Crisp & Modern' },
  { id: 'ishita', label: 'Ishita · Clear & Polished' }
];

const MALE_VOICE_OPTIONS = [
  { id: 'shubh', label: 'Shubh · Warm Indian Male' },
  { id: 'rohan', label: 'Rohan · Young Male' },
  { id: 'kabir', label: 'Kabir · Calm Male' }
];

const MALE_VOICE_IDS = new Set(['shubh', 'rohan', 'kabir', 'abhilash', 'karun', 'hitesh', 'aditya', 'rahul']);

function resolveDefaultVoiceForAgent(agent: ShowcaseAgent | null): string {
  const raw = (agent?.voiceId || '').trim().toLowerCase();
  if (MALE_VOICE_IDS.has(raw)) {
    return ['shubh', 'rohan', 'kabir'].includes(raw) ? raw : 'shubh';
  }
  if (FEMALE_VOICE_OPTIONS.some((v) => v.id === raw)) {
    return raw;
  }
  return 'priya';
}

export function LiveVoiceStudioClient() {
  const [agents, setAgents] = useState<ShowcaseAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedIndustry, setSelectedIndustry] = useState<string>('ALL');
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);

  // Caller & Live Session State
  const [callerName, setCallerName] = useState('');
  const [selectedLang, setSelectedLang] = useState('hi-IN');
  const [selectedVoice, setSelectedVoice] = useState('priya');
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [callState, setCallState] = useState<'idle' | 'connecting' | 'connected' | 'error'>('idle');
  const [voiceActivity, setVoiceActivity] = useState<'listening' | 'thinking' | 'speaking' | 'interrupted'>('listening');
  const [statusMessage, setStatusMessage] = useState('Choose an assistant and click Start Live Voice Call.');
  const [isMuted, setIsMuted] = useState(false);
  const [allowBargeIn, setAllowBargeIn] = useState(true);
  const [seconds, setSeconds] = useState(0);
  const [maxSeconds, setMaxSeconds] = useState(180);
  const [isLiveAudio, setIsLiveAudio] = useState(false);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [textDraft, setTextDraft] = useState('');
  const [sendingText, setSendingText] = useState(false);

  const roomRef = useRef<Room | null>(null);
  const audioHostRef = useRef<HTMLDivElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const transcriptContainerRef = useRef<HTMLDivElement | null>(null);
  const allowBargeInRef = useRef<boolean>(true);
  const callEndedMessageRef = useRef<string | null>(null);

  const loadAgents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await portalApi.listShowcaseAgents();
      const list = Array.isArray(res?.items) ? res.items : [];
      setAgents(list);
      if (list.length > 0 && !selectedAgentId) {
        setSelectedAgentId(list[0].id);
        setSelectedLang(list[0].languagePrimary || 'hi-IN');
        setSelectedVoice(resolveDefaultVoiceForAgent(list[0]));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load voice assistants right now.');
    } finally {
      setLoading(false);
    }
  }, [selectedAgentId]);

  useEffect(() => {
    loadAgents();
  }, [loadAgents]);

  useEffect(() => {
    allowBargeInRef.current = allowBargeIn;
  }, [allowBargeIn]);

  useEffect(() => {
    if (transcript.length === 0) return;
    const el = transcriptContainerRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }, [transcript]);

  const cleanupCall = useCallback(async () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (roomRef.current) {
      try {
        await roomRef.current.disconnect();
      } catch {
        // Ignore disconnect error
      }
      roomRef.current = null;
    }
    if (audioHostRef.current) {
      audioHostRef.current.innerHTML = '';
    }
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
      setPreviewPlaying(false);
    }
    setIsLiveAudio(false);
    setIsMuted(false);
    setVoiceActivity('listening');
  }, []);

  useEffect(() => {
    return () => {
      cleanupCall();
    };
  }, [cleanupCall]);

  const industries = useMemo(() => {
    const uniq = Array.from(new Set(agents.map((a) => a.industry)));
    return ['ALL', ...uniq];
  }, [agents]);

  const filteredAgents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return agents.filter((a) => {
      if (selectedIndustry !== 'ALL' && a.industry !== selectedIndustry) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.industry.toLowerCase().includes(q) ||
        a.organizationName.toLowerCase().includes(q) ||
        a.knowledgeTopics.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [agents, search, selectedIndustry]);

  const activeAgent = useMemo(
    () => agents.find((a) => a.id === selectedAgentId) || filteredAgents[0] || null,
    [agents, filteredAgents, selectedAgentId]
  );

  const handleSelectAgent = async (agent: ShowcaseAgent) => {
    if (callState === 'connected' || callState === 'connecting') {
      await cleanupCall();
      setCallState('idle');
    }
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
      setPreviewPlaying(false);
    }
    setSelectedAgentId(agent.id);
    setSelectedLang(agent.languagePrimary || 'hi-IN');
    setSelectedVoice(resolveDefaultVoiceForAgent(agent));
    setTranscript([]);
    setSeconds(0);
    setStatusMessage(`Ready to talk with ${agent.name}.`);
  };

  const handleVoiceChange = async (nextVoice: string) => {
    setSelectedVoice(nextVoice);
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
      setPreviewPlaying(false);
    }
    if (roomRef.current && callState === 'connected') {
      try {
        await roomRef.current.localParticipant.publishData(
          new TextEncoder().encode(JSON.stringify({ type: 'config', voiceId: nextVoice })),
          { reliable: true }
        );
      } catch {
        // Non-fatal
      }
    }
  };

  const handlePreviewVoice = async () => {
    if (previewPlaying && previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
      setPreviewPlaying(false);
      return;
    }
    try {
      setPreviewPlaying(true);
      const audio = new Audio(portalApi.getVoicePreviewUrl(selectedVoice, selectedLang));
      previewAudioRef.current = audio;
      audio.onended = () => {
        setPreviewPlaying(false);
        previewAudioRef.current = null;
      };
      audio.onerror = () => {
        setPreviewPlaying(false);
        previewAudioRef.current = null;
      };
      await audio.play();
    } catch {
      setPreviewPlaying(false);
      previewAudioRef.current = null;
    }
  };

  const nowTime = () =>
    new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  const startVoiceCall = async () => {
    if (!activeAgent) return;
    await cleanupCall();
    setCallState('connecting');
    callEndedMessageRef.current = null;
    setStatusMessage(`Connecting you with ${activeAgent.name}...`);
    setTranscript([]);
    setSeconds(0);

    try {
      const tokenData = await portalApi.createPublicVoiceToken({
        agentId: activeAgent.id,
        channel: VoiceChannel.WEB_WEBRTC,
        callerName: callerName.trim() || undefined,
        language: selectedLang,
        voiceId: selectedVoice
      });

      setMaxSeconds(tokenData.maxDurationSeconds || 180);

      // Interactive chat-guided fallback when real-time voice credentials are still being finalized
      if (!tokenData.token || !tokenData.livekitUrl || tokenData.sandboxMode) {
        setCallState('connected');
        if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
      setPreviewPlaying(false);
    }
    setIsLiveAudio(false);
        setStatusMessage('Connected · Type a question or tap a prompt below');
        setTranscript([
          {
            speaker: 'Agent',
            text:
              tokenData.greetingMessage ||
              activeAgent.greetingMessage ||
              `Namaste! I am ${activeAgent.name}. How can I help you today?`,
            time: nowTime()
          }
        ]);
        timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
        return;
      }

      const room = new Room({ adaptiveStream: true, dynacast: true });
      roomRef.current = room;

      room.on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind === Track.Kind.Audio && audioHostRef.current) {
          const el = track.attach();
          el.autoplay = true;
          audioHostRef.current.appendChild(el);
        }
      });

      room.on(RoomEvent.TrackUnsubscribed, (track) => {
        track.detach().forEach((el) => el.remove());
      });

      room.on(RoomEvent.DataReceived, (payload) => {
        try {
          const msg = JSON.parse(new TextDecoder().decode(payload));
          if (msg?.type === 'transcript' && msg.text) {
            setTranscript((prev) => [
              ...prev,
              {
                speaker: msg.speaker === 'USER' ? 'You' : 'Agent',
                text: String(msg.text),
                latencyMs: typeof msg.latencyMs === 'number' ? msg.latencyMs : undefined,
                time: nowTime()
              }
            ]);
          } else if (msg?.type === 'status') {
            if (msg.state === 'speaking') {
              setVoiceActivity('speaking');
              setStatusMessage(
                allowBargeInRef.current
                  ? 'Assistant speaking · Speak clearly to interrupt'
                  : 'Assistant speaking · Listening after reply finishes'
              );
            } else if (msg.state === 'thinking') {
              setVoiceActivity('thinking');
              setStatusMessage('Checking business knowledge & preparing reply...');
            } else if (msg.state === 'interrupted') {
              setVoiceActivity('interrupted');
              setStatusMessage('Listening to you...');
            } else {
              setVoiceActivity('listening');
              setStatusMessage('Live microphone active · Speak naturally');
            }
          } else if (msg?.type === 'call_ended') {
            const endedMsg =
              typeof msg.message === 'string' && msg.message.trim()
                ? msg.message.trim()
                : msg.callbackAtIst
                  ? `Call ended · Callback scheduled for ${String(msg.callbackAtIst)}`
                  : 'Call ended · Thank you for calling!';
            callEndedMessageRef.current = endedMsg;
            setStatusMessage(endedMsg);
            setCallState('idle');
            setIsLiveAudio(false);
            setVoiceActivity('listening');
            if (timerRef.current) {
              clearInterval(timerRef.current);
              timerRef.current = null;
            }
            if (roomRef.current) {
              roomRef.current.disconnect().catch(() => {});
              roomRef.current = null;
            }
          }
        } catch {
          // Ignore non-JSON data packets
        }
      });

      room.on(RoomEvent.Disconnected, () => {
        setCallState('idle');
        if (previewAudioRef.current) {
          previewAudioRef.current.pause();
          previewAudioRef.current = null;
          setPreviewPlaying(false);
        }
        setIsLiveAudio(false);
        setStatusMessage(
          callEndedMessageRef.current ||
            'Call ended. Pick another assistant or call again anytime.'
        );
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
      });

      await room.connect(tokenData.livekitUrl, tokenData.token);
      await room.localParticipant.setMicrophoneEnabled(true, MIC_CAPTURE_OPTIONS);
      if (!allowBargeInRef.current) {
        try {
          await room.localParticipant.publishData(
            new TextEncoder().encode(JSON.stringify({ type: 'config', allowBargeIn: false })),
            { reliable: true }
          );
        } catch {
          // Non-fatal if worker not yet attached
        }
      }

      setIsLiveAudio(true);
      setCallState('connected');
      setStatusMessage('Live microphone active · Speak naturally');
      timerRef.current = setInterval(() => {
        setSeconds((prev) => {
          const next = prev + 1;
          if (next >= (tokenData.maxDurationSeconds || 180)) {
            cleanupCall();
            setCallState('idle');
            setStatusMessage('Demo session time complete. Start a fresh call anytime.');
          }
          return next;
        });
      }, 1000);
    } catch (err) {
      await cleanupCall();
      setCallState('error');
      setStatusMessage(
        err instanceof Error
          ? err.message
          : 'Could not start live microphone session. Please allow microphone access and try again.'
      );
    }
  };

  const handleEndCall = async () => {
    await cleanupCall();
    setCallState('idle');
    setStatusMessage('Call ended. Pick another assistant or start a new conversation.');
  };

  const handleToggleMute = async () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (roomRef.current) {
      try {
        await roomRef.current.localParticipant.setMicrophoneEnabled(
          !nextMuted,
          !nextMuted ? MIC_CAPTURE_OPTIONS : undefined
        );
      } catch {
        // Ignore
      }
    }
  };

  const handleToggleBargeIn = async () => {
    const next = !allowBargeIn;
    setAllowBargeIn(next);
    allowBargeInRef.current = next;
    if (roomRef.current) {
      try {
        await roomRef.current.localParticipant.publishData(
          new TextEncoder().encode(JSON.stringify({ type: 'config', allowBargeIn: next })),
          { reliable: true }
        );
      } catch {
        // Non-fatal
      }
    }
  };

  const sendTextQuestion = async (question: string) => {
    const clean = question.trim();
    if (!clean || !activeAgent || sendingText) return;
    setTextDraft('');
    setSendingText(true);
    const updated: TranscriptEntry[] = [...transcript, { speaker: 'You', text: clean, time: nowTime() }];
    setTranscript(updated);

    try {
      const res = await portalApi.showcaseChat({
        agentId: activeAgent.id,
        callerName: callerName.trim() || undefined,
        language: selectedLang,
        messages: updated.slice(-10).map((m) => ({
          role: m.speaker === 'You' ? 'user' : 'assistant',
          content: m.text
        }))
      });
      setTranscript((prev) => [
        ...prev,
        {
          speaker: 'Agent',
          text:
            res?.answer ||
            `Thank you for asking about ${activeAgent.organizationName}. Our team can also share full details over WhatsApp.`,
          latencyMs: res?.latencyMs,
          time: nowTime()
        }
      ]);
    } catch {
      setTranscript((prev) => [
        ...prev,
        {
          speaker: 'Agent',
          text: 'Could not reach the assistant right now. Please try again in a moment.',
          time: nowTime()
        }
      ]);
    } finally {
      setSendingText(false);
    }
  };

  const formatTimer = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  if (loading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-24 rounded-2xl bg-white border border-[#E6E0D6] animate-pulse" />
          ))}
        </div>
        <div className="lg:col-span-7 h-[560px] rounded-3xl bg-white border border-[#E6E0D6] animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 rounded-2xl bg-white border border-[#E6E0D6] text-center space-y-3">
        <AlertCircle className="w-8 h-8 text-[#D94E28] mx-auto" />
        <p className="text-sm font-bold text-[#141311]">Could not load Live Voice Studio</p>
        <p className="text-xs text-[#57534E]">{error}</p>
        <button
          type="button"
          onClick={loadAgents}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#141311] text-white text-xs font-semibold cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div ref={audioHostRef} className="hidden" />

      {/* Left Column: 15 Trained Industry Models */}
      <div className="lg:col-span-5 space-y-4">
        <div className="bg-white rounded-2xl border border-[#E6E0D6] p-3.5 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search industry, business, or topic..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] text-xs text-[#141311] focus:border-[#D94E28] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {industries.slice(0, 8).map((ind) => (
              <button
                key={ind}
                type="button"
                onClick={() => setSelectedIndustry(ind)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                  selectedIndustry === ind
                    ? 'bg-[#141311] text-white'
                    : 'bg-[#FAF8F5] text-[#57534E] border border-[#E6E0D6] hover:text-[#141311]'
                }`}
              >
                {ind === 'ALL' ? `All (${agents.length})` : ind}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5 max-h-[680px] overflow-y-auto pr-1">
          {filteredAgents.map((agent, idx) => {
            const isSelected = activeAgent?.id === agent.id;
            return (
              <button
                key={agent.id}
                type="button"
                onClick={() => handleSelectAgent(agent)}
                className={`w-full text-left p-4 rounded-2xl border transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-white border-[#D94E28] ring-2 ring-[#D94E28]/15 shadow-sm'
                    : 'bg-white/80 border-[#E6E0D6] hover:bg-white hover:border-[#CFC7BA]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#FAF8F5] border border-[#E6E0D6] text-[#D94E28]">
                        {String(idx + 1).padStart(2, '0')} · {agent.industry}
                      </span>
                      <span className="text-[10px] font-medium text-[#78716C]">
                        {formatLang(agent.languagePrimary)}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-[#141311] mt-1.5 truncate">{agent.name}</h3>
                    <p className="text-xs text-[#57534E] truncate">{agent.organizationName}</p>
                  </div>
                  {isSelected && (
                    <span className="shrink-0 w-2.5 h-2.5 rounded-full bg-[#D94E28] mt-1" />
                  )}
                </div>

                {agent.knowledgeTopics.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1">
                    {agent.knowledgeTopics.slice(0, 2).map((topic) => (
                      <span
                        key={topic}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FAF8F5] text-[10px] text-[#57534E]"
                      >
                        <BookOpen className="w-2.5 h-2.5 text-[#D94E28]" />
                        <span className="truncate max-w-[165px]">{topic}</span>
                      </span>
                    ))}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Column: Live Voice Stage */}
      <div className="lg:col-span-7 lg:sticky lg:top-24">
        {activeAgent ? (
          <div className="bg-white rounded-3xl border border-[#E6E0D6] shadow-paper overflow-hidden">
            {/* Stage Header */}
            <div className="p-6 border-b border-[#EFECE6] bg-[#FAF8F5]/70">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-[#E6E0D6] text-[11px] font-bold text-[#D94E28]">
                    <Sparkles className="w-3 h-3" />
                    {activeAgent.industry} · {activeAgent.organizationName}
                  </span>
                  <h2 className="font-editorial text-2xl sm:text-3xl text-[#141311] mt-2">
                    {activeAgent.name}
                  </h2>
                  <p className="text-xs text-[#57534E] mt-1 max-w-xl leading-relaxed">
                    &ldquo;{activeAgent.greetingMessage}&rdquo;
                  </p>
                </div>

                {callState === 'connected' && (
                  <div className="shrink-0 px-3 py-1.5 rounded-xl bg-[#141311] text-white font-mono text-xs tabular-nums self-start">
                    {formatTimer(seconds)} / {formatTimer(maxSeconds)}
                  </div>
                )}
              </div>

              {/* Pre-Call Controls (Language, Voice Preview Picker & Optional Name) */}
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-semibold text-[#57534E] mb-1">
                    Preferred Language
                  </label>
                  <select
                    value={selectedLang}
                    disabled={callState === 'connected' || callState === 'connecting'}
                    onChange={(e) => setSelectedLang(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#E6E0D6] font-semibold text-[#141311]"
                  >
                    {(activeAgent.supportedLanguages || ['hi-IN', 'en-IN']).map((lang) => (
                      <option key={lang} value={lang}>
                        {formatLang(lang)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-6">
                  <label className="block text-[11px] font-semibold text-[#57534E] mb-1">
                    Assistant Voice
                  </label>
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="Assistant Voice"
                      value={selectedVoice}
                      onChange={(e) => handleVoiceChange(e.target.value)}
                      className="flex-1 min-w-0 px-2.5 py-2 rounded-xl bg-white border border-[#E6E0D6] font-semibold text-[#141311]"
                    >
                      {(MALE_VOICE_IDS.has((activeAgent.voiceId || '').toLowerCase())
                        ? MALE_VOICE_OPTIONS
                        : FEMALE_VOICE_OPTIONS
                      ).map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handlePreviewVoice}
                      disabled={callState === 'connected'}
                      title="Listen to a quick voice sample"
                      className={`shrink-0 inline-flex items-center gap-1 px-3 py-2 rounded-xl border text-[11px] font-bold cursor-pointer disabled:opacity-40 transition-colors ${
                        previewPlaying
                          ? 'bg-[#D94E28] border-[#D94E28] text-white'
                          : 'bg-white border-[#E6E0D6] text-[#141311] hover:border-[#D94E28]'
                      }`}
                    >
                      {previewPlaying ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                      {previewPlaying ? 'Stop' : 'Preview'}
                    </button>
                  </div>
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-semibold text-[#57534E] mb-1">
                    Your Name (optional)
                  </label>
                  <input
                    type="text"
                    value={callerName}
                    disabled={callState === 'connected' || callState === 'connecting'}
                    onChange={(e) => setCallerName(e.target.value)}
                    placeholder="e.g. Karan"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#E6E0D6] text-[#141311] focus:border-[#D94E28] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Voice Orb & Call Controls */}
            <div className="p-6 space-y-5">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6]">
                <div className="flex items-center gap-3.5">
                  <div
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition-all ${
                      callState === 'connected'
                        ? voiceActivity === 'speaking'
                          ? 'bg-[#D94E28] text-white shadow-md scale-105'
                          : 'bg-emerald-600 text-white'
                        : 'bg-white border border-[#E6E0D6] text-[#141311]'
                    }`}
                  >
                    {callState === 'connected' ? (
                      voiceActivity === 'speaking' ? (
                        <Volume2 className="w-6 h-6 animate-pulse" />
                      ) : isMuted ? (
                        <MicOff className="w-6 h-6" />
                      ) : (
                        <Mic className="w-6 h-6" />
                      )
                    ) : (
                      <PhoneCall className="w-5 h-5 text-[#D94E28]" />
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#141311]">
                      {callState === 'connected'
                        ? isLiveAudio
                          ? 'Live Voice Active'
                          : 'Interactive Assistant Connected'
                        : callState === 'connecting'
                          ? 'Connecting...'
                          : 'Ready to Talk'}
                    </p>
                    <p className="text-xs text-[#57534E] mt-0.5">{statusMessage}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
                  <button
                    type="button"
                    onClick={handleToggleBargeIn}
                    title={
                      allowBargeIn
                        ? 'Speak clearly close to your mic to interrupt; background noise is filtered out.'
                        : 'Assistant finishes speaking before listening — ideal in noisy rooms.'
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                      allowBargeIn
                        ? 'bg-white border-[#E6E0D6] text-[#141311] hover:border-[#D94E28]'
                        : 'bg-[#FFF5F0] border-[#F3C5B6] text-[#B83E1D]'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    {allowBargeIn ? 'Smart Interrupts: On' : 'Finish Speaking Mode'}
                  </button>
                  {callState !== 'connected' ? (
                    <button
                      type="button"
                      disabled={callState === 'connecting'}
                      onClick={startVoiceCall}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#D94E28] hover:bg-[#C04220] text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-60"
                    >
                      <PhoneCall className="w-4 h-4" />
                      {callState === 'connecting' ? 'Starting...' : 'Start Live Voice Call'}
                    </button>
                  ) : (
                    <>
                      {isLiveAudio && (
                        <button
                          type="button"
                          onClick={handleToggleMute}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold border cursor-pointer ${
                            isMuted
                              ? 'bg-red-50 border-red-200 text-red-700'
                              : 'bg-white border-[#E6E0D6] text-[#141311]'
                          }`}
                        >
                          {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                          {isMuted ? 'Unmute' : 'Mute'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleEndCall}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#141311] hover:bg-[#2A2825] text-white text-xs font-bold cursor-pointer"
                      >
                        <PhoneOff className="w-4 h-4" />
                        End Call
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Trained Knowledge & Sample Questions */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#EFECE6] space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#6B655D] flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-[#D94E28]" />
                    Trained Business Knowledge
                  </p>
                  <ul className="space-y-1.5 text-xs text-[#3D3A35]">
                    {activeAgent.knowledgeTopics.map((topic) => (
                      <li key={topic} className="flex items-start gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                        <span>{topic}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#EFECE6] space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#6B655D] flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-[#D94E28]" />
                    Try Asking Out Loud (or Tap)
                  </p>
                  <div className="space-y-1.5">
                    {(activeAgent.sampleQuestions || []).slice(0, 3).map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => sendTextQuestion(q)}
                        className="w-full text-left px-3 py-2 rounded-xl bg-white border border-[#E6E0D6] hover:border-[#D94E28] text-xs text-[#141311] transition-colors cursor-pointer"
                      >
                        &ldquo;{q}&rdquo;
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Live Subtitles & Conversation Transcript */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-[#141311]">Live Conversation Subtitles</p>
                  <span className="text-[11px] text-[#78716C]">
                    {transcript.length} {transcript.length === 1 ? 'message' : 'messages'}
                  </span>
                </div>

                <div
                  ref={transcriptContainerRef}
                  className="h-56 overflow-y-auto overscroll-contain rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-4 space-y-2.5 text-xs"
                >
                  {transcript.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center text-[#78716C] px-4">
                      <Volume2 className="w-6 h-6 text-[#CFC7BA] mb-2" />
                      <p>
                        Click <strong className="text-[#141311]">Start Live Voice Call</strong> to speak directly with{' '}
                        {activeAgent.name}, or tap any sample question above.
                      </p>
                    </div>
                  ) : (
                    transcript.map((item, idx) => (
                      <div
                        key={idx}
                        className={`p-3 rounded-2xl ${
                          item.speaker === 'You'
                            ? 'bg-[#ECFDF3] border border-[#BBF7D0] text-[#141311] ml-8'
                            : 'bg-white border border-[#E6E0D6] text-[#141311] mr-8'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#57534E] mb-1">
                          <span>{item.speaker === 'You' ? callerName.trim() || 'You' : activeAgent.name}</span>
                          <span className="font-mono">
                            {item.latencyMs ? `${item.latencyMs}ms · ` : ''}
                            {item.time}
                          </span>
                        </div>
                        <p className="leading-relaxed">{item.text}</p>
                      </div>
                    ))
                  )}
                </div>

                {/* Optional Text Input for Visitors Without a Mic */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendTextQuestion(textDraft);
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={textDraft}
                    onChange={(e) => setTextDraft(e.target.value)}
                    placeholder={`Type a question for ${activeAgent.name} (optional if no mic)...`}
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] text-xs text-[#141311] focus:border-[#D94E28] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sendingText || !textDraft.trim()}
                    aria-label="Send question"
                    className="px-4 py-2.5 rounded-xl bg-[#141311] hover:bg-[#2A2825] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Send
                  </button>
                </form>
              </div>
            </div>

            {/* Footer CTA */}
            <div className="px-6 py-4 bg-[#FAF8F5] border-t border-[#EFECE6] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <p className="text-[#57534E]">
                Want an assistant trained on your own brochures, pricing, and CRM?
              </p>
              <Link
                href="/book-demo"
                className="inline-flex items-center gap-1.5 font-bold text-[#D94E28] hover:underline shrink-0"
              >
                Book Custom Setup
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
