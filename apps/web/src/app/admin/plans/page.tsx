'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Layers, Edit3, RefreshCw, Star, Users } from 'lucide-react';
import { AdminLayout } from '../../../components/admin/AdminLayout';
import {
  AdminAlert,
  AdminEmptyState,
  AdminModal,
  AdminTableSkeleton,
  StatusBadge,
  formatInr
} from '../../../components/admin/AdminPrimitives';
import { adminApi, AdminPlanItem } from '../../../services/admin';

export default function AdminPlansPage() {
  const [plans, setPlans] = useState<AdminPlanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [editing, setEditing] = useState<AdminPlanItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    tagline: '',
    monthlyPriceInr: 0,
    yearlyPriceInr: 0,
    callMinutesIncluded: 0,
    voiceAgentsLimit: 0,
    isPopular: false,
    isActive: true
  });

  const loadPlans = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listPlans();
      setPlans(res || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load pricing plans.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  const openEdit = (p: AdminPlanItem) => {
    setEditing(p);
    setForm({
      name: p.name,
      tagline: p.tagline,
      monthlyPriceInr: p.monthlyPriceInr,
      yearlyPriceInr: p.yearlyPriceInr,
      callMinutesIncluded: p.callMinutesIncluded,
      voiceAgentsLimit: p.voiceAgentsLimit,
      isPopular: p.isPopular,
      isActive: p.isActive
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setNotice(null);
    try {
      await adminApi.updatePlan(editing.id, form);
      setEditing(null);
      setNotice({
        type: 'success',
        text: `Updated ${form.name} tier. Live website pricing and workspace quotas now reflect these limits.`
      });
      await loadPlans();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not update plan.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout
      title="Plans & Pricing"
      subtitle="Control commercial tiers, included calling minutes, and active voice agent limits synced to the public website."
    >
      <div className="space-y-5 pb-8">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#141311]">Commercial Pricing Tiers</h2>
            <p className="text-xs text-[#57534E]">
              Edits save directly to the database and sync with both public pricing cards and customer quotas.
            </p>
          </div>
          <button
            type="button"
            onClick={loadPlans}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E6E2DA] hover:bg-[#FAF8F5] text-xs font-semibold text-[#141311] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {notice && <AdminAlert type={notice.type} message={notice.text} onDismiss={() => setNotice(null)} />}
        {error && <AdminAlert type="error" message={error} onRetry={loadPlans} />}

        {loading ? (
          <AdminTableSkeleton rows={4} cols={4} />
        ) : plans.length === 0 ? (
          <AdminEmptyState
            title="No pricing tiers configured"
            description="Run base seed to initialize commercial plans."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {plans.map((plan) => (
              <div
                key={plan.id}
                className={`bg-white rounded-2xl border p-6 flex flex-col justify-between transition-all ${
                  plan.isPopular ? 'border-[#D94E28] shadow-sm' : 'border-[#E6E2DA]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-[#141311]">{plan.name}</h3>
                        {plan.isPopular && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FDF1EC] border border-[#F4C7B8] text-[10px] font-bold text-[#D94E28]">
                            <Star className="w-2.5 h-2.5 fill-current" />
                            Popular
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#6B655D] mt-1 leading-relaxed">{plan.tagline}</p>
                    </div>
                    <StatusBadge status={plan.isActive ? 'ACTIVE' : 'INACTIVE'} />
                  </div>

                  <div className="py-4 my-4 border-y border-[#EFECE6] flex items-baseline justify-between">
                    <div>
                      <p className="text-2xl font-bold text-[#141311] tabular-nums">
                        {plan.monthlyPriceInr > 0 ? formatInr(plan.monthlyPriceInr) : 'Custom'}
                        {plan.monthlyPriceInr > 0 && (
                          <span className="text-xs font-medium text-[#6B655D]"> /mo</span>
                        )}
                      </p>
                      {plan.yearlyPriceInr > 0 && (
                        <p className="text-[11px] text-[#6B655D] mt-0.5">
                          Yearly: {formatInr(plan.yearlyPriceInr)}/yr
                        </p>
                      )}
                    </div>
                    <div className="text-right text-xs text-[#57534E]">
                      <div className="inline-flex items-center gap-1 font-semibold text-[#141311]">
                        <Users className="w-3.5 h-3.5 text-[#D94E28]" />
                        {plan._count?.subscriptions ?? 0}
                      </div>
                      <p className="text-[10px]">Subscribers</p>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[#6B655D]">Included Voice Minutes</span>
                      <span className="font-bold text-[#141311] tabular-nums">
                        {plan.callMinutesIncluded > 0
                          ? `${plan.callMinutesIncluded.toLocaleString('en-IN')} mins/mo`
                          : 'Custom SLA'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#6B655D]">Active Voice Agents</span>
                      <span className="font-bold text-[#141311] tabular-nums">
                        {plan.voiceAgentsLimit > 0 ? `${plan.voiceAgentsLimit} agents` : 'Unlimited'}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openEdit(plan)}
                  className="mt-5 w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#FAF8F5] hover:bg-[#141311] text-[#141311] hover:text-white border border-[#E6E2DA] text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit Plan Terms
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <AdminModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`Edit ${editing?.name || ''} Tier`}
        subtitle="Changes apply immediately to public pricing and subscriber quota checks."
      >
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-[#141311] mb-1">Display Name</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#141311] mb-1">Tagline</label>
            <input
              required
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Monthly Price (₹)</label>
              <input
                type="number"
                min="0"
                value={form.monthlyPriceInr}
                onChange={(e) => setForm({ ...form, monthlyPriceInr: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Yearly Price (₹)</label>
              <input
                type="number"
                min="0"
                value={form.yearlyPriceInr}
                onChange={(e) => setForm({ ...form, yearlyPriceInr: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Included Minutes/mo</label>
              <input
                type="number"
                min="0"
                value={form.callMinutesIncluded}
                onChange={(e) => setForm({ ...form, callMinutesIncluded: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Voice Agents Limit</label>
              <input
                type="number"
                min="0"
                value={form.voiceAgentsLimit}
                onChange={(e) => setForm({ ...form, voiceAgentsLimit: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
            </div>
          </div>

          <div className="flex items-center gap-6 pt-1">
            <label className="inline-flex items-center gap-2 font-semibold text-[#141311] cursor-pointer">
              <input
                type="checkbox"
                checked={form.isPopular}
                onChange={(e) => setForm({ ...form, isPopular: e.target.checked })}
                className="accent-[#D94E28]"
              />
              Highlight as Popular
            </label>
            <label className="inline-flex items-center gap-2 font-semibold text-[#141311] cursor-pointer">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                className="accent-[#D94E28]"
              />
              Visible on Public Pricing
            </label>
          </div>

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
              className="px-5 py-2 rounded-xl bg-[#D94E28] hover:bg-[#C04220] text-white font-semibold disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Plan'}
            </button>
          </div>
        </form>
      </AdminModal>
    </AdminLayout>
  );
}
