'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  PhoneCall,
  Sparkles,
  Volume2
} from 'lucide-react';
import { VOICE_PROVIDER_CATALOG, resolveAgentCreditMultiplierBps } from '@talknex/config';
import type { VoiceAgentModel } from '@talknex/shared';
import type { VoiceTokenResponse } from '@talknex/contracts';
import { portalApi, type PortalActiveProviders } from '../../../../services/portal';
import { LiveKitTestCallPanel } from '../../../../components/portal/LiveKitTestCallPanel';

const LANGUAGE_OPTIONS = [
  { id: 'hi-IN', label: 'Hindi (हिंदी)' },
  { id: 'en-IN', label: 'Indian English' },
  { id: 'gu-IN', label: 'Gujarati (ગુજરાતી)' },
  { id: 'mr-IN', label: 'Marathi (मराठी)' },
  { id: 'ta-IN', label: 'Tamil (தமிழ்)' },
  { id: 'te-IN', label: 'Telugu (తెలుగు)' }
];

const PERSONA_TEMPLATES = [
  {
    label: 'Real Estate Site Visit',
    industry: 'Real Estate',
    greeting: 'Namaste! Main Priya bol rahi hoon Skyline Realty se. Aapne hamare 2 & 3 BHK project mein interest dikhaya tha, kya main aapko site visit schedule karne mein madad kar sakti hoon?',
    prompt:
      'You are Priya, a polite real estate advisor in India. Qualify the buyer on budget, preferred BHK configuration, timeline, and offer to book a weekend site visit. Keep replies concise and natural.'
  },
  {
    label: 'Healthcare Appointment',
    industry: 'Healthcare',
    greeting: 'Namaste! CareFirst Clinic se baat kar rahi hoon. Aapki doctor appointment confirm aur schedule karne ke liye call kiya hai.',
    prompt:
      'You are an empathetic clinic coordinator. Confirm patient name, preferred doctor specialty, morning or evening slot, and send confirmation details.'
  },
  {
    label: 'E-Commerce COD Check',
    industry: 'E-commerce',
    greeting: 'Namaste! Aapke recent Cash-on-Delivery order ki delivery confirmation aur address verify karne ke liye call kiya hai.',
    prompt:
      'Verify customer order confirmation for Cash-on-Delivery, confirm landmark/pincode accuracy, and answer delivery timeline questions politely.'
  }
];

export default function NewAgentWizardPage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdAgent, setCreatedAgent] = useState<VoiceAgentModel | null>(null);
  const [testCallToken, setTestCallToken] = useState<VoiceTokenResponse | null>(null);

  // Step 1: Identity & Language
  const [name, setName] = useState('');
  const [industry, setIndustry] = useState('Real Estate');
  const [languagePrimary, setLanguagePrimary] = useState('hi-IN');
  const [supportedLanguages, setSupportedLanguages] = useState<string[]>(['hi-IN', 'en-IN']);

  // Step 2: Knowledge & Persona
  const [greetingMessage, setGreetingMessage] = useState(PERSONA_TEMPLATES[0].greeting);
  const [systemPrompt, setSystemPrompt] = useState(PERSONA_TEMPLATES[0].prompt);

  // Step 3: Voice, Channel & Test Call
  const [liveProviders, setLiveProviders] = useState<PortalActiveProviders | null>(null);
  const [sttProvider, setSttProvider] = useState('sarvam');
  const [llmProvider, setLlmProvider] = useState('groq');
  const [ttsProvider, setTtsProvider] = useState('azure_neural');
  const [voiceId, setVoiceId] = useState('hi-IN-SwaraNeural');
  const [allowWhatsAppTransfer, setAllowWhatsAppTransfer] = useState(true);
  const [transferPhoneNumber, setTransferPhoneNumber] = useState('');

  useEffect(() => {
    portalApi
      .listActiveProviders()
      .then((res) => {
        setLiveProviders(res);
        if (res.stt?.length && !res.stt.some((p) => p.adapterId === sttProvider)) {
          setSttProvider(res.stt[0].adapterId);
        }
        if (res.llm?.length && !res.llm.some((p) => p.adapterId === llmProvider)) {
          setLlmProvider(res.llm[0].adapterId);
        }
        if (res.tts?.length && !res.tts.some((p) => p.adapterId === ttsProvider)) {
          setTtsProvider(res.tts[0].adapterId);
        }
      })
      .catch(() => {});
  }, []);

  const sttOptions = liveProviders?.stt?.length
    ? liveProviders.stt.map((p) => ({ id: p.adapterId, label: `${p.name} (${p.latencyMs}ms)` }))
    : VOICE_PROVIDER_CATALOG.stt.map((p) => ({ id: p.id, label: p.label }));

  const llmOptions = liveProviders?.llm?.length
    ? liveProviders.llm.map((p) => ({ id: p.adapterId, label: p.name }))
    : VOICE_PROVIDER_CATALOG.llm.map((p) => ({ id: p.id, label: `${p.label} (${p.tierLabel})` }));

  const ttsOptions = liveProviders?.tts?.length
    ? liveProviders.tts.map((p) => ({ id: p.adapterId, label: p.name }))
    : VOICE_PROVIDER_CATALOG.tts.map((p) => ({ id: p.id, label: `${p.label} (${p.tierLabel})` }));

  const multiplierBps = resolveAgentCreditMultiplierBps(llmProvider, ttsProvider);

  const toggleLanguage = (langId: string) => {
    setSupportedLanguages((prev) =>
      prev.includes(langId) ? prev.filter((item) => item !== langId) : [...prev, langId]
    );
  };

  const applyTemplate = (tpl: (typeof PERSONA_TEMPLATES)[number]) => {
    setIndustry(tpl.industry);
    setGreetingMessage(tpl.greeting);
    setSystemPrompt(tpl.prompt);
  };

  const handleNext = () => {
    setError(null);
    if (step === 1) {
      if (!name.trim() || name.trim().length < 2) {
        setError('Please enter a name for your AI agent (at least 2 characters).');
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      if (!greetingMessage.trim() || !systemPrompt.trim()) {
        setError('Please provide both an opening greeting and persona instructions.');
        return;
      }
      setStep(3);
    }
  };

  const handleCreateAgent = async (launchTestCallAfter = false) => {
    setError(null);
    setSubmitting(true);
    try {
      const langs = supportedLanguages.includes(languagePrimary)
        ? supportedLanguages
        : [languagePrimary, ...supportedLanguages];

      const agent = createdAgent
        ? createdAgent
        : await portalApi.createAgent({
            name: name.trim(),
            industry,
            languagePrimary,
            supportedLanguages: langs,
            greetingMessage: greetingMessage.trim(),
            systemPrompt: systemPrompt.trim(),
            sttProvider,
            llmProvider,
            ttsProvider,
            voiceId: voiceId.trim() || 'hi-IN-SwaraNeural',
            allowWhatsAppTransfer,
            ...(transferPhoneNumber.trim() ? { transferPhoneNumber: transferPhoneNumber.trim() } : {})
          });

      setCreatedAgent(agent);

      if (launchTestCallAfter) {
        const tokenData = await portalApi.createAgentTestToken(agent.id);
        setTestCallToken(tokenData);
      } else {
        router.push('/app/agents');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save AI agent. Please review your entries.');
    } finally {
      setSubmitting(false);
    }
  };

  const steps = [
    { num: 1, title: '1. Identity & Language' },
    { num: 2, title: '2. Knowledge & Persona' },
    { num: 3, title: '3. Voice, Channel & Test Call' }
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Link
            href="/app/agents"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D94E28] hover:underline mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to AI Agents</span>
          </Link>
          <h2 className="text-xl font-extrabold text-[#141311] tracking-tight">3-Step AI Agent Setup Wizard</h2>
          <p className="text-xs text-[#57534E] mt-0.5">
            Configure your voice agent&apos;s identity, knowledge persona, and voice stack, then test it live in your browser.
          </p>
        </div>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {steps.map((s) => {
          const active = step === s.num;
          const completed = step > s.num || Boolean(createdAgent);
          return (
            <button
              key={s.num}
              type="button"
              onClick={() => {
                if (s.num < step || createdAgent) setStep(s.num as 1 | 2 | 3);
              }}
              className={`p-3.5 rounded-xl border text-left transition-all flex items-center justify-between ${
                active
                  ? 'bg-[#D94E28]/15 border-[#D94E28] text-[#141311]'
                  : completed
                  ? 'bg-white border-[#D1FAE5] text-[#166534]'
                  : 'bg-white border-[#E6E0D6] text-[#57534E]'
              }`}
            >
              <span className="text-xs font-bold">{s.title}</span>
              {completed && !active && <Check className="w-4 h-4 text-[#D94E28]" />}
            </button>
          );
        })}
      </div>

      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-[#B91C1C] text-xs">
          {error}
        </div>
      )}

      {createdAgent && (
        <div className="p-3.5 rounded-xl bg-[#ECFDF3] border border-[#D1FAE5] text-[#166534] text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#D94E28]" />
            <span>Agent <strong>{createdAgent.name}</strong> saved to your workspace.</span>
          </div>
          <Link href="/app/agents" className="text-[#D94E28] font-bold underline">
            Go to Agents List →
          </Link>
        </div>
      )}

      <div className="bg-white rounded-2xl p-6 border border-[#E6E0D6] space-y-6">
        {step === 1 && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center gap-2 pb-2 border-b border-[#E6E0D6]">
              <Bot className="w-4 h-4 text-[#D94E28]" />
              <h3 className="text-sm font-bold text-[#141311]">Step 1: Identity &amp; Language</h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="wizard-agent-name" className="block font-bold text-[#3D3A35] mb-1.5">
                  Agent Name *
                </label>
                <input
                  id="wizard-agent-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Priya — Site Visit Advisor"
                  className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="wizard-industry" className="block font-bold text-[#3D3A35] mb-1.5">
                  Industry Vertical *
                </label>
                <select
                  id="wizard-industry"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
                >
                  <option value="Real Estate">Real Estate</option>
                  <option value="Healthcare">Healthcare</option>
                  <option value="Education">Education</option>
                  <option value="E-commerce">E-commerce</option>
                  <option value="Automotive">Automotive</option>
                  <option value="BFSI">Finance &amp; Insurance</option>
                  <option value="Manufacturing">Manufacturing</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="wizard-primary-lang" className="block font-bold text-[#3D3A35] mb-1.5">
                Primary Spoken Language *
              </label>
              <select
                id="wizard-primary-lang"
                value={languagePrimary}
                onChange={(e) => setLanguagePrimary(e.target.value)}
                className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
              >
                {LANGUAGE_OPTIONS.map((lang) => (
                  <option key={lang.id} value={lang.id}>
                    {lang.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block font-bold text-[#3D3A35] mb-2">Additional Supported Languages (Code-Mixing)</span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {LANGUAGE_OPTIONS.map((lang) => (
                  <label
                    key={lang.id}
                    className="flex items-center gap-2 p-2.5 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] cursor-pointer hover:border-[#E6E0D6]"
                  >
                    <input
                      type="checkbox"
                      checked={supportedLanguages.includes(lang.id)}
                      onChange={() => toggleLanguage(lang.id)}
                      className="rounded accent-[#D94E28]"
                    />
                    <span className="text-[#141311]">{lang.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#E6E0D6]">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#D94E28]" />
                <h3 className="text-sm font-bold text-[#141311]">Step 2: Knowledge &amp; Persona</h3>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {PERSONA_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className="px-2.5 py-1 rounded-lg bg-[#FAF8F5] hover:bg-[#ECFDF3] border border-[#E6E0D6] text-[11px] font-semibold text-[#166534] cursor-pointer"
                  >
                    Use: {tpl.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="wizard-greeting" className="block font-bold text-[#3D3A35] mb-1.5">
                Opening Greeting Spoken on Call Pickup *
              </label>
              <textarea
                id="wizard-greeting"
                rows={3}
                value={greetingMessage}
                onChange={(e) => setGreetingMessage(e.target.value)}
                className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-3 text-[#141311] focus:border-[#D94E28] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="wizard-prompt" className="block font-bold text-[#3D3A35] mb-1.5">
                Agent Persona &amp; Qualification Script *
              </label>
              <textarea
                id="wizard-prompt"
                rows={6}
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-3 text-[#141311] focus:border-[#D94E28] focus:outline-none"
              />
              <p className="text-[11px] text-[#57534E] mt-1.5">
                After saving, you can attach PDFs, website URLs, and FAQs in{' '}
                <Link href="/app/knowledge" className="text-[#D94E28] underline">
                  Knowledge Base
                </Link>{' '}
                so your agent answers with verified business facts.
              </p>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-[#E6E0D6]">
              <div className="flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-[#D94E28]" />
                <h3 className="text-sm font-bold text-[#141311]">Step 3: Voice, Channel &amp; Test Call</h3>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#ECFDF3] border border-[#D1FAE5] text-[#D94E28] font-bold">
                Credit Rate: {(multiplierBps / 100).toFixed(1)}x
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label htmlFor="wizard-stt" className="block font-bold text-[#3D3A35] mb-1.5">
                  Speech Recognition
                </label>
                <select
                  id="wizard-stt"
                  value={sttProvider}
                  onChange={(e) => setSttProvider(e.target.value)}
                  className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
                >
                  {sttOptions.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="wizard-llm" className="block font-bold text-[#3D3A35] mb-1.5">
                  Reasoning Engine
                </label>
                <select
                  id="wizard-llm"
                  value={llmProvider}
                  onChange={(e) => setLlmProvider(e.target.value)}
                  className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
                >
                  {llmOptions.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="wizard-tts" className="block font-bold text-[#3D3A35] mb-1.5">
                  Voice Synthesis
                </label>
                <select
                  id="wizard-tts"
                  value={ttsProvider}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setTtsProvider(nextId);
                    const spec = VOICE_PROVIDER_CATALOG.tts.find((t) => t.id === nextId);
                    if (spec?.defaultVoiceId) setVoiceId(spec.defaultVoiceId);
                  }}
                  className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
                >
                  {ttsOptions.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="wizard-voice-id" className="block font-bold text-[#3D3A35] mb-1.5">
                  Voice Profile ID
                </label>
                <input
                  id="wizard-voice-id"
                  type="text"
                  value={voiceId}
                  onChange={(e) => setVoiceId(e.target.value)}
                  className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] font-mono focus:border-[#D94E28] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="wizard-transfer-phone" className="block font-bold text-[#3D3A35] mb-1.5">
                  Phone Number for Human Handoff (Optional)
                </label>
                <input
                  id="wizard-transfer-phone"
                  type="text"
                  value={transferPhoneNumber}
                  onChange={(e) => setTransferPhoneNumber(e.target.value)}
                  placeholder="+919876543210"
                  className="w-full bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl p-2.5 text-[#141311] focus:border-[#D94E28] focus:outline-none"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-[#3D3A35] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={allowWhatsAppTransfer}
                onChange={(e) => setAllowWhatsAppTransfer(e.target.checked)}
                className="rounded accent-[#D94E28]"
              />
              <span>Route WhatsApp Business call handoffs to Live Inbox in this portal</span>
            </label>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E6E0D6]">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              className="px-4 py-2 rounded-xl bg-[#FAF8F5] hover:bg-[#F3EFE8] text-xs font-bold text-[#141311] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Previous Step</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            {step < 3 ? (
              <button
                type="button"
                onClick={handleNext}
                className="px-5 py-2.5 rounded-xl bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>Continue</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleCreateAgent(false)}
                  className="px-4 py-2.5 rounded-xl bg-[#F3EFE8] hover:bg-white/15 border border-[#E6E0D6] text-[#141311] text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Saving...' : 'Save Agent'}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleCreateAgent(true)}
                  className="px-5 py-2.5 rounded-xl bg-[#141311] hover:bg-[#24221F] text-[#FAF8F5] text-xs font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Preparing Call...' : 'Save & Launch Test Call'}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {testCallToken && createdAgent && (
        <LiveKitTestCallPanel
          title={`Live Test Call: ${createdAgent.name}`}
          subtitle={`${createdAgent.languagePrimary} · ${createdAgent.industry}`}
          tokenData={testCallToken}
          greetingMessage={createdAgent.greetingMessage}
          onClose={() => setTestCallToken(null)}
        />
      )}
    </div>
  );
}
