'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Room, RoomEvent, Track } from 'livekit-client';
import { Mic, MicOff, PhoneCall, PhoneOff, Send, Bot, Loader2 } from 'lucide-react';
import type { WidgetConfigResponse, WidgetChatResponse } from '@talknex/contracts';

function EmbedVoiceContent() {
  const searchParams = useSearchParams();
  const widgetKey = (searchParams.get('widgetKey') || '').trim();
  const paramApiBase = (searchParams.get('apiBase') || '').trim().replace(/\/+$/, '');

  const [apiBase, setApiBase] = useState(paramApiBase);
  const [config, setConfig] = useState<WidgetConfigResponse | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'connecting' | 'connected' | 'ended'>('idle');
  const [statusText, setStatusText] = useState('Ready to start live voice call');
  const [isMuted, setIsMuted] = useState(false);
  const [transcript, setTranscript] = useState<Array<{ speaker: string; text: string }>>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const roomRef = useRef<Room | null>(null);
  const audioContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const resolvedBase =
      paramApiBase ||
      (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/+$/, '') ||
      (typeof window !== 'undefined' ? window.location.origin : '');
    setApiBase(resolvedBase);

    if (!widgetKey) {
      setConfigError('Missing widgetKey parameter.');
      return;
    }

    fetch(`${resolvedBase}/api/v1/widget/config?key=${encodeURIComponent(widgetKey)}`, {
      headers: { 'X-Widget-Key': widgetKey }
    })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(json.message || 'Unable to authenticate widget.');
        }
        return (json?.data ?? json) as WidgetConfigResponse;
      })
      .then((cfg) => {
        setConfig(cfg);
      })
      .catch((err) => {
        setConfigError(err instanceof Error ? err.message : 'Unable to load voice assistant.');
      });

    return () => {
      if (roomRef.current) {
        roomRef.current.disconnect().catch(() => {});
        roomRef.current = null;
      }
    };
  }, [paramApiBase, widgetKey]);

  const startCall = async () => {
    if (!widgetKey || !apiBase) return;
    setStatus('connecting');
    setStatusText('Connecting to EmperorNexus Voice...');

    try {
      const res = await fetch(`${apiBase}/api/v1/widget/voice-token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Widget-Key': widgetKey
        },
        body: JSON.stringify({ callerName: 'Website Visitor' })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.message || 'Voice calling is unavailable right now.');
      }
      const tokenData = json?.data ?? json;

      if (tokenData && !tokenData.sandboxMode && tokenData.token && tokenData.livekitUrl) {
        const room = new Room({ adaptiveStream: true, dynacast: true });
        roomRef.current = room;

        room.on(RoomEvent.TrackSubscribed, (track) => {
          if (track.kind === Track.Kind.Audio && audioContainerRef.current) {
            const el = track.attach();
            el.autoplay = true;
            audioContainerRef.current.appendChild(el);
          }
        });

        room.on(RoomEvent.DataReceived, (payload) => {
          try {
            const msg = JSON.parse(new TextDecoder().decode(payload));
            if (msg?.type === 'transcript' && msg.text) {
              setTranscript((prev) => [
                ...prev,
                {
                  speaker: msg.speaker === 'USER' ? 'You' : config?.brandTitle || 'Assistant',
                  text: String(msg.text)
                }
              ]);
            }
          } catch {}
        });

        await room.connect(tokenData.livekitUrl, tokenData.token);
        await room.localParticipant.setMicrophoneEnabled(true, {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        });
        setStatus('connected');
        setStatusText('Live Audio Connected · Speak freely');
        return;
      }

      setStatus('connected');
      setStatusText('Interactive Voice & Chat Ready');
      setTranscript([
        {
          speaker: config?.brandTitle || 'EmperorNexus AI',
          text:
            config?.welcomeMessage ||
            'Hi! I am ready to answer your questions in Hindi, Gujarati, or English.'
        }
      ]);
    } catch (err) {
      setStatus('idle');
      setStatusText(err instanceof Error ? err.message : 'Unable to start voice call.');
    }
  };

  const endCall = async () => {
    if (roomRef.current) {
      await roomRef.current.disconnect().catch(() => {});
      roomRef.current = null;
    }
    if (audioContainerRef.current) {
      audioContainerRef.current.innerHTML = '';
    }
    setStatus('ended');
    setStatusText('Call ended');
  };

  const toggleMute = async () => {
    const next = !isMuted;
    setIsMuted(next);
    if (roomRef.current) {
      await roomRef.current.localParticipant.setMicrophoneEnabled(!next).catch(() => {});
    }
  };

  const sendTextTurn = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = input.trim();
    if (!msg || sending || !widgetKey || !apiBase) return;

    setInput('');
    setChatError(null);
    setSending(true);
    const nextHistory = transcript
      .slice(-8)
      .map((t) => ({
        role: (t.speaker === 'You' ? 'user' : 'assistant') as 'user' | 'assistant',
        content: t.text
      }));
    setTranscript((prev) => [...prev, { speaker: 'You', text: msg }]);

    try {
      const res = await fetch(`${apiBase}/api/v1/widget/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Widget-Key': widgetKey
        },
        body: JSON.stringify({ message: msg, history: nextHistory })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const errMsg =
          (typeof json?.message === 'string' && json.message) ||
          (typeof json?.error === 'string' && json.error) ||
          'Could not get a response from the assistant. Please try again.';
        setChatError(errMsg);
        setTranscript((prev) => [
          ...prev,
          {
            speaker: 'Assistant',
            text: errMsg
          }
        ]);
        return;
      }
      const data = (json?.data ?? json) as WidgetChatResponse;
      setTranscript((prev) => [
        ...prev,
        {
          speaker: data.agentName || config?.brandTitle || 'Assistant',
          text: data.reply || 'Thanks for your message!'
        }
      ]);
    } catch {
      setTranscript((prev) => [
        ...prev,
        {
          speaker: 'Assistant',
          text: 'Could not reach the assistant right now. Please try again.'
        }
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F4F0] text-[#141311] flex flex-col justify-between p-5">
      <div ref={audioContainerRef} className="hidden" />

      <div className="pb-4 border-b border-[#E4DFD5] flex items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="inline-flex items-center rounded-full bg-[#111114] px-3 py-1.5 mb-2 shadow-sm">
            <img
              src="/logo.png"
              alt="EmperorNexus"
              width={1820}
              height={520}
              className="h-6 w-auto object-contain"
            />
          </span>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-sm font-bold text-[#141311] truncate">
              {config?.brandTitle || 'EmperorNexus Voice'}
            </h1>
            <span className="text-[11px] text-[#736E66] truncate">
              · {config?.defaultAgent?.name || config?.organizationName || 'Live AI Voice Assistant'}
            </span>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-[#0F766E]/10 border border-[#0F766E]/25 text-[10px] font-bold text-[#0F766E] shrink-0">
          {status === 'connected' ? 'LIVE' : 'READY'}
        </span>
      </div>

      {configError ? (
        <div className="my-auto p-5 rounded-2xl bg-red-500/10 border border-red-500/30 text-center space-y-2">
          <div className="text-sm font-bold text-red-600">Voice Window Unavailable</div>
          <p className="text-xs text-[#4B4742]">{configError}</p>
        </div>
      ) : (
        <div className="flex-1 flex flex-col justify-between py-5 gap-4 overflow-hidden">
          <div className="text-center space-y-3 shrink-0">
            <div className="w-20 h-20 mx-auto rounded-full bg-white border border-[#6D28D9]/30 flex items-center justify-center shadow-[0_10px_28px_-10px_rgba(20,19,17,0.35)]">
              {status === 'connecting' ? (
                <Loader2 className="w-8 h-8 text-[#6D28D9] animate-spin" />
              ) : status === 'connected' ? (
                <Bot className="w-8 h-8 text-[#0F766E]" />
              ) : (
                <Mic className="w-8 h-8 text-[#6D28D9]" />
              )}
            </div>
            <div className="text-xs font-semibold text-[#4B4742]">{statusText}</div>
          </div>

          <div className="flex-1 min-h-[180px] overflow-y-auto rounded-2xl bg-[#F5F4F0] border border-[#E4DFD5] p-3.5 space-y-2.5">
            {chatError && (
              <div className="px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600">
                {chatError}
              </div>
            )}
            {transcript.length === 0 ? (
              <div className="text-center text-xs text-[#736E66] py-10">
                Click Start Voice Call below to connect with {config?.brandTitle || 'EmperorNexus'}.
              </div>
            ) : (
              transcript.map((item, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-xl text-xs ${
                    item.speaker === 'You'
                      ? 'bg-[#111114]/20 border border-[#6D28D9]/25 ml-6'
                      : 'bg-white border border-[#E4DFD5] mr-6'
                  }`}
                >
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#6D28D9] mb-1">
                    {item.speaker}
                  </div>
                  <p className="text-[#141311] leading-relaxed">{item.text}</p>
                </div>
              ))
            )}
          </div>

          <div className="space-y-3 shrink-0">
            {status === 'connected' ? (
              <div className="flex items-center justify-center gap-4">
                <button
                  type="button"
                  onClick={toggleMute}
                  className={`w-11 h-11 rounded-full border flex items-center justify-center cursor-pointer ${
                    isMuted
                      ? 'bg-red-500/15 border-red-500/35 text-red-600'
                      : 'bg-white border-[#D6D0C4] text-[#141311]'
                  }`}
                  aria-label={isMuted ? 'Unmute' : 'Mute'}
                >
                  {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={endCall}
                  className="px-6 py-3 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <PhoneOff className="w-4 h-4" />
                  <span>End Call</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={startCall}
                disabled={status === 'connecting'}
                className="w-full py-3 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-[0_10px_28px_-10px_rgba(20,19,17,0.35)] cursor-pointer disabled:opacity-60"
              >
                <PhoneCall className="w-4 h-4" />
                <span>{status === 'connecting' ? 'Connecting...' : 'Start Live Voice Call'}</span>
              </button>
            )}

            <form
              onSubmit={sendTextTurn}
              className="flex items-center gap-2 bg-white border border-[#DFD9CE] rounded-full p-1"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Type a message..."
                className="flex-1 bg-transparent px-3 py-1.5 text-xs text-[#141311] placeholder:text-[#736E66] focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending}
                aria-label="Send"
                className="p-2 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white cursor-pointer disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}

      <div className="pt-3 border-t border-[#E4DFD5] text-center text-[10px] text-[#736E66]">
        Powered by EmperorNexus · emperornexus.com
      </div>
    </div>
  );
}

export default function EmbedVoicePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F5F4F0] text-[#141311] flex items-center justify-center text-xs">
          Loading EmperorNexus Voice...
        </div>
      }
    >
      <EmbedVoiceContent />
    </Suspense>
  );
}
