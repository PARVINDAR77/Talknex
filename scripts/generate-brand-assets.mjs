#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT_DIR, 'apps', 'web', 'public', 'brand');
const OFFICIAL_LOGO_PATH = path.join(ROOT_DIR, 'apps', 'web', 'public', 'logo.png');
const OFFICIAL_LOGO_DATA_URI = `data:image/png;base64,${fs.readFileSync(OFFICIAL_LOGO_PATH).toString('base64')}`;

function findChromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error('Could not find Chrome/Edge executable. Set CHROME_PATH env variable.');
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 9222;
      srv.close(() => resolve(port));
    });
  });
}

async function waitForCdpTarget(port, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (res.ok) {
        const targets = await res.json();
        const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) return page.webSocketDebuggerUrl;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Timed out waiting for Chrome DevTools target');
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) {
          reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        } else {
          resolve(msg.result);
        }
      } else if (msg.method) {
        for (const listener of this.events) {
          listener(msg.method, msg.params);
        }
      }
    });
  }

  async send(method, params = {}) {
    await this.ready;
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  waitForEvent(methodName, timeoutMs = 10000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.events = this.events.filter((fn) => fn !== handler);
        reject(new Error(`Timed out waiting for ${methodName}`));
      }, timeoutMs);
      const handler = (m, p) => {
        if (m === methodName) {
          clearTimeout(timer);
          this.events = this.events.filter((fn) => fn !== handler);
          resolve(p);
        }
      };
      this.events.push(handler);
    });
  }

  close() {
    try {
      this.ws.close();
    } catch {
      // ignore
    }
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const SHARED_CSS = `
  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  html, body {
    background: #050507;
    color: #F5F5F7;
    font-family: 'Plus Jakarta Sans', 'Segoe UI', system-ui, -apple-system, sans-serif;
    overflow: hidden;
  }
  .mono {
    font-family: 'JetBrains Mono', 'Cascadia Code', 'Consolas', monospace;
  }
  .display {
    font-family: 'Syne', 'Plus Jakarta Sans', 'Segoe UI', sans-serif;
  }
  .canvas {
    position: relative;
    width: 100%;
    height: 100%;
    background:
      radial-gradient(900px 540px at 88% -6%, rgba(150, 61, 255, 0.22), transparent 62%),
      radial-gradient(700px 440px at -8% 102%, rgba(16, 185, 129, 0.12), transparent 60%),
      linear-gradient(180deg, #050507 0%, #08080D 52%, #050507 100%);
    padding: 40px 46px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .grid-overlay {
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(rgba(255,255,255,0.028) 1px, transparent 1px),
      linear-gradient(90deg, rgba(255,255,255,0.028) 1px, transparent 1px);
    background-size: 48px 48px;
    pointer-events: none;
  }
  .content {
    position: relative;
    z-index: 2;
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-bottom: 16px;
    border-bottom: 1px solid rgba(255,255,255,0.09);
  }
  .brand-lockup {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .brand-logo-img {
    height: 46px;
    width: auto;
    display: block;
    object-fit: contain;
  }
  .brand-divider {
    width: 1px;
    height: 26px;
    background: rgba(255,255,255,0.14);
  }
  .brand-sub {
    font-size: 12px;
    font-weight: 600;
    color: #B4B4C2;
    letter-spacing: 0.01em;
  }
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 7px 14px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    background: rgba(150, 61, 255, 0.14);
    border: 1px solid rgba(150, 61, 255, 0.38);
    color: #D9B8FF;
  }
  .pill-emerald {
    background: rgba(16, 185, 129, 0.13);
    border: 1px solid rgba(16, 185, 129, 0.36);
    color: #6EE7B7;
  }
  .dot-live {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: #10B981;
    box-shadow: 0 0 10px rgba(16, 185, 129, 0.85);
  }
  .card {
    background: rgba(17, 17, 24, 0.92);
    border: 1px solid rgba(255, 255, 255, 0.10);
    border-radius: 18px;
  }
  .card-violet {
    background: linear-gradient(180deg, rgba(150, 61, 255, 0.14) 0%, rgba(17, 17, 24, 0.96) 100%);
    border: 1.5px solid rgba(150, 61, 255, 0.55);
    box-shadow: 0 16px 40px rgba(150, 61, 255, 0.16);
  }
  .footer-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-top: 14px;
    border-top: 1px solid rgba(255,255,255,0.09);
    font-size: 13px;
    color: #B4B4C2;
  }
  .footer-bar strong {
    color: #F5F5F7;
  }
`;

const LOGO_LOCKUP_HTML = `
  <img src="${OFFICIAL_LOGO_DATA_URI}" alt="EmperorNexus" class="brand-logo-img" />
`;

function wrapHtml(width, height, bodyContent, extraCss = '') {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <style>
    @page { size: ${width}px ${height}px; margin: 0; }
    html, body { width: ${width}px; height: ${height}px; }
    ${SHARED_CSS}
    ${extraCss}
  </style>
</head>
<body>
  <div class="canvas">
    <div class="grid-overlay"></div>
    <div class="content">
      ${bodyContent}
    </div>
  </div>
</body>
</html>`;
}

function buildBrochureHtml() {
  const plans = [
    {
      name: 'Starter',
      price: '₹2,999',
      annual: '₹28,790 / year',
      tagline: 'Automated outreach & inbound handling for growing teams',
      mins: '750 mins/mo',
      agents: '2 AI Agents',
      concurrency: '5 Concurrent Calls',
      langs: 'Hindi & English',
      highlights: [
        'Inbound & Outbound Phone Calling',
        'Knowledge Base (FAQ & Text)',
        'Call Recording & Bilingual Transcripts',
      ],
      popular: false,
    },
    {
      name: 'Growth',
      price: '₹7,999',
      annual: '₹76,790 / year',
      tagline: 'Most popular for scaling Phone, WhatsApp & Website AI',
      mins: '2,500 mins/mo',
      agents: '5 AI Agents',
      concurrency: '20 Concurrent Calls',
      langs: 'Hindi, Gujarati, English + 5 more',
      highlights: [
        'Official WhatsApp Business Calling',
        'PDF, URL & FAQ Knowledge Brain',
        'Lead Qualification, CRM Push & Live Handoff',
      ],
      popular: true,
    },
    {
      name: 'Business',
      price: '₹19,999',
      annual: '₹1,91,990 / year',
      tagline: 'Priority concurrency, human handoff & custom CRM webhooks',
      mins: '7,500 mins/mo',
      agents: '15 AI Agents',
      concurrency: '50 Concurrent Calls',
      langs: 'All 12+ Indian Languages',
      highlights: [
        'Calendar Booking & Live CRM Lookups',
        'Custom Webhooks & Team Role Access',
        'Priority Support & Onboarding',
      ],
      popular: false,
    },
    {
      name: 'Scale',
      price: '₹49,999',
      annual: '₹4,79,990 / year',
      tagline: 'High-volume multi-workspace outreach & dedicated capacity',
      mins: '22,000 mins/mo',
      agents: '100 AI Agents',
      concurrency: '150 Concurrent Calls',
      langs: 'All 12+ Indian Languages',
      highlights: [
        'Multi-Workspace Campaign Automation',
        'Website <script> Embed + Full API Access',
        '24/7 Priority SLA & Dedicated Manager',
      ],
      popular: false,
    },
  ];

  const extraCss = `
    .hero-block { margin-top: 16px; }
    .hero-h1 {
      font-size: 38px;
      line-height: 1.12;
      font-weight: 800;
      letter-spacing: -0.025em;
      color: #F5F5F7;
      margin-bottom: 10px;
    }
    .hero-h1 .accent { color: #B47CFF; }
    .hero-sub {
      font-size: 15.5px;
      line-height: 1.48;
      color: #B4B4C2;
      max-width: 1020px;
    }
    .pillars-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 14px;
      margin-top: 16px;
    }
    .pillar-card {
      padding: 15px 18px;
      background: rgba(11, 11, 16, 0.9);
      border: 1px solid rgba(255,255,255,0.09);
      border-radius: 14px;
    }
    .pillar-num {
      font-size: 11px;
      font-weight: 700;
      color: #B47CFF;
      letter-spacing: 0.08em;
      margin-bottom: 5px;
    }
    .pillar-title {
      font-size: 16px;
      font-weight: 700;
      color: #F5F5F7;
      margin-bottom: 4px;
    }
    .pillar-desc {
      font-size: 12.5px;
      line-height: 1.45;
      color: #9A9AB0;
    }
    .pricing-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-top: 18px;
      margin-bottom: 12px;
    }
    .pricing-title {
      font-size: 20px;
      font-weight: 800;
      color: #F5F5F7;
    }
    .draft-badge {
      padding: 5px 12px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.07em;
      background: rgba(245, 158, 11, 0.14);
      border: 1px solid rgba(245, 158, 11, 0.42);
      color: #FCD34D;
      text-transform: uppercase;
    }
    .plans-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 14px;
    }
    .plan-card {
      padding: 18px 20px;
      border-radius: 16px;
      position: relative;
    }
    .plan-top {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      margin-bottom: 6px;
    }
    .plan-name {
      font-size: 19px;
      font-weight: 800;
      color: #F5F5F7;
    }
    .popular-tag {
      display: inline-block;
      margin-left: 8px;
      padding: 3px 9px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 700;
      background: #963DFF;
      color: #FFFFFF;
      vertical-align: middle;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .plan-price {
      text-align: right;
    }
    .plan-price .amt {
      font-size: 24px;
      font-weight: 800;
      color: #F5F5F7;
    }
    .plan-price .per {
      font-size: 12px;
      color: #9A9AB0;
    }
    .plan-price .yr {
      font-size: 11px;
      color: #10B981;
      font-weight: 600;
    }
    .plan-tagline {
      font-size: 12.5px;
      color: #B4B4C2;
      margin-bottom: 12px;
    }
    .specs-row {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      margin-bottom: 12px;
    }
    .spec-box {
      padding: 7px 9px;
      border-radius: 9px;
      background: rgba(255,255,255,0.04);
      border: 1px solid rgba(255,255,255,0.07);
      font-size: 11.5px;
      font-weight: 700;
      color: #E7E7EE;
      text-align: center;
    }
    .plan-list {
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 6px;
      font-size: 12.5px;
      color: #C7C7D4;
    }
    .plan-list li::before {
      content: "✓ ";
      color: #10B981;
      font-weight: 800;
    }
    .enterprise-bar {
      margin-top: 14px;
      padding: 16px 22px;
      border-radius: 16px;
      background: linear-gradient(90deg, rgba(150, 61, 255, 0.16), rgba(16, 185, 129, 0.10));
      border: 1px solid rgba(150, 61, 255, 0.40);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 20px;
    }
    .ent-title {
      font-size: 17px;
      font-weight: 800;
      color: #F5F5F7;
      margin-bottom: 4px;
    }
    .ent-desc {
      font-size: 13px;
      color: #C7C7D4;
    }
    .ent-cta {
      padding: 11px 18px;
      border-radius: 12px;
      background: #963DFF;
      color: #FFFFFF;
      font-size: 13px;
      font-weight: 700;
      white-space: nowrap;
    }
    .snippet-strip {
      margin-top: 14px;
      padding: 13px 16px;
      border-radius: 12px;
      background: #0B0B10;
      border: 1px solid rgba(255,255,255,0.10);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }
    .snippet-label {
      font-size: 12px;
      font-weight: 700;
      color: #B47CFF;
      white-space: nowrap;
    }
    .snippet-code {
      font-size: 12px;
      color: #6EE7B7;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .callnow-strip {
      margin-top: 14px;
      padding: 14px 18px;
      border-radius: 14px;
      background: rgba(16, 185, 129, 0.08);
      border: 1px solid rgba(16, 185, 129, 0.28);
      display: grid;
      grid-template-columns: 1fr auto;
      align-items: center;
      gap: 16px;
    }
    .callnow-steps {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 12.5px;
      color: #E5E5EE;
      flex-wrap: wrap;
    }
    .step-chip {
      padding: 5px 10px;
      border-radius: 8px;
      background: rgba(255,255,255,0.06);
      border: 1px solid rgba(255,255,255,0.10);
      font-weight: 600;
    }
  `;

  const body = `
    <div>
      <div class="topbar">
        <div class="brand-lockup">
          ${LOGO_LOCKUP_HTML}
          <div class="brand-divider"></div>
          <div class="brand-sub">emperornexus.com · Unified Business AI</div>
        </div>
        <div class="pill"><span class="dot-live"></span> AI Voice Calls · AI Chat · Website Script</div>
      </div>

      <div class="hero-block">
        <h1 class="hero-h1 display">One Platform for <span class="accent">AI Voice Calls</span>, AI Chat &amp; Website Integration</h1>
        <p class="hero-sub">
          Turn every website visitor, WhatsApp message, and phone call into booked appointments and qualified leads — speaking natural Hindi, Gujarati, Hinglish, and English 24/7.
        </p>
      </div>

      <div class="pillars-grid">
        <div class="pillar-card">
          <div class="pillar-num mono">01 · AI VOICE CALLS</div>
          <div class="pillar-title">Phone Lines &amp; WhatsApp Voice</div>
          <div class="pillar-desc">Inbound support, instant lead follow-ups, COD confirmations, and live advisor handoff with Indian calling compliance.</div>
        </div>
        <div class="pillar-card">
          <div class="pillar-num mono">02 · AI CHAT BRAIN</div>
          <div class="pillar-title">Website &amp; WhatsApp Chat</div>
          <div class="pillar-desc">One unified knowledge brain trained on your PDFs, URLs, and FAQs with live order lookups and asset sharing.</div>
        </div>
        <div class="pillar-card">
          <div class="pillar-num mono">03 · 1-LINE SCRIPT &amp; API</div>
          <div class="pillar-title">Copy-Paste Website Widget</div>
          <div class="pillar-desc">Paste one script tag before &lt;/body&gt; for AI Chat, Voice Calls, and WhatsApp-verified Call Now callbacks.</div>
        </div>
      </div>

      <div class="pricing-header">
        <div class="pricing-title display">Plans &amp; Capacity Overview</div>
        <div class="draft-badge">Draft Pricing for Review</div>
      </div>

      <div class="plans-grid">
        ${plans
          .map(
            (p) => `
          <div class="plan-card ${p.popular ? 'card-violet' : 'card'}">
            <div class="plan-top">
              <div>
                <div class="plan-name">${escapeHtml(p.name)}${p.popular ? '<span class="popular-tag">Most Popular</span>' : ''}</div>
              </div>
              <div class="plan-price">
                <div><span class="amt">${escapeHtml(p.price)}</span> <span class="per">/mo</span></div>
                <div class="yr">${escapeHtml(p.annual)} (Save 20%)</div>
              </div>
            </div>
            <div class="plan-tagline">${escapeHtml(p.tagline)}</div>
            <div class="specs-row">
              <div class="spec-box">${escapeHtml(p.mins)}</div>
              <div class="spec-box">${escapeHtml(p.agents)}</div>
              <div class="spec-box">${escapeHtml(p.concurrency)}</div>
            </div>
            <ul class="plan-list">
              <li>Languages: ${escapeHtml(p.langs)}</li>
              ${p.highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}
            </ul>
          </div>`
          )
          .join('')}
      </div>

      <div class="enterprise-bar">
        <div>
          <div class="ent-title">Enterprise · Custom Pricing &amp; Dedicated Capacity</div>
          <div class="ent-desc">Dedicated phone trunks, custom brand voices, unlimited workspaces, bespoke CRM integrations, and guaranteed uptime SLAs.</div>
        </div>
        <div class="ent-cta">Custom Quote →</div>
      </div>

      <div class="callnow-strip">
        <div>
          <div style="font-size:12px;font-weight:800;color:#6EE7B7;letter-spacing:0.06em;margin-bottom:8px;" class="mono">WHATSAPP-VERIFIED "CALL NOW" WORKFLOW</div>
          <div class="callnow-steps">
            <span class="step-chip">1. Visitor submits Call Now</span>
            <span>→</span>
            <span class="step-chip">2. Instant WhatsApp "Hi" arrives</span>
            <span>→</span>
            <span class="step-chip">3. Visitor replies YES</span>
            <span>→</span>
            <span class="step-chip" style="border-color:rgba(16,185,129,0.45);color:#6EE7B7;">4. AI Voice Call connects</span>
          </div>
        </div>
        <div class="pill pill-emerald" style="font-size:10px;">Consent-First Calling</div>
      </div>

      <div class="snippet-strip">
        <div class="snippet-label mono">1-LINE EMBED</div>
        <div class="snippet-code mono">&lt;script src="https://emperornexus.com/embed/widget.js" data-widget-key="enx_pub_your_key" async&gt;&lt;/script&gt;</div>
      </div>
    </div>

    <div class="footer-bar">
      <div><strong>EmperorNexus</strong> · https://emperornexus.com · Draft Plan Brochure</div>
      <div>Sales &amp; Custom Demos: <strong>sales@emperornexus.com</strong></div>
    </div>
  `;

  return wrapHtml(1200, 1600, body, extraCss);
}

function buildFeatureVoiceHtml() {
  const extraCss = `
    .split {
      display: grid;
      grid-template-columns: 1.08fr 0.92fr;
      gap: 32px;
      align-items: center;
      margin-top: 12px;
      flex: 1;
    }
    .eyebrow {
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.1em;
      color: #B47CFF;
      margin-bottom: 10px;
    }
    .h1 {
      font-size: 38px;
      line-height: 1.12;
      font-weight: 800;
      letter-spacing: -0.025em;
      margin-bottom: 14px;
    }
    .lead {
      font-size: 15.5px;
      line-height: 1.55;
      color: #B4B4C2;
      margin-bottom: 22px;
    }
    .feat-list {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .feat-item {
      padding: 14px 16px;
      border-radius: 14px;
      background: rgba(17, 17, 24, 0.9);
      border: 1px solid rgba(255,255,255,0.09);
    }
    .feat-title {
      font-size: 14px;
      font-weight: 700;
      color: #F5F5F7;
      margin-bottom: 5px;
    }
    .feat-desc {
      font-size: 12.5px;
      line-height: 1.45;
      color: #9A9AB0;
    }
    .console {
      padding: 22px;
      border-radius: 20px;
      background: linear-gradient(180deg, #11111B 0%, #0A0A10 100%);
      border: 1.5px solid rgba(150, 61, 255, 0.45);
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .console-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-bottom: 12px;
      border-bottom: 1px solid rgba(255,255,255,0.08);
    }
    .agent-meta {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .avatar {
      width: 44px;
      height: 44px;
      border-radius: 12px;
      background: linear-gradient(135deg, #963DFF, #5B16B8);
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: 18px;
    }
    .wave-box {
      padding: 16px;
      border-radius: 14px;
      background: rgba(150, 61, 255, 0.08);
      border: 1px solid rgba(150, 61, 255, 0.28);
      text-align: center;
    }
    .bubble {
      padding: 12px 14px;
      border-radius: 12px;
      font-size: 13px;
      line-height: 1.45;
    }
    .bubble-user {
      background: rgba(255,255,255,0.06);
      border: 1px solid rgba(255,255,255,0.08);
      color: #E5E5EE;
    }
    .bubble-ai {
      background: rgba(150, 61, 255, 0.14);
      border: 1px solid rgba(150, 61, 255, 0.35);
      color: #F5F5F7;
    }
    .chips {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .chip {
      padding: 6px 10px;
      border-radius: 8px;
      font-size: 11.5px;
      font-weight: 700;
      background: rgba(16, 185, 129, 0.13);
      border: 1px solid rgba(16, 185, 129, 0.35);
      color: #6EE7B7;
    }
    .chip-v {
      background: rgba(150, 61, 255, 0.14);
      border: 1px solid rgba(150, 61, 255, 0.35);
      color: #D9B8FF;
    }
  `;

  const body = `
    <div class="topbar">
      <div class="brand-lockup">
        ${LOGO_LOCKUP_HTML}
      </div>
      <div class="pill pill-emerald"><span class="dot-live"></span> Feature 01 · AI Voice Calls</div>
    </div>

    <div class="split">
      <div>
        <div class="eyebrow mono">DUAL-CHANNEL TELEPHONY &amp; WHATSAPP VOICE</div>
        <h1 class="h1 display">Natural AI Voice Calls on Phone &amp; WhatsApp</h1>
        <p class="lead">
          Handle inbound inquiries, instant lead callbacks, and appointment confirmations with responsive regional voices that listen naturally and hand off to your human team whenever needed.
        </p>

        <div class="feat-list">
          <div class="feat-item">
            <div class="feat-title">Phone &amp; WhatsApp Calling</div>
            <div class="feat-desc">Run automated calls over business phone lines and official WhatsApp Business Voice seamlessly.</div>
          </div>
          <div class="feat-item">
            <div class="feat-title">12+ Indian Languages</div>
            <div class="feat-desc">Fluent Hindi, Gujarati, Hinglish, and English with mid-call language adaptation.</div>
          </div>
          <div class="feat-item">
            <div class="feat-title">Smart Barge-In &amp; Clarity</div>
            <div class="feat-desc">Callers can interrupt naturally while background office or street noise stays filtered out.</div>
          </div>
          <div class="feat-item">
            <div class="feat-title">Instant Human Handoff</div>
            <div class="feat-desc">Transfer warm prospects live to your team phone or browser inbox with full call context.</div>
          </div>
        </div>
      </div>

      <div class="console">
        <div class="console-head">
          <div class="agent-meta">
            <div class="avatar">R</div>
            <div>
              <div style="font-size:15px;font-weight:700;">Riya · EmperorNexus AI</div>
              <div style="font-size:12px;color:#6EE7B7;">● Connected · 00:42 · WhatsApp Voice</div>
            </div>
          </div>
          <div class="pill" style="padding:5px 10px;font-size:10px;">Hindi / Hinglish</div>
        </div>

        <div class="wave-box">
          <svg width="100%" height="54" viewBox="0 0 360 54" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="12" y="20" width="6" height="14" rx="3" fill="#963DFF"/>
            <rect x="26" y="12" width="6" height="30" rx="3" fill="#B47CFF"/>
            <rect x="40" y="6" width="6" height="42" rx="3" fill="#963DFF"/>
            <rect x="54" y="15" width="6" height="24" rx="3" fill="#10B981"/>
            <rect x="68" y="9" width="6" height="36" rx="3" fill="#B47CFF"/>
            <rect x="82" y="18" width="6" height="18" rx="3" fill="#963DFF"/>
            <rect x="96" y="4" width="6" height="46" rx="3" fill="#10B981"/>
            <rect x="110" y="12" width="6" height="30" rx="3" fill="#B47CFF"/>
            <rect x="124" y="16" width="6" height="22" rx="3" fill="#963DFF"/>
            <rect x="138" y="7" width="6" height="40" rx="3" fill="#B47CFF"/>
            <rect x="152" y="14" width="6" height="26" rx="3" fill="#10B981"/>
            <rect x="166" y="3" width="6" height="48" rx="3" fill="#963DFF"/>
            <rect x="180" y="10" width="6" height="34" rx="3" fill="#B47CFF"/>
            <rect x="194" y="17" width="6" height="20" rx="3" fill="#963DFF"/>
            <rect x="208" y="8" width="6" height="38" rx="3" fill="#10B981"/>
            <rect x="222" y="14" width="6" height="26" rx="3" fill="#B47CFF"/>
            <rect x="236" y="6" width="6" height="42" rx="3" fill="#963DFF"/>
            <rect x="250" y="16" width="6" height="22" rx="3" fill="#10B981"/>
            <rect x="264" y="10" width="6" height="34" rx="3" fill="#B47CFF"/>
            <rect x="278" y="18" width="6" height="18" rx="3" fill="#963DFF"/>
            <rect x="292" y="9" width="6" height="36" rx="3" fill="#B47CFF"/>
            <rect x="306" y="14" width="6" height="26" rx="3" fill="#10B981"/>
            <rect x="320" y="19" width="6" height="16" rx="3" fill="#963DFF"/>
            <rect x="334" y="22" width="6" height="10" rx="3" fill="#B47CFF"/>
          </svg>
          <div style="font-size:11.5px;color:#B4B4C2;margin-top:4px;">Real-time natural dialogue with instant interruption handling</div>
        </div>

        <div class="bubble bubble-user">
          <div style="font-size:10.5px;color:#9A9AB0;font-weight:700;margin-bottom:3px;">CALLER</div>
          "Growth plan ke features aur setup details WhatsApp par bhej dijiye, aur kal 4 PM demo book kar dijiye."
        </div>
        <div class="bubble bubble-ai">
          <div style="font-size:10.5px;color:#D9B8FF;font-weight:700;margin-bottom:3px;">EMPERORNEX AI</div>
          "जी ज़रूर! मैंने आपके WhatsApp पर Growth Plan ब्रॉशर और सेटअप गाइड भेज दी है, और कल शाम 4 बजे का डेमो स्लॉट कन्फर्म कर दिया है।"
        </div>

        <div class="chips">
          <div class="chip">✓ Demo Booked: 4:00 PM</div>
          <div class="chip">✓ Brochure Sent on WhatsApp</div>
          <div class="chip chip-v">HOT Lead Qualified</div>
        </div>
      </div>
    </div>

    <div class="footer-bar">
      <div><strong>EmperorNexus AI Voice</strong> · Phone Lines + WhatsApp Business Calling</div>
      <div><strong>https://emperornexus.com</strong> · sales@emperornexus.com</div>
    </div>
  `;

  return wrapHtml(1200, 900, body, extraCss);
}

function buildFeatureChatHtml() {
  const extraCss = `
    .split {
      display: grid;
      grid-template-columns: 1.05fr 0.95fr;
      gap: 32px;
      align-items: center;
      margin-top: 12px;
      flex: 1;
    }
    .eyebrow {
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.1em;
      color: #B47CFF;
      margin-bottom: 10px;
    }
    .h1 {
      font-size: 38px;
      line-height: 1.12;
      font-weight: 800;
      letter-spacing: -0.025em;
      margin-bottom: 14px;
    }
    .lead {
      font-size: 15.5px;
      line-height: 1.55;
      color: #B4B4C2;
      margin-bottom: 22px;
    }
    .feat-list {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .feat-item {
      padding: 14px 16px;
      border-radius: 14px;
      background: rgba(17, 17, 24, 0.9);
      border: 1px solid rgba(255,255,255,0.09);
    }
    .feat-title {
      font-size: 14px;
      font-weight: 700;
      color: #F5F5F7;
      margin-bottom: 5px;
    }
    .feat-desc {
      font-size: 12.5px;
      line-height: 1.45;
      color: #9A9AB0;
    }
    .chat-window {
      padding: 20px;
      border-radius: 20px;
      background: linear-gradient(180deg, #11111B 0%, #0A0A10 100%);
      border: 1.5px solid rgba(150, 61, 255, 0.45);
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .chat-tabs {
      display: flex;
      gap: 8px;
      padding-bottom: 12px;
      border-bottom: 1px solid rgba(255,255,255,0.08);
    }
    .tab {
      padding: 6px 12px;
      border-radius: 9px;
      font-size: 11.5px;
      font-weight: 700;
      background: rgba(255,255,255,0.05);
      color: #B4B4C2;
    }
    .tab-active {
      background: #963DFF;
      color: #FFFFFF;
    }
    .msg-user {
      align-self: flex-end;
      max-width: 85%;
      padding: 11px 14px;
      border-radius: 14px 14px 4px 14px;
      background: rgba(255,255,255,0.08);
      font-size: 13px;
      color: #F5F5F7;
    }
    .msg-ai {
      align-self: flex-start;
      max-width: 92%;
      padding: 12px 14px;
      border-radius: 14px 14px 14px 4px;
      background: rgba(150, 61, 255, 0.15);
      border: 1px solid rgba(150, 61, 255, 0.35);
      font-size: 13px;
      line-height: 1.45;
      color: #F5F5F7;
    }
    .lookup-card {
      padding: 11px 13px;
      border-radius: 12px;
      background: rgba(16, 185, 129, 0.11);
      border: 1px solid rgba(16, 185, 129, 0.35);
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 12px;
    }
    .attach-card {
      padding: 11px 13px;
      border-radius: 12px;
      background: rgba(255,255,255,0.04);
      border: 1px solid rgba(255,255,255,0.12);
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 12px;
    }
  `;

  const body = `
    <div class="topbar">
      <div class="brand-lockup">
        ${LOGO_LOCKUP_HTML}
      </div>
      <div class="pill"><span class="dot-live"></span> Feature 02 · AI Website &amp; WhatsApp Chat</div>
    </div>

    <div class="split">
      <div>
        <div class="eyebrow mono">UNIFIED KNOWLEDGE BRAIN &amp; LIVE LOOKUPS</div>
        <h1 class="h1 display">AI Chat Trained on Your Docs, Orders &amp; CRM</h1>
        <p class="lead">
          Power both your website widget and WhatsApp inbox from a single verified knowledge base — answering pricing questions, checking live orders, and sharing branded brochures automatically.
        </p>

        <div class="feat-list">
          <div class="feat-item">
            <div class="feat-title">Instant Doc &amp; URL Training</div>
            <div class="feat-desc">Upload brochures, website URLs, and FAQs so your assistant never guesses or hallucinates.</div>
          </div>
          <div class="feat-item">
            <div class="feat-title">Live CRM &amp; Order Lookups</div>
            <div class="feat-desc">Connect Shopify, WooCommerce, or custom REST endpoints to fetch verified customer records.</div>
          </div>
          <div class="feat-item">
            <div class="feat-title">Website + WhatsApp Sync</div>
            <div class="feat-desc">Consistent answers across your site chat widget and your business WhatsApp number.</div>
          </div>
          <div class="feat-item">
            <div class="feat-title">Visual Brochure Delivery</div>
            <div class="feat-desc">Send plan brochures, feature cards, and visual setup guides directly inside the chat flow.</div>
          </div>
        </div>
      </div>

      <div class="chat-window">
        <div class="chat-tabs">
          <div class="tab tab-active">Website &amp; WhatsApp AI</div>
          <div class="tab">Live Order Lookup</div>
          <div class="tab">Knowledge Brain</div>
        </div>

        <div class="msg-user">Hi! My order #4821 hasn't arrived yet, and can you also share your Growth plan brochure?</div>

        <div class="lookup-card">
          <div>
            <div style="font-weight:700;color:#6EE7B7;">✓ Live Store Lookup Verified</div>
            <div style="color:#C7C7D4;margin-top:2px;">Order #4821 · Out for delivery today by 6:00 PM</div>
          </div>
          <div class="mono" style="color:#6EE7B7;font-weight:700;">LIVE</div>
        </div>

        <div class="msg-ai">
          Your order <strong>#4821</strong> is out for delivery today and scheduled to arrive by 6:00 PM! I have also attached our <strong>EmperorNexus Plan Brochure</strong> (Growth Plan starts at ₹7,999/mo with 2,500 call mins &amp; WhatsApp Voice).
        </div>

        <div class="attach-card">
          <div>
            <div style="font-weight:700;color:#F5F5F7;">emperornexus-plan-brochure.png</div>
            <div style="color:#9A9AB0;font-size:11px;">Shared automatically via EmperorNexus AI</div>
          </div>
          <div class="pill" style="padding:4px 10px;font-size:10px;">Attached</div>
        </div>
      </div>
    </div>

    <div class="footer-bar">
      <div><strong>EmperorNexus AI Chat</strong> · Website Widget + WhatsApp Business Inbox</div>
      <div><strong>https://emperornexus.com</strong> · sales@emperornexus.com</div>
    </div>
  `;

  return wrapHtml(1200, 900, body, extraCss);
}

function buildFeatureScriptApiHtml() {
  const extraCss = `
    .split {
      display: grid;
      grid-template-columns: 1.02fr 0.98fr;
      gap: 32px;
      align-items: center;
      margin-top: 12px;
      flex: 1;
    }
    .eyebrow {
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.1em;
      color: #B47CFF;
      margin-bottom: 10px;
    }
    .h1 {
      font-size: 38px;
      line-height: 1.12;
      font-weight: 800;
      letter-spacing: -0.025em;
      margin-bottom: 14px;
    }
    .lead {
      font-size: 15.5px;
      line-height: 1.55;
      color: #B4B4C2;
      margin-bottom: 22px;
    }
    .feat-list {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .feat-item {
      padding: 14px 16px;
      border-radius: 14px;
      background: rgba(17, 17, 24, 0.9);
      border: 1px solid rgba(255,255,255,0.09);
    }
    .feat-title {
      font-size: 14px;
      font-weight: 700;
      color: #F5F5F7;
      margin-bottom: 5px;
    }
    .feat-desc {
      font-size: 12.5px;
      line-height: 1.45;
      color: #9A9AB0;
    }
    .code-panel {
      padding: 20px;
      border-radius: 20px;
      background: linear-gradient(180deg, #11111B 0%, #09090F 100%);
      border: 1.5px solid rgba(150, 61, 255, 0.45);
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .code-box {
      padding: 14px 16px;
      border-radius: 12px;
      background: #050507;
      border: 1px solid rgba(255,255,255,0.10);
      font-size: 12.5px;
      line-height: 1.55;
      color: #E9D5FF;
    }
    .api-row {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 10px;
      align-items: center;
      padding: 10px 12px;
      border-radius: 11px;
      background: rgba(255,255,255,0.04);
      border: 1px solid rgba(255,255,255,0.08);
      font-size: 12px;
    }
    .method {
      padding: 3px 8px;
      border-radius: 6px;
      font-weight: 800;
      font-size: 10.5px;
      background: rgba(150, 61, 255, 0.22);
      color: #D9B8FF;
    }
    .method-get {
      background: rgba(16, 185, 129, 0.2);
      color: #6EE7B7;
    }
    .launcher-preview {
      padding: 14px 16px;
      border-radius: 14px;
      background: linear-gradient(90deg, rgba(150, 61, 255, 0.16), rgba(16, 185, 129, 0.12));
      border: 1px solid rgba(150, 61, 255, 0.35);
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
  `;

  const body = `
    <div class="topbar">
      <div class="brand-lockup">
        ${LOGO_LOCKUP_HTML}
      </div>
      <div class="pill"><span class="dot-live"></span> Feature 03 · Copy-Paste Script &amp; API</div>
    </div>

    <div class="split">
      <div>
        <div class="eyebrow mono">ONE SNIPPET · ANY WEBSITE · FULL API</div>
        <h1 class="h1 display">Deploy Voice, Chat &amp; Call Now in 60 Seconds</h1>
        <p class="lead">
          Add EmperorNexus to WordPress, Shopify, Next.js, or any custom HTML website with a single copy-paste script — or connect directly via clean REST API endpoints.
        </p>

        <div class="feat-list">
          <div class="feat-item">
            <div class="feat-title">1-Line Website Embed</div>
            <div class="feat-desc">Drop one async script tag into your site for a branded Chat, Voice Call, and Call Now launcher.</div>
          </div>
          <div class="feat-item">
            <div class="feat-title">Domain Allowlist Control</div>
            <div class="feat-desc">Restrict widget access strictly to your verified website domains from your workspace portal.</div>
          </div>
          <div class="feat-item">
            <div class="feat-title">WhatsApp "Call Now" Flow</div>
            <div class="feat-desc">Visitors request a callback, confirm via a quick WhatsApp "Hi", and connect to AI immediately.</div>
          </div>
          <div class="feat-item">
            <div class="feat-title">REST API Ready</div>
            <div class="feat-desc">Build custom in-app chat, callback triggers, or live voice sessions using your widget key.</div>
          </div>
        </div>
      </div>

      <div class="code-panel">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div style="font-size:13px;font-weight:700;color:#F5F5F7;">Copy-Paste Website Snippet</div>
          <div class="pill" style="padding:4px 10px;font-size:10px;">Async · Zero Layout Shift</div>
        </div>

        <div class="code-box mono">
          &lt;script<br/>
          &nbsp;&nbsp;src="<span style="color:#6EE7B7;">https://emperornexus.com/embed/widget.js</span>"<br/>
          &nbsp;&nbsp;data-widget-key="<span style="color:#FCD34D;">enx_pub_your_workspace_key</span>"<br/>
          &nbsp;&nbsp;async<br/>
          &gt;&lt;/script&gt;
        </div>

        <div style="font-size:12px;font-weight:700;color:#B4B4C2;">Included REST Endpoints</div>
        <div class="api-row">
          <span class="method method-get mono">GET</span>
          <span class="mono" style="color:#E5E5EE;">/api/v1/widget/config</span>
        </div>
        <div class="api-row">
          <span class="method mono">POST</span>
          <span class="mono" style="color:#E5E5EE;">/api/v1/widget/chat</span>
        </div>
        <div class="api-row">
          <span class="method mono">POST</span>
          <span class="mono" style="color:#E5E5EE;">/api/v1/widget/call-now</span>
        </div>
        <div class="api-row">
          <span class="method mono">POST</span>
          <span class="mono" style="color:#E5E5EE;">/api/v1/widget/voice-token</span>
        </div>

        <div class="launcher-preview">
          <div>
            <div style="font-size:13px;font-weight:700;">Live Floating Widget Launcher</div>
            <div style="font-size:11.5px;color:#C7C7D4;">AI Chat · Call Now (WhatsApp) · Live Voice Call</div>
          </div>
          <div style="padding:8px 14px;border-radius:999px;background:#963DFF;font-size:12px;font-weight:700;">Ask AI · Call</div>
        </div>
      </div>
    </div>

    <div class="footer-bar">
      <div><strong>EmperorNexus Website Integration</strong> · WordPress · Shopify · React · Custom HTML</div>
      <div><strong>https://emperornexus.com</strong> · sales@emperornexus.com</div>
    </div>
  `;

  return wrapHtml(1200, 900, body, extraCss);
}

function buildSetupScriptEmbedHtml() {
  const extraCss = `
    .header-block {
      margin-top: 12px;
    }
    .eyebrow {
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.1em;
      color: #B47CFF;
      margin-bottom: 8px;
    }
    .h1 {
      font-size: 36px;
      font-weight: 800;
      letter-spacing: -0.025em;
      margin-bottom: 8px;
    }
    .sub {
      font-size: 15px;
      color: #B4B4C2;
    }
    .steps-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 20px;
      margin-top: 20px;
      margin-bottom: 12px;
      flex: 1;
      align-items: stretch;
    }
    .step-card {
      padding: 22px;
      border-radius: 18px;
      background: rgba(17, 17, 24, 0.94);
      border: 1px solid rgba(255,255,255,0.10);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 14px;
    }
    .step-card-highlight {
      border: 1.5px solid rgba(150, 61, 255, 0.55);
      background: linear-gradient(180deg, rgba(150, 61, 255, 0.12) 0%, rgba(17, 17, 24, 0.96) 100%);
    }
    .step-num {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 5px 12px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.08em;
      background: rgba(150, 61, 255, 0.2);
      border: 1px solid rgba(150, 61, 255, 0.45);
      color: #E9D5FF;
      margin-bottom: 14px;
      width: fit-content;
    }
    .step-title {
      font-size: 20px;
      font-weight: 800;
      color: #F5F5F7;
      margin-bottom: 10px;
    }
    .step-desc {
      font-size: 13.5px;
      line-height: 1.55;
      color: #B4B4C2;
      margin-bottom: 14px;
    }
    .step-points {
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 7px;
      font-size: 12.5px;
      color: #D4D4E0;
    }
    .step-points li::before {
      content: "• ";
      color: #B47CFF;
      font-weight: 800;
    }
    .mock-box {
      padding: 16px;
      border-radius: 12px;
      background: #050507;
      border: 1px solid rgba(255,255,255,0.10);
      font-size: 12px;
      line-height: 1.55;
      color: #E5E5EE;
    }
    .origin-pill {
      display: inline-block;
      margin: 4px 4px 0 0;
      padding: 5px 10px;
      border-radius: 8px;
      background: rgba(16, 185, 129, 0.14);
      border: 1px solid rgba(16, 185, 129, 0.35);
      color: #6EE7B7;
      font-size: 11.5px;
      font-weight: 700;
    }
  `;

  const body = `
    <div class="topbar">
      <div class="brand-lockup">
        ${LOGO_LOCKUP_HTML}
      </div>
      <div class="pill"><span class="dot-live"></span> Visual Setup Guide · Website Script</div>
    </div>

    <div class="header-block">
      <div class="eyebrow mono">3-STEP INTEGRATION GUIDE</div>
      <h1 class="h1 display">How to Embed EmperorNexus on Your Website</h1>
      <p class="sub">Go live with AI Voice Calls, AI Website Chat, and WhatsApp-Verified Call Now in under 2 minutes.</p>
    </div>

    <div class="steps-grid">
      <div class="step-card">
        <div>
          <div class="step-num mono">STEP 01</div>
          <div class="step-title">Copy Your Widget Script</div>
          <div class="step-desc">
            Sign in to your <strong>EmperorNexus Workspace</strong>, open <strong>Integrations → Website Embed</strong>, select your default AI Agent, and copy your unique script tag.
          </div>
          <ul class="step-points">
            <li>Each workspace gets a dedicated public key</li>
            <li>Rotate keys anytime with 1 click</li>
            <li>Zero extra plugins or SDK build steps</li>
          </ul>
        </div>
        <div class="mock-box mono">
          <div style="color:#9A9AB0;font-size:10.5px;margin-bottom:6px;">WORKSPACE · INTEGRATIONS</div>
          &lt;script<br/>
          &nbsp;src="<span style="color:#6EE7B7;">https://emperornexus.com/embed/widget.js</span>"<br/>
          &nbsp;data-widget-key="<span style="color:#FCD34D;">enx_pub_...</span>"<br/>
          &nbsp;async<br/>
          &gt;&lt;/script&gt;
        </div>
      </div>

      <div class="step-card step-card-highlight">
        <div>
          <div class="step-num mono">STEP 02</div>
          <div class="step-title">Allowlist Your Website Domain</div>
          <div class="step-desc">
            Add your live website URL under <strong>Allowed Origins</strong> so only your authorized domains can load the assistant and trigger callbacks.
          </div>
          <ul class="step-points">
            <li>Blocks unauthorized third-party sites</li>
            <li>Customize title, welcome line &amp; accent color</li>
            <li>Toggle AI Chat, Voice Call &amp; Call Now freely</li>
          </ul>
        </div>
        <div class="mock-box">
          <div style="color:#9A9AB0;font-size:10.5px;margin-bottom:6px;" class="mono">ALLOWED ORIGINS</div>
          <span class="origin-pill mono">✓ https://yourbusiness.com</span>
          <span class="origin-pill mono">✓ https://www.yourbusiness.com</span>
          <div style="margin-top:10px;font-size:11.5px;color:#D9B8FF;">
            Toggles: <strong>AI Chat ✓</strong> · <strong>Voice Call ✓</strong> · <strong>Call Now ✓</strong>
          </div>
        </div>
      </div>

      <div class="step-card">
        <div>
          <div class="step-num mono">STEP 03</div>
          <div class="step-title">Paste Before &lt;/body&gt; &amp; Go Live</div>
          <div class="step-desc">
            Paste the snippet right before the closing <code class="mono">&lt;/body&gt;</code> tag in your site HTML, WordPress footer, or Shopify theme. Your floating launcher goes live immediately!
          </div>
          <ul class="step-points">
            <li>Isolated styling never breaks your site CSS</li>
            <li>Works on mobile &amp; desktop browsers</li>
            <li>Syncs transcripts &amp; leads into /app/calls</li>
          </ul>
        </div>
        <div class="mock-box mono">
          <div style="color:#9A9AB0;font-size:10.5px;margin-bottom:6px;">YOUR WEBSITE HTML</div>
          &nbsp;&nbsp;&lt;!-- EmperorNexus AI --&gt;<br/>
          &nbsp;&nbsp;&lt;script src="..." async&gt;&lt;/script&gt;<br/>
          <span style="color:#6EE7B7;">&lt;/body&gt;</span><br/>
          <div style="margin-top:8px;color:#6EE7B7;font-family:inherit;font-weight:700;">● Live Widget Active on Site</div>
        </div>
      </div>
    </div>

    <div class="footer-bar">
      <div><strong>EmperorNexus Setup Guide</strong> · Copy-Paste Website Embed</div>
      <div>Need onboarding help? <strong>sales@emperornexus.com</strong> · https://emperornexus.com</div>
    </div>
  `;

  return wrapHtml(1200, 900, body, extraCss);
}

function buildSetupCallNowHtml() {
  const extraCss = `
    .header-block {
      margin-top: 12px;
    }
    .eyebrow {
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.1em;
      color: #6EE7B7;
      margin-bottom: 8px;
    }
    .h1 {
      font-size: 36px;
      font-weight: 800;
      letter-spacing: -0.025em;
      margin-bottom: 8px;
    }
    .sub {
      font-size: 15px;
      color: #B4B4C2;
    }
    .steps-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 16px;
      margin-top: 20px;
      margin-bottom: 12px;
      flex: 1;
      align-items: stretch;
    }
    .step-card {
      padding: 20px 18px;
      border-radius: 18px;
      background: rgba(17, 17, 24, 0.94);
      border: 1px solid rgba(255,255,255,0.10);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 14px;
    }
    .step-card-green {
      border: 1.5px solid rgba(16, 185, 129, 0.55);
      background: linear-gradient(180deg, rgba(16, 185, 129, 0.12) 0%, rgba(17, 17, 24, 0.96) 100%);
    }
    .step-card-violet {
      border: 1.5px solid rgba(150, 61, 255, 0.55);
      background: linear-gradient(180deg, rgba(150, 61, 255, 0.14) 0%, rgba(17, 17, 24, 0.96) 100%);
    }
    .step-num {
      display: inline-flex;
      padding: 5px 11px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.08em;
      background: rgba(150, 61, 255, 0.2);
      border: 1px solid rgba(150, 61, 255, 0.45);
      color: #E9D5FF;
      margin-bottom: 14px;
      width: fit-content;
    }
    .step-num-green {
      background: rgba(16, 185, 129, 0.2);
      border-color: rgba(16, 185, 129, 0.45);
      color: #6EE7B7;
    }
    .step-title {
      font-size: 18px;
      font-weight: 800;
      color: #F5F5F7;
      margin-bottom: 9px;
      line-height: 1.25;
    }
    .step-desc {
      font-size: 13px;
      line-height: 1.5;
      color: #B4B4C2;
      margin-bottom: 12px;
    }
    .step-note {
      font-size: 12px;
      line-height: 1.45;
      color: #D4D4E0;
      padding-left: 10px;
      border-left: 2px solid rgba(150, 61, 255, 0.5);
    }
    .step-note-green {
      border-left-color: rgba(16, 185, 129, 0.6);
    }
    .mock-box {
      padding: 13px;
      border-radius: 12px;
      background: #050507;
      border: 1px solid rgba(255,255,255,0.10);
      font-size: 12px;
      line-height: 1.48;
      color: #E5E5EE;
    }
  `;

  const body = `
    <div class="topbar">
      <div class="brand-lockup">
        ${LOGO_LOCKUP_HTML}
      </div>
      <div class="pill pill-emerald"><span class="dot-live"></span> Visual Setup Guide · Call Now Flow</div>
    </div>

    <div class="header-block">
      <div class="eyebrow mono">PERMISSION-FIRST WHATSAPP CALLBACK FLOW</div>
      <h1 class="h1 display">How "Call Now" Works on Your Website</h1>
      <p class="sub">Zero cold-call surprises — visitors confirm on WhatsApp first, then connect with your AI Voice Agent instantly.</p>
    </div>

    <div class="steps-grid">
      <div class="step-card">
        <div>
          <div class="step-num mono">STEP 01</div>
          <div class="step-title">Visitor Clicks "Call Now"</div>
          <div class="step-desc">
            A prospect enters their name and mobile number on your website or embedded EmperorNexus widget.
          </div>
          <div class="step-note">Duplicate submissions are safely deduplicated automatically.</div>
        </div>
        <div class="mock-box">
          <div style="color:#9A9AB0;font-size:10.5px;margin-bottom:6px;" class="mono">WEBSITE FORM</div>
          <div style="margin-bottom:4px;">Name: <strong>Karan Patel</strong></div>
          <div style="margin-bottom:8px;">Phone: <strong>+91 98••• ••001</strong></div>
          <div style="color:#FCD34D;font-size:11px;font-weight:700;">⏳ Waiting for WhatsApp YES (No call placed yet)</div>
        </div>
      </div>

      <div class="step-card step-card-green">
        <div>
          <div class="step-num step-num-green mono">STEP 02</div>
          <div class="step-title">Instant WhatsApp "Hi" Arrives</div>
          <div class="step-desc">
            EmperorNexus sends an immediate WhatsApp greeting asking the visitor for permission to call.
          </div>
          <div class="step-note step-note-green">Delivered directly on official WhatsApp Business API.</div>
        </div>
        <div class="mock-box">
          <div style="color:#6EE7B7;font-size:10.5px;margin-bottom:6px;" class="mono">WHATSAPP MESSAGE</div>
          "Hi Karan! Thanks for reaching out to EmperorNexus. Would you like our AI voice assistant to call you now? Reply <strong>YES</strong> to start."
        </div>
      </div>

      <div class="step-card">
        <div>
          <div class="step-num step-num-green mono">STEP 03</div>
          <div class="step-title">Visitor Replies "YES"</div>
          <div class="step-desc">
            The visitor taps <strong>YES</strong> on WhatsApp to confirm. Declining (<strong>NO</strong>) or ignoring never places a call.
          </div>
          <div class="step-note step-note-green">Supports English, Hindi &amp; Gujarati confirmations.</div>
        </div>
        <div class="mock-box">
          <div style="color:#9A9AB0;font-size:10.5px;margin-bottom:6px;" class="mono">VISITOR REPLY</div>
          <div style="display:inline-block;padding:6px 12px;border-radius:10px;background:rgba(16,185,129,0.2);color:#6EE7B7;font-weight:800;">YES — Call me now</div>
          <div style="margin-top:8px;font-size:11px;color:#B4B4C2;">✓ Permission verified &amp; logged</div>
        </div>
      </div>

      <div class="step-card step-card-violet">
        <div>
          <div class="step-num mono">STEP 04</div>
          <div class="step-title">AI Voice Call Connects</div>
          <div class="step-desc">
            Your AI Voice Agent dials immediately on WhatsApp Voice or Phone in Hindi, Gujarati, Hinglish, or English.
          </div>
          <div class="step-note">Sends brochures &amp; logs qualified leads automatically.</div>
        </div>
        <div class="mock-box">
          <div style="color:#D9B8FF;font-size:10.5px;margin-bottom:6px;" class="mono">LIVE AI CALL</div>
          <div style="font-weight:700;color:#6EE7B7;">● Call Connected</div>
          <div style="margin-top:4px;color:#C7C7D4;">Qualifies lead, answers questions &amp; books demo slot.</div>
        </div>
      </div>
    </div>

    <div class="footer-bar">
      <div><strong>EmperorNexus Call Now</strong> · 100% Consent-First WhatsApp Permission Workflow</div>
      <div><strong>https://emperornexus.com</strong> · sales@emperornexus.com</div>
    </div>
  `;

  return wrapHtml(1200, 900, body, extraCss);
}

async function renderWithCdp(cdp, html, outPngPath, width, height, outPdfPath = null) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'enx-cdp-'));
  const htmlPath = path.join(tmpDir, 'asset.html');
  try {
    fs.writeFileSync(htmlPath, html, 'utf8');
    const fileUrl = `file:///${htmlPath.replace(/\\/g, '/')}`;

    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });

    const loadDone = cdp.waitForEvent('Page.loadEventFired', 15000);
    await cdp.send('Page.navigate', { url: fileUrl });
    await loadDone;
    await new Promise((r) => setTimeout(r, 150));

    const { data } = await cdp.send('Page.captureScreenshot', {
      format: 'png',
      clip: { x: 0, y: 0, width, height, scale: 1 },
    });
    const pngBuffer = Buffer.from(data, 'base64');
    await sharp(pngBuffer).png({ compressionLevel: 9 }).toFile(outPngPath);
    const meta = await sharp(outPngPath).metadata();
    console.log(`Generated ${path.relative(ROOT_DIR, outPngPath)} (${meta.width}x${meta.height})`);

    if (outPdfPath) {
      const pdfRes = await cdp.send('Page.printToPDF', {
        printBackground: true,
        preferCSSPageSize: true,
        marginTop: 0,
        marginBottom: 0,
        marginLeft: 0,
        marginRight: 0,
      });
      const pdfBuf = Buffer.from(pdfRes.data, 'base64');
      fs.writeFileSync(outPdfPath, pdfBuf);
      console.log(`Generated ${path.relative(ROOT_DIR, outPdfPath)} (${Math.round(pdfBuf.length / 1024)} KB)`);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const chromePath = findChromePath();
  console.log(`Using browser: ${chromePath}`);

  const port = await getFreePort();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'enx-chrome-profile-'));
  const chromeProc = spawn(
    chromePath,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    { stdio: 'ignore' }
  );

  let cdp = null;
  try {
    const wsUrl = await waitForCdpTarget(port);
    cdp = new CdpClient(wsUrl);
    await cdp.send('Page.enable');
    await cdp.send('Emulation.setDefaultBackgroundColorOverride', {
      color: { r: 5, g: 5, b: 7, a: 1 },
    });

    await renderWithCdp(
      cdp,
      buildBrochureHtml(),
      path.join(OUT_DIR, 'emperornexus-plan-brochure.png'),
      1200,
      1600,
      path.join(OUT_DIR, 'emperornexus-plan-brochure.pdf')
    );

    await renderWithCdp(
      cdp,
      buildFeatureVoiceHtml(),
      path.join(OUT_DIR, 'feature-ai-voice-calls.png'),
      1200,
      900
    );

    await renderWithCdp(
      cdp,
      buildFeatureChatHtml(),
      path.join(OUT_DIR, 'feature-ai-chat.png'),
      1200,
      900
    );

    await renderWithCdp(
      cdp,
      buildFeatureScriptApiHtml(),
      path.join(OUT_DIR, 'feature-script-api.png'),
      1200,
      900
    );

    await renderWithCdp(
      cdp,
      buildSetupScriptEmbedHtml(),
      path.join(OUT_DIR, 'setup-guide-script-embed.png'),
      1200,
      900
    );

    await renderWithCdp(
      cdp,
      buildSetupCallNowHtml(),
      path.join(OUT_DIR, 'setup-guide-call-now.png'),
      1200,
      900
    );

    console.log('All 7 EmperorNexus brand assets generated successfully.');
  } finally {
    if (cdp) cdp.close();
    chromeProc.kill();
    await new Promise((r) => setTimeout(r, 250));
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('Failed generating brand assets:', err);
  process.exit(1);
});
