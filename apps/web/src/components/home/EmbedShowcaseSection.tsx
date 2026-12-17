'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight, Check, Code2, Copy, Download, FileText, Sparkles, Terminal } from 'lucide-react';

const EMBED_SNIPPET = `<script
  src="https://emperornexus.com/embed/widget.js"
  data-widget-key="enx_pub_your_workspace_key"
  async
></script>`;

const REST_API_SAMPLE = `// 1. Load workspace widget configuration
GET https://emperornexus.com/api/v1/widget/config?key=enx_pub_...

// 2. Send a live AI chat turn grounded in your Knowledge Base
POST https://emperornexus.com/api/v1/widget/chat
Headers: { "X-Widget-Key": "enx_pub_...", "Content-Type": "application/json" }
Body:    { "message": "Share pricing plans and setup steps" }

// 3. Trigger consent-first WhatsApp Call Now
POST https://emperornexus.com/api/v1/widget/call-now
Headers: { "X-Widget-Key": "enx_pub_...", "Content-Type": "application/json" }
Body:    { "name": "Aarav", "phone": "+919825011001", "preferredChannel": "WHATSAPP" }`;

const BRAND_ASSETS = [
  {
    title: 'EmperorNexus Plan Brochure',
    subtitle: 'Full commercial plans, voice + chat breakdown & 1-line embed',
    img: '/brand/emperornexus-plan-brochure.png',
    download: '/brand/emperornexus-plan-brochure.pdf',
    badge: 'PDF + PNG'
  },
  {
    title: '3-Step Script Setup Guide',
    subtitle: 'Visual guide shared automatically on WhatsApp during onboarding',
    img: '/brand/setup-guide-script-embed.png',
    download: '/brand/setup-guide-script-embed.png',
    badge: 'Setup Guide'
  },
  {
    title: 'WhatsApp Call Now Guide',
    subtitle: 'Shows customers how consent-first WhatsApp callbacks work',
    img: '/brand/setup-guide-call-now.png',
    download: '/brand/setup-guide-call-now.png',
    badge: 'Call Now'
  }
];

export function EmbedShowcaseSection() {
  const [activeTab, setActiveTab] = useState<'script' | 'api' | 'assets'>('script');
  const [copied, setCopied] = useState(false);

  const handleCopy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <section
      id="website-script"
      className="scroll-mt-24 py-20 sm:py-28 bg-white border-b border-[#E4DFD5]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#736E66]">
              05 / Copy-Paste Integration &amp; WhatsApp Assets
            </p>
            <h2 className="font-editorial text-4xl sm:text-5xl text-[#141311] leading-[1.04]">
              Add to any website in{' '}
              <span className="italic text-[#6D28D9]">one clean line of code.</span>
            </h2>
            <p className="text-[15.5px] text-[#4B4742] leading-relaxed">
              Embed AI Chat, WhatsApp-verified Call Now, and live browser Voice Calls on WordPress,
              Shopify, React, or custom HTML — or build bespoke flows on our developer endpoints.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Integration showcase modes"
            className="inline-flex items-center p-1 rounded-full bg-[#F5F4F0] border border-[#E4DFD5] w-fit"
          >
            {[
              { id: 'script' as const, label: 'Website Script', icon: Code2 },
              { id: 'api' as const, label: 'Developer Endpoints', icon: Terminal },
              { id: 'assets' as const, label: 'Brochure & Guides', icon: Sparkles }
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    active ? 'text-white' : 'text-[#4B4742] hover:text-[#141311]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="embed-showcase-tab"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-full bg-[#111114]"
                    />
                  )}
                  <Icon className="relative z-10 w-3.5 h-3.5" />
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {activeTab === 'script' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 rounded-[24px] bg-[#111114] text-[#F5F4F0] p-6 sm:p-7 border border-[#23232A] shadow-[0_24px_60px_-30px_rgba(20,19,17,0.35)] space-y-5">
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-white/10">
                <div>
                  <p className="text-xs font-semibold text-white">Paste before &lt;/body&gt;</p>
                  <p className="text-[11px] text-[#A8A49B] mt-0.5">
                    Works on Shopify, WordPress, Webflow, Next.js &amp; plain HTML
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(EMBED_SNIPPET)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-[#141311] hover:bg-[#ECE8DF] text-xs font-semibold transition-colors cursor-pointer shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#0F766E]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy Snippet'}</span>
                </button>
              </div>
              <pre className="font-mono text-xs sm:text-[13px] text-[#E6E2DA] overflow-x-auto leading-relaxed">
                <code>{EMBED_SNIPPET}</code>
              </pre>
            </div>

            <div className="lg:col-span-5 space-y-4">
              {[
                {
                  title: 'Isolated styling, zero CSS leaks',
                  desc: 'The floating launcher renders inside an encapsulated container so your website layout and fonts stay untouched.'
                },
                {
                  title: 'Domain allowlist protection',
                  desc: 'Only your approved website domains can load your workspace key, chat brain, or Call Now triggers.'
                },
                {
                  title: 'Instant WhatsApp & CRM sync',
                  desc: 'Every chat transcript, lead score, and confirmed callback flows straight into your workspace.'
                }
              ].map((item) => (
                <div
                  key={item.title}
                  className="p-5 rounded-2xl bg-[#FAF9F6] border border-[#E4DFD5]"
                >
                  <h3 className="text-sm font-bold text-[#141311]">{item.title}</h3>
                  <p className="text-xs sm:text-[13px] text-[#4B4742] mt-1 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              ))}
              <Link
                href="/register"
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#141311] hover:text-[#6D28D9] transition-colors pt-1"
              >
                <span>Generate your workspace script key</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        )}

        {activeTab === 'api' && (
          <div className="rounded-[24px] bg-[#111114] text-[#F5F4F0] p-6 sm:p-8 border border-[#23232A] shadow-[0_24px_60px_-30px_rgba(20,19,17,0.35)] space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
              <div>
                <p className="text-sm font-semibold text-white">Direct Custom Website Integration</p>
                <p className="text-xs text-[#A8A49B] mt-0.5">
                  Build your own chat drawer, custom Call Now button, or CRM trigger using your workspace widget key.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(REST_API_SAMPLE)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-[#141311] hover:bg-[#ECE8DF] text-xs font-semibold transition-colors cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#0F766E]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy Examples'}</span>
              </button>
            </div>
            <pre className="font-mono text-xs sm:text-[13px] text-[#E6E2DA] overflow-x-auto leading-relaxed">
              <code>{REST_API_SAMPLE}</code>
            </pre>
          </div>
        )}

        {activeTab === 'assets' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {BRAND_ASSETS.map((asset) => (
                <div
                  key={asset.title}
                  className="editorial-card rounded-2xl overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="aspect-[4/3] bg-[#111114] overflow-hidden border-b border-[#E4DFD5]">
                      <img
                        src={asset.img}
                        alt={asset.title}
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
                    <div className="p-5">
                      <span className="inline-block font-mono text-[10px] uppercase tracking-[0.12em] text-[#6D28D9] font-semibold mb-1.5">
                        {asset.badge}
                      </span>
                      <h3 className="text-base font-bold text-[#141311]">{asset.title}</h3>
                      <p className="text-xs text-[#4B4742] mt-1 leading-relaxed">
                        {asset.subtitle}
                      </p>
                    </div>
                  </div>
                  <div className="px-5 pb-5">
                    <a
                      href={asset.download}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F5F4F0] hover:bg-[#111114] hover:text-white border border-[#D6D0C4] text-xs font-semibold text-[#141311] transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Preview / Download</span>
                    </a>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between flex-wrap gap-3 p-5 rounded-2xl bg-[#FAF9F6] border border-[#E4DFD5]">
              <div className="flex items-center gap-3">
                <FileText className="w-5 h-5 text-[#6D28D9] shrink-0" />
                <p className="text-xs sm:text-sm text-[#4B4742]">
                  Riya can also send this exact brochure and visual setup guides straight to your WhatsApp during any live call or chat.
                </p>
              </div>
              <a
                href="/brand/emperornexus-plan-brochure.pdf"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#111114] hover:bg-[#6D28D9] text-white text-xs font-semibold transition-colors"
              >
                <span>Open Full PDF Brochure</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
