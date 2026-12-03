# 01 — Scope & Standard Operating Procedure (`TalkNex`)

## 1. Executive Goal & Target Audience
TalkNex is an enterprise Autonomous AI Voice SaaS platform built for Indian and global businesses (Real Estate, Healthcare, EdTech, E-commerce COD, Automotive, Manufacturing, Hospitality) to run inbound reception and outbound qualification campaigns across **Tata Tele SIP Trunks (PSTN)** and **Meta WhatsApp Business Calling**.

## 2. Locked Production Scope (Milestones M0–M5)
- **M0 (Foundations):** Shared packages (`@talknex/shared`, `@talknex/contracts`, `@talknex/validation`, `@talknex/config`), PostgreSQL 17 + `pgvector` schema & migration, Argon2id seed, Docker Compose (`pgvector:pg17`, `redis:7-alpine`, `livekit:v1.13.11`, `livekit/sip:v1.25`, `voice-engine`, `api`, `web`, `nginx`), Nginx split, and ESS documentation.
- **M1 (Security, Auth & Wallet):** Delete `LocalStoreService`, implement Argon2id + HttpOnly cookies + CSRF + refresh token rotation, strict `AdminAuthGuard` + `TenantAuthGuard`, Redis `SCAN`, distributed rate limiting, strict CORS, and ACID double-entry integer-paise `WalletService`.
- **M2 (Omni-Dialer & API Modules):** `telephony` (Redis ZSET SIP pool leases), `knowledge` (PDF/DOCX/URL/FAQ ingestion + 1536-dim embeddings + SSRF guard), `campaigns` (BullMQ Omni-Dialer + TRAI `09:00–21:00 IST` window + DND), `whatsapp-calling` (`X-Hub-Signature-256` webhook + missed-call callback template), `leads-qualification` (BANT + post-call settlement), `webhooks` (SSRF-safe HMAC + retries/DLQ), `voice` (LiveKit tokens + internal hooks), `app-portal`.
- **M3 (Python 3.12 Voice Engine):** Full-duplex LiveKit Agents worker (`~420–550ms` turn latency, `<100ms` Silero VAD barge-in), pluggable STT/LLM/TTS/S2S adapters with circuit-breaker failover + `VOICE_SANDBOX_MODE=true`, `<30ms` Hybrid RAG (`Redis` + `pgvector` HNSW + BM25), live tools (`lookup_knowledge`, `book_appointment`, `send_whatsapp_brochure`, `transfer_to_human`, `end_call`), BANT scorer, and Prometheus `/metrics`.
- **M4 (Client Portal & Public Polish):** `/app/*` self-serve portal (3-step wizard, Live WebRTC test call, Knowledge upload, Campaigns, Qualified Leads, Live Inbox for WhatsApp WebRTC transfers, Wallet), Super Admin auth cleanup, `VoiceCallWidget` mute/AudioContext fix + LiveKit WebRTC, Cookie Consent Banner, and public pricing/copy cleanup.
- **M5 (Observability & AWS Mumbai Kit):** Prometheus/Grafana dashboards, alerts, ECS/Fargate task definitions, Static EIP LiveKit SIP EC2 setup, day/night scaling, Stage 2 ClickHouse DDL, and backup/rollback scripts.

## 3. Explicit Non-Goals
- No custom SIP/RTP media stack in Node.js or Python (LiveKit Server + LiveKit SIP handle all media).
- No `msedge-tts` usage (`groq-voice-assistant/` remains untouched legacy reference only).
- No bridging Meta WhatsApp VoIP legs onto PSTN numbers.
- No `FLOAT`/`DOUBLE` for monetary amounts or ledger math.
- No internal costing, profit margins, sandbox banners, or engineering jargon on public website routes.

## 4. User Roles & Permissions Matrix
| Role | Scope | Capabilities |
|---|---|---|
| `SUPER_ADMIN` / `ADMIN` (`AdminRoleType`) | Platform-wide (`/api/v1/admin/*`) | Organizations, Plans, Billing adjustments, AI/Telephony pools, CMS, Audit logs, System health |
| `CUSTOMER` + `OrgMemberRole.OWNER/ADMIN` | Tenant workspace (`/api/v1/app/*`) | Voice Agents, Knowledge Base, Campaigns, Leads, Calls, Live Inbox, Integrations, Wallet, Settings |
| `CUSTOMER` + `OrgMemberRole.MEMBER` | Tenant workspace (operational) | View Overview/Calls/Leads, accept Live Inbox WhatsApp transfers |
| `CUSTOMER` + `OrgMemberRole.BILLING` | Tenant billing | Wallet top-ups, ledger inspection, subscription management |
| `GUEST` (Unauthenticated) | Public website + `/api/v1/voice/token` | Marketing pages, rate-limited 180s web demo voice call |
