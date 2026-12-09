'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Plus,
  Search,
  RefreshCw,
  Eye,
  EyeOff,
  KeyRound,
  Trash2,
  UserCheck,
  UserX
} from 'lucide-react';
import { AdminLayout } from '../../../components/admin/AdminLayout';
import {
  AdminAlert,
  AdminEmptyState,
  AdminModal,
  AdminPaginationBar,
  AdminTableSkeleton,
  StatusBadge,
  formatDateTime
} from '../../../components/admin/AdminPrimitives';
import { adminApi, AdminOrganizationItem, AdminUserItem } from '../../../services/admin';

const ADMIN_ROLES = [
  'SUPER_ADMIN',
  'PLATFORM_ADMIN',
  'FINANCE_ADMIN',
  'TECHNICAL_ADMIN',
  'SUPPORT_ADMIN',
  'CONTENT_ADMIN',
  'READONLY_AUDITOR'
];

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [orgs, setOrgs] = useState<AdminOrganizationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [roleTab, setRoleTab] = useState<'ALL' | 'ADMINS' | 'CUSTOMER'>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'CUSTOMER',
    adminRole: 'PLATFORM_ADMIN',
    organizationId: ''
  });

  // Reset Password / Edit Role modal
  const [editTarget, setEditTarget] = useState<AdminUserItem | null>(null);
  const [editRole, setEditRole] = useState('CUSTOMER');
  const [editAdminRole, setEditAdminRole] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPwd, setShowNewPwd] = useState(false);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<AdminUserItem | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [userRes, orgRes] = await Promise.all([
        adminApi.listUsers({ search: search.trim() || undefined, role: roleTab, page, limit: 15 }),
        adminApi.listOrganizations({ limit: 100 })
      ]);
      setUsers(userRes.data || []);
      setPagination({
        total: userRes.pagination?.total ?? 0,
        totalPages: userRes.pagination?.totalPages ?? 1
      });
      setOrgs(orgRes.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load user directory.');
    } finally {
      setLoading(false);
    }
  }, [search, roleTab, page]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      await adminApi.createUser({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        role: form.role,
        adminRole: form.role === 'CUSTOMER' ? undefined : form.adminRole,
        organizationId: form.role === 'CUSTOMER' && form.organizationId ? form.organizationId : undefined
      });
      setCreateOpen(false);
      setForm({ name: '', email: '', password: '', role: 'CUSTOMER', adminRole: 'PLATFORM_ADMIN', organizationId: '' });
      setNotice({ type: 'success', text: 'User account created successfully.' });
      await loadData();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not create user.' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (u: AdminUserItem) => {
    try {
      await adminApi.updateUser(u.id, { isActive: !u.isActive });
      setNotice({
        type: 'success',
        text: `${u.name} has been ${u.isActive ? 'suspended' : 'reactivated'}.`
      });
      await loadData();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not update user status.' });
    }
  };

  const openEditModal = (u: AdminUserItem) => {
    setEditTarget(u);
    setEditRole(u.role);
    setEditAdminRole(u.adminRole || '');
    setNewPassword('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setSaving(true);
    try {
      await adminApi.updateUser(editTarget.id, {
        role: editRole,
        adminRole: editRole === 'CUSTOMER' ? undefined : editAdminRole || 'PLATFORM_ADMIN',
        newPassword: newPassword.trim() || undefined
      });
      setEditTarget(null);
      setNotice({ type: 'success', text: `Updated access settings for ${editTarget.name}.` });
      await loadData();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update user.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await adminApi.deleteUser(deleteTarget.id);
      setDeleteTarget(null);
      setNotice({ type: 'success', text: `Removed user ${deleteTarget.email}.` });
      await loadData();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not delete user.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout
      title="Users & Access"
      subtitle="Manage platform administrators, customer workspace owners, password resets, and account status."
    >
      <div className="space-y-5 pb-8">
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
                placeholder="Search name or email..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-[#E6E2DA] text-xs text-[#141311] focus:outline-none focus:border-[#D94E28]"
              />
            </div>

            <div className="inline-flex rounded-xl bg-white border border-[#E6E2DA] p-1 text-xs">
              {[
                { key: 'ALL', label: 'All Accounts' },
                { key: 'ADMINS', label: 'Platform Admins' },
                { key: 'CUSTOMER', label: 'Customer Users' }
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => {
                    setRoleTab(t.key as any);
                    setPage(1);
                  }}
                  className={`px-3 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                    roleTab === t.key ? 'bg-[#141311] text-white' : 'text-[#57534E] hover:text-[#141311]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadData}
              className="p-2 rounded-xl bg-white border border-[#E6E2DA] hover:bg-[#FAF8F5] text-[#141311] cursor-pointer"
              aria-label="Refresh users"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D94E28] hover:bg-[#C04220] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Create User
            </button>
          </div>
        </div>

        {notice && <AdminAlert type={notice.type} message={notice.text} onDismiss={() => setNotice(null)} />}
        {error && <AdminAlert type="error" message={error} onRetry={loadData} />}

        {loading ? (
          <AdminTableSkeleton rows={6} cols={5} />
        ) : users.length === 0 ? (
          <AdminEmptyState
            title="No users match your filter"
            description="Adjust the role filter or add a new platform administrator or customer account."
          />
        ) : (
          <div className="bg-white rounded-2xl border border-[#E6E2DA] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-[#FAF8F5] text-[#57534E] border-b border-[#EFECE6]">
                    <th className="py-3.5 px-5 font-semibold">User</th>
                    <th className="py-3.5 px-4 font-semibold">Role</th>
                    <th className="py-3.5 px-4 font-semibold">Workspace</th>
                    <th className="py-3.5 px-4 font-semibold">Status</th>
                    <th className="py-3.5 px-4 font-semibold">Last Sign-In</th>
                    <th className="py-3.5 px-5 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE6]">
                  {users.map((u) => {
                    const primaryOrg = u.organizationMemberships?.[0]?.organization;
                    return (
                      <tr key={u.id} className="hover:bg-[#FAF8F5] transition-colors">
                        <td className="py-3.5 px-5">
                          <p className="font-bold text-[#141311]">{u.name}</p>
                          <p className="text-[11px] text-[#6B655D]">{u.email}</p>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="font-semibold text-[#141311]">
                            {(u.adminRole || u.role).replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-[#57534E]">
                          {primaryOrg ? primaryOrg.name : 'Platform Staff'}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusBadge status={u.isActive ? 'ACTIVE' : 'SUSPENDED'} />
                        </td>
                        <td className="py-3.5 px-4 text-[#6B655D]">
                          {u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Never signed in'}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(u)}
                              title="Edit role or reset password"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-[#EFECE6] border border-[#E6E2DA] text-[#141311] font-semibold cursor-pointer"
                            >
                              <KeyRound className="w-3 h-3" />
                              Manage
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(u)}
                              title={u.isActive ? 'Suspend account' : 'Activate account'}
                              className="p-1.5 rounded-lg border border-[#E6E2DA] hover:bg-[#FAF8F5] cursor-pointer"
                            >
                              {u.isActive ? (
                                <UserX className="w-3.5 h-3.5 text-amber-600" />
                              ) : (
                                <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                              )}
                            </button>
                            {u.email !== 'admin@talknex.com' && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(u)}
                                title="Delete user"
                                className="p-1.5 rounded-lg border border-[#E6E2DA] hover:bg-rose-50 text-[#6B655D] hover:text-rose-700 cursor-pointer"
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
            <AdminPaginationBar
              page={page}
              totalPages={pagination.totalPages}
              total={pagination.total}
              onPageChange={setPage}
            />
          </div>
        )}
      </div>

      {/* Create User Modal */}
      <AdminModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Platform or Customer User"
        subtitle="Set a password and assign an administrative role or customer organization."
      >
        <form onSubmit={handleCreate} autoComplete="off" className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Full Name *</label>
              <input
                name="talknex_admin_create_user_name"
                autoComplete="off"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Rohan Mehta"
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Email Address *</label>
              <input
                name="talknex_admin_create_user_email"
                autoComplete="off"
                required
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="user@company.in"
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-[#141311] mb-1">Initial Password *</label>
            <div className="relative">
              <input
                name="talknex_admin_create_user_password"
                autoComplete="new-password"
                required
                minLength={8}
                type={showPwd ? 'text' : 'password'}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Minimum 8 characters"
                className="w-full pl-3 pr-10 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
              <button
                type="button"
                onClick={() => setShowPwd((p) => !p)}
                aria-label={showPwd ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B655D] cursor-pointer"
              >
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Account Type</label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              >
                <option value="CUSTOMER">Customer User</option>
                <option value="ADMIN">Platform Admin</option>
                <option value="SUPER_ADMIN">Super Admin</option>
              </select>
            </div>

            {form.role === 'CUSTOMER' ? (
              <div>
                <label className="block font-semibold text-[#141311] mb-1">Assign Organization</label>
                <select
                  value={form.organizationId}
                  onChange={(e) => setForm({ ...form, organizationId: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
                >
                  <option value="">Select workspace...</option>
                  {orgs.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block font-semibold text-[#141311] mb-1">Admin Permission Tier</label>
                <select
                  value={form.adminRole}
                  onChange={(e) => setForm({ ...form, adminRole: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
                >
                  {ADMIN_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
              </div>
            )}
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
              className="px-5 py-2 rounded-xl bg-[#D94E28] hover:bg-[#C04220] text-white font-semibold disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Creating...' : 'Create User'}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* Edit Role / Reset Password Modal */}
      <AdminModal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Manage ${editTarget?.name || ''}`}
        subtitle={editTarget?.email}
      >
        <form onSubmit={handleSaveEdit} autoComplete="off" className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Account Role</label>
              <select
                value={editRole}
                onChange={(e) => setEditRole(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              >
                <option value="CUSTOMER">Customer</option>
                <option value="ADMIN">Admin</option>
                <option value="SUPER_ADMIN">Super Admin</option>
              </select>
            </div>
            {editRole !== 'CUSTOMER' && (
              <div>
                <label className="block font-semibold text-[#141311] mb-1">Admin Scope</label>
                <select
                  value={editAdminRole || 'PLATFORM_ADMIN'}
                  onChange={(e) => setEditAdminRole(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
                >
                  {ADMIN_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="block font-semibold text-[#141311] mb-1">
              Set New Password (optional — leave blank to keep existing)
            </label>
            <div className="relative">
              <input
                name="talknex_admin_edit_user_password"
                type={showNewPwd ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password (min 8 chars)"
                className="w-full pl-3 pr-10 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
              <button
                type="button"
                onClick={() => setShowNewPwd((p) => !p)}
                aria-label={showNewPwd ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B655D] cursor-pointer"
              >
                {showNewPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#EFECE6]">
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="px-4 py-2 rounded-xl border border-[#E6E2DA] bg-white font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#D94E28] hover:bg-[#C04220] text-white font-semibold disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* Delete Confirm */}
      <AdminModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete User Account"
        subtitle="The user will immediately lose access to all workspaces."
      >
        <div className="space-y-4 text-xs">
          <p className="text-[#4A453E]">
            Remove <strong className="text-[#141311]">{deleteTarget?.email}</strong> permanently?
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
              disabled={saving}
              onClick={handleDelete}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
            >
              Delete User
            </button>
          </div>
        </div>
      </AdminModal>
    </AdminLayout>
  );
}
