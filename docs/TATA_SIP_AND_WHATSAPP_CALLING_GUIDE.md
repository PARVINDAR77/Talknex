# Tata Tele SIP & Meta WhatsApp Business Calling Integration Guide

## 1. Tata Tele Business Services 30-Channel SIP Trunk (AWS Mumbai)

### Prerequisites & Static IP Whitelisting
1. Provision LiveKit Server (`v1.13.11`) + LiveKit SIP (`v1.25`) on an AWS Mumbai (`ap-south-1`) EC2 instance attached to a **Static Elastic IP (EIP)**.
2. Share the Static EIP + DLT/TRAI Entity ID + `140`-series telemarketing DIDs with your Tata Tele account engineer for IP-authenticated SIP peering (`sip.tatatelebusiness.com`, UDP/TCP `5060`, RTP `10000–20000`).
3. Configure `.env` variables:
   - `TATA_SIP_HOST`, `TATA_SIP_PORT`, `TATA_SIP_CALLER_ID_PREFIX=140`
   - `TATA_SIP_TRUNK_USERNAME`, `TATA_SIP_TRUNK_PASSWORD` (if digest auth is enabled alongside IP allowlist)
   - `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`

### Horizontal Scaling (30 -> 500 Channels)
- `SipTrunkPool` rows in PostgreSQL define each trunk's `maxChannels` (default `30`), `priority`, and `livekitTrunkId`.
- `TelephonyService` acquires/renews/releases channels using an atomic Redis ZSET semaphore (`sip:pool:{poolId}:leases`, `60s` lease renewed every `20s`) so crashed workers never deadlock channels.
- Adding capacity requires adding new `SipTrunkPool` rows via Super Admin with **zero code changes**.

### TRAI TCCCPR Compliance
- Outbound PSTN dialing strictly verifies `isWithinTraiCallingWindow` (`09:00–21:00 IST`, `Asia/Kolkata`), `dndChecked`/`isDndBlocked`, and `optedOut` before acquiring a SIP channel.

---

## 2. Meta WhatsApp Business Calling API

### Account Setup
1. Connect a verified Meta WhatsApp Business Account (WABA) in `/app/integrations` with `whatsapp_business_messaging` + `calls` webhook subscription.
2. Subscribe webhook callback URL: `https://talknex.com/api/v1/webhooks/whatsapp/calls`.
3. Configure verify token (`META_WHATSAPP_VERIFY_TOKEN`) and App Secret (`META_APP_SECRET` or per-tenant `WhatsAppChannelConfig.appSecretEncrypted`).
4. All webhook POST payloads are verified with raw-body `X-Hub-Signature-256` HMAC-SHA256 before processing.

### Dual-Channel Call Flow
- **Inbound WhatsApp Voice Calls:** Customer calls the business on WhatsApp (`₹0` Meta fee) -> webhook accepts SDP/SIP leg into LiveKit SIP -> Python Voice Engine handles conversation using the exact same agent persona & Hybrid RAG knowledge base.
- **Outbound Missed-Call Fallback:** When a Tata SIP outbound call finishes `NO_ANSWER` or `BUSY` and `campaign.enableWhatsAppFallback === true`, TalkNex dispatches the approved `missedCallTemplateName` inviting the customer to tap to call back on WhatsApp.

### Strict Meta No-PSTN-Bridge Policy
- Meta prohibits bridging WhatsApp VoIP calls onto PSTN phone numbers.
- `transfer_to_human` branches automatically by `channel`:
  - `PSTN_SIP`: executes LiveKit `TransferSIPParticipant` (`SIP REFER`) to `agent.transferPhoneNumber`.
  - `WHATSAPP`: pushes a real-time SSE alert to `/app/inbox` (`GET /api/v1/app/inbox/stream`) and issues an in-browser LiveKit WebRTC join token to the human sales representative.
