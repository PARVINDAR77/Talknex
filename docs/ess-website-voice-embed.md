# Embedding EmperorNexus AI Voice, Chat & "Call Now" on Any Website (`emperornexus.com`)

Your permanent **EmperorNexus** Flagship AI Consultant (**Riya — EmperorNexus AI Consultant**, workspace slug `emperor-nexus`) is seeded as **#01** on `https://emperornexus.com/demo-studio` and powers the unified website `<script>` embed, AI Chat, Browser Voice Calling, and WhatsApp-verified **Call Now** flow.

> **Production DNS & Cutover Runbook:** See [`docs/EMPERORNEXUS_DNS_AND_DEPLOYMENT.md`](./EMPERORNEXUS_DNS_AND_DEPLOYMENT.md) for step-by-step DNS, Nginx, TLS, database migration/seed, Redis cache flush, and CONVOZA bridge cutover instructions.

---

## 1. Flagship EmperorNexus Portal Login (Leads, Knowledge & Widget Key)
- **Portal URL:** `https://emperornexus.com/login`
- **Portal Email:** `sales@emperornexus.com` *(password configured via `EMPERORNEXUS_PORTAL_PASSWORD` at seed time; change anytime in `/app/settings`)*
- **Copy-Paste `<script>` & Origin Allowlist:** `/app/integrations` (flagship key: `enx_pub_emperornexus_flagship`)
- **Live Verified Leads Tab:** `/app/leads` (every call where Riya confirms the prospect's 10-digit mobile number appears automatically with verified phone, service interest, budget, timeline, discovery slot, and full transcript)
- **Edit Pricing / Playbooks Anytime:** `/app/knowledge` (all 6 EmperorNexus Knowledge Base documents can be edited without redeploying code)

---

## 2. Option A — 1-Line Copy-Paste `<script>` Widget (Recommended)

Paste this snippet before `</body>` on any external website (HTML, Next.js, WordPress, Shopify, Webflow) and add your website's origin (e.g., `https://yourdomain.com`) to **Allowed Origins** in `/app/integrations`:

```html
<script
  src="https://emperornexus.com/embed/widget.js"
  data-widget-key="enx_pub_your_widget_key"
  async
></script>
```

The standalone Shadow DOM widget provides three tabs out of the box:
1. **AI Chat:** Multi-turn grounded chat via `POST /api/v1/widget/chat` with live CRM/order lookups and branded WhatsApp brochure/guide delivery (`send_whatsapp_brochure`).
2. **Call Now (WhatsApp-Verified):** Visitor submits name + phone (`POST /api/v1/widget/call-now`) -> receives an immediate WhatsApp `"Hi"` permission prompt -> AI voice call starts **only** after the visitor replies `YES` on WhatsApp.
3. **Live Browser Voice:** Launches the CSP-safe standalone voice room `/embed/voice?widgetKey=...&apiBase=...` via `POST /api/v1/widget/voice-token` so host-site `X-Frame-Options` / `frame-ancestors` policies never block microphone access.

---

## 3. Option B — Direct Widget & Call Now REST API

All `/api/v1/widget/*` endpoints require `X-Widget-Key: enx_pub_...` (or `?key=` on `GET` endpoints) and enforce per-tenant `Origin` / `Referer` allowlist verification (`WidgetAuthGuard`):

- `GET /api/v1/widget/config` — Public branding, enabled channels, and default agent metadata
- `POST /api/v1/widget/chat` — Send `{ message, history?, visitorName?, visitorPhone?, agentId? }`
- `POST /api/v1/widget/voice-token` — Issue a tenant-scoped LiveKit voice room token
- `POST /api/v1/widget/call-now` — Request a WhatsApp-verified callback (`{ name, phone, topic?, preferredChannel?, idempotencyKey? }`)
- `GET /api/v1/widget/call-now/:requestId` — Poll non-PII Call Now status (`PENDING_WHATSAPP_PERMISSION`, `CONFIRMED`, `CALL_INITIATED`, `DECLINED`, `EXPIRED`, `CALL_FAILED`)

For the EmperorNexus homepage itself, `POST /api/v1/public/call-now` and `GET /api/v1/public/call-now/:requestId` expose the same WhatsApp-permission-first state machine scoped to the flagship `emperor-nexus` organization.

---

## 4. Branded WhatsApp Brochure, Feature Cards & Setup Guides

When visitors or callers request pricing plans, feature cards, or setup instructions, Riya invokes `send_whatsapp_brochure` to deliver crisp branded assets served from `/brand/*`:
- `plan_brochure` (`/brand/emperornexus-plan-brochure.png`) & `plan_brochure_pdf` (`/brand/emperornexus-plan-brochure.pdf`)
- `feature_voice_calls`, `feature_ai_chat`, `feature_script_api` (`all_features`)
- `setup_script_embed`, `setup_call_now` (`all_setup_guides`)

---

## 5. Inbound Phone & WhatsApp Calling Readiness
- Whenever a Tata Tele / Airtel / Jio commercial SIP trunk or Meta WhatsApp Business Calling number (`+91 63591 20081`) is attached to the `emperor-nexus` workspace, Riya receives Caller ID automatically, reads back the 10-digit number in `5+5` rhythm to confirm, saves the verified lead into `/app/leads`, and fires `lead.qualified.verified` / `call.completed` webhooks.
