'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Room, RoomEvent, Track } from 'livekit-client';
import { VoiceChannel } from '@talknex/shared';
import {
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  X,
  Send,
  Bot,
  Pause,
  CheckCircle2
} from 'lucide-react';
import { portalApi } from '../../services/portal';

export interface PhoneDemoProps {
  variant?: 'floating' | 'phone';
  phoneMeta?: {
    time: string;
    who: string;
    sub: string;
    sampleMessages: string[];
    sampleOk: string;
    isSamplePlaying?: boolean;
  };
}

export function VoiceCallWidget({ variant = 'floating', phoneMeta }: PhoneDemoProps = {}) {
  const [isOpen, setIsOpen] = useState(false);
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

  // Engine Refs (prevent stale closures & resource leaks)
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
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
      audioContextRef.current = new AudioCtx();
    }
    if (audioContextRef.current.state === 'suspended') {
      await audioContextRef.current.resume().catch(() => {});
    }
    return audioContextRef.current;
  };

  // Play telephone connection chime reusing single AudioContext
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

  // Timer interval (00:00 -> 02:00 cap/loop when active)
  useEffect(() => {
    const running = isLiveActive || Boolean(phoneMeta?.isSamplePlaying);
    if (running) {
      setSeconds(0);
      timerRef.current = setInterval(() => {
        setSeconds((prev) => (prev >= 120 ? 0 : prev + 1));
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
      setSeconds(0);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isLiveActive, phoneMeta?.isSamplePlaying]);

  // Sync cookie banner visibility, widget open event & Escape close (Just-in-Time mic permission)
  useEffect(() => {
    try {
      setCookieBannerVisible(!localStorage.getItem('talknex_cookie_consent_v1'));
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

    const onOpenWidget = () => {
      setIsOpen(true);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        if (isLiveActiveRef.current) endLiveCall();
      }
    };

    window.addEventListener('talknex:cookie-banner-state', onCookieState);
    window.addEventListener('talknex:mobile-nav-state', onMobileNavState);
    window.addEventListener('talknex:open-voice-widget', onOpenWidget);
    document.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('talknex:cookie-banner-state', onCookieState);
      window.removeEventListener('talknex:mobile-nav-state', onMobileNavState);
      window.removeEventListener('talknex:open-voice-widget', onOpenWidget);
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
    setLiveStatus('Emperor Nexus AI is thinking…');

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

      setLiveTranscript((prev) => [...prev, { speaker: 'Emperor Nexus AI', text: reply }]);
      speakAiReply(reply);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
      const fallback =
        'Unable to reach the voice assistant right now. Please try again in a moment or book a live demo.';
      setLiveTranscript((prev) => [...prev, { speaker: 'Emperor Nexus AI', text: fallback }]);
      speakAiReply(fallback);
    } finally {
      if (activeChatAbortControllerRef.current === abortCtrl) {
        activeChatAbortControllerRef.current = null;
      }
    }
  };

  const speakAiReply = (text: string) => {
    // LiveKit streams neural studio audio directly when connected; in sandbox text-fallback mode,
    // show a smooth acoustic response indicator without robotic OS browser TTS.
    isAiSpeakingRef.current = true;
    setIsAiSpeaking(true);
    setLiveStatus('Emperor Nexus AI Responding…');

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
                speaker: msg.speaker === 'USER' ? 'You' : 'Emperor Nexus AI',
                text: String(msg.text)
              }
            ]);
          } else if (msg?.type === 'status') {
            if (msg.state === 'speaking') {
              setIsAiSpeaking(true);
              setLiveStatus('Emperor Nexus AI Speaking · Interrupt anytime');
            } else if (msg.state === 'thinking') {
              setIsAiSpeaking(false);
              setLiveStatus('Emperor Nexus AI Thinking…');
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
    setLiveStatus('Connecting to Emperor Nexus Voice AI…');
    await playTelephonyChime();

    // Try real-time LiveKit WebRTC with a fast 1.5s cap; fall back cleanly to local voice pipeline when unavailable
    const connectedLiveKit = await Promise.race([
      connectLiveKitSession(),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 1500))
    ]);
    if (connectedLiveKit) {
      setLiveTranscript([
        {
          speaker: 'Emperor Nexus AI',
          text: 'Connected via real-time audio. Speak naturally in Hindi, Gujarati, or English.'
        }
      ]);
      return;
    }

    await setupAudioStream();

    const initialGreeting =
      'Namaste! Main Emperor Nexus AI voice assistant bol rahi hoon. Aap Emperor Nexus ke baare mein kya janna chahte hain? Jaise hamare pricing plans ya voice bot features?';

    setLiveTranscript([
      {
        speaker: 'Emperor Nexus AI',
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

  const formatTimer = (totalSeconds: number) => {
    const mins = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
    const secs = String(totalSeconds % 60).padStart(2, '0');
    return `${mins}:${secs}`;
  };

  if (variant === 'phone' && phoneMeta) {
    return (
      <>
        <div ref={livekitAudioContainerRef} className="hidden" />
        <div className="st">
          <span>{phoneMeta.time}</span>
          <svg viewBox="0 0 60 16">
            <path d="M0 11h3v4H0zM5 8h3v7H5zM10 5h3v10h-3zM15 1h3v14h-3z" />
            <path
              d="M28 2h22a4 4 0 0 1 4 4v4a4 4 0 0 1-4 4H28a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4zm0 1.5A2.5 2.5 0 0 0 25.5 6v4a2.5 2.5 0 0 0 2.5 2.5h22a2.5 2.5 0 0 0 2.5-2.5V6A2.5 2.5 0 0 0 50 3.5zM56 6c2 .5 2 3.5 0 4z"
              fillRule="evenodd"
            />
            <rect x="27" y="5" width="18" height="6" rx="1.5" />
          </svg>
        </div>

        <div className="who">{isLiveActive ? 'Emperor Nexus Live' : phoneMeta.who}</div>
        <div className="sub">
          {isLiveActive ? liveStatus : phoneMeta.sub}
        </div>
        <div className="tmr" aria-label="Call duration">
          <span>{formatTimer(seconds)}</span>
        </div>

        {isLiveActive && (
          <div className="flex items-center justify-center gap-1 h-4 my-1 shrink-0">
            {[6, 12, 16, 20, 12, 18, 10, 14, 6].map((h, i) => {
              const active = isAiSpeaking || (!isMuted && micLevel > 10);
              const height = active
                ? isAiSpeaking
                  ? h
                  : Math.max(4, Math.min(20, Math.round((micLevel / 100) * 20)))
                : 4;
              return (
                <span
                  key={i}
                  style={{ height: `${height}px`, transition: 'height 0.12s ease' }}
                  className={`w-[3px] rounded-full ${
                    isAiSpeaking ? 'bg-[#F8B51A]' : isRecording ? 'bg-[#34D399]' : 'bg-white/30'
                  }`}
                />
              );
            })}
          </div>
        )}

        <div className="ms" data-lenis-prevent="">
          {isLiveActive || liveTranscript.length > 0 ? (
            <>
              {liveTranscript.map((t, idx) => {
                const isAi = t.speaker !== 'You';
                return (
                  <p
                    key={idx}
                    className={isAi ? 'n' : undefined}
                    style={{ '--i': idx } as React.CSSProperties}
                  >
                    {t.text}
                  </p>
                );
              })}
              {isRecording && !isMuted && (
                <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#0C8F57]/30 border border-[#34D399]/50 text-[0.82em] text-white">
                  <span>Listening… Speak freely</span>
                  <button
                    type="button"
                    onClick={() => finishRecordingAndTranscribe()}
                    className="px-2 py-0.5 rounded-full bg-[#34D399] text-[#14101f] font-bold cursor-pointer"
                  >
                    Send
                  </button>
                </div>
              )}
            </>
          ) : (
            <>
              {phoneMeta.sampleMessages.map((line, j) => {
                const isAi = line.startsWith('*');
                return (
                  <p
                    key={j}
                    className={isAi ? 'n' : undefined}
                    style={{ '--i': j } as React.CSSProperties}
                  >
                    {isAi ? line.slice(1) : line}
                  </p>
                );
              })}
              <p className="ok" style={{ '--i': phoneMeta.sampleMessages.length } as React.CSSProperties}>
                {phoneMeta.sampleOk}
              </p>
            </>
          )}
        </div>

        <form
          className="demo-bar"
          onSubmit={(e) => {
            e.preventDefault();
            if (!textInput.trim()) return;
            const msg = textInput.trim();
            setTextInput('');
            if (isUserRecordingRef.current) finishRecordingAndTranscribe();
            setLiveTranscript((prev) => [...prev, { speaker: 'You', text: msg }]);
            handleSendLiveMessage(msg);
          }}
        >
          <input
            type="text"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder="Type or tap Start Call..."
            aria-label="Ask Emperor Nexus live"
          />
          <button type="submit" disabled={!textInput.trim()}>
            Send
          </button>
        </form>

        {isLiveActive ? (
          <div className="ctl">
            <button
              type="button"
              className={isMuted ? 'muted' : 'mic-on'}
              onClick={handleToggleMute}
              aria-label={isMuted ? 'Unmute Microphone' : 'Mute Microphone'}
              title={isMuted ? 'Unmute Mic' : 'Mute Mic'}
            >
              {isMuted ? <MicOff /> : <Mic />}
            </button>
            <button
              type="button"
              className="x"
              onClick={() => endLiveCall()}
              aria-label="End Call"
              title="End Call"
            >
              <PhoneOff />
            </button>
            {isAiSpeaking ? (
              <button
                type="button"
                onClick={interruptAi}
                aria-label="Interrupt AI"
                title="Interrupt Emperor Nexus AI"
              >
                <Pause />
              </button>
            ) : isRecording ? (
              <button
                type="button"
                className="mic-on"
                onClick={() => finishRecordingAndTranscribe()}
                aria-label="Send Speech Now"
                title="Done Speaking - Send Now"
              >
                <CheckCircle2 />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleToggleMicPill}
                aria-label="Tap to Speak"
                title="Tap to Speak"
              >
                <Mic />
              </button>
            )}
          </div>
        ) : (
          <div className="ctl">
            <button
              type="button"
              onClick={startLiveCall}
              className="start-call-pill"
              aria-label="Start Call with Emperor Nexus"
            >
              <PhoneCall />
              <span>Start Call with Emperor Nexus</span>
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <div ref={livekitAudioContainerRef} className="hidden" />

      <div
        role="dialog"
        aria-label="Emperor Nexus Voice Concierge"
        aria-hidden={!isOpen}
        data-lenis-prevent=""
        style={{
          fontFamily: 'var(--font-barlow-semi), var(--font-baloo-bhai), "Arial Narrow", sans-serif'
        }}
        className={`fixed bottom-[76px] right-4 sm:right-6 z-[60] w-[356px] sm:w-[378px] max-w-[calc(100vw-2rem)] h-[476px] max-h-[calc(100dvh-164px)] bg-[#F3EEE4] rounded-[12px] border-2 border-[#17132A] text-[#17132A] shadow-[6px_6px_0_#17132A] flex flex-col justify-between p-4 overflow-hidden origin-bottom-right transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isOpen
            ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
            : 'opacity-0 translate-y-4 scale-95 pointer-events-none'
        }`}
      >
          <div className="flex items-center justify-between shrink-0 pb-2.5 border-b-2 border-[#17132A]/15">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-[6px] bg-[#F8B51A] border-2 border-[#17132A] text-[13px] font-bold text-[#17132A]">
              <span
                className={`w-2 h-2 rounded-full ${
                  isLiveActive ? 'bg-[#0C8F57]' : 'bg-[#17132A]'
                }`}
              />
              <span>Emperor Nexus Live</span>
            </div>

            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold text-[#17132A] tracking-wider tabular-nums">
                {formatTimer(seconds)}
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  if (isLiveActive) endLiveCall();
                }}
                className="w-7 h-7 rounded-[6px] border-2 border-[#17132A] bg-white hover:bg-[#17132A] text-[#17132A] hover:text-[#F3EEE4] flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Minimize Call"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="text-center mt-1.5 shrink-0">
            <h3
              className="uppercase text-[#17132A] leading-[0.9] tracking-[0.01em]"
              style={{
                fontFamily: 'var(--font-passion-one), var(--font-baloo-bhai), Impact, sans-serif',
                fontWeight: 900,
                fontSize: '28px'
              }}
            >
              Emperor Nexus Voice Concierge
            </h3>
            <p className="text-[14px] font-medium text-[#17132A]/75 mt-0.5">
              Speak naturally in Hindi, Gujarati, or English
            </p>
            <div className="flex items-center justify-center gap-1.5 mt-1">
              <span
                className={`w-2 h-2 rounded-full ${
                  isMuted
                    ? 'bg-[#EE4B2B]'
                    : isAiSpeaking
                    ? 'bg-[#3D22D6] animate-pulse'
                    : isRecording
                    ? 'bg-[#0C8F57] animate-ping'
                    : isLiveActive
                    ? 'bg-[#0C8F57]'
                    : 'bg-[#17132A]/40'
                }`}
              />
              <span
                className={`text-[14px] font-bold ${
                  isMuted
                    ? 'text-[#EE4B2B]'
                    : isAiSpeaking
                    ? 'text-[#3D22D6]'
                    : isRecording
                    ? 'text-[#0C8F57]'
                    : 'text-[#17132A]/80'
                }`}
              >
                {isLiveActive ? liveStatus : 'Ready to talk · Tap Start Call'}
              </span>
            </div>
          </div>

          <div className="relative w-20 h-20 mx-auto my-1 flex items-center justify-center shrink-0">
            {(isAiSpeaking || isRecording) && !isMuted && (
              <>
                <span className="absolute inset-0 rounded-full border-2 border-[#EE4B2B]/50 animate-ping pointer-events-none" />
                <span className="absolute -inset-1.5 rounded-full border-2 border-[#17132A]/25 animate-pulse pointer-events-none" />
              </>
            )}

            <div className="w-16 h-16 rounded-full bg-[#F8B51A] border-2 border-[#17132A] shadow-[3px_3px_0_#17132A] flex items-center justify-center z-10 relative">
              {isMuted ? (
                <MicOff className="w-7 h-7 text-[#EE4B2B]" />
              ) : isAiSpeaking ? (
                <Bot className="w-7 h-7 text-[#3D22D6]" />
              ) : isRecording ? (
                <Mic className="w-7 h-7 text-[#0C8F57]" />
              ) : (
                <Mic className="w-7 h-7 text-[#17132A]" />
              )}
            </div>
          </div>

          <div className="flex items-center justify-center gap-1.5 h-4 shrink-0">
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
                    isAiSpeaking ? 'bg-[#EE4B2B]' : isRecording ? 'bg-[#0C8F57]' : 'bg-[#17132A]/25'
                  }`}
                />
              );
            })}
          </div>

          <div
            data-lenis-prevent=""
            className="flex-1 min-h-[84px] max-h-[126px] bg-white rounded-[8px] border-2 border-[#17132A] p-3 overflow-y-auto space-y-2 text-[14px]"
          >
            {liveTranscript.length === 0 ? (
              <div className="text-[#17132A]/70 text-center py-4 text-[14px] leading-snug">
                Click <strong>&ldquo;Start Call&rdquo;</strong> below to test Emperor Nexus live in Hindi, Gujarati, or English.
              </div>
            ) : (
              liveTranscript.map((t, idx) => {
                const isUser = t.speaker === 'You';
                return (
                  <div
                    key={idx}
                    className={`p-2 rounded-[8px] text-[13.5px] space-y-0.5 ${
                      isUser
                        ? 'bg-[#8E82F0]/25 text-[#17132A] ml-4'
                        : 'bg-[#F8B51A]/35 border border-[#17132A]/20 text-[#17132A] mr-4'
                    }`}
                  >
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider ${
                        isUser ? 'text-[#2A1152]' : 'text-[#EE4B2B]'
                      }`}
                    >
                      {t.speaker}
                    </span>
                    <p className="text-[#17132A] leading-snug font-medium">{t.text}</p>
                  </div>
                );
              })
            )}

            {isRecording && !isMuted && (
              <div className="p-2 rounded-[8px] bg-[#0C8F57]/15 border border-[#0C8F57] text-[#0C8F57] flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider">
                  Listening… Speak freely
                </span>
                <button
                  type="button"
                  onClick={() => finishRecordingAndTranscribe()}
                  className="px-2.5 py-0.5 rounded-[5px] bg-[#0C8F57] hover:bg-[#17132A] text-white text-[11px] font-bold cursor-pointer"
                >
                  Send Now
                </button>
              </div>
            )}
          </div>

          {isLiveActive ? (
            <div className="flex items-center justify-center gap-4 pt-2 shrink-0">
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={isMuted ? 'Unmute Microphone' : 'Mute Microphone'}
                aria-pressed={isMuted}
                className={`w-10 h-10 rounded-full border-2 border-[#17132A] flex items-center justify-center transition-colors cursor-pointer ${
                  isMuted
                    ? 'bg-[#EE4B2B] text-white'
                    : 'bg-white hover:bg-[#F8B51A] text-[#17132A]'
                }`}
                title={isMuted ? 'Unmute Mic' : 'Mute Mic'}
              >
                {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => endLiveCall()}
                aria-label="End Call"
                className="w-12 h-12 rounded-full bg-[#EE4B2B] hover:bg-[#17132A] border-2 border-[#17132A] text-white flex items-center justify-center transition-colors cursor-pointer"
                title="End Call"
              >
                <PhoneOff className="w-5 h-5" />
              </button>

              {isAiSpeaking ? (
                <button
                  type="button"
                  onClick={interruptAi}
                  aria-label="Interrupt Emperor Nexus AI"
                  className="w-10 h-10 rounded-full bg-[#F8B51A] border-2 border-[#17132A] text-[#17132A] flex items-center justify-center hover:bg-[#EE4B2B] hover:text-white transition-colors cursor-pointer"
                  title="Interrupt Emperor Nexus AI"
                >
                  <Pause className="w-4 h-4" />
                </button>
              ) : isRecording ? (
                <button
                  type="button"
                  onClick={() => finishRecordingAndTranscribe()}
                  aria-label="Send Speech Now"
                  className="w-10 h-10 rounded-full bg-[#0C8F57] border-2 border-[#17132A] text-white flex items-center justify-center transition-colors cursor-pointer"
                  title="Done Speaking - Send Now"
                >
                  <CheckCircle2 className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleToggleMicPill}
                  aria-label="Tap to Speak"
                  className="w-10 h-10 rounded-full bg-white border-2 border-[#17132A] hover:bg-[#F8B51A] text-[#17132A] flex items-center justify-center transition-colors cursor-pointer"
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
                className="w-full min-h-[44px] rounded-[6px] bg-[#17132A] hover:bg-[#EE4B2B] text-[#F3EEE4] hover:text-white font-bold text-[16px] flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <PhoneCall className="w-4 h-4 text-[#F8B51A]" />
                <span>Start Call with Emperor Nexus</span>
              </button>
            </div>
          )}

          <div className="flex items-center gap-1.5 bg-white border-2 border-[#17132A] rounded-[6px] p-1 mt-1.5 shrink-0 focus-within:ring-2 focus-within:ring-[#F8B51A] transition-colors">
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
              className="flex-1 px-2.5 py-1 text-[14px] bg-transparent text-[#17132A] placeholder:text-[#17132A]/45 focus:outline-none"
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
              className="p-2 rounded-[5px] bg-[#17132A] hover:bg-[#EE4B2B] text-[#F3EEE4] transition-colors cursor-pointer"
              aria-label="Send message"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

      <div
        className={`fixed bottom-4 right-4 sm:bottom-5 sm:right-6 z-[60] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          (cookieBannerVisible || mobileNavOpen) && !isOpen
            ? 'opacity-0 translate-y-3 pointer-events-none sm:opacity-100 sm:translate-y-0 sm:pointer-events-auto'
            : 'opacity-100 translate-y-0 pointer-events-auto'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            if (typeof document !== 'undefined' && document.getElementById('work')) {
              window.dispatchEvent(new CustomEvent('talknex:scroll-to-phone'));
              return;
            }
            const nextOpen = !isOpen;
            setIsOpen(nextOpen);
            if (!nextOpen && isLiveActive) {
              endLiveCall();
            }
          }}
          aria-expanded={isOpen}
          style={{
            fontFamily: 'var(--font-barlow-semi), var(--font-baloo-bhai), "Arial Narrow", sans-serif'
          }}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-[8px] text-[15px] font-bold transition-all active:scale-[0.97] cursor-pointer border-2 border-[#17132A] shadow-[4px_4px_0_#17132A] ${
            isOpen
              ? 'bg-[#F8B51A] text-[#17132A] hover:bg-[#F3EEE4]'
              : 'bg-[#17132A] text-[#F3EEE4] hover:bg-[#EE4B2B] hover:text-white'
          }`}
          aria-label="Talk to Emperor Nexus live"
        >
          <span className="relative flex items-center justify-center">
            <Mic className={`w-4 h-4 ${isOpen ? 'text-[#17132A]' : 'text-[#F8B51A]'}`} />
            {!isOpen && (
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#0C8F57] ring-2 ring-[#17132A]" />
            )}
          </span>
          <span>{isOpen ? 'Close Call' : 'Talk to Emperor Nexus'}</span>
        </button>
      </div>
    </>
  );
}
