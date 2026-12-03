# TalkNex — Project Engineering Rules (`AGENTS.md`)

**Project Type:** `SAAS_APP` (Real-Time Dual-Channel Autonomous AI Voice SaaS Platform)
**Primary Stack:** Next.js 15 (App Router, React 19) + NestJS 11 + BullMQ + PostgreSQL 17 (`pgvector`) + Redis 7 + LiveKit Server (`v1.13.11`) + LiveKit SIP (`v1.25`) + Python 3.12 LiveKit Agents (`services/voice-engine/`)
**Target Cloud:** AWS Mumbai (`ap-south-1`), with `.env`-toggleable `VOICE_SANDBOX_MODE=true` for private pre-launch showcases.

## 1. Mandatory Memory Map First
- Read `docs/00-MEMORY-MAP.md` and `docs/04-DECISIONS-AND-FIX-LOG.md` before modifying routes, schemas, packages, or services.
- Update `docs/00-MEMORY-MAP.md` in the same task whenever adding/renaming modules, routes, DB models, or environment variables.
- If the same defect fails **2 attempts**, stop guessing immediately, inspect the single source of truth, add a failing regression test, fix once, and log in `docs/04-DECISIONS-AND-FIX-LOG.md`.

## 2. Canonical Commands
- **Install dependencies:** `npm install`
- **Build shared packages:** `npm run build:packages`
- **Prisma generate & validate:** `npm --workspace=@talknex/api run prisma:generate` & `npx prisma validate --schema=apps/api/prisma/schema.prisma`
- **Full monorepo build:** `npm run build`
- **API tests:** `npm --workspace=@talknex/api run test`
- **Web typecheck:** `npm run typecheck:web`
- **Python Voice Engine tests:** `pytest services/voice-engine/tests`
- **Docker Compose validation:** `docker compose config`

## 3. Strict Non-Negotiable Boundaries
1. **No `LocalStoreService` / JSON mocks:** All persistence goes through PostgreSQL 17 (`PrismaService`) and Redis 7 (`CacheService` with non-blocking `SCAN`).
2. **Integer-Paise Financial Math:** Store and transact all currency in `BigInt` paise (`₹1 = 100n` paise). Double-entry `WalletLedgerEntry` + `SELECT ... FOR UPDATE` row locks prevent negative balances and double-spend.
3. **Strict Auth & Tenant Isolation:** Argon2id passwords, `HttpOnly`/`Secure`/`SameSite=Lax|Strict` cookies, `X-CSRF-Token` validation, refresh token family rotation, strict `AdminAuthGuard` + `TenantAuthGuard` (no hardcoded secrets or fallback identities), and strict `CORS_ORIGIN` allowlist.
4. **Dual-Channel Telephony Separation:** Tata SIP (`PSTN_SIP`) human handoffs use `SIP REFER`; Meta WhatsApp (`WHATSAPP`) human handoffs use in-browser WebRTC inside `/app/inbox` (never bridge WhatsApp VoIP calls onto PSTN).
5. **Public Website Copy Hygiene:** Never expose internal vendor costing, profit margins, sandbox/demo banners, or engineering jargon (`AES-256`, `JWT`, `Prisma`, `Redis`, `TLS 1.3`, etc.) on public marketing pages.
6. **Secret Hygiene:** Never commit plaintext API keys, passwords, or private keys into source, docs, or Git. Reference `.env` variable names only.
