'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { PhoneCall, Plus, RefreshCw, Activity, Trash2, Server } from 'lucide-react';
import { AdminLayout } from '../../../components/admin/AdminLayout';
import {
  AdminAlert,
  AdminEmptyState,
  AdminModal,
  AdminTableSkeleton,
  StatusBadge
} from '../../../components/admin/AdminPrimitives';
import {
  adminApi,
  AdminOrganizationItem,
  AdminSipPoolItem,
  AdminTelephonyProviderItem
} from '../../../services/admin';

export default function AdminTelephonyPage() {
  const [tab, setTab] = useState<'POOLS' | 'CARRIERS'>('POOLS');
  const [pools, setPools] = useState<AdminSipPoolItem[]>([]);
  const [carriers, setCarriers] = useState<AdminTelephonyProviderItem[]>([]);
  const [orgs, setOrgs] = useState<AdminOrganizationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [poolModal, setPoolModal] = useState(false);
  const [carrierModal, setCarrierModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const [poolForm, setPoolForm] = useState({
    name: '',
    providerType: 'TATATELE' as const,
    sipHost: 'sip.tatatelebusiness.com',
    sipPort: 5060,
    callerIdPrefix: '140',
    phoneNumbersCsv: '+911408800100',
    maxChannels: 30,
    priority: 1,
    organizationId: ''
  });

  const [carrierForm, setCarrierForm] = useState({
    name: '',
    providerType: 'TATATELE' as const,
    sipTrunkEndpoint: 'sip.tatatelebusiness.com:5060',
    phoneNumbersCsv: '+911408800100, +912248900100',
    concurrencyLimit: 60
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [pRes, cRes, oRes] = await Promise.all([
        adminApi.listSipPools(),
        adminApi.listTelephonyProviders(),
        adminApi.listOrganizations({ limit: 100 })
      ]);
      setPools(pRes || []);
      setCarriers(cRes || []);
      setOrgs(oRes.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load carrier infrastructure.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreatePool = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminApi.createSipPool({
        name: poolForm.name.trim(),
        providerType: poolForm.providerType,
        sipHost: poolForm.sipHost.trim(),
        sipPort: Number(poolForm.sipPort) || 5060,
        callerIdPrefix: poolForm.callerIdPrefix.trim() || '140',
        phoneNumbers: poolForm.phoneNumbersCsv.split(',').map((s) => s.trim()).filter(Boolean),
        maxChannels: Number(poolForm.maxChannels) || 30,
        priority: Number(poolForm.priority) || 1,
        organizationId: poolForm.organizationId || undefined
      });
      setPoolModal(false);
      setNotice({ type: 'success', text: `Provisioned trunk pool "${poolForm.name}".` });
      await loadData();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not create trunk pool.' });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCarrier = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminApi.createTelephonyProvider({
        name: carrierForm.name.trim(),
        providerType: carrierForm.providerType,
        sipTrunkEndpoint: carrierForm.sipTrunkEndpoint.trim(),
        phoneNumbers: carrierForm.phoneNumbersCsv.split(',').map((s) => s.trim()).filter(Boolean),
        concurrencyLimit: Number(carrierForm.concurrencyLimit) || 30
      });
      setCarrierModal(false);
      setNotice({ type: 'success', text: `Added telecom carrier "${carrierForm.name}".` });
      await loadData();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not create carrier.' });
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePool = async (pool: AdminSipPoolItem) => {
    try {
      await adminApi.updateSipPool(pool.id, { isActive: !pool.isActive });
      await loadData();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Update failed.' });
    }
  };

  const handleDeletePool = async (pool: AdminSipPoolItem) => {
    try {
      await adminApi.deleteSipPool(pool.id);
      setNotice({ type: 'success', text: `Deleted trunk pool "${pool.name}".` });
      await loadData();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Delete failed.' });
    }
  };

  const handleTestCarrier = async (c: AdminTelephonyProviderItem) => {
    try {
      const res = await adminApi.testSipHandshake(c.id);
      setNotice({
        type: 'success',
        text: `${c.name} SIP handshake: ${res.status}${res.latencyMs ? ` (${res.latencyMs}ms)` : ''}.`
      });
      await loadData();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Handshake check failed.' });
    }
  };

  const handleDeleteCarrier = async (c: AdminTelephonyProviderItem) => {
    try {
      await adminApi.deleteTelephonyProvider(c.id);
      setNotice({ type: 'success', text: `Deleted carrier "${c.name}".` });
      await loadData();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Delete failed.' });
    }
  };

  return (
    <AdminLayout
      title="Carriers & SIP Trunk Pools"
      subtitle="Manage Indian telecom SIP trunk capacity, 140-series caller IDs, and live channel leases."
    >
      <div className="space-y-5 pb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-white border border-[#E6E2DA] p-1 text-xs">
            <button
              type="button"
              onClick={() => setTab('POOLS')}
              className={`px-3.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
                tab === 'POOLS' ? 'bg-[#141311] text-white' : 'text-[#57534E] hover:text-[#141311]'
              }`}
            >
              Active SIP Trunk Pools ({pools.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('CARRIERS')}
              className={`px-3.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
                tab === 'CARRIERS' ? 'bg-[#141311] text-white' : 'text-[#57534E] hover:text-[#141311]'
              }`}
            >
              Telecom Carriers ({carriers.length})
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadData}
              className="p-2 rounded-xl bg-white border border-[#E6E2DA] hover:bg-[#FAF8F5] cursor-pointer"
              aria-label="Refresh carriers"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => (tab === 'POOLS' ? setPoolModal(true) : setCarrierModal(true))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D94E28] hover:bg-[#C04220] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {tab === 'POOLS' ? 'Add SIP Trunk Pool' : 'Add Carrier'}
            </button>
          </div>
        </div>

        {notice && <AdminAlert type={notice.type} message={notice.text} onDismiss={() => setNotice(null)} />}
        {error && <AdminAlert type="error" message={error} onRetry={loadData} />}

        {loading ? (
          <AdminTableSkeleton rows={4} cols={4} />
        ) : tab === 'POOLS' ? (
          pools.length === 0 ? (
            <AdminEmptyState
              title="No SIP trunk pools configured"
              description="Provision a Tata Tele, Airtel, or custom SIP trunk pool to enable outbound and inbound calling."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {pools.map((pool) => {
                const utilPct =
                  pool.maxChannels > 0 ? Math.min(100, Math.round((pool.leasedChannels / pool.maxChannels) * 100)) : 0;
                return (
                  <div key={pool.id} className="bg-white rounded-2xl border border-[#E6E2DA] p-5 space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <Server className="w-4 h-4 text-[#D94E28]" />
                          <h3 className="text-sm font-bold text-[#141311]">{pool.name}</h3>
                        </div>
                        <p className="text-[11px] text-[#6B655D] mt-1 font-mono">
                          {pool.sipHost}:{pool.sipPort} · Prefix {pool.callerIdPrefix} · Priority #{pool.priority}
                        </p>
                      </div>
                      <StatusBadge status={pool.isActive ? 'ACTIVE' : 'INACTIVE'} />
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="text-[#6B655D]">Live Channel Leases</span>
                        <span className="font-bold text-[#141311] tabular-nums">
                          {pool.leasedChannels} / {pool.maxChannels} channels ({utilPct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#F3EFE8] overflow-hidden">
                        <div className="h-full bg-[#D94E28] rounded-full" style={{ width: `${Math.max(2, utilPct)}%` }} />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      <span className="px-2 py-0.5 rounded bg-[#FAF8F5] border border-[#E6E2DA] font-semibold text-[#141311]">
                        {pool.providerType}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#FAF8F5] border border-[#E6E2DA] text-[#57534E]">
                        {pool.organization ? `Dedicated: ${pool.organization.name}` : 'Shared Platform Pool'}
                      </span>
                      {(pool.phoneNumbers || []).map((num) => (
                        <span key={num} className="px-2 py-0.5 rounded bg-[#FAF8F5] border border-[#EFECE6] font-mono text-[#57534E]">
                          {num}
                        </span>
                      ))}
                    </div>

                    <div className="pt-3 border-t border-[#EFECE6] flex items-center justify-end gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => handleTogglePool(pool)}
                        className="px-3 py-1.5 rounded-lg border border-[#E6E2DA] bg-[#FAF8F5] hover:bg-[#EFECE6] font-semibold cursor-pointer"
                      >
                        {pool.isActive ? 'Pause Pool' : 'Activate Pool'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePool(pool)}
                        className="p-1.5 rounded-lg border border-[#E6E2DA] hover:bg-rose-50 text-[#6B655D] hover:text-rose-700 cursor-pointer"
                        title="Delete pool"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : carriers.length === 0 ? (
          <AdminEmptyState
            title="No telecom carriers registered"
            description="Register your Tata Tele, Airtel, Exotel, or custom SIP carrier endpoint to monitor trunk health."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {carriers.map((c) => (
              <div key={c.id} className="bg-white rounded-2xl border border-[#E6E2DA] p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <PhoneCall className="w-4 h-4 text-[#D94E28]" />
                      <h3 className="text-sm font-bold text-[#141311]">{c.name}</h3>
                    </div>
                    <p className="text-[11px] text-[#6B655D] font-mono mt-1">
                      {c.providerType} · {c.sipTrunkEndpoint || 'Unconfigured endpoint'}
                    </p>
                  </div>
                  <StatusBadge status={c.isActive ? c.status : 'INACTIVE'} />
                </div>

                <div className="flex items-center justify-between text-xs bg-[#FAF8F5] rounded-xl p-3 border border-[#EFECE6]">
                  <span className="text-[#6B655D]">Provisioned Concurrency</span>
                  <span className="font-bold text-[#141311] tabular-nums">
                    {c.activeChannels} active / {c.concurrencyLimit} max lines
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(c.phoneNumbers || []).map((num) => (
                    <span
                      key={num}
                      className="px-2 py-0.5 rounded bg-[#FAF8F5] border border-[#EFECE6] text-[11px] font-mono text-[#57534E]"
                    >
                      {num}
                    </span>
                  ))}
                </div>

                <div className="pt-3 border-t border-[#EFECE6] flex items-center justify-end gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => handleTestCarrier(c)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E6E2DA] bg-white hover:bg-[#FAF8F5] font-semibold cursor-pointer"
                  >
                    <Activity className="w-3.5 h-3.5 text-[#D94E28]" />
                    Test SIP
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCarrier(c)}
                    className="p-1.5 rounded-lg border border-[#E6E2DA] hover:bg-rose-50 text-[#6B655D] hover:text-rose-700 cursor-pointer"
                    title="Delete carrier"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create SIP Pool Modal */}
      <AdminModal
        open={poolModal}
        onClose={() => setPoolModal(false)}
        title="Provision SIP Trunk Pool"
        subtitle="Creates a live channel lease pool used by outbound campaigns and inbound numbers."
      >
        <form onSubmit={handleCreatePool} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Pool Name *</label>
              <input
                required
                value={poolForm.name}
                onChange={(e) => setPoolForm({ ...poolForm, name: e.target.value })}
                placeholder="e.g. Tata Tele 30-Ch Pune"
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Carrier Type</label>
              <select
                value={poolForm.providerType}
                onChange={(e) => setPoolForm({ ...poolForm, providerType: e.target.value as any })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              >
                <option value="TATATELE">Tata Teleservices</option>
                <option value="AIRTEL">Airtel Enterprise</option>
                <option value="EXOTEL">Exotel</option>
                <option value="TWILIO">Twilio</option>
                <option value="SIP_CUSTOM">Custom SIP</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#141311] mb-1">SIP Host *</label>
              <input
                required
                value={poolForm.sipHost}
                onChange={(e) => setPoolForm({ ...poolForm, sipHost: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Max Channels</label>
              <input
                type="number"
                min="1"
                value={poolForm.maxChannels}
                onChange={(e) => setPoolForm({ ...poolForm, maxChannels: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold text-[#141311] mb-1">DID Numbers (comma separated)</label>
            <input
              value={poolForm.phoneNumbersCsv}
              onChange={(e) => setPoolForm({ ...poolForm, phoneNumbersCsv: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#141311] mb-1">Dedicated Workspace (optional)</label>
            <select
              value={poolForm.organizationId}
              onChange={(e) => setPoolForm({ ...poolForm, organizationId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
            >
              <option value="">Shared across all workspaces</option>
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#EFECE6]">
            <button
              type="button"
              onClick={() => setPoolModal(false)}
              className="px-4 py-2 rounded-xl border border-[#E6E2DA] bg-white font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#D94E28] text-white font-semibold cursor-pointer"
            >
              {saving ? 'Saving...' : 'Create Trunk Pool'}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* Create Carrier Modal */}
      <AdminModal
        open={carrierModal}
        onClose={() => setCarrierModal(false)}
        title="Register Telecom Carrier"
      >
        <form onSubmit={handleCreateCarrier} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-semibold text-[#141311] mb-1">Carrier Name *</label>
            <input
              required
              value={carrierForm.name}
              onChange={(e) => setCarrierForm({ ...carrierForm, name: e.target.value })}
              placeholder="e.g. Jio Enterprise Trunk"
              className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Carrier Type</label>
              <select
                value={carrierForm.providerType}
                onChange={(e) => setCarrierForm({ ...carrierForm, providerType: e.target.value as any })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              >
                <option value="TATATELE">Tata Teleservices</option>
                <option value="AIRTEL">Airtel Enterprise</option>
                <option value="EXOTEL">Exotel</option>
                <option value="TWILIO">Twilio</option>
                <option value="SIP_CUSTOM">Custom SIP</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#141311] mb-1">Concurrency Limit</label>
              <input
                type="number"
                min="1"
                value={carrierForm.concurrencyLimit}
                onChange={(e) => setCarrierForm({ ...carrierForm, concurrencyLimit: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold text-[#141311] mb-1">SIP Trunk Endpoint</label>
            <input
              value={carrierForm.sipTrunkEndpoint}
              onChange={(e) => setCarrierForm({ ...carrierForm, sipTrunkEndpoint: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#141311] mb-1">Phone Numbers (comma separated)</label>
            <input
              value={carrierForm.phoneNumbersCsv}
              onChange={(e) => setCarrierForm({ ...carrierForm, phoneNumbersCsv: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#E6E2DA]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#EFECE6]">
            <button
              type="button"
              onClick={() => setCarrierModal(false)}
              className="px-4 py-2 rounded-xl border border-[#E6E2DA] bg-white font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#D94E28] text-white font-semibold cursor-pointer"
            >
              {saving ? 'Adding...' : 'Register Carrier'}
            </button>
          </div>
        </form>
      </AdminModal>
    </AdminLayout>
  );
}
