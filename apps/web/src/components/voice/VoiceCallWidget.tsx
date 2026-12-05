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

export function VoiceCallWidget() {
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

  // Timer interval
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
    setLiveStatus('TalkNex AI is thinking…');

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

      setLiveTranscript((prev) => [...prev, { speaker: 'TalkNex AI', text: reply }]);
      speakAiReply(reply);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
      const fallback =
        'Unable to reach the voice assistant right now. Please try again in a moment or book a live demo.';
      setLiveTranscript((prev) => [...prev, { speaker: 'TalkNex AI', text: fallback }]);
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
    setLiveStatus('TalkNex AI Responding…');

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
                speaker: msg.speaker === 'USER' ? 'You' : 'TalkNex AI',
                text: String(msg.text)
              }
            ]);
          } else if (msg?.type === 'status') {
            if (msg.state === 'speaking') {
              setIsAiSpeaking(true);
              setLiveStatus('TalkNex AI Speaking · Interrupt anytime');
            } else if (msg.state === 'thinking') {
              setIsAiSpeaking(false);
              setLiveStatus('TalkNex AI Thinking…');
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
    setLiveStatus('Connecting to TalkNex Voice AI…');
    await playTelephonyChime();

    // Try real-time LiveKit WebRTC first; fall back cleanly to local voice pipeline when unavailable
    const connectedLiveKit = await connectLiveKitSession();
    if (connectedLiveKit) {
      setLiveTranscript([
        {
          speaker: 'TalkNex AI',
          text: 'Connected via real-time audio. Speak naturally in Hindi, Gujarati, or English.'
        }
      ]);
      return;
    }

    await setupAudioStream();

    const initialGreeting =
      'Namaste! Main TalkNex AI voice assistant bol rahi hoon. Aap TalkNex ke baare mein kya janna chahte hain? Jaise hamare pricing plans ya voice bot features?';

    setLiveTranscript([
      {
        speaker: 'TalkNex AI',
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

  return (
    <>
      <div ref={livekitAudioContainerRef} className="hidden" />

      <div
        role="dialog"
        aria-label="TalkNex Voice Concierge"
        aria-hidden={!isOpen}
        className={`fixed bottom-20 right-4 sm:right-6 z-50 w-[360px] sm:w-[388px] max-w-[calc(100vw-2rem)] h-[560px] max-h-[calc(100vh-6rem)] bg-white rounded-[24px] border border-[#E6E0D6] text-[#141311] shadow-paper-lg flex flex-col justify-between p-5 overflow-hidden font-sans origin-bottom-right transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isOpen
            ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
            : 'opacity-0 translate-y-4 scale-95 pointer-events-none'
        }`}
      >
          <div className="flex items-center justify-between shrink-0 pb-3 border-b border-[#E6E0D6]">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FAF8F5] border border-[#E6E0D6] text-[11px] font-semibold text-[#141311]">
              <span
                className={`w-2 h-2 rounded-full ${
                  isLiveActive ? 'bg-[#166534]' : 'bg-[#CFC7BA]'
                }`}
              />
              <span>TalkNex Live</span>
            </div>

            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold text-[#57534E] tracking-wider tabular-nums">
                {formatTimer(seconds)}
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  if (isLiveActive) endLiveCall();
                }}
                className="p-1.5 rounded-full hover:bg-[#F3EFE8] text-[#78716C] hover:text-[#141311] transition-colors cursor-pointer"
                aria-label="Minimize Call"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="text-center mt-2 shrink-0">
            <h3 className="font-editorial text-2xl text-[#141311]">
              TalkNex Voice Concierge
            </h3>
            <p className="text-[11px] font-medium text-[#78716C] mt-0.5">
              Speak naturally in Hindi, Gujarati, or English
            </p>
            <div className="flex items-center justify-center gap-1.5 mt-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  isMuted
                    ? 'bg-[#B91C1C]'
                    : isAiSpeaking
                    ? 'bg-[#D94E28] animate-pulse'
                    : isRecording
                    ? 'bg-[#166534] animate-ping'
                    : isLiveActive
                    ? 'bg-[#166534]'
                    : 'bg-[#CFC7BA]'
                }`}
              />
              <span
                className={`text-xs font-semibold ${
                  isMuted
                    ? 'text-[#B91C1C]'
                    : isAiSpeaking
                    ? 'text-[#D94E28]'
                    : isRecording
                    ? 'text-[#166534]'
                    : 'text-[#57534E]'
                }`}
              >
                {isLiveActive ? liveStatus : 'Ready to talk · Tap Start Call'}
              </span>
            </div>
          </div>

          <div className="relative w-28 h-28 mx-auto my-1 flex items-center justify-center shrink-0">
            {(isAiSpeaking || isRecording) && !isMuted && (
              <>
                <span className="absolute inset-0 rounded-full border border-[#D94E28]/35 animate-ping pointer-events-none" />
                <span className="absolute -inset-2 rounded-full border border-[#E6E0D6] animate-pulse pointer-events-none" />
              </>
            )}

            <div className="w-20 h-20 rounded-full bg-[#FAF8F5] border border-[#E6E0D6] shadow-paper flex items-center justify-center z-10 relative">
              {isMuted ? (
                <MicOff className="w-8 h-8 text-[#B91C1C]" />
              ) : isAiSpeaking ? (
                <Bot className="w-8 h-8 text-[#D94E28]" />
              ) : isRecording ? (
                <Mic className="w-8 h-8 text-[#166534]" />
              ) : (
                <Mic className="w-8 h-8 text-[#141311]" />
              )}
            </div>
          </div>

          <div className="flex items-center justify-center gap-1.5 h-5 my-0.5 shrink-0">
            {[8, 14, 18, 22, 14, 20, 12, 16, 8].map((h, i) => {
              const active = isAiSpeaking || (isLiveActive && !isMuted && micLevel > 10);
              const height = active
                ? isAiSpeaking
                  ? h
                  : Math.max(4, Math.min(22, Math.round((micLevel / 100) * 22)))
                : 4;

              return (
                <span
                  key={i}
                  style={{ height: `${height}px`, transition: 'height 0.12s ease' }}
                  className={`w-1 rounded-full ${
                    isAiSpeaking ? 'bg-[#D94E28]' : isRecording ? 'bg-[#166534]' : 'bg-[#D6CFC3]'
                  }`}
                />
              );
            })}
          </div>

          <div className="flex-1 min-h-[96px] max-h-[140px] bg-[#FAF8F5] rounded-2xl border border-[#E6E0D6] p-3 overflow-y-auto space-y-2 text-xs font-sans">
            {liveTranscript.length === 0 ? (
              <div className="text-[#78716C] text-center py-5 text-[11.5px] leading-relaxed">
                Click <strong>&ldquo;Start Call&rdquo;</strong> below to test TalkNex live in Hindi, Gujarati, or English.
              </div>
            ) : (
              liveTranscript.map((t, idx) => {
                const isUser = t.speaker === 'You';
                return (
                  <div
                    key={idx}
                    className={`p-2.5 rounded-xl text-xs space-y-0.5 ${
                      isUser
                        ? 'bg-[#ECE6DC] text-[#141311] ml-4'
                        : 'bg-white border border-[#E6E0D6] text-[#141311] mr-4'
                    }`}
                  >
                    <span
                      className={`text-[9.5px] font-bold uppercase tracking-wider ${
                        isUser ? 'text-[#57534E]' : 'text-[#D94E28]'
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
              <div className="p-2 rounded-xl bg-[#ECFDF3] border border-[#D1FADF] text-[#166534] flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider">
                  Listening… Speak freely
                </span>
                <button
                  type="button"
                  onClick={() => finishRecordingAndTranscribe()}
                  className="px-2.5 py-0.5 rounded-full bg-[#166534] hover:bg-[#14532D] text-white text-[10px] font-semibold cursor-pointer"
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
                    ? 'bg-red-50 border-red-200 text-[#B91C1C]'
                    : 'bg-[#FAF8F5] border-[#E6E0D6] hover:bg-[#F3EFE8] text-[#141311]'
                }`}
                title={isMuted ? 'Unmute Mic' : 'Mute Mic'}
              >
                {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => endLiveCall()}
                aria-label="End Call"
                className="w-14 h-14 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white flex items-center justify-center shadow-paper transition-colors cursor-pointer"
                title="End Call"
              >
                <PhoneOff className="w-5 h-5" />
              </button>

              {isAiSpeaking ? (
                <button
                  type="button"
                  onClick={interruptAi}
                  aria-label="Interrupt TalkNex AI"
                  className="w-11 h-11 rounded-full bg-[#FDF0EC] border border-[#FADBD1] text-[#D94E28] flex items-center justify-center hover:bg-[#FBE0D7] transition-colors cursor-pointer"
                  title="Interrupt TalkNex AI"
                >
                  <Pause className="w-4 h-4" />
                </button>
              ) : isRecording ? (
                <button
                  type="button"
                  onClick={() => finishRecordingAndTranscribe()}
                  aria-label="Send Speech Now"
                  className="w-11 h-11 rounded-full bg-[#ECFDF3] border border-[#D1FADF] text-[#166534] flex items-center justify-center transition-colors cursor-pointer"
                  title="Done Speaking - Send Now"
                >
                  <CheckCircle2 className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleToggleMicPill}
                  aria-label="Tap to Speak"
                  className="w-11 h-11 rounded-full bg-[#FAF8F5] border border-[#E6E0D6] hover:bg-[#F3EFE8] text-[#141311] flex items-center justify-center transition-colors cursor-pointer"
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
                className="w-full py-3 rounded-full bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <PhoneCall className="w-4 h-4 text-[#D94E28]" />
                <span>Start Call with TalkNex</span>
              </button>
            </div>
          )}

          <div className="flex items-center gap-1.5 bg-[#FAF8F5] border border-[#E6E0D6] rounded-full p-1 mt-2 shrink-0 focus-within:border-[#141311] transition-colors">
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
              className="flex-1 px-3 py-1 text-xs bg-transparent text-[#141311] placeholder:text-[#78716C] focus:outline-none"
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
              className="p-2 rounded-full bg-[#141311] hover:bg-[#D94E28] text-[#FAF8F5] transition-colors cursor-pointer"
              aria-label="Send message"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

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
          className={`flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold shadow-paper-lg transition-all active:scale-[0.97] cursor-pointer border ${
            isOpen
              ? 'bg-white border-[#E6E0D6] text-[#141311] hover:bg-[#F3EFE8]'
              : 'bg-[#141311] border-[#141311] text-[#FAF8F5] hover:bg-[#24221F]'
          }`}
          aria-label="Talk to TalkNex live"
        >
          <span className="relative flex items-center justify-center">
            <Mic className="w-3.5 h-3.5 text-[#D94E28]" />
            {!isOpen && (
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#166534] ring-2 ring-[#141311]" />
            )}
          </span>
          <span>{isOpen ? 'Close Call' : 'Talk to TalkNex'}</span>
        </button>
      </div>
    </>
  );
}
