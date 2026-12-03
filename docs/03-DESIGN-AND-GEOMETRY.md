# 03 — Design System & Information Architecture (`TalkNex`)

## 1. Visual Direction Spec
- **Public Marketing Palette:** Deep Midnight Navy (`#060b18`, `#0b1329`) hero & dark sections paired with crisp light content surfaces (`#ffffff`, `#f8fafc`) and Electric Emerald accents (`#00f59b` / `#10b981`).
- **Client Portal (`/app/*`) & Admin (`/admin/*`) Palette:** High-contrast light operational workspace (`#f8fafc` canvas, `#ffffff` cards, `#0f172a` slate headings, `#10b981` primary action accents, semantic status badges for `HOT` rose/emerald, `WARM` amber, `COLD` slate).
- **Typography:** `Inter` sans-serif for UI/copy; `JetBrains Mono` for phone numbers, timestamps, and live metrics.

## 2. Client Portal Sidebar Information Architecture (`/app/*`)
Ordered strictly by daily operational frequency (ESS Product UI Craft):
1. **Core (Daily Ops):**
   - `Overview` (`/app`) — 4–6 clickable KPI cards (navigating to pre-filtered modules), 1–2 charts, Urgent Action Queue (low balance, pending WhatsApp transfers), compact recent calls (`View All ->`). Never full CRUD tables or heavy forms.
   - `AI Agents` (`/app/agents`, `/app/agents/new` 3-step setup wizard + live WebRTC test call)
   - `Knowledge Base` (`/app/knowledge` — PDF/DOCX/TXT upload, URL ingest, FAQ pairs, chunk status)
   - `Campaigns` (`/app/campaigns` — CSV upload, channel routing, TRAI window badge, start/pause)
   - `Qualified Leads` (`/app/leads` — `HOT`/`WARM`/`COLD` filter, recording playback, transcript drawer, 1-click CRM push)
2. **Management:**
   - `Call Logs` (`/app/calls` — paginated CDRs, per-turn latency/transcripts, signed S3 Opus playback)
   - `Live Inbox` (`/app/inbox` — real-time SSE queue for WhatsApp WebRTC human handoff)
   - `Wallet & Usage` (`/app/wallet` — INR balance, multiplier usage guide, top-up modal, immutable ledger history)
3. **System (Pinned Bottom):**
   - `Integrations` (`/app/integrations` — WhatsApp Business Calling config + CRM webhook endpoints)
   - `Settings` (`/app/settings` — workspace profile, team info, security sign-out)

## 3. Public Website & Copy Craft Rules
- **Pricing Tiers Shown Publicly:** `Starter (₹2,999/mo)`, `Growth (₹7,999/mo, Popular)`, `Business (₹19,999/mo)`, `Scale (₹49,999/mo)`, `Enterprise (Custom)`.
- **Zero Public Leakage:** Never show internal provider costs, profit margins, or sandbox/testing labels on public marketing routes.
- **Zero Engineering Jargon:** Write plain human outcomes across all user-facing screens (never display `AES-256`, `TLS 1.3`, `JWT`, `PostgreSQL`, `Redis`, `Prisma`, `RBAC`, or internal stack names).
- **Trust & Privacy:** Include first-visit Cookie Consent Banner (`Accept All`, `Essential Only`, `Manage Preferences`), `/privacy-policy`, `/terms-of-service`, and just-in-time microphone permission prompts on explicit click only.
