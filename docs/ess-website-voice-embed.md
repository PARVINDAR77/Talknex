# Embedding "Riya — Emperor Smart Solutions AI Consultant" on `emperorsmartsolutions.com`

Your permanent **Emperor Smart Solutions** Sales & BDE AI agent is live inside TalkNex (`slug: emperor-smart-solutions`), pinned as **#01** on `https://talknex.emperorsmartsolutions.com/demo-studio`, and ready to be embedded directly on `https://emperorsmartsolutions.com`.

## 1. Permanent ESS Portal Login (Where All Verified Leads Land)
- **Portal URL:** `https://talknex.emperorsmartsolutions.com/login`
- **Email:** `sales@emperorsmartsolutions.com`
- **Default Password:** `Emperor@Sales2026!` *(change anytime in `/app/settings`)*
- **Live Verified Leads Tab:** `/app/leads` (every call where Riya confirms the prospect's 10-digit mobile number appears automatically with verified phone, service interest, budget, timeline, discovery slot, and full call transcript!)
- **Edit Pricing / Case Studies Anytime:** `/app/knowledge` (all 6 ESS Knowledge Base documents can be edited or expanded without redeploying code!)

## 2. How to Embed Riya Directly on `emperorsmartsolutions.com`
Because `emperorsmartsolutions.com` is a Next.js site, you have two clean options:

### Option A — Instant Link / Floating Button (Zero Dependencies)
Add a floating CTA button on `emperorsmartsolutions.com` that opens Riya directly in full-duplex voice mode:
```tsx
<a
  href="https://talknex.emperorsmartsolutions.com/demo-studio"
  target="_blank"
  rel="noopener noreferrer"
  className="fixed bottom-6 right-6 z-50 inline-flex items-center gap-2 rounded-full bg-[#D94E28] px-5 py-3 text-sm font-bold text-white shadow-xl hover:bg-[#C04220]"
>
  Talk to Riya · ESS AI Consultant
</a>
```

### Option B — Native In-Page LiveKit WebRTC Call Widget (Same-Page Mic)
1. Ensure `https://emperorsmartsolutions.com` is included in TalkNex's `CORS_ORIGIN` `.env` allowlist on the VPS.
2. Call `POST https://talknex.emperorsmartsolutions.com/api/v1/voice/token` with `{ agentId: "<RIYA_AGENT_ID>", channel: "WEB_WEBRTC", language: "hi-IN", voiceId: "priya" }` (lookup `<RIYA_AGENT_ID>` from `/app/agents` or `GET /api/v1/voice/showcase-agents`).
3. Connect using `livekit-client` `Room` with `{ echoCancellation: true, noiseSuppression: true, autoGainControl: true }`.

## 3. Inbound Phone & WhatsApp Calling Readiness
- Whenever you attach your Tata Tele SIP trunk or Meta WhatsApp Business Calling number (`+91 63591 20081`) to the `emperor-smart-solutions` workspace in TalkNex, Riya automatically receives the caller's real phone number via Caller ID, reads it back in `5+5` rhythm to confirm, saves the verified lead into `/app/leads`, and fires the `lead.qualified.verified` webhook alert!
