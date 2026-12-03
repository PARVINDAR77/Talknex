'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, Inbox, PhoneCall, RefreshCw } from 'lucide-react';
import type { VoiceTokenResponse } from '@talknex/contracts';
import { portalApi, type InboxTransferItem } from '../../../services/portal';
import { LiveKitTestCallPanel } from '../../../components/portal/LiveKitTestCallPanel';

export default function PortalInboxPage() {
  const [transfers, setTransfers] = useState<InboxTransferItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTransferCall, setActiveTransferCall] = useState<{
    item: InboxTransferItem;
    tokenData: VoiceTokenResponse;
  } | null>(null);

  const loadTransfers = async () => {
    setError(null);
    try {
      const items = await portalApi.listInboxTransfers();
      setTransfers(Array.isArray(items) ? items : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load live inbox.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTransfers();

    let eventSource: EventSource | null = null;
    try {
      eventSource = new EventSource(portalApi.getInboxStreamUrl(), { withCredentials: true });
      eventSource.onmessage = (evt) => {
        try {
          const payload = JSON.parse(evt.data);
          if (payload?.callRecordId) {
            setTransfers((prev) => {
              const filtered = prev.filter((t) => t.callRecordId !== payload.callRecordId);
              return [payload, ...filtered];
            });
          }
        } catch {
          // Ignore keepalive comments
        }
      };
    } catch {
      // Fallback polling handles environments without EventSource cookies
    }

    const pollTimer = setInterval(loadTransfers, 15000);

    return () => {
      if (eventSource) eventSource.close();
      clearInterval(pollTimer);
    };
  }, []);

  const handleAcceptTransfer = async (item: InboxTransferItem) => {
    try {
      const tokenData = await portalApi.acceptInboxTransfer(item.callRecordId);
      setActiveTransferCall({ item, tokenData });
      setTransfers((prev) =>
        prev.map((t) => (t.callRecordId === item.callRecordId ? { ...t, status: 'ACCEPTED' } : t))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to accept call transfer.');
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-white tracking-tight">Live Inbox (WhatsApp Handoffs)</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Accept live WhatsApp Business voice call escalations directly in your browser.
          </p>
        </div>

        <button
          type="button"
          onClick={loadTransfers}
          className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#00f59b]" />
          <span>Refresh Queue</span>
        </button>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="h-24 rounded-2xl bg-[#0a1329]/80 border border-slate-800 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="p-8 rounded-2xl bg-[#0a1329] border border-rose-500/30 text-center space-y-3">
          <AlertTriangle className="w-7 h-7 text-rose-400 mx-auto" />
          <p className="text-xs text-slate-400">{error}</p>
          <button
            type="button"
            onClick={loadTransfers}
            className="px-4 py-2 rounded-xl bg-[#00f59b] text-[#060b18] text-xs font-extrabold cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : transfers.length === 0 ? (
        <div className="p-12 rounded-2xl bg-[#0a1329]/90 border border-slate-800 text-center space-y-2">
          <Inbox className="w-9 h-9 text-slate-500 mx-auto" />
          <p className="text-sm font-bold text-white">No live handoff requests right now</p>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            When a caller on WhatsApp Business requests a human specialist, the live audio room alert appears here immediately.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {transfers.map((item) => (
            <div
              key={item.callRecordId}
              className="bg-[#0a1329]/90 rounded-2xl p-5 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-extrabold text-sm text-white">{item.callerNumber}</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-[#00f59b] border border-emerald-500/30">
                    {item.channel}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/5 text-slate-300 border border-white/10">
                    {item.status}
                  </span>
                </div>
                <p className="text-xs text-slate-300">
                  Escalated from <strong>{item.agentName || 'AI Voice Agent'}</strong>
                  {item.summary || item.reason ? ` · ${item.summary || item.reason}` : ''}
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleAcceptTransfer(item)}
                className="px-4 py-2.5 rounded-xl bg-[#00f59b] hover:bg-[#00d284] text-[#060b18] text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span>Join Browser Audio</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {activeTransferCall && (
        <LiveKitTestCallPanel
          title={`Live WhatsApp Handoff: ${activeTransferCall.item.callerNumber}`}
          subtitle={`Escalated from ${activeTransferCall.item.agentName || 'AI Voice Agent'}`}
          tokenData={activeTransferCall.tokenData}
          onClose={() => setActiveTransferCall(null)}
        />
      )}
    </div>
  );
}
