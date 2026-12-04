'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Megaphone,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  Users,
  X
} from 'lucide-react';
import {
  VoiceChannel,
  isWithinTraiCallingWindow,
  type CampaignModel,
  type VoiceAgentModel
} from '@talknex/shared';
import type { ImportCampaignLeadItem } from '@talknex/contracts';
import { portalApi, type PortalCampaignLead } from '../../../services/portal';

function parseCsvContacts(rawCsv: string): ImportCampaignLeadItem[] {
  const lines = rawCsv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const firstCols = lines[0].split(',').map((c) => c.trim().replace(/^"|"$/g, '').toLowerCase());
  const hasHeader = firstCols.some((c) => c.includes('phone') || c.includes('name') || c.includes('mobile'));

  const nameIdx = hasHeader ? Math.max(0, firstCols.findIndex((c) => c.includes('name'))) : 0;
  const phoneIdx = hasHeader
    ? Math.max(0, firstCols.findIndex((c) => c.includes('phone') || c.includes('mobile') || c.includes('number')))
    : 1;
  const emailIdx = hasHeader ? firstCols.findIndex((c) => c.includes('email')) : 2;

  const dataLines = hasHeader ? lines.slice(1) : lines;
  const leads: ImportCampaignLeadItem[] = [];

  for (const line of dataLines) {
    const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    const rawPhone = cols[phoneIdx] || '';
    const phone = rawPhone.replace(/[\s()-]/g, '');
    const name = cols[nameIdx] || 'Prospect';
    const email = emailIdx >= 0 ? cols[emailIdx] : undefined;
    if (phone.length >= 8) {
      leads.push({
        name,
        phoneNumber: phone,
        ...(email ? { email } : {})
      });
    }
  }
  return leads;
}

function CampaignsContent() {
  const searchParams = useSearchParams();
  const initialStatus = searchParams.get('status') || 'ALL';

  const [campaigns, setCampaigns] = useState<CampaignModel[]>([]);
  const [agents, setAgents] = useState<VoiceAgentModel[]>([]);
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [importTarget, setImportTarget] = useState<CampaignModel | null>(null);
  const [leadsDrawerCampaign, setLeadsDrawerCampaign] = useState<CampaignModel | null>(null);
  const [campaignLeads, setCampaignLeads] = useState<PortalCampaignLead[]>([]);
  const [loadingLeads, setLoadingLeads] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CampaignModel | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Create campaign form
  const [name, setName] = useState('');
  const [agentId, setAgentId] = useState('');
  const [routingMode, setRoutingMode] = useState<'PSTN_SIP' | 'WHATSAPP' | 'DUAL'>('DUAL');
  const [maxConcurrency, setMaxConcurrency] = useState(10);
  const [creating, setCreating] = useState(false);

  // CSV upload state
  const [parsedLeads, setParsedLeads] = useState<ImportCampaignLeadItem[]>([]);
  const [importing, setImporting] = useState(false);

  const traiOpenNow = isWithinTraiCallingWindow();

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [campaignList, agentList] = await Promise.all([
        portalApi.listCampaigns(),
        portalApi.listAgents().catch(() => [])
      ]);
      setCampaigns(Array.isArray(campaignList) ? campaignList : []);
      const ags = Array.isArray(agentList) ? agentList : [];
      setAgents(ags);
      if (ags.length > 0 && !agentId) {
        setAgentId(ags[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load campaigns.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredCampaigns = useMemo(() => {
    if (statusFilter === 'ALL') return campaigns;
    return campaigns.filter((c) => c.status === statusFilter);
  }, [campaigns, statusFilter]);

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !agentId) return;
    setCreating(true);
    try {
      const channel = routingMode === 'WHATSAPP' ? VoiceChannel.WHATSAPP : VoiceChannel.PSTN_SIP;
      const created = await portalApi.createCampaign({
        name: name.trim(),
        agentId,
        channel,
        enableWhatsAppFallback: routingMode === 'DUAL' || routingMode === 'WHATSAPP',
        traiWindowStartIst: '09:00',
        traiWindowEndIst: '21:00',
        maxConcurrency
      });
      setCampaigns((prev) => [created, ...prev]);
      setShowCreateModal(false);
      setName('');
      showToast(`Campaign "${created.name}" created. Upload CSV contacts next.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create campaign.');
    } finally {
      setCreating(false);
    }
  };

  const handleCsvFileChange = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    const leads = parseCsvContacts(text);
    setParsedLeads(leads);
  };

  const handleImportCsv = async () => {
    if (!importTarget || parsedLeads.length === 0) return;
    setImporting(true);
    try {
      const res = await portalApi.importCampaignLeads(importTarget.id, { leads: parsedLeads });
      showToast(`Imported ${res.imported} contacts (${res.dndBlocked} skipped by DND check).`);
      setImportTarget(null);
      setParsedLeads([]);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'CSV import failed.');
    } finally {
      setImporting(false);
    }
  };

  const handleToggleRun = async (c: CampaignModel) => {
    try {
      const updated =
        c.status === 'RUNNING'
          ? await portalApi.pauseCampaign(c.id)
          : await portalApi.startCampaign(c.id);
      setCampaigns((prev) => prev.map((item) => (item.id === c.id ? updated : item)));
      showToast(`Campaign "${c.name}" is now ${updated.status}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to change campaign status.');
    }
  };

  const handleOpenLeads = async (c: CampaignModel) => {
    setLeadsDrawerCampaign(c);
    setLoadingLeads(true);
    try {
      const res = await portalApi.listCampaignLeads(c.id, 1, 50);
      setCampaignLeads(res.items || []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load campaign leads.');
    } finally {
      setLoadingLeads(false);
    }
  };

  const handleConfirmDeleteCampaign = async () => {
    if (!deleteTarget) return;
    try {
      await portalApi.deleteCampaign(deleteTarget.id);
      setCampaigns((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      showToast(`Deleted campaign "${deleteTarget.name}".`);
      setDeleteTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete campaign.');
    }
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
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-extrabold text-[#141311] tracking-tight">Outbound Campaigns</h2>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border inline-flex items-center gap-1 ${
                traiOpenNow
                  ? 'bg-[#ECFDF3] text-[#D94E28] border-[#D1FAE5]'
                  : 'bg-amber-50 text-[#B45309] border-amber-500/30'
              }`}
            >
              <Clock className="w-3 h-3" />
              <span>TRAI Window (09:00–21:00 IST): {traiOpenNow ? 'Open' : 'Paused Outside Hours'}</span>
            </span>
          </div>
          <p className="text-xs text-[#57534E] mt-0.5">
            Upload contact lists, select Tata SIP, WhatsApp Calling, or Dual-Channel routing, and monitor live progress.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="px-4 py-2.5 rounded-xl bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] text-xs font-extrabold inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>New Campaign</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-2.5 rounded-2xl border border-[#E6E0D6] flex flex-wrap items-center gap-1.5">
        {['ALL', 'DRAFT', 'RUNNING', 'PAUSED', 'COMPLETED'].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
              statusFilter === st ? 'bg-[#141311] text-[#FAF8F5]' : 'text-[#57534E] hover:text-[#141311]'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-20 rounded-2xl bg-white border border-[#E6E0D6] animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="p-8 rounded-2xl bg-white border border-red-200 text-center space-y-3">
          <AlertTriangle className="w-7 h-7 text-[#B91C1C] mx-auto" />
          <p className="text-xs text-[#57534E]">{error}</p>
          <button
            type="button"
            onClick={loadData}
            className="px-4 py-2 rounded-xl bg-[#141311] text-[#FAF8F5] text-xs font-extrabold cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : filteredCampaigns.length === 0 ? (
        <div className="p-12 rounded-2xl bg-white border border-[#E6E0D6] text-center space-y-3">
          <Megaphone className="w-10 h-10 text-[#D94E28] mx-auto" />
          <h3 className="text-base font-bold text-[#141311]">No campaigns in this view</h3>
          <p className="text-xs text-[#57534E] max-w-md mx-auto">
            Create an outbound campaign, import a CSV list of leads, and let your AI voice agent dial automatically inside TRAI hours.
          </p>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="px-4 py-2.5 rounded-xl bg-[#141311] text-[#FAF8F5] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Campaign</span>
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#E6E0D6] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#FAF8F5] border-b border-[#E6E0D6] text-[#57534E]">
                  <th className="py-3.5 px-4 font-semibold">Campaign</th>
                  <th className="py-3.5 px-4 font-semibold">Channel Routing</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Progress</th>
                  <th className="py-3.5 px-4 font-semibold">Status</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D6]">
                {filteredCampaigns.map((c) => {
                  const pct = c.totalLeads > 0 ? Math.round((c.completedLeads / c.totalLeads) * 100) : 0;
                  return (
                    <tr key={c.id} className="hover:bg-[#FAF8F5]">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-[#141311]">{c.name}</div>
                        <div className="text-[11px] text-[#57534E]">
                          {c.agentName || 'Assigned Agent'} · Window {c.traiWindowStartIst}–{c.traiWindowEndIst} IST
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#FAF8F5] border border-[#E6E0D6] text-[#141311]">
                          {c.channel === 'WHATSAPP'
                            ? 'WhatsApp Calling'
                            : c.enableWhatsAppFallback
                            ? 'Dual-Channel (Tata SIP + WhatsApp)'
                            : 'Tata SIP Trunk'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                        <div className="text-[#141311] font-bold">
                          {c.completedLeads} / {c.totalLeads} ({pct}%)
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            c.status === 'RUNNING'
                              ? 'bg-[#ECFDF3] text-[#D94E28] border-[#D1FAE5]'
                              : c.status === 'PAUSED'
                              ? 'bg-amber-50 text-[#B45309] border-amber-500/30'
                              : 'bg-[#F3EFE8] text-[#3D3A35] border-[#E6E0D6]'
                          }`}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenLeads(c)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-[#F3EFE8] border border-[#E6E0D6] text-xs font-semibold text-[#141311] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Users className="w-3.5 h-3.5 text-[#57534E]" />
                            <span>Leads</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setImportTarget(c);
                              setParsedLeads([]);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-[#F3EFE8] border border-[#E6E0D6] text-xs font-semibold text-[#141311] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Upload className="w-3.5 h-3.5 text-[#D94E28]" />
                            <span>Import</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleRun(c)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer ${
                              c.status === 'RUNNING'
                                ? 'bg-amber-500/20 text-[#B45309] border border-amber-500/30'
                                : 'bg-[#141311] text-[#FAF8F5]'
                            }`}
                          >
                            {c.status === 'RUNNING' ? (
                              <>
                                <Pause className="w-3.5 h-3.5" />
                                <span>Pause</span>
                              </>
                            ) : (
                              <>
                                <Play className="w-3.5 h-3.5" />
                                <span>Start</span>
                              </>
                            )}
                          </button>

                          {c.status !== 'RUNNING' && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(c)}
                              aria-label={`Delete ${c.name}`}
                              className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 text-[#B91C1C] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Campaign Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-[#141311]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateCampaign}
            className="w-full max-w-md rounded-2xl bg-white border border-[#E6E0D6] p-6 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E6E0D6]">
              <h3 className="text-base font-extrabold text-[#141311]">New Outbound Campaign</h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-[#57534E] hover:text-[#141311] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label htmlFor="cmp-name" className="block font-bold text-[#3D3A35] mb-1">
                Campaign Name *
              </label>
              <input
                id="cmp-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Q4 Real Estate Follow-ups"
                className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cmp-agent" className="block font-bold text-[#3D3A35] mb-1">
                AI Voice Agent *
              </label>
              <select
                id="cmp-agent"
                required
                value={agentId}
                onChange={(e) => setAgentId(e.target.value)}
                className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
              >
                {agents.length === 0 && <option value="">Create an AI agent first</option>}
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.languagePrimary})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="cmp-routing" className="block font-bold text-[#3D3A35] mb-1">
                Channel Routing *
              </label>
              <select
                id="cmp-routing"
                value={routingMode}
                onChange={(e) => setRoutingMode(e.target.value as 'PSTN_SIP' | 'WHATSAPP' | 'DUAL')}
                className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
              >
                <option value="DUAL">Dual-Channel (Tata SIP + WhatsApp Fallback)</option>
                <option value="PSTN_SIP">Tata SIP Trunk Only</option>
                <option value="WHATSAPP">WhatsApp Business Calling Only</option>
              </select>
            </div>

            <div>
              <label htmlFor="cmp-concurrency" className="block font-bold text-[#3D3A35] mb-1">
                Max Concurrent Lines
              </label>
              <input
                id="cmp-concurrency"
                type="number"
                min={1}
                max={100}
                value={maxConcurrency}
                onChange={(e) => setMaxConcurrency(Number(e.target.value))}
                className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#E6E0D6]">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 rounded-xl text-[#57534E] hover:text-[#141311] font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating || !agentId}
                className="px-4 py-2 rounded-xl bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] font-extrabold disabled:opacity-50 cursor-pointer"
              >
                {creating ? 'Creating...' : 'Create Campaign'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CSV Upload & Preview Modal */}
      {importTarget && (
        <div className="fixed inset-0 z-50 bg-[#141311]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-[#E6E0D6] p-6 space-y-4 shadow-2xl text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-[#E6E0D6]">
              <h3 className="text-base font-extrabold text-[#141311]">Import CSV Leads: {importTarget.name}</h3>
              <button
                type="button"
                onClick={() => setImportTarget(null)}
                className="text-[#57534E] hover:text-[#141311] cursor-pointer"
                aria-label="Close CSV import"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label htmlFor="csv-upload" className="block font-bold text-[#3D3A35] mb-1.5">
                Upload CSV (columns: name, phoneNumber, email)
              </label>
              <input
                id="csv-upload"
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => handleCsvFileChange(e.target.files?.[0] || null)}
                className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#3D3A35] file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-[#F3EFE8] file:text-[#141311]"
              />
            </div>

            {parsedLeads.length > 0 && (
              <div className="rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] p-3 space-y-2">
                <div className="font-bold text-[#D94E28]">
                  Preview: {parsedLeads.length} valid contacts ready for DND check &amp; import
                </div>
                <div className="max-h-40 overflow-y-auto divide-y divide-[#E6E0D6]">
                  {parsedLeads.slice(0, 8).map((l, idx) => (
                    <div key={idx} className="py-1.5 flex items-center justify-between gap-2">
                      <span className="text-[#141311] font-semibold">{l.name}</span>
                      <span className="font-mono text-[#57534E]">{l.phoneNumber}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-[#E6E0D6]">
              <button
                type="button"
                onClick={() => setImportTarget(null)}
                className="px-4 py-2 rounded-xl text-[#57534E] hover:text-[#141311] font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={importing || parsedLeads.length === 0}
                onClick={handleImportCsv}
                className="px-4 py-2 rounded-xl bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] font-extrabold disabled:opacity-50 cursor-pointer"
              >
                {importing ? 'Importing...' : `Import ${parsedLeads.length} Contacts`}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Campaign Leads Slide-Over Drawer */}
      {leadsDrawerCampaign && (
        <div className="fixed inset-0 z-50 bg-[#141311]/50 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-xl bg-white border-l border-[#E6E0D6] h-full flex flex-col">
            <div className="px-6 py-4 border-b border-[#E6E0D6] flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-[#141311]">
                  Contacts: {leadsDrawerCampaign.name}
                </h3>
                <p className="text-xs text-[#57534E]">
                  {campaignLeads.length} loaded contacts · DND &amp; dial status
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLeadsDrawerCampaign(null)}
                aria-label="Close contacts panel"
                className="p-1.5 rounded-lg text-[#57534E] hover:text-[#141311] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              {loadingLeads ? (
                <div className="space-y-2.5">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="h-14 rounded-xl bg-[#FAF8F5] animate-pulse" />
                  ))}
                </div>
              ) : campaignLeads.length === 0 ? (
                <p className="text-xs text-[#57534E] text-center py-10">
                  No contacts imported into this campaign yet.
                </p>
              ) : (
                <div className="divide-y divide-[#E6E0D6] rounded-xl border border-[#E6E0D6]">
                  {campaignLeads.map((lead) => (
                    <div key={lead.id} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold text-[#141311] truncate">{lead.name}</p>
                        <p className="text-[11px] font-mono text-[#57534E]">
                          {lead.phoneNumber} · {lead.attempts} attempt(s)
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          lead.status === 'COMPLETED'
                            ? 'bg-[#ECFDF3] text-[#166534] border-[#BBF7D0]'
                            : lead.isDndBlocked || lead.status === 'DND_BLOCKED'
                            ? 'bg-red-50 text-[#B91C1C] border-red-200'
                            : 'bg-[#FAF8F5] text-[#57534E] border-[#E6E0D6]'
                        }`}
                      >
                        {lead.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Campaign Confirmation */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-[#141311]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E6E0D6] p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-extrabold text-[#141311]">
              Delete campaign &ldquo;{deleteTarget.name}&rdquo;?
            </h3>
            <p className="text-xs text-[#57534E]">
              This removes the campaign and its queued contact rows. Existing call transcripts remain saved in Call Logs.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#E6E0D6]">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#57534E] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteCampaign}
                className="px-4 py-2 rounded-xl bg-[#DC2626] text-white text-xs font-bold cursor-pointer"
              >
                Delete Campaign
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PortalCampaignsPage() {
  return (
    <Suspense fallback={<div className="h-48 rounded-2xl bg-white animate-pulse" />}>
      <CampaignsContent />
    </Suspense>
  );
}
