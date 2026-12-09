'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Building2,
  Plus,
  Search,
  RefreshCw,
  Eye,
  EyeOff,
  Wallet,
  Ban,
  CheckCircle2,
  Trash2,
  Users,
  Bot,
  PhoneCall,
  Megaphone
} from 'lucide-react';
import { AdminLayout } from '../../../components/admin/AdminLayout';
import {
  AdminAlert,
  AdminDrawer,
  AdminEmptyState,
  AdminModal,
  AdminPaginationBar,
  AdminTableSkeleton,
  StatusBadge,
  formatDateTime,
  formatInr,
  formatShortDate
} from '../../../components/admin/AdminPrimitives';
import {
  adminApi,
  AdminOrganizationDetail,
  AdminOrganizationItem,
  AdminPlanItem
} from '../../../services/admin';

function OrganizationsContent() {
  const searchParams = useSearchParams();
  const [orgs, setOrgs] = useState<AdminOrganizationItem[]>([]);
  const [plans, setPlans] = useState<AdminPlanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  // Create modal
  const [createOpen, setCreateOpen] = useState(searchParams.get('create') === '1');
  const [savingCreate, setSavingCreate] = useState(false);
  const [showOwnerPwd, setShowOwnerPwd] = useState(false);
  const [form, setForm] = useState({
    name: '',
    businessEmail: '',
    phone: '',
    industry: 'Real Estate',
    planId: '',
    walletBalanceInr: '5000',
    ownerName: '',
    ownerEmail: '',
    ownerPassword: ''
  });

  // 360° Detail Drawer
  const [selectedOrg, setSelectedOrg] = useState<AdminOrganizationDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Quick wallet adjust inside drawer
  const [adjustAmount, setAdjustAmount] = useState('1000');
  const [adjustDirection, setAdjustDirection] = useState<'CREDIT' | 'DEBIT'>('CREDIT');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjusting, setAdjusting] = useState(false);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<AdminOrganizationItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [orgRes, plansRes] = await Promise.all([
        adminApi.listOrganizations({ search: search.trim() || undefined, status: statusFilter, page, limit: 25 }),
        adminApi.listPlans()
      ]);
      setOrgs(orgRes.data || []);
      setPagination({
        total: orgRes.pagination?.total ?? 0,
        totalPages: orgRes.pagination?.totalPages ?? 1
      });
      setPlans(plansRes || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load organizations.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, page]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openOrgDetail = useCallback(async (id: string) => {
    setDrawerOpen(true);
    setLoadingDetail(true);
    setSelectedOrg(null);
    try {
      const detail = await adminApi.getOrganization(id);
      setSelectedOrg(detail);
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not load workspace details.' });
      setDrawerOpen(false);
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    const openId = searchParams.get('open');
    if (openId) {
      openOrgDetail(openId);
    }
  }, [searchParams, openOrgDetail]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCreate(true);
    setNotice(null);
    try {
      await adminApi.createOrganization({
        name: form.name.trim(),
        businessEmail: form.businessEmail.trim(),
        phone: form.phone.trim() || undefined,
        industry: form.industry.trim(),
        planId: form.planId || undefined,
        walletBalanceInr: Number(form.walletBalanceInr || 0),
        ownerName: form.ownerName.trim() || undefined,
        ownerEmail: form.ownerEmail.trim() || undefined,
        ownerPassword: form.ownerPassword || undefined
      });
      setCreateOpen(false);
      setForm({
        name: '',
        businessEmail: '',
        phone: '',
        industry: 'Real Estate',
        planId: '',
        walletBalanceInr: '5000',
        ownerName: '',
        ownerEmail: '',
        ownerPassword: ''
      });
      setNotice({ type: 'success', text: 'Customer workspace provisioned and ready.' });
      await loadData();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to create workspace.' });
    } finally {
      setSavingCreate(false);
    }
  };

  const handleToggleStatus = async (org: AdminOrganizationItem) => {
    const nextStatus = org.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    try {
      await adminApi.updateOrganizationStatus(org.id, nextStatus);
      setNotice({
        type: 'success',
        text: `${org.name} is now ${nextStatus === 'ACTIVE' ? 'Active' : 'Suspended'}.`
      });
      await loadData();
      if (selectedOrg?.id === org.id) {
        await openOrgDetail(org.id);
      }
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Status update failed.' });
    }
  };

  const handleWalletAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrg) return;
    const inr = Number(adjustAmount);
    if (!Number.isFinite(inr) || inr <= 0) {
      setNotice({ type: 'error', text: 'Enter a positive INR amount.' });
      return;
    }
    setAdjusting(true);
    try {
      const paise = Math.round(inr * 100);
      const signedPaise = adjustDirection === 'DEBIT' ? `-${paise}` : `${paise}`;
      await adminApi.adjustOrganizationWallet({
        organizationId: selectedOrg.id,
        deltaPaise: signedPaise,
        entryType: adjustDirection === 'CREDIT' ? 'TOPUP_CREDIT' : 'MANUAL_ADJUSTMENT',
        idempotencyKey: `admin-org-${selectedOrg.id.slice(0, 8)}-${Date.now()}`,
        description:
          adjustReason.trim() ||
          `${adjustDirection === 'CREDIT' ? 'Admin wallet credit' : 'Admin wallet deduction'} (${formatInr(inr)})`
      });
      setAdjustReason('');
      setNotice({
        type: 'success',
        text: `Wallet ${adjustDirection === 'CREDIT' ? 'credited' : 'debited'} by ${formatInr(inr)} for ${selectedOrg.name}.`
      });
      await Promise.all([loadData(), openOrgDetail(selectedOrg.id)]);
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Wallet adjustment failed.' });
    } finally {
      setAdjusting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminApi.deleteOrganization(deleteTarget.id);
      setNotice({ type: 'success', text: `Deleted workspace ${deleteTarget.name}.` });
      setDeleteTarget(null);
      if (selectedOrg?.id === deleteTarget.id) setDrawerOpen(false);
      await loadData();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Delete failed.' });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AdminLayout
      title="Organizations"
      subtitle="Provision customer workspaces, inspect usage, adjust wallets, and control workspace access."
    >
      <div className="space-y-5 pb-8">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search workspace name, email, or industry..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-[#E6E2DA] text-xs text-[#141311] placeholder:text-[#78716C] focus:outline-none focus:border-[#D94E28]"
              />
            </div>

            <div className="inline-flex rounded-xl bg-white border border-[#E6E2DA] p-1 text-xs">
              {['ALL', 'ACTIVE', 'SUSPENDED', 'PENDING'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setStatusFilter(st);
                    setPage(1);
                  }}
                  className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                    statusFilter === st ? 'bg-[#141311] text-white' : 'text-[#57534E] hover:text-[#141311]'
                  }`}
                >
                  {st === 'ALL' ? 'All' : st.charAt(0) + st.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadData}
              className="p-2 rounded-xl bg-white border border-[#E6E2DA] hover:bg-[#FAF8F5] text-[#141311] cursor-pointer"
              aria-label="Refresh organizations"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D94E28] hover:bg-[#C04220] text-white text-xs font-semibold shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New Organization
            </button>
          </div>
        </div>

        {notice && (
          <AdminAlert type={notice.type} message={notice.text} onDismiss={() => setNotice(null)} />
        )}
        {error && <AdminAlert type="error" message={error} onRetry={loadData} />}

        {/* Table */}
        {loading ? (
          <AdminTableSkeleton rows={5} cols={6} />
        ) : orgs.length === 0 ? (
          <AdminEmptyState
            title="No customer organizations found"
            description="Provision a workspace with an owner login, subscription plan, and starting wallet balance."
            action={
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D94E28] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create First Organization
              </button>
            }
          />
        ) : (
          <div className="bg-white rounded-2xl border border-[#E6E2DA] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-[#FAF8F5] text-[#57534E] border-b border-[#EFECE6]">
                    <th className="py-3.5 px-5 font-semibold">Organization</th>
                    <th className="py-3.5 px-4 font-semibold">Plan</th>
                    <th className="py-3.5 px-4 font-semibold text-right">Wallet Balance</th>
                    <th className="py-3.5 px-4 font-semibold text-right">Usage</th>
                    <th className="py-3.5 px-4 font-semibold">Status</th>
                    <th className="py-3.5 px-5 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE6]">
                  {orgs.map((org) => (
                    <tr key={org.id} className="hover:bg-[#FAF8F5] transition-colors">
                      <td className="py-3.5 px-5">
                        <button
                          type="button"
                          onClick={() => openOrgDetail(org.id)}
                          className="text-left group cursor-pointer"
                        >
                          <p className="font-bold text-[#141311] group-hover:text-[#D94E28] transition-colors">
                            {org.name}
                          </p>
                          <p className="text-[11px] text-[#6B655D]">
                            {org.ownerEmail || org.businessEmail} · {org.industry}
                          </p>
                          {org.primaryAgentName && (
                            <p className="text-[10px] text-[#78716C] mt-0.5 truncate max-w-xs">
                              Agent: {org.primaryAgentName}
                            </p>
                          )}
                        </button>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="px-2.5 py-1 rounded-lg bg-[#FAF8F5] border border-[#E6E2DA] font-semibold text-[#141311]">
                          {org.planName || 'Unassigned'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-bold text-[#141311] tabular-nums">
                        {formatInr(org.walletBalanceInr)}
                      </td>
                      <td className="py-3.5 px-4 text-right text-[#57534E] tabular-nums">
                        {org.agentsCount ?? 0} agents · {org.callsCount ?? org.calls30d ?? 0} calls · {org.leadsCount ?? 0} leads
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={org.status} />
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openOrgDetail(org.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-[#EFECE6] border border-[#E6E2DA] text-[#141311] font-semibold cursor-pointer"
                          >
                            Inspect
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(org)}
                            title={org.status === 'ACTIVE' ? 'Suspend workspace' : 'Activate workspace'}
                            className="p-1.5 rounded-lg border border-[#E6E2DA] hover:bg-[#FAF8F5] text-[#57534E] hover:text-[#141311] cursor-pointer"
                          >
                            {org.status === 'ACTIVE' ? (
                              <Ban className="w-3.5 h-3.5 text-amber-600" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(org)}
                            title="Delete workspace"
                            className="p-1.5 rounded-lg border border-[#E6E2DA] hover:bg-rose-50 text-[#57534E] hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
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

      {/* Create Organization Modal */}
      <AdminModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Provision Customer Workspace"
        subtitle="Create a new tenant organization with optional initial owner login, plan, and starting credits."
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleCreate} autoComplete="off" className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Organization Name *</label>
              <input
                name="talknex_admin_org_name"
                autoComplete="off"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Horizon Realty Pvt Ltd"
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA] text-[#141311] focus:outline-none focus:bg-white focus:border-[#D94E28]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Business Email *</label>
              <input
                name="talknex_admin_org_business_email"
                autoComplete="off"
                required
                type="email"
                value={form.businessEmail}
                onChange={(e) => setForm({ ...form, businessEmail: e.target.value })}
                placeholder="contact@company.in"
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA] text-[#141311] focus:outline-none focus:bg-white focus:border-[#D94E28]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Industry *</label>
              <input
                name="talknex_admin_org_industry"
                autoComplete="off"
                required
                value={form.industry}
                onChange={(e) => setForm({ ...form, industry: e.target.value })}
                placeholder="Real Estate, Healthcare, D2C..."
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA] text-[#141311] focus:outline-none focus:bg-white focus:border-[#D94E28]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Phone</label>
              <input
                name="talknex_admin_org_phone"
                autoComplete="off"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 98200 11223"
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA] text-[#141311] focus:outline-none focus:bg-white focus:border-[#D94E28]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Subscription Plan</label>
              <select
                value={form.planId}
                onChange={(e) => setForm({ ...form, planId: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA] text-[#141311] focus:outline-none focus:bg-white focus:border-[#D94E28]"
              >
                <option value="">Default (Growth)</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.monthlyPriceInr > 0 ? `${formatInr(p.monthlyPriceInr)}/mo` : 'Custom'})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Starting Wallet Credit (₹)</label>
              <input
                type="number"
                min="0"
                step="100"
                value={form.walletBalanceInr}
                onChange={(e) => setForm({ ...form, walletBalanceInr: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA] text-[#141311] focus:outline-none focus:bg-white focus:border-[#D94E28]"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-[#EFECE6]">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#6B655D] mb-2.5">
              Optional: Create Workspace Owner Login Immediately
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                name="talknex_admin_org_owner_name"
                autoComplete="off"
                value={form.ownerName}
                onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                placeholder="Owner Full Name"
                className="px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA] text-[#141311] focus:outline-none focus:bg-white focus:border-[#D94E28]"
              />
              <input
                name="talknex_admin_org_owner_email"
                autoComplete="off"
                type="email"
                value={form.ownerEmail}
                onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })}
                placeholder="owner@company.in"
                className="px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA] text-[#141311] focus:outline-none focus:bg-white focus:border-[#D94E28]"
              />
              <div className="relative">
                <input
                  name="talknex_admin_org_owner_password"
                  type={showOwnerPwd ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={form.ownerPassword}
                  onChange={(e) => setForm({ ...form, ownerPassword: e.target.value })}
                  placeholder="Initial password"
                  className="w-full pl-3 pr-9 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA] text-[#141311] focus:outline-none focus:bg-white focus:border-[#D94E28]"
                />
                <button
                  type="button"
                  onClick={() => setShowOwnerPwd((p) => !p)}
                  aria-label={showOwnerPwd ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B655D] cursor-pointer"
                >
                  {showOwnerPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#EFECE6]">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#E6E2DA] bg-white text-[#141311] font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingCreate}
              className="px-5 py-2 rounded-xl bg-[#D94E28] hover:bg-[#C04220] text-white font-semibold disabled:opacity-50 cursor-pointer"
            >
              {savingCreate ? 'Provisioning...' : 'Create Workspace'}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* 360° Organization Detail Slide-Over Drawer */}
      <AdminDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={selectedOrg?.name || 'Loading workspace...'}
        subtitle={selectedOrg ? `${selectedOrg.businessEmail} · ${selectedOrg.industry}` : ''}
      >
        {loadingDetail || !selectedOrg ? (
          <div className="py-12 text-center text-xs text-[#6B655D]">Loading live workspace data...</div>
        ) : (
          <div className="space-y-6 text-xs">
            {/* Summary Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#EFECE6]">
                <p className="text-[10px] font-semibold uppercase text-[#6B655D]">Wallet</p>
                <p className="text-base font-bold text-[#141311] mt-1 tabular-nums">
                  {formatInr(selectedOrg.walletBalanceInr)}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#EFECE6]">
                <p className="text-[10px] font-semibold uppercase text-[#6B655D]">Status</p>
                <div className="mt-1.5">
                  <StatusBadge status={selectedOrg.status} />
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#EFECE6]">
                <p className="text-[10px] font-semibold uppercase text-[#6B655D]">Voice Agents</p>
                <p className="text-base font-bold text-[#141311] mt-1">{selectedOrg.voiceAgents.length}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#EFECE6]">
                <p className="text-[10px] font-semibold uppercase text-[#6B655D]">Total Calls</p>
                <p className="text-base font-bold text-[#141311] mt-1">{selectedOrg.callsCount ?? 0}</p>
              </div>
            </div>

            {/* Inline Audited Wallet Credit/Debit */}
            <form
              onSubmit={handleWalletAdjust}
              className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#E6E2DA] space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-[#141311]">
                  <Wallet className="w-4 h-4 text-[#D94E28]" />
                  <span>Direct Wallet Credit / Debit</span>
                </div>
                <span className="text-[11px] text-[#6B655D]">Updates Customer Portal immediately</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  value={adjustDirection}
                  onChange={(e) => setAdjustDirection(e.target.value as 'CREDIT' | 'DEBIT')}
                  className="px-3 py-2 rounded-xl bg-white border border-[#E6E2DA] font-semibold text-[#141311]"
                >
                  <option value="CREDIT">+ Credit Funds</option>
                  <option value="DEBIT">- Debit Funds</option>
                </select>
                <input
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(e.target.value)}
                  placeholder="Amount in ₹"
                  className="px-3 py-2 rounded-xl bg-white border border-[#E6E2DA] text-[#141311]"
                />
                <input
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="Audit note / reason"
                  className="px-3 py-2 rounded-xl bg-white border border-[#E6E2DA] text-[#141311]"
                />
              </div>
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => handleToggleStatus(selectedOrg)}
                  className="px-3 py-1.5 rounded-lg border border-[#E6E2DA] bg-white hover:bg-[#EFECE6] text-[#141311] font-semibold cursor-pointer"
                >
                  {selectedOrg.status === 'ACTIVE' ? 'Suspend Workspace' : 'Reactivate Workspace'}
                </button>
                <button
                  type="submit"
                  disabled={adjusting}
                  className="px-4 py-2 rounded-xl bg-[#D94E28] hover:bg-[#C04220] text-white font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {adjusting ? 'Posting...' : 'Apply Wallet Adjustment'}
                </button>
              </div>
            </form>

            {/* Members */}
            <div>
              <h4 className="font-bold text-[#141311] mb-2 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#D94E28]" />
                Workspace Team ({selectedOrg.members.length})
              </h4>
              <div className="rounded-xl border border-[#EFECE6] divide-y divide-[#EFECE6]">
                {selectedOrg.members.length === 0 ? (
                  <p className="p-3 text-[#6B655D]">No team members assigned.</p>
                ) : (
                  selectedOrg.members.map((m) => (
                    <div key={m.id} className="p-3 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#141311]">{m.user.name}</p>
                        <p className="text-[11px] text-[#6B655D]">{m.user.email}</p>
                      </div>
                      <StatusBadge status={m.role} />
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Agents & Campaigns */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <h4 className="font-bold text-[#141311] mb-2 flex items-center gap-1.5">
                  <Bot className="w-3.5 h-3.5 text-[#D94E28]" />
                  Voice Agents ({selectedOrg.voiceAgents.length})
                </h4>
                <div className="rounded-xl border border-[#EFECE6] divide-y divide-[#EFECE6]">
                  {selectedOrg.voiceAgents.length === 0 ? (
                    <p className="p-3 text-[#6B655D]">None configured</p>
                  ) : (
                    selectedOrg.voiceAgents.map((a) => (
                      <div key={a.id} className="p-3">
                        <p className="font-semibold text-[#141311]">{a.name}</p>
                        <p className="text-[11px] text-[#6B655D]">
                          {a.languagePrimary} · {a.sttProvider} / {a.llmProvider} / {a.ttsProvider}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div>
                <h4 className="font-bold text-[#141311] mb-2 flex items-center gap-1.5">
                  <Megaphone className="w-3.5 h-3.5 text-[#D94E28]" />
                  Campaigns ({selectedOrg.campaigns.length})
                </h4>
                <div className="rounded-xl border border-[#EFECE6] divide-y divide-[#EFECE6]">
                  {selectedOrg.campaigns.length === 0 ? (
                    <p className="p-3 text-[#6B655D]">None created</p>
                  ) : (
                    selectedOrg.campaigns.map((c) => (
                      <div key={c.id} className="p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-[#141311] truncate">{c.name}</p>
                          <p className="text-[11px] text-[#6B655D]">
                            {c.completedLeads}/{c.totalLeads} leads · {c.channel}
                          </p>
                        </div>
                        <StatusBadge status={c.status} />
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Recent Wallet Ledger */}
            <div>
              <h4 className="font-bold text-[#141311] mb-2 flex items-center gap-1.5">
                <PhoneCall className="w-3.5 h-3.5 text-[#D94E28]" />
                Recent Wallet Ledger Entries ({selectedOrg.recentLedger.length})
              </h4>
              <div className="rounded-xl border border-[#EFECE6] divide-y divide-[#EFECE6]">
                {selectedOrg.recentLedger.length === 0 ? (
                  <p className="p-3 text-[#6B655D]">No ledger entries recorded yet.</p>
                ) : (
                  selectedOrg.recentLedger.map((e) => (
                    <div key={e.id} className="p-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#141311] truncate">{e.description}</p>
                        <p className="text-[11px] text-[#6B655D]">{formatDateTime(e.createdAt)}</p>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <p className={`font-bold ${e.deltaInr >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                          {e.deltaInr >= 0 ? '+' : ''}
                          {formatInr(e.deltaInr)}
                        </p>
                        <p className="text-[10px] text-[#6B655D]">Bal: {formatInr(e.balanceAfterInr)}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <p className="text-[11px] text-[#7A736A]">
              Created on {formatShortDate(selectedOrg.createdAt)} · Workspace slug: {selectedOrg.slug}
            </p>
          </div>
        )}
      </AdminDrawer>

      {/* Delete Confirm Modal */}
      <AdminModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Organization Workspace"
        subtitle="This permanently removes the workspace, its voice agents, campaigns, and call history."
      >
        <div className="space-y-4 text-xs">
          <p className="text-[#4A453E] leading-relaxed">
            Are you sure you want to permanently delete{' '}
            <strong className="text-[#141311]">{deleteTarget?.name}</strong>? This action cannot be undone.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="px-4 py-2 rounded-xl border border-[#E6E2DA] bg-white font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleDelete}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
            >
              {deleting ? 'Deleting...' : 'Delete Permanently'}
            </button>
          </div>
        </div>
      </AdminModal>
    </AdminLayout>
  );
}

export default function AdminOrganizationsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FAF8F5]" />}>
      <OrganizationsContent />
    </Suspense>
  );
}
