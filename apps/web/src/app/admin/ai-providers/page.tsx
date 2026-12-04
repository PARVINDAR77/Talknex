'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Cpu, Plus, RefreshCw, Activity, Power } from 'lucide-react';
import { AdminLayout } from '../../../components/admin/AdminLayout';
import {
  AdminAlert,
  AdminEmptyState,
  AdminModal,
  AdminTableSkeleton,
  StatusBadge
} from '../../../components/admin/AdminPrimitives';
import { adminApi, AdminAiProviderItem } from '../../../services/admin';

export default function AdminAiProvidersPage() {
  const [providers, setProviders] = useState<AdminAiProviderItem[]>([]);
  const [category, setCategory] = useState<'ALL' | 'STT' | 'LLM' | 'TTS'>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    category: 'TTS' as 'STT' | 'LLM' | 'TTS',
    adapterId: '',
    endpointUrl: '',
    apiKeyMasked: 'env:CUSTOM_PROVIDER_KEY',
    modelsCsv: 'default-v1',
    languagesCsv: 'hi-IN, en-IN, gu-IN',
    priority: 5,
    estimatedCostPerUnit: 0.4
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

  const handleToggle = async (p: AdminAiProviderItem) => {
    try {
      await adminApi.updateAiProvider(p.id, { isActive: !p.isActive });
      setNotice({
        type: 'success',
        text: `${p.name} ${!p.isActive ? 'enabled' : 'disabled'}. Customer voice agent builder updated live.`
      });
      await loadProviders();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Update failed.' });
    }
  };

  const handlePriorityChange = async (p: AdminAiProviderItem, delta: number) => {
    const nextPriority = Math.max(1, (p.priority || 1) + delta);
    try {
      await adminApi.updateAiProvider(p.id, { priority: nextPriority });
      await loadProviders();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Priority update failed.' });
    }
  };

  const handleTest = async (p: AdminAiProviderItem) => {
    setTestingId(p.id);
    setNotice(null);
    try {
      const res = await adminApi.testAiProvider(p.id);
      setNotice({
        type: 'success',
        text: `${p.name} responded (${res.status}) in ${res.latencyMs}ms.`
      });
      await loadProviders();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Handshake check failed.' });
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
        apiKeyMasked: form.apiKeyMasked.trim() || 'env:PROVIDER_KEY',
        supportedModels: form.modelsCsv.split(',').map((s) => s.trim()).filter(Boolean),
        supportedLanguages: form.languagesCsv.split(',').map((s) => s.trim()).filter(Boolean),
        priority: Number(form.priority) || 5,
        estimatedCostPerUnit: Number(form.estimatedCostPerUnit) || 0
      });
      setCreateOpen(false);
      setNotice({ type: 'success', text: `Registered voice engine ${form.name}.` });
      await loadProviders();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not register provider.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout
      title="Voice AI Providers"
      subtitle="Control speech recognition, reasoning, and voice synthesis adapters available across all customer agents."
    >
      <div className="space-y-5 pb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-white border border-[#E6E2DA] p-1 text-xs">
            {[
              { key: 'ALL', label: 'All Engines' },
              { key: 'STT', label: 'Speech-to-Text' },
              { key: 'LLM', label: 'Reasoning' },
              { key: 'TTS', label: 'Voice Synthesis' }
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
            description="Register a speech recognition, reasoning, or voice synthesis engine to power customer agents."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {providers.map((p) => (
              <div
                key={p.id}
                className={`bg-white rounded-2xl border p-5 flex flex-col justify-between transition-all ${
                  p.isActive ? 'border-[#E6E2DA]' : 'border-[#E6E2DA] opacity-65'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-block px-2 py-0.5 rounded bg-[#FAF8F5] border border-[#E6E2DA] text-[10px] font-bold text-[#6B655D] mb-1.5">
                        {p.category} · Priority #{p.priority}
                      </span>
                      <h3 className="text-sm font-bold text-[#141311]">{p.name}</h3>
                      <p className="text-[11px] text-[#6B655D] font-mono mt-0.5">{p.adapterId}</p>
                    </div>
                    <StatusBadge status={p.isActive ? p.status : 'INACTIVE'} />
                  </div>

                  <div className="mt-4 pt-3 border-t border-[#EFECE6] grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <p className="text-[10px] text-[#6B655D]">Avg Latency</p>
                      <p className="font-bold text-[#141311] tabular-nums">{p.latencyMs} ms</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#6B655D]">Credential Ref</p>
                      <p className="font-mono text-[11px] text-[#141311] truncate">{p.apiKeyMasked}</p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1">
                    {(p.supportedLanguages || []).slice(0, 5).map((lang) => (
                      <span
                        key={lang}
                        className="px-2 py-0.5 rounded-md bg-[#FAF8F5] border border-[#EFECE6] text-[10px] font-medium text-[#57534E]"
                      >
                        {lang}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-[#EFECE6] flex items-center justify-between gap-2 text-xs">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handlePriorityChange(p, -1)}
                      className="px-2 py-1 rounded-lg border border-[#E6E2DA] bg-[#FAF8F5] hover:bg-[#EFECE6] font-bold cursor-pointer"
                      title="Raise priority"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePriorityChange(p, 1)}
                      className="px-2 py-1 rounded-lg border border-[#E6E2DA] bg-[#FAF8F5] hover:bg-[#EFECE6] font-bold cursor-pointer"
                      title="Lower priority"
                    >
                      ↓
                    </button>
                  </div>

                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={testingId === p.id}
                      onClick={() => handleTest(p)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-white hover:bg-[#FAF8F5] text-[#141311] font-semibold cursor-pointer"
                    >
                      <Activity className="w-3 h-3 text-[#D94E28]" />
                      {testingId === p.id ? 'Testing...' : 'Test'}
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
                      {p.isActive ? 'Disable' : 'Enable'}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <AdminModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Register Voice AI Engine"
        subtitle="New active engines become selectable immediately in the Customer Voice Agent Builder."
      >
        <form onSubmit={handleCreate} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Display Name *</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Sarvam Saaras v3"
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Category *</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as any })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              >
                <option value="STT">Speech-to-Text (STT)</option>
                <option value="LLM">Reasoning Model (LLM)</option>
                <option value="TTS">Voice Synthesis (TTS)</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Adapter Slug *</label>
              <input
                required
                value={form.adapterId}
                onChange={(e) => setForm({ ...form, adapterId: e.target.value })}
                placeholder="e.g. sarvam_v3"
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Environment Key Ref</label>
              <input
                value={form.apiKeyMasked}
                onChange={(e) => setForm({ ...form, apiKeyMasked: e.target.value })}
                placeholder="env:SARVAM_API_KEY"
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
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
              <label className="block font-semibold text-[#141311] mb-1">Models (comma separated)</label>
              <input
                value={form.modelsCsv}
                onChange={(e) => setForm({ ...form, modelsCsv: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Languages (comma separated)</label>
              <input
                value={form.languagesCsv}
                onChange={(e) => setForm({ ...form, languagesCsv: e.target.value })}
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
              {saving ? 'Registering...' : 'Register Engine'}
            </button>
          </div>
        </form>
      </AdminModal>
    </AdminLayout>
  );
}
