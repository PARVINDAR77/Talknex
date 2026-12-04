'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  IndianRupee,
  TrendingUp,
  Repeat,
  Wallet,
  Search,
  RefreshCw,
  RotateCcw,
  Plus
} from 'lucide-react';
import { AdminLayout } from '../../../components/admin/AdminLayout';
import { AdminKpiCard } from '../../../components/admin/AdminKpiCard';
import {
  AdminAlert,
  AdminEmptyState,
  AdminModal,
  AdminPaginationBar,
  AdminTableSkeleton,
  StatusBadge,
  formatDateTime,
  formatInr
} from '../../../components/admin/AdminPrimitives';
import {
  adminApi,
  AdminBillingMetrics,
  AdminOrganizationItem,
  AdminTransactionItem
} from '../../../services/admin';

function BillingContent() {
  const searchParams = useSearchParams();
  const [metrics, setMetrics] = useState<AdminBillingMetrics | null>(null);
  const [transactions, setTransactions] = useState<AdminTransactionItem[]>([]);
  const [orgs, setOrgs] = useState<AdminOrganizationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  // Wallet Adjustment Modal
  const [adjustOpen, setAdjustOpen] = useState(searchParams.get('adjust') === '1');
  const [saving, setSaving] = useState(false);
  const [adjustForm, setAdjustForm] = useState({
    organizationId: '',
    direction: 'CREDIT' as 'CREDIT' | 'DEBIT',
    amountInr: '1000',
    entryType: 'MANUAL_ADJUSTMENT' as 'MANUAL_ADJUSTMENT' | 'TOPUP_CREDIT' | 'REFUND_CREDIT' | 'SUBSCRIPTION_CREDIT',
    description: ''
  });

  // Refund Confirm Modal
  const [refundTarget, setRefundTarget] = useState<AdminTransactionItem | null>(null);
  const [refundReason, setRefundReason] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [mRes, txRes, orgRes] = await Promise.all([
        adminApi.getBillingMetrics(),
        adminApi.listTransactions({ search: search.trim() || undefined, status: statusFilter, page, limit: 15 }),
        adminApi.listOrganizations({ limit: 100 })
      ]);
      setMetrics(mRes);
      setTransactions(txRes.data || []);
      setPagination({
        total: txRes.pagination?.total ?? 0,
        totalPages: txRes.pagination?.totalPages ?? 1
      });
      setOrgs(orgRes.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load billing ledger.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, page]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    const inr = Number(adjustForm.amountInr);
    if (!adjustForm.organizationId || !Number.isFinite(inr) || inr <= 0) {
      setNotice({ type: 'error', text: 'Select a workspace and enter a positive INR amount.' });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const paise = Math.round(inr * 100);
      const signed = adjustForm.direction === 'DEBIT' ? `-${paise}` : `${paise}`;
      await adminApi.adjustOrganizationWallet({
        organizationId: adjustForm.organizationId,
        deltaPaise: signed,
        entryType: adjustForm.entryType,
        idempotencyKey: `admin-bill-${adjustForm.organizationId.slice(0, 8)}-${Date.now()}`,
        description:
          adjustForm.description.trim() ||
          `${adjustForm.direction === 'CREDIT' ? 'Manual wallet credit' : 'Manual wallet debit'} (${formatInr(inr)})`
      });
      setAdjustOpen(false);
      setAdjustForm({ ...adjustForm, description: '' });
      setNotice({
        type: 'success',
        text: `Audited wallet ${adjustForm.direction === 'CREDIT' ? 'credit' : 'debit'} of ${formatInr(inr)} posted.`
      });
      await loadData();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Adjustment failed.' });
    } finally {
      setSaving(false);
    }
  };

  const handleRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTarget) return;
    setSaving(true);
    setNotice(null);
    try {
      await adminApi.refundTransaction(refundTarget.id, refundReason.trim() || 'Admin approved refund');
      setRefundTarget(null);
      setRefundReason('');
      setNotice({ type: 'success', text: `Refund processed for ${refundTarget.referenceId}.` });
      await loadData();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Refund failed.' });
    } finally {
      setSaving(false);
    }
  };

  const txAmountInr = (t: AdminTransactionItem) =>
    typeof t.amountInr === 'number' ? t.amountInr : Number(t.amountPaise || 0) / 100;

  return (
    <AdminLayout
      title="Billing & Wallets"
      subtitle="Track settled invoices, recurring revenue, refunds, and execute audited customer wallet adjustments."
    >
      <div className="space-y-6 pb-8">
        {/* 4 Revenue KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <AdminKpiCard
            title="Settled Revenue"
            value={loading ? '—' : formatInr(metrics?.totalRevenueInr ?? 0)}
            subtitle="All paid invoices & top-ups"
            icon={IndianRupee}
            accent="emerald"
          />
          <AdminKpiCard
            title="Monthly Recurring (MRR)"
            value={loading ? '—' : formatInr(metrics?.mrrInr ?? 0)}
            subtitle="Active subscription run-rate"
            icon={TrendingUp}
            accent="terracotta"
          />
          <AdminKpiCard
            title="Annual Run-Rate (ARR)"
            value={loading ? '—' : formatInr(metrics?.arrInr ?? 0)}
            subtitle="Projected 12-month recurring"
            icon={Wallet}
            accent="charcoal"
          />
          <AdminKpiCard
            title="Active Subscriptions"
            value={loading ? '—' : metrics?.activeSubscriptionsCount ?? 0}
            subtitle="Paying & trial workspaces"
            icon={Repeat}
            href="/admin/subscriptions"
            accent="charcoal"
          />
        </div>

        {/* Toolbar */}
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
                placeholder="Search reference ID, workspace, or note..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-[#E6E2DA] text-xs text-[#141311] focus:outline-none focus:border-[#D94E28]"
              />
            </div>

            <div className="inline-flex rounded-xl bg-white border border-[#E6E2DA] p-1 text-xs">
              {['ALL', 'SUCCESS', 'PENDING', 'REFUNDED', 'FAILED'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setStatusFilter(st);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                    statusFilter === st ? 'bg-[#141311] text-white' : 'text-[#57534E] hover:text-[#141311]'
                  }`}
                >
                  {st === 'ALL' ? 'All' : st}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadData}
              className="p-2 rounded-xl bg-white border border-[#E6E2DA] hover:bg-[#FAF8F5] cursor-pointer"
              aria-label="Refresh billing"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setAdjustOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D94E28] hover:bg-[#C04220] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Adjust Wallet Balance
            </button>
          </div>
        </div>

        {notice && <AdminAlert type={notice.type} message={notice.text} onDismiss={() => setNotice(null)} />}
        {error && <AdminAlert type="error" message={error} onRetry={loadData} />}

        {/* Transactions Table */}
        {loading ? (
          <AdminTableSkeleton rows={6} cols={6} />
        ) : transactions.length === 0 ? (
          <AdminEmptyState
            title="No financial transactions yet"
            description="Customer wallet recharges, subscription invoices, and admin wallet adjustments will appear here automatically."
          />
        ) : (
          <div className="bg-white rounded-2xl border border-[#E6E2DA] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-[#FAF8F5] text-[#57534E] border-b border-[#EFECE6]">
                    <th className="py-3.5 px-5 font-semibold">Reference & Note</th>
                    <th className="py-3.5 px-4 font-semibold">Workspace</th>
                    <th className="py-3.5 px-4 font-semibold">Type & Method</th>
                    <th className="py-3.5 px-4 font-semibold text-right">Amount</th>
                    <th className="py-3.5 px-4 font-semibold">Status</th>
                    <th className="py-3.5 px-5 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE6]">
                  {transactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-[#FAF8F5]">
                      <td className="py-3.5 px-5">
                        <p className="font-bold text-[#141311] font-mono text-[11px]">{tx.referenceId}</p>
                        <p className="text-[11px] text-[#6B655D] mt-0.5 truncate max-w-xs">
                          {tx.description || '—'} · {formatDateTime(tx.createdAt)}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-[#141311]">
                        {tx.organization?.name || 'Workspace'}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-[#141311]">{tx.type.replace(/_/g, ' ')}</p>
                        <p className="text-[11px] text-[#6B655D]">{tx.paymentMethod}</p>
                      </td>
                      <td className="py-3.5 px-4 text-right font-bold text-[#141311] tabular-nums">
                        {formatInr(txAmountInr(tx))}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={tx.status} />
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        {tx.status === 'SUCCESS' ? (
                          <button
                            type="button"
                            onClick={() => setRefundTarget(tx)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E6E2DA] bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-[#141311] font-semibold cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Refund
                          </button>
                        ) : (
                          <span className="text-[#A8A29E]">—</span>
                        )}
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

      {/* Adjust Wallet Modal */}
      <AdminModal
        open={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        title="Manual Wallet Adjustment"
        subtitle="Posts a balanced double-entry journal directly to the customer organization wallet."
      >
        <form onSubmit={handleAdjust} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-[#141311] mb-1">Workspace *</label>
            <select
              required
              value={adjustForm.organizationId}
              onChange={(e) => setAdjustForm({ ...adjustForm, organizationId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
            >
              <option value="">Select workspace...</option>
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} (Current: {formatInr(o.walletBalanceInr)})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Operation</label>
              <select
                value={adjustForm.direction}
                onChange={(e) => setAdjustForm({ ...adjustForm, direction: e.target.value as any })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              >
                <option value="CREDIT">+ Credit Balance</option>
                <option value="DEBIT">- Debit Balance</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Amount (₹) *</label>
              <input
                type="number"
                required
                min="1"
                step="1"
                value={adjustForm.amountInr}
                onChange={(e) => setAdjustForm({ ...adjustForm, amountInr: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold text-[#141311] mb-1">Ledger Category</label>
            <select
              value={adjustForm.entryType}
              onChange={(e) => setAdjustForm({ ...adjustForm, entryType: e.target.value as any })}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
            >
              <option value="MANUAL_ADJUSTMENT">Manual Adjustment</option>
              <option value="TOPUP_CREDIT">Offline Bank / Wire Top-Up</option>
              <option value="REFUND_CREDIT">Service Credit / Refund</option>
              <option value="SUBSCRIPTION_CREDIT">Plan Bonus Credit</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-[#141311] mb-1">Audit Description *</label>
            <input
              required
              minLength={3}
              value={adjustForm.description}
              onChange={(e) => setAdjustForm({ ...adjustForm, description: e.target.value })}
              placeholder="e.g. NEFT UTR#8819201 verified by finance team"
              className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#EFECE6]">
            <button
              type="button"
              onClick={() => setAdjustOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#E6E2DA] bg-white font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#D94E28] hover:bg-[#C04220] text-white font-semibold disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Posting...' : 'Post Adjustment'}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* Refund Confirm Modal */}
      <AdminModal
        open={Boolean(refundTarget)}
        onClose={() => setRefundTarget(null)}
        title="Confirm Transaction Refund"
        subtitle={refundTarget ? `${refundTarget.referenceId} · ${formatInr(txAmountInr(refundTarget))}` : ''}
      >
        <form onSubmit={handleRefund} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-[#141311] mb-1">Refund Reason *</label>
            <input
              required
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              placeholder="e.g. Duplicate payment confirmed by billing desk"
              className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRefundTarget(null)}
              className="px-4 py-2 rounded-xl border border-[#E6E2DA] bg-white font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
            >
              {saving ? 'Refunding...' : 'Authorize Refund'}
            </button>
          </div>
        </form>
      </AdminModal>
    </AdminLayout>
  );
}

export default function AdminBillingPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FAF8F5]" />}>
      <BillingContent />
    </Suspense>
  );
}
