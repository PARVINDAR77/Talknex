'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Flame,
  RefreshCw,
  Search,
  Send,
  Snowflake,
  Sun,
  Target,
  X
} from 'lucide-react';
import { portalApi, type QualifiedLeadItem } from '../../../services/portal';

function LeadsContent() {
  const searchParams = useSearchParams();
  const initialTemp = searchParams.get('temperature') || 'ALL';

  const [leads, setLeads] = useState<QualifiedLeadItem[]>([]);
  const [temperature, setTemperature] = useState(initialTemp);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedLead, setSelectedLead] = useState<QualifiedLeadItem | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const limit = 20;

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadLeads = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await portalApi.listLeads({
        temperature,
        search: search.trim() || undefined,
        page,
        limit
      });
      setLeads(Array.isArray(res?.items) ? res.items : []);
      setTotal(Number(res?.total || 0));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load qualified leads.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadLeads();
    }, 200);
    return () => clearTimeout(timer);
  }, [temperature, search, page]);

  const handleSyncCrm = async (lead: QualifiedLeadItem) => {
    setSyncingId(lead.id);
    try {
      const res = await portalApi.syncLeadToCrm(lead.id);
      setLeads((prev) =>
        prev.map((l) => (l.id === lead.id ? { ...l, crmSyncStatus: res.crmSyncStatus || 'QUEUED' } : l))
      );
      if (selectedLead?.id === lead.id) {
        setSelectedLead({ ...selectedLead, crmSyncStatus: res.crmSyncStatus || 'QUEUED' });
      }
      showToast('Lead dispatched to connected CRM webhooks.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'CRM push failed.');
    } finally {
      setSyncingId(null);
    }
  };

  const getTempBadge = (temp: string) => {
    if (temp === 'HOT') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-500/15 text-rose-400 border border-rose-500/30">
          <Flame className="w-3 h-3" />
          HOT
        </span>
      );
    }
    if (temp === 'WARM') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500/15 text-amber-400 border border-amber-500/30">
          <Sun className="w-3 h-3" />
          WARM
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
        <Snowflake className="w-3 h-3" />
        COLD
      </span>
    );
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      {toast && (
        <div className="p-3.5 rounded-xl bg-[#00f59b] text-[#060b18] text-xs font-extrabold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-white tracking-tight">Qualified Leads</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Automatic BANT qualification scores, call recordings, transcripts, and 1-click CRM push.
          </p>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-[#0a1329]/90 p-3 rounded-2xl border border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto">
          {['ALL', 'HOT', 'WARM', 'COLD'].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setPage(1);
                setTemperature(t);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                temperature === t ? 'bg-[#00f59b] text-[#060b18]' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t}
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
            placeholder="Search summary, phone, or next action..."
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
            onClick={loadLeads}
            className="px-4 py-2 rounded-xl bg-[#00f59b] text-[#060b18] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : leads.length === 0 ? (
        <div className="p-12 rounded-2xl bg-[#0a1329]/90 border border-slate-800 text-center space-y-2">
          <Target className="w-9 h-9 text-slate-500 mx-auto" />
          <p className="text-sm font-bold text-white">No qualified leads found</p>
          <p className="text-xs text-slate-400">
            Completed AI calls automatically score BANT intent and appear here.
          </p>
        </div>
      ) : (
        <div className="bg-[#0a1329]/90 rounded-2xl border border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#060b18] border-b border-slate-800 text-slate-400">
                  <th className="py-3.5 px-4 font-semibold">Contact &amp; Summary</th>
                  <th className="py-3.5 px-4 font-semibold">Temperature</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Score</th>
                  <th className="py-3.5 px-4 font-semibold">CRM Sync</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {leads.map((lead) => {
                  const displayPhone =
                    lead.phoneNumber || lead.callerNumber || lead.callRecord?.callerNumber || '';
                  const displayContact =
                    lead.leadName && displayPhone && lead.leadName !== displayPhone
                      ? `${lead.leadName} (${displayPhone})`
                      : displayPhone || lead.leadName || 'Inbound Caller';
                  return (
                  <tr key={lead.id} className="hover:bg-white/5">
                    <td className="py-3.5 px-4 max-w-md">
                      <div className="font-bold text-white">
                        {displayContact}
                      </div>
                      <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">{lead.summary}</p>
                    </td>
                    <td className="py-3.5 px-4">{getTempBadge(lead.temperature)}</td>
                    <td className="py-3.5 px-4 text-right font-mono font-extrabold text-white tabular-nums">
                      {lead.score}/100
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/5 border border-white/10 text-slate-300">
                        {lead.crmSyncStatus}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedLead(lead)}
                          className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#00f59b]" />
                          <span>Inspect</span>
                        </button>
                        <button
                          type="button"
                          disabled={syncingId === lead.id}
                          onClick={() => handleSyncCrm(lead)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#00f59b] hover:bg-[#00d284] text-[#060b18] text-xs font-extrabold inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                        >
                          <Send className="w-3 h-3" />
                          <span>{syncingId === lead.id ? 'Pushing...' : 'Push CRM'}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <span>
              Showing page {page} · {total} total leads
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

      {/* Slide-over Transcript & Recording Drawer */}
      {selectedLead && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-xl bg-[#091122] border-l border-slate-800 h-full p-6 overflow-y-auto space-y-5">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-800">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-extrabold text-white">
                    {selectedLead.phoneNumber ||
                      selectedLead.callerNumber ||
                      selectedLead.callRecord?.callerNumber ||
                      selectedLead.leadName ||
                      'Lead Details'}
                  </h3>
                  {getTempBadge(selectedLead.temperature)}
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Score: {selectedLead.score}/100 · Next Action: {selectedLead.nextAction}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLead(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
                aria-label="Close drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* BANT Breakdown */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              {[
                { label: 'Budget', value: selectedLead.budget || 'Not specified' },
                { label: 'Authority', value: selectedLead.authority || 'Not specified' },
                { label: 'Need', value: selectedLead.need || 'Not specified' },
                { label: 'Timeline', value: selectedLead.timeline || 'Not specified' }
              ].map((b) => (
                <div key={b.label} className="p-3 rounded-xl bg-[#060b18] border border-slate-800">
                  <div className="text-[10px] font-bold uppercase text-slate-500">{b.label}</div>
                  <div className="text-white font-semibold mt-0.5">{b.value}</div>
                </div>
              ))}
            </div>

            {/* Recording Player */}
            {(selectedLead.recordingUrl || selectedLead.callRecord?.recordingUrl) && (
              <div className="p-3.5 rounded-xl bg-[#060b18] border border-slate-800 space-y-2">
                <div className="text-xs font-bold text-slate-300">Call Recording</div>
                <audio
                  controls
                  className="w-full"
                  src={selectedLead.recordingUrl || selectedLead.callRecord?.recordingUrl || undefined}
                />
              </div>
            )}

            {/* Transcript */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-300">Conversation Transcript</div>
              {(() => {
                const turns =
                  (selectedLead.turns && selectedLead.turns.length > 0
                    ? selectedLead.turns
                    : selectedLead.callRecord?.turns) || [];
                return turns.length > 0 ? (
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {turns.map((turn) => (
                      <div
                        key={turn.id}
                        className={`p-3 rounded-xl text-xs ${
                          turn.speaker === 'USER'
                            ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-100'
                            : 'bg-white/5 border border-white/10 text-slate-200'
                        }`}
                      >
                        <div className="text-[10px] font-bold uppercase text-slate-400 mb-0.5">
                          {turn.speaker}
                        </div>
                        <p>{turn.text}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 bg-[#060b18] p-4 rounded-xl border border-slate-800">
                    {selectedLead.summary}
                  </p>
                );
              })()}
            </div>

            <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                disabled={syncingId === selectedLead.id}
                onClick={() => handleSyncCrm(selectedLead)}
                className="px-4 py-2 rounded-xl bg-[#00f59b] hover:bg-[#00d284] text-[#060b18] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Push to CRM</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PortalLeadsPage() {
  return (
    <Suspense fallback={<div className="h-48 rounded-2xl bg-[#0a1329]/80 animate-pulse" />}>
      <LeadsContent />
    </Suspense>
  );
}
