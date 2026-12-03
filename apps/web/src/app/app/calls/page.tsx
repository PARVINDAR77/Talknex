'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, Eye, PhoneCall, RefreshCw, Search, X } from 'lucide-react';
import type { CallRecordModel } from '@talknex/shared';
import { portalApi } from '../../../services/portal';

export default function PortalCallsPage() {
  const [calls, setCalls] = useState<CallRecordModel[]>([]);
  const [channel, setChannel] = useState('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCall, setSelectedCall] = useState<CallRecordModel | null>(null);

  const limit = 20;

  const loadCalls = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await portalApi.listCalls({
        channel,
        search: search.trim() || undefined,
        page,
        limit
      });
      setCalls(Array.isArray(res?.items) ? res.items : []);
      setTotal(Number(res?.total || 0));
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
  }, [channel, search, page]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      <div>
        <h2 className="text-xl font-extrabold text-white tracking-tight">Call Logs</h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Inspect full conversation transcripts, latency metrics, billed amounts, and audio recordings.
        </p>
      </div>

      <div className="bg-[#0a1329]/90 p-3 rounded-2xl border border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto">
          {['ALL', 'PSTN_SIP', 'WHATSAPP', 'WEB_WEBRTC'].map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => {
                setPage(1);
                setChannel(ch);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                channel === ch ? 'bg-[#00f59b] text-[#060b18]' : 'text-slate-400 hover:text-white'
              }`}
            >
              {ch === 'ALL' ? 'All Channels' : ch}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search phone number or agent..."
            className="w-full bg-[#060b18] border border-slate-800 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-[#00f59b] focus:outline-none"
          />
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-16 rounded-2xl bg-[#0a1329]/80 border border-slate-800 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="p-8 rounded-2xl bg-[#0a1329] border border-rose-500/30 text-center space-y-3">
          <AlertTriangle className="w-7 h-7 text-rose-400 mx-auto" />
          <p className="text-xs text-slate-400">{error}</p>
          <button
            type="button"
            onClick={loadCalls}
            className="px-4 py-2 rounded-xl bg-[#00f59b] text-[#060b18] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : calls.length === 0 ? (
        <div className="p-12 rounded-2xl bg-[#0a1329]/90 border border-slate-800 text-center space-y-2">
          <PhoneCall className="w-9 h-9 text-slate-500 mx-auto" />
          <p className="text-sm font-bold text-white">No calls recorded yet</p>
          <p className="text-xs text-slate-400">Once your AI agents complete calls, transcripts and recordings appear here.</p>
        </div>
      ) : (
        <div className="bg-[#0a1329]/90 rounded-2xl border border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#060b18] border-b border-slate-800 text-slate-400">
                  <th className="py-3.5 px-4 font-semibold">Caller &amp; Agent</th>
                  <th className="py-3.5 px-4 font-semibold">Channel</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Duration</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Billed</th>
                  <th className="py-3.5 px-4 font-semibold">Status</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {calls.map((call) => (
                  <tr key={call.id} className="hover:bg-white/5">
                    <td className="py-3.5 px-4">
                      <div className="font-mono font-bold text-white">{call.callerNumber}</div>
                      <div className="text-[11px] text-slate-400">{call.agentName}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/5 border border-white/10 text-slate-300">
                        {call.channel}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-200">
                      {call.durationSeconds}s
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-white font-bold">
                      ₹{(call.billedInr ?? 0).toFixed(2)}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-[#00f59b] border border-emerald-500/20">
                        {call.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedCall(call)}
                        className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#00f59b]" />
                        <span>Transcript</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <span>
              Page {page} · {total} total calls
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded-lg bg-white/5 text-white disabled:opacity-40 cursor-pointer"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={page * limit >= total}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 rounded-lg bg-white/5 text-white disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedCall && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-xl bg-[#091122] border-l border-slate-800 h-full p-6 overflow-y-auto space-y-5">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-base font-extrabold text-white">{selectedCall.callerNumber}</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {selectedCall.agentName} · {selectedCall.channel} · {selectedCall.durationSeconds}s
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCall(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
                aria-label="Close transcript drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedCall.recordingUrl && (
              <div className="p-3.5 rounded-xl bg-[#060b18] border border-slate-800 space-y-2">
                <div className="text-xs font-bold text-slate-300">Audio Recording</div>
                <audio controls className="w-full" src={selectedCall.recordingUrl} />
              </div>
            )}

            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-300">Turns</div>
              {selectedCall.turns && selectedCall.turns.length > 0 ? (
                selectedCall.turns.map((turn) => (
                  <div
                    key={turn.id}
                    className={`p-3 rounded-xl text-xs ${
                      turn.speaker === 'USER'
                        ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-100'
                        : 'bg-white/5 border border-white/10 text-slate-200'
                    }`}
                  >
                    <div className="text-[10px] font-bold uppercase text-slate-400 mb-0.5">{turn.speaker}</div>
                    <p>{turn.text}</p>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-400 bg-[#060b18] p-4 rounded-xl border border-slate-800">
                  No transcript turns recorded for this call.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
