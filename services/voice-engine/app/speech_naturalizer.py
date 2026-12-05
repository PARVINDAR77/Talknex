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

_SMALL_NUM_WORDS: dict[str, str] = {
    "0": "zero",
    "1": "one",
    "2": "two",
    "3": "three",
    "4": "four",
    "5": "five",
    "6": "six",
    "7": "seven",
    "8": "eight",
    "9": "nine",
    "10": "ten",
    "11": "eleven",
    "12": "twelve",
    "15": "fifteen",
    "20": "twenty",
    "22": "twenty two",
    "24": "twenty four",
    "25": "twenty five",
    "30": "thirty",
    "45": "forty five",
    "55": "fifty five",
    "60": "sixty",
    "80": "eighty",
}

_HINDI_GUJ_NUM_TO_EN: dict[str, str] = {
    "एक": "one",
    "दो": "two",
    "तीन": "three",
    "चार": "four",
    "पांच": "five",
    "पाँच": "five",
    "छह": "six",
    "सात": "seven",
    "आठ": "eight",
    "नौ": "nine",
    "दस": "ten",
    "ग्यारह": "eleven",
    "बारह": "twelve",
    "એક": "one",
    "બે": "two",
    "ત્રણ": "three",
    "ચાર": "four",
    "પાંચ": "five",
    "છ": "six",
    "સાત": "seven",
    "આઠ": "eight",
    "નવ": "nine",
    "દસ": "ten",
}

# Dotted Devanagari acronyms that cause choppy TTS pauses ("बी... एच... के...")
_DOTTED_DEVANAGARI_ACRONYMS: tuple[tuple[str, str], ...] = (
    (r"बी\.?\s*एच\.?\s*के\.?", "BHK"),
    (r"एस\.?\s*जी\.?", "SG"),
    (r"ई\.?\s*एम\.?\s*आई\.?", "EMI"),
    (r"आर\.?\s*ई\.?\s*आर\.?\s*ए\.?", "RERA"),
    (r"जी\.?\s*एस\.?\s*टी\.?", "GST"),
    (r"पी\.?\s*एम\.?", "PM"),
    (r"के\.?\s*वाई\.?\s*सी\.?", "KYC"),
    (r"ओ\.?\s*पी\.?\s*डी\.?", "OPD"),
    (r"सी\.?\s*बी\.?\s*एस\.?\s*ई\.?", "CBSE"),
    (r"ई\.?\s*वी\.?", "EV"),
    (r"एस\.?\s*यू\.?\s*वी\.?", "SUV"),
    (r"एन\.?\s*सी\.?\s*बी\.?", "NCB"),
    (r"आई\.?\s*टी\.?\s*आर\.?", "ITR"),
    (r"एम\.?\s*ओ\.?\s*क्यू\.?", "MOQ"),
    (r"सी\.?\s*ओ\.?\s*डी\.?", "COD"),
    (r"यू\.?\s*पी\.?\s*आई\.?", "UPI"),
    (r"पी\.?\s*टी\.?\s*एल\.?", "PTL"),
    (r"बी\.?\s*टू\.?\s*बी\.?", "B two B"),
    (r"डी\.?\s*टू\.?\s*सी\.?", "D two C"),
)


def _num_to_en_word(num_s: str) -> str:
    clean = num_s.strip()
    if clean in _SMALL_NUM_WORDS:
        return _SMALL_NUM_WORDS[clean]
    if "." in clean:
        left, right = clean.split(".", 1)
        left_w = _SMALL_NUM_WORDS.get(left, left)
        right_digits = " ".join(_SMALL_NUM_WORDS.get(ch, ch) for ch in right.rstrip("0") or right)
        return f"{left_w} point {right_digits}"
    return clean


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

    hinglish_pronunciation_tip = (
        "For English-paired numbers, ALWAYS write English words naturally (e.g. 'two BHK', 'three BHK', "
        "'four BHK', 'Class five', 'SG Highway', 'five nights six days') — NEVER write 'तीन बी. एच. के.' or 'दो BHK'."
    )

    # 1. Explicit Gujarati script or strong Romanized Gujarati cues
    if guj_chars >= 3 or (roman_guj_hits >= 2 and dev_chars == 0):
        return DetectedSpeechStyle(
            tts_language="gu-IN",
            style="gujarati",
            prompt_directive=(
                "LANGUAGE & TONE LOCK: The caller spoke in Gujarati. Reply ONLY in warm, natural, "
                "conversational Gujarati (ગુજરાતી લિપિ) like a helpful Indian advisor. "
                "Start warmly with natural Gujarati fillers like 'હા જી, ચોક્કસ!' or 'બિલકુલ, હું તમને જણાવું છું'. "
                f"Keep everyday English terms like flat, EMI, fee, or appointment natural. {hinglish_pronunciation_tip}"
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
                "timing, or WhatsApp. Start warmly with natural conversational cues like 'जी बिल्कुल!', 'हाँजी,', or 'अच्छा,'. "
                f"{hinglish_pronunciation_tip}"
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
                "Use natural conversational warmth like 'जी बिल्कुल', 'हाँजी', 'अच्छा, मैं आपको आराम से बताती हूँ'. "
                f"{hinglish_pronunciation_tip}"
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
                f"Start warmly with 'जी बिल्कुल!', 'हाँजी,', or 'अच्छा,'. {hinglish_pronunciation_tip}"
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
                f"with natural warmth like 'હા જી, ચોક્કસ!'. {hinglish_pronunciation_tip}"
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
            "with common English business words) with friendly warmth like 'जी बिल्कुल!' or 'हाँजी,'. "
            f"{hinglish_pronunciation_tip}"
        ),
    )


def _format_crore_match(match: re.Match[str], language: str) -> str:
    whole = match.group(1)
    dec = match.group(2)
    if dec:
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


def _format_lakh_match(match: re.Match[str], language: str, suffix: str = "") -> str:
    raw_num = match.group(1)
    if "." in raw_num:
        left, right = raw_num.split(".", 1)
        clean_right = right.rstrip("0")
        spoken_num = f"{left} point {' '.join(clean_right)}" if clean_right else left
    else:
        spoken_num = raw_num
    if language.startswith("en"):
        unit = "lakh rupees"
    elif language.startswith("gu"):
        unit = "લાખ રૂપિયા"
    else:
        unit = "लाख रुपये"
    return f"{spoken_num} {unit}{suffix}"


def _format_thousand_k_match(match: re.Match[str], language: str, suffix: str = "") -> str:
    num = match.group(1)
    if language.startswith("en"):
        return f"{num} thousand rupees{suffix}"
    if language.startswith("gu"):
        return f"{num} હજાર રૂપિયા{suffix}"
    return f"{num} हज़ार रुपये{suffix}"


def _format_time_token(hour_s: str, min_s: str | None, ampm: str, language: str) -> str:
    hour = int(hour_s)
    minute = int(min_s) if min_s else 0
    period = ampm.upper()
    if language.startswith("en"):
        if minute == 0:
            return f"{hour} {period[0]} {period[1]}"
        return f"{hour} {minute:02d} {period[0]} {period[1]}"
    if language.startswith("gu"):
        if period == "AM":
            prefix = "સવારે"
        elif hour == 12 or hour < 5:
            prefix = "બપોરે"
        elif hour >= 8:
            prefix = "રાત્રે"
        else:
            prefix = "સાંજે"
        if minute == 0:
            return f"{prefix} {hour} વાગ્યે"
        return f"{prefix} {hour} વાગીને {minute} મિનિટે"
    if period == "AM":
        prefix = "सुबह"
    elif hour == 12 or hour < 5:
        prefix = "दोपहर"
    elif hour >= 8:
        prefix = "रात"
    else:
        prefix = "शाम"
    if minute == 0:
        return f"{prefix} {hour} बजे"
    return f"{prefix} {hour} बजकर {minute} मिनट"


def _format_percent(match: re.Match[str]) -> str:
    whole = match.group(1)
    dec = (match.group(2) or "").rstrip("0")
    if not dec:
        return f"{whole} percent"
    return f"{whole} point {' '.join(dec)} percent"


def verbalize_for_speech(text: str, *, language: str = "hi-IN") -> str:
    """Convert all 12 Indian TTS pronunciation traps (paired digits, acronyms, currency, ranges, times, slashes, brackets) into natural speech."""
    out = (text or "").strip()
    if not out:
        return ""

    is_en = language.startswith("en")
    is_gu = language.startswith("gu")
    to_word = "to" if is_en else ("થી" if is_gu else "से")
    or_word = "or" if is_en else ("અથવા" if is_gu else "या")
    and_word = "and" if is_en else ("અને" if is_gu else "और")
    approx_word = "about" if is_en else ("અંદાજે" if is_gu else "लगभग")

    # 1. Strip markdown formatting (*, **, `, #, bullet prefixes)
    out = re.sub(r"[`*_#]+", "", out)
    out = re.sub(r"^\s*[-•]\s+", "", out, flags=re.MULTILINE)

    # 2. Collapse dotted Devanagari acronyms ("बी. एच. के." -> "BHK", "एस. जी." -> "SG")
    for pattern, repl in _DOTTED_DEVANAGARI_ACRONYMS:
        out = re.sub(pattern, repl, out)

    # 3. Repair Shuddh Hindi/Gujarati number words before English terms ("तीन BHK" -> "three BHK")
    hi_gu_nums = "|".join(_HINDI_GUJ_NUM_TO_EN.keys())
    out = re.sub(
        rf"\b({hi_gu_nums})\s+(BHK|kW|kWh|Class|Grade|Standard|star)\b",
        lambda m: f"{_HINDI_GUJ_NUM_TO_EN.get(m.group(1), m.group(1))} {m.group(2)}",
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        rf"\b(Class|Grade|Standard|Level|Tier)\s+({hi_gu_nums})\b",
        lambda m: f"{m.group(1)} {_HINDI_GUJ_NUM_TO_EN.get(m.group(2), m.group(2))}",
        out,
        flags=re.IGNORECASE,
    )

    # 4. Unwrap parentheses/brackets into natural spoken pauses
    out = re.sub(r"\s*\(\s*([^()]+?)\s*\)", r", \1,", out)
    out = re.sub(r"\s*\[\s*([^\[\]]+?)\s*\]", r", \1,", out)

    # 5. Travel / Logistics / Tax / EV / Ratio / Acronym shorthand (BEFORE generic slash/hyphen rules!)
    out = re.sub(
        r"\b(\d{1,2})N\s*/\s*(\d{1,2})D\b",
        lambda m: f"{_num_to_en_word(m.group(1))} nights {_num_to_en_word(m.group(2))} days",
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"\b(\d{1,2})N\b",
        lambda m: f"{_num_to_en_word(m.group(1))} nights",
        out,
    )
    out = re.sub(
        r"\b(\d{1,2})D\b(?!\s*Echo)",
        lambda m: f"{_num_to_en_word(m.group(1))} days",
        out,
    )
    out = re.sub(r"\bT\s*\+\s*(\d+)\b", lambda m: f"T plus {_num_to_en_word(m.group(1))}", out)
    out = re.sub(r"\bEmpowered\+\s*LR\b", "Empowered Plus Long Range", out, flags=re.IGNORECASE)
    out = re.sub(r"\b24\s*/\s*7\b", "twenty four by seven", out)
    out = re.sub(r"\b1[\s-]*on[\s-]*1\b", "one on one", out, flags=re.IGNORECASE)
    out = re.sub(r"\b2D\s+Echo\b", "two D Echo", out, flags=re.IGNORECASE)
    out = re.sub(r"\bB2B\b", "B two B", out)
    out = re.sub(r"\bD2C\b", "D two C", out)
    out = re.sub(r"\bL\s*[×x]\s*W\s*[×x]\s*H\b", "length into width into height", out, flags=re.IGNORECASE)
    out = re.sub(
        r"\bGSTR[\s-]+(\d+)([A-Z])?\b",
        lambda m: f"GSTR {_num_to_en_word(m.group(1))}{' ' + m.group(2) if m.group(2) else ''}",
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"\bITR[\s-]+(\d+)\s*/\s*(\d+)\b",
        lambda m: f"ITR {_num_to_en_word(m.group(1))} {or_word} {_num_to_en_word(m.group(2))}",
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"\bITR[\s-]+(\d+)\b",
        lambda m: f"ITR {_num_to_en_word(m.group(1))}",
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(r"\bISO\s+9001:2015\b", "ISO nine thousand one", out, flags=re.IGNORECASE)
    out = re.sub(r"\bVitamin\s+D\s*/\s*B12\b", f"Vitamin D {and_word} B twelve", out, flags=re.IGNORECASE)
    out = re.sub(
        r"\b(\d{1,2})\s*:\s*(\d{1,2})\s*:\s*(\d{1,2})\b",
        lambda m: f"{_num_to_en_word(m.group(1))}, {_num_to_en_word(m.group(2))}, {_num_to_en_word(m.group(3))}",
        out,
    )
    out = re.sub(
        r"\b(\d{1,2})\s*:\s*(\d{1,2})\b(?!\s*(?:AM|PM))",
        lambda m: f"{_num_to_en_word(m.group(1))} to {_num_to_en_word(m.group(2))}",
        out,
        flags=re.IGNORECASE,
    )

    # 6. Paired English number-word conversion (stops Sarvam hi-IN from turning "2, 3, 4 BHK" into "दो, तीन, चार")
    # 6a. Multi-number BHK list: "2, 3 या 4 BHK" / "2, 3 or 4 BHK" / "2/3/4 BHK"
    def _replace_bhk_list(m: re.Match[str]) -> str:
        prefix = m.group(1)
        converted = re.sub(r"\b(\d{1,2})\b", lambda nm: _num_to_en_word(nm.group(1)), prefix)
        converted = re.sub(r"\s*/\s*", ", ", converted)
        return f"{converted} BHK"

    out = re.sub(
        r"(\b\d{1,2}(?:(?:\s*,\s*|\s*/\s*|\s+(?:या|और|or|and|અને|કે)\s+)\d{1,2})+)\s*BHK\b",
        _replace_bhk_list,
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"\b(\d{1,2})\s*BHK\b",
        lambda m: f"{_num_to_en_word(m.group(1))} BHK",
        out,
        flags=re.IGNORECASE,
    )
    # 6b. Class/Grade/Standard/Level/Tier ranges & single numbers
    out = re.sub(
        r"\b(Class|Grade|Standard)\s+(\d{1,2})\s*(?:[–—-]|\+)\s*(\d{1,2})\b",
        lambda m: f"{m.group(1)} {_num_to_en_word(m.group(2))} {to_word if '+' not in m.group(0) else and_word} {_num_to_en_word(m.group(3))}",
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"\b(Class|Grade|Standard|Level|Tier)[\s-]+(\d{1,2})\b",
        lambda m: f"{m.group(1)} {_num_to_en_word(m.group(2))}",
        out,
        flags=re.IGNORECASE,
    )
    # 6c. Numeric ranges BEFORE single-unit rules so "12–60 months" becomes "12 to 60 months" cleanly!
    out = re.sub(r"\b(20\d{2})\s*[–—-]\s*(\d{2})\b", rf"\1 {to_word} \2", out)
    out = re.sub(r"(\d[\d,]*)\s*[–—]\s*(\d[\d,]*)", rf"\1 {to_word} \2", out)
    out = re.sub(r"\b(\d{1,3})\s*-\s*(\d{1,3})\b", rf"\1 {to_word} \2", out)

    # 6d. Solar/EV kW & kWh & hyphenated English adjectives ("3 kW", "45 kWh", "1-day", "2-Night", "4-star")
    out = re.sub(
        r"\b(\d+(?:\.\d+)?)\s*kWh\b",
        lambda m: f"{_num_to_en_word(m.group(1))} kilowatt hour",
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"\b(\d+(?:\.\d+)?)\s*kW\b",
        lambda m: f"{_num_to_en_word(m.group(1))} kilowatt",
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"\b(\d{1,2})-(day|night|year|star|month|hour|week)s?\b",
        lambda m: f"{_num_to_en_word(m.group(1))} {m.group(2).lower()}{'s' if m.group(0).lower().endswith('s') else ''}",
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"\b(\d{1,2})\+\s*(years?|yrs?)\b",
        lambda m: f"{_num_to_en_word(m.group(1))} plus years",
        out,
        flags=re.IGNORECASE,
    )

    # 7. Compact & standard Indian currency (₹14.99L, ₹1.15L/yr, ₹22K, ₹84K/yr, ₹104/kg, ₹8,500/night, ₹1.08 Cr)
    per_yr = " per year" if is_en else (" વાર્ષિક" if is_gu else " सालाना")
    per_mo = " per month" if is_en else (" દર મહિને" if is_gu else " हर महीने")
    per_night = " per night" if is_en else (" પ્રતિ રાત" if is_gu else " प्रति रात")
    per_kg = " per kilo" if is_en else (" પ્રતિ કિલો" if is_gu else " प्रति किलो")

    out = re.sub(
        r"(?:₹|Rs\.?\s*)(\d+)(?:\.(\d+))?\s*(?:Crores?|Cr\.?)\b",
        lambda m: _format_crore_match(m, language),
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"(?:₹|Rs\.?\s*)(\d+(?:\.\d+)?)\s*(?:Lakhs?|Lacs?|L)\s*/\s*(?:yr|year|annum)\b",
        lambda m: _format_lakh_match(m, language, per_yr),
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"(?:₹|Rs\.?\s*)(\d+(?:\.\d+)?)\s*(?:Lakhs?|Lacs?|L)\s*/\s*(?:mo|month)\b",
        lambda m: _format_lakh_match(m, language, per_mo),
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
        r"(?:₹|Rs\.?\s*)(\d+(?:\.\d+)?)\s*K\s*/\s*(?:yr|year|annum)\b",
        lambda m: _format_thousand_k_match(m, language, per_yr),
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"(?:₹|Rs\.?\s*)(\d+(?:\.\d+)?)\s*K\b",
        lambda m: _format_thousand_k_match(m, language),
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"(?:₹|Rs\.?\s*)([\d,]+(?:\.\d+)?)\s*/\s*(?:yr|year|annum)\b",
        lambda m: f"{m.group(1)} {'rupees' if is_en else ('રૂપિયા' if is_gu else 'रुपये')}{per_yr}",
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"(?:₹|Rs\.?\s*)([\d,]+(?:\.\d+)?)\s*/\s*(?:mo|month)\b",
        lambda m: f"{m.group(1)} {'rupees' if is_en else ('રૂપિયા' if is_gu else 'रुपये')}{per_mo}",
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"(?:₹|Rs\.?\s*)([\d,]+(?:\.\d+)?)\s*/\s*night\b",
        lambda m: f"{m.group(1)} {'rupees' if is_en else ('રૂપિયા' if is_gu else 'रुपये')}{per_night}",
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"(?:₹|Rs\.?\s*)([\d,]+(?:\.\d+)?)\s*/\s*kg\b",
        lambda m: f"{m.group(1)} {'rupees' if is_en else ('રૂપિયા' if is_gu else 'रुपये')}{per_kg}",
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"(?:₹|Rs\.?\s*)([\d,]+(?:\.\d+)?)",
        lambda m: f"{m.group(1)} {'rupees' if is_en else ('રૂપિયા' if is_gu else 'रुपये')}",
        out,
        flags=re.IGNORECASE,
    )

    # 8. Times WITH or WITHOUT :00 minutes, including tight en-dash ranges ("9 AM–9 PM", "10:00 AM–1:30 PM")
    out = re.sub(
        r"\b(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\s*[–—-]\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\b",
        lambda m: (
            f"{_format_time_token(m.group(1), m.group(2), m.group(3), language)} "
            f"{to_word} "
            f"{_format_time_token(m.group(4), m.group(5), m.group(6), language)}"
        ),
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"\b(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\b",
        lambda m: _format_time_token(m.group(1), m.group(2), m.group(3), language),
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(r"\bIST\b", "", out)

    # 9. Clean percentages ("92%+", "8.60%" -> "8 point 6 percent")
    out = re.sub(r"\b(\d+(?:\.\d+)?)\s*%\+", r"\1 percent plus", out)
    out = re.sub(r"\b(\d+)(?:\.(\d+))?\s*%", _format_percent, out)

    # 10. Remaining currency/number en-dash ranges ONLY (keep prose em-dashes '—' as natural comma pauses!)
    out = re.sub(r"(?<=\d)\s*[–-]\s*(?=\d|₹|Rs)", f" {to_word} ", out)
    out = re.sub(r"(?:rupees|रुपये|રૂપિયા)\s*[–—]\s*(?=\d)", lambda m: f"{m.group(0).split()[0]} {to_word} ", out)
    out = re.sub(r"\s*—\s*", ", ", out)

    # 11. Day ranges, titles, units & corporate abbreviations
    mon_sat = "Monday to Saturday" if is_en else ("સોમવારથી શનિવાર" if is_gu else "सोमवार से शनिवार")
    out = re.sub(r"\bMon\s*(?:to|से|થી|[–—-])\s*Sat\b", mon_sat, out, flags=re.IGNORECASE)
    out = re.sub(r"\bMonday\s*(?:to|से|થી|[–—-])\s*Saturday\b", mon_sat, out, flags=re.IGNORECASE)
    out = re.sub(r"\bsq\.?\s*ft\.?(?=\s|,|;|$)", "square feet", out, flags=re.IGNORECASE)
    out = re.sub(r"\bp\.a\.?(?=\s|,|;|$)", "per annum", out, flags=re.IGNORECASE)
    out = re.sub(r"\bPvt\.?\s*Ltd\.?(?=\s|,|;|$)", "Private Limited", out, flags=re.IGNORECASE)
    out = re.sub(r"\bgovt\.?(?=\s|,|;|$)", "government", out, flags=re.IGNORECASE)
    out = re.sub(r"\bapprox\.?(?=\s|,|;|$)", approx_word, out, flags=re.IGNORECASE)
    out = re.sub(r"\bmin\.?\s+(?=[A-Za-z0-9₹])", "minimum ", out, flags=re.IGNORECASE)
    out = re.sub(r"\bmax\.?\s+(?=[A-Za-z0-9₹])", "maximum ", out, flags=re.IGNORECASE)
    out = re.sub(r"\byrs\.?(?=\s|,|;|$)", "years", out, flags=re.IGNORECASE)
    out = re.sub(r"\bDr\.\s*", "Doctor ", out)
    out = re.sub(r"\bProf\.\s*", "Professor ", out)
    out = re.sub(r"\bNo\.\s*(?=\d)", "Number ", out)
    out = re.sub(r"\bEx-([A-Z][a-z]+)", r"from \1", out)
    out = re.sub(r"\b(\d+(?:\.\d+)?)\s*kg\b", r"\1 kilo", out, flags=re.IGNORECASE)
    out = re.sub(r"\b(\d+(?:\.\d+)?)\s*km\b", r"\1 kilometer", out, flags=re.IGNORECASE)
    out = re.sub(r"\b(\d+(?:\.\d+)?)\s*g\b", r"\1 gram", out)
    out = re.sub(r"\b(\d+(?:\.\d+)?)\s*MT\b", r"\1 metric ton", out)
    out = re.sub(r"\b(\d+)\s*pax\b", r"\1 guests", out, flags=re.IGNORECASE)
    out = re.sub(r"/\s*mo\b", per_mo, out, flags=re.IGNORECASE)
    out = re.sub(r"/\s*yr\b", per_yr, out, flags=re.IGNORECASE)

    # 12. Phone numbers, approx/math symbols, plus suffixes, arrows & word/word slashes
    out = re.sub(r"\+91[\s-]?(\d{5})[\s-]?(\d{5})\b", r"\1, \2", out)
    out = re.sub(r"(?:~|≈)\s*", f"{approx_word} ", out)
    out = re.sub(r"(\d[\d,]*)\+", r"\1 plus", out)
    out = re.sub(r"\s*×\s*", " into ", out)
    out = re.sub(r"\s*(?:->|→)\s*", f" {to_word} ", out)
    out = re.sub(r"\s*&\s*", f" {and_word} ", out)
    # Word/word slashes ("HDPE/PP", "UPI/bank", "boys/girls", "MOA/AOA")
    out = re.sub(r"\b([A-Za-z0-9-]+)\s*/\s*([A-Za-z0-9-]+)\b", rf"\1 {or_word} \2", out)
    # Spaced prose hyphens / en-dashes -> natural comma pause
    out = re.sub(r"\s+[–—-]\s+", ", ", out)

    # 13. Clean up double punctuation & spaces
    out = re.sub(r",\s*,+", ", ", out)
    out = re.sub(r",\s*([.?!।])", r"\1", out)
    out = re.sub(r"\s{2,}", " ", out).strip()
    return out
