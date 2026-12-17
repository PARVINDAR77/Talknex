'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Room, RoomEvent, Track } from 'livekit-client';
import { VoiceChannel } from '@talknex/shared';
import type { CallNowCreatedResponse, CallNowStatusResponse } from '@talknex/contracts';
import {
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  X,
  Send,
  Bot,
  Pause,
  CheckCircle2,
  MessageCircle,
  Loader2,
  Clock
} from 'lucide-react';
import { portalApi } from '../../services/portal';
import { api } from '../../services/api';

export function VoiceCallWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'voice' | 'callnow'>('voice');
  const [cookieBannerVisible, setCookieBannerVisible] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [isMuted, setIsMuted] = useState(false);

  // Live Voice AI State
  const [isLiveActive, setIsLiveActive] = useState(false);
  const [isLiveKitMode, setIsLiveKitMode] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [liveStatus, setLiveStatus] = useState<string>('Ready to talk');
  const [liveTranscript, setLiveTranscript] = useState<{ speaker: string; text: string }[]>([]);
  const [textInput, setTextInput] = useState('');
  const [isAiSpeaking, setIsAiSpeaking] = useState(false);
  const [micLevel, setMicLevel] = useState<number>(0);

  // Call Now Tab State
  const [cnName, setCnName] = useState('');
  const [cnPhone, setCnPhone] = useState('');
  const [cnTopic, setCnTopic] = useState('');
  const [cnSubmitting, setCnSubmitting] = useState(false);
  const [cnError, setCnError] = useState<string | null>(null);
  const [cnCreated, setCnCreated] = useState<CallNowCreatedResponse | null>(null);
  const [cnStatus, setCnStatus] = useState<CallNowStatusResponse | null>(null);

  // Engine Refs
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const speechWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isLiveActiveRef = useRef<boolean>(false);
  const isMutedRef = useRef<boolean>(false);
  const isAiSpeakingRef = useRef<boolean>(false);
  const isProcessingRef = useRef<boolean>(false);
  const isUserRecordingRef = useRef<boolean>(false);
  const isTranscribingRef = useRef<boolean>(false);
  const activeMediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const mediaSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const speechStartTimeRef = useRef<number>(0);
  const vadAnimIdRef = useRef<number | null>(null);
  const activeChatAbortControllerRef = useRef<AbortController | null>(null);
  const lastProcessedTextRef = useRef<string>('');
  const lastProcessedTimeRef = useRef<number>(0);
  const livekitRoomRef = useRef<Room | null>(null);
  const livekitAudioContainerRef = useRef<HTMLDivElement | null>(null);
  const endedBannerRef = useRef<string | null>(null);

  const getOrCreateAudioContext = async (): Promise<AudioContext | null> => {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
      audioContextRef.current = new AudioCtx();
    }
    if (audioContextRef.current.state === 'suspended') {
      await audioContextRef.current.resume().catch(() => {});
    }
    return audioContextRef.current;
  };

  const playTelephonyChime = async () => {
    try {
      const ctx = await getOrCreateAudioContext();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(780, ctx.currentTime + 0.12);

      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {}
      };

      osc.start();
      osc.stop(ctx.currentTime + 0.22);
    } catch {}
  };

  useEffect(() => {
    if (isLiveActive) {
      timerRef.current = setInterval(() => {
        setSeconds((prev) => prev + 1);
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
      setSeconds(0);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isLiveActive]);

  // Poll Call Now status while pending
  useEffect(() => {
    if (!cnCreated?.requestId) return;
    const st = cnStatus?.status || cnCreated.status;
    if (!['PENDING_WHATSAPP_PERMISSION', 'CONFIRMED'].includes(st)) return;

    let active = true;
    const interval = setInterval(async () => {
      const next = await api.getPublicCallNowStatus(cnCreated.requestId);
      if (active && next) setCnStatus(next);
    }, 3500);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [cnCreated?.requestId, cnCreated?.status, cnStatus?.status]);

  useEffect(() => {
    try {
      const hasConsent =
        localStorage.getItem('emperornexus_cookie_consent_v1') ||
        localStorage.getItem('talknex_cookie_consent_v1');
      setCookieBannerVisible(!hasConsent);
    } catch {
      setCookieBannerVisible(false);
    }

    const onCookieState = (e: Event) => {
      const detail = (e as CustomEvent<{ visible?: boolean }>).detail;
      setCookieBannerVisible(Boolean(detail?.visible));
    };

    const onMobileNavState = (e: Event) => {
      const detail = (e as CustomEvent<{ open?: boolean }>).detail;
      setMobileNavOpen(Boolean(detail?.open));
    };

    const onOpenWidget = (e: Event) => {
      const detail = (e as CustomEvent<{ tab?: 'voice' | 'callnow' }>).detail;
      if (detail?.tab === 'callnow') setActiveTab('callnow');
      else setActiveTab('voice');
      setIsOpen(true);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        if (isLiveActiveRef.current) endLiveCall();
      }
    };

    window.addEventListener('emperornexus:cookie-banner-state', onCookieState);
    window.addEventListener('emperornexus:mobile-nav-state', onMobileNavState);
    window.addEventListener('emperornexus:open-voice-widget', onOpenWidget);
    document.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('emperornexus:cookie-banner-state', onCookieState);
      window.removeEventListener('emperornexus:mobile-nav-state', onMobileNavState);
      window.removeEventListener('emperornexus:open-voice-widget', onOpenWidget);
      document.removeEventListener('keydown', onKeyDown);
      endLiveCall();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setupAudioStream = async () => {
    try {
      if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;

      if (!activeMediaStreamRef.current) {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true
          }
        });
        stream.getAudioTracks().forEach((track) => {
          track.enabled = !isMutedRef.current;
        });
        activeMediaStreamRef.current = stream;
      }

      const ctx = await getOrCreateAudioContext();
      if (!ctx) return;

      if (!analyserRef.current) {
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyserRef.current = analyser;

        const source = ctx.createMediaStreamSource(activeMediaStreamRef.current);
        mediaSourceRef.current = source;
        source.connect(analyser);
      }

      startVoiceActivityMonitoring();
    } catch (err) {
      console.warn('Microphone setup notice:', err);
      setLiveStatus('Microphone permission required');
    }
  };

  const startVoiceActivityMonitoring = () => {
    if (vadAnimIdRef.current) {
      cancelAnimationFrame(vadAnimIdRef.current);
      vadAnimIdRef.current = null;
    }

    const analyser = analyserRef.current;
    if (!analyser) return;

    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    let consecutiveVoiceFrames = 0;
    let consecutiveSilenceFrames = 0;

    const checkVAD = () => {
      if (!isLiveActiveRef.current) return;

      if (isMutedRef.current) {
        setMicLevel(0);
        if (isUserRecordingRef.current) {
          finishRecordingAndTranscribe();
        }
        vadAnimIdRef.current = requestAnimationFrame(checkVAD);
        return;
      }

      analyser.getByteTimeDomainData(dataArray);

      let sumSquares = 0;
      for (let i = 0; i < dataArray.length; i++) {
        const norm = (dataArray[i] - 128) / 128;
        sumSquares += norm * norm;
      }
      const rms = Math.sqrt(sumSquares / dataArray.length);
      const level = Math.min(100, Math.round(rms * 900));
      setMicLevel(level);

      const isAiBusy = isAiSpeakingRef.current || isProcessingRef.current;
      const threshold = isAiBusy ? 0.048 : 0.016;

      if (rms > threshold && !isTranscribingRef.current) {
        consecutiveVoiceFrames++;
        consecutiveSilenceFrames = 0;

        if (isAiBusy && consecutiveVoiceFrames >= 3) {
          interruptAi();
        }

        if (!isAiSpeakingRef.current && !isProcessingRef.current) {
          if (!isUserRecordingRef.current) {
            beginRecording();
          }
          if (silenceTimerRef.current) {
            clearTimeout(silenceTimerRef.current);
            silenceTimerRef.current = null;
          }
        }
      } else {
        consecutiveVoiceFrames = 0;
        if (isUserRecordingRef.current) {
          consecutiveSilenceFrames++;
          if (consecutiveSilenceFrames >= 8 && !silenceTimerRef.current) {
            silenceTimerRef.current = setTimeout(() => {
              finishRecordingAndTranscribe();
            }, 850);
          }
        }
      }

      vadAnimIdRef.current = requestAnimationFrame(checkVAD);
    };

    vadAnimIdRef.current = requestAnimationFrame(checkVAD);
  };

  const beginRecording = () => {
    if (
      isMutedRef.current ||
      !activeMediaStreamRef.current ||
      isAiSpeakingRef.current ||
      isProcessingRef.current ||
      isTranscribingRef.current ||
      isUserRecordingRef.current
    ) {
      return;
    }

    try {
      const mimeTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      let selectedMime = '';
      for (const m of mimeTypes) {
        if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) {
          selectedMime = m;
          break;
        }
      }

      const recorder = new MediaRecorder(
        activeMediaStreamRef.current,
        selectedMime ? { mimeType: selectedMime } : {}
      );

      audioChunksRef.current = [];
      speechStartTimeRef.current = Date.now();

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        handleRecordedSpeechBlob(selectedMime);
      };

      recorder.start(100);
      mediaRecorderRef.current = recorder;
      isUserRecordingRef.current = true;
      setIsRecording(true);
      setLiveStatus('Listening to you… Speak freely');
    } catch (e) {
      console.warn('Failed to start MediaRecorder:', e);
    }
  };

  const finishRecordingAndTranscribe = () => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }
    isUserRecordingRef.current = false;
    setIsRecording(false);
  };

  const handleRecordedSpeechBlob = async (mimeType: string) => {
    if (!isLiveActiveRef.current) return;

    const chunks = [...audioChunksRef.current];
    audioChunksRef.current = [];
    const duration = Date.now() - speechStartTimeRef.current;

    if (chunks.length === 0 || duration < 300) {
      setLiveStatus(isMutedRef.current ? 'Microphone muted' : 'Mic Active · Speak now');
      return;
    }

    const audioBlob = new Blob(chunks, { type: mimeType || 'audio/webm' });
    if (audioBlob.size < 600) {
      setLiveStatus(isMutedRef.current ? 'Microphone muted' : 'Mic Active · Speak now');
      return;
    }

    isTranscribingRef.current = true;
    setLiveStatus('Transcribing speech…');

    try {
      const ext = (mimeType || '').includes('wav')
        ? 'wav'
        : (mimeType || '').includes('mp4')
        ? 'mp4'
        : (mimeType || '').includes('ogg')
        ? 'ogg'
        : 'webm';
      const formData = new FormData();
      formData.append('file', audioBlob, `speech.${ext}`);

      const res = await fetch('/api/voice/transcribe', {
        method: 'POST',
        body: formData
      });

      const data = await res.json().catch(() => ({}));
      const text = (data.text || '').trim();

      if (!text || /^(thank you|thanks for watching|subtitles by|amara\.org)\.?$/i.test(text)) {
        setLiveStatus(isMutedRef.current ? 'Microphone muted' : 'Mic Active · Speak now');
        isTranscribingRef.current = false;
        return;
      }

      setLiveTranscript((prev) => [...prev, { speaker: 'You', text }]);
      handleSendLiveMessage(text);
    } catch (err) {
      console.warn('Transcription notice:', err);
      setLiveStatus(isMutedRef.current ? 'Microphone muted' : 'Mic Active · Speak now');
    } finally {
      isTranscribingRef.current = false;
    }
  };

  const handleSendLiveMessage = async (userText: string) => {
    if (!userText || !userText.trim()) return;
    const cleanText = userText.trim();

    const now = Date.now();
    if (cleanText === lastProcessedTextRef.current && now - lastProcessedTimeRef.current < 2500) {
      return;
    }
    lastProcessedTextRef.current = cleanText;
    lastProcessedTimeRef.current = now;

    if (activeChatAbortControllerRef.current) {
      activeChatAbortControllerRef.current.abort();
      activeChatAbortControllerRef.current = null;
    }
    const abortCtrl = new AbortController();
    activeChatAbortControllerRef.current = abortCtrl;

    isAiSpeakingRef.current = false;
    setIsAiSpeaking(false);

    isProcessingRef.current = true;
    setLiveStatus('EmperorNexus AI is thinking…');

    const historyPayload = [
      ...liveTranscript.slice(-9).map((t) => ({
        role: t.speaker === 'You' ? 'user' : 'assistant',
        content: t.text.slice(0, 1000)
      })),
      { role: 'user', content: cleanText.slice(0, 1000) }
    ];

    try {
      const res = await fetch('/api/voice/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: historyPayload }),
        signal: abortCtrl.signal
      });

      if (abortCtrl.signal.aborted) return;

      const data = await res.json().catch(() => ({}));
      if (abortCtrl.signal.aborted) return;

      const reply =
        data.answer ||
        data.error ||
        'Voice assistant is temporarily busy. Please try your question again in a moment.';

      setLiveTranscript((prev) => [...prev, { speaker: 'EmperorNexus AI', text: reply }]);
      speakAiReply(reply);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
      const fallback =
        'Unable to reach the assistant right now. Please try again in a moment or request a WhatsApp Call Now.';
      setLiveTranscript((prev) => [...prev, { speaker: 'EmperorNexus AI', text: fallback }]);
      speakAiReply(fallback);
    } finally {
      if (activeChatAbortControllerRef.current === abortCtrl) {
        activeChatAbortControllerRef.current = null;
      }
    }
  };

  const speakAiReply = (text: string) => {
    isAiSpeakingRef.current = true;
    setIsAiSpeaking(true);
    setLiveStatus('EmperorNexus AI Responding…');

    const wordCount = text.split(/\s+/).filter(Boolean).length;
    const durationMs = Math.max(1400, Math.min(4200, wordCount * 140));
    if (speechWatchdogRef.current) clearTimeout(speechWatchdogRef.current);
    speechWatchdogRef.current = setTimeout(() => {
      isAiSpeakingRef.current = false;
      isProcessingRef.current = false;
      setIsAiSpeaking(false);
      if (isLiveActiveRef.current) {
        setLiveStatus(isMutedRef.current ? 'Microphone muted' : 'Mic Active · Speak now');
      }
    }, durationMs);
  };

  const connectLiveKitSession = async (): Promise<boolean> => {
    try {
      const tokenData = await portalApi.createPublicVoiceToken({
        channel: VoiceChannel.WEB_WEBRTC
      });
      if (!tokenData || tokenData.sandboxMode || !tokenData.token || !tokenData.livekitUrl) {
        return false;
      }

      const room = new Room({ adaptiveStream: true, dynacast: true });
      livekitRoomRef.current = room;

      room.on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind === Track.Kind.Audio && livekitAudioContainerRef.current) {
          const el = track.attach();
          el.autoplay = true;
          livekitAudioContainerRef.current.appendChild(el);
        }
      });

      room.on(RoomEvent.TrackUnsubscribed, (track) => {
        track.detach().forEach((el) => el.remove());
      });

      room.on(RoomEvent.DataReceived, (payload) => {
        if (!isLiveActiveRef.current) return;
        try {
          const msg = JSON.parse(new TextDecoder().decode(payload));
          if (msg?.type === 'transcript' && msg.text) {
            setLiveTranscript((prev) => [
              ...prev,
              {
                speaker: msg.speaker === 'USER' ? 'You' : 'EmperorNexus AI',
                text: String(msg.text)
              }
            ]);
          } else if (msg?.type === 'status') {
            if (msg.state === 'speaking') {
              setIsAiSpeaking(true);
              setLiveStatus('EmperorNexus AI Speaking · Interrupt anytime');
            } else if (msg.state === 'thinking') {
              setIsAiSpeaking(false);
              setLiveStatus('EmperorNexus AI Thinking…');
            } else {
              setIsAiSpeaking(false);
              setLiveStatus(isMutedRef.current ? 'Microphone muted' : 'Live Voice Connected · Speak now');
            }
          } else if (msg?.type === 'call_ended') {
            const endedText =
              typeof msg.message === 'string' && msg.message.trim()
                ? msg.message.trim()
                : msg.callbackAtIst
                  ? `Call ended · Callback scheduled for ${String(msg.callbackAtIst)}`
                  : 'Call ended · Thank you for calling!';
            endedBannerRef.current = endedText;
            endLiveCall(endedText);
          }
        } catch {}
      });

      room.on(RoomEvent.Disconnected, () => {
        if (isLiveActiveRef.current) {
          endLiveCall(endedBannerRef.current || undefined);
        }
      });

      await room.connect(tokenData.livekitUrl, tokenData.token);
      await room.localParticipant.setMicrophoneEnabled(
        !isMutedRef.current,
        !isMutedRef.current
          ? { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
          : undefined
      );
      setIsLiveKitMode(true);
      setLiveStatus(isMutedRef.current ? 'Microphone muted' : 'Live Voice Connected');
      return true;
    } catch {
      return false;
    }
  };

  const startLiveCall = async () => {
    endedBannerRef.current = null;
    isLiveActiveRef.current = true;
    isMutedRef.current = false;
    setIsMuted(false);
    setIsLiveActive(true);
    setIsLiveKitMode(false);
    setLiveStatus('Connecting to EmperorNexus Voice AI…');
    await playTelephonyChime();

    const connectedLiveKit = await connectLiveKitSession();
    if (connectedLiveKit) {
      setLiveTranscript([
        {
          speaker: 'EmperorNexus AI',
          text: 'Connected via real-time audio. Speak naturally in Hindi, Gujarati, or English.'
        }
      ]);
      return;
    }

    await setupAudioStream();

    const initialGreeting =
      'Namaste! Main EmperorNexus AI voice assistant bol rahi hoon. Aap EmperorNexus ke AI voice calls, AI chat, ya website script ke baare mein kya janna chahte hain?';

    setLiveTranscript([
      {
        speaker: 'EmperorNexus AI',
        text: initialGreeting
      }
    ]);

    speakAiReply(initialGreeting);
  };

  const handleToggleMute = async () => {
    const nextMuted = !isMutedRef.current;
    isMutedRef.current = nextMuted;
    setIsMuted(nextMuted);

    if (activeMediaStreamRef.current) {
      activeMediaStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !nextMuted;
      });
    }

    if (livekitRoomRef.current) {
      try {
        await livekitRoomRef.current.localParticipant.setMicrophoneEnabled(
          !nextMuted,
          !nextMuted
            ? { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
            : undefined
        );
      } catch {}
    }

    if (nextMuted) {
      setMicLevel(0);
      if (isUserRecordingRef.current) {
        finishRecordingAndTranscribe();
      }
      setLiveStatus('Microphone muted');
    } else if (isLiveActiveRef.current && !isAiSpeakingRef.current) {
      setLiveStatus(isLiveKitMode ? 'Live Voice Connected' : 'Mic Active · Speak now');
    }
  };

  const interruptAi = () => {
    isAiSpeakingRef.current = false;
    isProcessingRef.current = false;
    setIsAiSpeaking(false);
    if (speechWatchdogRef.current) clearTimeout(speechWatchdogRef.current);
    setLiveStatus(isMutedRef.current ? 'Microphone muted' : 'Mic Active · Speak now');
  };

  const handleToggleMicPill = () => {
    if (isMutedRef.current) {
      handleToggleMute();
      return;
    }
    if (!isLiveActiveRef.current || isProcessingRef.current || isTranscribingRef.current) {
      if (isAiSpeakingRef.current) interruptAi();
      return;
    }

    if (isAiSpeakingRef.current) {
      interruptAi();
      return;
    }

    if (isUserRecordingRef.current) {
      finishRecordingAndTranscribe();
    } else {
      beginRecording();
    }
  };

  const endLiveCall = (customStatus?: string) => {
    isLiveActiveRef.current = false;
    isMutedRef.current = false;
    setIsMuted(false);
    setIsLiveActive(false);
    setIsLiveKitMode(false);
    setIsAiSpeaking(false);
    isAiSpeakingRef.current = false;
    isProcessingRef.current = false;
    isUserRecordingRef.current = false;
    isTranscribingRef.current = false;
    setIsRecording(false);
    setMicLevel(0);

    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (speechWatchdogRef.current) {
      clearTimeout(speechWatchdogRef.current);
      speechWatchdogRef.current = null;
    }
    if (activeChatAbortControllerRef.current) {
      activeChatAbortControllerRef.current.abort();
      activeChatAbortControllerRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }
    mediaRecorderRef.current = null;

    if (vadAnimIdRef.current) {
      cancelAnimationFrame(vadAnimIdRef.current);
      vadAnimIdRef.current = null;
    }
    if (mediaSourceRef.current) {
      try {
        mediaSourceRef.current.disconnect();
      } catch {}
      mediaSourceRef.current = null;
    }
    if (activeMediaStreamRef.current) {
      activeMediaStreamRef.current.getTracks().forEach((t) => t.stop());
      activeMediaStreamRef.current = null;
    }
    if (livekitRoomRef.current) {
      livekitRoomRef.current.disconnect().catch(() => {});
      livekitRoomRef.current = null;
    }
    if (livekitAudioContainerRef.current) {
      livekitAudioContainerRef.current.innerHTML = '';
    }
    if (audioContextRef.current) {
      try {
        audioContextRef.current.close();
      } catch {}
      audioContextRef.current = null;
    }
    analyserRef.current = null;

    setLiveStatus(customStatus || endedBannerRef.current || 'Call ended');
  };

  const handleWidgetCallNowSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCnError(null);
    if (!cnName.trim() || cnName.trim().length < 2) {
      setCnError('Please enter your name.');
      return;
    }
    if (!cnPhone.trim() || cnPhone.replace(/\D/g, '').length < 10) {
      setCnError('Enter a valid 10-digit or +country phone number.');
      return;
    }
    setCnSubmitting(true);
    try {
      const idempotencyKey =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `widget-${crypto.randomUUID()}`
          : `widget-${Date.now()}`;
      const res = await api.submitPublicCallNow({
        name: cnName.trim(),
        phone: cnPhone.trim(),
        ...(cnTopic.trim() ? { topic: cnTopic.trim() } : {}),
        preferredChannel: 'WHATSAPP',
        idempotencyKey
      });
      setCnCreated(res);
      setCnStatus({
        requestId: res.requestId,
        status: res.status,
        preferredChannel: res.preferredChannel,
        whatsappSent: res.whatsappSent,
        createdAt: res.createdAt,
        expiresAt: res.expiresAt,
        callRecordId: null
      });
    } catch (err) {
      setCnError(err instanceof Error ? err.message : 'Unable to send WhatsApp request.');
    } finally {
      setCnSubmitting(false);
    }
  };

  const formatTimer = (totalSeconds: number) => {
    const mins = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
    const secs = String(totalSeconds % 60).padStart(2, '0');
    return `${mins}:${secs}`;
  };

  const activeCallNowStatus = cnStatus?.status || cnCreated?.status || null;

  return (
    <>
      <div ref={livekitAudioContainerRef} className="hidden" />

      <div
        role="dialog"
        aria-label="EmperorNexus Live Concierge"
        aria-hidden={!isOpen}
        className={`fixed bottom-20 right-4 sm:right-6 z-50 w-[360px] sm:w-[396px] max-w-[calc(100vw-2rem)] h-[580px] max-h-[calc(100vh-6rem)] bg-white rounded-[24px] border border-[#D6D0C4] text-[#141311] shadow-[0_24px_64px_-20px_rgba(20,19,17,0.26)] flex flex-col justify-between p-5 overflow-hidden font-sans origin-bottom-right transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isOpen
            ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
            : 'opacity-0 translate-y-4 scale-95 pointer-events-none'
        }`}
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between shrink-0 pb-3 border-b border-[#E4DFD5]">
          <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-[#111114] border border-[#141311]/10 text-[11px] font-semibold text-white shadow-sm">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isLiveActive ? 'bg-[#10B981]' : 'bg-[#C4A5FF]'
              }`}
            />
            <img
              src="/logo.png"
              alt="EmperorNexus"
              width={1820}
              height={520}
              className="h-5 w-auto object-contain"
            />
          </div>

          <div className="flex items-center gap-2">
            {activeTab === 'voice' && (
              <span className="font-mono text-xs font-semibold text-[#4B4742] tracking-wider tabular-nums">
                {formatTimer(seconds)}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                if (isLiveActive) endLiveCall();
              }}
              className="p-1.5 rounded-full hover:bg-[#ECE8DF] text-[#736E66] hover:text-[#141311] transition-colors cursor-pointer"
              aria-label="Minimize Concierge"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[#F5F4F0] border border-[#E4DFD5] mt-3 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('voice')}
            className={`py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 ${
              activeTab === 'voice'
                ? 'bg-[#111114] text-white'
                : 'text-[#4B4742] hover:text-[#141311]'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            <span>Voice &amp; Chat</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('callnow')}
            className={`py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 ${
              activeTab === 'callnow'
                ? 'bg-[#0F766E] text-white'
                : 'text-[#4B4742] hover:text-[#141311]'
            }`}
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Call Me Now</span>
          </button>
        </div>

        {activeTab === 'callnow' ? (
          <div className="flex-1 flex flex-col justify-between pt-4 overflow-y-auto">
            {cnCreated ? (
              <div className="space-y-4 my-auto">
                <div className="p-4 rounded-2xl bg-[#0F766E]/[0.08] border border-[#0F766E]/25 space-y-2.5">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#0F766E]">
                    {activeCallNowStatus === 'CALL_INITIATED' ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <Clock className="w-4 h-4" />
                    )}
                    <span>
                      {activeCallNowStatus === 'CALL_INITIATED'
                        ? 'AI Voice Call Started'
                        : activeCallNowStatus === 'DECLINED'
                        ? 'Callback Cancelled'
                        : 'WhatsApp "Hi" Sent!'}
                    </span>
                  </div>
                  <p className="text-xs text-[#4B4742] leading-relaxed">
                    {activeCallNowStatus === 'CALL_INITIATED'
                      ? 'Your EmperorNexus AI voice call has been initiated on WhatsApp.'
                      : activeCallNowStatus === 'DECLINED'
                      ? 'You declined the call on WhatsApp. No call will be placed.'
                      : cnCreated.message ||
                        'Reply YES on WhatsApp to start your AI voice call right away.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCnCreated(null);
                    setCnStatus(null);
                    setCnError(null);
                  }}
                  className="w-full py-2.5 rounded-full bg-[#FAF9F6] border border-[#DFD9CE] text-xs font-semibold text-[#141311] cursor-pointer"
                >
                  Request Another Number
                </button>
              </div>
            ) : (
              <form onSubmit={handleWidgetCallNowSubmit} className="space-y-3 my-auto">
                <p className="text-xs text-[#4B4742] leading-relaxed">
                  Enter your number to receive a WhatsApp <strong className="text-[#141311]">&ldquo;Hi&rdquo;</strong> asking permission. Reply <strong className="text-[#0F766E]">YES</strong> and our AI assistant calls immediately.
                </p>
                <div>
                  <label className="block text-[11px] font-semibold text-[#4B4742] mb-1">
                    Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={cnName}
                    onChange={(e) => setCnName(e.target.value)}
                    placeholder="Your name"
                    className="w-full rounded-xl bg-[#F5F4F0] border border-[#D6D0C4] px-3.5 py-2.5 text-xs text-[#141311] placeholder:text-[#736E66] focus:border-[#141311] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#4B4742] mb-1">
                    WhatsApp Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={cnPhone}
                    onChange={(e) => setCnPhone(e.target.value)}
                    placeholder="+91 98250 11001"
                    className="w-full rounded-xl bg-[#F5F4F0] border border-[#D6D0C4] px-3.5 py-2.5 text-xs text-[#141311] placeholder:text-[#736E66] focus:border-[#141311] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#4B4742] mb-1">
                    Topic (Optional)
                  </label>
                  <input
                    type="text"
                    value={cnTopic}
                    onChange={(e) => setCnTopic(e.target.value)}
                    placeholder="Plans, demo, or website script"
                    className="w-full rounded-xl bg-[#F5F4F0] border border-[#D6D0C4] px-3.5 py-2.5 text-xs text-[#141311] placeholder:text-[#736E66] focus:border-[#141311] focus:outline-none"
                  />
                </div>
                {cnError && (
                  <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-[11px] text-red-600">
                    {cnError}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={cnSubmitting}
                  className="w-full py-3 rounded-full bg-[#0F766E] hover:bg-[#0B5E58] text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {cnSubmitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Sending WhatsApp Hi…</span>
                    </>
                  ) : (
                    <>
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Send WhatsApp Permission</span>
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        ) : (
          <>
            <div className="text-center mt-2 shrink-0">
              <h3 className="font-editorial text-xl text-[#141311]">
                EmperorNexus Concierge
              </h3>
              <p className="text-[11px] font-medium text-[#736E66] mt-0.5">
                Speak or chat in Hindi, Gujarati, or English
              </p>
              <div className="flex items-center justify-center gap-1.5 mt-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    isMuted
                      ? 'bg-red-500'
                      : isAiSpeaking
                      ? 'bg-[#111114] animate-pulse'
                      : isRecording
                      ? 'bg-[#10B981] animate-ping'
                      : isLiveActive
                      ? 'bg-[#10B981]'
                      : 'bg-[#7E7E92]'
                  }`}
                />
                <span
                  className={`text-xs font-semibold ${
                    isMuted
                      ? 'text-red-600'
                      : isAiSpeaking
                      ? 'text-[#6D28D9]'
                      : isRecording
                      ? 'text-[#0F766E]'
                      : 'text-[#4B4742]'
                  }`}
                >
                  {isLiveActive ? liveStatus : 'Ready · Tap Start Call or type below'}
                </span>
              </div>
            </div>

            <div className="relative w-24 h-24 mx-auto my-1 flex items-center justify-center shrink-0">
              {(isAiSpeaking || isRecording) && !isMuted && (
                <>
                  <span className="absolute inset-0 rounded-full border border-[#6D28D9]/30 animate-ping pointer-events-none" />
                  <span className="absolute -inset-2 rounded-full border border-[#DFD9CE] animate-pulse pointer-events-none" />
                </>
              )}

              <div className="w-16 h-16 rounded-full bg-[#F5F4F0] border border-[#D6D0C4] flex items-center justify-center z-10 relative">
                {isMuted ? (
                  <MicOff className="w-7 h-7 text-red-600" />
                ) : isAiSpeaking ? (
                  <Bot className="w-7 h-7 text-[#6D28D9]" />
                ) : isRecording ? (
                  <Mic className="w-7 h-7 text-[#0F766E]" />
                ) : (
                  <Mic className="w-7 h-7 text-[#141311]" />
                )}
              </div>
            </div>

            <div className="flex items-center justify-center gap-1.5 h-4 my-0.5 shrink-0">
              {[8, 14, 18, 22, 14, 20, 12, 16, 8].map((h, i) => {
                const active = isAiSpeaking || (isLiveActive && !isMuted && micLevel > 10);
                const height = active
                  ? isAiSpeaking
                    ? h
                    : Math.max(4, Math.min(20, Math.round((micLevel / 100) * 20)))
                  : 4;

                return (
                  <span
                    key={i}
                    style={{ height: `${height}px`, transition: 'height 0.12s ease' }}
                    className={`w-1 rounded-full ${
                      isAiSpeaking ? 'bg-[#111114]' : isRecording ? 'bg-[#10B981]' : 'bg-[#D6D0C4]'
                    }`}
                  />
                );
              })}
            </div>

            <div className="flex-1 min-h-[88px] max-h-[136px] bg-[#F5F4F0] rounded-2xl border border-[#E4DFD5] p-3 overflow-y-auto space-y-2 text-xs font-sans">
              {liveTranscript.length === 0 ? (
                <div className="text-[#736E66] text-center py-4 text-[11.5px] leading-relaxed">
                  Tap <strong>&ldquo;Start Voice Call&rdquo;</strong> or type a question below to test EmperorNexus AI.
                </div>
              ) : (
                liveTranscript.map((t, idx) => {
                  const isUser = t.speaker === 'You';
                  return (
                    <div
                      key={idx}
                      className={`p-2.5 rounded-xl text-xs space-y-0.5 ${
                        isUser
                          ? 'bg-[#111114]/20 border border-[#6D28D9]/25 text-[#141311] ml-4'
                          : 'bg-white border border-[#E4DFD5] text-[#141311] mr-4'
                      }`}
                    >
                      <span
                        className={`text-[9.5px] font-bold uppercase tracking-wider ${
                          isUser ? 'text-[#0F766E]' : 'text-[#6D28D9]'
                        }`}
                      >
                        {t.speaker}
                      </span>
                      <p className="text-[#141311] leading-relaxed font-medium">{t.text}</p>
                    </div>
                  );
                })
              )}

              {isRecording && !isMuted && (
                <div className="p-2 rounded-xl bg-[#0F766E]/10 border border-[#0F766E]/25 text-[#0F766E] flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider">
                    Listening… Speak freely
                  </span>
                  <button
                    type="button"
                    onClick={() => finishRecordingAndTranscribe()}
                    className="px-2.5 py-0.5 rounded-full bg-[#0F766E] text-white text-[10px] font-bold cursor-pointer"
                  >
                    Send Now
                  </button>
                </div>
              )}
            </div>

            {isLiveActive ? (
              <div className="flex items-center justify-center gap-5 pt-2 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={isMuted ? 'Unmute Microphone' : 'Mute Microphone'}
                  aria-pressed={isMuted}
                  className={`w-11 h-11 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                    isMuted
                      ? 'bg-red-500/15 border-red-500/35 text-red-600'
                      : 'bg-[#F5F4F0] border-[#DFD9CE] hover:bg-[#ECE8DF] text-[#141311]'
                  }`}
                  title={isMuted ? 'Unmute Mic' : 'Mute Mic'}
                >
                  {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>

                <button
                  type="button"
                  onClick={() => endLiveCall()}
                  aria-label="End Call"
                  className="w-12 h-12 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center transition-colors cursor-pointer"
                  title="End Call"
                >
                  <PhoneOff className="w-5 h-5" />
                </button>

                {isAiSpeaking ? (
                  <button
                    type="button"
                    onClick={interruptAi}
                    aria-label="Interrupt EmperorNexus AI"
                    className="w-11 h-11 rounded-full bg-[#111114]/20 border border-[#6D28D9]/30 text-[#6D28D9] flex items-center justify-center hover:bg-[#111114]/30 transition-colors cursor-pointer"
                    title="Interrupt EmperorNexus AI"
                  >
                    <Pause className="w-4 h-4" />
                  </button>
                ) : isRecording ? (
                  <button
                    type="button"
                    onClick={() => finishRecordingAndTranscribe()}
                    aria-label="Send Speech Now"
                    className="w-11 h-11 rounded-full bg-[#0F766E]/10 border border-[#0F766E]/25 text-[#0F766E] flex items-center justify-center transition-colors cursor-pointer"
                    title="Done Speaking - Send Now"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleToggleMicPill}
                    aria-label="Tap to Speak"
                    className="w-11 h-11 rounded-full bg-[#F5F4F0] border border-[#DFD9CE] hover:bg-[#ECE8DF] text-[#141311] flex items-center justify-center transition-colors cursor-pointer"
                    title="Tap to Speak"
                  >
                    <Mic className="w-4 h-4" />
                  </button>
                )}
              </div>
            ) : (
              <div className="pt-2 shrink-0">
                <button
                  type="button"
                  onClick={startLiveCall}
                  className="w-full py-2.5 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-[0_10px_28px_-10px_rgba(20,19,17,0.35)] transition-colors cursor-pointer"
                >
                  <PhoneCall className="w-4 h-4" />
                  <span>Start Voice Call with EmperorNexus</span>
                </button>
              </div>
            )}

            <div className="flex items-center gap-1.5 bg-[#F5F4F0] border border-[#DFD9CE] rounded-full p-1 mt-2 shrink-0 focus-within:border-[#141311] transition-colors">
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && textInput.trim()) {
                    const msg = textInput.trim();
                    setTextInput('');
                    if (isUserRecordingRef.current) finishRecordingAndTranscribe();
                    setLiveTranscript((prev) => [...prev, { speaker: 'You', text: msg }]);
                    handleSendLiveMessage(msg);
                  }
                }}
                placeholder="Type a question or speak into mic..."
                className="flex-1 px-3 py-1 text-xs bg-transparent text-[#141311] placeholder:text-[#736E66] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (textInput.trim()) {
                    const msg = textInput.trim();
                    setTextInput('');
                    if (isUserRecordingRef.current) finishRecordingAndTranscribe();
                    setLiveTranscript((prev) => [...prev, { speaker: 'You', text: msg }]);
                    handleSendLiveMessage(msg);
                  }
                }}
                className="p-2 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white transition-colors cursor-pointer"
                aria-label="Send message"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </>
        )}
      </div>

      {/* Floating Launcher Pill */}
      <div
        className={`fixed bottom-5 right-4 sm:bottom-6 sm:right-6 z-50 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          (cookieBannerVisible || mobileNavOpen) && !isOpen
            ? 'opacity-0 translate-y-3 pointer-events-none sm:opacity-100 sm:translate-y-0 sm:pointer-events-auto'
            : 'opacity-100 translate-y-0 pointer-events-auto'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            const nextOpen = !isOpen;
            setIsOpen(nextOpen);
            if (!nextOpen && isLiveActive) {
              endLiveCall();
            }
          }}
          aria-expanded={isOpen}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold shadow-[0_24px_64px_-20px_rgba(20,19,17,0.26)] transition-all active:scale-[0.97] cursor-pointer border ${
            isOpen
              ? 'bg-[#FAF9F6] border-[#D6D0C4] text-[#141311] hover:bg-[#ECE8DF]'
              : 'bg-[#111114] border-[#141311]/15 text-white hover:bg-[#6D28D9] shadow-[0_10px_28px_-10px_rgba(20,19,17,0.35)]'
          }`}
          aria-label="Talk to EmperorNexus live"
        >
          <span className="relative flex items-center justify-center">
            <Mic className="w-3.5 h-3.5 text-white" />
            {!isOpen && (
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#10B981] ring-2 ring-[#111114]" />
            )}
          </span>
          <span>{isOpen ? 'Close Concierge' : 'Talk to EmperorNexus'}</span>
        </button>
      </div>
    </>
  );
}
