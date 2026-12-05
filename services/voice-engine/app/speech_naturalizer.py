from __future__ import annotations

import re
from dataclasses import dataclass

_DEVANAGARI_RE = re.compile(r"[\u0900-\u097F]")
_GUJARATI_RE = re.compile(r"[\u0A80-\u0AFF]")
_LATIN_WORD_RE = re.compile(r"[A-Za-z]+")

_ROMAN_HINDI_CUES = {
    "kya",
    "hai",
    "hain",
    "kitna",
    "kitni",
    "kitne",
    "kaise",
    "kab",
    "kahan",
    "mujhe",
    "mera",
    "meri",
    "aap",
    "aapka",
    "aapki",
    "bataiye",
    "batao",
    "batana",
    "chahiye",
    "chahta",
    "chahti",
    "karna",
    "kar",
    "dijiye",
    "kijiye",
    "theek",
    "thik",
    "achha",
    "accha",
    "haan",
    "haanji",
    "nahi",
    "nahin",
    "ji",
    "bilkul",
    "par",
    "mein",
    "me",
    "aur",
    "ya",
    "kal",
    "aaj",
    "baje",
    "rupaye",
    "lakh",
    "crore",
    "shuru",
    "milega",
    "hoga",
    "sakta",
    "sakti",
    "chalu",
}

_ROMAN_GUJARATI_CUES = {
    "kem",
    "cho",
    "chho",
    "ketlu",
    "ketla",
    "ketli",
    "mane",
    "tamare",
    "tamne",
    "tamaru",
    "maru",
    "che",
    "chhe",
    "shu",
    "su",
    "kyare",
    "kya",
    "batavo",
    "joi",
    "joiye",
    "karvu",
    "karvi",
    "aavse",
    "malse",
    "saras",
    "barabar",
    "bhai",
    "ben",
    "vage",
    "savare",
    "sanje",
}

_PURE_ENGLISH_STOPWORDS = {
    "what",
    "where",
    "when",
    "which",
    "who",
    "how",
    "much",
    "many",
    "is",
    "are",
    "was",
    "were",
    "the",
    "this",
    "that",
    "please",
    "can",
    "could",
    "would",
    "should",
    "want",
    "need",
    "know",
    "tell",
    "about",
    "price",
    "cost",
    "fee",
    "fees",
    "structure",
    "book",
    "schedule",
    "visit",
    "appointment",
    "your",
    "you",
    "thank",
    "thanks",
    "hello",
    "hi",
    "yes",
    "no",
    "okay",
    "sure",
    "standard",
    "class",
    "grade",
    "room",
    "loan",
    "interest",
    "rate",
    "timing",
    "timings",
    "available",
}


@dataclass(frozen=True, slots=True)
class DetectedSpeechStyle:
    tts_language: str  # "hi-IN" | "gu-IN" | "en-IN"
    style: str  # "hindi" | "hinglish" | "gujarati" | "english"
    prompt_directive: str


def _normalize_lang_code(raw: str | None) -> str:
    val = (raw or "").strip().lower()
    if val.startswith("gu"):
        return "gu-IN"
    if val.startswith("en"):
        return "en-IN"
    if val.startswith("hi") or val.startswith("mr"):
        return "hi-IN"
    return ""


def detect_caller_language_style(
    text: str,
    stt_language: str | None = None,
    fallback_language: str = "hi-IN",
) -> DetectedSpeechStyle:
    """Detect caller's actual spoken language & Hinglish/Gujarati/English style per turn."""
    clean = (text or "").strip()
    dev_chars = len(_DEVANAGARI_RE.findall(clean))
    guj_chars = len(_GUJARATI_RE.findall(clean))
    latin_words = [w.lower() for w in _LATIN_WORD_RE.findall(clean)]
    latin_chars = sum(len(w) for w in latin_words)

    roman_hindi_hits = sum(1 for w in latin_words if w in _ROMAN_HINDI_CUES)
    roman_guj_hits = sum(1 for w in latin_words if w in _ROMAN_GUJARATI_CUES)
    eng_hits = sum(1 for w in latin_words if w in _PURE_ENGLISH_STOPWORDS)

    stt_norm = _normalize_lang_code(stt_language)
    fallback_norm = _normalize_lang_code(fallback_language) or "hi-IN"

    # 1. Explicit Gujarati script or strong Romanized Gujarati cues
    if guj_chars >= 3 or (roman_guj_hits >= 2 and dev_chars == 0):
        return DetectedSpeechStyle(
            tts_language="gu-IN",
            style="gujarati",
            prompt_directive=(
                "LANGUAGE & TONE LOCK: The caller spoke in Gujarati. Reply ONLY in warm, natural, "
                "conversational Gujarati (ગુજરાતી લિપિ) like a helpful Indian advisor. "
                "Start warmly with natural Gujarati fillers like 'હા જી, ચોક્કસ!' or 'બિલકુલ, હું તમને જણાવું છું'. "
                "Keep everyday English terms like flat, EMI, fee, or appointment natural."
            ),
        )

    # 2. Mixed Devanagari + English business words -> natural Hinglish
    if dev_chars >= 3 and len(latin_words) >= 1:
        return DetectedSpeechStyle(
            tts_language="hi-IN",
            style="hinglish",
            prompt_directive=(
                "LANGUAGE & TONE LOCK: The caller spoke in Hinglish (Hindi + English mix). "
                "Reply in warm, fluent Indian Hinglish: write Hindi verbs and phrasing in Devanagari "
                "while naturally keeping everyday English words like BHK, flat, rate, EMI, fee, loan, site visit, "
                "timing, or WhatsApp. Start warmly with natural conversational cues like 'जी बिल्कुल!', 'हाँजी,', or 'अच्छा,'."
            ),
        )

    # 3. Pure Devanagari Hindi
    if dev_chars >= 3:
        return DetectedSpeechStyle(
            tts_language="hi-IN",
            style="hindi",
            prompt_directive=(
                "LANGUAGE & TONE LOCK: The caller spoke in Hindi. Reply ONLY in warm, natural conversational Hindi "
                "(Devanagari) like a friendly Indian advisor — never switch to English. "
                "Use natural conversational warmth like 'जी बिल्कुल', 'हाँजी', 'अच्छा, मैं आपको आराम से बताती हूँ'."
            ),
        )

    # 4. Romanized Hinglish (Latin script with Hindi words like 'kya', 'hai', 'kitna', 'bataiye')
    if roman_hindi_hits >= 2 or (roman_hindi_hits >= 1 and eng_hits <= 2):
        return DetectedSpeechStyle(
            tts_language="hi-IN",
            style="hinglish",
            prompt_directive=(
                "LANGUAGE & TONE LOCK: The caller spoke in Hinglish. Reply in warm, fluent Indian Hinglish — "
                "write Hindi words in Devanagari and keep everyday English business words (flat, rate, BHK, EMI, "
                "fee, site visit, booking) naturally mixed so Indian speech sounds effortless and natural. "
                "Start warmly with 'जी बिल्कुल!', 'हाँजी,', or 'अच्छा,'."
            ),
        )

    # 5. Pure English (Latin script, no Hindi/Gujarati cues)
    if latin_chars >= 3 and (eng_hits >= 1 or stt_norm == "en-IN" or len(latin_words) >= 2):
        return DetectedSpeechStyle(
            tts_language="en-IN",
            style="english",
            prompt_directive=(
                "LANGUAGE & TONE LOCK: The caller spoke in English. Reply ONLY in warm, natural Indian English — "
                "NEVER switch to Hindi or Gujarati. Use friendly conversational openings like 'Sure!', 'Of course,', "
                "or 'Happy to help with that!' and speak naturally like a live advisor on a phone call."
            ),
        )

    # 6. Ambiguous 1-word utterance ("Hello", "Okay", "Nice") -> follow STT hint or call fallback
    chosen = stt_norm or fallback_norm
    if chosen == "gu-IN":
        return DetectedSpeechStyle(
            tts_language="gu-IN",
            style="gujarati",
            prompt_directive=(
                "LANGUAGE & TONE LOCK: Reply in warm, fluent conversational Gujarati (ગુજરાતી લિપિ) "
                "with natural warmth like 'હા જી, ચોક્કસ!'."
            ),
        )
    if chosen == "en-IN":
        return DetectedSpeechStyle(
            tts_language="en-IN",
            style="english",
            prompt_directive=(
                "LANGUAGE & TONE LOCK: Reply in warm, natural Indian English like a helpful live advisor. "
                "Do not switch to Hindi unless the caller speaks Hindi."
            ),
        )
    return DetectedSpeechStyle(
        tts_language="hi-IN",
        style="hinglish",
        prompt_directive=(
            "LANGUAGE & TONE LOCK: Reply in warm, fluent Indian Hinglish (Devanagari Hindi mixed naturally "
            "with common English business words) with friendly warmth like 'जी बिल्कुल!' or 'हाँजी,'."
        ),
    )


def _format_crore_match(match: re.Match[str], language: str) -> str:
    whole = match.group(1)
    dec = match.group(2)
    if dec:
        # e.g. ₹1.08 Crore -> "1 crore 8 lakh" / "1 करोड़ 8 लाख रुपये"
        lakhs = int(dec.ljust(2, "0")[:2])
        if language.startswith("en"):
            if lakhs > 0:
                return f"{whole} crore {lakhs} lakh rupees"
            return f"{whole} crore rupees"
        if language.startswith("gu"):
            if lakhs > 0:
                return f"{whole} કરોડ {lakhs} લાખ રૂપિયા"
            return f"{whole} કરોડ રૂપિયા"
        if lakhs > 0:
            return f"{whole} करोड़ {lakhs} लाख रुपये"
        return f"{whole} करोड़ रुपये"
    if language.startswith("en"):
        return f"{whole} crore rupees"
    if language.startswith("gu"):
        return f"{whole} કરોડ રૂપિયા"
    return f"{whole} करोड़ रुपये"


def _format_lakh_match(match: re.Match[str], language: str) -> str:
    num = match.group(1)
    if language.startswith("en"):
        return f"{num} lakh rupees"
    if language.startswith("gu"):
        return f"{num} લાખ રૂપિયા"
    return f"{num} लाख रुपये"


def _format_time_token(hour_s: str, min_s: str, ampm: str, language: str) -> str:
    hour = int(hour_s)
    minute = int(min_s)
    period = ampm.upper()
    if language.startswith("en"):
        if minute == 0:
            return f"{hour} {period[0]} {period[1]}"
        return f"{hour} {minute:02d} {period[0]} {period[1]}"
    if language.startswith("gu"):
        prefix = "સવારે" if period == "AM" else ("બપોરે" if hour < 5 or hour == 12 else "સાંજે")
        if minute == 0:
            return f"{prefix} {hour} વાગ્યે"
        return f"{prefix} {hour} વાગીને {minute} મિનિટે"
    prefix = "सुबह" if period == "AM" else ("दोपहर" if hour < 5 or hour == 12 else "शाम")
    if minute == 0:
        return f"{prefix} {hour} बजे"
    return f"{prefix} {hour} बजकर {minute} मिनट"


def verbalize_for_speech(text: str, *, language: str = "hi-IN") -> str:
    """Convert markdown, brackets, Indian currency, times, percentages, and symbols into natural speech."""
    out = (text or "").strip()
    if not out:
        return ""

    # 1. Strip markdown formatting (*, **, `, #, bullet prefixes)
    out = re.sub(r"[`*_#]+", "", out)
    out = re.sub(r"^\s*[-•]\s+", "", out, flags=re.MULTILINE)

    # 2. Unwrap parentheses/brackets into natural spoken comma pauses so TTS never reads brackets robotically
    out = re.sub(r"\s*\(\s*([^()]+?)\s*\)", r", \1,", out)
    out = re.sub(r"\s*\[\s*([^\[\]]+?)\s*\]", r", \1,", out)

    # 3. Natural Indian currency verbalization: ₹1.08 Crore / ₹1.08 Cr / ₹72 Lakhs / ₹48,000/yr
    out = re.sub(
        r"(?:₹|Rs\.?\s*)(\d+)(?:\.(\d+))?\s*(?:Crores?|Cr\.?)\b",
        lambda m: _format_crore_match(m, language),
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"(?:₹|Rs\.?\s*)(\d+(?:\.\d+)?)\s*(?:Lakhs?|Lacs?|L)\b",
        lambda m: _format_lakh_match(m, language),
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"(?:₹|Rs\.?\s*)([\d,]+(?:\.\d+)?)\s*/\s*(?:yr|year|annum)\b",
        lambda m: (
            f"{m.group(1)} rupees per year"
            if language.startswith("en")
            else (f"{m.group(1)} રૂપિયા વાર્ષિક" if language.startswith("gu") else f"{m.group(1)} रुपये सालाना")
        ),
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"(?:₹|Rs\.?\s*)([\d,]+(?:\.\d+)?)\s*/\s*(?:mo|month)\b",
        lambda m: (
            f"{m.group(1)} rupees per month"
            if language.startswith("en")
            else (f"{m.group(1)} રૂપિયા દર મહિને" if language.startswith("gu") else f"{m.group(1)} रुपये हर महीने")
        ),
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"(?:₹|Rs\.?\s*)([\d,]+(?:\.\d+)?)",
        lambda m: (
            f"{m.group(1)} rupees"
            if language.startswith("en")
            else (f"{m.group(1)} રૂપિયા" if language.startswith("gu") else f"{m.group(1)} रुपये")
        ),
        out,
        flags=re.IGNORECASE,
    )

    # 4. Times: 10:00 AM -> सुबह 10 बजे / 10 A M
    out = re.sub(
        r"\b(\d{1,2}):(\d{2})\s*(AM|PM)\b",
        lambda m: _format_time_token(m.group(1), m.group(2), m.group(3), language),
        out,
        flags=re.IGNORECASE,
    )

    # 5. Percentages with decimals: 8.55% -> 8 point 5 5 percent
    out = re.sub(
        r"\b(\d+)\.(\d+)\s*%",
        lambda m: f"{m.group(1)} point {' '.join(m.group(2))} percent",
        out,
    )
    out = re.sub(r"\b(\d+)\s*%", r"\1 percent", out)

    # 6. Common written abbreviations -> spoken words
    out = re.sub(r"\bsq\.?\s*ft\.?\b", "square feet", out, flags=re.IGNORECASE)
    out = re.sub(r"\bp\.a\.?\b", "per annum", out, flags=re.IGNORECASE)
    out = re.sub(r"\b24\s*/\s*7\b", "24 by 7", out)
    out = re.sub(r"\b(\d+)\s*kW\b", r"\1 kilowatt", out, flags=re.IGNORECASE)
    out = re.sub(r"\b(\d+)\s*:\s*(\d+)\s*:\s*(\d+)\b", r"\1, \2, \3", out)

    # 7. Phone numbers (+91 98250 11001) -> rhythmic 5+5 spoken grouping
    out = re.sub(r"\+91[\s-]?(\d{5})[\s-]?(\d{5})\b", r"\1, \2", out)

    # 8. Replace robotic range hyphens between times/numbers with spoken "se"/"to"
    range_word = "to" if language.startswith("en") else ("થી" if language.startswith("gu") else "से")
    out = re.sub(r"\s+[–—-]\s+", f" {range_word} ", out)

    # 9. Clean up double punctuation/spaces
    out = re.sub(r",\s*,+", ", ", out)
    out = re.sub(r",\s*([.?!।])", r"\1", out)
    out = re.sub(r"\s{2,}", " ", out).strip()
    return out
