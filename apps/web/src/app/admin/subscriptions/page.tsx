'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Repeat, Plus, Search, RefreshCw, Edit3 } from 'lucide-react';
import { AdminLayout } from '../../../components/admin/AdminLayout';
import {
  AdminAlert,
  AdminEmptyState,
  AdminModal,
  AdminPaginationBar,
  AdminTableSkeleton,
  StatusBadge,
  formatInr,
  formatShortDate
} from '../../../components/admin/AdminPrimitives';
import {
  adminApi,
  AdminOrganizationItem,
  AdminPlanItem,
  AdminSubscriptionItem
} from '../../../services/admin';

export default function AdminSubscriptionsPage() {
  const [subs, setSubs] = useState<AdminSubscriptionItem[]>([]);
  const [orgs, setOrgs] = useState<AdminOrganizationItem[]>([]);
  const [plans, setPlans] = useState<AdminPlanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  // Assign new subscription modal
  const [assignOpen, setAssignOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [assignForm, setAssignForm] = useState({
    organizationId: '',
    planId: '',
    billingCycle: 'MONTHLY' as 'MONTHLY' | 'YEARLY',
    status: 'ACTIVE' as 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELLED'
  });

  // Edit modal
  const [editSub, setEditSub] = useState<AdminSubscriptionItem | null>(null);
  const [editForm, setEditForm] = useState({
    planId: '',
    billingCycle: 'MONTHLY' as 'MONTHLY' | 'YEARLY',
    status: 'ACTIVE' as 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELLED',
    autoRenew: true
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [subRes, orgRes, planRes] = await Promise.all([
        adminApi.listSubscriptions({ search: search.trim() || undefined, status: statusFilter, page, limit: 15 }),
        adminApi.listOrganizations({ limit: 100 }),
        adminApi.listPlans()
      ]);
      setSubs(subRes.data || []);
      setPagination({
        total: subRes.pagination?.total ?? 0,
        totalPages: subRes.pagination?.totalPages ?? 1
      });
      setOrgs(orgRes.data || []);
      setPlans(planRes || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load subscriptions.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, page]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      await adminApi.assignSubscription(assignForm);
      setAssignOpen(false);
      setNotice({ type: 'success', text: 'Subscription assigned and workspace plan synced immediately.' });
      await loadData();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not assign subscription.' });
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (s: AdminSubscriptionItem) => {
    setEditSub(s);
    setEditForm({
      planId: s.planId,
      billingCycle: s.billingCycle,
      status: s.status,
      autoRenew: s.autoRenew
    });
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editSub) return;
    setSaving(true);
    setNotice(null);
    try {
      await adminApi.updateSubscription(editSub.id, editForm);
      setEditSub(null);
      setNotice({ type: 'success', text: 'Subscription updated and synced to customer workspace.' });
      await loadData();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Update failed.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout
      title="Subscriptions"
      subtitle="Assign plans, switch billing cycles, and control renewal status for every customer workspace."
    >
      <div className="space-y-5 pb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search workspace or plan..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-[#E6E2DA] text-xs text-[#141311] focus:outline-none focus:border-[#D94E28]"
              />
            </div>

            <div className="inline-flex flex-wrap rounded-xl bg-white border border-[#E6E2DA] p-1 text-xs">
              {['ALL', 'ACTIVE', 'TRIAL', 'PAST_DUE', 'SUSPENDED', 'CANCELLED'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setStatusFilter(st);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                    statusFilter === st ? 'bg-[#141311] text-white' : 'text-[#57534E] hover:text-[#141311]'
                  }`}
                >
                  {st === 'ALL' ? 'All' : st.replace(/_/g, ' ')}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadData}
              className="p-2 rounded-xl bg-white border border-[#E6E2DA] hover:bg-[#FAF8F5] cursor-pointer"
              aria-label="Refresh subscriptions"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setAssignOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D94E28] hover:bg-[#C04220] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Assign Subscription
            </button>
          </div>
        </div>

        {notice && <AdminAlert type={notice.type} message={notice.text} onDismiss={() => setNotice(null)} />}
        {error && <AdminAlert type="error" message={error} onRetry={loadData} />}

        {loading ? (
          <AdminTableSkeleton rows={5} cols={6} />
        ) : subs.length === 0 ? (
          <AdminEmptyState
            title="No subscriptions recorded"
            description="Assign a commercial plan to any customer organization to track quota allowances and renewals."
          />
        ) : (
          <div className="bg-white rounded-2xl border border-[#E6E2DA] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-[#FAF8F5] text-[#57534E] border-b border-[#EFECE6]">
                    <th className="py-3.5 px-5 font-semibold">Workspace</th>
                    <th className="py-3.5 px-4 font-semibold">Plan</th>
                    <th className="py-3.5 px-4 font-semibold">Cycle</th>
                    <th className="py-3.5 px-4 font-semibold">Renewal Date</th>
                    <th className="py-3.5 px-4 font-semibold">Status</th>
                    <th className="py-3.5 px-5 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE6]">
                  {subs.map((s) => (
                    <tr key={s.id} className="hover:bg-[#FAF8F5] transition-colors">
                      <td className="py-3.5 px-5">
                        <p className="font-bold text-[#141311]">{s.organization?.name || 'Workspace'}</p>
                        <p className="text-[11px] text-[#6B655D]">{s.organization?.businessEmail}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[#141311]">{s.plan?.name}</p>
                        <p className="text-[11px] text-[#6B655D]">
                          {s.plan?.monthlyPriceInr ? `${formatInr(s.plan.monthlyPriceInr)}/mo` : 'Custom'} ·{' '}
                          {s.plan?.callMinutesIncluded?.toLocaleString('en-IN') || 0} mins
                        </p>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-[#141311]">{s.billingCycle}</td>
                      <td className="py-3.5 px-4 text-[#57534E]">
                        {formatShortDate(s.currentPeriodEnd)}
                        <span className="block text-[10px] text-[#7A736A]">
                          {s.autoRenew ? 'Auto-renew on' : 'Auto-renew off'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={s.status} />
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => openEdit(s)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-[#EFECE6] border border-[#E6E2DA] text-[#141311] font-semibold cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          Modify
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <AdminPaginationBar
              page={page}
              totalPages={pagination.totalPages}
              total={pagination.total}
              onPageChange={setPage}
            />
          </div>
        )}
      </div>

      {/* Assign Modal */}
      <AdminModal
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        title="Assign Subscription Plan"
        subtitle="Creates or upgrades the workspace subscription and updates customer quota immediately."
      >
        <form onSubmit={handleAssign} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-[#141311] mb-1">Workspace *</label>
            <select
              required
              value={assignForm.organizationId}
              onChange={(e) => setAssignForm({ ...assignForm, organizationId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
            >
              <option value="">Select organization...</option>
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-[#141311] mb-1">Commercial Plan *</label>
            <select
              required
              value={assignForm.planId}
              onChange={(e) => setAssignForm({ ...assignForm, planId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
            >
              <option value="">Select plan...</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.monthlyPriceInr > 0 ? `${formatInr(p.monthlyPriceInr)}/mo` : 'Custom'})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Billing Cycle</label>
              <select
                value={assignForm.billingCycle}
                onChange={(e) => setAssignForm({ ...assignForm, billingCycle: e.target.value as any })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              >
                <option value="MONTHLY">Monthly</option>
                <option value="YEARLY">Yearly</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Initial Status</label>
              <select
                value={assignForm.status}
                onChange={(e) => setAssignForm({ ...assignForm, status: e.target.value as any })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              >
                <option value="ACTIVE">Active</option>
                <option value="TRIAL">Trial</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#EFECE6]">
            <button
              type="button"
              onClick={() => setAssignOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#E6E2DA] bg-white font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#D94E28] hover:bg-[#C04220] text-white font-semibold cursor-pointer"
            >
              {saving ? 'Assigning...' : 'Assign Plan'}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* Edit Modal */}
      <AdminModal
        open={Boolean(editSub)}
        onClose={() => setEditSub(null)}
        title={`Update Subscription — ${editSub?.organization?.name || ''}`}
      >
        <form onSubmit={handleUpdate} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-[#141311] mb-1">Plan</label>
            <select
              value={editForm.planId}
              onChange={(e) => setEditForm({ ...editForm, planId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Billing Cycle</label>
              <select
                value={editForm.billingCycle}
                onChange={(e) => setEditForm({ ...editForm, billingCycle: e.target.value as any })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              >
                <option value="MONTHLY">Monthly</option>
                <option value="YEARLY">Yearly</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Status</label>
              <select
                value={editForm.status}
                onChange={(e) => setEditForm({ ...editForm, status: e.target.value as any })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              >
                <option value="ACTIVE">Active</option>
                <option value="TRIAL">Trial</option>
                <option value="PAST_DUE">Past Due</option>
                <option value="SUSPENDED">Suspended</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>
          </div>
          <label className="inline-flex items-center gap-2 font-semibold text-[#141311] cursor-pointer">
            <input
              type="checkbox"
              checked={editForm.autoRenew}
              onChange={(e) => setEditForm({ ...editForm, autoRenew: e.target.checked })}
              className="accent-[#D94E28]"
            />
            Auto-renew at period end
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#EFECE6]">
            <button
              type="button"
              onClick={() => setEditSub(null)}
              className="px-4 py-2 rounded-xl border border-[#E6E2DA] bg-white font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#D94E28] hover:bg-[#C04220] text-white font-semibold cursor-pointer"
            >
              {saving ? 'Updating...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </AdminModal>
    </AdminLayout>
  );
}
