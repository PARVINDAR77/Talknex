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
        <h2 className="text-xl font-extrabold text-[#141311] tracking-tight">Call Logs</h2>
        <p className="text-xs text-[#57534E] mt-0.5">
          Inspect full conversation transcripts, latency metrics, billed amounts, and audio recordings.
        </p>
      </div>

      <div className="bg-white p-3 rounded-2xl border border-[#E6E0D6] flex flex-col sm:flex-row items-center justify-between gap-3">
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
                channel === ch ? 'bg-[#141311] text-[#FAF8F5]' : 'text-[#57534E] hover:text-[#141311]'
              }`}
            >
              {ch === 'ALL' ? 'All Channels' : ch}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#78716C]" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search phone number or agent..."
            className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl pl-9 pr-3 py-1.5 text-xs text-[#141311] placeholder-slate-500 focus:border-[#D94E28] focus:outline-none"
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
          <p className="text-sm font-bold text-[#141311]">No calls recorded yet</p>
          <p className="text-xs text-[#57534E]">Once your AI agents complete calls, transcripts and recordings appear here.</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#E6E0D6] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#FAF8F5] border-b border-[#E6E0D6] text-[#57534E]">
                  <th className="py-3.5 px-4 font-semibold">Caller &amp; Agent</th>
                  <th className="py-3.5 px-4 font-semibold">Channel</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Duration</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Billed</th>
                  <th className="py-3.5 px-4 font-semibold">Status</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D6]">
                {calls.map((call) => (
                  <tr key={call.id} className="hover:bg-[#FAF8F5]">
                    <td className="py-3.5 px-4">
                      <div className="font-mono font-bold text-[#141311]">{call.callerNumber}</div>
                      <div className="text-[11px] text-[#57534E]">{call.agentName}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FAF8F5] border border-[#E6E0D6] text-[#3D3A35]">
                        {call.channel}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#141311]">
                      {call.durationSeconds}s
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#141311] font-bold">
                      ₹{(call.billedInr ?? 0).toFixed(2)}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#ECFDF3] text-[#D94E28] border border-[#D1FAE5]">
                        {call.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedCall(call)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-[#F3EFE8] border border-[#E6E0D6] text-xs font-semibold text-[#141311] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#D94E28]" />
                        <span>Transcript</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-[#E6E0D6] flex items-center justify-between text-xs text-[#57534E]">
            <span>
              Page {page} · {total} total calls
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
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-xl bg-white border-l border-[#E6E0D6] h-full p-6 overflow-y-auto space-y-5">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E6E0D6]">
              <div>
                <h3 className="text-base font-extrabold text-[#141311]">{selectedCall.callerNumber}</h3>
                <p className="text-xs text-[#57534E] mt-0.5">
                  {selectedCall.agentName} · {selectedCall.channel} · {selectedCall.durationSeconds}s
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCall(null)}
                className="p-1 text-[#57534E] hover:text-[#141311] cursor-pointer"
                aria-label="Close transcript drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedCall.recordingUrl && (
              <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] space-y-2">
                <div className="text-xs font-bold text-[#3D3A35]">Audio Recording</div>
                <audio controls className="w-full" src={selectedCall.recordingUrl} />
              </div>
            )}

            <div className="space-y-2">
              <div className="text-xs font-bold text-[#3D3A35]">Turns</div>
              {selectedCall.turns && selectedCall.turns.length > 0 ? (
                selectedCall.turns.map((turn) => (
                  <div
                    key={turn.id}
                    className={`p-3 rounded-xl text-xs ${
                      turn.speaker === 'USER'
                        ? 'bg-[#ECFDF3] border border-[#D1FAE5] text-emerald-100'
                        : 'bg-[#FAF8F5] border border-[#E6E0D6] text-[#141311]'
                    }`}
                  >
                    <div className="text-[10px] font-bold uppercase text-[#57534E] mb-0.5">{turn.speaker}</div>
                    <p>{turn.text}</p>
                  </div>
                ))
              ) : (
                <p className="text-xs text-[#57534E] bg-[#FAF8F5] p-4 rounded-xl border border-[#E6E0D6]">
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
