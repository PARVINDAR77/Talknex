'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Plus,
  RefreshCw,
  Wallet,
  X
} from 'lucide-react';
import type { WalletSummaryResponse } from '@talknex/contracts';
import { portalApi } from '../../../services/portal';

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
  const [summary, setSummary] = useState<WalletSummaryResponse | null>(null);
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
            <div key={i} className="h-28 rounded-2xl bg-[#0a1329]/80 border border-slate-800 animate-pulse" />
          ))}
        </div>
        <div className="h-72 rounded-2xl bg-[#0a1329]/80 border border-slate-800 animate-pulse" />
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
          onClick={loadWallet}
          className="px-4 py-2 rounded-xl bg-[#00f59b] text-[#060b18] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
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
        <div className="p-3.5 rounded-xl bg-[#00f59b] text-[#060b18] text-xs font-extrabold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-white tracking-tight">Wallet &amp; Usage</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Track prepaid calling balance, voice tier multipliers, and itemized ledger entries in INR.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowTopup(true)}
          className="px-4 py-2.5 rounded-xl bg-[#00f59b] hover:bg-[#00d284] text-[#060b18] text-xs font-extrabold inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>Add Calling Credits</span>
        </button>
      </div>

      {/* Balance Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#0a1329]/90 rounded-2xl p-5 border border-slate-800 space-y-1">
          <span className="text-xs text-slate-400 font-semibold">Total Wallet Balance</span>
          <div className="text-2xl font-extrabold text-white tabular-nums">
            ₹{(summary?.walletBalanceInr ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <span className="text-[11px] text-[#00f59b]">Prepaid INR credits</span>
        </div>

        <div className="bg-[#0a1329]/90 rounded-2xl p-5 border border-slate-800 space-y-1">
          <span className="text-xs text-slate-400 font-semibold">Available for Dialing</span>
          <div className="text-2xl font-extrabold text-[#00f59b] tabular-nums">
            ₹{(summary?.availableInr ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <span className="text-[11px] text-slate-400">Ready for outbound &amp; inbound calls</span>
        </div>

        <div className="bg-[#0a1329]/90 rounded-2xl p-5 border border-slate-800 space-y-1">
          <span className="text-xs text-slate-400 font-semibold">Active Call Hold</span>
          <div className="text-2xl font-extrabold text-amber-400 tabular-nums">
            ₹{(summary?.reservedInr ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <span className="text-[11px] text-slate-400">Released automatically on call hangup</span>
        </div>
      </div>

      {/* Voice Tier Credit Multiplier Guide */}
      <div className="bg-[#0a1329]/90 rounded-2xl p-5 border border-slate-800 space-y-3">
        <h3 className="text-sm font-bold text-white">Voice Tier Credit Multiplier Guide</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          {MULTIPLIER_TIERS.map((item) => (
            <div key={item.tier} className="p-3.5 rounded-xl bg-[#060b18] border border-slate-800 space-y-1">
              <div className="font-bold text-[#00f59b]">{item.tier}</div>
              <p className="text-slate-400 leading-relaxed">{item.description}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-[#0a1329]/90 rounded-2xl border border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">Wallet Ledger History</h3>
          <Wallet className="w-4 h-4 text-[#00f59b]" />
        </div>

        {entries.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">
            No wallet transactions recorded yet. Top up credits to launch calling campaigns.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#060b18] border-b border-slate-800 text-slate-400">
                  <th className="py-3 px-4 font-semibold">Description</th>
                  <th className="py-3 px-4 font-semibold">Type</th>
                  <th className="py-3 px-4 font-semibold text-right">Multiplier</th>
                  <th className="py-3 px-4 font-semibold text-right">Amount (₹)</th>
                  <th className="py-3 px-4 font-semibold text-right">Balance After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {entries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-white/5">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-white">{entry.description}</div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        {new Date(entry.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/5 border border-white/10 text-slate-300">
                        {entry.entryType}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">
                      {(entry.multiplierBps / 100).toFixed(1)}x
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono font-bold tabular-nums ${
                        entry.deltaInr >= 0 ? 'text-[#00f59b]' : 'text-rose-400'
                      }`}
                    >
                      {entry.deltaInr >= 0 ? '+' : ''}₹{entry.deltaInr.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-white font-bold">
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
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleTopup}
            className="w-full max-w-md rounded-2xl bg-[#091122] border border-slate-800 p-6 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#00f59b]" />
                <h3 className="text-base font-extrabold text-white">Add Calling Credits</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowTopup(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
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
                      ? 'bg-[#00f59b]/15 border-[#00f59b] text-[#00f59b]'
                      : 'bg-[#060b18] border-slate-800 text-slate-300'
                  }`}
                >
                  ₹{amt.toLocaleString('en-IN')}
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="topup-amt" className="block font-bold text-slate-300 mb-1">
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
                className="w-full bg-[#060b18] border border-slate-800 rounded-xl p-2.5 text-white font-mono focus:border-[#00f59b] focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowTopup(false)}
                className="px-4 py-2 rounded-xl text-slate-400 hover:text-white font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-[#00f59b] hover:bg-[#00d284] text-[#060b18] font-extrabold disabled:opacity-50 cursor-pointer"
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
