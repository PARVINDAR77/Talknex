'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Layers,
  Plus,
  RefreshCw,
  Wallet,
  X
} from 'lucide-react';
import { portalApi, type PortalWalletSummary } from '../../../services/portal';

const MULTIPLIER_TIERS = [
  {
    tier: 'Standard (1.0x)',
    description: 'Included across standard Indian regional voices and real-time speech engines.'
  },
  {
    tier: 'Ultra-Low Latency (1.6x)',
    description: 'Accelerated voice synthesis for sub-400ms turn-taking responsiveness.'
  },
  {
    tier: 'Premium Studio / Native Audio (2.5x)',
    description: 'Studio-grade expressive voice profiles and native speech-to-speech models.'
  }
];

export default function PortalWalletPage() {
  const [summary, setSummary] = useState<PortalWalletSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showTopup, setShowTopup] = useState(false);
  const [topupAmount, setTopupAmount] = useState(5000);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadWallet = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await portalApi.getWalletSummary();
      setSummary(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load wallet balance.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWallet();
  }, []);

  const handleTopup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (topupAmount < 100) {
      showToast('Minimum top-up amount is ₹100.');
      return;
    }
    setSubmitting(true);
    try {
      const idempotencyKey =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `topup_${Date.now()}`;

      const updated = await portalApi.topupWallet({
        amountInr: topupAmount,
        paymentMethod: 'SANDBOX',
        idempotencyKey,
        description: `Workspace wallet top-up (₹${topupAmount})`
      });
      setSummary(updated);
      setShowTopup(false);
      showToast(`Added ₹${topupAmount.toLocaleString('en-IN')} to your calling wallet.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Wallet top-up requires live payment gateway confirmation.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 max-w-6xl mx-auto">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-28 rounded-2xl bg-white border border-[#E6E0D6] animate-pulse" />
          ))}
        </div>
        <div className="h-72 rounded-2xl bg-white border border-[#E6E0D6] animate-pulse" />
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
          onClick={loadWallet}
          className="px-4 py-2 rounded-xl bg-[#141311] text-[#FAF8F5] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  const entries = summary?.recentEntries ?? [];

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-10">
      {toast && (
        <div className="p-3.5 rounded-xl bg-[#141311] text-[#FAF8F5] text-xs font-extrabold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-[#141311] tracking-tight">Wallet &amp; Usage</h2>
          <p className="text-xs text-[#57534E] mt-0.5">
            Track prepaid calling balance, voice tier multipliers, and itemized ledger entries in INR.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowTopup(true)}
          className="px-4 py-2.5 rounded-xl bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] text-xs font-extrabold inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>Add Calling Credits</span>
        </button>
      </div>

      {/* Balance Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-[#E6E0D6] space-y-1">
          <span className="text-xs text-[#57534E] font-semibold">Total Wallet Balance</span>
          <div className="text-2xl font-extrabold text-[#141311] tabular-nums">
            ₹{(summary?.walletBalanceInr ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <span className="text-[11px] text-[#D94E28]">Prepaid INR credits</span>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-[#E6E0D6] space-y-1">
          <span className="text-xs text-[#57534E] font-semibold">Available for Dialing</span>
          <div className="text-2xl font-extrabold text-[#D94E28] tabular-nums">
            ₹{(summary?.availableInr ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <span className="text-[11px] text-[#57534E]">Ready for outbound &amp; inbound calls</span>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-[#E6E0D6] space-y-1">
          <span className="text-xs text-[#57534E] font-semibold">Active Call Hold</span>
          <div className="text-2xl font-extrabold text-[#B45309] tabular-nums">
            ₹{(summary?.reservedInr ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <span className="text-[11px] text-[#57534E]">Released automatically on call hangup</span>
        </div>
      </div>

      {/* Active Subscription Plan & Quotas */}
      {summary?.subscription && (
        <div className="bg-white rounded-2xl p-5 border border-[#E6E0D6] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#FDF0EC] border border-[#F8D0C2] flex items-center justify-center text-[#D94E28]">
                <Layers className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-extrabold text-[#141311]">
                    {summary.subscription.planName} Plan
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#ECFDF3] text-[#166534] border border-[#BBF7D0]">
                    {summary.subscription.status}
                  </span>
                </div>
                <p className="text-[11px] text-[#57534E]">
                  {summary.subscription.billingCycle} · ₹
                  {summary.subscription.monthlyPriceInr.toLocaleString('en-IN')}/mo · Renews{' '}
                  {new Date(summary.subscription.currentPeriodEnd).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric'
                  })}
                </p>
              </div>
            </div>
            <div className="text-xs text-[#57534E]">
              Voice Agents:{' '}
              <strong className="text-[#141311] tabular-nums">
                {summary.subscription.activeAgentsCount} /{' '}
                {summary.subscription.voiceAgentsLimit > 0
                  ? summary.subscription.voiceAgentsLimit
                  : 'Unlimited'}
              </strong>
            </div>
          </div>

          {summary.subscription.callMinutesIncluded > 0 && (
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#57534E] font-medium">Included Monthly Calling Minutes</span>
                <span className="font-bold text-[#141311] tabular-nums">
                  {summary.subscription.minutesUsedThisPeriod.toLocaleString('en-IN')} /{' '}
                  {summary.subscription.callMinutesIncluded.toLocaleString('en-IN')} mins
                </span>
              </div>
              <div className="h-2 w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#D94E28] rounded-full transition-all"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.max(
                        3,
                        Math.round(
                          (summary.subscription.minutesUsedThisPeriod /
                            summary.subscription.callMinutesIncluded) *
                            100
                        )
                      )
                    )}%`
                  }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Voice Tier Credit Multiplier Guide */}
      <div className="bg-white rounded-2xl p-5 border border-[#E6E0D6] space-y-3">
        <h3 className="text-sm font-bold text-[#141311]">Voice Tier Credit Multiplier Guide</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          {MULTIPLIER_TIERS.map((item) => (
            <div key={item.tier} className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] space-y-1">
              <div className="font-bold text-[#D94E28]">{item.tier}</div>
              <p className="text-[#57534E] leading-relaxed">{item.description}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-white rounded-2xl border border-[#E6E0D6] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E6E0D6] flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#141311]">Wallet Ledger History</h3>
          <Wallet className="w-4 h-4 text-[#D94E28]" />
        </div>

        {entries.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#57534E]">
            No wallet transactions recorded yet. Top up credits to launch calling campaigns.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#FAF8F5] border-b border-[#E6E0D6] text-[#57534E]">
                  <th className="py-3 px-4 font-semibold">Description</th>
                  <th className="py-3 px-4 font-semibold">Type</th>
                  <th className="py-3 px-4 font-semibold text-right">Multiplier</th>
                  <th className="py-3 px-4 font-semibold text-right">Amount (₹)</th>
                  <th className="py-3 px-4 font-semibold text-right">Balance After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D6]">
                {entries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#FAF8F5]">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#141311]">{entry.description}</div>
                      <div className="text-[10px] text-[#78716C] font-mono">
                        {new Date(entry.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FAF8F5] border border-[#E6E0D6] text-[#3D3A35]">
                        {entry.entryType}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#3D3A35]">
                      {(entry.multiplierBps / 100).toFixed(1)}x
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono font-bold tabular-nums ${
                        entry.deltaInr >= 0 ? 'text-[#D94E28]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {entry.deltaInr >= 0 ? '+' : ''}₹{entry.deltaInr.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#141311] font-bold">
                      ₹{entry.balanceAfterInr.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Top-up Modal */}
      {showTopup && (
        <div className="fixed inset-0 z-50 bg-[#141311]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleTopup}
            className="w-full max-w-md rounded-2xl bg-white border border-[#E6E0D6] p-6 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E6E0D6]">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#D94E28]" />
                <h3 className="text-base font-extrabold text-[#141311]">Add Calling Credits</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowTopup(false)}
                className="text-[#57534E] hover:text-[#141311] cursor-pointer"
                aria-label="Close top-up modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[2500, 5000, 10000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setTopupAmount(amt)}
                  className={`py-2.5 rounded-xl border font-bold cursor-pointer ${
                    topupAmount === amt
                      ? 'bg-[#D94E28]/15 border-[#D94E28] text-[#D94E28]'
                      : 'bg-[#FAF8F5] border-[#E6E0D6] text-[#3D3A35]'
                  }`}
                >
                  ₹{amt.toLocaleString('en-IN')}
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="topup-amt" className="block font-bold text-[#3D3A35] mb-1">
                Custom Amount (₹ INR) *
              </label>
              <input
                id="topup-amt"
                type="number"
                min={100}
                step={100}
                required
                value={topupAmount}
                onChange={(e) => setTopupAmount(Number(e.target.value))}
                className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] font-mono focus:border-[#D94E28] focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#E6E0D6]">
              <button
                type="button"
                onClick={() => setShowTopup(false)}
                className="px-4 py-2 rounded-xl text-[#57534E] hover:text-[#141311] font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] font-extrabold disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Processing...' : `Add ₹${topupAmount.toLocaleString('en-IN')}`}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
