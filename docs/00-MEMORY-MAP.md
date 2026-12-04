# Project Memory Map — TalkNex

- **Project Type:** `SAAS_APP`
- **Primary Stack:** Next.js 15 + NestJS 11 + BullMQ + PostgreSQL 17 (`pgvector`) + Redis 7 + LiveKit Server (`v1.13.11`) + LiveKit SIP (`v1.25`) + Python 3.12 LiveKit Agents
- **Hosting Target:** AWS Mumbai (`ap-south-1` ECS/Fargate + Static EIP LiveKit SIP EC2 + RDS `pgvector` + ElastiCache Redis + S3)
- **Last Updated:** `2026-12-04`

## 1. Authoritative Directory Ownership
| Directory | Owns | Strictly Forbidden Here |
|---|---|---|
| `packages/shared/` | Enums, TS models, `formatPaiseToINR`, `isWithinTraiCallingWindow`, phone helpers | React DOM, DB clients, vendor margins |
| `packages/contracts/` | Shared request/response DTO interfaces across API, Web, and Voice Engine | Runtime secrets, DB queries |
| `packages/validation/` | Strict Zod validation schemas (`.strict()`, E.164/Indian phone, URL checks) | UI components, Prisma imports |
| `packages/config/` | `themeTokens`, `VOICE_PROVIDER_CATALOG` (credit multipliers `100`/`160`/`250` bps) | Internal vendor cost/margin tables |
| `apps/api/` | NestJS Control Plane, Prisma schema/migrations, Argon2id auth, double-entry wallet, BullMQ Omni-Dialer, RAG ingestion, LiveKit/Tata/WhatsApp orchestration | Custom RTP media loops, plaintext secrets |
| `services/voice-engine/` | Python 3.12 LiveKit Agents real-time audio loop, Silero VAD barge-in, pluggable STT/LLM/TTS + circuit breaker, `<30ms` Hybrid RAG, BANT scorer, Prometheus metrics | Direct wallet mutation (calls `/api/v1/internal/voice/*`) |
| `apps/web/` | Public marketing website, `/login`, `/register`, `/app/*` Client Portal, `/admin/*` Super Admin, LiveKit `VoiceCallWidget` | Hardcoded passwords/admin keys, vendor margins, technical jargon |
| `infrastructure/` | Dockerfiles, Nginx (`/api/v1/` vs `/api/` vs `/livekit/`), Prometheus/Grafana, AWS Mumbai ECS/EIP scripts | Plaintext credentials |

## 2. Critical Source-of-Truth Files
- **Database Schema & Migration:** `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/20261203000000_init_talknex_voice_platform/migration.sql`
- **Seed & Demo Scripts:** `apps/api/prisma/seed.ts` (base CMS/plans/providers/admin), `apps/api/prisma/demo-manifest.ts`, `apps/api/prisma/seed-demo.ts` (`npm run db:seed:demo`), `apps/api/prisma/purge-demo.ts` (`npm run db:purge-demo -- --confirm`)
- **Contracts & Validation:** `packages/shared/src/`, `packages/contracts/src/index.ts`, `packages/validation/src/index.ts`, `packages/config/src/index.ts`
- **Container & Proxy Topology:** `docker-compose.yml`, `infrastructure/nginx/nginx.conf`, `.env.example`, `apps/api/.env.example`
- **Private Costing & Margins:** `docs/COSTING_AND_PRICING.md` *(never expose on public pages)*

## 3. Active Routes & Endpoints Index
- **Public Web:** `/`, `/pricing`, `/pricing/compare`, `/use-cases`, `/integrations`, `/blog`, `/faq`, `/contact`, `/book-demo`, `/privacy-policy`, `/data-protection`, `/terms-of-service`, `/compliance`
- **Auth & Portals:** `/login`, `/register`, `/app` (Overview, `/app/agents`, `/app/agents/new`, `/app/knowledge`, `/app/campaigns`, `/app/leads`, `/app/calls`, `/app/inbox`, `/app/integrations`, `/app/wallet`, `/app/team`, `/app/settings`), `/admin/login` & `/admin/*` (Overview, Organizations, Users, Plans, Subscriptions, Billing, AI Providers, Telephony/SIP Pools, Leads, CMS, Analytics, System Health, Audit Logs, Settings)
- **Typed Web API Clients:** `apps/web/src/services/client.ts`, `apps/web/src/services/auth.ts`, `apps/web/src/services/portal.ts`, `apps/web/src/services/admin.ts`
- **NestJS API (`/api/v1/*`):** `/auth/*`, `/app/*`, `/admin/*`, `/voice/token`, `/webhooks/whatsapp/calls`, `/internal/voice/*`, `/health*`, `/pricing*`, `/blog*`, `/use-cases*`, `/integrations*`, `/faqs*`, `/contact`, `/demo-bookings*`, `/newsletter*`, `/search`
- **Next.js Sandbox Voice Proxy (`/api/*`):** `/api/voice/chat`, `/api/voice/transcribe` (rate-limited fallback)
- **LiveKit Signaling (`/livekit/*`):** Proxied with WebSocket upgrade to `livekit:7880`

## 4. Non-Negotiable Local Invariants
1. **Money & Ledger:** All monetary columns use `BigInt` paise (`chk_org_wallet_non_negative` enforced in Postgres); every balance mutation writes balanced `WalletLedgerEntry` rows inside `SELECT ... FOR UPDATE`.
2. **Tenant Isolation:** Every `/api/v1/app/*` query and RAG retrieval (`knowledge_chunks`) filters strictly by verified `organizationId` from JWT/membership.
3. **Redis Safety:** Use `SCAN` cursor iteration only (`KEYS *` banned); SIP channel leases use Redis ZSET with TTL expiry (`sip:pool:{poolId}:leases`).
4. **TRAI & Meta Compliance:** Outbound PSTN dialing enforces `09:00–21:00 IST` (`Asia/Kolkata`) + DND/opt-out scrubbing; WhatsApp calls never bridge to PSTN.
5. **Nginx Routing Split:** `/api/v1/` -> `api:4000`, `/api/` -> `web:3000`, `/livekit/` -> `livekit:7880`, `/` -> `web:3000`.
