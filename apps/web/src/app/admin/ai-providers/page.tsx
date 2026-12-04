'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Plus,
  RefreshCw,
  Activity,
  Power,
  KeyRound,
  CheckCircle2,
  RotateCcw,
  Star,
  Eye,
  EyeOff,
  ShieldCheck,
  AlertTriangle
} from 'lucide-react';
import { AdminLayout } from '../../../components/admin/AdminLayout';
import {
  AdminAlert,
  AdminEmptyState,
  AdminModal,
  AdminTableSkeleton,
  StatusBadge
} from '../../../components/admin/AdminPrimitives';
import { adminApi, AdminAiProviderItem } from '../../../services/admin';

function formatUnits(val: number | null | undefined, unitType?: string): string {
  if (val === null || val === undefined) return 'Unlimited';
  const num = Number(val);
  if (unitType === 'tokens' || unitType === 'characters') {
    if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M ${unitType}`;
    if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K ${unitType}`;
    return `${Math.round(num)} ${unitType}`;
  }
  return `${num.toLocaleString('en-IN', { maximumFractionDigits: 1 })} ${unitType || 'mins'}`;
}

export default function AdminAiProvidersPage() {
  const [providers, setProviders] = useState<AdminAiProviderItem[]>([]);
  const [category, setCategory] = useState<'ALL' | 'STT' | 'LLM' | 'TTS'>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [switchingId, setSwitchingId] = useState<string | null>(null);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showCreateKey, setShowCreateKey] = useState(false);
  const [form, setForm] = useState({
    name: '',
    category: 'LLM' as 'STT' | 'LLM' | 'TTS',
    adapterId: '',
    endpointUrl: '',
    apiKey: '',
    accountEmail: 'karanmack5356@gmail.com',
    unitType: 'tokens',
    creditLimitUnits: 1000000,
    creditLimitInr: 0,
    modelsCsv: 'default-v1',
    languagesCsv: 'hi-IN, en-IN, gu-IN',
    priority: 3,
    estimatedCostPerUnit: 0.05,
    autoFailover: true
  });

  // Configure Key & Quota modal
  const [editing, setEditing] = useState<AdminAiProviderItem | null>(null);
  const [showEditKey, setShowEditKey] = useState(false);
  const [editForm, setEditForm] = useState({
    name: '',
    endpointUrl: '',
    apiKey: '',
    accountEmail: '',
    unitType: 'minutes',
    creditLimitUnits: 0,
    creditLimitInr: 0,
    estimatedCostPerUnit: 0,
    modelsCsv: '',
    autoFailover: true
  });

  const loadProviders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await adminApi.listAiProviders(category === 'ALL' ? undefined : category);
      setProviders(list || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load voice AI providers.');
    } finally {
      setLoading(false);
    }
  }, [category]);

  useEffect(() => {
    loadProviders();
  }, [loadProviders]);

  const activeDefaults = useMemo(() => {
    const findActive = (cat: 'STT' | 'LLM' | 'TTS') =>
      providers.find((p) => p.category === cat && p.isDefault && p.isActive) ||
      providers.find((p) => p.category === cat && p.isActive) ||
      null;
    return {
      stt: findActive('STT'),
      llm: findActive('LLM'),
      tts: findActive('TTS')
    };
  }, [providers]);

  const openConfigureModal = (p: AdminAiProviderItem) => {
    setEditing(p);
    setShowEditKey(false);
    setEditForm({
      name: p.name,
      endpointUrl: p.endpointUrl || '',
      apiKey: '',
      accountEmail: p.accountEmail || 'karanmack5356@gmail.com',
      unitType: p.unitType || (p.category === 'STT' ? 'minutes' : p.category === 'LLM' ? 'tokens' : 'characters'),
      creditLimitUnits: Number(p.creditLimitUnits ?? 0),
      creditLimitInr: Number(p.creditLimitInr ?? 0),
      estimatedCostPerUnit: Number(p.estimatedCostPerUnit ?? 0),
      modelsCsv: (p.supportedModels || []).join(', '),
      autoFailover: p.autoFailover !== false
    });
  };

  const handleSaveConfigure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setNotice(null);
    try {
      await adminApi.updateAiProvider(editing.id, {
        name: editForm.name.trim(),
        endpointUrl: editForm.endpointUrl.trim() || undefined,
        ...(editForm.apiKey.trim() ? { apiKey: editForm.apiKey.trim() } : {}),
        accountEmail: editForm.accountEmail.trim() || undefined,
        unitType: editForm.unitType,
        creditLimitUnits: Number(editForm.creditLimitUnits) || 0,
        creditLimitInr: Number(editForm.creditLimitInr) || 0,
        estimatedCostPerUnit: Number(editForm.estimatedCostPerUnit) || 0,
        supportedModels: editForm.modelsCsv
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        autoFailover: editForm.autoFailover
      });
      setEditing(null);
      setNotice({
        type: 'success',
        text: `${editForm.name} settings${editForm.apiKey.trim() ? ' and new key' : ''} saved securely. Live calls will use it immediately.`
      });
      await loadProviders();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to save provider settings.' });
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (p: AdminAiProviderItem) => {
    setSwitchingId(p.id);
    setNotice(null);
    try {
      await adminApi.setDefaultAiProvider(p.id);
      setNotice({
        type: 'success',
        text: `${p.name} is now the Priority #1 active ${p.category} engine. Next call switches live with zero downtime.`
      });
      await loadProviders();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not switch active engine.' });
    } finally {
      setSwitchingId(null);
    }
  };

  const handleResetUsage = async (p: AdminAiProviderItem) => {
    try {
      await adminApi.resetAiProviderUsage(p.id);
      setNotice({
        type: 'success',
        text: `Reset free-tier usage counters for ${p.name} back to 0.`
      });
      await loadProviders();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not reset usage.' });
    }
  };

  const handleToggle = async (p: AdminAiProviderItem) => {
    try {
      await adminApi.updateAiProvider(p.id, { isActive: !p.isActive });
      setNotice({
        type: 'success',
        text: `${p.name} ${!p.isActive ? 'enabled' : 'disabled'}.`
      });
      await loadProviders();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Update failed.' });
    }
  };

  const handleTest = async (p: AdminAiProviderItem) => {
    setTestingId(p.id);
    setNotice(null);
    try {
      const res = await adminApi.testAiProvider(p.id);
      setNotice({
        type: res.success === false ? 'error' : 'success',
        text: res.message || `${p.name} responded (${res.status}) in ${res.latencyMs}ms.`
      });
      await loadProviders();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Connection test failed.' });
    } finally {
      setTestingId(null);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminApi.createAiProvider({
        name: form.name.trim(),
        category: form.category,
        adapterId: form.adapterId.trim().toLowerCase().replace(/\s+/g, '_'),
        endpointUrl: form.endpointUrl.trim() || undefined,
        ...(form.apiKey.trim() ? { apiKey: form.apiKey.trim() } : {}),
        accountEmail: form.accountEmail.trim() || undefined,
        unitType: form.unitType,
        creditLimitUnits: Number(form.creditLimitUnits) || 0,
        creditLimitInr: Number(form.creditLimitInr) || 0,
        autoFailover: form.autoFailover,
        supportedModels: form.modelsCsv.split(',').map((s) => s.trim()).filter(Boolean),
        supportedLanguages: form.languagesCsv.split(',').map((s) => s.trim()).filter(Boolean),
        priority: Number(form.priority) || 3,
        estimatedCostPerUnit: Number(form.estimatedCostPerUnit) || 0
      });
      setCreateOpen(false);
      setNotice({ type: 'success', text: `Added ${form.name} to the voice engine lineup.` });
      await loadProviders();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not add provider.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout
      title="Voice AI Engines & Free-Tier Limits"
      subtitle="Switch active Speech, Reasoning, and Voice engines in one click, manage credentials securely, and monitor remaining free credits."
    >
      <div className="space-y-5 pb-8">
        {/* Active Stack Overview Banner */}
        <div className="bg-white rounded-2xl border border-[#E6E2DA] p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-bold text-[#141311]">Active Live Voice Stack</h2>
              <p className="text-xs text-[#57534E]">
                Every live browser & phone conversation automatically uses these Priority #1 engines and fails over if any quota reaches 100%.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-800 self-start">
              <ShieldCheck className="w-3.5 h-3.5" />
              Auto-Failover Armed
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            {[
              { label: '1. Speech Recognition (STT)', item: activeDefaults.stt },
              { label: '2. Reasoning Engine (LLM)', item: activeDefaults.llm },
              { label: '3. Voice Output (TTS)', item: activeDefaults.tts }
            ].map((slot) => (
              <div
                key={slot.label}
                className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#6B655D]">
                    {slot.label}
                  </p>
                  <p className="font-bold text-[#141311] truncate mt-0.5">
                    {slot.item ? slot.item.name : 'Not selected'}
                  </p>
                  <p className="text-[11px] text-[#57534E] mt-0.5">
                    {slot.item?.keyConfigured ? `Key ready (${slot.item.apiKeyMasked})` : 'Needs credential setup'}
                  </p>
                </div>
                {slot.item && (
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      slot.item.quotaStatus === 'EXHAUSTED'
                        ? 'bg-red-100 text-red-800'
                        : slot.item.quotaStatus === 'WARNING_80'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {slot.item.quotaStatus === 'UNLIMITED'
                      ? 'Active'
                      : `${Math.max(0, 100 - (slot.item.utilizationPercent ?? 0)).toFixed(0)}% left`}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Filters & Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-white border border-[#E6E2DA] p-1 text-xs">
            {[
              { key: 'ALL', label: 'All Engines' },
              { key: 'STT', label: 'Speech-to-Text' },
              { key: 'LLM', label: 'Reasoning' },
              { key: 'TTS', label: 'Voice Output' }
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setCategory(t.key as any)}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer transition-colors ${
                  category === t.key ? 'bg-[#141311] text-white' : 'text-[#57534E] hover:text-[#141311]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadProviders}
              className="p-2 rounded-xl bg-white border border-[#E6E2DA] hover:bg-[#FAF8F5] cursor-pointer"
              aria-label="Refresh providers"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D94E28] hover:bg-[#C04220] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Engine
            </button>
          </div>
        </div>

        {notice && <AdminAlert type={notice.type} message={notice.text} onDismiss={() => setNotice(null)} />}
        {error && <AdminAlert type="error" message={error} onRetry={loadProviders} />}

        {loading ? (
          <AdminTableSkeleton rows={5} cols={4} />
        ) : providers.length === 0 ? (
          <AdminEmptyState
            title="No voice engines configured"
            description="Add a speech, reasoning, or voice output engine to power live conversations."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {providers.map((p) => {
              const util = p.utilizationPercent ?? 0;
              const isExhausted = p.quotaStatus === 'EXHAUSTED';
              const isWarn = p.quotaStatus === 'WARNING_80';

              return (
                <div
                  key={p.id}
                  className={`bg-white rounded-2xl border p-5 flex flex-col justify-between transition-all ${
                    p.isDefault
                      ? 'border-[#D94E28] ring-1 ring-[#D94E28]/20 shadow-sm'
                      : p.isActive
                        ? 'border-[#E6E2DA]'
                        : 'border-[#E6E2DA] opacity-65'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                          <span className="inline-block px-2 py-0.5 rounded bg-[#FAF8F5] border border-[#E6E2DA] text-[10px] font-bold text-[#6B655D]">
                            {p.category} · Priority #{p.priority}
                          </span>
                          {p.isDefault && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#D94E28]/10 text-[#D94E28] text-[10px] font-bold">
                              <Star className="w-2.5 h-2.5 fill-current" />
                              ACTIVE DEFAULT
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-bold text-[#141311]">{p.name}</h3>
                        <p className="text-[11px] text-[#6B655D] mt-0.5">
                          {p.accountEmail ? `Account: ${p.accountEmail}` : p.adapterId}
                        </p>
                      </div>
                      <StatusBadge status={p.isActive ? p.status : 'INACTIVE'} />
                    </div>

                    {/* Key & Speed Row */}
                    <div className="mt-4 pt-3 border-t border-[#EFECE6] grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <p className="text-[10px] text-[#6B655D]">Response Speed</p>
                        <p className="font-bold text-[#141311] tabular-nums">{p.latencyMs} ms</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-[#6B655D]">Access Key</p>
                        <p className="font-semibold text-[#141311] flex items-center gap-1 truncate">
                          {p.keyConfigured ? (
                            <>
                              <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                              <span className="font-mono text-[11px]">{p.apiKeyMasked}</span>
                            </>
                          ) : (
                            <>
                              <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                              <span className="text-amber-700 text-[11px]">Not added</span>
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    {/* Live Quota Progress Bar */}
                    <div className="mt-3 p-3 rounded-xl bg-[#FAF8F5] border border-[#EFECE6] space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#6B655D]">
                          Remaining Free Limit
                        </span>
                        <span
                          className={`text-[10px] font-bold ${
                            isExhausted
                              ? 'text-red-700'
                              : isWarn
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                          }`}
                        >
                          {p.quotaStatus === 'UNLIMITED'
                            ? 'Pay-as-you-go'
                            : isExhausted
                              ? 'Limit Reached (Auto-Failover)'
                              : `${(100 - util).toFixed(1)}% remaining`}
                        </span>
                      </div>

                      {p.quotaStatus !== 'UNLIMITED' && (
                        <div className="h-2 w-full rounded-full bg-[#E6E2DA] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              isExhausted
                                ? 'bg-red-600'
                                : isWarn
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-600'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(util > 0 ? 4 : 0, util))}%` }}
                          />
                        </div>
                      )}

                      <div className="flex items-center justify-between text-[11px] text-[#57534E] tabular-nums">
                        <span>
                          Used: <strong className="text-[#141311]">{formatUnits(p.usedUnits ?? 0, p.unitType)}</strong>
                        </span>
                        {p.creditLimitInr ? (
                          <span>
                            Left:{' '}
                            <strong className="text-[#141311]">
                              ₹{(p.remainingInr ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 1 })}
                            </strong>{' '}
                            / ₹{p.creditLimitInr.toLocaleString('en-IN')}
                          </span>
                        ) : p.creditLimitUnits ? (
                          <span>Limit: {formatUnits(p.creditLimitUnits, p.unitType)}</span>
                        ) : (
                          <span>No hard cap</span>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1">
                      {(p.supportedModels || []).slice(0, 2).map((model) => (
                        <span
                          key={model}
                          className="px-2 py-0.5 rounded-md bg-white border border-[#E6E2DA] text-[10px] font-semibold text-[#141311]"
                        >
                          {model}
                        </span>
                      ))}
                      {(p.supportedLanguages || []).slice(0, 3).map((lang) => (
                        <span
                          key={lang}
                          className="px-2 py-0.5 rounded-md bg-[#FAF8F5] border border-[#EFECE6] text-[10px] font-medium text-[#57534E]"
                        >
                          {lang}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Card Action Bar */}
                  <div className="mt-4 pt-3 border-t border-[#EFECE6] space-y-2 text-xs">
                    <div className="flex items-center gap-1.5">
                      {!p.isDefault && (
                        <button
                          type="button"
                          disabled={switchingId === p.id}
                          onClick={() => handleSetDefault(p)}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#D94E28] hover:bg-[#C04220] text-white font-semibold cursor-pointer"
                        >
                          <Star className="w-3 h-3" />
                          {switchingId === p.id ? 'Switching...' : 'Switch Active'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openConfigureModal(p)}
                        className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-[#FAF8F5] hover:bg-[#EFECE6] text-[#141311] font-semibold cursor-pointer"
                      >
                        <KeyRound className="w-3 h-3 text-[#D94E28]" />
                        Key & Limit
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-1.5">
                      <button
                        type="button"
                        disabled={testingId === p.id}
                        onClick={() => handleTest(p)}
                        className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-white hover:bg-[#FAF8F5] text-[#141311] font-semibold cursor-pointer"
                      >
                        <Activity className="w-3 h-3 text-[#D94E28]" />
                        {testingId === p.id ? 'Testing...' : 'Test Live'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResetUsage(p)}
                        title="Reset tracked usage to 0"
                        className="px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-white hover:bg-[#FAF8F5] text-[#57534E] hover:text-[#141311] cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggle(p)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
                          p.isActive
                            ? 'bg-[#141311] text-white hover:bg-[#2A2825]'
                            : 'bg-emerald-600 text-white hover:bg-emerald-700'
                        }`}
                      >
                        <Power className="w-3 h-3" />
                        {p.isActive ? 'Pause' : 'Enable'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Configure Key & Quota Modal */}
      <AdminModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`Configure ${editing?.name || 'Voice Engine'}`}
        subtitle="Paste your provider key once — it is stored securely and never shown in plain text again."
      >
        <form onSubmit={handleSaveConfigure} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Display Name *</label>
              <input
                required
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Account Email</label>
              <input
                type="email"
                value={editForm.accountEmail}
                onChange={(e) => setEditForm({ ...editForm, accountEmail: e.target.value })}
                placeholder="karanmack5356@gmail.com"
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[#141311] mb-1">
              New Access Key (leave blank to keep existing {editing?.apiKeyMasked || 'key'})
            </label>
            <div className="relative">
              <input
                type={showEditKey ? 'text' : 'password'}
                value={editForm.apiKey}
                onChange={(e) => setEditForm({ ...editForm, apiKey: e.target.value })}
                placeholder="Paste provider secret key..."
                autoComplete="off"
                className="w-full px-3 pr-10 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA] font-mono"
              />
              <button
                type="button"
                aria-label={showEditKey ? 'Hide key' : 'Show key'}
                onClick={() => setShowEditKey((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#57534E] hover:text-[#141311] cursor-pointer"
              >
                {showEditKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Free Credit Cap (INR ₹)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={editForm.creditLimitInr}
                onChange={(e) => setEditForm({ ...editForm, creditLimitInr: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#141311] mb-1">
                Free Unit Cap ({editForm.unitType})
              </label>
              <input
                type="number"
                step="1"
                min="0"
                value={editForm.creditLimitUnits}
                onChange={(e) => setEditForm({ ...editForm, creditLimitUnits: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Primary Model(s)</label>
              <input
                value={editForm.modelsCsv}
                onChange={(e) => setEditForm({ ...editForm, modelsCsv: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Est. Rate (₹ / unit)</label>
              <input
                type="number"
                step="0.001"
                min="0"
                value={editForm.estimatedCostPerUnit}
                onChange={(e) => setEditForm({ ...editForm, estimatedCostPerUnit: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 p-3 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA] cursor-pointer">
            <input
              type="checkbox"
              checked={editForm.autoFailover}
              onChange={(e) => setEditForm({ ...editForm, autoFailover: e.target.checked })}
              className="rounded accent-[#D94E28]"
            />
            <span className="font-semibold text-[#141311]">
              Automatically fail over to next engine if quota reaches 100% or errors occur
            </span>
          </label>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#EFECE6]">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-4 py-2 rounded-xl border border-[#E6E2DA] bg-white font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#D94E28] hover:bg-[#C04220] text-white font-semibold cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Configuration'}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* Register New Engine Modal */}
      <AdminModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add Voice AI Engine"
        subtitle="Add a new Speech, Reasoning, or Voice Synthesis engine and switch to it anytime."
      >
        <form onSubmit={handleCreate} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Display Name *</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Google Gemini 2.5 Flash"
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Category *</label>
              <select
                value={form.category}
                onChange={(e) => {
                  const cat = e.target.value as 'STT' | 'LLM' | 'TTS';
                  setForm({
                    ...form,
                    category: cat,
                    unitType: cat === 'STT' ? 'minutes' : cat === 'LLM' ? 'tokens' : 'characters'
                  });
                }}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              >
                <option value="STT">Speech-to-Text (STT)</option>
                <option value="LLM">Reasoning Model (LLM)</option>
                <option value="TTS">Voice Output (TTS)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Adapter Identifier *</label>
              <input
                required
                value={form.adapterId}
                onChange={(e) => setForm({ ...form, adapterId: e.target.value })}
                placeholder="e.g. gemini_flash"
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Account Email</label>
              <input
                type="email"
                value={form.accountEmail}
                onChange={(e) => setForm({ ...form, accountEmail: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[#141311] mb-1">Access Key (Optional)</label>
            <div className="relative">
              <input
                type={showCreateKey ? 'text' : 'password'}
                value={form.apiKey}
                onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
                placeholder="Paste provider secret key..."
                autoComplete="off"
                className="w-full px-3 pr-10 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA] font-mono"
              />
              <button
                type="button"
                aria-label={showCreateKey ? 'Hide key' : 'Show key'}
                onClick={() => setShowCreateKey((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#57534E] hover:text-[#141311] cursor-pointer"
              >
                {showCreateKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[#141311] mb-1">Endpoint URL</label>
            <input
              value={form.endpointUrl}
              onChange={(e) => setForm({ ...form, endpointUrl: e.target.value })}
              placeholder="https://api.provider.com/v1"
              className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Free Credit Limit (₹)</label>
              <input
                type="number"
                value={form.creditLimitInr}
                onChange={(e) => setForm({ ...form, creditLimitInr: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Models (comma separated)</label>
              <input
                value={form.modelsCsv}
                onChange={(e) => setForm({ ...form, modelsCsv: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#EFECE6]">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#E6E2DA] bg-white font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#D94E28] hover:bg-[#C04220] text-white font-semibold cursor-pointer"
            >
              {saving ? 'Adding...' : 'Add Engine'}
            </button>
          </div>
        </form>
      </AdminModal>
    </AdminLayout>
  );
}
