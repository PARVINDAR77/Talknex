# TalkNex — AWS Mumbai (`ap-south-1`) Production Deployment Runbook

> **Secret Hygiene:** Never store plaintext credentials in Terraform, ECS JSON, or docs. Inject all secrets from AWS Secrets Manager / SSM Parameter Store at runtime via `.env` / ECS `secrets` blocks.

## 1. Topology Overview (`ap-south-1`)
- **Public Edge:** Cloudflare WAF + DNS (Full Strict SSL) -> AWS ALB (`443`) -> Nginx / ECS Services:
  - `/api/v1/*` -> NestJS API (`apps/api`, port `4000`)
  - `/api/*` -> Next.js Web (`apps/web`, port `3000`, `INTERNAL_API_URL=http://api:4000`, `NEXT_PUBLIC_API_URL=""`)
  - `/livekit/*` -> LiveKit Server (`v1.13.11`, port `7880` WebSocket upgrade)
  - `/` -> Next.js Web (`apps/web`, port `3000`)
- **Media Plane (Static Elastic IP EC2):**
  - `c7g.large` / `c7g.2xlarge` running `livekit/livekit-server:v1.13.11` + `livekit/sip:v1.25` with `network_mode: host` (UDP `5060`, `10000-20000`, `50000-60000`).
- **Voice Workers (`services/voice-engine`):**
  - Python 3.12 ECS / EC2 autoscaling group (`c7i.xlarge`) scaling up during `08:45–21:15 IST` and scaling down `-80%` overnight.
- **State & Storage:**
  - RDS PostgreSQL 17 (`pgvector` enabled, automated daily snapshots + 7-day PITR).
  - ElastiCache Redis 7 (BullMQ, SIP ZSET leases, hot KB cache, rate limits).
  - S3 `talknex-recordings-ap-south-1` (Opus audio `~0.2 MB/min`, private bucket, KMS encryption, 30-day Glacier lifecycle, pre-signed URLs).

## 2. Pre-Deploy Checklist & Commands
1. Validate environment variables from `.env.example` and `apps/api/.env.example` (`VOICE_SANDBOX_MODE=false` for live production, `32`-byte `ENCRYPTION_KEY`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `INTERNAL_SERVICE_SECRET`).
2. Validate Compose & builds:
   - `npm run build`
   - `docker compose config`
   - `npm --workspace=@talknex/api run test`
   - `pytest services/voice-engine/tests`
3. Run database migrations before rolling new API containers:
   - `npx prisma migrate deploy --schema=apps/api/prisma/schema.prisma`

## 3. Backup & Rollback Procedure
- **Pre-Deploy Snapshot:** Trigger RDS manual snapshot (`talknex-pre-<release-tag>`) before any schema migration.
- **Rollback:**
  1. Re-point ECS service task definition / Docker image tag to previous verified Git tag (`git tag`).
  2. Restore RDS snapshot if an irreversible schema change occurred (note: all M0 migrations are additive/idempotent).
  3. Flush stale Redis hot-fact keys safely via `SCAN` pattern invalidation (`DEL` per batch, never `FLUSHALL` unless planned).
