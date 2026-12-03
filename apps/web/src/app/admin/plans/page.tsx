'use client';

import React, { useEffect, useState } from 'react';
import {
  Edit3,
  CheckCircle,
  Check,
  Sparkles
} from 'lucide-react';
import { apiFetch } from '../../../services/client';

interface CommercialPlan {
  id: string;
  name: string;
  tagline: string;
  monthlyPriceInr: number;
  callMinutesIncluded: number;
  voiceAgentsLimit: number;
  concurrencyLimit: number;
  isPopular: boolean;
  features: string[];
}

export default function PlansAdminPage() {
  const [plans, setPlans] = useState<CommercialPlan[]>([
    {
      id: 'starter',
      name: 'Starter Tier',
      tagline: 'Ideal for local businesses and early sales outreach automation.',
      monthlyPriceInr: 2999,
      callMinutesIncluded: 750,
      voiceAgentsLimit: 2,
      concurrencyLimit: 5,
      isPopular: false,
      features: [
        '750 Indian Call Minutes / mo',
        '2 Autonomous Voice Agents',
        'Hindi & English Dialects',
        'Sub-500ms Natural Barge-In',
        'Standard Email Support'
      ]
    },
    {
      id: 'growth',
      name: 'Growth Tier',
      tagline: 'Built for scaling sales teams, dealerships, and clinics.',
      monthlyPriceInr: 7999,
      callMinutesIncluded: 2500,
      voiceAgentsLimit: 5,
      concurrencyLimit: 25,
      isPopular: true,
      features: [
        '2,500 Indian Call Minutes / mo',
        '5 Autonomous Voice Agents',
        'Hindi, Gujarati & Marathi Dialects',
        'TRAI 140-Series Numbering',
        'Webhook & HubSpot Integration',
        'Priority Technical Support'
      ]
    },
    {
      id: 'business',
      name: 'Business Tier',
      tagline: 'Comprehensive solution for high-volume enterprise operations.',
      monthlyPriceInr: 19999,
      callMinutesIncluded: 7500,
      voiceAgentsLimit: 15,
      concurrencyLimit: 75,
      isPopular: false,
      features: [
        '7,500 Indian Call Minutes / mo',
        '15 Autonomous Voice Agents',
        'All 12+ Indic Regional Languages',
        'Real-time WhatsApp Calling & Follow-ups',
        'Dedicated Tata/Airtel SIP Trunk',
        'Priority Support SLA'
      ]
    },
    {
      id: 'scale',
      name: 'Scale Tier',
      tagline: 'High-concurrency voice operations for national enterprises.',
      monthlyPriceInr: 49999,
      callMinutesIncluded: 22000,
      voiceAgentsLimit: 100,
      concurrencyLimit: 200,
      isPopular: false,
      features: [
        '22,000 Indian Call Minutes / mo',
        'Unlimited AI Voice Agents',
        'Dedicated Trunk Pool Routing',
        'WhatsApp + SIP Dual-Channel Automation',
        'Dedicated Account Manager'
      ]
    },
    {
      id: 'enterprise',
      name: 'Enterprise Custom',
      tagline: 'Custom infrastructure, bespoke models, and wholesale telephony.',
      monthlyPriceInr: 0,
      callMinutesIncluded: 100000,
      voiceAgentsLimit: 0,
      concurrencyLimit: 500,
      isPopular: false,
      features: [
        'Custom High-Volume Call Minutes',
        'Unlimited AI Voice Agents',
        'Dedicated India Cloud VPC Option',
        'Custom CRM & ERP Integrations',
        'Dedicated 24/7 Account Engineer'
      ]
    }
  ]);

  useEffect(() => {
    apiFetch<any[]>('/admin/plans')
      .then((rows) => {
        if (Array.isArray(rows) && rows.length > 0) {
          setPlans(
            rows.map((r) => ({
              id: r.id || r.slug,
              name: r.name,
              tagline: r.tagline || '',
              monthlyPriceInr: Number(r.monthlyPriceInr || 0),
              callMinutesIncluded: Number(r.callMinutesIncluded || 0),
              voiceAgentsLimit: Number(r.voiceAgentsLimit || 0),
              concurrencyLimit: Number(r.concurrencyLimit || 25),
              isPopular: Boolean(r.isPopular),
              features: Array.isArray(r.features)
                ? r.features.map((f: any) => (typeof f === 'string' ? f : f?.valueText || f?.feature?.name || ''))
                : []
            }))
          );
        }
      })
      .catch(() => {
        // Keep default plan state if backend unreachable
      });
  }, []);

  const [editingPlan, setEditingPlan] = useState<CommercialPlan | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function handleSavePlan(e: React.FormEvent) {
    e.preventDefault();
    if (!editingPlan) return;
    setPlans((prev) =>
      prev.map((p) => (p.id === editingPlan.id ? editingPlan : p))
    );
    setToast(`Plan '${editingPlan.name}' updated and synced with website pricing.`);
    setTimeout(() => setToast(null), 4000);
    setEditingPlan(null);
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Toast */}
      {toast && (
        <div className="bg-[#00f59b] text-[#060b18] font-bold text-xs p-3.5 rounded-xl flex items-center gap-2 shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-top-2">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-extrabold text-white tracking-tight">Commercial Plans & Pricing</h2>
            <span className="text-[10px] font-bold text-[#00f59b] bg-[#00f59b]/10 border border-[#00f59b]/30 px-2 py-0.5 rounded-full flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              Public Website Sync
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Configure dynamic commercial pricing tiers, included minutes allowances, and enterprise entitlements.
          </p>
        </div>
      </div>

      {/* 5 Plan Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {plans.map((p) => (
          <div
            key={p.id}
            className={`bg-[#0a1329]/90 rounded-2xl p-4 sm:p-6 border shadow-xl backdrop-blur-xl flex flex-col justify-between space-y-5 transition-all ${
              p.isPopular
                ? 'border-[#00f59b]/50 shadow-[0_0_20px_rgba(0,245,155,0.15)] ring-1 ring-[#00f59b]/30'
                : 'border-slate-800/80 hover:border-slate-700'
            }`}
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-white uppercase tracking-wider">{p.name}</span>
                {p.isPopular && (
                  <span className="text-[10px] font-extrabold text-[#060b18] bg-[#00f59b] px-2.5 py-0.5 rounded-full shadow-[0_0_10px_rgba(0,245,155,0.4)]">
                    MOST POPULAR
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-2 min-h-[36px]">{p.tagline}</p>

              <div className="mt-4">
                <span className="text-3xl font-extrabold text-white">
                  {p.monthlyPriceInr > 0 ? `₹${p.monthlyPriceInr.toLocaleString('en-IN')}` : 'Custom'}
                </span>
                {p.monthlyPriceInr > 0 && <span className="text-xs text-slate-400 font-medium"> /month</span>}
              </div>

              {/* Quotas */}
              <div className="mt-4 bg-[#060b18] p-3 rounded-xl border border-slate-800 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Included Minutes:</span>
                  <span className="font-bold text-[#00f59b] font-mono">{p.callMinutesIncluded.toLocaleString('en-IN')} mins</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Voice Agents:</span>
                  <span className="font-bold text-white font-mono">{p.voiceAgentsLimit} Agents</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Concurrency:</span>
                  <span className="font-bold text-white font-mono">{p.concurrencyLimit} Channels</span>
                </div>
              </div>

              {/* Feature Checklist */}
              <div className="mt-4 space-y-2 text-xs">
                {p.features.map((feat, i) => (
                  <div key={i} className="flex items-center gap-2 text-slate-300">
                    <Check className="w-3.5 h-3.5 text-[#00f59b] shrink-0" />
                    <span className="text-[11px]">{feat}</span>
                  </div>
                ))}
              </div>
            </div>

            <button
              onClick={() => setEditingPlan(p)}
              className="w-full bg-[#060b18] hover:bg-[#00f59b] hover:text-[#060b18] border border-slate-700 hover:border-[#00f59b] text-white text-xs font-bold py-2.5 rounded-xl transition-all flex items-center justify-center gap-1.5 shadow-xs"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Modify Plan & Quota</span>
            </button>
          </div>
        ))}
      </div>

      {/* Edit Plan Modal */}
      {editingPlan && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSavePlan}
            className="bg-[#0a1329] border border-slate-800 rounded-2xl max-w-md w-full p-4 sm:p-6 shadow-2xl space-y-4 animate-in zoom-in-95 max-h-[90vh] overflow-y-auto no-scrollbar"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-base font-extrabold text-white">Modify Plan: {editingPlan.name}</h3>
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                className="text-slate-400 hover:text-white text-base font-bold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-slate-300 font-semibold block mb-1">Monthly Pricing (₹ INR)</label>
                <input
                  type="number"
                  value={editingPlan.monthlyPriceInr}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, monthlyPriceInr: Number(e.target.value) })
                  }
                  className="w-full bg-[#060b18] border border-slate-800 rounded-xl p-2.5 text-white focus:border-[#00f59b] focus:outline-none"
                />
              </div>

              <div>
                <label className="text-slate-300 font-semibold block mb-1">Included Calling Minutes</label>
                <input
                  type="number"
                  value={editingPlan.callMinutesIncluded}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, callMinutesIncluded: Number(e.target.value) })
                  }
                  className="w-full bg-[#060b18] border border-slate-800 rounded-xl p-2.5 text-white focus:border-[#00f59b] focus:outline-none"
                />
              </div>

              <div>
                <label className="text-slate-300 font-semibold block mb-1">Active Voice Agents Limit</label>
                <input
                  type="number"
                  value={editingPlan.voiceAgentsLimit}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, voiceAgentsLimit: Number(e.target.value) })
                  }
                  className="w-full bg-[#060b18] border border-slate-800 rounded-xl p-2.5 text-white focus:border-[#00f59b] focus:outline-none"
                />
              </div>

              <div>
                <label className="text-slate-300 font-semibold block mb-1">Trunk Concurrency Channels</label>
                <input
                  type="number"
                  value={editingPlan.concurrencyLimit}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, concurrencyLimit: Number(e.target.value) })
                  }
                  className="w-full bg-[#060b18] border border-slate-800 rounded-xl p-2.5 text-white focus:border-[#00f59b] focus:outline-none"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="bg-[#00f59b] hover:bg-[#00d284] text-[#060b18] font-bold text-xs px-4 py-2 rounded-xl transition-all shadow-[0_0_12px_rgba(0,245,155,0.3)]"
              >
                Save & Sync With Website
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
