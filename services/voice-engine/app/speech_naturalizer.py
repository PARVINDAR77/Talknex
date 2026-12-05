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

_EN_ONES: tuple[str, ...] = (
    "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
    "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen",
    "eighteen", "nineteen",
)
_EN_TENS: tuple[str, ...] = (
    "", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety",
)

_HI_NUM_WORDS: dict[int, str] = {
    0: "ज़ीरो", 1: "एक", 2: "दो", 3: "तीन", 4: "चार", 5: "पांच", 6: "छह", 7: "सात",
    8: "आठ", 9: "नौ", 10: "दस", 11: "ग्यारह", 12: "बारह", 13: "तेरह", 14: "चौदह",
    15: "पंद्रह", 16: "सोलह", 17: "सत्रह", 18: "अठारह", 19: "उन्नीस", 20: "बीस",
    22: "बाईस", 24: "चौबीस", 25: "पच्चीस", 30: "तीस", 35: "पैंतीस", 40: "चालीस",
    45: "पैंतालीस", 50: "पचास", 55: "पचपन", 60: "साठ", 65: "पैंसठ", 68: "अड़सठ",
    70: "सत्तर", 72: "बहत्तर", 75: "पचहत्तर", 80: "अस्सी", 84: "चौरासी", 85: "पचासी",
    90: "नब्बे", 92: "बानवे", 95: "पचानवे", 99: "निन्यानवे", 100: "सौ",
}

_GU_NUM_WORDS: dict[int, str] = {
    0: "ઝીરો", 1: "એક", 2: "બે", 3: "ત્રણ", 4: "ચાર", 5: "પાંચ", 6: "છ", 7: "સાત",
    8: "આઠ", 9: "નવ", 10: "દસ", 11: "અગિયાર", 12: "બાર", 13: "તેર", 14: "ચૌદ",
    15: "પંદર", 16: "સોળ", 17: "સત્તર", 18: "અઢાર", 19: "ઓગણીસ", 20: "વીસ",
    25: "પચ્ચીસ", 30: "ત્રીસ", 35: "પાંત્રીસ", 40: "ચાળીસ", 45: "પિસ્તાળીસ",
    50: "પચાસ", 55: "પંચાવન", 60: "સાઠ", 65: "પાંસઠ", 70: "સિત્તેર", 72: "બોતેર",
    75: "પંચોતેર", 80: "એંસી", 85: "પંચાસી", 90: "નેવું", 95: "પંચાણું", 99: "નવ્વાણું",
    100: "સો",
}

_MONTH_NAMES_EN: dict[str, str] = {
    "jan": "January", "feb": "February", "mar": "March", "apr": "April",
    "may": "May", "jun": "June", "jul": "July", "aug": "August",
    "sep": "September", "sept": "September", "oct": "October", "nov": "November",
    "dec": "December",
}

_DAY_NAMES_EN: dict[str, str] = {
    "mon": "Monday", "tue": "Tuesday", "tues": "Tuesday", "wed": "Wednesday",
    "thu": "Thursday", "thur": "Thursday", "thurs": "Thursday", "fri": "Friday",
    "sat": "Saturday", "sun": "Sunday",
}

_ORDINALS_EN: dict[int, str] = {
    1: "first", 2: "second", 3: "third", 4: "fourth", 5: "fifth",
    6: "sixth", 7: "seventh", 8: "eighth", 9: "ninth", 10: "tenth",
    11: "eleventh", 12: "twelfth", 13: "thirteenth", 14: "fourteenth", 15: "fifteenth",
    16: "sixteenth", 17: "seventeenth", 18: "eighteenth", 19: "nineteenth", 20: "twentieth",
    21: "twenty first", 22: "twenty second", 23: "twenty third", 24: "twenty fourth",
    25: "twenty fifth", 26: "twenty sixth", 27: "twenty seventh", 28: "twenty eighth",
    29: "twenty ninth", 30: "thirtieth", 31: "thirty first",
}

_BRAND_DOMAIN_LABELS: dict[str, str] = {
    "emperorsmartsolutions": "emperor smart solutions",
    "talknex": "talknex",
    "gmail": "gmail",
    "outlook": "outlook",
    "yahoo": "yahoo",
}

_SMALL_NUM_WORDS: dict[str, str] = {
    str(i): (_EN_ONES[i] if i < 20 else (f"{_EN_TENS[i // 10]} {_EN_ONES[i % 10]}".strip() if i % 10 else _EN_TENS[i // 10]))
    for i in range(100)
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
    (r"सी\.?\s*आर\.?\s*एम\.?", "CRM"),
    (r"ई\.?\s*आर\.?\s*पी\.?", "ERP"),
    (r"ए\.?\s*आई\.?", "AI"),
    (r"यू\.?\s*आई\.?", "UI"),
    (r"यू\.?\s*एक्स\.?", "UX"),
    (r"ए\.?\s*पी\.?\s*आई\.?", "API"),
    (r"एस\.?\s*ई\.?\s*ओ\.?", "SEO"),
    (r"एन\.?\s*डी\.?\s*ए\.?", "NDA"),
)


def _int_to_en_words(n: int) -> str:
    if n < 0:
        return str(n)
    if n < 20:
        return _EN_ONES[n]
    if n < 100:
        tens, rem = divmod(n, 10)
        return f"{_EN_TENS[tens]} {_EN_ONES[rem]}" if rem else _EN_TENS[tens]
    if n < 1000:
        hundreds, rem = divmod(n, 100)
        return f"{_EN_ONES[hundreds]} hundred {_int_to_en_words(rem)}" if rem else f"{_EN_ONES[hundreds]} hundred"
    return str(n)


def _int_to_lang_words(n: int, language: str) -> str:
    if language.startswith("en"):
        return _int_to_en_words(n)
    if language.startswith("gu"):
        if n in _GU_NUM_WORDS:
            return _GU_NUM_WORDS[n]
        if 100 < n < 1000:
            h, rem = divmod(n, 100)
            h_w = _GU_NUM_WORDS.get(h, str(h))
            return f"{h_w} સો {_int_to_lang_words(rem, language)}" if rem else f"{h_w} સો"
        return str(n)
    if n in _HI_NUM_WORDS:
        return _HI_NUM_WORDS[n]
    if 100 < n < 1000:
        h, rem = divmod(n, 100)
        h_w = _HI_NUM_WORDS.get(h, str(h))
        return f"{h_w} सौ {_int_to_lang_words(rem, language)}" if rem else f"{h_w} सौ"
    return str(n)


def _format_decimal_spoken(whole_s: str, frac_s: str | None, language: str) -> str:
    clean_whole = whole_s.replace(",", "").strip()
    whole_word = _int_to_lang_words(int(clean_whole), language) if clean_whole.isdigit() else clean_whole
    if not frac_s:
        return whole_word
    clean_frac = frac_s.rstrip("0")
    if not clean_frac:
        return whole_word
    point_w = "point" if language.startswith("en") else ("પોઇન્ટ" if language.startswith("gu") else "पॉइंट")
    if clean_frac.startswith("0") or len(clean_frac) > 2:
        frac_word = " ".join(
            _int_to_lang_words(int(ch), language) if ch.isdigit() else ch for ch in clean_frac
        )
    else:
        frac_word = _int_to_lang_words(int(clean_frac), language)
    return f"{whole_word} {point_w} {frac_word}"


def _indian_integer_to_words(n: int, language: str) -> str:
    is_en = language.startswith("en")
    is_gu = language.startswith("gu")
    crore_w = "crore" if is_en else ("કરોડ" if is_gu else "करोड़")
    lakh_w = "lakh" if is_en else ("લાખ" if is_gu else "लाख")
    thousand_w = "thousand" if is_en else ("હજાર" if is_gu else "हज़ार")

    if n >= 10_000_000:
        crores, rem = divmod(n, 10_000_000)
        if rem == 0:
            return f"{_int_to_lang_words(crores, language)} {crore_w}"
        if rem % 100_000 == 0:
            lakhs = rem // 100_000
            return f"{_format_decimal_spoken(str(crores), f'{lakhs:02d}', language)} {crore_w}"
        return f"{_int_to_lang_words(crores, language)} {crore_w} {_indian_integer_to_words(rem, language)}"

    if n >= 100_000:
        lakhs, rem = divmod(n, 100_000)
        if rem == 0:
            return f"{_int_to_lang_words(lakhs, language)} {lakh_w}"
        if rem % 10_000 == 0:
            tenth = rem // 10_000
            return f"{_format_decimal_spoken(str(lakhs), str(tenth), language)} {lakh_w}"
        return f"{_int_to_lang_words(lakhs, language)} {lakh_w} {_indian_integer_to_words(rem, language)}"

    if n >= 1_000:
        thousands, rem = divmod(n, 1_000)
        if rem == 0:
            return f"{_int_to_lang_words(thousands, language)} {thousand_w}"
        return f"{_int_to_lang_words(thousands, language)} {thousand_w} {_indian_integer_to_words(rem, language)}"

    return _int_to_lang_words(n, language)


def _spoken_phone_digits(digits_only: str) -> str:
    """Speak Indian 10-digit numbers cleanly in 5+5 digit rhythm so TTS never reads 'sixty three thousand'."""
    d = re.sub(r"\D", "", digits_only)
    if len(d) == 12 and d.startswith("91"):
        d = d[2:]
    if len(d) == 10:
        left = " ".join(_EN_ONES[int(ch)] for ch in d[:5])
        right = " ".join(_EN_ONES[int(ch)] for ch in d[5:])
        return f"{left}, {right}"
    return " ".join(_EN_ONES[int(ch)] for ch in d)


def _format_domain_spoken(domain: str) -> str:
    clean = re.sub(r"^https?://", "", domain.strip(), flags=re.IGNORECASE).rstrip("/")
    parts = clean.split(".")
    spoken_parts = [_BRAND_DOMAIN_LABELS.get(p.lower(), p.replace("-", " ")) for p in parts if p]
    return " dot ".join(spoken_parts)


def _format_email_spoken(match: re.Match[str]) -> str:
    user = match.group(1).replace(".", " dot ").replace("_", " ").replace("-", " ")
    domain = _format_domain_spoken(match.group(2))
    return f"{user} at {domain}"


def _num_to_en_word(num_s: str) -> str:
    clean = num_s.strip()
    if clean in _SMALL_NUM_WORDS:
        return _SMALL_NUM_WORDS[clean]
    if "." in clean:
        left, right = clean.split(".", 1)
        return _format_decimal_spoken(left, right, "en-IN")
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


def _plus_suffix(has_plus: bool, language: str) -> str:
    if not has_plus:
        return ""
    if language.startswith("en"):
        return " plus"
    if language.startswith("gu"):
        return "થી વધુ"
    return " से ज़्यादा"


def _currency_word(language: str) -> str:
    if language.startswith("en"):
        return "rupees"
    if language.startswith("gu"):
        return "રૂપિયા"
    return "रुपये"


def _format_crore_match(
    match: re.Match[str],
    language: str,
    *,
    with_currency: bool = True,
    suffix: str = "",
) -> str:
    whole = match.group(1)
    dec = match.group(2)
    plus_flag = bool(match.group(3)) if match.lastindex and match.lastindex >= 3 else False
    spoken_num = _format_decimal_spoken(whole, dec, language)
    unit = "crore" if language.startswith("en") else ("કરોડ" if language.startswith("gu") else "करोड़")
    curr = f" {_currency_word(language)}" if with_currency else ""
    return f"{spoken_num} {unit}{curr}{_plus_suffix(plus_flag, language)}{suffix}"


def _format_lakh_match(
    match: re.Match[str],
    language: str,
    suffix: str = "",
    *,
    with_currency: bool = True,
) -> str:
    raw_num = match.group(1)
    plus_flag = bool(match.group(2)) if match.lastindex and match.lastindex >= 2 else False
    if "." in raw_num:
        left, right = raw_num.split(".", 1)
        spoken_num = _format_decimal_spoken(left, right, language)
    else:
        spoken_num = _int_to_lang_words(int(raw_num), language) if raw_num.isdigit() else raw_num
    unit = "lakh" if language.startswith("en") else ("લાખ" if language.startswith("gu") else "लाख")
    curr = f" {_currency_word(language)}" if with_currency else ""
    return f"{spoken_num} {unit}{curr}{_plus_suffix(plus_flag, language)}{suffix}"


def _format_thousand_k_match(
    match: re.Match[str],
    language: str,
    suffix: str = "",
    *,
    with_currency: bool = True,
) -> str:
    raw_num = match.group(1)
    plus_flag = bool(match.group(2)) if match.lastindex and match.lastindex >= 2 else False
    if "." in raw_num:
        left, right = raw_num.split(".", 1)
        spoken_num = _format_decimal_spoken(left, right, language)
    else:
        spoken_num = _int_to_lang_words(int(raw_num), language) if raw_num.isdigit() else raw_num
    unit = "thousand" if language.startswith("en") else ("હજાર" if language.startswith("gu") else "हज़ार")
    curr = f" {_currency_word(language)}" if with_currency else ""
    return f"{spoken_num} {unit}{curr}{_plus_suffix(plus_flag, language)}{suffix}"


def _format_plain_currency_match(
    match: re.Match[str],
    language: str,
    suffix: str = "",
) -> str:
    raw_num = match.group(1)
    plus_flag = bool(match.group(2)) if match.lastindex and match.lastindex >= 2 else False
    clean_digits = raw_num.replace(",", "")
    if "." in clean_digits:
        left, right = clean_digits.split(".", 1)
        spoken_num = _format_decimal_spoken(left, right, language)
    elif clean_digits.isdigit() and ("," in raw_num or int(clean_digits) >= 1000):
        spoken_num = _indian_integer_to_words(int(clean_digits), language)
    elif clean_digits.isdigit():
        spoken_num = _int_to_lang_words(int(clean_digits), language)
    else:
        spoken_num = raw_num
    return f"{spoken_num} {_currency_word(language)}{_plus_suffix(plus_flag, language)}{suffix}"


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


def _format_percent(match: re.Match[str], language: str) -> str:
    whole = match.group(1)
    dec = match.group(2)
    spoken = _format_decimal_spoken(whole, dec, language)
    unit = "percent" if language.startswith("en") else ("ટકા" if language.startswith("gu") else "परसेंट")
    return f"{spoken} {unit}"


def verbalize_for_speech(text: str, *, language: str = "hi-IN") -> str:
    """Convert Indian TTS pronunciation traps (currency, bare Cr/L/K, decimals, Indian commas, phones, emails, dates, acronyms, brackets) into smooth script-matched speech."""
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

    # 2. Collapse dotted Devanagari acronyms ("बी. एच. के." -> "BHK", "सी. आर. एम." -> "CRM")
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

    # 4b. Emails & website domains BEFORE slash/dot rules
    out = re.sub(
        r"\b([A-Za-z0-9._%+-]+)@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b",
        _format_email_spoken,
        out,
    )
    out = re.sub(
        r"\b(?:https?://)?(?:www\.)?([a-z0-9-]+\.(?:com|in|org|io|ai|co\.in))\b",
        lambda m: _format_domain_spoken(m.group(1)),
        out,
        flags=re.IGNORECASE,
    )

    # 4c. Indian phone numbers -> spoken digit-by-digit 5+5 rhythm (NEVER 'sixty three thousand')
    out = re.sub(
        r"\+91[\s-]?(\d{5})[\s-]?(\d{5})\b",
        lambda m: _spoken_phone_digits(m.group(1) + m.group(2)),
        out,
    )
    out = re.sub(
        r"(?<!\d)([6-9]\d{4})[\s-](\d{5})(?!\d)",
        lambda m: _spoken_phone_digits(m.group(1) + m.group(2)),
        out,
    )
    out = re.sub(
        r"(?<!\d)([6-9]\d{9})(?!\d)",
        lambda m: _spoken_phone_digits(m.group(1)),
        out,
    )

    # 4d. Dates (DD/MM/YYYY), month/day abbreviations, and ordinals BEFORE generic slash rules
    def _format_ddmmyyyy(m: re.Match[str]) -> str:
        day, month, year = int(m.group(1)), int(m.group(2)), m.group(3)
        months = [
            "", "January", "February", "March", "April", "May", "June",
            "July", "August", "September", "October", "November", "December",
        ]
        if 1 <= month <= 12 and 1 <= day <= 31:
            return f"{_int_to_en_words(day)} {months[month]} {year}"
        return m.group(0)

    out = re.sub(r"\b(\d{1,2})/(\d{1,2})/(\d{4})\b", _format_ddmmyyyy, out)
    out = re.sub(
        r"\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?(?=\s+\d{1,4}\b|\s*,|\s*$)",
        lambda m: _MONTH_NAMES_EN.get(m.group(1).lower(), m.group(1)),
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"\b(\d{1,2})(?:st|nd|rd|th)\b",
        lambda m: _ORDINALS_EN.get(int(m.group(1)), m.group(0)),
        out,
        flags=re.IGNORECASE,
    )

    # 5. Travel / Tech / Logistics / Tax / EV / Ratio / Acronym shorthand (BEFORE generic slash/hyphen rules!)
    out = re.sub(r"\bUI\s*/\s*UX\b", "U I U X", out, flags=re.IGNORECASE)
    out = re.sub(r"\bCI\s*/\s*CD\b", "C I C D", out, flags=re.IGNORECASE)
    out = re.sub(r"\bERP\s*/\s*CRM\b", f"ERP {and_word} CRM", out, flags=re.IGNORECASE)
    out = re.sub(r"\bCRM\s*/\s*ERP\b", f"CRM {and_word} ERP", out, flags=re.IGNORECASE)
    out = re.sub(r"\bCloud\s*/\s*DevOps\b", f"Cloud {and_word} DevOps", out, flags=re.IGNORECASE)
    out = re.sub(r"\bin\s*/\s*out\b", f"in {and_word} out", out, flags=re.IGNORECASE)
    out = re.sub(r"\bboys\s*/\s*girls\b", f"boys {and_word} girls", out, flags=re.IGNORECASE)
    out = re.sub(r"\biOS\b", "eye O S", out)
    out = re.sub(r"\bSaaS\b", "Sass", out)
    # Multi-segment RERA / registration codes like PR/GJ/AHMEDABAD/123 -> space-separated cleanly
    out = re.sub(r"\b([A-Z]{2,})/([A-Z]{2,})/([A-Z0-9/-]+)\b", lambda m: m.group(0).replace("/", " "), out)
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
    out = re.sub(r"\b(20\d{2})\s*[–—-]\s*(\d{2})\b", rf"\1 {to_word} \2", out)
    out = re.sub(r"(\d[\d,]*)\s*[–—]\s*(\d[\d,]*)", rf"\1 {to_word} \2", out)
    out = re.sub(r"\b(\d{1,3})\s*-\s*(\d{1,3})\b", rf"\1 {to_word} \2", out)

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

    # 7. Universal Indian currency & bare magnitudes (₹, Rs., INR, Rupees + bare 1.45 Cr / 14.99L / 25K + trailing '+')
    per_yr = " per year" if is_en else (" વાર્ષિક" if is_gu else " सालाना")
    per_mo = " per month" if is_en else (" દર મહિને" if is_gu else " हर महीने")
    per_night = " per night" if is_en else (" પ્રતિ રાત" if is_gu else " प्रति रात")
    per_kg = " per kilo" if is_en else (" પ્રતિ કિલો" if is_gu else " प्रति किलो")
    curr_prefix = r"(?:₹\s*|\bRs\.?\s*|\bINR\s+|\bRupees?\s+)"

    # 7a. Currency-prefixed Crore / Lakh / K (with optional trailing '+' and per-period)
    out = re.sub(
        rf"{curr_prefix}(\d+)(?:\.(\d+))?\s*(?:Crores?|Cr\.?|करोड़|કરોડ)(\+)?(?=\s|,|;|\.|\?|!|।|$)",
        lambda m: _format_crore_match(m, language, with_currency=True),
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        rf"{curr_prefix}(\d+(?:\.\d+)?)\s*(?:Lakhs?|Lacs?|L|लाख|લાખ)(\+)?\s*/\s*(?:yr|year|annum)\b",
        lambda m: _format_lakh_match(m, language, per_yr, with_currency=True),
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        rf"{curr_prefix}(\d+(?:\.\d+)?)\s*(?:Lakhs?|Lacs?|L|लाख|લાખ)(\+)?\s*/\s*(?:mo|month)\b",
        lambda m: _format_lakh_match(m, language, per_mo, with_currency=True),
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        rf"{curr_prefix}(\d+(?:\.\d+)?)\s*(?:Lakhs?|Lacs?|L|लाख|લાખ)(\+)?(?=\s|,|;|\.|\?|!|।|$)",
        lambda m: _format_lakh_match(m, language, with_currency=True),
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        rf"{curr_prefix}(\d+(?:\.\d+)?)\s*K(\+)?\s*/\s*(?:yr|year|annum)\b",
        lambda m: _format_thousand_k_match(m, language, per_yr, with_currency=True),
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        rf"{curr_prefix}(\d+(?:\.\d+)?)\s*K(\+)?\b",
        lambda m: _format_thousand_k_match(m, language, with_currency=True),
        out,
        flags=re.IGNORECASE,
    )
    # 7b. Currency-prefixed plain & Indian comma numbers (₹5,00,000+, ₹25,000, ₹21,854/mo, Rupees 15,000)
    out = re.sub(
        rf"{curr_prefix}([\d,]+(?:\.\d+)?)(\+)?\s*/\s*(?:yr|year|annum)\b",
        lambda m: _format_plain_currency_match(m, language, per_yr),
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        rf"{curr_prefix}([\d,]+(?:\.\d+)?)(\+)?\s*/\s*(?:mo|month)\b",
        lambda m: _format_plain_currency_match(m, language, per_mo),
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        rf"{curr_prefix}([\d,]+(?:\.\d+)?)(\+)?\s*/\s*night\b",
        lambda m: _format_plain_currency_match(m, language, per_night),
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        rf"{curr_prefix}([\d,]+(?:\.\d+)?)(\+)?\s*/\s*kg\b",
        lambda m: _format_plain_currency_match(m, language, per_kg),
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        rf"{curr_prefix}([\d,]+(?:\.\d+)?)(\+)?(?=\s|,|;|\.|\?|!|।|$)",
        lambda m: _format_plain_currency_match(m, language),
        out,
        flags=re.IGNORECASE,
    )
    # 7c. Bare Indian magnitudes WITHOUT currency prefix ("1.45 Cr", "1.08 crore", "14.99L", "2.5 lakh", "25K")
    out = re.sub(
        r"\b(\d+)(?:\.(\d+))?\s*(?:Crores?|Cr\.?|करोड़|કરોડ)(\+)?(?=\s|,|;|\.|\?|!|।|$)",
        lambda m: _format_crore_match(m, language, with_currency=False),
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"\b(\d+(?:\.\d+)?)\s*(?:Lakhs?|Lacs?|L|लाख|લાખ)(\+)?(?=\s|,|;|\.|\?|!|।|$)",
        lambda m: _format_lakh_match(m, language, with_currency=False),
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"\b(\d+(?:\.\d+)?)\s*K(\+)?\b",
        lambda m: _format_thousand_k_match(m, language, with_currency=False),
        out,
        flags=re.IGNORECASE,
    )
    # 7d. Clean trailing '+' after spoken currency words ("रुपये+", "રૂપિયા+", "rupees+")
    out = re.sub(
        r"(रुपये|રૂપિયા|rupees|लाख|करोड़|lakh|crore)\+",
        lambda m: f"{m.group(1)}{_plus_suffix(True, language)}",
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

    # 9. Clean percentages ("92%+", "8.60%" -> script-matched point + percent)
    out = re.sub(
        r"\b(\d+)(?:\.(\d+))?\s*%\+",
        lambda m: f"{_format_percent(m, language)}{_plus_suffix(True, language)}",
        out,
    )
    out = re.sub(r"\b(\d+)(?:\.(\d+))?\s*%", lambda m: _format_percent(m, language), out)

    # 10. Remaining currency/number en-dash ranges ONLY (keep prose em-dashes '—' as natural comma pauses!)
    out = re.sub(r"(?<=\d)\s*[–-]\s*(?=\d|₹|Rs)", f" {to_word} ", out)
    out = re.sub(r"(?:rupees|रुपये|રૂપિયા)\s*[–—]\s*(?=\d)", lambda m: f"{m.group(0).split()[0]} {to_word} ", out)
    out = re.sub(r"\s*—\s*", ", ", out)

    # 11. Day ranges, standalone day abbreviations, titles, units & corporate abbreviations
    mon_sat = "Monday to Saturday" if is_en else ("સોમવારથી શનિવાર" if is_gu else "सोमवार से शनिवार")
    out = re.sub(r"\bMon\s*(?:to|से|થી|[–—-])\s*Sat\b", mon_sat, out, flags=re.IGNORECASE)
    out = re.sub(r"\bMonday\s*(?:to|से|થી|[–—-])\s*Saturday\b", mon_sat, out, flags=re.IGNORECASE)
    out = re.sub(
        r"\b(Mon|Tue|Tues|Wed|Thu|Thur|Thurs|Fri|Sat|Sun)\.?(?=\s|,|;|$)",
        lambda m: _DAY_NAMES_EN.get(m.group(1).lower(), m.group(1)),
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(r"\bsq\.?\s*ft\.?(?=\s|,|;|$)", "square feet", out, flags=re.IGNORECASE)
    out = re.sub(r"\bp\.a\.?(?=\s|,|;|$)", "per annum", out, flags=re.IGNORECASE)
    out = re.sub(r"\bPvt\.?\s*Ltd\.?(?=\s|,|;|$)", "Private Limited", out, flags=re.IGNORECASE)
    out = re.sub(r"\bgovt\.?(?=\s|,|;|$)", "government", out, flags=re.IGNORECASE)
    out = re.sub(r"\bapprox\.?(?=\s|,|;|$)", approx_word, out, flags=re.IGNORECASE)
    out = re.sub(r"\best\.?(?=\s|,|;|$)", "estimated", out, flags=re.IGNORECASE)
    out = re.sub(r"\bvs\.?(?=\s|,|;|$)", "versus", out, flags=re.IGNORECASE)
    out = re.sub(r"\bmin\.?\s+(?=[A-Za-z0-9₹])", "minimum ", out, flags=re.IGNORECASE)
    out = re.sub(r"\bmax\.?\s+(?=[A-Za-z0-9₹])", "maximum ", out, flags=re.IGNORECASE)
    out = re.sub(r"\b(\d+(?:\.\d+)?)\s*hrs?\.?\b", r"\1 hours", out, flags=re.IGNORECASE)
    out = re.sub(r"\b(\d+(?:\.\d+)?)\s*mins?\.?\b", r"\1 minutes", out, flags=re.IGNORECASE)
    out = re.sub(r"\b(\d+(?:\.\d+)?)\s*secs?\.?\b", r"\1 seconds", out, flags=re.IGNORECASE)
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

    # 12. Non-currency Indian comma numbers ("5,00,000+", "14,000+", "25,000") & standalone decimals ("8.55", "4.5")
    out = re.sub(
        r"\b(\d{1,2}(?:,\d{2})*,\d{3})(\+)?(?=\s|,|;|\.|\?|!|।|$)",
        lambda m: f"{_indian_integer_to_words(int(m.group(1).replace(',', '')), language)}{_plus_suffix(bool(m.group(2)), language)}",
        out,
    )
    out = re.sub(
        r"\b(\d+)\.(\d+)\b",
        lambda m: _format_decimal_spoken(m.group(1), m.group(2), language),
        out,
    )
    out = re.sub(r"(?:~|≈)\s*", f"{approx_word} ", out)
    out = re.sub(
        r"\b(\d+)\+",
        lambda m: f"{_int_to_lang_words(int(m.group(1)), language)}{_plus_suffix(True, language)}",
        out,
    )
    out = re.sub(r"\s*×\s*", " into ", out)
    out = re.sub(r"\s*(?:->|→)\s*", f" {to_word} ", out)
    out = re.sub(r"\s*&\s*", f" {and_word} ", out)
    # Word/word slashes ("HDPE/PP", "UPI/bank", "MOA/AOA")
    out = re.sub(r"\b([A-Za-z0-9-]+)\s*/\s*([A-Za-z0-9-]+)\b", rf"\1 {or_word} \2", out)
    # Spaced prose hyphens / en-dashes -> natural comma pause
    out = re.sub(r"\s+[–—-]\s+", ", ", out)

    # 13. Clean up double punctuation & spaces
    out = re.sub(r",\s*,+", ", ", out)
    out = re.sub(r",\s*([.?!।])", r"\1", out)
    out = re.sub(r"\s{2,}", " ", out).strip()
    return out
