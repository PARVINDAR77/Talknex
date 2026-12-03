# 02 — Architecture & Data Contracts (`TalkNex`)

## 1. Two-Plane Architecture
1. **Control Plane (`apps/web` + `apps/api` + PostgreSQL 17 + Redis 7 + BullMQ):**
   - Multi-tenant authentication, RBAC/ownership guards, ACID double-entry wallet billing, knowledge chunking & embedding ingestion, BullMQ TRAI-compliant campaign dialer, post-call lead scoring, and SSRF-safe HMAC CRM webhooks.
2. **Real-Time Voice Data Plane (`livekit` + `livekit-sip` + `services/voice-engine`):**
   - Terminates Tata Tele 30-Ch SIP/RTP (and scales horizontally via Redis pools) and Meta WhatsApp Business Calling SIP/TLS into LiveKit rooms.
   - Python 3.12 LiveKit Agents execute Silero VAD barge-in, streaming STT -> Hybrid RAG (`<30ms`) -> streaming LLM -> streaming TTS with automatic circuit-breaker failover and `VOICE_SANDBOX_MODE=true`.

## 2. Database Entities & Invariants (`apps/api/prisma/schema.prisma`)
- **Auth & Sessions:** `users` (`password_hash` Argon2id, `admin_role`, `token_version`), `user_sessions` (`family_id`, `refresh_token_hash` SHA-256, `replaced_by_id`, `revoked_at`).
- **Multi-Tenant & Wallet:** `organizations` (`wallet_balance_paise` `BIGINT`, `reserved_paise` `BIGINT`, `CHECK (wallet_balance_paise >= 0 AND reserved_paise >= 0 AND reserved_paise <= wallet_balance_paise)`), `organization_members`, `transactions` (`amount_paise`), `wallet_ledger_entries` (`journal_group_id`, `account_code`, `idempotency_key`, `delta_paise`, `multiplier_bps`).
- **Voice AI & Hybrid RAG:** `voice_agents` (providers + `credit_multiplier_bps`), `knowledge_documents`, `knowledge_chunks` (`embedding vector(1536)` + HNSW index, `search_vector tsvector GENERATED ALWAYS` + GIN index).
- **Telephony & Campaigns:** `sip_trunk_pools` (Tata 30-Ch default + BYOC), `whatsapp_channel_configs` (AES-256-GCM encrypted `access_token_encrypted` & `app_secret_encrypted`), `campaigns` (`channel`, `trai_window_start_ist`, `trai_window_end_ist`), `campaign_leads` (`dnd_checked`, `is_dnd_blocked`, `opted_out`).
- **Calls, Transcripts & Leads:** `call_records` (`channel`, `cost_paise`, `billed_paise`, `recording_s3_key`, `amd_result`, `latency_p50_ms`), `call_transcript_turns` (per-turn `vad_ms`, `stt_ms`, `rag_ms`, `llm_ttft_ms`, `tts_ttfb_ms`), `lead_qualifications` (`HOT`/`WARM`/`COLD`, `0-100` score, BANT fields), `webhook_endpoints` (`secret_encrypted`), `webhook_deliveries` (`PENDING`/`DELIVERED`/`RETRYING`/`DLQ`).

## 3. Caching, Rate Limiting & Lease Keys (Redis 7)
- `hotfacts:{organizationId}:{agentId}` — Top hot FAQ/persona facts for `<3ms` voice turn lookup.
- `sip:pool:{poolId}:leases` — ZSET (`member=callId`, `score=expiresAtEpochMs`) atomic Lua semaphore (`60s` TTL, renewed every `20s`).
- `cache:*` — Non-blocking `SCAN` pattern invalidation only (`KEYS *` strictly prohibited).
- Distributed Rate Limits: Global Redis throttler + tight limits on `/api/v1/auth/login` (10/min), `/api/v1/voice/token` (10/min), `/api/v1/webhooks/*` (120/min).

## 4. Dual-Channel Call Transfer State Rules
- `channel === 'PSTN_SIP'` -> LiveKit SIP `TransferSIPParticipant` (`SIP REFER`) to `agent.transferPhoneNumber`.
- `channel === 'WHATSAPP'` -> Never bridges to PSTN; emits SSE event to `/app/inbox` (`GET /api/v1/app/inbox/stream`) and issues human agent LiveKit WebRTC token.
