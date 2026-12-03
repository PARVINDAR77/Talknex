from __future__ import annotations

import json
import logging
import re
from collections.abc import Sequence
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.adapters.base import BaseLLMAdapter, LLMMessage
from app.adapters.circuit_breaker import FailoverRouter

logger = logging.getLogger("talknex.qualification")

LanguageCode = Literal["hi", "hinglish", "gu", "en"]
LeadTemperature = Literal["HOT", "WARM", "COLD"]


class LeadQualificationResult(BaseModel):
    temperature: LeadTemperature
    score: int = Field(ge=0, le=100)
    budget: str | None = None
    authority: str | None = None
    need: str | None = None
    timeline: str | None = None
    language_detected: LanguageCode
    summary: str = Field(min_length=5)
    next_action: str = Field(min_length=3)

    def to_internal_payload(self) -> dict[str, Any]:
        """Serialize to camelCase payload expected by NestJS VoiceEngineCallCompletedDto."""
        return {
            "temperature": self.temperature,
            "score": self.score,
            "budget": self.budget,
            "authority": self.authority,
            "need": self.need,
            "timeline": self.timeline,
            "languageDetected": self.language_detected,
            "summary": self.summary,
            "nextAction": self.next_action,
            "extractedData": {
                "budget": self.budget,
                "authority": self.authority,
                "need": self.need,
                "timeline": self.timeline,
                "languageDetected": self.language_detected,
            },
        }


_GUJARATI_SCRIPT_RE = re.compile(r"[\u0A80-\u0AFF]")
_DEVANAGARI_SCRIPT_RE = re.compile(r"[\u0900-\u097F]")

_GUJARATI_LATIN_MARKERS = {
    "chhe",
    "che",
    "tamaro",
    "tamaru",
    "mane",
    "ketla",
    "ketli",
    "karvu",
    "karvi",
    "aavje",
    "aavjo",
    "joiye",
    "nathi",
    "kem",
    "majama",
    "kale",
    "aaje",
    "shu",
    "bhav",
}

_HINGLISH_MARKERS = {
    "mujhe",
    "chahiye",
    "kitna",
    "kitni",
    "kal",
    "aaj",
    "baje",
    "haan",
    "hanji",
    "nahi",
    "nhi",
    "kya",
    "hai",
    "hain",
    "karna",
    "karni",
    "karo",
    "batao",
    "bataiye",
    "dekhenge",
    "thik",
    "theek",
    "mera",
    "meri",
    "humara",
    "apna",
    "bhej",
    "bhejo",
    "bhai",
    "sirji",
    "abhi",
    "baad",
    "mat",
    "liye",
    "wala",
    "wali",
}

_BUDGET_RE = re.compile(
    r"(?:₹|rs\.?|inr)?\s*\d+(?:[.,]\d+)?\s*(?:cr|crore|crores|lakh|lakhs|lac|lacs|k|thousand|करोड़|लाख|કરોડ|લાખ)",
    re.IGNORECASE,
)


def detect_transcript_language(text: str) -> LanguageCode:
    if _GUJARATI_SCRIPT_RE.search(text):
        return "gu"
    words = set(re.findall(r"[a-zA-Z]+", text.lower()))
    if words & _GUJARATI_LATIN_MARKERS:
        return "gu"

    has_devanagari = bool(_DEVANAGARI_SCRIPT_RE.search(text))
    hinglish_hits = len(words & _HINGLISH_MARKERS)

    if has_devanagari:
        # Pure Devanagari (few or zero English words) -> 'hi'; heavy Latin code-mix -> 'hinglish'
        ascii_words = [w for w in re.findall(r"[a-zA-Z]+", text) if len(w) > 2]
        if hinglish_hits >= 2 or len(ascii_words) >= 5:
            return "hinglish"
        return "hi"

    if hinglish_hits >= 2:
        return "hinglish"
    return "en"


def _normalize_turns_text(
    transcript_turns: Sequence[dict[str, Any]] | str,
) -> tuple[str, str, bool]:
    if isinstance(transcript_turns, str):
        cleaned = transcript_turns.strip()
        return cleaned, cleaned, bool(cleaned)
    full_lines: list[str] = []
    user_lines: list[str] = []
    for turn in transcript_turns:
        speaker = str(turn.get("speaker", "USER")).upper()
        text = str(turn.get("text", "")).strip()
        if not text:
            continue
        full_lines.append(f"{speaker}: {text}")
        if speaker == "USER":
            user_lines.append(text)
    return "\n".join(full_lines), " ".join(user_lines), len(user_lines) > 0


def _no_customer_response_result(full_text: str) -> LeadQualificationResult:
    lang = detect_transcript_language(full_text) if full_text else "en"
    return LeadQualificationResult(
        temperature="COLD",
        score=10,
        language_detected=lang,
        summary="No customer response recorded; call ended without caller speech.",
        next_action="Schedule missed-call WhatsApp template or retry in next TRAI window.",
    )


def heuristic_qualify_transcript(
    transcript_turns: Sequence[dict[str, Any]] | str,
) -> LeadQualificationResult:
    full_text, user_text, has_user_turns = _normalize_turns_text(transcript_turns)
    if not has_user_turns:
        return _no_customer_response_result(full_text)
    lang = detect_transcript_language(user_text)
    lower = user_text.lower()

    # Negative / cold / opt-out cues across EN / HI / Hinglish / GU
    cold_cues = (
        "not interested",
        "no need",
        "wrong number",
        "stop calling",
        "do not call",
        "remove my number",
        "nahi chahiye",
        "interest nahi",
        "call mat karo",
        "mat call",
        "रुचि नहीं",
        "नहीं चाहिए",
        "कॉल मत",
        "गलत नंबर",
        "રસ નથી",
        "નથી જોઈતું",
        "ફોન ન કરશો",
        "ખોટો નંબર",
        "nathi joitu",
        "ras nathi",
        "call na karsho",
    )
    is_cold = any(cue in lower for cue in cold_cues)

    # Budget extraction
    budget_match = _BUDGET_RE.search(user_text) or _BUDGET_RE.search(full_text)
    budget = budget_match.group(0).strip() if budget_match else None

    # Timeline extraction
    timeline: str | None = None
    if any(k in lower for k in ("today", "aaj", "आज", "આજે", "aaje")):
        timeline = "Today"
    elif any(k in lower for k in ("tomorrow", "kal", "कल", "કાલે", "kale")):
        timeline = "Tomorrow"
    elif any(
        k in lower
        for k in ("this week", "weekend", "saturday", "sunday", "इस हफ्ते", "शनिवार", "રવિવારે", "આ અઠવાડિયે")
    ):
        timeline = "This week / weekend"
    elif any(k in lower for k in ("this month", "next month", "अगले महीने", "આ મહિને")):
        timeline = "Within 30 days"
    elif any(k in lower for k in ("next year", "later", "baad mein", "बाद में", "પછી")):
        timeline = "3-6+ months"

    # Authority extraction
    authority: str | None = None
    if any(
        k in lower
        for k in (
            "i am the owner",
            "myself",
            "i decide",
            "decision maker",
            "ceo",
            "founder",
            "director",
            "khud",
            "खुद",
            "मैं ही",
            "હું પોતે",
            "મારે જ",
        )
    ):
        authority = "Primary Decision Maker"
    elif any(k in lower for k in ("family", "wife", "husband", "partner", "team", "पत्नी", "परिवार", "પપ્પા", "પરિવાર")):
        authority = "Joint Decision with Family/Team"

    # Need extraction
    need: str | None = None
    need_patterns = [
        (r"\b2\s*bhk\b", "2 BHK Residential Unit"),
        (r"\b3\s*bhk\b", "3 BHK Residential Unit"),
        (r"\b4\s*bhk\b|villa|penthouse", "4 BHK / Luxury Residence"),
        (r"site\s*visit|साइट\s*विज़िट|સાઇટ\s*વિઝિટ|મૂલાકાત", "Property Site Visit"),
        (r"demo|डेमो|ડેમો|trial", "Product Demo & Evaluation"),
        (r"appointment|slot|बुक|બુકिंग|स्लॉट", "Scheduled Consultation"),
        (r"pricing|price|quote|rate|कीमत|कિંમત|ભાડું|भाव", "Pricing & Proposal"),
    ]
    for pat, label in need_patterns:
        if re.search(pat, lower, re.IGNORECASE):
            need = label
            break

    # Intent / booking cues
    hot_cues = (
        "book",
        "confirm",
        "schedule",
        "site visit",
        "send brochure",
        "whatsapp",
        "ready to",
        "proceed",
        "बुक",
        "कन्फर्म",
        "विज़िट",
        "भेज दीजिए",
        "બુક",
        "મોકલો",
        "વિઝિટ",
        "કન્ફર્મ",
        "final",
    )
    warm_cues = (
        "details",
        "information",
        "price",
        "brochure",
        "interested",
        "tell me",
        "जानकारी",
        "बताइए",
        "कीमत",
        "માહિતી",
        "કિંમત",
        "જણાવો",
        "batao",
        "soch",
    )

    score = 35
    if is_cold:
        score = 15
    else:
        if any(c in lower for c in hot_cues):
            score += 32
        elif any(c in lower for c in warm_cues):
            score += 18
        if budget:
            score += 15
        if timeline in ("Today", "Tomorrow", "This week / weekend"):
            score += 15
        elif timeline:
            score += 6
        if authority == "Primary Decision Maker":
            score += 8
        if need:
            score += 6

    score = max(0, min(100, score))
    if is_cold or score < 40:
        temperature: LeadTemperature = "COLD"
    elif score >= 75:
        temperature = "HOT"
    else:
        temperature = "WARM"

    if temperature == "HOT":
        summary = (
            f"High-intent {lang.upper()} lead expressing concrete interest"
            + (f" in {need}" if need else "")
            + (f" with budget {budget}" if budget else "")
            + (f" and timeline {timeline}" if timeline else "")
            + "."
        )
        next_action = "Confirm scheduled slot via WhatsApp and assign senior closer immediately."
    elif temperature == "WARM":
        summary = (
            f"Engaged {lang.upper()} prospect inquiring about offerings"
            + (f" ({need})" if need else "")
            + (f"; budget noted as {budget}" if budget else "")
            + "."
        )
        next_action = "Send WhatsApp brochure and schedule follow-up call within 24 hours."
    else:
        summary = f"Low-intent or opted-out {lang.upper()} contact with no immediate buying requirement."
        next_action = "Mark lead as closed/nurture and suppress immediate outbound retries."

    return LeadQualificationResult(
        temperature=temperature,
        score=score,
        budget=budget,
        authority=authority,
        need=need,
        timeline=timeline,
        language_detected=lang,
        summary=summary,
        next_action=next_action,
    )


class LeadQualificationScorer:
    """Extracts strict BANT + HOT/WARM/COLD LeadQualificationResult from call transcripts."""

    def __init__(
        self,
        llm_router: FailoverRouter[BaseLLMAdapter] | None = None,
        *,
        sandbox_mode: bool = True,
    ) -> None:
        self.llm_router = llm_router
        self.sandbox_mode = sandbox_mode

    async def qualify(
        self,
        transcript_turns: Sequence[dict[str, Any]] | str,
    ) -> LeadQualificationResult:
        full_text, _, has_user_turns = _normalize_turns_text(transcript_turns)
        if not full_text or not has_user_turns:
            return _no_customer_response_result(full_text)

        if self.llm_router is not None and not self.sandbox_mode:
            prompt = (
                "Analyze this multilingual Indian sales call transcript (Hindi, Hinglish, Gujarati, or English) "
                "and return ONLY valid JSON matching keys: "
                "temperature (HOT|WARM|COLD), score (integer 0-100), budget (string|null), "
                "authority (string|null), need (string|null), timeline (string|null), "
                "language_detected (hi|hinglish|gu|en), summary (string), next_action (string)."
            )
            messages = [
                LLMMessage(role="system", content=prompt),
                LLMMessage(role="user", content=full_text),
            ]
            try:
                raw_json, _ = await self.llm_router.execute(
                    lambda adapter: adapter.complete_json(messages, temperature=0.1, max_tokens=500)
                )
                cleaned = raw_json.strip()
                if cleaned.startswith("```"):
                    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", cleaned, flags=re.DOTALL)
                parsed = json.loads(cleaned)
                return LeadQualificationResult.model_validate(parsed)
            except Exception as exc:
                logger.warning(
                    "LLM lead qualification extraction failed, using multilingual heuristic fallback: %s",
                    exc,
                )

        return heuristic_qualify_transcript(transcript_turns)
