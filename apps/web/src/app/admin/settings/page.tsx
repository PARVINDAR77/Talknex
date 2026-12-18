'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Settings, Save, CheckCircle2, Database, Copy, Check, RefreshCw } from 'lucide-react';
import { AdminLayout } from '../../../components/admin/AdminLayout';
import {
  AdminErrorBanner,
  AdminSkeletonRows,
  StatusPill
} from '../../../components/admin/AdminPrimitives';
import { adminApi, AdminDataSummary } from '../../../services/admin';

export default function AdminSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [summary, setSummary] = useState<AdminDataSummary | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const [form, setForm] = useState({
    brandName: 'Emperor Nexus',
    companyName: 'Emperor Smart Solutions',
    tagline: '',
    supportEmail: 'support@talknex.com',
    salesEmail: 'sales@talknex.com',
    contactPhone: '+91 98765 43210',
    address: ''
  });

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [settings, dataSummary] = await Promise.all([
        adminApi.getSettings(),
        adminApi.getDataSummary()
      ]);
      if (settings) {
        setForm({
          brandName: settings.brandName || 'Emperor Nexus',
          companyName: settings.companyName || 'Emperor Smart Solutions',
          tagline: settings.tagline || '',
          supportEmail: settings.supportEmail || '',
          salesEmail: settings.salesEmail || '',
          contactPhone: settings.contactPhone || '',
          address: settings.address || ''
        });
      }
      setSummary(dataSummary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load platform settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await adminApi.updateSettings(form);
      setToast('Brand and contact settings saved and synced to the public website.');
      setTimeout(() => setToast(null), 4000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const copyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 2500);
    } catch {}
  };

  return (
    <AdminLayout
      title="Platform Settings"
      subtitle="Configure brand details, contact channels, and inspect live database & demo launch hygiene."
    >
      <div className="space-y-6 pb-8">
        {toast && (
          <div className="rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] px-4 py-3 text-xs font-semibold text-[#166534] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {toast}
          </div>
        )}
        {error && <AdminErrorBanner message={error} onRetry={loadSettings} />}

        {loading ? (
          <AdminSkeletonRows rows={5} />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            {/* Brand & Website Contact Settings */}
            <form
              onSubmit={handleSave}
              className="lg:col-span-3 bg-white rounded-2xl border border-[#E6E2DA] p-6 space-y-4 text-xs"
            >
              <div className="flex items-center gap-2 pb-3 border-b border-[#EFECE6]">
                <Settings className="w-4 h-4 text-[#D94E28]" />
                <div>
                  <h2 className="text-sm font-bold text-[#141311]">Brand & Public Contact Profile</h2>
                  <p className="text-[11px] text-[#57534E]">
                    Shown across the public marketing header, footer, and legal pages.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-[#141311] mb-1">Brand Name</label>
                  <input
                    required
                    value={form.brandName}
                    onChange={(e) => setForm({ ...form, brandName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] bg-[#FAF8F5] focus:bg-white focus:border-[#D94E28] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#141311] mb-1">Company Legal Name</label>
                  <input
                    required
                    value={form.companyName}
                    onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] bg-[#FAF8F5] focus:bg-white focus:border-[#D94E28] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#141311] mb-1">Support Email</label>
                  <input
                    required
                    type="email"
                    value={form.supportEmail}
                    onChange={(e) => setForm({ ...form, supportEmail: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] bg-[#FAF8F5] focus:bg-white focus:border-[#D94E28] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#141311] mb-1">Sales Email</label>
                  <input
                    required
                    type="email"
                    value={form.salesEmail}
                    onChange={(e) => setForm({ ...form, salesEmail: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] bg-[#FAF8F5] focus:bg-white focus:border-[#D94E28] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#141311] mb-1">Contact Phone</label>
                  <input
                    value={form.contactPhone}
                    onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] bg-[#FAF8F5] focus:bg-white focus:border-[#D94E28] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#141311] mb-1">Office Address</label>
                  <input
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] bg-[#FAF8F5] focus:bg-white focus:border-[#D94E28] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#141311] mb-1">Public Tagline</label>
                <input
                  value={form.tagline}
                  onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-[#E6E2DA] bg-[#FAF8F5] focus:bg-white focus:border-[#D94E28] focus:outline-none"
                />
              </div>

              <div className="pt-3 border-t border-[#EFECE6] flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#D94E28] hover:bg-[#C04220] text-white font-semibold disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? 'Saving...' : 'Save Platform Settings'}
                </button>
              </div>
            </form>

            {/* Launch Readiness & Demo Data Hygiene Card */}
            <div className="lg:col-span-2 bg-white rounded-2xl border border-[#E6E2DA] p-6 space-y-4 text-xs">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#EFECE6]">
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-[#D94E28]" />
                  <div>
                    <h2 className="text-sm font-bold text-[#141311]">Data & Launch Readiness</h2>
                    <p className="text-[11px] text-[#57534E]">Live record inventory & clean-slate launch reset</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={loadSettings}
                  className="p-1.5 rounded-lg border border-[#E6E2DA] text-[#57534E] hover:bg-[#FAF8F5] cursor-pointer"
                  aria-label="Refresh counts"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>

              {summary && (
                <>
                  <div className="flex items-center justify-between p-3 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]">
                    <span className="font-semibold text-[#141311]">Demo Showcase Dataset</span>
                    <StatusPill
                      status={summary.demoRecordsDetected.hasDemoData ? 'TRIAL' : 'ACTIVE'}
                      label={
                        summary.demoRecordsDetected.hasDemoData
                          ? `${summary.demoRecordsDetected.demoOrganizations} Demo Orgs Active`
                          : 'Clean Launch Ready'
                      }
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {[
                      ['Organizations', summary.counts.organizations],
                      ['Users', summary.counts.users],
                      ['Voice Agents', summary.counts.voiceAgents],
                      ['Campaigns', summary.counts.campaigns],
                      ['Call Records', summary.counts.callRecords],
                      ['Qualified Leads', summary.counts.qualifiedLeads],
                      ['Transactions', summary.counts.transactions],
                      ['Demo Bookings', summary.counts.demoBookings],
                      ['Contact Enquiries', summary.counts.contactEnquiries],
                      ['Audit Logs', summary.counts.auditLogs]
                    ].map(([label, val]) => (
                      <div
                        key={String(label)}
                        className="p-2.5 rounded-xl bg-[#FAF8F5] border border-[#EFECE6] flex items-center justify-between"
                      >
                        <span className="text-[#57534E]">{label}</span>
                        <span className="font-bold text-[#141311] tabular-nums">{val}</span>
                      </div>
                    ))}
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#141311] text-[#FAF8F5] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-[#F4A088]">
                        Pre-Launch 1-Command Demo Purge
                      </span>
                      <button
                        type="button"
                        onClick={() => copyCommand(summary.purgeCommand)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[10px] font-semibold cursor-pointer"
                      >
                        {copiedCmd ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        {copiedCmd ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <code className="block text-[11px] font-mono text-[#E6E2DA] break-all">
                      {summary.purgeCommand}
                    </code>
                    <p className="text-[10px] text-[#A8A29E] leading-relaxed">
                      Safely removes only seeded demo workspaces, calls, transactions, and demo leads while preserving Super Admin, pricing plans, voice engines, and CMS content.
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
