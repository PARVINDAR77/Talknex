'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Blocks,
  CheckCircle2,
  Eye,
  EyeOff,
  MessageSquare,
  Plus,
  RefreshCw,
  Trash2,
  Webhook
} from 'lucide-react';
import type { WebhookEndpointModel } from '@talknex/shared';
import { portalApi } from '../../../services/portal';

export default function PortalIntegrationsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingWa, setSavingWa] = useState(false);
  const [savingHook, setSavingHook] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // WhatsApp form
  const [wabaId, setWabaId] = useState('');
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [displayPhoneNumber, setDisplayPhoneNumber] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [appSecret, setAppSecret] = useState('');
  const [verifyToken, setVerifyToken] = useState('');
  const [showWaSecrets, setShowWaSecrets] = useState(false);
  const [callPermissionTemplateName, setCallPermissionTemplateName] = useState('call_permission_request');
  const [missedCallTemplateName, setMissedCallTemplateName] = useState('missed_call_callback');
  const [callingEnabled, setCallingEnabled] = useState(true);

  // Webhooks
  const [webhooks, setWebhooks] = useState<WebhookEndpointModel[]>([]);
  const [hookName, setHookName] = useState('');
  const [hookUrl, setHookUrl] = useState('');
  const [hookSecret, setHookSecret] = useState('');
  const [deletingHook, setDeletingHook] = useState<WebhookEndpointModel | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [wa, hooks] = await Promise.all([
        portalApi.getWhatsAppConfig().catch(() => null),
        portalApi.listWebhookEndpoints().catch(() => [])
      ]);
      if (wa) {
        setWabaId(wa.wabaId || '');
        setPhoneNumberId(wa.phoneNumberId || '');
        setDisplayPhoneNumber(wa.displayPhoneNumber || '');
        setCallPermissionTemplateName(wa.callPermissionTemplateName || 'call_permission_request');
        setMissedCallTemplateName(wa.missedCallTemplateName || 'missed_call_callback');
        setCallingEnabled(Boolean(wa.callingEnabled));
      }
      setWebhooks(Array.isArray(hooks) ? hooks : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load integrations.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSaveWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingWa(true);
    try {
      await portalApi.upsertWhatsAppConfig({
        wabaId: wabaId.trim(),
        phoneNumberId: phoneNumberId.trim(),
        displayPhoneNumber: displayPhoneNumber.trim(),
        ...(accessToken.trim() ? { accessToken: accessToken.trim() } : {}),
        ...(appSecret.trim() ? { appSecret: appSecret.trim() } : {}),
        ...(verifyToken.trim() ? { verifyToken: verifyToken.trim() } : {}),
        callPermissionTemplateName: callPermissionTemplateName.trim() || undefined,
        missedCallTemplateName: missedCallTemplateName.trim() || undefined,
        callingEnabled
      });
      setAccessToken('');
      setAppSecret('');
      setVerifyToken('');
      showToast('WhatsApp Business Calling configuration saved.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save WhatsApp configuration.');
    } finally {
      setSavingWa(false);
    }
  };

  const handleCreateWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hookName.trim() || !hookUrl.trim()) return;
    setSavingHook(true);
    try {
      const created = await portalApi.createWebhookEndpoint({
        name: hookName.trim(),
        url: hookUrl.trim(),
        events: ['lead.qualified', 'call.completed'],
        ...(hookSecret.trim() ? { secret: hookSecret.trim() } : {}),
        isActive: true
      });
      setWebhooks((prev) => [created, ...prev]);
      setHookName('');
      setHookUrl('');
      setHookSecret('');
      showToast(`Webhook "${created.name}" added.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not add webhook endpoint.');
    } finally {
      setSavingHook(false);
    }
  };

  const handleDeleteWebhook = async () => {
    if (!deletingHook) return;
    try {
      await portalApi.deleteWebhookEndpoint(deletingHook.id);
      setWebhooks((prev) => prev.filter((w) => w.id !== deletingHook.id));
      showToast(`Removed webhook "${deletingHook.name}".`);
      setDeletingHook(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to remove webhook.');
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 max-w-6xl mx-auto">
        <div className="h-72 rounded-2xl bg-[#0a1329]/80 border border-slate-800 animate-pulse" />
        <div className="h-64 rounded-2xl bg-[#0a1329]/80 border border-slate-800 animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-xl mx-auto mt-12 p-6 rounded-2xl bg-[#0a1329] border border-rose-500/30 text-center space-y-3">
        <AlertTriangle className="w-7 h-7 text-rose-400 mx-auto" />
        <p className="text-xs text-slate-400">{error}</p>
        <button
          type="button"
          onClick={loadData}
          className="px-4 py-2 rounded-xl bg-[#00f59b] text-[#060b18] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-10">
      {toast && (
        <div className="p-3.5 rounded-xl bg-[#00f59b] text-[#060b18] text-xs font-extrabold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <div>
        <h2 className="text-xl font-extrabold text-white tracking-tight">Integrations</h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Connect Meta WhatsApp Business Calling and signed CRM webhooks for automatic lead syncing.
        </p>
      </div>

      {/* Meta WhatsApp Business Calling */}
      <form
        onSubmit={handleSaveWhatsApp}
        className="bg-[#0a1329]/90 rounded-2xl p-6 border border-slate-800 space-y-4 text-xs"
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#00f59b]" />
            <h3 className="text-sm font-bold text-white">Meta WhatsApp Business Calling</h3>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={callingEnabled}
              onChange={(e) => setCallingEnabled(e.target.checked)}
              className="rounded accent-[#00f59b]"
            />
            <span className="font-semibold text-slate-200">Enable WhatsApp Calling</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="wa-waba" className="block font-bold text-slate-300 mb-1">
              WhatsApp Business Account ID *
            </label>
            <input
              id="wa-waba"
              type="text"
              required
              value={wabaId}
              onChange={(e) => setWabaId(e.target.value)}
              placeholder="e.g. 104829104810"
              className="w-full bg-[#060b18] border border-slate-800 rounded-xl p-2.5 text-white focus:border-[#00f59b] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="wa-phone-id" className="block font-bold text-slate-300 mb-1">
              Phone Number ID *
            </label>
            <input
              id="wa-phone-id"
              type="text"
              required
              value={phoneNumberId}
              onChange={(e) => setPhoneNumberId(e.target.value)}
              placeholder="e.g. 394810294812"
              className="w-full bg-[#060b18] border border-slate-800 rounded-xl p-2.5 text-white focus:border-[#00f59b] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="wa-display-phone" className="block font-bold text-slate-300 mb-1">
              Display Business Number *
            </label>
            <input
              id="wa-display-phone"
              type="text"
              required
              value={displayPhoneNumber}
              onChange={(e) => setDisplayPhoneNumber(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full bg-[#060b18] border border-slate-800 rounded-xl p-2.5 text-white focus:border-[#00f59b] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="wa-token" className="font-bold text-slate-300">
                Cloud Access Token
              </label>
              <button
                type="button"
                onClick={() => setShowWaSecrets((p) => !p)}
                aria-label={showWaSecrets ? 'Hide tokens' : 'Show tokens'}
                className="text-slate-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
              >
                {showWaSecrets ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showWaSecrets ? 'Hide' : 'Show'}</span>
              </button>
            </div>
            <input
              id="wa-token"
              type={showWaSecrets ? 'text' : 'password'}
              value={accessToken}
              onChange={(e) => setAccessToken(e.target.value)}
              placeholder="Leave blank to keep existing token"
              className="w-full bg-[#060b18] border border-slate-800 rounded-xl p-2.5 text-white focus:border-[#00f59b] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="wa-secret" className="block font-bold text-slate-300 mb-1">
              Meta App Secret
            </label>
            <input
              id="wa-secret"
              type={showWaSecrets ? 'text' : 'password'}
              value={appSecret}
              onChange={(e) => setAppSecret(e.target.value)}
              placeholder="Leave blank to keep existing secret"
              className="w-full bg-[#060b18] border border-slate-800 rounded-xl p-2.5 text-white focus:border-[#00f59b] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="wa-verify" className="block font-bold text-slate-300 mb-1">
              Webhook Verify Token
            </label>
            <input
              id="wa-verify"
              type={showWaSecrets ? 'text' : 'password'}
              value={verifyToken}
              onChange={(e) => setVerifyToken(e.target.value)}
              placeholder="Custom verification token"
              className="w-full bg-[#060b18] border border-slate-800 rounded-xl p-2.5 text-white focus:border-[#00f59b] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="wa-perm-tpl" className="block font-bold text-slate-300 mb-1">
              Call Permission Template Name
            </label>
            <input
              id="wa-perm-tpl"
              type="text"
              value={callPermissionTemplateName}
              onChange={(e) => setCallPermissionTemplateName(e.target.value)}
              className="w-full bg-[#060b18] border border-slate-800 rounded-xl p-2.5 text-white focus:border-[#00f59b] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="wa-missed-tpl" className="block font-bold text-slate-300 mb-1">
              Missed-Call Callback Template Name
            </label>
            <input
              id="wa-missed-tpl"
              type="text"
              value={missedCallTemplateName}
              onChange={(e) => setMissedCallTemplateName(e.target.value)}
              className="w-full bg-[#060b18] border border-slate-800 rounded-xl p-2.5 text-white focus:border-[#00f59b] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={savingWa}
            className="px-5 py-2.5 rounded-xl bg-[#00f59b] hover:bg-[#00d284] text-[#060b18] font-extrabold disabled:opacity-50 cursor-pointer"
          >
            {savingWa ? 'Saving...' : 'Save WhatsApp Config'}
          </button>
        </div>
      </form>

      {/* CRM Webhooks */}
      <div className="bg-[#0a1329]/90 rounded-2xl p-6 border border-slate-800 space-y-5 text-xs">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
          <Webhook className="w-4 h-4 text-[#00f59b]" />
          <h3 className="text-sm font-bold text-white">CRM &amp; Automation Webhooks</h3>
        </div>

        <form onSubmit={handleCreateWebhook} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
            <label htmlFor="hook-name" className="block font-bold text-slate-300 mb-1">
              Endpoint Name *
            </label>
            <input
              id="hook-name"
              type="text"
              required
              value={hookName}
              onChange={(e) => setHookName(e.target.value)}
              placeholder="e.g. HubSpot Lead Sync"
              className="w-full bg-[#060b18] border border-slate-800 rounded-xl p-2.5 text-white focus:border-[#00f59b] focus:outline-none"
            />
          </div>
          <div className="md:col-span-4">
            <label htmlFor="hook-url" className="block font-bold text-slate-300 mb-1">
              Public HTTPS URL *
            </label>
            <input
              id="hook-url"
              type="url"
              required
              value={hookUrl}
              onChange={(e) => setHookUrl(e.target.value)}
              placeholder="https://crm.example.com/webhooks/talknex"
              className="w-full bg-[#060b18] border border-slate-800 rounded-xl p-2.5 text-white focus:border-[#00f59b] focus:outline-none"
            />
          </div>
          <div className="md:col-span-3">
            <label htmlFor="hook-secret" className="block font-bold text-slate-300 mb-1">
              Signing Secret (Optional)
            </label>
            <input
              id="hook-secret"
              type="password"
              value={hookSecret}
              onChange={(e) => setHookSecret(e.target.value)}
              placeholder="Auto-generated if empty"
              className="w-full bg-[#060b18] border border-slate-800 rounded-xl p-2.5 text-white focus:border-[#00f59b] focus:outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={savingHook}
              className="w-full py-2.5 px-3 rounded-xl bg-[#00f59b] hover:bg-[#00d284] text-[#060b18] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
        </form>

        {webhooks.length === 0 ? (
          <div className="p-8 rounded-xl bg-[#060b18] border border-slate-800 text-center space-y-1.5">
            <Blocks className="w-7 h-7 text-slate-500 mx-auto" />
            <p className="font-bold text-slate-300">No CRM webhooks configured</p>
            <p className="text-[11px] text-slate-500">
              Add an HTTPS endpoint above to receive real-time qualified lead and call completion events.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/70 rounded-xl bg-[#060b18] border border-slate-800">
            {webhooks.map((hook) => (
              <div key={hook.id} className="p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-bold text-white">{hook.name}</div>
                  <div className="text-[11px] font-mono text-slate-400 truncate">{hook.url}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setDeletingHook(hook)}
                  aria-label={`Delete ${hook.name}`}
                  className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {deletingHook && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#091122] border border-slate-800 p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-extrabold text-white">
              Remove webhook &ldquo;{deletingHook.name}&rdquo;?
            </h3>
            <p className="text-xs text-slate-400">
              Future qualified leads and call completion events will no longer be pushed to {deletingHook.url}.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setDeletingHook(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteWebhook}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
              >
                Remove Webhook
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
