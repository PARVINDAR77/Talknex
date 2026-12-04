'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  RefreshCw,
  Save
} from 'lucide-react';
import { portalApi, type PortalSettingsData } from '../../../services/portal';

function normalizeSettings(data: PortalSettingsData): PortalSettingsData {
  const resolvedName = data.name ?? data.organizationName ?? '';
  return {
    name: resolvedName,
    organizationName: resolvedName,
    businessEmail: data.businessEmail ?? '',
    phone: data.phone ?? '',
    industry: data.industry ?? 'Real Estate',
    traiWindowStartIst: data.traiWindowStartIst ?? '09:00',
    traiWindowEndIst: data.traiWindowEndIst ?? '21:00',
    dndScrubbingEnabled: data.dndScrubbingEnabled ?? true
  };
}

export default function PortalSettingsPage() {
  const [settings, setSettings] = useState<PortalSettingsData>({
    name: '',
    organizationName: '',
    businessEmail: '',
    phone: '',
    industry: 'Real Estate',
    traiWindowStartIst: '09:00',
    traiWindowEndIst: '21:00',
    dndScrubbingEnabled: true
  });
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadSettings = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await portalApi.getSettings();
      if (data) setSettings(normalizeSettings(data));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load workspace settings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((currentPassword && !newPassword) || (!currentPassword && newPassword)) {
      showToast('Enter both current and new password to update your password.');
      return;
    }
    setSaving(true);
    try {
      const resolvedName = (settings.name ?? settings.organizationName ?? '').trim();
      const resolvedPhone = (settings.phone ?? '').trim();
      const updated = await portalApi.updateSettings({
        name: resolvedName,
        organizationName: resolvedName,
        industry: settings.industry.trim(),
        businessEmail: settings.businessEmail.trim(),
        ...(resolvedPhone.length >= 6 ? { phone: resolvedPhone } : {}),
        traiWindowStartIst: (settings.traiWindowStartIst ?? '09:00').trim(),
        traiWindowEndIst: (settings.traiWindowEndIst ?? '21:00').trim(),
        dndScrubbingEnabled: settings.dndScrubbingEnabled ?? true,
        ...(currentPassword && newPassword ? { currentPassword, newPassword } : {})
      });
      setSettings(normalizeSettings(updated));
      setCurrentPassword('');
      setNewPassword('');
      showToast('Workspace settings saved.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="h-64 rounded-2xl bg-white border border-[#E6E0D6] animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-xl mx-auto mt-12 p-6 rounded-2xl bg-white border border-red-200 text-center space-y-3">
        <AlertTriangle className="w-7 h-7 text-[#B91C1C] mx-auto" />
        <p className="text-xs text-[#57534E]">{error}</p>
        <button
          type="button"
          onClick={loadSettings}
          className="px-4 py-2 rounded-xl bg-[#141311] text-[#FAF8F5] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-10">
      {toast && (
        <div className="p-3.5 rounded-xl bg-[#141311] text-[#FAF8F5] text-xs font-extrabold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <div>
        <h2 className="text-xl font-extrabold text-[#141311] tracking-tight">Workspace Settings</h2>
        <p className="text-xs text-[#57534E] mt-0.5">
          Manage your organization profile, TRAI calling window defaults, and account password.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6 text-xs">
        <div className="bg-white rounded-2xl p-6 border border-[#E6E0D6] space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-[#E6E0D6]">
            <Building2 className="w-4 h-4 text-[#D94E28]" />
            <h3 className="text-sm font-bold text-[#141311]">Organization &amp; TRAI Calling Defaults</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="set-org-name" className="block font-bold text-[#3D3A35] mb-1">
                Organization Name *
              </label>
              <input
                id="set-org-name"
                type="text"
                required
                value={settings.organizationName ?? settings.name ?? ''}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    name: e.target.value,
                    organizationName: e.target.value
                  })
                }
                className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="set-email" className="block font-bold text-[#3D3A35] mb-1">
                Business Contact Email *
              </label>
              <input
                id="set-email"
                type="email"
                required
                value={settings.businessEmail}
                onChange={(e) => setSettings({ ...settings, businessEmail: e.target.value })}
                className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="set-phone" className="block font-bold text-[#3D3A35] mb-1">
                Callback Phone Number
              </label>
              <input
                id="set-phone"
                type="text"
                value={settings.phone || ''}
                onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="set-industry" className="block font-bold text-[#3D3A35] mb-1">
                Industry
              </label>
              <input
                id="set-industry"
                type="text"
                value={settings.industry}
                onChange={(e) => setSettings({ ...settings, industry: e.target.value })}
                className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="set-trai-start" className="block font-bold text-[#3D3A35] mb-1">
                TRAI Window Start (IST)
              </label>
              <input
                id="set-trai-start"
                type="text"
                value={settings.traiWindowStartIst ?? '09:00'}
                onChange={(e) => setSettings({ ...settings, traiWindowStartIst: e.target.value })}
                className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] font-mono focus:border-[#D94E28] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="set-trai-end" className="block font-bold text-[#3D3A35] mb-1">
                TRAI Window End (IST)
              </label>
              <input
                id="set-trai-end"
                type="text"
                value={settings.traiWindowEndIst ?? '21:00'}
                onChange={(e) => setSettings({ ...settings, traiWindowEndIst: e.target.value })}
                className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] font-mono focus:border-[#D94E28] focus:outline-none"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-[#3D3A35] cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={settings.dndScrubbingEnabled ?? true}
              onChange={(e) => setSettings({ ...settings, dndScrubbingEnabled: e.target.checked })}
              className="rounded accent-[#D94E28]"
            />
            <span>Automatically filter DND numbers before starting outbound calls</span>
          </label>
        </div>

        <div className="bg-white rounded-2xl p-6 border border-[#E6E0D6] space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-[#E6E0D6]">
            <Lock className="w-4 h-4 text-[#D94E28]" />
            <h3 className="text-sm font-bold text-[#141311]">Change Account Password (Optional)</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="set-cur-pass" className="block font-bold text-[#3D3A35] mb-1">
                Current Password
              </label>
              <div className="relative">
                <input
                  id="set-cur-pass"
                  type={showCurrentPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl pl-3 pr-10 py-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPassword((p) => !p)}
                  aria-label={showCurrentPassword ? 'Hide current password' : 'Show current password'}
                  aria-pressed={showCurrentPassword}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#57534E] hover:text-[#141311] cursor-pointer"
                >
                  {showCurrentPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="set-new-pass" className="block font-bold text-[#3D3A35] mb-1">
                New Password
              </label>
              <div className="relative">
                <input
                  id="set-new-pass"
                  type={showNewPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl pl-3 pr-10 py-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((p) => !p)}
                  aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                  aria-pressed={showNewPassword}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#57534E] hover:text-[#141311] cursor-pointer"
                >
                  {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] font-extrabold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
