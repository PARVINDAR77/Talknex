'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Eye,
  Flame,
  MessageSquareText,
  PhoneCall,
  RefreshCw,
  Search,
  Sparkles,
  Timer,
  X
} from 'lucide-react';
import {
  portalApi,
  type PortalCallRecord,
  type PortalCallSummary
} from '../../../services/portal';

function formatIstDateTime(val?: string | Date | null): string {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
}

function formatDuration(secs: number): string {
  const s = Math.max(0, Math.round(secs || 0));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return rem > 0 ? `${m}m ${rem}s` : `${m}m`;
}

function formatChannelLabel(ch: string): string {
  if (ch === 'PSTN_SIP') return 'Phone Call';
  if (ch === 'WHATSAPP') return 'WhatsApp Voice';
  if (ch === 'WEB_WEBRTC') return 'Web Voice';
  return ch;
}

function formatEndedReason(reason?: string | null, status?: string): { label: string; cls: string } {
  const r = (reason || '').toUpperCase();
  if (r === 'CALLBACK_SCHEDULED') {
    return {
      label: 'Callback Scheduled',
      cls: 'bg-amber-50 text-[#B45309] border-amber-200'
    };
  }
  if (r === 'CALLER_GOODBYE' || r === 'COMPLETED' || r === 'SESSION_CLOSED') {
    return {
      label: r === 'CALLER_GOODBYE' ? 'Caller Ended' : 'Completed',
      cls: 'bg-[#ECFDF3] text-[#166534] border-[#D1FAE5]'
    };
  }
  if (r === 'SILENCE_TIMEOUT') {
    return {
      label: 'Silence Timeout',
      cls: 'bg-[#F3EFE8] text-[#57534E] border-[#E6E0D6]'
    };
  }
  if (r === 'NOT_INTERESTED' || r === 'WRONG_NUMBER') {
    return {
      label: r === 'WRONG_NUMBER' ? 'Wrong Number' : 'Not Interested',
      cls: 'bg-rose-50 text-[#B91C1C] border-rose-200'
    };
  }
  if (status === 'IN_PROGRESS') {
    return {
      label: 'In Progress',
      cls: 'bg-[#FDF0EC] text-[#D94E28] border-[#FADBD1]'
    };
  }
  return {
    label: status || 'Completed',
    cls: 'bg-[#ECFDF3] text-[#166534] border-[#D1FAE5]'
  };
}

export default function PortalCallsPage() {
  const [calls, setCalls] = useState<PortalCallRecord[]>([]);
  const [summary, setSummary] = useState<PortalCallSummary | null>(null);
  const [channel, setChannel] = useState('ALL');
  const [endedReason, setEndedReason] = useState('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCall, setSelectedCall] = useState<PortalCallRecord | null>(null);

  const limit = 20;

  const loadCalls = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await portalApi.listCalls({
        channel,
        endedReason,
        search: search.trim() || undefined,
        page,
        limit
      });
      setCalls(Array.isArray(res?.items) ? res.items : []);
      setTotal(Number(res?.total || 0));
      if (res?.summary) {
        setSummary(res.summary);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load call logs.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadCalls();
    }, 200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel, endedReason, search, page]);

  const totalSessions = summary?.totalSessions ?? total;
  const completedCalls = summary?.completedCalls ?? 0;
  const callbacksScheduled = summary?.callbacksScheduled ?? 0;
  const totalMinutes = Math.round(((summary?.totalDurationSeconds ?? 0) / 60) * 10) / 10;
  const avgLatency = summary?.avgLatencyMs ?? 0;

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#141311] tracking-tight">Voice Sessions &amp; Call Logs</h2>
          <p className="text-xs text-[#57534E] mt-0.5">
            Inspect every AI voice session, full conversation transcript, captured lead summary, and scheduled callbacks.
          </p>
        </div>
        <button
          type="button"
          onClick={loadCalls}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#FAF8F5] border border-[#E6E0D6] text-xs font-bold text-[#141311] cursor-pointer disabled:opacity-50 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Live</span>
        </button>
      </div>

      {/* Session Depth Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: 'Total Sessions', value: totalSessions.toLocaleString('en-IN'), icon: PhoneCall, accent: 'text-[#D94E28]' },
          { label: 'Completed', value: completedCalls.toLocaleString('en-IN'), icon: CheckCircle2, accent: 'text-[#166534]' },
          { label: 'Callbacks Booked', value: callbacksScheduled.toLocaleString('en-IN'), icon: CalendarClock, accent: 'text-[#B45309]' },
          { label: 'Total Talk Time', value: `${totalMinutes} min`, icon: Clock, accent: 'text-[#141311]' },
          { label: 'Avg Response', value: avgLatency > 0 ? `${avgLatency} ms` : '—', icon: Timer, accent: 'text-[#57534E]' }
        ].map((card) => (
          <div key={card.label} className="bg-white rounded-2xl border border-[#E6E0D6] p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#57534E]">{card.label}</span>
              <card.icon className={`w-4 h-4 ${card.accent}`} />
            </div>
            <div className="text-xl font-extrabold text-[#141311] mt-1.5 tabular-nums">{card.value}</div>
          </div>
        ))}
      </div>

      {/* Filters & Search */}
      <div className="bg-white p-3 rounded-2xl border border-[#E6E0D6] flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {['ALL', 'PSTN_SIP', 'WHATSAPP', 'WEB_WEBRTC'].map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => {
                setPage(1);
                setChannel(ch);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                channel === ch ? 'bg-[#141311] text-[#FAF8F5]' : 'text-[#57534E] hover:text-[#141311]'
              }`}
            >
              {ch === 'ALL' ? 'All Channels' : formatChannelLabel(ch)}
            </button>
          ))}

          <span className="hidden sm:inline-block w-px h-5 bg-[#E6E0D6] mx-1" />

          {[
            { key: 'ALL', label: 'All Outcomes' },
            { key: 'CALLBACK_SCHEDULED', label: 'Callbacks' },
            { key: 'COMPLETED', label: 'Completed' }
          ].map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => {
                setPage(1);
                setEndedReason(opt.key);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                endedReason === opt.key
                  ? 'bg-[#D94E28] text-white'
                  : 'text-[#57534E] hover:text-[#141311]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#78716C]" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search caller, phone, or agent..."
            className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl pl-9 pr-3 py-1.5 text-xs text-[#141311] placeholder-[#78716C] focus:border-[#D94E28] focus:outline-none"
          />
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-16 rounded-2xl bg-white border border-[#E6E0D6] animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="p-8 rounded-2xl bg-white border border-red-200 text-center space-y-3">
          <AlertTriangle className="w-7 h-7 text-[#B91C1C] mx-auto" />
          <p className="text-xs text-[#57534E]">{error}</p>
          <button
            type="button"
            onClick={loadCalls}
            className="px-4 py-2 rounded-xl bg-[#141311] text-[#FAF8F5] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : calls.length === 0 ? (
        <div className="p-12 rounded-2xl bg-white border border-[#E6E0D6] text-center space-y-2">
          <PhoneCall className="w-9 h-9 text-[#78716C] mx-auto" />
          <p className="text-sm font-bold text-[#141311]">No calls match this filter</p>
          <p className="text-xs text-[#57534E]">
            Every voice call handled by your assistant appears here automatically with its full transcript and AI notes.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#E6E0D6] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#FAF8F5] border-b border-[#E6E0D6] text-[#57534E]">
                  <th className="py-3.5 px-4 font-semibold">Caller &amp; Assistant</th>
                  <th className="py-3.5 px-4 font-semibold">Time (IST)</th>
                  <th className="py-3.5 px-4 font-semibold">Channel</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Duration &amp; Turns</th>
                  <th className="py-3.5 px-4 font-semibold">Outcome &amp; AI Lead</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D6]">
                {calls.map((call) => {
                  const outcome = formatEndedReason(call.endedReason, call.status);
                  const turnCount = call.turns?.length ?? 0;
                  const qual = call.qualification;
                  return (
                    <tr key={call.id} className="hover:bg-[#FAF8F5]">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-[#141311]">
                          {call.campaignLead?.name || call.callerLabel || call.callerNumber}
                        </div>
                        <div className="text-[11px] text-[#57534E]">
                          <span className="font-mono">{call.callerNumber}</span> · {call.agentName}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-[#57534E] whitespace-nowrap">
                        {formatIstDateTime(call.createdAt)}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FAF8F5] border border-[#E6E0D6] text-[#3D3A35]">
                          {formatChannelLabel(call.channel)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#141311]">
                        <div>{formatDuration(call.durationSeconds)}</div>
                        <div className="text-[10px] text-[#78716C]">{turnCount} turns</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${outcome.cls}`}>
                            {outcome.label}
                          </span>
                          {qual && (
                            <span
                              className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                qual.temperature === 'HOT'
                                  ? 'bg-rose-50 text-[#B91C1C] border-rose-200'
                                  : qual.temperature === 'WARM'
                                    ? 'bg-amber-50 text-[#B45309] border-amber-200'
                                    : 'bg-[#FAF8F5] text-[#57534E] border-[#E6E0D6]'
                              }`}
                            >
                              {qual.temperature === 'HOT' && <Flame className="w-2.5 h-2.5" />}
                              {qual.temperature} · {qual.score}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedCall(call)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-[#F3EFE8] border border-[#E6E0D6] text-xs font-semibold text-[#141311] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#D94E28]" />
                          <span>Inspect</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-[#E6E0D6] flex items-center justify-between text-xs text-[#57534E]">
            <span>
              Page {page} · {total} matching sessions
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded-lg bg-[#FAF8F5] text-[#141311] disabled:opacity-40 cursor-pointer"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={page * limit >= total}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 rounded-lg bg-[#FAF8F5] text-[#141311] disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedCall && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-end"
          onClick={() => setSelectedCall(null)}
        >
          <div
            className="w-full max-w-xl bg-white border-l border-[#E6E0D6] h-full p-6 overflow-y-auto space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E6E0D6]">
              <div>
                <h3 className="text-base font-extrabold text-[#141311]">
                  {selectedCall.campaignLead?.name || selectedCall.callerLabel || selectedCall.callerNumber}
                </h3>
                <p className="text-xs text-[#57534E] mt-0.5">
                  {selectedCall.agentName} · {formatChannelLabel(selectedCall.channel)} ·{' '}
                  {formatDuration(selectedCall.durationSeconds)} · {formatIstDateTime(selectedCall.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCall(null)}
                className="p-1.5 rounded-lg text-[#57534E] hover:text-[#141311] hover:bg-[#FAF8F5] cursor-pointer"
                aria-label="Close transcript drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Session Metrics */}
            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6]">
                <div className="text-[10px] font-bold uppercase text-[#78716C]">Outcome</div>
                <div className="font-bold text-[#141311] mt-0.5">
                  {formatEndedReason(selectedCall.endedReason, selectedCall.status).label}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6]">
                <div className="text-[10px] font-bold uppercase text-[#78716C]">Caller Number</div>
                <div className="font-mono font-bold text-[#141311] mt-0.5 truncate">
                  {selectedCall.callerNumber}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6]">
                <div className="text-[10px] font-bold uppercase text-[#78716C]">Response Speed</div>
                <div className="font-mono font-bold text-[#141311] mt-0.5">
                  {selectedCall.latencyP50Ms ? `${selectedCall.latencyP50Ms} ms` : '—'}
                </div>
              </div>
            </div>

            {/* AI-Captured Lead / Callback Intelligence */}
            {selectedCall.qualification && (
              <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#141311]">
                    <Sparkles className="w-3.5 h-3.5 text-[#D94E28]" />
                    <span>AI-Captured Summary &amp; Next Action</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-white border border-[#E6E0D6] text-[#141311]">
                    {selectedCall.qualification.temperature} · {selectedCall.qualification.score}/100
                  </span>
                </div>
                <p className="text-xs text-[#3D3A35] leading-relaxed">
                  {selectedCall.qualification.summary}
                </p>
                <div className="text-xs font-semibold text-[#D94E28]">
                  Next Step: {selectedCall.qualification.nextAction}
                </div>
                {selectedCall.qualification.extractedData &&
                  Object.keys(selectedCall.qualification.extractedData).length > 0 && (
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E6E0D6] text-[11px]">
                      {Object.entries(selectedCall.qualification.extractedData)
                        .filter(([, v]) => v !== null && v !== undefined && v !== '')
                        .slice(0, 8)
                        .map(([k, v]) => (
                          <div key={k} className="bg-white rounded-lg px-2.5 py-1.5 border border-[#E6E0D6]">
                            <div className="text-[10px] uppercase font-bold text-[#78716C]">
                              {k.replace(/([A-Z])/g, ' $1').trim()}
                            </div>
                            <div className="text-[#141311] font-semibold truncate">{String(v)}</div>
                          </div>
                        ))}
                    </div>
                  )}
              </div>
            )}

            {selectedCall.recordingUrl && (
              <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] space-y-2">
                <div className="text-xs font-bold text-[#3D3A35]">Audio Recording</div>
                <audio controls className="w-full" src={selectedCall.recordingUrl} />
              </div>
            )}

            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#141311]">
                <MessageSquareText className="w-3.5 h-3.5 text-[#D94E28]" />
                <span>Conversation Transcript ({selectedCall.turns?.length ?? 0} turns)</span>
              </div>
              {selectedCall.turns && selectedCall.turns.length > 0 ? (
                <div className="space-y-2">
                  {selectedCall.turns.map((turn) => (
                    <div
                      key={turn.id}
                      className={`p-3 rounded-xl text-xs leading-relaxed ${
                        turn.speaker === 'USER'
                          ? 'bg-[#ECFDF3] border border-[#BBF7D0] text-[#14532D]'
                          : 'bg-[#FAF8F5] border border-[#E6E0D6] text-[#141311]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span
                          className={`text-[10px] font-extrabold uppercase tracking-wider ${
                            turn.speaker === 'USER' ? 'text-[#166534]' : 'text-[#57534E]'
                          }`}
                        >
                          {turn.speaker === 'USER' ? 'Caller' : 'AI Assistant'}
                        </span>
                        <span className="text-[10px] text-[#78716C] font-mono">
                          {turn.language ? `${turn.language}` : ''}
                          {turn.llmTtftMs ? ` · ${turn.llmTtftMs}ms` : ''}
                        </span>
                      </div>
                      <p className="font-medium">{turn.text}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#57534E] bg-[#FAF8F5] p-4 rounded-xl border border-[#E6E0D6]">
                  No transcript turns were recorded for this session.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
