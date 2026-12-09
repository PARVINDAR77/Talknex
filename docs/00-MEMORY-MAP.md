# Project Memory Map — TalkNex

- **Project Type:** `SAAS_APP`
- **Primary Stack:** Next.js 15 + NestJS 11 + BullMQ + PostgreSQL 17 (`pgvector`) + Redis 7 + LiveKit Server (`v1.13.11`) + LiveKit SIP (`v1.25`) + Python 3.12 LiveKit Agents
- **Hosting Target:** AWS Mumbai (`ap-south-1` ECS/Fargate + Static EIP LiveKit SIP EC2 + RDS `pgvector` + ElastiCache Redis + S3) · Live Showcase VPS (`95.111.242.173` / `https://talknex.emperorsmartsolutions.com`)
- **Last Updated:** `2026-12-09`

## 1. Authoritative Directory Ownership
| Directory | Owns | Strictly Forbidden Here |
|---|---|---|
| `packages/shared/` | Enums, TS models, `formatPaiseToINR`, `isWithinTraiCallingWindow`, phone helpers | React DOM, DB clients, vendor margins |
| `packages/contracts/` | Shared request/response DTO interfaces across API, Web, and Voice Engine | Runtime secrets, DB queries |
| `packages/validation/` | Strict Zod validation schemas (`.strict()`, E.164/Indian phone, URL checks) | UI components, Prisma imports |
| `packages/config/` | `themeTokens`, `VOICE_PROVIDER_CATALOG` (credit multipliers `100`/`160`/`250` bps) | Internal vendor cost/margin tables |
| `apps/api/` | NestJS Control Plane, Prisma schema/migrations, Argon2id auth, double-entry wallet, BullMQ Omni-Dialer, RAG ingestion, LiveKit/Tata/WhatsApp orchestration | Custom RTP media loops, plaintext secrets |
| `services/voice-engine/` | Python 3.12 LiveKit Agents real-time audio loop + direct Meta WhatsApp WebRTC media bridge (`aiortc`, `app/whatsapp_webrtc_bridge.py`, UDP `40000–40050`), near-field speaker-locked adaptive noise floor & `420ms` continuous barge-in gate + `350ms` echo tail guard, unified audio-drained `10s+8s` silence auto-hangup & `30s` Smart Hold Grace watchdog across both Convoza WhatsApp WebRTC & LiveKit, pluggable STT/LLM/TTS + HTTP 402 30-min (`1800s`) circuit breaker (`GroqWhisperSTTAdapter` tightened hallucination filter + low-delay piped streaming `EdgeNeuralTTSAdapter` `+25%` / `Sarvam 1.22x`), concurrent non-blocking TTS queue worker, `<30ms` Hybrid RAG, BANT scorer, Prometheus metrics | Direct wallet mutation (calls `/api/v1/internal/voice/*`) |
| `apps/web/` | Public marketing website, `/login`, `/register`, `/app/*` Client Portal, `/admin/*` Super Admin, LiveKit `VoiceCallWidget` | Hardcoded passwords/admin keys, vendor margins, technical jargon |
| `infrastructure/` | Dockerfiles, Nginx (`/api/v1/` vs `/api/` vs `/livekit/`), Prometheus/Grafana, AWS Mumbai ECS/EIP scripts | Plaintext credentials |

## 2. Critical Source-of-Truth Files
- **Database Schema & Migration:** `apps/api/prisma/schema.prisma` (includes `ConvozaBridgeConfig` / `convoza_bridge_configs`), `apps/api/prisma/migrations/20261203000000_init_talknex_voice_platform/migration.sql`
- **Seed & Clean-Slate Purge Scripts:** `apps/api/prisma/seed.ts`, `apps/api/prisma/seed-cms-pages.ts`, `apps/api/prisma/seed-15-industries.ts` (`npm run db:seed:showcase15`), `apps/api/prisma/seed-ess-sales-agent.ts` (permanent ESS Sales/BDE consultant `Riya`), `apps/api/prisma/demo-manifest.ts`, `apps/api/prisma/seed-demo.ts` (`npm run db:seed:demo`), `apps/api/prisma/purge-demo.ts` (`npm run db:purge-demo -- --confirm`)
- **Frontend API Clients:** `apps/web/src/services/client.ts`, `apps/web/src/services/admin.ts`, `apps/web/src/services/portal.ts`, `apps/web/src/services/auth.ts`
- **Contracts & Validation:** `packages/shared/src/`, `packages/contracts/src/index.ts`, `packages/validation/src/index.ts`, `packages/config/src/index.ts`
- **Container & Proxy Topology:** `docker-compose.yml`, `infrastructure/nginx/nginx.conf`, `.env.example`, `apps/api/.env.example`
- **Private Costing & Margins:** `docs/COSTING_AND_PRICING.md` *(never expose on public pages)*

## 3. Active Routes & Endpoints Index
- **Public Web:** `/`, `/demo-studio` (Live 15-Industry Voice Studio), `/pricing`, `/pricing/compare`, `/use-cases`, `/integrations`, `/blog`, `/faq`, `/contact`, `/book-demo`, `/privacy-policy`, `/data-protection`, `/terms-of-service`, `/compliance`
- **Customer Admin Portal (`/app/*`):** `/login`, `/register`, `/app` (Overview), `/app/agents`, `/app/agents/new`, `/app/knowledge`, `/app/campaigns`, `/app/leads`, `/app/calls`, `/app/inbox`, `/app/integrations`, `/app/wallet`, `/app/team`, `/app/settings`
- **Super Admin Console (`/admin/*`):** `/admin/login`, `/admin/overview`, `/admin/organizations`, `/admin/users`, `/admin/plans`, `/admin/subscriptions`, `/admin/billing`, `/admin/ai-providers` (Encrypted Key Vault + 1-Click Switcher + Live Quota Bars), `/admin/telephony-providers`, `/admin/leads`, `/admin/cms`, `/admin/analytics` (Live Free Limits + Per-Org/User/Agent Attribution), `/admin/system-health`, `/admin/audit-logs`, `/admin/settings`
- **NestJS API (`/api/v1/*`):** `/auth/*` (Customer cookies `talknex_*`), `/admin/auth/*` (Isolated Super Admin cookies `talknex_admin_*`), `/app/*` (including `/app/team`, `/app/providers`, `/app/agents/:id/simulate-call`, `/app/campaigns/:id/leads`, `/app/calls` with session summary & search, `/app/leads` with `CALLBACKS` filter & AI-extracted fields, `/app/integrations/convoza` CONVOZA Bridge config), `/integrations/convoza/{ping,trigger-call,whatsapp-call/{offer,answer,inbound-accept,terminate}}` (HMAC-SHA256 signed bidirectional CONVOZA bridge receiver with 300s timestamp & nonce replay guard, live SIP trunk detection `hasLiveSipTrunk`, `whatsappAiCallingReady`, and native Meta WhatsApp WebRTC SDP offer/answer/inbound/terminate orchestration), `/admin/*` (including `/admin/ai-providers/:id/{set-default,reset-usage,test-connection}`, `/admin/analytics/usage-attribution`, `/admin/cms/{pages,navigation,integrations,use-cases,blog,faqs}`, `/admin/subscriptions`, `/admin/analytics`, `/admin/telephony-providers/sip-pools`, `/admin/settings/data-summary`, `/admin/leads/{newsletter,qualified}`), `/public/platform-stats`, `/pages/:slug`, `/navigation`, `/website-settings`, `/voice/showcase-agents`, `/voice/token`, `/voice/preview`, `/webhooks/whatsapp/calls`, `/internal/voice/{agent-config,runtime-providers,calls/*,whatsapp-call/terminate-meta,tools/{book-appointment,capture-lead,schedule-callback,send-whatsapp-brochure,transfer-human}}`, `/health*` (`/health/metrics` locked to internal bearer / Super Admin), `/pricing*`, `/blog*`, `/use-cases*`, `/integrations*`, `/faqs*`, `/contact`, `/demo-bookings*`, `/newsletter*`, `/search`
- **Next.js Live Voice Proxy (`/api/*`):** `/api/voice/chat`, `/api/voice/transcribe` (Redis distributed rate-limited, dynamically grounded in live `/pricing/plans`, `/website-settings`, `/faqs`)
- **Voice Engine Internal API (`voice-engine:8081`):** `/health`, `/metrics`, `/internal/dispatch`, `/internal/calls/{id}/end`, `/internal/voice-preview`, `/internal/whatsapp-webrtc/{create-offer,set-answer,accept-offer,terminate}` (`X-TalkNex-Internal-Secret`)
- **LiveKit Signaling (`/livekit/*`):** Proxied with WebSocket upgrade to `livekit:7880`

## 4. Non-Negotiable Local Invariants
1. **Money & Ledger:** All monetary columns use `BigInt` paise (`chk_org_wallet_non_negative` enforced in Postgres); every balance mutation writes balanced `WalletLedgerEntry` rows inside `SELECT ... FOR UPDATE`.
2. **Tenant Isolation:** Every `/api/v1/app/*` query and RAG retrieval (`knowledge_chunks`) filters strictly by verified `organizationId` from JWT/membership.
3. **Redis Safety:** Use `SCAN` cursor iteration only (`KEYS *` banned); SIP channel leases use Redis ZSET with TTL expiry (`sip:pool:{poolId}:leases`).
4. **TRAI & Meta Compliance:** Outbound PSTN dialing enforces `09:00–21:00 IST` (`Asia/Kolkata`) + DND/opt-out scrubbing; WhatsApp calls never bridge to PSTN.
5. **Nginx Routing Split:** `/api/v1/` -> `api:4000`, `/api/` -> `web:3000`, `/livekit/` -> `livekit:7880`, `/` -> `web:3000`. Always overwrite `X-Forwarded-For $remote_addr` (never `$proxy_add_x_forwarded_for`).
6. **Zero Hardcoded Stats / Fallbacks:** All public pages, homepage sections, header/footer menus, pricing, FAQs, use cases, integrations, and `/api/voice/*` read 100% live PostgreSQL/Redis APIs (`force-dynamic`, zero static fallback arrays, zero fabricated percentages or latencies).
