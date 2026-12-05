'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  BadgeCheck,
  CalendarClock,
  CheckCircle2,
  Eye,
  Flame,
  RefreshCw,
  Search,
  Send,
  Snowflake,
  Sparkles,
  Sun,
  Target,
  X
} from 'lucide-react';
import { portalApi, type QualifiedLeadItem } from '../../../services/portal';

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-50 text-[#B91C1C] border border-red-200">
          <Flame className="w-3 h-3" />
          HOT
        </span>
      );
    }
    if (temp === 'WARM') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-50 text-[#B45309] border border-amber-200">
          <Sun className="w-3 h-3" />
          WARM
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#F3EFE8] text-[#57534E] border border-[#E6E0D6]">
        <Snowflake className="w-3 h-3" />
        COLD
      </span>
    );
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      {toast && (
        <div className="p-3.5 rounded-xl bg-[#141311] text-[#FAF8F5] text-xs font-extrabold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-[#141311] tracking-tight">AI-Captured Leads &amp; Callbacks</h2>
          <p className="text-xs text-[#57534E] mt-0.5">
            Inspect verified phone inquiries, scheduled callbacks, qualification scores, transcripts, and CRM sync status.
          </p>
        </div>
        <button
          type="button"
          onClick={loadLeads}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#FAF8F5] border border-[#E6E0D6] text-xs font-bold text-[#141311] cursor-pointer disabled:opacity-50 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Live</span>
        </button>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-white p-3 rounded-2xl border border-[#E6E0D6] flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto">
          {[
            { key: 'ALL', label: 'All Leads' },
            { key: 'HOT', label: 'HOT' },
            { key: 'WARM', label: 'WARM' },
            { key: 'COLD', label: 'COLD' },
            { key: 'CALLBACKS', label: 'Scheduled Callbacks' }
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setPage(1);
                setTemperature(t.key);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap ${
                temperature === t.key ? 'bg-[#141311] text-[#FAF8F5]' : 'text-[#57534E] hover:text-[#141311]'
              }`}
            >
              {t.label}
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
            placeholder="Search name, phone, need, or summary..."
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
            onClick={loadLeads}
            className="px-4 py-2 rounded-xl bg-[#141311] text-[#FAF8F5] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : leads.length === 0 ? (
        <div className="p-12 rounded-2xl bg-white border border-[#E6E0D6] text-center space-y-2">
          <Target className="w-9 h-9 text-[#78716C] mx-auto" />
          <p className="text-sm font-bold text-[#141311]">No leads match this filter yet</p>
          <p className="text-xs text-[#57534E]">
            Completed AI calls, verified phone inquiries, and scheduled callbacks appear here automatically.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#E6E0D6] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#FAF8F5] border-b border-[#E6E0D6] text-[#57534E]">
                  <th className="py-3.5 px-4 font-semibold">Contact &amp; AI Summary</th>
                  <th className="py-3.5 px-4 font-semibold">Captured</th>
                  <th className="py-3.5 px-4 font-semibold">Status &amp; Callback</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Score</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D6]">
                {leads.map((lead) => {
                  const displayPhone =
                    lead.phoneNumber || lead.callerNumber || lead.callRecord?.callerNumber || '';
                  const displayName = lead.leadName || 'Inbound Caller';
                  return (
                    <tr key={lead.id} className="hover:bg-[#FAF8F5]">
                      <td className="py-3.5 px-4 max-w-md">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-[#141311]">{displayName}</span>
                          {displayPhone && displayPhone !== displayName && (
                            <span className="font-mono text-[11px] text-[#57534E]">{displayPhone}</span>
                          )}
                          {lead.phoneVerified && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#ECFDF3] text-[#166534] border border-[#BBF7D0]">
                              <BadgeCheck className="w-3 h-3" />
                              Verified
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#57534E] line-clamp-1 mt-0.5">{lead.summary}</p>
                      </td>
                      <td className="py-3.5 px-4 text-[#57534E] whitespace-nowrap">
                        {formatIstDateTime(lead.callCreatedAt || lead.createdAt)}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {getTempBadge(lead.temperature)}
                          {lead.callbackLabelIst && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-[#B45309] border border-amber-200">
                              <CalendarClock className="w-3 h-3" />
                              {lead.callbackLabelIst}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-extrabold text-[#141311] tabular-nums">
                        {lead.score}/100
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedLead(lead)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-[#F3EFE8] border border-[#E6E0D6] text-xs font-semibold text-[#141311] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#D94E28]" />
                            <span>Inspect</span>
                          </button>
                          <button
                            type="button"
                            disabled={syncingId === lead.id}
                            onClick={() => handleSyncCrm(lead)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] text-xs font-extrabold inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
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

          <div className="px-4 py-3 border-t border-[#E6E0D6] flex items-center justify-between text-xs text-[#57534E]">
            <span>
              Showing page {page} · {total} total leads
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

      {/* Slide-over Lead, AI-Extracted Data & Transcript Drawer */}
      {selectedLead && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-end"
          onClick={() => setSelectedLead(null)}
        >
          <div
            className="w-full max-w-xl bg-white border-l border-[#E6E0D6] h-full p-6 overflow-y-auto space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E6E0D6]">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-extrabold text-[#141311]">
                    {selectedLead.leadName || selectedLead.phoneNumber || 'Lead Details'}
                  </h3>
                  {getTempBadge(selectedLead.temperature)}
                  {selectedLead.phoneVerified && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#ECFDF3] text-[#166534] border border-[#BBF7D0]">
                      <BadgeCheck className="w-3 h-3" />
                      Verified Phone
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#57534E] mt-1">
                  {selectedLead.phoneNumber ? `${selectedLead.phoneNumber} · ` : ''}
                  Score: {selectedLead.score}/100 · {formatIstDateTime(selectedLead.callCreatedAt || selectedLead.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLead(null)}
                className="p-1.5 rounded-lg text-[#57534E] hover:text-[#141311] hover:bg-[#FAF8F5] cursor-pointer"
                aria-label="Close drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Callback Banner if Scheduled */}
            {selectedLead.callbackLabelIst && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs">
                <CalendarClock className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                <div>
                  <div className="font-extrabold text-[#92400E]">
                    Callback Scheduled: {selectedLead.callbackLabelIst}
                  </div>
                  {selectedLead.callbackReason && (
                    <div className="text-[#B45309] mt-0.5">{selectedLead.callbackReason}</div>
                  )}
                </div>
              </div>
            )}

            {/* AI Summary & Next Step */}
            <div className="p-4 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] space-y-2 text-xs">
              <div className="inline-flex items-center gap-1.5 font-extrabold text-[#141311]">
                <Sparkles className="w-3.5 h-3.5 text-[#D94E28]" />
                <span>AI Call Summary</span>
              </div>
              <p className="text-[#3D3A35] leading-relaxed">{selectedLead.summary}</p>
              <div className="font-semibold text-[#D94E28] pt-1 border-t border-[#E6E0D6]">
                Next Action: {selectedLead.nextAction}
              </div>
            </div>

            {/* AI-Extracted Structured Fields + BANT Breakdown */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              {[
                { label: 'Service / Need', value: selectedLead.serviceInterest || selectedLead.need || 'Not specified' },
                { label: 'Budget', value: selectedLead.budget || 'Not specified' },
                { label: 'Company / Authority', value: selectedLead.companyName || selectedLead.authority || 'Direct Inquiry' },
                { label: 'Timeline / Preferred Slot', value: selectedLead.preferredSlot || selectedLead.timeline || 'Not specified' },
                { label: 'Assistant', value: selectedLead.agentName || 'AI Voice Assistant' },
                { label: 'CRM Sync Status', value: selectedLead.crmSyncStatus || 'PENDING' }
              ].map((b) => (
                <div key={b.label} className="p-3 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6]">
                  <div className="text-[10px] font-bold uppercase text-[#78716C]">{b.label}</div>
                  <div className="text-[#141311] font-semibold mt-0.5">{b.value}</div>
                </div>
              ))}
            </div>

            {/* Recording Player */}
            {(selectedLead.recordingUrl || selectedLead.callRecord?.recordingUrl) && (
              <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] space-y-2">
                <div className="text-xs font-bold text-[#3D3A35]">Call Recording</div>
                <audio
                  controls
                  className="w-full"
                  src={selectedLead.recordingUrl || selectedLead.callRecord?.recordingUrl || undefined}
                />
              </div>
            )}

            {/* High-Contrast Conversation Transcript */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-[#141311]">Conversation Transcript</div>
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
                        className={`p-3 rounded-xl text-xs leading-relaxed ${
                          turn.speaker === 'USER'
                            ? 'bg-[#ECFDF3] border border-[#BBF7D0] text-[#14532D]'
                            : 'bg-[#FAF8F5] border border-[#E6E0D6] text-[#141311]'
                        }`}
                      >
                        <div
                          className={`text-[10px] font-extrabold uppercase tracking-wider mb-0.5 ${
                            turn.speaker === 'USER' ? 'text-[#166534]' : 'text-[#57534E]'
                          }`}
                        >
                          {turn.speaker === 'USER' ? 'Caller' : 'AI Assistant'}
                        </div>
                        <p className="font-medium">{turn.text}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#57534E] bg-[#FAF8F5] p-4 rounded-xl border border-[#E6E0D6]">
                    {selectedLead.summary}
                  </p>
                );
              })()}
            </div>

            <div className="pt-3 border-t border-[#E6E0D6] flex justify-end gap-2">
              <button
                type="button"
                disabled={syncingId === selectedLead.id}
                onClick={() => handleSyncCrm(selectedLead)}
                className="px-4 py-2 rounded-xl bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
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
    <Suspense fallback={<div className="h-48 rounded-2xl bg-white animate-pulse" />}>
      <LeadsContent />
    </Suspense>
  );
}
