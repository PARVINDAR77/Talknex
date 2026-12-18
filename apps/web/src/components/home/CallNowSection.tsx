'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Loader2,
  MessageCircle,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  XCircle
} from 'lucide-react';
import type { CallNowCreatedResponse, CallNowStatusResponse } from '@talknex/contracts';
import { api } from '../../services/api';

const STATUS_META: Record<
  string,
  { label: string; tone: 'pending' | 'success' | 'danger'; hint: string }
> = {
  PENDING_WHATSAPP_PERMISSION: {
    label: 'Awaiting WhatsApp Reply',
    tone: 'pending',
    hint: 'We sent a "Hi" permission message on WhatsApp. Reply YES on WhatsApp to start your AI voice call.'
  },
  CONFIRMED: {
    label: 'Permission Confirmed',
    tone: 'success',
    hint: 'Your YES confirmation was received. Connecting your AI voice call now...'
  },
  CALL_INITIATED: {
    label: 'AI Voice Call Started',
    tone: 'success',
    hint: 'Your EmperorNexus AI voice call has been initiated! Please answer your WhatsApp or phone.'
  },
  DECLINED: {
    label: 'Callback Cancelled',
    tone: 'danger',
    hint: 'You declined this call on WhatsApp. No call will be placed.'
  },
  EXPIRED: {
    label: 'Request Expired',
    tone: 'danger',
    hint: 'The 30-minute confirmation window expired. Submit a fresh request anytime.'
  },
  CALL_FAILED: {
    label: 'Call Could Not Connect',
    tone: 'danger',
    hint: 'We could not connect the voice call right now. Please try again shortly.'
  }
};

export function CallNowSection() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [topic, setTopic] = useState('');
  const [preferredChannel, setPreferredChannel] = useState<'WHATSAPP' | 'PSTN_SIP'>('WHATSAPP');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [created, setCreated] = useState<CallNowCreatedResponse | null>(null);
  const [liveStatus, setLiveStatus] = useState<CallNowStatusResponse | null>(null);

  const currentStatus = liveStatus?.status || created?.status || null;

  useEffect(() => {
    if (!created?.requestId) return;
    if (
      currentStatus &&
      !['PENDING_WHATSAPP_PERMISSION', 'CONFIRMED'].includes(currentStatus)
    ) {
      return;
    }

    let active = true;
    const poll = async () => {
      const next = await api.getPublicCallNowStatus(created.requestId);
      if (active && next) {
        setLiveStatus(next);
      }
    };

    const interval = setInterval(poll, 3500);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [created?.requestId, currentStatus]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!name.trim() || name.trim().length < 2) {
      setErrorMsg('Please enter your name (at least 2 characters).');
      return;
    }
    if (!phone.trim() || phone.replace(/\D/g, '').length < 10) {
      setErrorMsg('Please enter a valid mobile number with country code or 10-digit Indian number.');
      return;
    }

    setSubmitting(true);
    try {
      const idempotencyKey =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `web-${crypto.randomUUID()}`
          : `web-${Date.now()}`;
      const res = await api.submitPublicCallNow({
        name: name.trim(),
        phone: phone.trim(),
        ...(topic.trim() ? { topic: topic.trim() } : {}),
        preferredChannel,
        idempotencyKey
      });
      setCreated(res);
      setLiveStatus({
        requestId: res.requestId,
        status: res.status,
        preferredChannel: res.preferredChannel,
        whatsappSent: res.whatsappSent,
        createdAt: res.createdAt,
        expiresAt: res.expiresAt,
        callRecordId: null
      });
    } catch (err: any) {
      setErrorMsg(
        err?.message || 'Could not send your WhatsApp permission message. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setCreated(null);
    setLiveStatus(null);
    setErrorMsg(null);
  };

  const statusMeta = currentStatus ? STATUS_META[currentStatus] || STATUS_META.PENDING_WHATSAPP_PERMISSION : null;

  return (
    <section
      id="call-now"
      className="scroll-mt-24 py-20 sm:py-28 bg-[#F5F4F0] border-b border-[#E4DFD5]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* Left Column: Editorial Studio Photo + Consent-First Steps */}
          <div className="lg:col-span-6 space-y-6">
            <div className="space-y-3">
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#0F766E]">
                04 / Consent-First Call Now
              </p>
              <h2 className="font-editorial text-4xl sm:text-5xl text-[#141311] leading-[1.04]">
                WhatsApp &ldquo;Hi&rdquo; first.{' '}
                <span className="italic text-[#6D28D9]">AI voice call</span> only after you say yes.
              </h2>
              <p className="text-[15.5px] text-[#4B4742] leading-relaxed">
                No intrusive cold ringing. When a visitor submits Call Now on your site,
                EmperorNexus immediately greets them on WhatsApp to confirm — and dials only after
                they reply YES.
              </p>
            </div>

            <div className="rounded-[24px] overflow-hidden border border-[#E4DFD5] bg-white shadow-[0_24px_60px_-32px_rgba(20,19,17,0.2)]">
              <div className="aspect-[16/10] w-full overflow-hidden">
                <img
                  src="/editorial/whatsapp-call-now-studio.jpg"
                  alt="Minimalist smartphone resting on warm travertine stone with subtle emerald WhatsApp indicator"
                  width={1408}
                  height={1056}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="grid grid-cols-3 divide-x divide-[#E4DFD5] bg-[#FAF9F6] border-t border-[#E4DFD5] text-center">
                <div className="p-3.5">
                  <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#736E66]">
                    Step 01
                  </p>
                  <p className="text-xs font-semibold text-[#141311] mt-0.5">WhatsApp &ldquo;Hi&rdquo;</p>
                </div>
                <div className="p-3.5">
                  <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#736E66]">
                    Step 02
                  </p>
                  <p className="text-xs font-semibold text-[#141311] mt-0.5">Visitor Replies YES</p>
                </div>
                <div className="p-3.5">
                  <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#0F766E]">
                    Step 03
                  </p>
                  <p className="text-xs font-semibold text-[#141311] mt-0.5">AI Connects Live</p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Live Interactive Call Now Card */}
          <div className="lg:col-span-6">
            <div className="editorial-card rounded-[28px] p-6 sm:p-9">
              <div className="flex items-center justify-between gap-3 pb-5 mb-6 border-b border-[#E4DFD5]">
                <div>
                  <h3 className="text-xl font-bold text-[#141311]">Experience Call Me Now</h3>
                  <p className="text-xs text-[#736E66] mt-0.5">
                    Test the exact WhatsApp permission flow on your own mobile number.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0F766E]/10 text-[#0F766E] text-[11px] font-semibold shrink-0">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Opt-in Only</span>
                </span>
              </div>

              {created && statusMeta ? (
                <div className="space-y-5">
                  <div
                    className={`rounded-2xl p-5 border ${
                      statusMeta.tone === 'success'
                        ? 'bg-[#0F766E]/[0.06] border-[#0F766E]/25'
                        : statusMeta.tone === 'danger'
                          ? 'bg-red-50 border-red-200'
                          : 'bg-[#FAF9F6] border-[#D6D0C4]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-2 text-sm font-bold text-[#141311]">
                        {statusMeta.tone === 'success' ? (
                          <CheckCircle2 className="w-4 h-4 text-[#0F766E]" />
                        ) : statusMeta.tone === 'danger' ? (
                          <XCircle className="w-4 h-4 text-red-600" />
                        ) : (
                          <Clock className="w-4 h-4 text-[#6D28D9]" />
                        )}
                        {statusMeta.label}
                      </span>
                      <span className="font-mono text-[11px] text-[#736E66]">
                        {created.preferredChannel === 'WHATSAPP' ? 'WhatsApp Voice' : 'Phone Call'}
                      </span>
                    </div>
                    <p className="mt-2.5 text-sm text-[#4B4742] leading-relaxed">
                      {statusMeta.hint}
                    </p>
                    {created.message && (
                      <div className="mt-4 rounded-xl bg-white border border-[#E4DFD5] p-3.5 text-xs text-[#141311]">
                        <div className="flex items-center gap-1.5 font-semibold text-[#0F766E] mb-1">
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp Permission Status</span>
                        </div>
                        <p className="text-[#4B4742] whitespace-pre-line">{created.message}</p>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={async () => {
                        const next = await api.getPublicCallNowStatus(created.requestId);
                        if (next) setLiveStatus(next);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F5F4F0] hover:bg-[#ECE8DF] border border-[#D6D0C4] text-xs font-semibold text-[#141311] cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Refresh Status</span>
                    </button>
                    <button
                      type="button"
                      onClick={resetForm}
                      className="text-xs font-semibold text-[#6D28D9] hover:underline cursor-pointer"
                    >
                      Send another request
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="callnow-name" className="block text-xs font-semibold text-[#141311] mb-1.5">
                        Your Name
                      </label>
                      <input
                        id="callnow-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Aarav Patel"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF9F6] border border-[#D6D0C4] focus:border-[#141311] focus:bg-white text-sm text-[#141311] placeholder:text-[#9A948A] transition-colors outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="callnow-phone" className="block text-xs font-semibold text-[#141311] mb-1.5">
                        WhatsApp / Mobile Number
                      </label>
                      <input
                        id="callnow-phone"
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91 98250 11001"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF9F6] border border-[#D6D0C4] focus:border-[#141311] focus:bg-white text-sm text-[#141311] placeholder:text-[#9A948A] transition-colors outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="callnow-topic" className="block text-xs font-semibold text-[#141311] mb-1.5">
                      What would you like to ask Riya? <span className="text-[#736E66] font-normal">(Optional)</span>
                    </label>
                    <input
                      id="callnow-topic"
                      type="text"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      placeholder="Website embed setup, pricing plans, or WhatsApp calling demo"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF9F6] border border-[#D6D0C4] focus:border-[#141311] focus:bg-white text-sm text-[#141311] placeholder:text-[#9A948A] transition-colors outline-none"
                    />
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-[#141311] mb-1.5">
                      Preferred Call Channel
                    </span>
                    <div className="grid grid-cols-2 gap-2.5">
                      {[
                        { id: 'WHATSAPP' as const, label: 'WhatsApp Voice Call', sub: 'Recommended' },
                        { id: 'PSTN_SIP' as const, label: 'Standard Phone Call', sub: 'Indian Mobile' }
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setPreferredChannel(opt.id)}
                          className={`text-left px-3.5 py-2.5 rounded-xl border transition-all cursor-pointer ${
                            preferredChannel === opt.id
                              ? 'bg-[#111114] text-white border-[#111114]'
                              : 'bg-[#FAF9F6] text-[#141311] border-[#D6D0C4] hover:border-[#141311]'
                          }`}
                        >
                          <div className="text-xs font-semibold">{opt.label}</div>
                          <div
                            className={`text-[10px] mt-0.5 ${
                              preferredChannel === opt.id ? 'text-[#B8B4AC]' : 'text-[#736E66]'
                            }`}
                          >
                            {opt.sub}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {errorMsg && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                      {errorMsg}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-[#111114] hover:bg-[#6D28D9] disabled:opacity-60 text-white text-sm font-semibold transition-all cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Sending WhatsApp &ldquo;Hi&rdquo;...</span>
                      </>
                    ) : (
                      <>
                        <PhoneCall className="w-4 h-4" />
                        <span>Send WhatsApp Permission &amp; Call Me Now</span>
                      </>
                    )}
                  </button>

                  <p className="text-[11px] text-[#736E66] text-center">
                    Zero call placed unless you reply YES on WhatsApp · Request expires automatically after 30 minutes
                  </p>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
