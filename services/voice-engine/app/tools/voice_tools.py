from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Any, Literal, Protocol

import httpx
from pydantic import BaseModel, Field

from app.config import Settings
from app.rag.hybrid_retriever import HybridRetriever

logger = logging.getLogger("talknex.tools")

VoiceChannelType = Literal["PSTN_SIP", "WHATSAPP", "WEB_WEBRTC"]

BrandAssetType = Literal[
    "plan_brochure",
    "plan_brochure_pdf",
    "feature_voice_calls",
    "feature_ai_chat",
    "feature_script_api",
    "setup_script_embed",
    "setup_call_now",
    "all_features",
    "all_setup_guides",
]

BRAND_ASSET_ENUM: tuple[str, ...] = (
    "plan_brochure",
    "plan_brochure_pdf",
    "feature_voice_calls",
    "feature_ai_chat",
    "feature_script_api",
    "setup_script_embed",
    "setup_call_now",
    "all_features",
    "all_setup_guides",
)

BRAND_ASSETS: dict[str, list[dict[str, str]]] = {
    "plan_brochure": [
        {
            "assetKey": "plan_brochure",
            "mediaType": "image",
            "path": "/brand/emperornexus-plan-brochure.png",
            "filename": "emperornexus-plan-brochure.png",
            "caption": "EmperorNexus Plans & Unified AI Brochure (Voice Calls, AI Chat & Website Script)",
        }
    ],
    "plan_brochure_pdf": [
        {
            "assetKey": "plan_brochure_pdf",
            "mediaType": "document",
            "path": "/brand/emperornexus-plan-brochure.pdf",
            "filename": "emperornexus-plan-brochure.pdf",
            "caption": "EmperorNexus Official Plan Brochure (PDF)",
        }
    ],
    "feature_voice_calls": [
        {
            "assetKey": "feature_voice_calls",
            "mediaType": "image",
            "path": "/brand/feature-ai-voice-calls.png",
            "filename": "feature-ai-voice-calls.png",
            "caption": "EmperorNexus AI Voice Calls — Phone Lines & Official WhatsApp Calling",
        }
    ],
    "feature_ai_chat": [
        {
            "assetKey": "feature_ai_chat",
            "mediaType": "image",
            "path": "/brand/feature-ai-chat.png",
            "filename": "feature-ai-chat.png",
            "caption": "EmperorNexus AI Website & WhatsApp Chat — Unified Knowledge Brain & Live Lookups",
        }
    ],
    "feature_script_api": [
        {
            "assetKey": "feature_script_api",
            "mediaType": "image",
            "path": "/brand/feature-script-api.png",
            "filename": "feature-script-api.png",
            "caption": "EmperorNexus 1-Line Website <script> Snippet & REST API",
        }
    ],
    "setup_script_embed": [
        {
            "assetKey": "setup_script_embed",
            "mediaType": "image",
            "path": "/brand/setup-guide-script-embed.png",
            "filename": "setup-guide-script-embed.png",
            "caption": "Setup Guide: How to Embed EmperorNexus <script> on Your Website in 3 Steps",
        }
    ],
    "setup_call_now": [
        {
            "assetKey": "setup_call_now",
            "mediaType": "image",
            "path": "/brand/setup-guide-call-now.png",
            "filename": "setup-guide-call-now.png",
            "caption": "Setup Guide: How WhatsApp-Verified 'Call Now' Works in 4 Steps",
        }
    ],
}
BRAND_ASSETS["all_features"] = [
    *BRAND_ASSETS["feature_voice_calls"],
    *BRAND_ASSETS["feature_ai_chat"],
    *BRAND_ASSETS["feature_script_api"],
]
BRAND_ASSETS["all_setup_guides"] = [
    *BRAND_ASSETS["setup_script_embed"],
    *BRAND_ASSETS["setup_call_now"],
]


def resolve_brand_assets(
    asset_type: str | None = None,
    *,
    site_url: str = "https://emperornexus.com",
    custom_caption: str | None = None,
) -> list[dict[str, str]]:
    """Resolve a canonical EmperorNexus asset_type into absolute media descriptors."""
    key = (asset_type or "plan_brochure").strip()
    items = BRAND_ASSETS.get(key) or BRAND_ASSETS["plan_brochure"]
    base = (site_url or "https://emperornexus.com").rstrip("/")
    resolved: list[dict[str, str]] = []
    for idx, item in enumerate(items):
        cap = (
            custom_caption.strip()
            if (idx == 0 and custom_caption and custom_caption.strip())
            else item["caption"]
        )
        resolved.append(
            {
                "assetKey": item["assetKey"],
                "mediaType": item["mediaType"],
                "mediaUrl": f"{base}{item['path']}",
                "filename": item["filename"],
                "caption": cap,
            }
        )
    return resolved


class LiveKitSIPClient(Protocol):
    async def transfer_sip_participant(
        self,
        *,
        room_name: str,
        participant_identity: str,
        transfer_to: str,
        play_dialtone: bool = True,
    ) -> dict[str, Any]:
        """Execute SIP REFER via LiveKit SIP service."""


class DefaultLiveKitSIPClient:
    """Thin async wrapper around livekit.api.LiveKitAPI.sip.transfer_sip_participant."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    async def transfer_sip_participant(
        self,
        *,
        room_name: str,
        participant_identity: str,
        transfer_to: str,
        play_dialtone: bool = True,
    ) -> dict[str, Any]:
        from livekit import api  # type: ignore[import-untyped]

        lk_url = self.settings.livekit_url.replace("ws://", "http://").replace(
            "wss://", "https://"
        )
        lk_api = api.LiveKitAPI(
            url=lk_url,
            api_key=self.settings.livekit_api_key,
            api_secret=self.settings.livekit_api_secret,
        )
        try:
            req = api.TransferSIPParticipantRequest(
                room_name=room_name,
                participant_identity=participant_identity,
                transfer_to=transfer_to,
                play_dialtone=play_dialtone,
            )
            await lk_api.sip.transfer_sip_participant(req)
            return {"status": "transferred", "transferTo": transfer_to}
        finally:
            await lk_api.aclose()


@dataclass
class VoiceCallContext:
    call_record_id: str
    organization_id: str
    agent_id: str | None
    room_name: str
    channel: VoiceChannelType
    caller_number: str = ""
    participant_identity: str = "sip-caller"
    transfer_phone_number: str | None = None
    sip_host: str = "sip.tatatelebusiness.com"
    campaign_id: str | None = None
    campaign_lead_id: str | None = None
    should_end_call: bool = False
    ended_reason: str | None = None
    callback_scheduled_at_ist: str | None = None
    callback_summary: str | None = None
    hold_grace_active: bool = False
    tool_events: list[dict[str, Any]] = field(default_factory=list)
    custom_tools: list[dict[str, Any]] = field(default_factory=list)
    custom_tools_loaded: bool = False


class ToolExecutionResult(BaseModel):
    ok: bool
    tool: str
    message: str
    data: dict[str, Any] = Field(default_factory=dict)


def normalize_verified_phone(raw_phone: str | None) -> str | None:
    """Normalize & validate a 10-digit Indian mobile number (+91[6-9]XXXXXXXXX) or valid E.164 number."""
    cleaned = (raw_phone or "").strip()
    if not cleaned:
        return None
    has_plus = cleaned.startswith("+")
    digits = re.sub(r"\D", "", cleaned)
    # 10-digit Indian mobile starting 6-9
    if len(digits) == 10 and digits[0] in "6789":
        return f"+91{digits}"
    # 11-digit with leading 0 (09825011001)
    if len(digits) == 11 and digits[0] == "0" and digits[1] in "6789":
        return f"+91{digits[1:]}"
    # 12-digit with 91 prefix
    if len(digits) == 12 and digits.startswith("91") and digits[2] in "6789":
        return f"+{digits}"
    # International E.164 (10 to 15 digits with explicit +)
    if has_plus and 10 <= len(digits) <= 15:
        return f"+{digits}"
    return None


_IST = timezone(timedelta(hours=5, minutes=30))


def compute_ist_callback_time(
    *,
    delay_minutes: int | float | None = None,
    callback_time_text: str | None = None,
    now_utc: datetime | None = None,
) -> tuple[datetime, str, int]:
    """Compute exact IST callback datetime, human-readable IST label, and delay_minutes."""
    base_utc = now_utc or datetime.now(timezone.utc)
    now_ist = base_utc.astimezone(_IST)
    text = (callback_time_text or "").strip().lower()

    target_ist: datetime | None = None

    if delay_minutes is not None and delay_minutes > 0:
        mins = max(5, min(int(round(float(delay_minutes))), 14 * 24 * 60))
        target_ist = now_ist + timedelta(minutes=mins)
    else:
        # Parse natural relative delays ("after 2 hours", "2 ghante baad", "30 min", "half an hour")
        hr_match = re.search(
            r"(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|hr|ghante|ghanta|घंटे|घंटा|કલાક)", text
        )
        min_match = re.search(r"(\d+)\s*(?:minutes?|mins?|min|मिनट|મિનિટ)", text)
        if hr_match:
            hrs = float(hr_match.group(1))
            target_ist = now_ist + timedelta(minutes=max(10, int(round(hrs * 60))))
        elif min_match:
            mins = int(min_match.group(1))
            target_ist = now_ist + timedelta(minutes=max(5, mins))
        elif any(k in text for k in ("half an hour", "half hour", "aadhe ghante", "आधे घंटे")):
            target_ist = now_ist + timedelta(minutes=30)
        else:
            is_tomorrow = any(k in text for k in ("tomorrow", "kal", "कल", "આવતીકાલે", "કાલે"))
            day_base = now_ist + timedelta(days=1) if is_tomorrow else now_ist
            clock_match = re.search(
                r"\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|baje|बजे|વાગ્યે)?\b", text
            )
            if clock_match and (clock_match.group(3) or is_tomorrow):
                hour = int(clock_match.group(1))
                minute = int(clock_match.group(2) or 0)
                mer = (clock_match.group(3) or "").lower()
                if mer == "pm" and hour < 12:
                    hour += 12
                elif mer == "am" and hour == 12:
                    hour = 0
                elif mer in ("baje", "बजे", "વાગ્યે", ""):
                    if any(k in text for k in ("evening", "shaam", "शाम", "સાંજે", "afternoon", "dopahar")):
                        if hour < 12:
                            hour += 12
                    elif any(k in text for k in ("morning", "subah", "सुबह", "સવારે")):
                        pass
                    elif 1 <= hour <= 8:
                        hour += 12
                candidate = day_base.replace(
                    hour=max(0, min(23, hour)), minute=max(0, min(59, minute)), second=0, microsecond=0
                )
                if candidate <= now_ist:
                    candidate += timedelta(days=1)
                target_ist = candidate
            elif any(k in text for k in ("evening", "shaam", "शाम", "સાંજે")):
                candidate = day_base.replace(hour=18, minute=0, second=0, microsecond=0)
                if candidate <= now_ist:
                    candidate += timedelta(days=1)
                target_ist = candidate
            elif any(k in text for k in ("morning", "subah", "सुबह", "સવારે")):
                candidate = (now_ist + timedelta(days=1)).replace(hour=10, minute=30, second=0, microsecond=0)
                target_ist = candidate
            elif any(k in text for k in ("afternoon", "dopahar", "दोपहर", "બપોરે")):
                candidate = day_base.replace(hour=15, minute=0, second=0, microsecond=0)
                if candidate <= now_ist:
                    candidate += timedelta(days=1)
                target_ist = candidate

    if target_ist is None:
        target_ist = now_ist + timedelta(hours=2)

    # Enforce TRAI calling window (09:00 - 21:00 IST) for automated callback scheduling
    if target_ist.hour >= 21:
        target_ist = (target_ist + timedelta(days=1)).replace(hour=9, minute=30, second=0, microsecond=0)
    elif target_ist.hour < 9:
        target_ist = target_ist.replace(hour=9, minute=30, second=0, microsecond=0)

    hour_12 = target_ist.hour % 12 or 12
    meridiem = "PM" if target_ist.hour >= 12 else "AM"
    time_part = f"{hour_12}:{target_ist.minute:02d} {meridiem}" if target_ist.minute else f"{hour_12} {meridiem}"

    day_delta = (target_ist.date() - now_ist.date()).days
    if day_delta == 0:
        label = f"today at {time_part} IST"
    elif day_delta == 1:
        label = f"tomorrow at {time_part} IST"
    else:
        label = f"{target_ist.strftime('%d %b')} at {time_part} IST"

    computed_delay = max(1, int(round((target_ist - now_ist).total_seconds() / 60.0)))
    return target_ist, label, computed_delay


def build_localized_goodbye(
    language: str,
    reason: str = "COMPLETED",
    callback_label: str | None = None,
) -> str:
    """Return a warm human closing line in caller's language — never raw internal tool text."""
    lang = (language or "hi-IN").lower()
    r = (reason or "COMPLETED").upper()

    if r == "CALLBACK_SCHEDULED" and callback_label:
        if lang.startswith("en"):
            return (
                f"Of course, no problem at all! I have scheduled a callback for {callback_label}. "
                "We will speak then, take care!"
            )
        if lang.startswith("gu"):
            return (
                f"હા જી ચોક્કસ, કોઈ વાંધો નહીં! મેં તમારો કોલબેક {callback_label} માટે નોંધી લીધો છે. "
                "આપણે ત્યારે વાત કરીશું, નમસ્તે!"
            )
        return (
            f"जी बिल्कुल, कोई बात नहीं! मैंने आपका कॉलबैक {callback_label} के लिए नोट कर लिया है। "
            "हम तब आराम से बात करेंगे, नमस्ते!"
        )

    if r in ("NOT_INTERESTED", "WRONG_NUMBER"):
        if lang.startswith("en"):
            return "No problem at all, thank you for your time. Have a wonderful day ahead!"
        if lang.startswith("gu"):
            return "જી કોઈ વાંધો નહીં, તમારો સમય આપવા બદલ આભાર. તમારો દિવસ શુભ રહે, નમસ્તે!"
        return "जी कोई बात नहीं, आपका कीमती समय देने के लिए धन्यवाद। आपका दिन शुभ हो, नमस्ते!"

    if r == "SILENCE_TIMEOUT":
        if lang.startswith("en"):
            return "It looks like you might be busy right now. Please feel free to call us back anytime. Take care!"
        if lang.startswith("gu"):
            return "લાગે છે અત્યારે વાત થઈ શકતી નથી, તમે જ્યારે પણ ફ્રી હો ત્યારે ફરી કોલ કરી શકો છો. નમસ્તે!"
        return "लगता है अभी बात नहीं हो पा रही है, आप जब भी फ्री हों हमें फिर से कॉल कर सकते हैं। नमस्ते!"

    if lang.startswith("en"):
        return "Thank you so much for speaking with me! Have a great day ahead, goodbye!"
    if lang.startswith("gu"):
        return "વાત કરીને ખૂબ આનંદ થયો! તમારો દિવસ શુભ રહે, નમસ્તે!"
    return "जी बिल्कुल, आपसे बात करके बहुत अच्छा लगा! आपका दिन शुभ हो, नमस्ते!"


def build_localized_silence_checkin(language: str) -> str:
    """Crisp localized check-in after silence before auto-hanging up."""
    lang = (language or "hi-IN").lower()
    if lang.startswith("en"):
        return "Hello, are you still there?"
    if lang.startswith("gu"):
        return "હેલો, શું તમને મારો અવાજ સંભળાય છે?"
    return "हेलो, क्या आप लाइन पर हैं? मेरी आवाज़ आ रही है?"


_EXPLICIT_HOLD_RE = re.compile(
    r"(?:"
    r"\b(?:hold\s+on|one\s+(?:moment|sec|second|minute)|just\s+a\s+(?:moment|sec|second|minute)"
    r"|wait\s+a\s+(?:moment|sec|second|minute)|give\s+me\s+a\s+(?:moment|sec|second|minute)"
    r"|put\s+you\s+on\s+hold|on\s+hold|stay\s+on\s+(?:the\s+)?line|bear\s+with\s+me|let\s+me\s+check)\b"
    r"|(?:ek\s+(?:minute|min|second|sec)|thoda\s+ruk|ruko|rukiye|rukna|hold\s+kar|hold\s+pe|line\s+par\s+rah)"
    r"|(?:एक\s+(?:मिनट|सेकंड)|थोड़ा\s+रुक|रुको|रुकिए|होल्ड|लाइन\s+पर\s+रह)"
    r"|(?:એક\s+(?:મિનિટ|સેકન્ડ)|રોકાજો|ઉભા\s+રહો|હોલ્ડ)"
    r")",
    re.IGNORECASE,
)


def detect_explicit_hold_request(text: str) -> bool:
    """Return True when caller explicitly asks to hold on / wait a moment (not a later callback)."""
    if not text:
        return False
    if detect_explicit_callback_request(text):
        return False
    return bool(_EXPLICIT_HOLD_RE.search(text))


_EXPLICIT_CALLBACK_RE = re.compile(
    r"(?:"
    r"call\s+(?:me\s+)?(?:back\s+)?(?:after|in|later|tomorrow|today|evening|morning|afternoon)"
    r"|(?:not\s+(?:the\s+)?(?:right|good)\s+time|busy\s+right\s+now|i(?:'m|\s+am)\s+(?:busy|driving|in\s+a\s+meeting))"
    r"|(?:baad\s+mein\s+call|ghante\s+baad\s+call|kal\s+call|shaam\s+ko\s+call|abhi\s+busy|abhi\s+vyast)"
    r"|(?:बाद\s+में\s+कॉल|घंटे\s+बाद\s+कॉल|अभी\s+व्यस्त|कल\s+कॉल)"
    r"|(?:પછી\s+કોલ|કલાક\s+પછી|હમણાં\s+વ્યસ્ત)"
    r")",
    re.IGNORECASE,
)

_EXPLICIT_NOT_INTERESTED_RE = re.compile(
    r"(?:\bnot\s+interested\b|\bno\s+thanks\b|\bdon'?t\s+need\b|नहीं\s+चाहिए|जरूरत\s+नहीं|રસ\s+નથી)",
    re.IGNORECASE,
)

_EXPLICIT_WRONG_NUM_RE = re.compile(
    r"(?:\bwrong\s+number\b|गलत\s+नंबर|ખોટો\s+નંબર)",
    re.IGNORECASE,
)

_EXPLICIT_GOODBYE_RE = re.compile(
    r"(?:"
    r"\b(?:hang\s*up|disconnect(?:\s+the\s+call)?|end\s+(?:the\s+)?call|cut\s+(?:the\s+)?call|bye|goodbye|bye[\s-]bye)\b"
    r"|(?:call\s+cut\s+kar|phone\s+rakh|call\s+kaat|rakh\s+dijiye|rakho\s+ab)"
    r"|(?:कॉल\s+काट|फोन\s+रख|रख\s+दीजिए|बाय|अलविदा)"
    r"|(?:કોલ\s+કાપ|ફોન\s+મૂક|બાય|આવજો)"
    r")",
    re.IGNORECASE,
)


def detect_explicit_callback_request(text: str) -> bool:
    """Detect unmistakable caller requests to call back later so we never miss scheduling."""
    clean = (text or "").strip()
    if not clean:
        return False
    return bool(_EXPLICIT_CALLBACK_RE.search(clean))


def detect_explicit_hangup_reason(text: str) -> str | None:
    """Detect unmistakable caller hang-up/goodbye/refusal intents when fast LLMs omit the tool call."""
    clean = (text or "").strip()
    if not clean:
        return None
    # Do not auto-hangup if the caller asked a new question in the same breath
    if "?" in clean and not re.search(r"hang\s*up|cut\s+(?:the\s+)?call|disconnect", clean, re.IGNORECASE):
        return None
    if _EXPLICIT_WRONG_NUM_RE.search(clean):
        return "WRONG_NUMBER"
    if _EXPLICIT_NOT_INTERESTED_RE.search(clean):
        return "NOT_INTERESTED"
    if _EXPLICIT_GOODBYE_RE.search(clean):
        return "CALLER_GOODBYE"
    return None


def _format_sip_refer_uri(target_phone: str, sip_host: str) -> str:
    cleaned = target_phone.strip()
    if cleaned.startswith("sip:") or cleaned.startswith("tel:"):
        return cleaned
    return f"tel:{cleaned}" if cleaned.startswith("+") else f"sip:{cleaned}@{sip_host}"


class VoiceToolRegistry:
    """Live function tools invoked during real-time voice conversations."""

    def __init__(
        self,
        *,
        settings: Settings,
        retriever: HybridRetriever,
        sip_client: LiveKitSIPClient | None = None,
        http_client: httpx.AsyncClient | None = None,
    ) -> None:
        self.settings = settings
        self.retriever = retriever
        self.sip_client = sip_client or DefaultLiveKitSIPClient(settings)
        self._external_http = http_client

    def _internal_headers(self) -> dict[str, str]:
        return {
            "X-TalkNex-Internal-Secret": self.settings.internal_service_secret,
            "Content-Type": "application/json",
        }

    async def _post_internal(self, path: str, payload: dict[str, Any]) -> dict[str, Any]:
        url = f"{self.settings.internal_api_url.rstrip('/')}{path}"
        if self._external_http is not None:
            resp = await self._external_http.post(
                url, headers=self._internal_headers(), json=payload
            )
            resp.raise_for_status()
            return resp.json() if resp.content else {"ok": True}

        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post(url, headers=self._internal_headers(), json=payload)
            resp.raise_for_status()
            return resp.json() if resp.content else {"ok": True}

    async def _get_internal(
        self, path: str, params: dict[str, Any] | None = None
    ) -> dict[str, Any]:
        url = f"{self.settings.internal_api_url.rstrip('/')}{path}"
        if self._external_http is not None:
            resp = await self._external_http.get(
                url, headers=self._internal_headers(), params=params
            )
            resp.raise_for_status()
            return resp.json() if resp.content else {}

        async with httpx.AsyncClient(timeout=4.0) as client:
            resp = await client.get(
                url, headers=self._internal_headers(), params=params
            )
            resp.raise_for_status()
            return resp.json() if resp.content else {}

    async def load_custom_tools(self, ctx: VoiceCallContext) -> list[dict[str, Any]]:
        """Load active per-tenant external API tools (Shopify/WooCommerce/Custom REST) from TalkNex API."""
        if ctx.custom_tools_loaded:
            return ctx.custom_tools
        ctx.custom_tools_loaded = True
        params: dict[str, Any] = {"organizationId": ctx.organization_id}
        if ctx.agent_id:
            params["agentId"] = ctx.agent_id
        try:
            res = await self._get_internal("/api/v1/internal/voice/agent-tools", params=params)
            tools = res.get("tools") if isinstance(res, dict) else None
            if isinstance(tools, list):
                ctx.custom_tools = [t for t in tools if isinstance(t, dict) and t.get("name")]
        except Exception as exc:
            logger.debug("Dynamic agent-tools fetch skipped: %s", exc)
        return ctx.custom_tools

    async def execute_custom_tool(
        self,
        ctx: VoiceCallContext,
        *,
        tool_name: str,
        arguments: dict[str, Any] | None = None,
    ) -> ToolExecutionResult:
        """Invoke a tenant-configured real-time external API tool via TalkNex API with verified caller identity."""
        channel = "WHATSAPP_VOICE" if ctx.channel == "WHATSAPP" else "PSTN_VOICE"
        payload = {
            "organizationId": ctx.organization_id,
            "agentId": ctx.agent_id,
            "toolName": tool_name,
            "arguments": arguments or {},
            "callerPhone": ctx.caller_number or "",
            "channel": channel,
        }
        try:
            res = await self._post_internal("/api/v1/internal/voice/tools/execute-custom", payload)
            ok = bool(res.get("ok", False))
            summary = str(res.get("summaryText") or res.get("message") or "").strip()
            ctx.tool_events.append(
                {
                    "tool": tool_name,
                    "custom": True,
                    "ok": ok,
                    "durationMs": res.get("durationMs", 0),
                }
            )
            return ToolExecutionResult(
                ok=ok,
                tool=tool_name,
                message=summary or ("Lookup completed." if ok else "Could not complete lookup right now."),
                data=res.get("data") if isinstance(res.get("data"), dict) else res,
            )
        except Exception as exc:
            logger.warning("execute_custom_tool(%s) failed: %s", tool_name, exc)
            return ToolExecutionResult(
                ok=False,
                tool=tool_name,
                message="I could not check that live record right now. Please try again in a moment.",
                data={"error": str(exc)},
            )

    async def lookup_knowledge(
        self, ctx: VoiceCallContext, *, query: str
    ) -> ToolExecutionResult:
        hits = await self.retriever.retrieve(
            organization_id=ctx.organization_id,
            agent_id=ctx.agent_id,
            query=query,
        )
        snippets = [h.content for h in hits]
        ctx.tool_events.append({"tool": "lookup_knowledge", "query": query, "hits": len(hits)})
        return ToolExecutionResult(
            ok=True,
            tool="lookup_knowledge",
            message="\n".join(snippets) if snippets else "No matching knowledge found.",
            data={"chunks": [h.model_dump() for h in hits]},
        )

    async def book_appointment(
        self,
        ctx: VoiceCallContext,
        *,
        customer_name: str,
        preferred_slot: str,
        notes: str = "",
    ) -> ToolExecutionResult:
        payload = {
            "callRecordId": ctx.call_record_id,
            "organizationId": ctx.organization_id,
            "agentId": ctx.agent_id,
            "campaignLeadId": ctx.campaign_lead_id,
            "customerName": customer_name,
            "phoneNumber": ctx.caller_number,
            "preferredSlot": preferred_slot,
            "notes": notes,
        }
        try:
            res = await self._post_internal(
                "/api/v1/internal/voice/tools/book-appointment", payload
            )
        except Exception as exc:
            logger.warning("book_appointment internal hook failed: %s", exc)
            if not self.settings.voice_sandbox_mode:
                return ToolExecutionResult(
                    ok=False,
                    tool="book_appointment",
                    message="Unable to confirm booking right now.",
                    data={"error": str(exc)},
                )
            res = {"sandboxBooked": True, "preferredSlot": preferred_slot}

        ctx.tool_events.append({"tool": "book_appointment", "preferredSlot": preferred_slot})
        return ToolExecutionResult(
            ok=True,
            tool="book_appointment",
            message=f"Appointment scheduled for {preferred_slot}.",
            data=res,
        )

    async def capture_qualified_lead(
        self,
        ctx: VoiceCallContext,
        *,
        customer_name: str,
        phone_number: str,
        phone_confirmed: bool = False,
        company_name: str = "",
        service_interest: str = "Custom Software",
        budget_range: str = "",
        timeline: str = "",
        preferred_slot: str = "",
        project_summary: str = "",
        lead_temperature: str = "HOT",
    ) -> ToolExecutionResult:
        """Persist a verified Sales/BDE inquiry ONLY after 10-digit validation and caller read-back confirmation."""
        normalized_phone = normalize_verified_phone(phone_number or ctx.caller_number)
        if not normalized_phone:
            return ToolExecutionResult(
                ok=False,
                tool="capture_qualified_lead",
                message=(
                    "The mobile number does not look like a complete 10-digit number yet. "
                    "Politely ask the caller for all 10 digits and read them back in 5+5 groups to confirm."
                ),
                data={"phoneValid": False},
            )
        if not phone_confirmed:
            five_plus_five = f"{normalized_phone[-10:-5]}, {normalized_phone[-5:]}"
            return ToolExecutionResult(
                ok=False,
                tool="capture_qualified_lead",
                message=(
                    f"Before saving, read the mobile number back to the caller as '{five_plus_five}' "
                    "and ask them to confirm yes or no."
                ),
                data={"needsConfirmation": True, "normalizedPhone": normalized_phone},
            )

        clean_name = (customer_name or "Prospect").strip()[:100]
        temp = (lead_temperature or "HOT").strip().upper()
        if temp not in ("HOT", "WARM", "COLD"):
            temp = "WARM"

        # Update active call context so final CallRecord carries the verified phone number
        ctx.caller_number = normalized_phone
        payload = {
            "callRecordId": ctx.call_record_id,
            "organizationId": ctx.organization_id,
            "agentId": ctx.agent_id,
            "campaignId": ctx.campaign_id,
            "campaignLeadId": ctx.campaign_lead_id,
            "customerName": clean_name,
            "phoneNumber": normalized_phone,
            "phoneConfirmed": True,
            "companyName": (company_name or "").strip()[:120],
            "serviceInterest": (service_interest or "Custom Software").strip()[:120],
            "budgetRange": (budget_range or "").strip()[:80],
            "timeline": (timeline or "").strip()[:80],
            "preferredSlot": (preferred_slot or "").strip()[:120],
            "projectSummary": (project_summary or "").strip()[:600],
            "leadTemperature": temp,
            "channel": ctx.channel,
        }
        try:
            res = await self._post_internal(
                "/api/v1/internal/voice/tools/capture-lead", payload
            )
        except Exception as exc:
            logger.warning("capture_qualified_lead internal hook failed: %s", exc)
            if not self.settings.voice_sandbox_mode:
                return ToolExecutionResult(
                    ok=False,
                    tool="capture_qualified_lead",
                    message="Could not save the inquiry right now, please note the caller details manually.",
                    data={"error": str(exc)},
                )
            res = {"sandboxSaved": True, "phoneNumber": normalized_phone}

        ctx.tool_events.append(
            {
                "tool": "capture_qualified_lead",
                "customerName": clean_name,
                "phoneNumber": normalized_phone,
                "serviceInterest": payload["serviceInterest"],
                "leadTemperature": temp,
            }
        )
        return ToolExecutionResult(
            ok=True,
            tool="capture_qualified_lead",
            message=(
                f"Verified inquiry saved for {clean_name} ({normalized_phone}). "
                "Our Senior Solutions Architect team has been alerted and will reach out on WhatsApp and call."
            ),
            data=res,
        )

    async def send_whatsapp_brochure(
        self,
        ctx: VoiceCallContext,
        *,
        phone_number: str | None = None,
        template_name: str = "brochure_followup",
        asset_type: str = "plan_brochure",
        caption: str | None = None,
    ) -> ToolExecutionResult:
        target = phone_number or ctx.caller_number
        clean_asset_type = (asset_type or "plan_brochure").strip()
        if clean_asset_type not in BRAND_ASSETS:
            clean_asset_type = "plan_brochure"
        clean_caption = caption.strip()[:500] if isinstance(caption, str) and caption.strip() else None
        resolved_assets = resolve_brand_assets(
            clean_asset_type,
            site_url=self.settings.public_site_url,
            custom_caption=clean_caption,
        )
        payload: dict[str, Any] = {
            "callRecordId": ctx.call_record_id,
            "organizationId": ctx.organization_id,
            "agentId": ctx.agent_id,
            "phoneNumber": target,
            "templateName": template_name,
            "assetType": clean_asset_type,
        }
        if clean_caption:
            payload["caption"] = clean_caption
        try:
            res = await self._post_internal(
                "/api/v1/internal/voice/tools/send-whatsapp-brochure", payload
            )
        except Exception as exc:
            logger.warning("send_whatsapp_brochure internal hook failed: %s", exc)
            if not self.settings.voice_sandbox_mode:
                return ToolExecutionResult(
                    ok=False,
                    tool="send_whatsapp_brochure",
                    message="Could not send WhatsApp brochure right now.",
                    data={"error": str(exc), "assetType": clean_asset_type},
                )
            res = {
                "sandboxQueued": True,
                "phoneNumber": target,
                "assetType": clean_asset_type,
                "assets": resolved_assets,
            }

        ctx.tool_events.append(
            {
                "tool": "send_whatsapp_brochure",
                "phoneNumber": target,
                "assetType": clean_asset_type,
            }
        )
        return ToolExecutionResult(
            ok=True,
            tool="send_whatsapp_brochure",
            message=f"WhatsApp {clean_asset_type.replace('_', ' ')} has been dispatched.",
            data=res,
        )

    async def transfer_to_human(
        self,
        ctx: VoiceCallContext,
        *,
        reason: str = "Caller requested human representative",
        target_phone: str | None = None,
    ) -> ToolExecutionResult:
        """Transfer active call to a human agent obeying Meta's strict no-PSTN-bridge policy.

        - PSTN_SIP: Executes LiveKit TransferSIPParticipant (Tata SIP REFER) to target phone.
        - WHATSAPP / WEB_WEBRTC: Never bridges onto PSTN; routes via in-browser WebRTC to /app/inbox.
        """
        if ctx.channel == "PSTN_SIP":
            destination = (target_phone or ctx.transfer_phone_number or "").strip()
            if not destination:
                return ToolExecutionResult(
                    ok=False,
                    tool="transfer_to_human",
                    message="No transfer phone number configured for SIP REFER.",
                    data={"channel": ctx.channel, "transferMode": "SIP_REFER"},
                )

            transfer_uri = _format_sip_refer_uri(destination, ctx.sip_host)
            sip_result: dict[str, Any]
            if self.settings.voice_sandbox_mode and isinstance(
                self.sip_client, DefaultLiveKitSIPClient
            ):
                sip_result = {"sandboxRefer": True, "transferTo": transfer_uri}
            else:
                sip_result = await self.sip_client.transfer_sip_participant(
                    room_name=ctx.room_name,
                    participant_identity=ctx.participant_identity,
                    transfer_to=transfer_uri,
                    play_dialtone=True,
                )

            sip_refer_executed = bool(
                self.sip_client is not None and not self.settings.voice_sandbox_mode
            )
            notify_payload = {
                "callRecordId": ctx.call_record_id,
                "organizationId": ctx.organization_id,
                "roomName": ctx.room_name,
                "channel": "PSTN_SIP",
                "transferMode": "SIP_REFER",
                "targetPhone": destination,
                "reason": reason,
                "sipReferExecuted": sip_refer_executed,
            }
            try:
                api_res = await self._post_internal(
                    "/api/v1/internal/voice/tools/transfer-human", notify_payload
                )
            except Exception as exc:
                logger.warning("PSTN transfer audit callback failed: %s", exc)
                api_res = {"notified": False}

            ctx.tool_events.append(
                {
                    "tool": "transfer_to_human",
                    "channel": "PSTN_SIP",
                    "transferMode": "SIP_REFER",
                    "transferTo": transfer_uri,
                }
            )
            return ToolExecutionResult(
                ok=True,
                tool="transfer_to_human",
                message=f"Transferred PSTN call via SIP REFER to {destination}.",
                data={
                    "channel": "PSTN_SIP",
                    "transferMode": "SIP_REFER",
                    "sip": sip_result,
                    "api": api_res,
                },
            )

        # WHATSAPP or WEB_WEBRTC: Strict Meta policy compliance — NEVER call TransferSIPParticipant / PSTN
        webrtc_payload = {
            "callRecordId": ctx.call_record_id,
            "organizationId": ctx.organization_id,
            "roomName": ctx.room_name,
            "channel": ctx.channel,
            "transferMode": "WEBRTC_INBOX",
            "reason": reason,
        }
        try:
            api_res = await self._post_internal(
                "/api/v1/internal/voice/tools/transfer-human", webrtc_payload
            )
        except Exception as exc:
            logger.warning("WebRTC inbox transfer hook failed: %s", exc)
            if not self.settings.voice_sandbox_mode:
                return ToolExecutionResult(
                    ok=False,
                    tool="transfer_to_human",
                    message="Unable to ring portal inbox agent right now.",
                    data={"channel": ctx.channel, "transferMode": "WEBRTC_INBOX", "error": str(exc)},
                )
            api_res = {"sandboxInboxRing": True, "inboxRoute": "/app/inbox"}

        ctx.tool_events.append(
            {
                "tool": "transfer_to_human",
                "channel": ctx.channel,
                "transferMode": "WEBRTC_INBOX",
            }
        )
        return ToolExecutionResult(
            ok=True,
            tool="transfer_to_human",
            message="Connecting you to a live advisor inside the EmperorNexus WebRTC Inbox.",
            data={
                "channel": ctx.channel,
                "transferMode": "WEBRTC_INBOX",
                "api": api_res,
            },
        )

    async def schedule_callback(
        self,
        ctx: VoiceCallContext,
        *,
        delay_minutes: int | float | None = None,
        callback_time_text: str | None = None,
        reason: str = "Caller busy — requested callback later",
        customer_name: str | None = None,
        phone_number: str | None = None,
    ) -> ToolExecutionResult:
        """Persist a scheduled IST callback, trigger webhook/delayed redial, and mark call for graceful hang-up."""
        target_ist, label_ist, computed_delay_mins = compute_ist_callback_time(
            delay_minutes=delay_minutes,
            callback_time_text=callback_time_text,
        )
        normalized_phone = normalize_verified_phone(phone_number) or normalize_verified_phone(
            ctx.caller_number
        )
        clean_reason = (reason or "Caller requested callback later").strip()[:300]
        payload = {
            "callRecordId": ctx.call_record_id,
            "organizationId": ctx.organization_id,
            "agentId": ctx.agent_id,
            "campaignId": ctx.campaign_id,
            "campaignLeadId": ctx.campaign_lead_id,
            "customerName": (customer_name or "").strip()[:100] or None,
            "phoneNumber": normalized_phone or ctx.caller_number or None,
            "scheduledForIso": target_ist.isoformat(),
            "scheduledLabelIst": label_ist,
            "delayMinutes": computed_delay_mins,
            "reason": clean_reason,
            "channel": ctx.channel,
        }
        try:
            api_res = await self._post_internal(
                "/api/v1/internal/voice/tools/schedule-callback", payload
            )
        except Exception as exc:
            logger.warning("schedule_callback internal hook failed: %s", exc)
            api_res = {"scheduledLocally": True, "error": str(exc)}

        ctx.should_end_call = True
        ctx.ended_reason = "CALLBACK_SCHEDULED"
        ctx.callback_scheduled_at_ist = label_ist
        ctx.callback_summary = clean_reason
        ctx.tool_events.append(
            {
                "tool": "schedule_callback",
                "scheduledForIso": target_ist.isoformat(),
                "scheduledLabelIst": label_ist,
                "delayMinutes": computed_delay_mins,
                "reason": clean_reason,
            }
        )
        return ToolExecutionResult(
            ok=True,
            tool="schedule_callback",
            message=f"Callback scheduled for {label_ist}.",
            data={
                "scheduledForIso": target_ist.isoformat(),
                "scheduledLabelIst": label_ist,
                "delayMinutes": computed_delay_mins,
                "endedReason": "CALLBACK_SCHEDULED",
                "api": api_res,
            },
        )

    async def end_call(
        self, ctx: VoiceCallContext, *, reason: str = "COMPLETED"
    ) -> ToolExecutionResult:
        clean_reason = (reason or "COMPLETED").strip().upper()[:64]
        ctx.should_end_call = True
        ctx.ended_reason = clean_reason
        ctx.tool_events.append({"tool": "end_call", "reason": clean_reason})
        return ToolExecutionResult(
            ok=True,
            tool="end_call",
            message="",
            data={"endedReason": clean_reason},
        )

    def tool_schemas(self, ctx: VoiceCallContext | None = None) -> list[dict[str, Any]]:
        """OpenAI/Groq-compatible function schemas for LLM tool calling (built-in + dynamic tenant API tools)."""
        schemas: list[dict[str, Any]] = [
            {
                "type": "function",
                "function": {
                    "name": "lookup_knowledge",
                    "description": "Search the client knowledge base for pricing, specs, policies, or FAQs.",
                    "parameters": {
                        "type": "object",
                        "properties": {"query": {"type": "string"}},
                        "required": ["query"],
                    },
                },
            },
            {
                "type": "function",
                "function": {
                    "name": "book_appointment",
                    "description": "Book a site visit, product demo, or consultation slot.",
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "customer_name": {"type": "string"},
                            "preferred_slot": {"type": "string"},
                            "notes": {"type": "string"},
                        },
                        "required": ["customer_name", "preferred_slot"],
                    },
                },
            },
            {
                "type": "function",
                "function": {
                    "name": "capture_qualified_lead",
                    "description": (
                        "Save a verified sales inquiry and book discovery callback ONLY AFTER reading the "
                        "caller's 10-digit mobile number back in 5+5 rhythm and receiving their confirmation."
                    ),
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "customer_name": {"type": "string"},
                            "phone_number": {"type": "string"},
                            "phone_confirmed": {"type": "boolean"},
                            "company_name": {"type": "string"},
                            "service_interest": {"type": "string"},
                            "budget_range": {"type": "string"},
                            "timeline": {"type": "string"},
                            "preferred_slot": {"type": "string"},
                            "project_summary": {"type": "string"},
                            "lead_temperature": {"type": "string", "enum": ["HOT", "WARM", "COLD"]},
                        },
                        "required": ["customer_name", "phone_number", "phone_confirmed", "service_interest"],
                    },
                },
            },
            {
                "type": "function",
                "function": {
                    "name": "send_whatsapp_brochure",
                    "description": (
                        "Send EmperorNexus plan brochure, product feature visuals, or visual setup guides "
                        "to the caller on WhatsApp."
                    ),
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "phone_number": {"type": "string"},
                            "template_name": {"type": "string"},
                            "asset_type": {
                                "type": "string",
                                "enum": list(BRAND_ASSET_ENUM),
                                "description": (
                                    "Which branded WhatsApp asset to send: pricing plan brochure, "
                                    "specific product feature card, or visual setup guide."
                                ),
                            },
                            "caption": {
                                "type": "string",
                                "description": "Optional WhatsApp caption accompanying the shared asset.",
                            },
                        },
                    },
                },
            },
            {
                "type": "function",
                "function": {
                    "name": "transfer_to_human",
                    "description": "Transfer the live call to a human sales or support representative.",
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "reason": {"type": "string"},
                            "target_phone": {"type": "string"},
                        },
                        "required": ["reason"],
                    },
                },
            },
            {
                "type": "function",
                "function": {
                    "name": "schedule_callback",
                    "description": (
                        "Schedule a follow-up callback and gracefully hang up when the caller says they are busy, "
                        "driving, in a meeting, not a good time, or asks to call back after X hours/minutes or at a later time."
                    ),
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "delay_minutes": {
                                "type": "number",
                                "description": "Relative minutes from now (e.g. 120 for 'after 2 hours', 30 for 'half an hour').",
                            },
                            "callback_time_text": {
                                "type": "string",
                                "description": "Caller's requested time phrase (e.g. 'after 2 hours', 'tomorrow 4 PM', 'evening 6 PM').",
                            },
                            "reason": {"type": "string"},
                            "customer_name": {"type": "string"},
                            "phone_number": {"type": "string"},
                        },
                        "required": ["reason"],
                    },
                },
            },
            {
                "type": "function",
                "function": {
                    "name": "end_call",
                    "description": (
                        "Gracefully hang up the live voice call once the caller says goodbye, asks to hang up/cut the call, "
                        "says not interested or wrong number, or the conversation is complete. Always speak 1 warm closing sentence."
                    ),
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "reason": {
                                "type": "string",
                                "enum": [
                                    "CALLER_GOODBYE",
                                    "NOT_INTERESTED",
                                    "WRONG_NUMBER",
                                    "COMPLETED",
                                ],
                            }
                        },
                    },
                },
            },
        ]
        if ctx is not None and ctx.custom_tools:
            existing_names = {s["function"]["name"] for s in schemas}
            for custom in ctx.custom_tools:
                cname = str(custom.get("name") or "").strip()
                if not cname or cname in existing_names:
                    continue
                params_schema = custom.get("parametersSchema")
                if not isinstance(params_schema, dict) or not params_schema:
                    params_schema = {"type": "object", "properties": {}}
                schemas.append(
                    {
                        "type": "function",
                        "function": {
                            "name": cname,
                            "description": str(
                                custom.get("description") or f"Run live lookup {cname}"
                            )[:400],
                            "parameters": params_schema,
                        },
                    }
                )
                existing_names.add(cname)
        return schemas
