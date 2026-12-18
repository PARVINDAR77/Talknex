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
    customer_name: str | None = None
    company: str | None = None
    email: str | None = None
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
                "customerName": self.customer_name,
                "company": self.company,
                "email": self.email,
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

_EMAIL_RE = re.compile(r"\b([\w.+-]+@[\w-]+\.[\w.-]+[a-zA-Z])\b")

_IGNORED_AGENT_ENTITIES = {
    "riya",
    "emperornexus",
    "emperor nexus",
    "emperornexus ai",
    "emperornexus ai agent",
    "emperornexus assistant",
    "talknex",
    "talknex ai",
    "talknex ai agent",
    "talknex assistant",
    "emperor",
    "emperor smart solutions",
    "assistant",
    "ai assistant",
    "bot",
    "caller",
    "customer",
    "prospect",
}

_NAME_NON_ENTITY_TOKENS = {
    "the", "a", "an", "not", "very", "so", "just", "here", "there", "busy", "driving",
    "looking", "calling", "interested", "speaking", "fine", "good", "okay", "ok", "ready",
    "owner", "founder", "ceo", "director", "manager", "from", "in", "at", "on", "to", "for",
    "with", "about", "regarding", "my", "our", "your", "back", "after", "later", "tomorrow",
    "today", "now", "abhi", "khud", "vyast", "nahi", "nhi", "ek", "kuch", "sir", "maam",
    "madam", "bhai", "ji", "haan", "yes", "no", "is", "are", "was", "were", "too", "that",
    "this", "it", "we", "they", "you", "me", "i", "aur", "and", "or", "but", "because",
    "खुद", "अभी", "व्यस्त", "नहीं", "हाँ", "जी", "અત્યારે", "પોતે", "નથી",
}

_NAME_STOP_WORDS = {
    "from", "and", "aur", "hai", "hoon", "hun", "hu", "huu", "chhe", "che", "bol", "speaking",
    "calling", "here", "my", "mera", "meri", "company", "business", "email", "mail", "phone",
    "number", "budget", "need", "want", "looking", "interested", "se", "at", "in", "for",
    "है", "हूँ", "बोल", "कंपनी", "છે", "બોલું", "છું", "કંપની",
}

_COMPANY_STOP_WORDS = {
    "and", "aur", "we", "i", "my", "mera", "meri", "mujhe", "need", "want", "looking",
    "calling", "about", "for", "to", "hai", "hoon", "hu", "chhe", "che", "se", "email",
    "mail", "phone", "number", "budget", "interested", "speaking", "here", "actually",
    "है", "हूँ", "से", "છે", "થી", "અને", "और",
}

_COMPANY_GENERIC_REJECT = {
    "your", "the", "a", "an", "this", "that", "here", "there", "today", "tomorrow", "yesterday",
    "next", "last", "home", "office", "phone", "whatsapp", "google", "website", "internet",
    "india", "mumbai", "delhi", "ahmedabad", "surat", "pune", "bangalore", "bengaluru",
    "hyderabad", "chennai", "kolkata", "jaipur", "gujarat", "maharashtra",
}

_NAME_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"\bmy\s+name\s+is\s+([A-Za-z\u0900-\u097F\u0A80-\u0AFF][A-Za-z\u0900-\u097F\u0A80-\u0AFF'\-.\s]{1,40})", re.IGNORECASE),
    re.compile(r"\bthis\s+is\s+([A-Za-z\u0900-\u097F\u0A80-\u0AFF][A-Za-z\u0900-\u097F\u0A80-\u0AFF'\-.\s]{1,40})", re.IGNORECASE),
    re.compile(r"\bmera\s+naam\s+([A-Za-z\u0900-\u097F\u0A80-\u0AFF][A-Za-z\u0900-\u097F\u0A80-\u0AFF'\-.\s]{1,40})", re.IGNORECASE),
    re.compile(r"\b(?:main|mai|mein)\s+([A-Za-z\u0900-\u097F\u0A80-\u0AFF][A-Za-z\u0900-\u097F\u0A80-\u0AFF'\-.\s]{1,35}?)\s+bol\s+rah[ai]\b", re.IGNORECASE),
    re.compile(r"मेरा\s+नाम\s+([\u0900-\u097FA-Za-z][\u0900-\u097FA-Za-z\s]{1,40})"),
    re.compile(r"मैं\s+([\u0900-\u097FA-Za-z][\u0900-\u097FA-Za-z\s]{1,35}?)\s+बोल\s+रह[ाी]"),
    re.compile(r"મારું\s+નામ\s+([\u0A80-\u0AFFA-Za-z][\u0A80-\u0AFFA-Za-z\s]{1,40})"),
    re.compile(r"હું\s+([\u0A80-\u0AFFA-Za-z][\u0A80-\u0AFFA-Za-z\s]{1,35}?)\s+બોલું"),
)

_COMPANY_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(
        r"\b(?:company\s+name\s+is|company\s+ka\s+naam|company\s+is|business\s+name\s+is|business\s+is|firm\s+is|company)\s*[:\-]?\s*([A-Za-z0-9\u0900-\u097F\u0A80-\u0AFF][A-Za-z0-9\u0900-\u097F\u0A80-\u0AFF&.\-\s]{1,50})",
        re.IGNORECASE,
    ),
    re.compile(
        r"\bcalling\s+from\s+([A-Za-z0-9\u0900-\u097F\u0A80-\u0AFF][A-Za-z0-9\u0900-\u097F\u0A80-\u0AFF&.\-\s]{1,50})",
        re.IGNORECASE,
    ),
    re.compile(
        r"\bfrom\s+([A-Za-z0-9\u0900-\u097F\u0A80-\u0AFF][A-Za-z0-9\u0900-\u097F\u0A80-\u0AFF&.\-\s]{1,50})",
        re.IGNORECASE,
    ),
    re.compile(
        r"([A-Za-z0-9][A-Za-z0-9&.\-]{1,25}(?:\s+[A-Za-z0-9&.\-]{1,25}){0,3})\s+(?:company\s+se|se\s+bol\s+rah[ai]|se\s+call\s+kar)\b",
        re.IGNORECASE,
    ),
)


def _is_ignored_agent_entity(val: str | None) -> bool:
    if not val:
        return True
    norm = re.sub(r"\s+", " ", val.strip().lower())
    if not norm or norm in _IGNORED_AGENT_ENTITIES:
        return True
    if (
        "emperor smart solutions" in norm
        or "emperornexus" in norm
        or "emperor nexus" in norm
        or "talknex" in norm
    ):
        return True
    return False


def _clean_extracted_name(raw: str) -> str | None:
    # Stop at punctuation first
    seg = re.split(r"[,.;!?।\n]", raw, maxsplit=1)[0].strip()
    tokens: list[str] = []
    for tok in seg.split():
        clean_tok = tok.strip(".,!?।\"'()[]{}:;")
        if not clean_tok:
            continue
        low = clean_tok.lower()
        if low in _NAME_STOP_WORDS:
            break
        if len(tokens) == 0 and low in _NAME_NON_ENTITY_TOKENS:
            return None
        if low in _NAME_NON_ENTITY_TOKENS:
            break
        if any(ch.isdigit() for ch in clean_tok) or "@" in clean_tok:
            break
        tokens.append(clean_tok)
        if len(tokens) >= 3:
            break
    if not tokens:
        return None
    candidate = " ".join(tokens).strip()
    if len(candidate) < 2 or _is_ignored_agent_entity(candidate):
        return None
    # Title-case pure lowercase ASCII names ("rahul mehta" -> "Rahul Mehta")
    if candidate.isascii() and candidate == candidate.lower():
        candidate = " ".join(p.capitalize() for p in candidate.split())
    return candidate


def _clean_extracted_company(raw: str) -> str | None:
    seg = re.split(r"[,.;!?।\n]", raw, maxsplit=1)[0].strip()
    tokens: list[str] = []
    for tok in seg.split():
        clean_tok = tok.strip(".,!?।\"'()[]{}:;")
        if not clean_tok:
            continue
        low = clean_tok.lower()
        if low in _COMPANY_STOP_WORDS:
            break
        if len(tokens) == 0 and (low in _COMPANY_GENERIC_REJECT or low.isdigit()):
            return None
        if "@" in clean_tok:
            break
        tokens.append(clean_tok)
        if len(tokens) >= 5:
            break
    while tokens and tokens[-1].lower() in {"hai", "ka", "ki", "ke", "is", "name", "naam", "se"}:
        tokens.pop()
    if not tokens:
        return None
    candidate = " ".join(tokens).strip()
    if len(candidate) < 2 or candidate.lower() in _COMPANY_GENERIC_REJECT or _is_ignored_agent_entity(candidate):
        return None
    return candidate


def _extract_caller_contact_details(
    user_text: str,
) -> tuple[str | None, str | None, str | None]:
    """Extract customer_name, company, and email strictly from caller (USER) utterances."""
    if not user_text.strip():
        return None, None, None

    email_match = _EMAIL_RE.search(user_text)
    email: str | None = None
    if email_match:
        cand_email = email_match.group(1).strip().rstrip(".").lower()
        if not any(
            cand_email.endswith(dom)
            for dom in ("@emperornexus.com", "@emperorsmartsolutions.com", "@talknex.com")
        ):
            email = cand_email

    customer_name: str | None = None
    for pat in _NAME_PATTERNS:
        for m in pat.finditer(user_text):
            cleaned = _clean_extracted_name(m.group(1))
            if cleaned:
                customer_name = cleaned
                break
        if customer_name:
            break

    company: str | None = None
    for pat in _COMPANY_PATTERNS:
        for m in pat.finditer(user_text):
            cleaned = _clean_extracted_company(m.group(1))
            if cleaned and (not customer_name or cleaned.lower() != customer_name.lower()):
                company = cleaned
                break
        if company:
            break

    return customer_name, company, email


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

    # Caller identity details (strictly from USER turns only — never agent self-intro)
    customer_name, company, email = _extract_caller_contact_details(user_text)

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
        customer_name=customer_name,
        company=company,
        email=email,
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
                "temperature (HOT|WARM|COLD), score (integer 0-100), "
                "customer_name (string|null — ONLY if explicitly mentioned by the USER caller, NEVER the AI agent's name, otherwise null), "
                "company (string|null — ONLY if explicitly mentioned by the USER caller, NEVER the AI agent's company, otherwise null), "
                "email (string|null — ONLY if explicitly mentioned by the USER caller, otherwise null), "
                "budget (string|null), authority (string|null), need (string|null), timeline (string|null), "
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
                if isinstance(parsed, dict):
                    for key in ("customer_name", "company"):
                        val = parsed.get(key)
                        if not isinstance(val, str) or not val.strip() or _is_ignored_agent_entity(val):
                            parsed[key] = None
                        else:
                            parsed[key] = val.strip()
                    email_val = parsed.get("email")
                    if not isinstance(email_val, str) or not _EMAIL_RE.search(email_val):
                        parsed["email"] = None
                    else:
                        parsed["email"] = email_val.strip().lower()
                return LeadQualificationResult.model_validate(parsed)
            except Exception as exc:
                logger.warning(
                    "LLM lead qualification extraction failed, using multilingual heuristic fallback: %s",
                    exc,
                )

        return heuristic_qualify_transcript(transcript_turns)
