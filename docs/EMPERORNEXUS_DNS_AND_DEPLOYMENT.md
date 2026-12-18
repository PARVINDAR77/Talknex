# EmperorNexus (`emperornexus.com`) — Step-by-Step DNS, TLS & Production Deployment Runbook

> **Cutover Status:** Workspace-ready only. **NO live DNS mutations or production server changes have been executed automatically.** Follow the steps below in order when cutting over `emperornexus.com` to this platform.

---

## 1. Architecture & Configuration Validation Summary

All steps in this runbook are validated against the exact files in this repository:
- **Reverse Proxy:** `infrastructure/nginx/nginx.conf`
- **Container Stack:** `docker-compose.yml` (`postgres`, `redis`, `livekit`, `livekit-sip`, `voice-engine`, `voice-worker`, `api`, `web`, `nginx` profile)
- **Environment Templates:** `.env.example`, `apps/api/.env.example`, `services/voice-engine/.env.example`
- **API & Web Endpoints:** `apps/api/src/modules/{call-now,widget,convoza-bridge,whatsapp-calling}/*`, `apps/web/next.config.ts`

### Routing Split (Nginx → Upstreams)
| Public Path | Upstream Service | Special Proxy / Header Rules |
|---|---|---|
| `/api/v1/auth/` | `api_upstream` (`api:4000`) | Strict auth rate limit (`10 req/min`, burst `8`), `X-Forwarded-For $remote_addr` |
| `/api/v1/app/knowledge/` | `api_upstream` (`api:4000`) | `client_max_body_size 15m`, `proxy_read_timeout 120s`, `X-Forwarded-For $remote_addr` |
| `/api/v1/` | `api_upstream` (`api:4000`) | `proxy_buffering off`, `proxy_read_timeout 300s` (SSE & API), `X-Forwarded-For $remote_addr` |
| `/api/voice/` | `web_upstream` (`web:3000`) | Next.js voice proxy (`client_max_body_size 1m`, `proxy_read_timeout 180s`) |
| `/livekit/` | `livekit_upstream` (`livekit:7880`) | WebSocket `Upgrade` / `Connection`, `proxy_read_timeout 3600s` |
| `/embed/` | `web_upstream` (`web:3000`) | `Cross-Origin-Resource-Policy: cross-origin`, `Access-Control-Allow-Origin: *`, omits `X-Frame-Options: DENY` so third-party sites can load `/embed/widget.js` and `/embed/voice` |
| `/brand/` | `web_upstream` (`web:3000`) | `Cross-Origin-Resource-Policy: cross-origin`, `Access-Control-Allow-Origin: *` for WhatsApp / Meta media fetches |
| `/` | `web_upstream` (`web:3000`) | All public pages, `/app/*` Customer Portal, `/admin/*` Super Admin |

> **Security Invariant:** `infrastructure/nginx/nginx.conf` sets `X-Real-IP $remote_addr` and overwrites `X-Forwarded-For $remote_addr` on every location (never `$proxy_add_x_forwarded_for`) so spoofed client headers cannot bypass `DistributedThrottlerGuard`.

---

## 2. Step 1 — Firewall & Cloud Security Group Ports

Before pointing DNS, verify the host firewall (`ufw` on VPS or AWS Security Group) permits the exact ports exposed in `docker-compose.yml`:

| Port / Range | Protocol | Service | Purpose |
|---|---|---|---|
| `80` | TCP | Nginx / Certbot | HTTP redirect & ACME HTTP-01 verification |
| `443` | TCP | Host TLS Proxy / Nginx | HTTPS (`emperornexus.com`, `/api/v1/*`, `/livekit/*` WSS, `/embed/*`, `/brand/*`) |
| `7881` | TCP | LiveKit Server (`livekit:7881`) | WebRTC ICE over TCP fallback |
| `5060` | UDP + TCP | LiveKit SIP (`livekit-sip:5060`) | Commercial SIP trunk signaling (Tata Tele / Airtel / Jio) |
| `10000–10100` | UDP | LiveKit SIP (`livekit-sip`) | SIP RTP media pool |
| `40000–40500` | UDP | Voice Engine (`voice-engine`) | Direct Meta WhatsApp Business Calling `aiortc` WebRTC media (`WA_WEBRTC_PORT_MIN`..`WA_WEBRTC_PORT_MAX`) |
| `50000–50100` | UDP | LiveKit Server (`livekit`) | LiveKit WebRTC browser & agent ICE/UDP media |

Example UFW commands (Linux VPS):
```bash
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 7881/tcp
sudo ufw allow 5060/tcp
sudo ufw allow 5060/udp
sudo ufw allow 10000:10100/udp
sudo ufw allow 40000:40500/udp
sudo ufw allow 50000:50100/udp
sudo ufw status verbose
```

Keep PostgreSQL (`5432`), Redis (`6379`), NestJS API (`4000`), Next.js Web (`3000`), Voice Engine (`8081`), and Prometheus ports (`6789`, `6790`) bound strictly to `127.0.0.1` as configured in `docker-compose.yml`.

---

## 3. Step 2 — DNS Records for `emperornexus.com`

Configure the following records in **Cloudflare DNS** (or your authoritative DNS registrar). Do **not** run this until the server is built, migrated, and tested locally on the host.

| Type | Name | Target / Value | Proxy / TTL | Notes |
|---|---|---|---|---|
| `A` | `@` | `<SERVER_PUBLIC_IP>` | Proxied (Orange Cloud) or DNS Only* | Root apex `emperornexus.com` |
| `CNAME` (or `A`) | `www` | `emperornexus.com` (or `<SERVER_PUBLIC_IP>`) | Proxied / Auto | Canonical redirect or alias |

### Cloudflare SSL/TLS & Network Settings (Required when Proxied)
1. **SSL/TLS → Overview:** Set encryption mode to **`Full (strict)`** (never `Flexible`, which breaks `Secure` session cookies and causes redirect loops).
2. **SSL/TLS → Edge Certificates:**
   - **Always Use HTTPS:** `ON`
   - **Minimum TLS Version:** `TLS 1.2` (prefer `TLS 1.3` enabled)
   - **Automatic HTTPS Rewrites:** `ON`
3. **Network:**
   - **WebSockets:** **`ON`** (mandatory for `wss://emperornexus.com/livekit` signaling)
   - **HTTP/2:** **`ON`**
   - **gRPC:** `ON` (optional, harmless)

> **Note on Cloudflare Proxy vs. Direct WebRTC UDP:** Browser WebRTC media (`50000–50100/udp`) and Meta WhatsApp WebRTC (`40000–40500/udp`) travel directly via ICE/STUN to `<SERVER_PUBLIC_IP>` (`PUBLIC_IP` / `LIVEKIT_USE_EXTERNAL_IP=true`), while HTTP/HTTPS and `/livekit/` WebSocket signaling flow through port `443`. Ensure `PUBLIC_IP` matches `<SERVER_PUBLIC_IP>`.

> **Note on `TRUST_PROXY_HOPS`:**
> - If using host Nginx directly (DNS Only / single Nginx hop): `TRUST_PROXY_HOPS=1`.
> - If using Cloudflare Proxy → Host Nginx → Docker Nginx / API: verify the exact hop count (`2` if two proxies prepend IPs before NestJS, or `1` if host Nginx overwrites `X-Forwarded-For $remote_addr` using Cloudflare's `real_ip_header CF-Connecting-IP`).

---

## 4. Step 3 — TLS Certificate Provisioning & Nginx Cutover

The repository file `infrastructure/nginx/nginx.conf` listens on port `80` with:
```nginx
server_name emperornexus.com www.emperornexus.com talknex.emperorsmartsolutions.com talknex.com www.talknex.com localhost;
```
In production, terminate HTTPS on port `443` using either **Option A (Host Nginx + Let's Encrypt Certbot)** or **Option B (Cloudflare Origin CA Certificate)** while forwarding requests into the stack.

### Option A — Host Nginx + Let's Encrypt Certbot (Recommended on VPS)
1. Provision TLS certificates after `A` records resolve to `<SERVER_PUBLIC_IP>`:
   ```bash
   sudo certbot --nginx -d emperornexus.com -d www.emperornexus.com
   ```
2. Configure the host Nginx `443 ssl http2` vhost for `emperornexus.com` and `www.emperornexus.com` with:
   - `proxy_pass` blocks matching `infrastructure/nginx/nginx.conf` (`/api/v1/auth/`, `/api/v1/app/knowledge/`, `/api/v1/`, `/api/voice/`, `/livekit/`, `/embed/`, `/brand/`, `/`).
   - TLS certificates (`/etc/letsencrypt/live/emperornexus.com/fullchain.pem` and `privkey.pem`).
   - Always overwrite `X-Forwarded-For $remote_addr;` and `X-Forwarded-Proto $scheme;`.
   - On `/embed/` and `/brand/`, keep `Cross-Origin-Resource-Policy: cross-origin` and `Access-Control-Allow-Origin: *` and **do not** emit `X-Frame-Options: DENY`.

### Option B — Cloudflare Origin CA Certificate (Zero Certbot Renewal)
1. In Cloudflare Dashboard → **SSL/TLS → Origin Server → Create Certificate** for `emperornexus.com, *.emperornexus.com` (15-year validity).
2. Store the PEM cert and private key strictly outside the Git repo (e.g. `/etc/ssl/cloudflare/emperornexus.pem` and `/etc/ssl/cloudflare/emperornexus.key`, `chmod 600`).
3. Enable Cloudflare `Full (strict)` mode.

### Validate Nginx Syntax Before Reload
```bash
sudo nginx -t && sudo systemctl reload nginx
# Or if validating the repo container config standalone:
docker run --rm --add-host web:127.0.0.1 --add-host api:127.0.0.1 --add-host livekit:127.0.0.1 -v "$(pwd)/infrastructure/nginx/nginx.conf:/etc/nginx/nginx.conf:ro" nginx:1.27-alpine nginx -t
```

---

## 5. Step 4 — Production Environment Variable Cutover

Update `.env` (root), `apps/api/.env`, and `services/voice-engine/.env` (or AWS Secrets Manager / ECS task variables) from the updated `.env.example` templates. **Never store real secrets in Git.**

### Critical EmperorNexus Cutover Variables
```dotenv
# Runtime
NODE_ENV=production
VOICE_SANDBOX_MODE=false

# Primary Brand & Cross-Origin Security
NEXT_PUBLIC_SITE_URL=https://emperornexus.com
NEXT_PUBLIC_API_URL=
INTERNAL_API_URL=http://api:4000
VOICE_ENGINE_URL=http://voice-engine:8081
CORS_ORIGIN=https://emperornexus.com,https://www.emperornexus.com
TRUST_PROXY_HOPS=1

# LiveKit Signaling & WebRTC External IP
LIVEKIT_URL=ws://livekit:7880
LIVEKIT_PUBLIC_URL=wss://emperornexus.com/livekit
LIVEKIT_USE_EXTERNAL_IP=true
PUBLIC_IP=<SERVER_PUBLIC_IP>

# Transactional & Lead Notification Email
EMAIL_FROM=no-reply@emperornexus.com
SALES_NOTIFICATION_EMAIL=sales@emperornexus.com

# Voice Isolation & Silence Watchdog (services/voice-engine/.env)
WA_WEBRTC_PORT_MIN=40000
WA_WEBRTC_PORT_MAX=40500
NOISE_CANCEL_PROVIDER=rnnoise_neural
NEURAL_VAD_ENABLED=true
SPEAKER_LOCK_ENABLED=true
SILENCE_REPROMPT_SEC=10
SILENCE_HANGUP_SEC=8
SILENCE_HOLD_GRACE_SEC=30
```

> **Note:** Also verify `ENCRYPTION_KEY` (64 hex chars), `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `INTERNAL_SERVICE_SECRET`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `ESS_ECOSYSTEM_PROVISION_KEY` (32+ chars if using CONVOZA auto-provisioning), database password, and AI/telephony credentials are set from your password vault.

---

## 6. Step 5 — Build, Database Migrations, Idempotent Seed & Redis Cache Flush

Run these commands in `d:\projects\Talknex` (or `/opt/talknex` on the Linux server) **before** or during cutover maintenance:

### 6.1 Validate Compose & Build Stack
```bash
docker compose config
docker compose up -d --build
```

### 6.2 Run Prisma Migrations
Applies `20261203000000_init_talknex_voice_platform`, `20261209120000_add_agent_api_tools`, and `20261211160000_add_widget_and_call_now` (`website_widget_configs` + `call_now_requests`):
```bash
npx prisma migrate deploy --schema=apps/api/prisma/schema.prisma
```
*(If running inside Docker Compose:)*
```bash
docker compose exec api npx prisma migrate deploy --schema=apps/api/prisma/schema.prisma
```

### 6.3 Re-Run Idempotent Seeds (Updates DB Copy & Flagship Agent to EmperorNexus)
Both seed scripts use idempotent upserts (`update: { ... }`) so existing `TalkNex` / `emperor-smart-solutions` records are cleanly updated in-place to `EmperorNexus` / `emperor-nexus` (`sales@emperornexus.com`, `WebsiteWidgetConfig` key `enx_pub_emperornexus_flagship`, `Riya — EmperorNexus AI Consultant`, and all 6 EmperorNexus Knowledge Base docs):
```bash
npm run db:seed
npx ts-node apps/api/prisma/seed-ess-sales-agent.ts
```

### 6.4 Flush Cached CMS & Brand Keys in Redis (Non-Blocking `SCAN`)
Because NestJS caches CMS settings, navigation, pages, FAQs, use cases, and integrations in Redis (TTL `3600s`), flush those keys immediately so `EmperorNexus` branding appears right away. **Never run `KEYS *` in production**—use `SCAN`:
```bash
docker compose exec redis sh -c '
  redis-cli DEL settings:default navigation:all public:platform-stats pricing:compare:matrix use_cases:all integrations:all faqs:all blog:categories:all
  for pattern in "page:*" "use_cases:*" "use-cases:*" "integrations:*" "faqs:*" "blog:*" "pricing:*"; do
    redis-cli --scan --pattern "$pattern" | xargs -r redis-cli DEL
  done
'
```
*(If Redis requires a password, pass `-a "$REDIS_PASSWORD"` or `REDISCLI_AUTH="$REDIS_PASSWORD"`.)*

---

## 7. Step 6 — CONVOZA Bridge Cutover Prerequisites (Mandatory Checklist)

Because **CONVOZA** (`https://convoza.emperorsmartsolutions.com`) is a separate live service, complete every item below on the CONVOZA side during cutover so WhatsApp Call Now permission, WhatsApp Calling, and brochure/guide image delivery work end-to-end:

1. **Update Base URL in CONVOZA:**
   - Update `talknexBaseUrl` (and any env/tenant `ConvozaBridge` config pointing to `https://talknex.emperorsmartsolutions.com`) to **`https://emperornexus.com`**.
2. **Verify Signed Handshake (`ping`):**
   - Test signed `POST https://emperornexus.com/api/v1/integrations/convoza/ping` (with `X-ESS-Bridge-Org`, `X-ESS-Timestamp`, `X-ESS-Nonce`, `X-ESS-Bridge-Signature` HMAC-SHA256 headers).
   - Confirm `200 OK`, `ok: true`, `whatsappAiCallingReady: true`, and active `agents` list returned.
3. **Configure Inbound WhatsApp Reply Forwarding (`whatsapp-reply`):**
   - Configure CONVOZA's Meta WhatsApp inbound message webhook handler to forward customer replies (plain text messages, interactive quick-reply button taps `call_now_yes` / `call_now_no`, and Meta `call_permission_reply` accept/reject events) to:
     - **`POST https://emperornexus.com/api/v1/integrations/convoza/whatsapp-reply`**
   - Payload fields expected by `CallNowConvozaController`:
     - `convozaOrgId` (optional), `contactPhone` (required), `messageText`, `interactiveReplyId`, `interactiveReplyTitle`, `callPermissionResponse` (`'accept' | 'reject'`), `whatsappMessageId`.
   - Request MUST be signed with the exact `X-ESS-Bridge-Org`, `X-ESS-Timestamp`, `X-ESS-Nonce`, and `X-ESS-Bridge-Signature` headers.
4. **Support Outbound `call.initiate_whatsapp` Webhook Events:**
   - When a visitor confirms `YES` to a Call Now permission prompt on WhatsApp, EmperorNexus calls Voice Engine `/internal/whatsapp-webrtc/create-offer` and sends a signed webhook to `{convozaBaseUrl}/api/v1/webhooks/talknex` with `event: 'call.initiate_whatsapp'` (`{ contactPhone, contactName, sessionId, callRecordId, sdpOffer, agentId, callNowRequestId }`).
   - Verify CONVOZA handles `call.initiate_whatsapp` and enforces Meta's **7-day `callPermissionStatus === 'GRANTED'`** prerequisite before placing the Meta WhatsApp Cloud API WebRTC call.
5. **Support Image & PDF Attachments in `tool.send_whatsapp`:**
   - When Riya (Voice or Unified Chat Brain) triggers `send_whatsapp_brochure`, EmperorNexus signs and sends `event: 'tool.send_whatsapp'` to `{convozaBaseUrl}/api/v1/webhooks/talknex` with:
     - `mediaType`: `'image' | 'document'`
     - `mediaUrl`: e.g. `https://emperornexus.com/brand/emperornexus-plan-brochure.png` or `.pdf`
     - `caption`, `filename`, `assetKey`
   - Verify CONVOZA dispatches Meta Graph API `image` / `document` messages (not text-only templates) and that `allowInCallBrochureSend=true` is enabled for the paired workspace.
6. **Verify `ConvozaBridgeConfig` in EmperorNexus Portal:**
   - Log into `https://emperornexus.com/login` (`sales@emperornexus.com`) → `/app/integrations`, confirm CONVOZA bridge is `enabled`, `routeBrochureViaConvoza` is `true`, and `syncCallSummaries` is `true`.

---

## 8. Step 7 — Post-Deployment Smoke Checks

Execute these checks after switching DNS and reloading Nginx:

```bash
# 1. API & Web health
curl -fsS https://emperornexus.com/api/v1/health/ready
curl -fsS https://emperornexus.com/api/v1/website-settings | grep -i "EmperorNexus"

# 2. Embed script & standalone voice popup (verify CORP/CORS headers & NO X-Frame-Options: DENY)
curl -fsSI https://emperornexus.com/embed/widget.js | grep -iE "cross-origin-resource-policy|access-control-allow-origin|x-frame-options"
curl -fsSI "https://emperornexus.com/embed/voice?widgetKey=enx_pub_emperornexus_flagship"

# 3. Branded WhatsApp brochure, feature cards & setup guides (must return 200 + cross-origin)
curl -fsSI https://emperornexus.com/brand/emperornexus-plan-brochure.png
curl -fsSI https://emperornexus.com/brand/emperornexus-plan-brochure.pdf
curl -fsSI https://emperornexus.com/brand/feature-ai-voice-calls.png
curl -fsSI https://emperornexus.com/brand/setup-guide-script-embed.png
curl -fsSI https://emperornexus.com/brand/setup-guide-call-now.png

# 4. Widget config endpoint (valid key + allowlisted origin)
curl -fsS -H "Origin: https://emperornexus.com" \
  "https://emperornexus.com/api/v1/widget/config?key=enx_pub_emperornexus_flagship"

# 5. LiveKit WebSocket signaling check (returns 426 Upgrade Required / 101 Switching Protocols on WS client)
curl -i -N -H "Connection: Upgrade" -H "Upgrade: websocket" \
  -H "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==" -H "Sec-WebSocket-Version: 13" \
  https://emperornexus.com/livekit/rtc/validate
```

### Functional Call Now & Browser QA Checklist
1. Open `https://emperornexus.com` on desktop (`1440px`) and mobile (`375px`): verify Obsidian-Violet theme, zero console errors, zero `4xx/5xx` network requests, and zero "Emperor Smart Solutions" sales text.
2. Submit the **Call Now** form with a test number:
   - Verify status returns `PENDING_WHATSAPP_PERMISSION` and **zero** voice calls are placed immediately.
   - Verify the WhatsApp `"Hi"` permission message arrives.
   - Reply **`NO`** first on a test submission -> verify status becomes `DECLINED` and **0** voice calls are placed.
   - Submit again (after cooldown or new test number) and reply **`YES`** -> verify status transitions to `CALL_INITIATED` and the AI voice call connects cleanly.
3. Open `/app/integrations`, copy the `<script>` snippet, add a test external origin to `allowedOrigins`, and confirm the floating widget loads Chat, Call Now, and Voice popup cleanly.

---

## 9. Rollback Procedure

If any critical regression occurs during cutover:
1. **DNS Rollback:** Point `@` and `www` DNS records back to the previous target IP/origin (with low TTL `60s` set 24h before cutover, propagation takes ~1–2 minutes).
2. **CONVOZA Bridge Rollback:** Revert `talknexBaseUrl` in CONVOZA back to `https://talknex.emperorsmartsolutions.com`.
3. **Container / Env Rollback:** Restore previous `.env` (`NEXT_PUBLIC_SITE_URL`, `CORS_ORIGIN`, `LIVEKIT_PUBLIC_URL`), check out the prior release tag (`git checkout <prev-tag>`), and run `docker compose up -d --build`.
4. **Database Rollback (only if schema rollback is required):** Restore the pre-cutover `pg_dump` / RDS snapshot (`docs/06-DISASTER-RECOVERY-RUNBOOK.md` or `infrastructure/aws-mumbai/backup-and-rollback.sh`) rather than running destructive migrations in production.
