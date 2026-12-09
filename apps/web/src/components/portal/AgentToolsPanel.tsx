'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  PackageSearch,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Store,
  Trash2,
  Wrench
} from 'lucide-react';
import {
  portalApi,
  type AgentApiToolItem,
  type AgentApiToolTestResult
} from '../../services/portal';

type PresetChoice = 'SHOPIFY_ORDER_LOOKUP' | 'WOOCOMMERCE_ORDER_LOOKUP' | 'CUSTOM_REST';

export function AgentToolsPanel() {
  const [tools, setTools] = useState<AgentApiToolItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [preset, setPreset] = useState<PresetChoice>('SHOPIFY_ORDER_LOOKUP');
  const [storeDomain, setStoreDomain] = useState('');
  const [toolName, setToolName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [description, setDescription] = useState('');
  const [httpMethod, setHttpMethod] = useState<'GET' | 'POST'>('GET');
  const [endpointUrl, setEndpointUrl] = useState('');
  const [authType, setAuthType] = useState<'NONE' | 'BEARER' | 'API_KEY_HEADER' | 'BASIC'>('API_KEY_HEADER');
  const [authHeaderName, setAuthHeaderName] = useState('X-Shopify-Access-Token');
  const [authSecret, setAuthSecret] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [responseFieldsInput, setResponseFieldsInput] = useState('');
  const [requireVerifiedPhone, setRequireVerifiedPhone] = useState(true);

  const [testingTool, setTestingTool] = useState<AgentApiToolItem | null>(null);
  const [testOrderId, setTestOrderId] = useState('1042');
  const [testCallerPhone, setTestCallerPhone] = useState('+919876543210');
  const [runningTest, setRunningTest] = useState(false);
  const [testResult, setTestResult] = useState<AgentApiToolTestResult | null>(null);
  const [deletingTool, setDeletingTool] = useState<AgentApiToolItem | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadTools = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await portalApi.listAgentTools();
      setTools(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load live lookup connections.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTools();
  }, []);

  const handlePresetSwitch = (next: PresetChoice) => {
    setPreset(next);
    if (next === 'SHOPIFY_ORDER_LOOKUP') {
      setAuthType('API_KEY_HEADER');
      setAuthHeaderName('X-Shopify-Access-Token');
      setHttpMethod('GET');
    } else if (next === 'WOOCOMMERCE_ORDER_LOOKUP') {
      setAuthType('BASIC');
      setAuthHeaderName('');
      setHttpMethod('GET');
    } else {
      setAuthType('BEARER');
      setAuthHeaderName('');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const fields = responseFieldsInput
        .split(',')
        .map((f) => f.trim())
        .filter(Boolean);

      await portalApi.createAgentTool({
        presetType: preset,
        ...(storeDomain.trim() ? { storeDomain: storeDomain.trim() } : {}),
        ...(toolName.trim() ? { name: toolName.trim().toLowerCase() } : {}),
        ...(displayName.trim() ? { displayName: displayName.trim() } : {}),
        ...(description.trim() ? { description: description.trim() } : {}),
        httpMethod,
        ...(endpointUrl.trim() ? { endpointUrl: endpointUrl.trim() } : {}),
        authType,
        ...(authHeaderName.trim() ? { authHeaderName: authHeaderName.trim() } : {}),
        ...(authSecret.trim() ? { authSecret: authSecret.trim() } : {}),
        ...(fields.length > 0 ? { responseFields: fields } : {}),
        requireVerifiedPhone
      });

      setStoreDomain('');
      setToolName('');
      setDisplayName('');
      setDescription('');
      setEndpointUrl('');
      setAuthSecret('');
      setResponseFieldsInput('');
      notify('Live lookup connected! Both Voice Calls and WhatsApp Chat can now use it.');
      await loadTools();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save live lookup.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (tool: AgentApiToolItem) => {
    try {
      await portalApi.updateAgentTool(tool.id, { isActive: !tool.isActive });
      await loadTools();
      notify(`${tool.displayName} ${tool.isActive ? 'paused' : 'enabled'}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update lookup status.');
    }
  };

  const handleDelete = async () => {
    if (!deletingTool) return;
    try {
      await portalApi.deleteAgentTool(deletingTool.id);
      setDeletingTool(null);
      notify('Live lookup removed.');
      await loadTools();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete lookup.');
    }
  };

  const handleRunTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testingTool) return;
    setRunningTest(true);
    setTestResult(null);
    try {
      const res = await portalApi.testAgentTool(testingTool.id, {
        arguments: { order_id: testOrderId.trim() },
        callerPhone: testCallerPhone.trim()
      });
      setTestResult(res);
    } catch (err) {
      setTestResult({
        ok: false,
        toolName: testingTool.name,
        displayName: testingTool.displayName,
        statusCode: null,
        durationMs: 0,
        summaryText: err instanceof Error ? err.message : 'Test lookup failed.'
      });
    } finally {
      setRunningTest(false);
    }
  };

  return (
    <div className="rounded-2xl bg-white border border-[#E6E0D6] p-6 space-y-5 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#FFF4EE] border border-[#FFD6C2] flex items-center justify-center text-[#EA580C] shrink-0">
            <PackageSearch className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-[#141311]">
              Live Order &amp; Business Lookups
            </h2>
            <p className="text-xs text-[#57534E] mt-0.5">
              Connect Shopify, WooCommerce, or your business system once — your AI checks live order status, shipping tracking, and customer records across both WhatsApp Chat and Voice Calls.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadTools}
          className="px-3 py-1.5 rounded-xl border border-[#E6E0D6] text-xs font-semibold text-[#57534E] hover:text-[#141311] inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {toast && (
        <div className="rounded-xl bg-[#ECFDF3] border border-[#BBF7D0] px-4 py-2.5 text-xs font-semibold text-[#166534] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs font-semibold text-[#B91C1C]">
          {error}
        </div>
      )}

      {/* 1-Click Presets */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          {
            id: 'SHOPIFY_ORDER_LOOKUP' as PresetChoice,
            label: 'Shopify Store',
            sub: 'Live order & tracking lookup',
            icon: ShoppingBag
          },
          {
            id: 'WOOCOMMERCE_ORDER_LOOKUP' as PresetChoice,
            label: 'WooCommerce Store',
            sub: 'WordPress store order check',
            icon: Store
          },
          {
            id: 'CUSTOM_REST' as PresetChoice,
            label: 'Custom Business Link',
            sub: 'Connect your own order or CRM system',
            icon: Wrench
          }
        ].map((item) => {
          const Icon = item.icon;
          const active = preset === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handlePresetSwitch(item.id)}
              className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                active
                  ? 'border-[#EA580C] bg-[#FFF8F5] ring-1 ring-[#EA580C]/20'
                  : 'border-[#E6E0D6] bg-[#FAF8F5] hover:border-[#D6CEC2]'
              }`}
            >
              <div className="flex items-center gap-2">
                <Icon className={`w-4 h-4 ${active ? 'text-[#EA580C]' : 'text-[#78716C]'}`} />
                <span className="text-xs font-bold text-[#141311]">{item.label}</span>
              </div>
              <p className="text-[11px] text-[#78716C] mt-1">{item.sub}</p>
            </button>
          );
        })}
      </div>

      {/* Add Lookup Form */}
      <form onSubmit={handleCreate} autoComplete="off" className="rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {preset !== 'CUSTOM_REST' ? (
            <div>
              <label className="block text-[11px] font-bold text-[#141311] mb-1">
                {preset === 'SHOPIFY_ORDER_LOOKUP' ? 'Shopify Store Domain' : 'WooCommerce Store Domain'}
              </label>
              <input
                name="talknex_tool_store_domain"
                type="text"
                autoComplete="off"
                required
                value={storeDomain}
                onChange={(e) => setStoreDomain(e.target.value)}
                placeholder={preset === 'SHOPIFY_ORDER_LOOKUP' ? 'yourstore.myshopify.com' : 'yourstore.com'}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E6E0D6] text-xs text-[#141311]"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="block text-[11px] font-bold text-[#141311] mb-1">Lookup Title</label>
                <input
                  name="talknex_tool_display_name"
                  type="text"
                  autoComplete="off"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Check Order Status"
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#E6E0D6] text-xs text-[#141311]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#141311] mb-1">
                  Short Action Name (lowercase, no spaces)
                </label>
                <input
                  name="talknex_tool_name"
                  type="text"
                  autoComplete="off"
                  required
                  value={toolName}
                  onChange={(e) => setToolName(e.target.value)}
                  placeholder="check_order_status"
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#E6E0D6] text-xs text-[#141311]"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-[11px] font-bold text-[#141311] mb-1">
              {preset === 'SHOPIFY_ORDER_LOOKUP'
                ? 'Shopify Admin Access Token'
                : preset === 'WOOCOMMERCE_ORDER_LOOKUP'
                  ? 'Consumer Key & Secret (ck_xxx:cs_xxx)'
                  : 'Access Token / Key (Optional)'}
            </label>
            <div className="relative">
              <input
                name="talknex_tool_auth_secret"
                type={showSecret ? 'text' : 'password'}
                autoComplete="new-password"
                value={authSecret}
                onChange={(e) => setAuthSecret(e.target.value)}
                placeholder={
                  preset === 'SHOPIFY_ORDER_LOOKUP'
                    ? 'shpat_...'
                    : preset === 'WOOCOMMERCE_ORDER_LOOKUP'
                      ? 'ck_12345:cs_67890'
                      : 'Paste token or key'
                }
                className="w-full px-3 py-2 pr-9 rounded-xl bg-white border border-[#E6E0D6] text-xs text-[#141311]"
              />
              <button
                type="button"
                aria-label={showSecret ? 'Hide access key' : 'Show access key'}
                onClick={() => setShowSecret((s) => !s)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#78716C] hover:text-[#141311] cursor-pointer"
              >
                {showSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </div>

        {preset === 'CUSTOM_REST' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2">
              <label className="block text-[11px] font-bold text-[#141311] mb-1">
                Destination Web Address (use {'{{order_id}}'} or {'{{caller_phone}}'})
              </label>
              <input
                name="talknex_tool_endpoint_url"
                type="url"
                autoComplete="off"
                required
                value={endpointUrl}
                onChange={(e) => setEndpointUrl(e.target.value)}
                placeholder="https://store.example.com/orders?id={{order_id}}&phone={{caller_phone_10}}"
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E6E0D6] text-xs text-[#141311]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#141311] mb-1">Request Type</label>
              <select
                value={httpMethod}
                onChange={(e) => setHttpMethod(e.target.value as 'GET' | 'POST')}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E6E0D6] text-xs text-[#141311]"
              >
                <option value="GET">GET (Fetch Record)</option>
                <option value="POST">POST (Send Query)</option>
              </select>
            </div>
            <div className="md:col-span-3">
              <label className="block text-[11px] font-bold text-[#141311] mb-1">
                When should the AI use this lookup?
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Use when a customer asks where their order is or wants a delivery tracking update."
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E6E0D6] text-xs text-[#141311]"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-[11px] font-bold text-[#141311] mb-1">
                Allowed Fields to Share with Customer (comma-separated, optional)
              </label>
              <input
                type="text"
                value={responseFieldsInput}
                onChange={(e) => setResponseFieldsInput(e.target.value)}
                placeholder="order_number, status, tracking_url, estimated_delivery"
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E6E0D6] text-xs text-[#141311]"
              />
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-[#141311] cursor-pointer">
            <input
              type="checkbox"
              checked={requireVerifiedPhone}
              onChange={(e) => setRequireVerifiedPhone(e.target.checked)}
              className="rounded border-[#D6CEC2] accent-[#EA580C]"
            />
            <ShieldCheck className="w-4 h-4 text-[#166534]" />
            <span>Only share order details matching the caller&apos;s verified phone number</span>
          </label>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-[#141311] hover:bg-[#292524] text-[#FAF8F5] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{saving ? 'Connecting...' : 'Add Live Lookup'}</span>
          </button>
        </div>
      </form>

      {/* Connected Lookups List */}
      {loading ? (
        <div className="h-20 rounded-xl bg-[#FAF8F5] animate-pulse" />
      ) : tools.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D6CEC2] p-6 text-center text-xs text-[#78716C]">
          No live lookups connected yet. Pick Shopify, WooCommerce, or Custom Business Link above to let your AI check real-time order updates.
        </div>
      ) : (
        <div className="divide-y divide-[#E6E0D6] rounded-xl border border-[#E6E0D6] overflow-hidden">
          {tools.map((tool) => (
            <div
              key={tool.id}
              className="p-4 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-[#141311]">{tool.displayName}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      tool.isActive
                        ? 'bg-[#ECFDF3] text-[#166534] border-[#BBF7D0]'
                        : 'bg-stone-100 text-stone-600 border-stone-200'
                    }`}
                  >
                    {tool.isActive ? 'Active' : 'Paused'}
                  </span>
                  {tool.requireVerifiedPhone && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#FFF4EE] text-[#C2410C] border border-[#FFD6C2]">
                      Phone-Verified
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#57534E] mt-1">{tool.description}</p>
                <p className="text-[11px] text-[#78716C] mt-1 truncate">{tool.endpointUrl}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setTestingTool(tool);
                    setTestResult(null);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-[#E6E0D6] hover:border-[#141311] text-xs font-semibold text-[#141311] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Play className="w-3 h-3" />
                  <span>Test</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleActive(tool)}
                  className="px-3 py-1.5 rounded-lg border border-[#E6E0D6] text-xs font-semibold text-[#57534E] hover:text-[#141311] cursor-pointer"
                >
                  {tool.isActive ? 'Pause' : 'Enable'}
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${tool.displayName}`}
                  onClick={() => setDeletingTool(tool)}
                  className="p-1.5 rounded-lg text-[#78716C] hover:text-[#B91C1C] hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Test Lookup Modal */}
      {testingTool && (
        <div className="fixed inset-0 z-50 bg-[#141311]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-[#E6E0D6] p-6 space-y-4 shadow-2xl">
            <div>
              <h3 className="text-base font-extrabold text-[#141311]">
                Test &ldquo;{testingTool.displayName}&rdquo;
              </h3>
              <p className="text-xs text-[#57534E] mt-0.5">
                Simulate a live customer inquiry and preview the exact details your AI will receive.
              </p>
            </div>
            <form onSubmit={handleRunTest} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[#141311] mb-1">
                    Sample Order / Reference Number
                  </label>
                  <input
                    type="text"
                    value={testOrderId}
                    onChange={(e) => setTestOrderId(e.target.value)}
                    placeholder="1042"
                    className="w-full px-3 py-2 rounded-xl border border-[#E6E0D6] text-xs text-[#141311]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#141311] mb-1">
                    Sample Customer Phone
                  </label>
                  <input
                    type="text"
                    value={testCallerPhone}
                    onChange={(e) => setTestCallerPhone(e.target.value)}
                    placeholder="+919876543210"
                    className="w-full px-3 py-2 rounded-xl border border-[#E6E0D6] text-xs text-[#141311]"
                  />
                </div>
              </div>
              {testResult && (
                <div
                  className={`rounded-xl p-3 text-xs border ${
                    testResult.ok
                      ? 'bg-[#ECFDF3] border-[#BBF7D0] text-[#166534]'
                      : 'bg-red-50 border-red-200 text-[#B91C1C]'
                  }`}
                >
                  <div className="font-bold">
                    {testResult.ok ? 'Lookup Succeeded' : 'Lookup Blocked / Failed'} ({testResult.durationMs}ms)
                  </div>
                  <pre className="mt-2 whitespace-pre-wrap break-all text-[11px] bg-white/80 rounded-lg p-2 border border-black/5 text-[#141311]">
                    {testResult.data ? JSON.stringify(testResult.data, null, 2) : testResult.summaryText}
                  </pre>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2 border-t border-[#E6E0D6]">
                <button
                  type="button"
                  onClick={() => setTestingTool(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-[#57534E] cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={runningTest}
                  className="px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {runningTest ? 'Testing...' : 'Run Live Test'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingTool && (
        <div className="fixed inset-0 z-50 bg-[#141311]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E6E0D6] p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-extrabold text-[#141311]">
              Remove &ldquo;{deletingTool.displayName}&rdquo;?
            </h3>
            <p className="text-xs text-[#57534E]">
              Your AI will no longer check live records from this connection during calls or WhatsApp chats.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#E6E0D6]">
              <button
                type="button"
                onClick={() => setDeletingTool(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#57534E] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-[#B91C1C] text-white text-xs font-bold cursor-pointer"
              >
                Remove Lookup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

