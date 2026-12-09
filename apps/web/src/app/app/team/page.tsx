'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  Plus,
  RefreshCw,
  Trash2,
  Users,
  X
} from 'lucide-react';
import { portalApi, type PortalTeamMember } from '../../../services/portal';

const ROLE_LABELS: Record<string, string> = {
  OWNER: 'Workspace Owner',
  ADMIN: 'Administrator',
  MEMBER: 'Team Member',
  BILLING: 'Billing Manager'
};

export default function PortalTeamPage() {
  const [members, setMembers] = useState<PortalTeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'MEMBER' as 'ADMIN' | 'MEMBER' | 'BILLING'
  });

  const [removeTarget, setRemoveTarget] = useState<PortalTeamMember | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadMembers = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await portalApi.listTeamMembers();
      setMembers(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load workspace team.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMembers();
  }, []);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const created = await portalApi.inviteTeamMember({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        role: form.role
      });
      setMembers((prev) => [...prev, created]);
      setInviteOpen(false);
      setForm({ name: '', email: '', password: '', role: 'MEMBER' });
      notify(`Added ${created.name} (${ROLE_LABELS[created.role] || created.role}) to your workspace.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add team member.');
    } finally {
      setSaving(false);
    }
  };

  const handleRoleChange = async (member: PortalTeamMember, nextRole: 'ADMIN' | 'MEMBER' | 'BILLING') => {
    try {
      const updated = await portalApi.updateTeamMember(member.id, { role: nextRole });
      setMembers((prev) => prev.map((m) => (m.id === member.id ? updated : m)));
      notify(`Updated ${member.name} to ${ROLE_LABELS[nextRole]}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change role.');
    }
  };

  const handleRemove = async () => {
    if (!removeTarget) return;
    try {
      await portalApi.removeTeamMember(removeTarget.id);
      setMembers((prev) => prev.filter((m) => m.id !== removeTarget.id));
      notify(`Removed ${removeTarget.name} from workspace.`);
      setRemoveTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove team member.');
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-10">
      {toast && (
        <div className="p-3.5 rounded-xl bg-[#141311] text-[#FAF8F5] text-xs font-extrabold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-[#B91C1C] flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {error}
          </span>
          <button
            type="button"
            onClick={loadMembers}
            className="px-3 py-1 rounded-lg bg-white border border-red-200 font-bold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-[#141311] tracking-tight">Team &amp; Access</h2>
          <p className="text-xs text-[#57534E] mt-0.5">
            Invite colleagues to manage AI agents, handle live WhatsApp inbox handoffs, or oversee billing.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadMembers}
            className="p-2.5 rounded-xl bg-white border border-[#E6E0D6] text-[#57534E] hover:text-[#141311] cursor-pointer"
            aria-label="Refresh team"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setInviteOpen(true)}
            className="px-4 py-2.5 rounded-xl bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Add Team Member</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-16 rounded-2xl bg-white border border-[#E6E0D6] animate-pulse" />
          ))}
        </div>
      ) : members.length === 0 ? (
        <div className="p-12 rounded-2xl bg-white border border-[#E6E0D6] text-center space-y-3">
          <Users className="w-10 h-10 text-[#D94E28] mx-auto" />
          <h3 className="text-base font-bold text-[#141311]">No additional teammates yet</h3>
          <p className="text-xs text-[#57534E] max-w-md mx-auto">
            Add sales reps, operations leads, or billing managers so everyone can work together in one workspace.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#E6E0D6] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#FAF8F5] border-b border-[#E6E0D6] text-[#57534E]">
                  <th className="py-3.5 px-5 font-semibold">Team Member</th>
                  <th className="py-3.5 px-4 font-semibold">Workspace Role</th>
                  <th className="py-3.5 px-4 font-semibold">Last Sign-In</th>
                  <th className="py-3.5 px-5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D6]">
                {members.map((m) => (
                  <tr key={m.id} className="hover:bg-[#FAF8F5]">
                    <td className="py-3.5 px-5">
                      <div className="font-bold text-[#141311]">{m.name}</div>
                      <div className="text-[11px] text-[#57534E]">{m.email}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      {m.role === 'OWNER' ? (
                        <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#FDF0EC] text-[#D94E28] border border-[#F8D0C2]">
                          {ROLE_LABELS.OWNER}
                        </span>
                      ) : (
                        <select
                          value={m.role}
                          onChange={(e) =>
                            handleRoleChange(m, e.target.value as 'ADMIN' | 'MEMBER' | 'BILLING')
                          }
                          aria-label={`Role for ${m.name}`}
                          className="px-2.5 py-1.5 rounded-lg border border-[#E6E0D6] bg-white text-xs font-semibold text-[#141311] cursor-pointer"
                        >
                          <option value="ADMIN">Administrator</option>
                          <option value="MEMBER">Team Member</option>
                          <option value="BILLING">Billing Manager</option>
                        </select>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-[#57534E]">
                      {m.lastLoginAt
                        ? new Date(m.lastLoginAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit'
                          })
                        : 'Never signed in'}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      {m.role !== 'OWNER' ? (
                        <button
                          type="button"
                          onClick={() => setRemoveTarget(m)}
                          aria-label={`Remove ${m.name}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 text-[#B91C1C] font-bold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove
                        </button>
                      ) : (
                        <span className="text-[11px] text-[#78716C]">Primary Owner</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Invite Modal */}
      {inviteOpen && (
        <div className="fixed inset-0 z-50 bg-[#141311]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleInvite}
            autoComplete="off"
            className="w-full max-w-md rounded-2xl bg-white border border-[#E6E0D6] p-6 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E6E0D6]">
              <h3 className="text-base font-extrabold text-[#141311]">Add Workspace Team Member</h3>
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="text-[#57534E] hover:text-[#141311] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block font-bold text-[#3D3A35] mb-1">Full Name *</label>
              <input
                name="talknex_invite_member_name"
                autoComplete="off"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Anjali Deshmukh"
                className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-bold text-[#3D3A35] mb-1">Work Email *</label>
              <input
                name="talknex_invite_member_email"
                autoComplete="off"
                required
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="anjali@company.in"
                className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-bold text-[#3D3A35] mb-1">Temporary Password * (min 8 chars)</label>
              <div className="relative">
                <input
                  name="talknex_invite_member_password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  type={showPwd ? 'text' : 'password'}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Share with your colleague to sign in"
                  className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 pr-10 text-[#141311] focus:border-[#D94E28] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  aria-label={showPwd ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#57534E] cursor-pointer"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block font-bold text-[#3D3A35] mb-1">Role</label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value as any })}
                className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
              >
                <option value="ADMIN">Administrator (Full Workspace)</option>
                <option value="MEMBER">Team Member (Agents, Campaigns &amp; Inbox)</option>
                <option value="BILLING">Billing Manager (Wallet &amp; Invoices)</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#E6E0D6]">
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="px-4 py-2 rounded-xl text-[#57534E] font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] font-extrabold disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Adding...' : 'Add Teammate'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Remove Confirmation Modal */}
      {removeTarget && (
        <div className="fixed inset-0 z-50 bg-[#141311]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E6E0D6] p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-extrabold text-[#141311]">
              Remove {removeTarget.name} from workspace?
            </h3>
            <p className="text-xs text-[#57534E]">
              They will immediately lose access to this workspace&apos;s agents, leads, and call logs.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#E6E0D6]">
              <button
                type="button"
                onClick={() => setRemoveTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#57534E] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRemove}
                className="px-4 py-2 rounded-xl bg-[#DC2626] text-white text-xs font-bold cursor-pointer"
              >
                Confirm Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
