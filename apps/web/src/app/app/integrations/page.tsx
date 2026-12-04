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
import { portalApi, type PortalWebhookDelivery } from '../../../services/portal';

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
  const [deliveries, setDeliveries] = useState<PortalWebhookDelivery[]>([]);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [hookName, setHookName] = useState('');
  const [hookUrl, setHookUrl] = useState('');
  const [hookSecret, setHookSecret] = useState('');
  const [showHookSecret, setShowHookSecret] = useState(false);
  const [deletingHook, setDeletingHook] = useState<WebhookEndpointModel | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [wa, hooks, deliveryRes] = await Promise.all([
        portalApi.getWhatsAppConfig().catch(() => null),
        portalApi.listWebhookEndpoints().catch(() => []),
        portalApi.listWebhookDeliveries().catch(() => ({ items: [], total: 0 }))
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
      setDeliveries(Array.isArray(deliveryRes?.items) ? deliveryRes.items : []);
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

  const handleRetryDelivery = async (deliveryId: string) => {
    setRetryingId(deliveryId);
    try {
      const updated = await portalApi.retryWebhookDelivery(deliveryId);
      setDeliveries((prev) => prev.map((d) => (d.id === deliveryId ? updated : d)));
      showToast('Webhook delivery queued for immediate retry.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not retry webhook delivery.');
    } finally {
      setRetryingId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 max-w-6xl mx-auto">
        <div className="h-72 rounded-2xl bg-white border border-[#E6E0D6] animate-pulse" />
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
          onClick={loadData}
          className="px-4 py-2 rounded-xl bg-[#141311] text-[#FAF8F5] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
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
        <div className="p-3.5 rounded-xl bg-[#141311] text-[#FAF8F5] text-xs font-extrabold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <div>
        <h2 className="text-xl font-extrabold text-[#141311] tracking-tight">Integrations</h2>
        <p className="text-xs text-[#57534E] mt-0.5">
          Connect Meta WhatsApp Business Calling and signed CRM webhooks for automatic lead syncing.
        </p>
      </div>

      {/* Meta WhatsApp Business Calling */}
      <form
        onSubmit={handleSaveWhatsApp}
        className="bg-white rounded-2xl p-6 border border-[#E6E0D6] space-y-4 text-xs"
      >
        <div className="flex items-center justify-between pb-3 border-b border-[#E6E0D6]">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#D94E28]" />
            <h3 className="text-sm font-bold text-[#141311]">Meta WhatsApp Business Calling</h3>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={callingEnabled}
              onChange={(e) => setCallingEnabled(e.target.checked)}
              className="rounded accent-[#D94E28]"
            />
            <span className="font-semibold text-[#141311]">Enable WhatsApp Calling</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="wa-waba" className="block font-bold text-[#3D3A35] mb-1">
              WhatsApp Business Account ID *
            </label>
            <input
              id="wa-waba"
              type="text"
              required
              value={wabaId}
              onChange={(e) => setWabaId(e.target.value)}
              placeholder="e.g. 104829104810"
              className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="wa-phone-id" className="block font-bold text-[#3D3A35] mb-1">
              Phone Number ID *
            </label>
            <input
              id="wa-phone-id"
              type="text"
              required
              value={phoneNumberId}
              onChange={(e) => setPhoneNumberId(e.target.value)}
              placeholder="e.g. 394810294812"
              className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="wa-display-phone" className="block font-bold text-[#3D3A35] mb-1">
              Display Business Number *
            </label>
            <input
              id="wa-display-phone"
              type="text"
              required
              value={displayPhoneNumber}
              onChange={(e) => setDisplayPhoneNumber(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="wa-token" className="font-bold text-[#3D3A35]">
                Cloud Access Token
              </label>
              <button
                type="button"
                onClick={() => setShowWaSecrets((p) => !p)}
                aria-label={showWaSecrets ? 'Hide tokens' : 'Show tokens'}
                className="text-[#57534E] hover:text-[#141311] inline-flex items-center gap-1 cursor-pointer"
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
              className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="wa-secret" className="block font-bold text-[#3D3A35] mb-1">
              Meta App Secret
            </label>
            <input
              id="wa-secret"
              type={showWaSecrets ? 'text' : 'password'}
              value={appSecret}
              onChange={(e) => setAppSecret(e.target.value)}
              placeholder="Leave blank to keep existing secret"
              className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="wa-verify" className="block font-bold text-[#3D3A35] mb-1">
              Webhook Verify Token
            </label>
            <input
              id="wa-verify"
              type={showWaSecrets ? 'text' : 'password'}
              value={verifyToken}
              onChange={(e) => setVerifyToken(e.target.value)}
              placeholder="Custom verification token"
              className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="wa-perm-tpl" className="block font-bold text-[#3D3A35] mb-1">
              Call Permission Template Name
            </label>
            <input
              id="wa-perm-tpl"
              type="text"
              value={callPermissionTemplateName}
              onChange={(e) => setCallPermissionTemplateName(e.target.value)}
              className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="wa-missed-tpl" className="block font-bold text-[#3D3A35] mb-1">
              Missed-Call Callback Template Name
            </label>
            <input
              id="wa-missed-tpl"
              type="text"
              value={missedCallTemplateName}
              onChange={(e) => setMissedCallTemplateName(e.target.value)}
              className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={savingWa}
            className="px-5 py-2.5 rounded-xl bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] font-extrabold disabled:opacity-50 cursor-pointer"
          >
            {savingWa ? 'Saving...' : 'Save WhatsApp Config'}
          </button>
        </div>
      </form>

      {/* CRM Webhooks */}
      <div className="bg-white rounded-2xl p-6 border border-[#E6E0D6] space-y-5 text-xs">
        <div className="flex items-center gap-2 pb-3 border-b border-[#E6E0D6]">
          <Webhook className="w-4 h-4 text-[#D94E28]" />
          <h3 className="text-sm font-bold text-[#141311]">CRM &amp; Automation Webhooks</h3>
        </div>

        <form onSubmit={handleCreateWebhook} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
            <label htmlFor="hook-name" className="block font-bold text-[#3D3A35] mb-1">
              Endpoint Name *
            </label>
            <input
              id="hook-name"
              type="text"
              required
              value={hookName}
              onChange={(e) => setHookName(e.target.value)}
              placeholder="e.g. HubSpot Lead Sync"
              className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
            />
          </div>
          <div className="md:col-span-4">
            <label htmlFor="hook-url" className="block font-bold text-[#3D3A35] mb-1">
              Public HTTPS URL *
            </label>
            <input
              id="hook-url"
              type="url"
              required
              value={hookUrl}
              onChange={(e) => setHookUrl(e.target.value)}
              placeholder="https://crm.example.com/webhooks/talknex"
              className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
            />
          </div>
          <div className="md:col-span-3">
            <label htmlFor="hook-secret" className="block font-bold text-[#3D3A35] mb-1">
              Signing Secret (Optional)
            </label>
            <div className="relative">
              <input
                id="hook-secret"
                type={showHookSecret ? 'text' : 'password'}
                value={hookSecret}
                onChange={(e) => setHookSecret(e.target.value)}
                placeholder="Auto-generated if empty"
                className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 pr-9 text-[#141311] focus:border-[#D94E28] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowHookSecret((prev) => !prev)}
                aria-label={showHookSecret ? 'Hide signing secret' : 'Show signing secret'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#78716C] hover:text-[#141311] p-1 cursor-pointer"
              >
                {showHookSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={savingHook}
              className="w-full py-2.5 px-3 rounded-xl bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
        </form>

        {webhooks.length === 0 ? (
          <div className="p-8 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] text-center space-y-1.5">
            <Blocks className="w-7 h-7 text-[#78716C] mx-auto" />
            <p className="font-bold text-[#3D3A35]">No CRM webhooks configured</p>
            <p className="text-[11px] text-[#78716C]">
              Add an HTTPS endpoint above to receive real-time qualified lead and call completion events.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E6E0D6] rounded-xl bg-[#FAF8F5] border border-[#E6E0D6]">
            {webhooks.map((hook) => (
              <div key={hook.id} className="p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-bold text-[#141311]">{hook.name}</div>
                  <div className="text-[11px] font-mono text-[#57534E] truncate">{hook.url}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setDeletingHook(hook)}
                  aria-label={`Delete ${hook.name}`}
                  className="p-1.5 rounded-lg bg-red-50 hover:bg-rose-500/20 text-[#B91C1C] cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Recent Webhook Deliveries & 1-Click Retry */}
        <div className="pt-4 border-t border-[#E6E0D6] space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-[#141311]">Recent Event Deliveries ({deliveries.length})</h4>
            <button
              type="button"
              onClick={loadData}
              className="text-[11px] font-semibold text-[#D94E28] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              Refresh
            </button>
          </div>
          {deliveries.length === 0 ? (
            <p className="text-[11px] text-[#78716C]">
              No outbound webhook deliveries recorded yet. Events fire automatically when calls finish or leads qualify.
            </p>
          ) : (
            <div className="divide-y divide-[#E6E0D6] rounded-xl border border-[#E6E0D6] overflow-hidden">
              {deliveries.slice(0, 10).map((d) => (
                <div key={d.id} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#FAF8F5]">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-[#141311]">{d.eventType}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          d.status === 'DELIVERED'
                            ? 'bg-[#ECFDF3] text-[#166534] border-[#BBF7D0]'
                            : d.status === 'DLQ'
                            ? 'bg-red-50 text-[#B91C1C] border-red-200'
                            : 'bg-amber-50 text-[#B45309] border-amber-200'
                        }`}
                      >
                        {d.status}
                      </span>
                      {d.lastHttpStatus && (
                        <span className="text-[10px] font-mono text-[#78716C]">HTTP {d.lastHttpStatus}</span>
                      )}
                    </div>
                    {d.lastError && (
                      <p className="text-[11px] text-[#B91C1C] mt-0.5 truncate">{d.lastError}</p>
                    )}
                  </div>
                  {(d.status === 'DLQ' || d.status === 'RETRYING') && (
                    <button
                      type="button"
                      disabled={retryingId === d.id}
                      onClick={() => handleRetryDelivery(d.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#141311] text-[#FAF8F5] text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3 h-3 ${retryingId === d.id ? 'animate-spin' : ''}`} />
                      <span>{retryingId === d.id ? 'Retrying...' : 'Retry Now'}</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {deletingHook && (
        <div className="fixed inset-0 z-50 bg-[#141311]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E6E0D6] p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-extrabold text-[#141311]">
              Remove webhook &ldquo;{deletingHook.name}&rdquo;?
            </h3>
            <p className="text-xs text-[#57534E]">
              Future qualified leads and call completion events will no longer be pushed to {deletingHook.url}.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#E6E0D6]">
              <button
                type="button"
                onClick={() => setDeletingHook(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#57534E] hover:text-[#141311] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteWebhook}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-[#B91C1C] text-white text-xs font-bold cursor-pointer"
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
