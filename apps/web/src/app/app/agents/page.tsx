'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Edit3,
  PhoneCall,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import {
  DEFAULT_VOICE_AGENT_CONFIG,
  normalizeVoiceAgentConfig,
  type VoiceAgentModel,
  type VoiceAgentVoiceConfig,
  type VoiceMicSensitivity
} from '@talknex/shared';
import type { VoiceTokenResponse } from '@talknex/contracts';
import { portalApi } from '../../../services/portal';
import { LiveKitTestCallPanel } from '../../../components/portal/LiveKitTestCallPanel';

export default function PortalAgentsPage() {
  const [agents, setAgents] = useState<VoiceAgentModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [editingAgent, setEditingAgent] = useState<VoiceAgentModel | null>(null);
  const [deletingAgent, setDeletingAgent] = useState<VoiceAgentModel | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [simulatingId, setSimulatingId] = useState<string | null>(null);
  const [testCall, setTestCall] = useState<{ agent: VoiceAgentModel; tokenData: VoiceTokenResponse } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadAgents = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await portalApi.listAgents();
      setAgents(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load AI voice agents.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAgents();
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const filteredAgents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return agents;
    return agents.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.industry.toLowerCase().includes(q) ||
        a.languagePrimary.toLowerCase().includes(q)
    );
  }, [agents, search]);

  const handleToggleActive = async (agent: VoiceAgentModel) => {
    try {
      const updated = await portalApi.updateAgent(agent.id, { isActive: !agent.isActive });
      setAgents((prev) => prev.map((a) => (a.id === agent.id ? updated : a)));
      showToast(`${agent.name} is now ${updated.isActive ? 'Active' : 'Paused'}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update agent status.');
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAgent) return;
    setSavingEdit(true);
    try {
      const normalizedVc = normalizeVoiceAgentConfig(editingAgent.voiceConfig);
      const updated = await portalApi.updateAgent(editingAgent.id, {
        name: editingAgent.name,
        industry: editingAgent.industry,
        languagePrimary: editingAgent.languagePrimary,
        voiceId: editingAgent.voiceId,
        voiceConfig: normalizedVc,
        greetingMessage: editingAgent.greetingMessage,
        systemPrompt: editingAgent.systemPrompt,
        transferPhoneNumber: editingAgent.transferPhoneNumber || undefined,
        allowWhatsAppTransfer: editingAgent.allowWhatsAppTransfer
      });
      setAgents((prev) => prev.map((a) => (a.id === editingAgent.id ? updated : a)));
      setEditingAgent(null);
      showToast('Agent voice & script settings saved.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save changes.');
    } finally {
      setSavingEdit(false);
    }
  };

  const updateEditingVoiceConfig = (patch: Partial<VoiceAgentVoiceConfig>) => {
    if (!editingAgent) return;
    const current = normalizeVoiceAgentConfig(editingAgent.voiceConfig);
    setEditingAgent({
      ...editingAgent,
      voiceConfig: normalizeVoiceAgentConfig({ ...current, ...patch })
    });
  };

  const handleConfirmDelete = async () => {
    if (!deletingAgent) return;
    try {
      await portalApi.deleteAgent(deletingAgent.id);
      setAgents((prev) => prev.filter((a) => a.id !== deletingAgent.id));
      showToast(`Deleted agent "${deletingAgent.name}".`);
      setDeletingAgent(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete agent.');
    }
  };

  const handleStartTestCall = async (agent: VoiceAgentModel) => {
    try {
      const tokenData = await portalApi.createAgentTestToken(agent.id);
      setTestCall({ agent, tokenData });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to start browser test call.');
    }
  };

  const handleSimulateFullCall = async (agent: VoiceAgentModel) => {
    setSimulatingId(agent.id);
    try {
      const res = await portalApi.simulateAgentCall(agent.id, { channel: 'PSTN_SIP' });
      const dur = res.callRecord?.durationSeconds ?? 0;
      const temp = res.qualification?.temperature ?? 'HOT';
      const score = res.qualification?.score ?? 90;
      showToast(
        `Simulated ${dur}s call (₹${(res.debitedInr ?? 0).toFixed(2)} billed) · ${temp} lead (${score}/100) logged in Calls & Leads.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not run test call simulation.');
    } finally {
      setSimulatingId(null);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      {toast && (
        <div className="p-3.5 rounded-xl bg-[#141311] text-[#FAF8F5] text-xs font-extrabold flex items-center gap-2 shadow-lg">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-[#141311] tracking-tight">AI Voice Agents</h2>
          <p className="text-xs text-[#57534E] mt-0.5">
            Configure autonomous multilingual agents, assign voices, and test live calls in your browser.
          </p>
        </div>

        <Link
          href="/app/agents/new"
          className="px-4 py-2.5 rounded-xl bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] text-xs font-extrabold inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>New AI Agent (3-Step Wizard)</span>
        </Link>
      </div>

      <div className="bg-white p-3 rounded-2xl border border-[#E6E0D6] flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#78716C]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search agents by name, industry, or language..."
            className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl pl-9 pr-3 py-2 text-xs text-[#141311] placeholder-slate-500 focus:border-[#963DFF] focus:outline-none"
          />
        </div>
        <div className="text-xs text-[#57534E] font-mono">
          {filteredAgents.length} {filteredAgents.length === 1 ? 'Agent' : 'Agents'}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="h-56 rounded-2xl bg-white border border-[#E6E0D6] animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="p-8 rounded-2xl bg-white border border-red-200 text-center space-y-3">
          <AlertTriangle className="w-7 h-7 text-[#B91C1C] mx-auto" />
          <p className="text-sm font-bold text-[#141311]">Couldn&apos;t load AI agents</p>
          <p className="text-xs text-[#57534E]">{error}</p>
          <button
            type="button"
            onClick={loadAgents}
            className="px-4 py-2 rounded-xl bg-[#141311] text-[#FAF8F5] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : filteredAgents.length === 0 ? (
        <div className="p-12 rounded-2xl bg-white border border-[#E6E0D6] text-center space-y-3">
          <Bot className="w-10 h-10 text-[#963DFF] mx-auto" />
          <h3 className="text-base font-bold text-[#141311]">
            {search ? 'No agents match your search' : 'No AI voice agents yet'}
          </h3>
          <p className="text-xs text-[#57534E] max-w-md mx-auto">
            {search
              ? 'Try clearing your search filter to see all workspace agents.'
              : 'Use our 3-step setup wizard to configure your first multilingual voice agent and place a live test call.'}
          </p>
          {search ? (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="px-4 py-2 rounded-xl bg-[#F3EFE8] text-[#141311] text-xs font-bold cursor-pointer"
            >
              Clear Search
            </button>
          ) : (
            <Link
              href="/app/agents/new"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#141311] text-[#FAF8F5] text-xs font-extrabold"
            >
              <Plus className="w-4 h-4" />
              <span>Create Your First AI Agent</span>
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredAgents.map((agent) => (
            <div
              key={agent.id}
              className="bg-white rounded-2xl p-5 border border-[#E6E0D6] hover:border-[#CFC7BA] hover:shadow-paper transition-all flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-extrabold text-[#141311] truncate">{agent.name}</h3>
                    </div>
                    <p className="text-[11px] text-[#57534E] mt-0.5">{agent.industry} · {agent.languagePrimary}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleActive(agent)}
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer shrink-0 ${
                      agent.isActive
                        ? 'bg-[#ECFDF3] text-[#963DFF] border-[#D1FAE5]'
                        : 'bg-[#F3EFE8] text-[#57534E] border-[#E6E0D6]'
                    }`}
                  >
                    {agent.isActive ? '● Active' : 'Paused'}
                  </button>
                </div>

                <p className="text-xs text-[#3D3A35] line-clamp-2 bg-[#FAF8F5] p-3 rounded-xl border border-[#E6E0D6]">
                  &ldquo;{agent.greetingMessage}&rdquo;
                </p>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="p-2 rounded-lg bg-[#FAF8F5] border border-[#E6E0D6]">
                    <span className="text-[#78716C] block text-[10px]">Voice Stack</span>
                    <span className="text-[#141311] font-semibold truncate block">{agent.ttsProvider}</span>
                  </div>
                  <div className="p-2 rounded-lg bg-[#FAF8F5] border border-[#E6E0D6]">
                    <span className="text-[#78716C] block text-[10px]">Credit Rate</span>
                    <span className="text-[#963DFF] font-bold tabular-nums">
                      {(agent.creditMultiplierBps / 100).toFixed(1)}x Tier
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 pt-3 border-t border-[#E6E0D6]">
                <button
                  type="button"
                  onClick={() => handleStartTestCall(agent)}
                  className="flex-1 py-2 px-2.5 rounded-xl bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>Browser Call</span>
                </button>
                <button
                  type="button"
                  disabled={simulatingId === agent.id}
                  onClick={() => handleSimulateFullCall(agent)}
                  title="Run an end-to-end sample call that records transcript, lead score, and wallet charge"
                  className="py-2 px-2.5 rounded-xl bg-[#F5EEFF] hover:bg-[#FCE2D8] border border-[#F8D0C2] text-[#963DFF] text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{simulatingId === agent.id ? 'Running...' : 'Simulate'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditingAgent(agent)}
                  aria-label={`Edit ${agent.name}`}
                  className="p-2 rounded-xl bg-[#FAF8F5] hover:bg-[#F3EFE8] border border-[#E6E0D6] text-[#3D3A35] hover:text-[#141311] cursor-pointer"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeletingAgent(agent)}
                  aria-label={`Delete ${agent.name}`}
                  className="p-2 rounded-xl bg-red-50 hover:bg-rose-500/20 border border-red-200 text-[#B91C1C] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Edit Slide-Over Drawer */}
      {editingAgent && (
        <div className="fixed inset-0 !mt-0 z-50 bg-black/70 backdrop-blur-xs flex justify-end">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md bg-white border-l border-[#E6E0D6] h-full p-6 overflow-y-auto flex flex-col justify-between space-y-6"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#E6E0D6]">
                <h3 className="text-base font-extrabold text-[#141311]">Edit Agent: {editingAgent.name}</h3>
                <button
                  type="button"
                  onClick={() => setEditingAgent(null)}
                  className="p-1 text-[#57534E] hover:text-[#141311] cursor-pointer"
                  aria-label="Close edit drawer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label htmlFor="edit-agent-name" className="block font-bold text-[#3D3A35] mb-1">
                    Agent Name *
                  </label>
                  <input
                    id="edit-agent-name"
                    type="text"
                    required
                    value={editingAgent.name}
                    onChange={(e) => setEditingAgent({ ...editingAgent, name: e.target.value })}
                    className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#963DFF] focus:outline-none"
                  />
                </div>

                <div className="rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] p-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#141311]">Voice Pitch, Speed &amp; Listening</span>
                    <button
                      type="button"
                      onClick={() => updateEditingVoiceConfig(DEFAULT_VOICE_AGENT_CONFIG)}
                      className="text-[11px] font-semibold text-[#963DFF] hover:underline cursor-pointer"
                    >
                      Reset Defaults
                    </button>
                  </div>

                  {(() => {
                    const vc = normalizeVoiceAgentConfig(editingAgent.voiceConfig);
                    return (
                      <>
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label htmlFor="edit-agent-voice" className="block font-semibold text-[#3D3A35] mb-1">
                              Voice Style
                            </label>
                            <select
                              id="edit-agent-voice"
                              value={editingAgent.voiceId || 'priya'}
                              onChange={(e) => setEditingAgent({ ...editingAgent, voiceId: e.target.value })}
                              className="w-full bg-white border border-[#E6E0D6] rounded-lg px-2.5 py-2 text-[#141311]"
                            >
                              <option value="priya">Priya — Young &amp; Bright</option>
                              <option value="ritu">Ritu — Lively &amp; Crisp</option>
                              <option value="suhani">Suhani — Soft &amp; Gentle</option>
                              <option value="simran">Simran — Warm &amp; Friendly</option>
                              <option value="shubh">Shubh — Warm Male</option>
                              <option value="rohan">Rohan — Energetic Male</option>
                              <option value="kabir">Kabir — Calm Male</option>
                            </select>
                          </div>
                          <div>
                            <label htmlFor="edit-agent-lang" className="block font-semibold text-[#3D3A35] mb-1">
                              Primary Language
                            </label>
                            <select
                              id="edit-agent-lang"
                              value={editingAgent.languagePrimary || 'hi-IN'}
                              onChange={(e) => setEditingAgent({ ...editingAgent, languagePrimary: e.target.value })}
                              className="w-full bg-white border border-[#E6E0D6] rounded-lg px-2.5 py-2 text-[#141311]"
                            >
                              <option value="hi-IN">Hindi / Hinglish</option>
                              <option value="en-IN">Indian English</option>
                              <option value="gu-IN">Gujarati</option>
                            </select>
                          </div>
                        </div>

                        <div>
                          <div className="flex justify-between font-semibold text-[#3D3A35] mb-1">
                            <label htmlFor="edit-agent-pitch">Voice Pitch</label>
                            <span className="text-[#963DFF]">
                              {vc.pitchHz >= 0 ? `+${vc.pitchHz} Hz` : `${vc.pitchHz} Hz`}
                              {vc.pitchHz === 2 ? ' (Default)' : ''}
                            </span>
                          </div>
                          <input
                            id="edit-agent-pitch"
                            type="range"
                            min={-10}
                            max={12}
                            step={1}
                            value={vc.pitchHz}
                            onChange={(e) => updateEditingVoiceConfig({ pitchHz: Number(e.target.value) })}
                            className="w-full accent-[#963DFF]"
                          />
                        </div>

                        <div>
                          <div className="flex justify-between font-semibold text-[#3D3A35] mb-1">
                            <label htmlFor="edit-agent-speed">Speaking Speed</label>
                            <span className="text-[#963DFF]">
                              {vc.speedPercent >= 0 ? `+${vc.speedPercent}%` : `${vc.speedPercent}%`}
                              {vc.speedPercent === 18 ? ' (Default)' : ''}
                            </span>
                          </div>
                          <input
                            id="edit-agent-speed"
                            type="range"
                            min={-15}
                            max={35}
                            step={1}
                            value={vc.speedPercent}
                            onChange={(e) => updateEditingVoiceConfig({ speedPercent: Number(e.target.value) })}
                            className="w-full accent-[#963DFF]"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label htmlFor="edit-agent-mic" className="block font-semibold text-[#3D3A35] mb-1">
                              Noise Isolation &amp; Mic Comfort
                            </label>
                            <select
                              id="edit-agent-mic"
                              value={vc.micSensitivity}
                              onChange={(e) => {
                                const sens = e.target.value as VoiceMicSensitivity;
                                updateEditingVoiceConfig({
                                  micSensitivity: sens,
                                  speechMinRms: sens === 'HIGH' ? 55 : sens === 'NOISY_OFFICE' ? 135 : 85,
                                  bargeInMinRms: sens === 'HIGH' ? 170 : sens === 'NOISY_OFFICE' ? 340 : 240
                                });
                              }}
                              className="w-full bg-white border border-[#E6E0D6] rounded-lg px-2.5 py-2 text-[#141311]"
                            >
                              <option value="NORMAL">Smart Auto — Metro &amp; Office Ready (Recommended)</option>
                              <option value="HIGH">Whisper / Quiet Room Boost</option>
                              <option value="NOISY_OFFICE">Heavy Crowd / Metro Shield</option>
                            </select>
                          </div>
                          <div>
                            <label htmlFor="edit-agent-patience" className="block font-semibold text-[#3D3A35] mb-1">
                              Pause Before Replying
                            </label>
                            <select
                              id="edit-agent-patience"
                              value={vc.silenceEndMs <= 580 ? '550' : vc.silenceEndMs >= 850 ? '900' : '700'}
                              onChange={(e) => {
                                const ms = Number(e.target.value);
                                updateEditingVoiceConfig({
                                  silenceEndMs: ms,
                                  incompleteHoldMs: ms >= 900 ? 2000 : ms <= 550 ? 1200 : 1600
                                });
                              }}
                              className="w-full bg-white border border-[#E6E0D6] rounded-lg px-2.5 py-2 text-[#141311]"
                            >
                              <option value="550">Fast Replies</option>
                              <option value="700">Balanced (Recommended)</option>
                              <option value="900">Extra Patient (Numbers)</option>
                            </select>
                          </div>
                        </div>
                      </>
                    );
                  })()}
                </div>

                <div>
                  <label htmlFor="edit-agent-greeting" className="block font-bold text-[#3D3A35] mb-1">
                    Opening Greeting *
                  </label>
                  <textarea
                    id="edit-agent-greeting"
                    rows={3}
                    required
                    value={editingAgent.greetingMessage}
                    onChange={(e) => setEditingAgent({ ...editingAgent, greetingMessage: e.target.value })}
                    className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#963DFF] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="edit-agent-prompt" className="block font-bold text-[#3D3A35] mb-1">
                    Persona &amp; Instructions *
                  </label>
                  <textarea
                    id="edit-agent-prompt"
                    rows={5}
                    required
                    value={editingAgent.systemPrompt}
                    onChange={(e) => setEditingAgent({ ...editingAgent, systemPrompt: e.target.value })}
                    className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#963DFF] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="edit-agent-transfer" className="block font-bold text-[#3D3A35] mb-1">
                    PSTN Human Handoff Number (Optional)
                  </label>
                  <input
                    id="edit-agent-transfer"
                    type="text"
                    value={editingAgent.transferPhoneNumber || ''}
                    onChange={(e) => setEditingAgent({ ...editingAgent, transferPhoneNumber: e.target.value })}
                    placeholder="+919876543210"
                    className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#963DFF] focus:outline-none"
                  />
                </div>

                <label className="flex items-center gap-2 text-[#3D3A35] cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={editingAgent.allowWhatsAppTransfer}
                    onChange={(e) =>
                      setEditingAgent({ ...editingAgent, allowWhatsAppTransfer: e.target.checked })
                    }
                    className="rounded accent-[#963DFF]"
                  />
                  <span>Allow WhatsApp calls to transfer to Live Inbox</span>
                </label>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-4 border-t border-[#E6E0D6]">
              <button
                type="button"
                onClick={() => setEditingAgent(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#57534E] hover:text-[#141311] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-4 py-2 rounded-xl bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] text-xs font-extrabold disabled:opacity-50 cursor-pointer"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingAgent && (
        <div className="fixed inset-0 z-50 bg-[#141311]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E6E0D6] p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-extrabold text-[#141311]">
              Delete agent &ldquo;{deletingAgent.name}&rdquo;?
            </h3>
            <p className="text-xs text-[#57534E] leading-relaxed">
              This will deactivate and remove this AI voice agent from your workspace. Existing call transcripts and qualified leads will remain preserved.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#E6E0D6]">
              <button
                type="button"
                onClick={() => setDeletingAgent(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#57534E] hover:text-[#141311] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-[#B91C1C] text-white text-xs font-bold cursor-pointer"
              >
                Delete Agent
              </button>
            </div>
          </div>
        </div>
      )}

      {testCall && (
        <LiveKitTestCallPanel
          title={`Live Test Call: ${testCall.agent.name}`}
          subtitle={`${testCall.agent.languagePrimary} · ${testCall.agent.industry}`}
          tokenData={testCall.tokenData}
          greetingMessage={testCall.agent.greetingMessage}
          onClose={() => setTestCall(null)}
        />
      )}
    </div>
  );
}
