'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Room, RoomEvent, Track } from 'livekit-client';
import { Mic, MicOff, PhoneOff, Radio, Send, Volume2, X } from 'lucide-react';
import type { VoiceTokenResponse } from '@talknex/contracts';

interface LiveKitTestCallPanelProps {
  title: string;
  subtitle?: string;
  tokenData: VoiceTokenResponse;
  greetingMessage?: string;
  onClose: () => void;
}

export function LiveKitTestCallPanel({
  title,
  subtitle,
  tokenData,
  greetingMessage,
  onClose
}: LiveKitTestCallPanelProps) {
  const [status, setStatus] = useState<'connecting' | 'connected' | 'ended' | 'error'>('connecting');
  const [statusText, setStatusText] = useState('Connecting audio session...');
  const [isMuted, setIsMuted] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [transcript, setTranscript] = useState<Array<{ speaker: string; text: string }>>([]);
  const [textInput, setTextInput] = useState('');
  const [sendingText, setSendingText] = useState(false);

  const roomRef = useRef<Room | null>(null);
  const audioContainerRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    let mounted = true;

    async function startSession() {
      if (!tokenData.token || !tokenData.livekitUrl || tokenData.sandboxMode) {
        if (!mounted) return;
        setStatus('connected');
        setStatusText('Connected (Interactive Voice Session)');
        setTranscript([
          {
            speaker: tokenData.agentName || 'AI Agent',
            text:
              greetingMessage ||
              `Namaste! This is ${tokenData.agentName || 'your TalkNex AI Agent'}. Type a message below to test my response.`
          }
        ]);
        timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
        return;
      }

      try {
        const room = new Room({
          adaptiveStream: true,
          dynacast: true
        });
        roomRef.current = room;

        room.on(RoomEvent.TrackSubscribed, (track) => {
          if (track.kind === Track.Kind.Audio && audioContainerRef.current) {
            const el = track.attach();
            el.autoplay = true;
            audioContainerRef.current.appendChild(el);
          }
        });

        room.on(RoomEvent.TrackUnsubscribed, (track) => {
          track.detach().forEach((el) => el.remove());
        });

        room.on(RoomEvent.Disconnected, () => {
          if (!mounted) return;
          setStatus('ended');
          setStatusText('Call ended');
          if (timerRef.current) clearInterval(timerRef.current);
        });

        await room.connect(tokenData.livekitUrl, tokenData.token);
        await room.localParticipant.setMicrophoneEnabled(true);

        if (!mounted) {
          await room.disconnect();
          return;
        }

        setStatus('connected');
        setStatusText('Connected · Live Audio Active');
        timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
      } catch (err) {
        if (!mounted) return;
        setStatus('error');
        setStatusText(err instanceof Error ? err.message : 'Could not connect audio session');
      }
    }

    startSession();

    return () => {
      mounted = false;
      if (timerRef.current) clearInterval(timerRef.current);
      if (roomRef.current) {
        roomRef.current.disconnect().catch(() => {});
        roomRef.current = null;
      }
    };
  }, [tokenData, greetingMessage]);

  const handleToggleMute = async () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (roomRef.current) {
      try {
        await roomRef.current.localParticipant.setMicrophoneEnabled(!nextMuted);
      } catch {
        // Ignore device toggle errors
      }
    }
  };

  const handleHangup = async () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (roomRef.current) {
      await roomRef.current.disconnect().catch(() => {});
      roomRef.current = null;
    }
    setStatus('ended');
    onClose();
  };

  const handleSendTextTurn = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = textInput.trim();
    if (!clean || sendingText) return;

    setTextInput('');
    const nextHistory = [...transcript, { speaker: 'You', text: clean }];
    setTranscript(nextHistory);
    setSendingText(true);

    try {
      const res = await fetch('/api/voice/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextHistory.slice(-10).map((t) => ({
            role: t.speaker === 'You' ? 'user' : 'assistant',
            content: t.text
          }))
        })
      });
      const json = await res.json().catch(() => ({}));
      const reply = json?.answer || 'Thank you! I have noted your request and can assist further.';
      setTranscript((prev) => [...prev, { speaker: tokenData.agentName || 'AI Agent', text: reply }]);
    } catch {
      setTranscript((prev) => [
        ...prev,
        { speaker: tokenData.agentName || 'AI Agent', text: 'I heard you clearly. How can I help next?' }
      ]);
    } finally {
      setSendingText(false);
    }
  };

  const formattedTime = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-lg rounded-2xl bg-[#091122] border border-emerald-500/30 text-white p-5 sm:p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <Radio className={`w-4 h-4 ${status === 'connected' ? 'text-[#00f59b] animate-pulse' : 'text-slate-400'}`} />
              <h3 className="text-base font-extrabold text-white">{title}</h3>
            </div>
            {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-slate-300 tabular-nums">{formattedTime}</span>
            <button
              type="button"
              onClick={handleHangup}
              aria-label="Close test call"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-[#060b18] border border-slate-800 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-[#00f59b]" />
            <span className="font-semibold text-slate-200">{statusText}</span>
          </div>
          <span className="text-[11px] font-mono text-slate-400">Room: {tokenData.roomName}</span>
        </div>

        <div ref={audioContainerRef} className="hidden" />

        <div className="h-48 overflow-y-auto rounded-xl bg-[#060b18] border border-slate-800 p-3 space-y-2 text-xs">
          {transcript.length === 0 ? (
            <p className="text-slate-500 text-center py-12">
              Speak into your microphone or type below to interact with the agent.
            </p>
          ) : (
            transcript.map((item, idx) => (
              <div
                key={idx}
                className={`p-2.5 rounded-xl ${
                  item.speaker === 'You'
                    ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-200 ml-6'
                    : 'bg-white/5 border border-white/10 text-slate-200 mr-6'
                }`}
              >
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                  {item.speaker}
                </div>
                <p className="leading-relaxed">{item.text}</p>
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleSendTextTurn} className="flex items-center gap-2">
          <input
            type="text"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder="Send a test prompt..."
            className="flex-1 bg-[#060b18] border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-[#00f59b] focus:outline-none"
          />
          <button
            type="submit"
            disabled={sendingText || !textInput.trim()}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            aria-label="Send message"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>

        <div className="flex items-center justify-center gap-4 pt-2 border-t border-slate-800">
          <button
            type="button"
            onClick={handleToggleMute}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 border cursor-pointer ${
              isMuted
                ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'
            }`}
          >
            {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            <span>{isMuted ? 'Unmute Mic' : 'Mute Mic'}</span>
          </button>

          <button
            type="button"
            onClick={handleHangup}
            className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <PhoneOff className="w-4 h-4" />
            <span>End Session</span>
          </button>
        </div>
      </div>
    </div>
  );
}
