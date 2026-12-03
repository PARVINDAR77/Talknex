# 04 — Architecture Decisions & Anti-Loophole Fix Log (`TalkNex`)

## Active Architecture Decisions (ADRs)
- **ADR-001 (`2026-12-03`):** **Two-Plane Separation (NestJS/Next.js Control Plane + LiveKit/Python 3.12 Data Plane).** Browser `MediaRecorder` + `speechSynthesis` (`1.6s–2.5s+` latency) and `msedge-tts` (`groq-voice-assistant/server.js`) cannot support SIP telephony or sub-500ms barge-in. LiveKit Server (`v1.13.11`) + LiveKit SIP (`v1.25`) + Python 3.12 LiveKit Agents handle all RTP/SIP/WebRTC media.
- **ADR-002 (`2026-12-03`):** **PostgreSQL 17 (`pgvector`) + Redis 7 + S3 (+ Stage 2 ClickHouse) over MongoDB.** Single ACID engine supports both `SELECT ... FOR UPDATE` double-entry integer-paise wallet billing and `<30ms` tenant-isolated Hybrid RAG (`pgvector` HNSW + BM25 `tsvector` RRF) without a separate vector database bill.
- **ADR-003 (`2026-12-03`):** **Integer-Paise (`BigInt`) Double-Entry Ledger.** Replaced `Float` monetary columns (`walletBalanceInr`, `amountInr`, `costInr`, `revenueInr`) with `BigInt` paise (`₹1 = 100n`) + Postgres `CHECK` constraints + balanced `WalletLedgerEntry` pairs.
- **ADR-004 (`2026-12-03`):** **Shared Workspace Packages Compiled to `./dist/`.** Updated `packages/{shared,contracts,validation,config}/package.json` to resolve compiled `./dist/index.js` for Node/NestJS runtime while keeping Next.js webpack source aliases for frontend bundling.
- **ADR-005 (`2026-12-03`):** **Nginx Routing Split (`/api/v1/` vs `/api/` vs `/livekit/`).** Prevents `/api/` wildcard from hijacking Next.js `/api/voice/*` route handlers and enables same-origin `HttpOnly`/`SameSite=Lax` cookies.

## Resolved Tricky Bugs (Anti-Loophole Ledger)
| Date | Symptom | Root Cause | Single Source Fix | Regression Test File |
|---|---|---|---|---|
| `2026-12-03` | `packages/shared/src/` contained stale compiled `.js`/`.d.ts` files while `package.json` pointed at `.ts` | `tsc` output collided with source files and broke CJS Node resolution | Removed stale `.js`/`.d.ts` from `packages/shared/src/`, configured `outDir: ./dist`, pointed `main`/`exports` to `./dist/index.js` | `npm run build:packages` |
| `2026-12-03` | `nginx.conf` routed all `/api/` traffic to `:4000`, breaking Next.js `/api/voice/*` | Broad prefix match before `/api/v1/` | Split `/api/v1/` (`api:4000`), `/api/` (`web:3000`), `/livekit/` (`livekit:7880` WS) | `infrastructure/nginx/nginx.conf` |
