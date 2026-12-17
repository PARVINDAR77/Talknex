'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Blocks,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Link2,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCw,
  Terminal,
  Trash2,
  Webhook
} from 'lucide-react';
import type { WebhookEndpointModel } from '@talknex/shared';
import type { ManageWebsiteWidgetResponse } from '@talknex/contracts';
import {
  portalApi,
  type ConvozaBridgeConfigData,
  type PortalWebhookDelivery
} from '../../../services/portal';
import { AgentToolsPanel } from '../../../components/portal/AgentToolsPanel';

export default function PortalIntegrationsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingWidget, setSavingWidget] = useState(false);
  const [rotatingKey, setRotatingKey] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [savingBridge, setSavingBridge] = useState(false);
  const [savingWa, setSavingWa] = useState(false);
  const [savingHook, setSavingHook] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Website Embed <script> & API state
  const [widgetData, setWidgetData] = useState<ManageWebsiteWidgetResponse | null>(null);
  const [widgetEnabled, setWidgetEnabled] = useState(true);
  const [widgetDefaultAgentId, setWidgetDefaultAgentId] = useState('');
  const [widgetOriginsText, setWidgetOriginsText] = useState('');
  const [widgetAllowAnyOrigin, setWidgetAllowAnyOrigin] = useState(false);
  const [widgetBrandTitle, setWidgetBrandTitle] = useState('EmperorNexus AI');
  const [widgetWelcomeMsg, setWidgetWelcomeMsg] = useState(
    'Hi! Ask a question, start a voice call, or request a callback on WhatsApp.'
  );
  const [widgetAccentColor, setWidgetAccentColor] = useState('#963DFF');
  const [widgetPosition, setWidgetPosition] = useState<'left' | 'right'>('right');
  const [widgetEnableChat, setWidgetEnableChat] = useState(true);
  const [widgetEnableCallNow, setWidgetEnableCallNow] = useState(true);
  const [widgetEnableVoice, setWidgetEnableVoice] = useState(true);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [copiedWidgetKey, setCopiedWidgetKey] = useState(false);

  // CONVOZA WhatsApp Bridge form
  const [bridgeMeta, setBridgeMeta] = useState<ConvozaBridgeConfigData | null>(null);
  const [bridgeEnabled, setBridgeEnabled] = useState(false);
  const [convozaBaseUrl, setConvozaBaseUrl] = useState('https://convoza.emperorsmartsolutions.com');
  const [convozaOrgId, setConvozaOrgId] = useState('');
  const [bridgePhoneNumberId, setBridgePhoneNumberId] = useState('');
  const [bridgeSecret, setBridgeSecret] = useState('');
  const [showBridgeSecret, setShowBridgeSecret] = useState(false);
  const [revealedBridgeSecret, setRevealedBridgeSecret] = useState<string | null>(null);
  const [syncCallSummaries, setSyncCallSummaries] = useState(true);
  const [routeBrochureViaConvoza, setRouteBrochureViaConvoza] = useState(true);
  const [copiedWorkspaceId, setCopiedWorkspaceId] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);

  // WhatsApp form
  const [wabaId, setWabaId] = useState('');
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [displayPhoneNumber, setDisplayPhoneNumber] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [appSecret, setAppSecret] = useState('');
  const [verifyToken, setVerifyToken] = useState('');
  const [showWaSecrets, setShowWaSecrets] = useState(false);
  const [callPermissionTemplateName, setCallPermissionTemplateName] = useState(
    'call_now_permission_request'
  );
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

  const applyWidgetResponse = (res: ManageWebsiteWidgetResponse) => {
    setWidgetData(res);
    const c = res.config;
    setWidgetEnabled(Boolean(c.enabled));
    setWidgetDefaultAgentId(c.defaultAgentId || '');
    setWidgetOriginsText((c.allowedOrigins || []).join('\n'));
    setWidgetAllowAnyOrigin(Boolean(c.allowAnyOrigin));
    setWidgetBrandTitle(c.brandTitle || 'EmperorNexus AI');
    setWidgetWelcomeMsg(
      c.welcomeMessage ||
        'Hi! Ask a question, start a voice call, or request a callback on WhatsApp.'
    );
    setWidgetAccentColor(c.accentColor || '#963DFF');
    setWidgetPosition(c.position === 'left' ? 'left' : 'right');
    setWidgetEnableChat(Boolean(c.enableAiChat));
    setWidgetEnableCallNow(Boolean(c.enableCallNow));
    setWidgetEnableVoice(Boolean(c.enableVoiceCall));
  };

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [widgetRes, bridge, wa, hooks, deliveryRes] = await Promise.all([
        portalApi.getWidgetConfig().catch(() => null),
        portalApi.getConvozaBridgeConfig().catch(() => null),
        portalApi.getWhatsAppConfig().catch(() => null),
        portalApi.listWebhookEndpoints().catch(() => []),
        portalApi.listWebhookDeliveries().catch(() => ({ items: [], total: 0 }))
      ]);
      if (widgetRes) {
        applyWidgetResponse(widgetRes);
      }
      if (bridge) {
        setBridgeMeta(bridge);
        setBridgeEnabled(Boolean(bridge.enabled));
        setConvozaBaseUrl(bridge.convozaBaseUrl || 'https://convoza.emperorsmartsolutions.com');
        setConvozaOrgId(bridge.convozaOrgId || '');
        setBridgePhoneNumberId(bridge.defaultPhoneNumberId || '');
        setSyncCallSummaries(Boolean(bridge.syncCallSummaries));
        setRouteBrochureViaConvoza(Boolean(bridge.routeBrochureViaConvoza));
      }
      if (wa) {
        setWabaId(wa.wabaId || '');
        setPhoneNumberId(wa.phoneNumberId || '');
        setDisplayPhoneNumber(wa.displayPhoneNumber || '');
        setCallPermissionTemplateName(
          wa.callPermissionTemplateName || 'call_now_permission_request'
        );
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

  const handleSaveWidget = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingWidget(true);
    try {
      const parsedOrigins = widgetOriginsText
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const updated = await portalApi.updateWidgetConfig({
        enabled: widgetEnabled,
        defaultAgentId: widgetDefaultAgentId || null,
        allowedOrigins: parsedOrigins,
        allowAnyOrigin: widgetAllowAnyOrigin,
        brandTitle: widgetBrandTitle.trim() || 'EmperorNexus AI',
        welcomeMessage:
          widgetWelcomeMsg.trim() ||
          'Hi! Ask a question, start a voice call, or request a callback on WhatsApp.',
        accentColor: /^#[0-9A-Fa-f]{6}$/.test(widgetAccentColor.trim())
          ? widgetAccentColor.trim()
          : '#963DFF',
        position: widgetPosition,
        enableAiChat: widgetEnableChat,
        enableCallNow: widgetEnableCallNow,
        enableVoiceCall: widgetEnableVoice
      });
      applyWidgetResponse(updated);
      showToast('Website embed script settings saved.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save website embed settings.');
    } finally {
      setSavingWidget(false);
    }
  };

  const handleRotateWidgetKey = async () => {
    setRotatingKey(true);
    try {
      const updated = await portalApi.rotateWidgetKey();
      applyWidgetResponse(updated);
      setConfirmRotate(false);
      showToast('New public widget key generated. Update the script tag on your website.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to rotate widget key.');
    } finally {
      setRotatingKey(false);
    }
  };

  const handleCopyText = async (
    value: string,
    kind: 'workspace' | 'key' | 'snippet' | 'widgetKey'
  ) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      if (kind === 'workspace') {
        setCopiedWorkspaceId(true);
        setTimeout(() => setCopiedWorkspaceId(false), 2000);
        showToast('EmperorNexus Workspace ID copied.');
      } else if (kind === 'snippet') {
        setCopiedSnippet(true);
        setTimeout(() => setCopiedSnippet(false), 2000);
        showToast('Embed <script> snippet copied.');
      } else if (kind === 'widgetKey') {
        setCopiedWidgetKey(true);
        setTimeout(() => setCopiedWidgetKey(false), 2000);
        showToast('Public Widget Key copied.');
      } else {
        setCopiedKey(true);
        setTimeout(() => setCopiedKey(false), 2000);
        showToast('Shared pairing key copied.');
      }
    } catch {
      showToast('Copy failed. Please copy the text manually.');
    }
  };

  const handleGenerateBridgeKey = () => {
    const bytes = new Uint8Array(32);
    window.crypto.getRandomValues(bytes);
    const keyHex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    setBridgeSecret(keyHex);
    setShowBridgeSecret(true);
    setRevealedBridgeSecret(keyHex);
    showToast('New pairing key generated. Copy it into CONVOZA and save.');
  };

  const handleSaveConvozaBridge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convozaOrgId.trim()) {
      showToast('Enter your CONVOZA Workspace ID before saving.');
      return;
    }
    setSavingBridge(true);
    try {
      const saved = await portalApi.upsertConvozaBridgeConfig({
        enabled: bridgeEnabled,
        convozaBaseUrl: convozaBaseUrl.trim() || 'https://convoza.emperorsmartsolutions.com',
        convozaOrgId: convozaOrgId.trim(),
        defaultPhoneNumberId: bridgePhoneNumberId.trim() || null,
        ...(bridgeSecret.trim() ? { bridgeSecret: bridgeSecret.trim() } : {}),
        syncCallSummaries,
        routeBrochureViaConvoza
      });
      setBridgeMeta(saved);
      setBridgeEnabled(Boolean(saved.enabled));
      setConvozaBaseUrl(saved.convozaBaseUrl);
      setConvozaOrgId(saved.convozaOrgId);
      setBridgePhoneNumberId(saved.defaultPhoneNumberId || '');
      setSyncCallSummaries(Boolean(saved.syncCallSummaries));
      setRouteBrochureViaConvoza(Boolean(saved.routeBrochureViaConvoza));
      if (saved.generatedBridgeSecret) {
        setRevealedBridgeSecret(saved.generatedBridgeSecret);
      } else if (bridgeSecret.trim()) {
        setRevealedBridgeSecret(bridgeSecret.trim());
      }
      setBridgeSecret('');
      setShowBridgeSecret(false);
      showToast('CONVOZA WhatsApp Bridge settings saved.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save CONVOZA Bridge settings.');
    } finally {
      setSavingBridge(false);
    }
  };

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

  const embedSnippet =
    widgetData?.embedSnippet ||
    `<script\n  src="https://emperornexus.com/embed/widget.js"\n  data-widget-key="${widgetData?.config?.publicKey || 'enx_pub_...'}"\n  async\n></script>`;

  const apiBaseUrl = widgetData?.apiBaseUrl || 'https://emperornexus.com';

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-10">
      {toast && (
        <div className="p-3.5 rounded-xl bg-[#141311] text-[#FAF8F5] text-xs font-extrabold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <div>
        <h2 className="text-xl font-extrabold text-[#141311] tracking-tight">Integrations</h2>
        <p className="text-xs text-[#57534E] mt-0.5">
          Embed EmperorNexus AI Chat, Call Now, and Voice on your website, pair WhatsApp, and connect CRM webhooks.
        </p>
      </div>

      {/* Website Embed <script> & API */}
      <form
        onSubmit={handleSaveWidget}
        autoComplete="off"
        className="bg-white rounded-2xl p-6 border border-[#E6E0D6] space-y-5 text-xs"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E6E0D6]">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Code2 className="w-4 h-4 text-[#963DFF]" />
              <h3 className="text-sm font-bold text-[#141311]">
                Website Embed &lt;script&gt; &amp; API
              </h3>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                  widgetEnabled
                    ? 'bg-[#ECFDF3] text-[#166534] border-[#BBF7D0]'
                    : 'bg-[#FAF8F5] text-[#57534E] border-[#E6E0D6]'
                }`}
              >
                {widgetEnabled ? 'Active' : 'Paused'}
              </span>
            </div>
            <p className="text-[11px] text-[#57534E]">
              Paste this single script before &lt;/body&gt; on any external website to launch AI Chat, WhatsApp Call Now, and Live Voice.
            </p>
          </div>
          <label className="flex items-center gap-2 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={widgetEnabled}
              onChange={(e) => setWidgetEnabled(e.target.checked)}
              className="rounded accent-[#963DFF]"
            />
            <span className="font-semibold text-[#141311]">Enable Website Widget</span>
          </label>
        </div>

        {/* Ready-to-copy <script> snippet */}
        <div className="rounded-xl bg-[#0B0B10] border border-[#232332] p-4 space-y-3 text-[#F5F5F7]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#B06EFF]" />
              <span className="font-bold text-xs">Copy-Paste Website Snippet</span>
            </div>
            <button
              type="button"
              onClick={() => handleCopyText(embedSnippet, 'snippet')}
              className="px-3 py-1.5 rounded-lg bg-[#963DFF] hover:bg-[#7F22FE] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedSnippet ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedSnippet ? 'Copied' : 'Copy <script>'}</span>
            </button>
          </div>
          <pre className="p-3 rounded-lg bg-[#050507] border border-white/[0.08] font-mono text-[11px] text-[#B06EFF] overflow-x-auto leading-relaxed">
            {embedSnippet}
          </pre>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
            <div className="min-w-0">
              <span className="text-[10px] uppercase tracking-wider text-[#7E7E92] block">
                Public Widget Key (X-Widget-Key)
              </span>
              <span className="font-mono text-xs text-[#F5F5F7] truncate block">
                {widgetData?.config?.publicKey || 'Generating...'}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleCopyText(widgetData?.config?.publicKey || '', 'widgetKey')}
                className="px-3 py-1.5 rounded-lg bg-[#161620] border border-white/[0.12] hover:border-[#963DFF] text-[#F5F5F7] font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedWidgetKey ? <Check className="w-3.5 h-3.5 text-[#10B981]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedWidgetKey ? 'Copied' : 'Copy Key'}</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmRotate(true)}
                className="px-3 py-1.5 rounded-lg bg-[#161620] border border-white/[0.12] hover:border-amber-400 text-amber-300 font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Rotate Key</span>
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="widget-agent" className="block font-bold text-[#3D3A35] mb-1">
              Default AI Agent
            </label>
            <select
              id="widget-agent"
              value={widgetDefaultAgentId}
              onChange={(e) => setWidgetDefaultAgentId(e.target.value)}
              className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#963DFF] focus:outline-none"
            >
              <option value="">Auto-select first active workspace agent</option>
              {(widgetData?.availableAgents || []).map((ag) => (
                <option key={ag.id} value={ag.id}>
                  {ag.name} ({ag.languagePrimary}){ag.isActive ? '' : ' · Inactive'}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="widget-title" className="block font-bold text-[#3D3A35] mb-1">
              Widget Header Title
            </label>
            <input
              id="widget-title"
              type="text"
              value={widgetBrandTitle}
              onChange={(e) => setWidgetBrandTitle(e.target.value)}
              placeholder="EmperorNexus AI"
              className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#963DFF] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label htmlFor="widget-welcome" className="block font-bold text-[#3D3A35] mb-1">
              Welcome Message
            </label>
            <input
              id="widget-welcome"
              type="text"
              value={widgetWelcomeMsg}
              onChange={(e) => setWidgetWelcomeMsg(e.target.value)}
              className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#963DFF] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="widget-accent" className="block font-bold text-[#3D3A35] mb-1">
                Accent Color
              </label>
              <input
                id="widget-accent"
                type="text"
                value={widgetAccentColor}
                onChange={(e) => setWidgetAccentColor(e.target.value)}
                placeholder="#963DFF"
                className="w-full font-mono bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#963DFF] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="widget-pos" className="block font-bold text-[#3D3A35] mb-1">
                Position
              </label>
              <select
                id="widget-pos"
                value={widgetPosition}
                onChange={(e) => setWidgetPosition(e.target.value === 'left' ? 'left' : 'right')}
                className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#963DFF] focus:outline-none"
              >
                <option value="right">Bottom Right</option>
                <option value="left">Bottom Left</option>
              </select>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="widget-origins" className="block font-bold text-[#3D3A35] mb-1">
              Allowed Website Origins (one URL per line)
            </label>
            <textarea
              id="widget-origins"
              rows={3}
              value={widgetOriginsText}
              onChange={(e) => setWidgetOriginsText(e.target.value)}
              placeholder={'https://yourcompany.com\nhttps://www.yourcompany.com'}
              className="w-full font-mono bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#963DFF] focus:outline-none"
            />
            <label className="mt-2 flex items-center gap-2 cursor-pointer text-[11px] text-[#57534E]">
              <input
                type="checkbox"
                checked={widgetAllowAnyOrigin}
                onChange={(e) => setWidgetAllowAnyOrigin(e.target.checked)}
                className="rounded accent-[#963DFF]"
              />
              <span>Allow any origin / server-to-server REST API calls</span>
            </label>
          </div>

          <div className="space-y-2">
            <span className="block font-bold text-[#3D3A35]">Enabled Capabilities</span>
            <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] cursor-pointer">
              <input
                type="checkbox"
                checked={widgetEnableChat}
                onChange={(e) => setWidgetEnableChat(e.target.checked)}
                className="rounded accent-[#963DFF]"
              />
              <span className="font-semibold text-[#141311]">AI Website Chat</span>
            </label>
            <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] cursor-pointer">
              <input
                type="checkbox"
                checked={widgetEnableCallNow}
                onChange={(e) => setWidgetEnableCallNow(e.target.checked)}
                className="rounded accent-[#963DFF]"
              />
              <span className="font-semibold text-[#141311]">Call Now (WhatsApp Permission First)</span>
            </label>
            <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] cursor-pointer">
              <input
                type="checkbox"
                checked={widgetEnableVoice}
                onChange={(e) => setWidgetEnableVoice(e.target.checked)}
                className="rounded accent-[#963DFF]"
              />
              <span className="font-semibold text-[#141311]">Live Browser Voice Call</span>
            </label>
          </div>
        </div>

        {/* REST API Quick Reference */}
        <div className="p-4 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] space-y-2">
          <div className="flex items-center gap-2 font-bold text-[#141311]">
            <Terminal className="w-3.5 h-3.5 text-[#963DFF]" />
            <span>REST API Quick Reference</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-[11px] text-[#3D3A35]">
            <div className="p-2 rounded-lg bg-white border border-[#E6E0D6] truncate">
              GET {apiBaseUrl}/api/v1/widget/config
            </div>
            <div className="p-2 rounded-lg bg-white border border-[#E6E0D6] truncate">
              POST {apiBaseUrl}/api/v1/widget/chat
            </div>
            <div className="p-2 rounded-lg bg-white border border-[#E6E0D6] truncate">
              POST {apiBaseUrl}/api/v1/widget/call-now
            </div>
            <div className="p-2 rounded-lg bg-white border border-[#E6E0D6] truncate">
              POST {apiBaseUrl}/api/v1/widget/voice-token
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={savingWidget}
            className="px-5 py-2.5 rounded-xl bg-[#963DFF] hover:bg-[#7F22FE] text-white font-extrabold disabled:opacity-50 cursor-pointer"
          >
            {savingWidget ? 'Saving...' : 'Save Website Widget Settings'}
          </button>
        </div>
      </form>

      {/* CONVOZA WhatsApp Bridge */}
      <form
        onSubmit={handleSaveConvozaBridge}
        autoComplete="off"
        className="bg-white rounded-2xl p-6 border border-[#E6E0D6] space-y-4 text-xs"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E6E0D6]">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Link2 className="w-4 h-4 text-[#963DFF]" />
              <h3 className="text-sm font-bold text-[#141311]">CONVOZA WhatsApp Bridge</h3>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                  bridgeMeta?.enabled && bridgeMeta?.lastVerifiedAt
                    ? 'bg-[#ECFDF3] text-[#166534] border-[#BBF7D0]'
                    : bridgeMeta?.configured && bridgeMeta?.enabled
                    ? 'bg-amber-50 text-[#B45309] border-amber-200'
                    : 'bg-[#FAF8F5] text-[#57534E] border-[#E6E0D6]'
                }`}
              >
                {bridgeMeta?.enabled && bridgeMeta?.lastVerifiedAt
                  ? 'Paired & Verified'
                  : bridgeMeta?.configured && bridgeMeta?.enabled
                  ? 'Saved — Awaiting Handshake'
                  : bridgeMeta?.configured
                  ? 'Paused'
                  : 'Not Paired'}
              </span>
            </div>
            <p className="text-[11px] text-[#57534E]">
              Deliver Call Now WhatsApp permission messages, launch AI voice calls from WhatsApp threads, and send brochures automatically.
            </p>
          </div>
          <label className="flex items-center gap-2 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={bridgeEnabled}
              onChange={(e) => setBridgeEnabled(e.target.checked)}
              className="rounded accent-[#963DFF]"
            />
            <span className="font-semibold text-[#141311]">Enable Bridge</span>
          </label>
        </div>

        <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-[#3D3A35]">EmperorNexus Workspace ID</div>
            <div className="text-xs font-mono text-[#141311] truncate mt-0.5">
              {bridgeMeta?.organizationId || 'Loading workspace ID...'}
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 sm:gap-3 shrink-0">
            {bridgeMeta?.lastVerifiedAt && (
              <span className="text-[11px] text-[#57534E]">
                Last verified {new Date(bridgeMeta.lastVerifiedAt).toLocaleString()}
              </span>
            )}
            <button
              type="button"
              disabled={!bridgeMeta?.organizationId}
              onClick={() => handleCopyText(bridgeMeta?.organizationId || '', 'workspace')}
              className="px-3 py-1.5 rounded-lg bg-white border border-[#E6E0D6] hover:border-[#963DFF] text-[#141311] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {copiedWorkspaceId ? <Check className="w-3.5 h-3.5 text-[#166534]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedWorkspaceId ? 'Copied' : 'Copy ID'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="convoza-url" className="block font-bold text-[#3D3A35] mb-1">
              CONVOZA URL *
            </label>
            <input
              id="convoza-url"
              name="enx_convoza_url"
              type="url"
              autoComplete="off"
              required
              value={convozaBaseUrl}
              onChange={(e) => setConvozaBaseUrl(e.target.value)}
              placeholder="https://convoza.emperorsmartsolutions.com"
              className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#963DFF] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="convoza-org-id" className="block font-bold text-[#3D3A35] mb-1">
              CONVOZA Workspace ID *
            </label>
            <input
              id="convoza-org-id"
              name="enx_convoza_org_id"
              type="text"
              autoComplete="off"
              required
              value={convozaOrgId}
              onChange={(e) => setConvozaOrgId(e.target.value)}
              placeholder="Paste your CONVOZA Workspace ID"
              className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#963DFF] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="convoza-phone-id" className="block font-bold text-[#3D3A35] mb-1">
              Default WhatsApp Number ID (Optional)
            </label>
            <input
              id="convoza-phone-id"
              name="enx_convoza_phone_id"
              type="text"
              autoComplete="off"
              value={bridgePhoneNumberId}
              onChange={(e) => setBridgePhoneNumberId(e.target.value)}
              placeholder="Leave blank to use CONVOZA default"
              className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#963DFF] focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="convoza-pairing-key" className="block font-bold text-[#3D3A35]">
            Shared Pairing Key
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <input
                id="convoza-pairing-key"
                name="enx_convoza_pairing_key"
                type={showBridgeSecret ? 'text' : 'password'}
                autoComplete="new-password"
                value={bridgeSecret}
                onChange={(e) => setBridgeSecret(e.target.value)}
                placeholder={
                  bridgeMeta?.hasBridgeSecret
                    ? 'Leave blank to keep your saved pairing key'
                    : 'Enter a shared pairing key or generate a new one'
                }
                className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 pr-10 text-[#141311] focus:border-[#963DFF] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowBridgeSecret((prev) => !prev)}
                aria-label={showBridgeSecret ? 'Hide pairing key' : 'Show pairing key'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#78716C] hover:text-[#141311] p-1 cursor-pointer"
              >
                {showBridgeSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
            <button
              type="button"
              onClick={handleGenerateBridgeKey}
              className="px-4 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] hover:border-[#963DFF] text-[#141311] font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#963DFF]" />
              <span>Generate New Key</span>
            </button>
          </div>
          {revealedBridgeSecret && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-[#92400E]">
                  Copy this pairing key into your CONVOZA workspace — it is shown once for safety.
                </p>
                <p className="text-[11px] font-mono text-[#141311] truncate mt-0.5">
                  {revealedBridgeSecret}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCopyText(revealedBridgeSecret, 'key')}
                className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 hover:border-[#963DFF] text-[#141311] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                {copiedKey ? <Check className="w-3.5 h-3.5 text-[#166534]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey ? 'Copied' : 'Copy Key'}</span>
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] cursor-pointer">
            <input
              type="checkbox"
              checked={syncCallSummaries}
              onChange={(e) => setSyncCallSummaries(e.target.checked)}
              className="mt-0.5 rounded accent-[#963DFF]"
            />
            <div>
              <span className="block font-bold text-[#141311]">
                Sync AI Call Summaries to CONVOZA Inbox
              </span>
              <span className="block text-[11px] text-[#57534E] mt-0.5">
                Post call outcomes, lead score, and next actions straight onto the customer&rsquo;s WhatsApp thread.
              </span>
            </div>
          </label>

          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] cursor-pointer">
            <input
              type="checkbox"
              checked={routeBrochureViaConvoza}
              onChange={(e) => setRouteBrochureViaConvoza(e.target.checked)}
              className="mt-0.5 rounded accent-[#963DFF]"
            />
            <div>
              <span className="block font-bold text-[#141311]">
                Send WhatsApp Brochures via CONVOZA
              </span>
              <span className="block text-[11px] text-[#57534E] mt-0.5">
                Deliver plan brochures, feature cards, and setup guides through your paired CONVOZA WhatsApp number.
              </span>
            </div>
          </label>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={savingBridge}
            className="px-5 py-2.5 rounded-xl bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] font-extrabold disabled:opacity-50 cursor-pointer"
          >
            {savingBridge ? 'Saving...' : 'Save CONVOZA Bridge'}
          </button>
        </div>
      </form>

      {/* Meta WhatsApp Business Calling */}
      <form
        onSubmit={handleSaveWhatsApp}
        autoComplete="off"
        className="bg-white rounded-2xl p-6 border border-[#E6E0D6] space-y-4 text-xs"
      >
        <div className="flex items-center justify-between pb-3 border-b border-[#E6E0D6]">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#963DFF]" />
            <h3 className="text-sm font-bold text-[#141311]">Meta WhatsApp Business Calling</h3>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={callingEnabled}
              onChange={(e) => setCallingEnabled(e.target.checked)}
              className="rounded accent-[#963DFF]"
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
              name="enx_wa_waba_id"
              type="text"
              autoComplete="off"
              required
              value={wabaId}
              onChange={(e) => setWabaId(e.target.value)}
              placeholder="e.g. 104829104810"
              className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#963DFF] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="wa-phone-id" className="block font-bold text-[#3D3A35] mb-1">
              Phone Number ID *
            </label>
            <input
              id="wa-phone-id"
              name="enx_wa_phone_id"
              type="text"
              autoComplete="off"
              required
              value={phoneNumberId}
              onChange={(e) => setPhoneNumberId(e.target.value)}
              placeholder="e.g. 394810294812"
              className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#963DFF] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="wa-display-phone" className="block font-bold text-[#3D3A35] mb-1">
              Display Business Number *
            </label>
            <input
              id="wa-display-phone"
              name="enx_wa_display_phone"
              type="text"
              autoComplete="off"
              required
              value={displayPhoneNumber}
              onChange={(e) => setDisplayPhoneNumber(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#963DFF] focus:outline-none"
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
              name="enx_wa_access_token"
              type={showWaSecrets ? 'text' : 'password'}
              autoComplete="new-password"
              value={accessToken}
              onChange={(e) => setAccessToken(e.target.value)}
              placeholder="Leave blank to keep existing token"
              className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#963DFF] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="wa-secret" className="block font-bold text-[#3D3A35] mb-1">
              Meta App Secret
            </label>
            <input
              id="wa-secret"
              name="enx_wa_app_secret"
              type={showWaSecrets ? 'text' : 'password'}
              autoComplete="new-password"
              value={appSecret}
              onChange={(e) => setAppSecret(e.target.value)}
              placeholder="Leave blank to keep existing secret"
              className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#963DFF] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="wa-verify" className="block font-bold text-[#3D3A35] mb-1">
              Webhook Verify Token
            </label>
            <input
              id="wa-verify"
              name="enx_wa_verify_token"
              type={showWaSecrets ? 'text' : 'password'}
              autoComplete="new-password"
              value={verifyToken}
              onChange={(e) => setVerifyToken(e.target.value)}
              placeholder="Custom verification token"
              className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#963DFF] focus:outline-none"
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
              name="enx_wa_call_perm_tpl"
              type="text"
              autoComplete="off"
              value={callPermissionTemplateName}
              onChange={(e) => setCallPermissionTemplateName(e.target.value)}
              className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#963DFF] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="wa-missed-tpl" className="block font-bold text-[#3D3A35] mb-1">
              Missed-Call Callback Template Name
            </label>
            <input
              id="wa-missed-tpl"
              name="enx_wa_missed_call_tpl"
              type="text"
              autoComplete="off"
              value={missedCallTemplateName}
              onChange={(e) => setMissedCallTemplateName(e.target.value)}
              className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#963DFF] focus:outline-none"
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
          <Webhook className="w-4 h-4 text-[#963DFF]" />
          <h3 className="text-sm font-bold text-[#141311]">CRM &amp; Automation Webhooks</h3>
        </div>

        <form onSubmit={handleCreateWebhook} autoComplete="off" className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
            <label htmlFor="hook-name" className="block font-bold text-[#3D3A35] mb-1">
              Endpoint Name *
            </label>
            <input
              id="hook-name"
              name="enx_webhook_name"
              type="text"
              autoComplete="off"
              required
              value={hookName}
              onChange={(e) => setHookName(e.target.value)}
              placeholder="e.g. HubSpot Lead Sync"
              className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#963DFF] focus:outline-none"
            />
          </div>
          <div className="md:col-span-4">
            <label htmlFor="hook-url" className="block font-bold text-[#3D3A35] mb-1">
              Public HTTPS URL *
            </label>
            <input
              id="hook-url"
              name="enx_webhook_url"
              type="url"
              autoComplete="off"
              required
              value={hookUrl}
              onChange={(e) => setHookUrl(e.target.value)}
              placeholder="https://crm.example.com/webhooks/emperornexus"
              className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#963DFF] focus:outline-none"
            />
          </div>
          <div className="md:col-span-3">
            <label htmlFor="hook-secret" className="block font-bold text-[#3D3A35] mb-1">
              Signing Secret (Optional)
            </label>
            <div className="relative">
              <input
                id="hook-secret"
                name="enx_webhook_secret"
                type={showHookSecret ? 'text' : 'password'}
                autoComplete="new-password"
                value={hookSecret}
                onChange={(e) => setHookSecret(e.target.value)}
                placeholder="Auto-generated if empty"
                className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 pr-9 text-[#141311] focus:border-[#963DFF] focus:outline-none"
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

        <div className="pt-4 border-t border-[#E6E0D6] space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-[#141311]">Recent Event Deliveries ({deliveries.length})</h4>
            <button
              type="button"
              onClick={loadData}
              className="text-[11px] font-semibold text-[#963DFF] hover:underline inline-flex items-center gap-1 cursor-pointer"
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

      <AgentToolsPanel />

      {confirmRotate && (
        <div className="fixed inset-0 z-50 bg-[#141311]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E6E0D6] p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-extrabold text-[#141311]">
              Rotate Public Widget Key?
            </h3>
            <p className="text-xs text-[#57534E]">
              Generating a new key will immediately invalidate the previous <code className="font-mono">enx_pub_...</code> key. Make sure to update your website&rsquo;s &lt;script&gt; snippet right after rotating.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#E6E0D6]">
              <button
                type="button"
                onClick={() => setConfirmRotate(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#57534E] hover:text-[#141311] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={rotatingKey}
                onClick={handleRotateWidgetKey}
                className="px-4 py-2 rounded-xl bg-[#963DFF] hover:bg-[#7F22FE] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {rotatingKey ? 'Rotating...' : 'Rotate Key'}
              </button>
            </div>
          </div>
        </div>
      )}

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
