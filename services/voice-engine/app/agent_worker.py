from __future__ import annotations

import array
import asyncio
import json
import logging
import math
import re
import statistics
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from typing import Any

import asyncpg
import httpx
from redis import asyncio as aioredis

from app.adapters import (
    LLMMessage,
    ProviderQuotaExhaustedError,
    STTTranscript,
    SarvamBulbulTTSAdapter,
    SarvamPersistentWSSession,
    TTSAudioFrame,
    build_llm_router,
    build_s2s_adapter,
    build_s2s_router,
    build_stt_router,
    build_tts_router,
    strip_wav_header,
)
from app.audio_isolation import (
    CallerVoiceprintLock,
    apply_speech_soft_agc,
    create_audio_denoiser,
    resolve_isolation_profile,
)
from app.config import Settings, get_settings
from app.metrics import (
    record_provider_failover,
    record_turn_latencies,
    talknex_active_calls,
)
from app.qualification import LeadQualificationScorer
from app.rag import HybridRetriever
from app.speech_naturalizer import (
    detect_caller_language_style,
    verbalize_for_speech,
)
from app.tools import (
    ToolExecutionResult,
    VoiceCallContext,
    VoiceChannelType,
    VoiceToolRegistry,
    build_localized_goodbye,
    build_localized_silence_checkin,
    detect_explicit_callback_request,
    detect_explicit_hangup_reason,
    detect_explicit_hold_request,
)

logger = logging.getLogger("talknex.agent_worker")

_WHISPER_HALLUCINATION_EXACT = {
    "thank you",
    "thank you.",
    "thanks for watching",
    "thanks for watching.",
    "subtitles by",
    "amara.org",
    "झाल",
    "झाल।",
    "यामी",
    "यामी।",
    "you",
    "...",
}

_PURE_GREETING_TOKENS = {
    "hi",
    "hello",
    "hey",
    "namaste",
    "namaskar",
    "नमस्ते",
    "नमस्कार",
    "નમસ્તે",
    "haan",
    "ha",
    "ji",
    "yes",
    "ok",
    "okay",
    "हाँ",
    "जी",
    "हेलो",
    "હેલો",
}

_TOOL_INTENT_KEYWORDS = (
    "book",
    "visit",
    "appointment",
    "slot",
    "schedule",
    "order",
    "status",
    "track",
    "tracking",
    "delivery",
    "shipment",
    "invoice",
    "ticket",
    "booking",
    "ऑर्डर",
    "स्टेटस",
    "ટ્રેક",
    "brochure",
    "pricing",
    "plan",
    "plans",
    "setup",
    "guide",
    "script",
    "feature",
    "features",
    "image",
    "images",
    "whatsapp",
    "pdf",
    "human",
    "advisor",
    "representative",
    "transfer",
    "manager",
    "bye",
    "goodbye",
    "hang up",
    "hangup",
    "hang out",
    "disconnect",
    "end call",
    "cut",
    "busy",
    "driving",
    "later",
    "after",
    "hour",
    "hours",
    "minute",
    "minutes",
    "tomorrow",
    "evening",
    "morning",
    "afternoon",
    "right time",
    "not interested",
    "wrong number",
    "no thanks",
    "rakho",
    "kaat",
    "baad",
    "ghante",
    "ghanta",
    "kal",
    "shaam",
    "subah",
    "vyast",
    "number",
    "mobile",
    "phone",
    "contact",
    "name",
    "quote",
    "quotation",
    "estimate",
    "proposal",
    "demo",
    "meeting",
    "callback",
    "call back",
    "confirm",
    "confirmed",
    "yes",
    "correct",
    "haan",
    "sahi",
    "बुक",
    "विज़िट",
    "विजिट",
    "ब्रोशर",
    "ट्रांसफर",
    "नंबर",
    "मोबाइल",
    "नाम",
    "कोटेशन",
    "प्रपोजल",
    "मीटिंग",
    "सही",
    "हाँ",
    "व्यस्त",
    "बाद में",
    "घंटे",
    "घंटा",
    "रखो",
    "काटो",
    "काट",
    "बाय",
    "नहीं चाहिए",
    "બુક",
    "મુલાકાત",
    "નંબર",
    "નામ",
    "મીટિંગ",
    "પછી",
    "કલાક",
    "મૂકો",
    "બાય",
    "વ્યસ્ત",
)

END_CALL_SENTINEL = "__TALKNEX_END_CALL__"


def compute_pcm16_rms(pcm_bytes: bytes) -> float:
    """Compute root-mean-square loudness of 16-bit signed little-endian PCM bytes."""
    n_samples = len(pcm_bytes) // 2
    if n_samples == 0:
        return 0.0
    samples = array.array("h")
    samples.frombytes(pcm_bytes[: n_samples * 2])
    mean_sq = sum(s * s for s in samples) / n_samples
    return math.sqrt(mean_sq)


def is_noise_hallucination(
    text: str,
    *,
    pcm_bytes_len: int = 16000,
    mean_rms: float = 1000.0,
    neural_verified: bool = False,
) -> bool:
    """Filter out background-noise / Whisper silence hallucinations before hitting LLM."""
    cleaned = re.sub(r"\s+", " ", (text or "").strip())
    if not cleaned:
        return True
    lowered = cleaned.lower().strip(".,!?। ")
    if not lowered or lowered in _WHISPER_HALLUCINATION_EXACT:
        return True
    if any(
        bad in lowered
        for bad in ("thanks for watching", "subtitles by", "amara.org", "subscribe to")
    ):
        return True

    # Detect repetitive single-token hallucination loops like "यामी, यामी, यामी, यामी."
    words = [w.strip(".,!?।\"'") for w in lowered.split() if w.strip(".,!?।\"'")]
    if len(words) >= 3 and len(set(words)) == 1:
        return True

    # Very weak distant background sound producing a short artifact.
    # Neural-verified (RNNoise + Silero VAD + Soft AGC) quiet replies are preserved down to 55 RMS.
    duration_ms = (pcm_bytes_len / 2.0) / 16.0  # @ 16kHz
    if neural_verified:
        if mean_rms < 55.0 and len(words) <= 2 and lowered not in _PURE_GREETING_TOKENS:
            return True
    else:
        if mean_rms < 240.0 and len(words) <= 3:
            return True
    short_one_word_dur_ms = 260.0 if neural_verified else 450.0
    short_one_word_rms_floor = 70.0 if neural_verified else 500.0
    if (
        duration_ms < short_one_word_dur_ms
        and len(words) == 1
        and lowered not in _PURE_GREETING_TOKENS
        and not is_explicit_hangup_command(cleaned)
        and mean_rms < short_one_word_rms_floor
    ):
        return True
    return False


def is_pure_greeting(text: str) -> bool:
    words = [w.strip(".,!?।") for w in (text or "").strip().lower().split() if w.strip(".,!?।")]
    return 1 <= len(words) <= 2 and all(w in _PURE_GREETING_TOKENS for w in words)


_HANGUP_NEGATION_OR_HOLD_RE = re.compile(
    r"(?:"
    r"\b(?:don'?t|do\s+not|dont|never)\s+(?:cut|hang\s*up|hangup|disconnect|end|drop|say\s+bye)\b"
    r"|\b(?:mat|na|nahi|nahin)\s+(?:kaat\w*|kat\w*|cut|rakh\w*|band)\b"
    r"|\b(?:cut|kaat\w*|kat\w*|rakh\w*|band)\s+(?:mat|nahi|nahin)\b"
    r"|(?<![\u0900-\u097F])(?:मत|नहीं)\s+(?:काट\w*|रख\w*|बंद|कट)"
    r"|(?:काट\w*|रख\w*|बंद|कट)\s+(?:मत|नहीं)(?![\u0900-\u097F])"
    r"|(?<![\u0A80-\u0AFF])(?:ન|નથી)\s+(?:કાપ\w*|મૂક\w*|બંધ)"
    r"|\bwait\b"
    r")",
    re.IGNORECASE,
)

_EXPLICIT_CUT_CALL_RE = re.compile(
    r"(?:"
    r"\b(?:cut\s+(?:the\s+)?call|hang\s*up(?:\s+(?:the\s+)?(?:call|phone))?|hangup|disconnect(?:\s+(?:the\s+)?(?:call|phone))?|end\s+(?:the\s+)?call|drop\s+(?:the\s+)?call)\b"
    r"|\b(?:phone|call)\s+(?:rakho|rakh\s*do|rakh\s*dijiye|rakhna|rakh|kaat(?:\s*do|\s*dijiye|o)?|kat(?:\s*do|o)?|cut(?:\s*karo|\s*kar\s*do|\s*kar\s*dijiye)?|band\s*kar(?:o|\s*do|\s*dijiye)?)\b"
    r"|\b(?:call\s+cut\s+kar(?:o|\s*do|\s*dijiye)?|cut\s+karo|cut\s+kar\s+do)\b"
    r"|(?:फोन\s*रख(?:ो|\s*दो|\s*दीजिए)?|कॉल\s*रख(?:ो|\s*दो|\s*दीजिए)?|कॉल\s*काट(?:ो|\s*दो|\s*दीजिए)?|फोन\s*काट(?:ो|\s*दो|\s*दीजिए)?|कॉल\s*बंद\s*कर(?:ो|\s*दो|\s*दीजिए)?|फोन\s*बंद\s*कर(?:ो|\s*दो|\s*दीजिए)?)"
    r"|(?:ફોન\s*મૂક(?:ો|\s*દો|\s*દીજીએ)?|કોલ\s*મૂક(?:ો|\s*દો)?|કોલ\s*કાપ(?:ો|\s*દો)?|ફોન\s*કાપ(?:ો|\s*દો)?|કોલ\s*બંધ\s*કર(?:ો|\s*દો)?|ફોન\s*બંધ\s*કર(?:ો|\s*દો)?)"
    r")",
    re.IGNORECASE,
)

_SHORT_FAREWELL_RE = re.compile(
    r"(?:"
    r"\b(?:bye(?:[\s-]+bye)?|goodbye|good\s+bye|alvida)\b"
    r"|(?:बाय|अलविदा|બાય|આવજો)"
    r")",
    re.IGNORECASE,
)

_NON_FAREWELL_ACTION_RE = re.compile(
    r"\b(?:price|rate|cost|fee|book|visit|appointment|brochure|whatsapp|transfer|demo|quote|quotation|proposal|callback|call\s+back|tell|send|batao|bataiye|bhej|bhejo|email)\b",
    re.IGNORECASE,
)


def is_explicit_hangup_command(user_text: str) -> bool:
    """Detect explicit immediate cut/disconnect or short farewell phrases across EN/Hinglish/HI/GU.

    Guards against negations ('don't cut', 'mat kaato'), holds ('hold on', 'wait'),
    and callback requests so callers asking to hold or reschedule are never dropped early.
    """
    clean = re.sub(r"\s+", " ", (user_text or "").strip())
    if not clean:
        return False
    if detect_explicit_hold_request(clean) or _HANGUP_NEGATION_OR_HOLD_RE.search(clean):
        return False
    if detect_explicit_callback_request(clean):
        return False
    if _EXPLICIT_CUT_CALL_RE.search(clean):
        return True
    if "?" not in clean and _SHORT_FAREWELL_RE.search(clean):
        words = [w for w in re.split(r"[\s,!.;।]+", clean) if w]
        if 1 <= len(words) <= 6 and not _NON_FAREWELL_ACTION_RE.search(clean):
            return True
    return False


def build_ultra_short_goodbye(language: str) -> str:
    """Return a crisp 1-2 word farewell so TTS finishes in <0.6s on explicit caller hang-up."""
    lang = (language or "hi-IN").strip().lower()
    if lang.startswith("en"):
        return "Bye!"
    if lang.startswith("gu"):
        return "આવજો!"
    return "जी, बाय!"


_INCOMPLETE_TRAILING_WORDS = {
    "and",
    "or",
    "but",
    "so",
    "because",
    "actually",
    "basically",
    "like",
    "to",
    "for",
    "about",
    "if",
    "that",
    "um",
    "uh",
    "hmm",
    "aur",
    "toh",
    "to",
    "lekin",
    "par",
    "ki",
    "ke",
    "ka",
    "mein",
    "mujhe",
    "matlab",
    "और",
    "तो",
    "लेकिन",
    "पर",
    "कि",
    "के",
    "का",
    "में",
    "मुझे",
    "मतलब",
    "અને",
    "તો",
    "પણ",
    "કે",
}


_SPOKEN_DIGIT_WORDS = {
    "zero": 1, "oh": 1, "one": 1, "two": 1, "three": 1, "four": 1,
    "five": 1, "six": 1, "seven": 1, "eight": 1, "nine": 1,
    "shunya": 1, "ek": 1, "do": 1, "teen": 1, "char": 1, "chaar": 1,
    "paanch": 1, "panch": 1, "chhe": 1, "che": 1, "saat": 1, "aath": 1, "nau": 1,
    "शून्य": 1, "एक": 1, "दो": 1, "तीन": 1, "चार": 1, "पांच": 1, "पाँच": 1,
    "छह": 1, "छे": 1, "सात": 1, "आठ": 1, "नौ": 1,
    "શૂન્ય": 1, "એક": 1, "બે": 1, "ત્રણ": 1, "ચાર": 1, "પાંચ": 1,
    "છ": 1, "સાત": 1, "આઠ": 1, "નવ": 1,
}
_PHONE_INTRO_RE = re.compile(
    r"(?:\b(?:my\s+)?(?:mobile|phone|whatsapp|contact)\s*(?:number|no\.?)\s*(?:is|hai|:)?\b"
    r"|mera\s+(?:mobile\s+|phone\s+)?number"
    r"|मेरा\s+(?:मोबाइल\s+|फोन\s+)?नंबर"
    r"|મારો\s+(?:મોબાઇલ\s+|ફોન\s+)?નંબર)",
    re.IGNORECASE,
)
_INDIC_TO_ASCII_DIGITS = str.maketrans("०१२३४५६७८९૦૧૨૩૪૫૬૭૮૯", "01234567890123456789")


def is_partial_phone_number(text: str) -> bool:
    """Detect when caller is partway through dictating a 10-digit Indian mobile number (3-9 digits so far)."""
    cleaned = (text or "").strip()
    if not cleaned:
        return False
    normalized = cleaned.translate(_INDIC_TO_ASCII_DIGITS)
    if re.search(r"\b(?:bhk|crore|cr|lakh|lakhs|rupees|rs|inr|sq\s*ft|feet|year|202\d)\b", normalized, re.IGNORECASE):
        return False
    digit_runs = re.findall(r"\d+", normalized)
    raw_digits = sum(len(r) for r in digit_runs)
    tokens = [w.strip(".,!?।\"'-") for w in normalized.lower().split() if w.strip(".,!?।\"'-")]
    spoken_digits = 0
    i = 0
    while i < len(tokens):
        tok = tokens[i]
        if tok == "double" and i + 1 < len(tokens) and (tokens[i + 1] in _SPOKEN_DIGIT_WORDS or tokens[i + 1].isdigit()):
            spoken_digits += 1
        elif tok == "triple" and i + 1 < len(tokens) and (tokens[i + 1] in _SPOKEN_DIGIT_WORDS or tokens[i + 1].isdigit()):
            spoken_digits += 2
        elif tok in _SPOKEN_DIGIT_WORDS:
            spoken_digits += 1
        i += 1

    total_digits = raw_digits + spoken_digits
    if 3 <= total_digits <= 9:
        non_digit_words = [
            t for t in tokens
            if not t.isdigit() and t not in _SPOKEN_DIGIT_WORDS and t not in ("double", "triple")
        ]
        if _PHONE_INTRO_RE.search(normalized) or len(non_digit_words) <= 6:
            return True
    if total_digits < 10 and _PHONE_INTRO_RE.search(normalized):
        if len(tokens) <= 7:
            return True
    return False


def is_incomplete_utterance(text: str) -> bool:
    """Detect mid-sentence cutoffs, partial 10-digit mobile numbers, or dangling Hindi/English connectors."""
    cleaned = (text or "").strip()
    if not cleaned:
        return False
    if is_pure_greeting(cleaned) or is_explicit_hangup_command(cleaned):
        return False
    # Check partial phone numbers BEFORE punctuation check because Whisper often appends '.' or '।' mid-number!
    if is_partial_phone_number(cleaned):
        return True
    if cleaned.endswith("...") or cleaned.endswith("…"):
        return True
    if cleaned[-1] in ("?", "!", "।"):
        return False
    words = [w.strip(".,!?।\"'…") for w in cleaned.lower().split() if w.strip(".,!?।\"'…")]
    if not words:
        return False
    # Short fragments ending with a dangling connector ("Okay, I'm so", "मुझे जानना है कि")
    if len(words) <= 8 and words[-1] in _INCOMPLETE_TRAILING_WORDS:
        return True
    return False


def needs_tool_schemas(text: str) -> bool:
    lowered = (text or "").lower()
    if re.search(r"\d{4,}", lowered):
        return True
    return any(kw in lowered for kw in _TOOL_INTENT_KEYWORDS)


def extract_ready_clauses(buffer: str, *, min_chars: int = 24) -> tuple[list[str], str]:
    """Split streamed LLM text into speakable clauses on sentence/clause boundaries."""
    clauses: list[str] = []
    remaining = buffer
    while True:
        match = re.search(r"([.?!।\n]+(?:\s+|$)|,\s+)", remaining)
        if not match:
            break
        end_idx = match.end()
        candidate = remaining[:end_idx].strip()
        is_comma = "," in match.group(0) and not any(ch in match.group(0) for ch in ".?!।\n")
        if is_comma and len(candidate) < min_chars:
            # Wait for a fuller clause before splitting on a comma
            next_match = re.search(r"([.?!।\n]+(?:\s+|$))", remaining[end_idx:])
            if not next_match:
                break
            end_idx = end_idx + next_match.end()
            candidate = remaining[:end_idx].strip()
        if candidate:
            clauses.append(candidate)
        remaining = remaining[end_idx:]
    return clauses, remaining


def assemble_streamed_tool_calls(
    by_index: dict[int, dict[str, Any]],
    delta_calls: list[dict[str, Any]],
) -> None:
    """Merge OpenAI/Groq streamed delta.tool_calls fragments keyed by chunk index."""
    for pos, tc in enumerate(delta_calls):
        idx = int(tc.get("index", pos))
        entry = by_index.setdefault(
            idx,
            {"id": "", "type": "function", "function": {"name": "", "arguments": ""}},
        )
        if tc.get("id"):
            entry["id"] = str(tc["id"])
        if tc.get("type"):
            entry["type"] = str(tc["type"])
        fn_delta = tc.get("function") or {}
        if fn_delta.get("name"):
            entry["function"]["name"] += str(fn_delta["name"])
        if fn_delta.get("arguments"):
            entry["function"]["arguments"] += str(fn_delta["arguments"])


@dataclass
class AgentRuntimeConfig:
    agent_id: str | None
    organization_id: str
    name: str = "EmperorNexus AI Agent"
    language_primary: str = "hi-IN"
    system_prompt: str = (
        "You are a concise, polite Indian enterprise voice assistant. "
        "Respond naturally in the caller's language (Hindi, Hinglish, Gujarati, or English)."
    )
    greeting_message: str = (
        "नमस्ते! मैं EmperorNexus AI असिस्टेंट बोल रही हूँ। बताइए मैं आपकी क्या सहायता कर सकती हूँ?"
    )
    stt_provider: str = "sarvam"
    llm_provider: str = "gemini_flash"
    tts_provider: str = "azure_neural"
    voice_id: str = "hi-IN-SwaraNeural"
    allow_whatsapp_transfer: bool = True
    transfer_phone_number: str | None = None
    voice_pitch_hz: int = 2
    voice_speed_percent: int = 18
    mic_sensitivity: str = "NORMAL"
    speech_min_rms: float = 85.0
    barge_in_min_rms: float = 240.0
    silence_end_ms: int = 700
    incomplete_hold_ms: int = 1600

    @property
    def opening_greeting(self) -> str:
        return self.greeting_message

    @property
    def edge_rate_str(self) -> str:
        clamped = max(-25, min(40, int(self.voice_speed_percent)))
        return f"{clamped:+d}%"

    @property
    def edge_pitch_str(self) -> str:
        clamped = max(-12, min(12, int(self.voice_pitch_hz)))
        return f"{clamped:+d}Hz"

    @property
    def sarvam_pace(self) -> float:
        return max(0.75, min(1.5, round(1.0 + (float(self.voice_speed_percent) / 100.0), 2)))


@dataclass
class TurnOutput:
    user_text: str
    agent_text: str
    audio_frames: list[TTSAudioFrame]
    vad_ms: int
    stt_ms: int
    rag_ms: int
    llm_ttft_ms: int
    tts_ttfb_ms: int
    total_ms: int
    stt_provider: str
    llm_provider: str
    tts_provider: str
    interrupted: bool = False


@dataclass
class VoiceSessionRunner:
    """Orchestrates a single full-duplex voice call with sub-500ms streaming & barge-in."""

    settings: Settings
    call_ctx: VoiceCallContext
    agent_config: AgentRuntimeConfig
    retriever: HybridRetriever
    tools: VoiceToolRegistry
    http_client: httpx.AsyncClient | None = None
    on_finalize: Callable[[str], None] | None = None
    audio_output_callback: Callable[[bytes, int], Awaitable[None]] | None = None
    runtime_providers: dict[str, list[dict[str, Any]]] | None = None
    user_id: str | None = None
    caller_label: str | None = None
    turns: list[dict[str, Any]] = field(default_factory=list)
    turn_latencies_ms: list[int] = field(default_factory=list)
    _started_at: float = field(default_factory=time.monotonic)
    _barge_in_event: asyncio.Event = field(default_factory=asyncio.Event)
    _turn_counter: int = 0
    _finalized: bool = False
    _started_marked: bool = False
    _stt_seconds_used: float = 0.0
    _llm_input_tokens_used: int = 0
    _llm_output_tokens_used: int = 0
    _tts_chars_used: int = 0
    _last_stt_provider: str = ""
    _last_llm_provider: str = ""
    _last_tts_provider: str = ""

    def __post_init__(self) -> None:
        rp = self.runtime_providers or {}
        self.stt_router = build_stt_router(
            self.settings, self.agent_config.stt_provider, runtime_providers=rp.get("stt")
        )
        self.llm_router = build_llm_router(
            self.settings, self.agent_config.llm_provider, runtime_providers=rp.get("llm")
        )
        self.tts_router = build_tts_router(
            self.settings, self.agent_config.tts_provider, runtime_providers=rp.get("tts")
        )
        self.s2s_adapter = build_s2s_adapter(self.settings, self.agent_config.llm_provider)
        self.s2s_router = build_s2s_router(self.settings, self.agent_config.llm_provider)
        self.scorer = LeadQualificationScorer(
            llm_router=self.llm_router,
            sandbox_mode=self.settings.voice_sandbox_mode,
        )
        self.history: list[LLMMessage] = [
            LLMMessage(role="system", content=self.agent_config.system_prompt)
        ]

    async def synthesize_text(
        self,
        text: str,
        *,
        sample_rate: int = 24000,
        on_frame: Callable[[TTSAudioFrame], Awaitable[None]] | None = None,
    ) -> tuple[list[TTSAudioFrame], str]:
        """Synthesize arbitrary text through the active failover TTS router, streaming frames immediately when on_frame is set."""
        if not text.strip():
            return [], self.agent_config.tts_provider

        async def _synth(adapter: Any) -> list[TTSAudioFrame]:
            out: list[TTSAudioFrame] = []
            synth_kwargs: dict[str, Any] = {
                "voice_id": self.agent_config.voice_id,
                "language": self.agent_config.language_primary,
                "sample_rate": sample_rate,
            }
            if getattr(adapter, "provider_id", "") == "edge_neural":
                synth_kwargs["rate"] = self.agent_config.edge_rate_str
                synth_kwargs["pitch"] = self.agent_config.edge_pitch_str
            async for frame in adapter.synthesize_stream(text, **synth_kwargs):
                if self._barge_in_event.is_set():
                    break
                pcm = strip_wav_header(frame.audio_bytes)
                if pcm:
                    frame.audio_bytes = pcm
                    frame.mime_type = "audio/pcm"
                    out.append(frame)
                    if on_frame is not None:
                        await on_frame(frame)
            return out

        frames, used_tts = await self.tts_router.execute(_synth)
        self._tts_chars_used += len(text)
        self._last_tts_provider = used_tts
        return frames, used_tts

    async def play_greeting(self, *, sample_rate: int = 16000) -> tuple[bytes, int]:
        """Synthesize and stream the agent's opening greeting through the failover TTS router."""
        self.clear_barge_in()
        greeting_raw = (self.agent_config.greeting_message or "").strip()
        if not greeting_raw:
            lang = (self.agent_config.language_primary or "hi-IN").lower()
            if lang.startswith("en"):
                greeting_raw = (
                    f"Hello! I am {self.agent_config.name}. How can I help you today?"
                )
            elif lang.startswith("gu"):
                greeting_raw = (
                    f"નમસ્તે! હું {self.agent_config.name} બોલું છું. આજે હું તમારી શું મદદ કરી શકું?"
                )
            else:
                greeting_raw = (
                    f"नमस्ते! मैं {self.agent_config.name} बोल रही हूँ। बताइए मैं आपकी क्या सहायता कर सकती हूँ?"
                )

        spoken = (
            verbalize_for_speech(greeting_raw, language=self.agent_config.language_primary)
            or greeting_raw
        )
        out_sr = sample_rate
        chunks: list[bytes] = []

        async def _emit_frame(fr: TTSAudioFrame) -> None:
            nonlocal out_sr
            if self._barge_in_event.is_set() or not fr.audio_bytes:
                return
            out_sr = fr.sample_rate or out_sr
            chunks.append(fr.audio_bytes)
            if self.audio_output_callback is not None:
                await self.audio_output_callback(fr.audio_bytes, out_sr)

        await self.synthesize_text(spoken, sample_rate=sample_rate, on_frame=_emit_frame)
        return b"".join(chunks), out_sr

    async def process_user_pcm(
        self,
        pcm_bytes: bytes,
        *,
        vad_ms: int = 700,
        mean_rms: float | None = None,
        sample_rate: int = 48000,
        on_user_transcript: Callable[[str, int], Awaitable[None]] | None = None,
    ) -> tuple[TurnOutput | None, bytes, int]:
        """Run STT -> RAG -> streaming LLM -> concurrent non-blocking TTS worker on raw 16kHz PCM."""
        if not pcm_bytes:
            return None, b"", sample_rate

        effective_rms = (
            mean_rms
            if mean_rms is not None
            else (1000.0 if pcm_bytes.startswith(b"TEXT:") else compute_pcm16_rms(pcm_bytes))
        )
        synthesized_chunks: list[bytes] = []
        out_sr = sample_rate
        tts_queue: asyncio.Queue[str | None] = asyncio.Queue()

        async def _emit_frame(fr: TTSAudioFrame) -> None:
            nonlocal out_sr
            if self._barge_in_event.is_set() or not fr.audio_bytes:
                return
            out_sr = fr.sample_rate or out_sr
            synthesized_chunks.append(fr.audio_bytes)
            if self.audio_output_callback is not None:
                await self.audio_output_callback(fr.audio_bytes, out_sr)

        async def _tts_worker() -> None:
            while True:
                clause = await tts_queue.get()
                if clause is None:
                    return
                if self._barge_in_event.is_set() or not clause.strip():
                    continue
                try:
                    await self.synthesize_text(
                        clause,
                        sample_rate=sample_rate,
                        on_frame=_emit_frame,
                    )
                except asyncio.CancelledError:
                    raise
                except Exception as tts_exc:
                    # Isolate TTS failures strictly from LLM streaming so a TTS hiccup NEVER trips llm_router
                    logger.warning(
                        "Isolated Convoza TTS clause failure room=%s clause=%r err=%s",
                        self.call_ctx.room_name,
                        clause[:60],
                        tts_exc,
                    )

        async def _on_clause(clause: str) -> None:
            if self._barge_in_event.is_set() or not clause.strip():
                return
            await tts_queue.put(clause)

        tts_task = asyncio.create_task(_tts_worker())
        try:
            turn_out = await self.run_turn_streaming(
                pcm_bytes,
                vad_ms=vad_ms,
                mean_rms=effective_rms,
                on_user_transcript=on_user_transcript,
                on_clause=_on_clause,
            )
            await tts_queue.put(None)
            await tts_task
        except BaseException:
            if not tts_task.done():
                tts_task.cancel()
                try:
                    await tts_task
                except BaseException:
                    pass
            raise
        return turn_out, b"".join(synthesized_chunks), out_sr

    def trigger_barge_in(self) -> None:
        """Immediately halt outbound TTS streaming when Silero VAD detects caller speech (<100ms)."""
        self._barge_in_event.set()

    def clear_barge_in(self) -> None:
        self._barge_in_event.clear()

    async def _post_internal(self, path: str, payload: dict[str, Any]) -> None:
        url = f"{self.settings.internal_api_url.rstrip('/')}{path}"
        headers = {
            "X-TalkNex-Internal-Secret": self.settings.internal_service_secret,
            "Content-Type": "application/json",
        }
        try:
            if self.http_client is not None:
                resp = await self.http_client.post(url, headers=headers, json=payload)
                resp.raise_for_status()
            else:
                async with httpx.AsyncClient(timeout=5.0) as client:
                    resp = await client.post(url, headers=headers, json=payload)
                    resp.raise_for_status()
        except Exception as exc:
            logger.warning("Internal API callback %s failed: %s", path, exc)

    async def mark_started(self) -> None:
        if not self._started_marked:
            self._started_marked = True
            talknex_active_calls.labels(channel=self.call_ctx.channel).inc()
        await self._post_internal(
            "/api/v1/internal/voice/calls/started",
            {
                "callRecordId": self.call_ctx.call_record_id,
                "organizationId": self.call_ctx.organization_id,
                "agentId": self.call_ctx.agent_id,
                "campaignId": self.call_ctx.campaign_id,
                "campaignLeadId": self.call_ctx.campaign_lead_id,
                "livekitRoomName": self.call_ctx.room_name,
                "callerNumber": self.call_ctx.caller_number,
                "channel": self.call_ctx.channel,
            },
        )
        await self.tools.load_custom_tools(self.call_ctx)
        if self.agent_config.greeting_message:
            self._turn_counter += 1
            self.turns.append(
                {
                    "turnIndex": self._turn_counter,
                    "speaker": "AGENT",
                    "text": self.agent_config.greeting_message,
                    "language": self.agent_config.language_primary,
                }
            )
            self.history.append(
                LLMMessage(role="assistant", content=self.agent_config.greeting_message)
            )

    async def _execute_tool_call(
        self, tc: dict[str, Any]
    ) -> tuple[str, ToolExecutionResult | None]:
        fn = tc.get("function") or {}
        name = str(fn.get("name") or "")
        args_raw = fn.get("arguments") or "{}"
        try:
            args = json.loads(args_raw) if isinstance(args_raw, str) else dict(args_raw)
        except Exception:
            args = {}

        if name == "lookup_knowledge" and args.get("query"):
            res = await self.tools.lookup_knowledge(
                self.call_ctx, query=str(args["query"])
            )
            return name, res
        if name == "book_appointment" and args.get("preferred_slot"):
            res = await self.tools.book_appointment(
                self.call_ctx,
                customer_name=str(args.get("customer_name") or "Caller"),
                preferred_slot=str(args["preferred_slot"]),
                notes=str(args.get("notes") or ""),
            )
            return name, res
        if name == "capture_qualified_lead":
            res = await self.tools.capture_qualified_lead(
                self.call_ctx,
                customer_name=str(args.get("customer_name") or "Prospect"),
                phone_number=str(args.get("phone_number") or self.call_ctx.caller_number),
                phone_confirmed=bool(args.get("phone_confirmed", False)),
                company_name=str(args.get("company_name") or ""),
                service_interest=str(args.get("service_interest") or "Custom Software"),
                budget_range=str(args.get("budget_range") or ""),
                timeline=str(args.get("timeline") or ""),
                preferred_slot=str(args.get("preferred_slot") or ""),
                project_summary=str(args.get("project_summary") or ""),
                lead_temperature=str(args.get("lead_temperature") or "HOT"),
            )
            return name, res
        if name == "send_whatsapp_brochure":
            res = await self.tools.send_whatsapp_brochure(
                self.call_ctx,
                phone_number=args.get("phone_number"),
                template_name=str(args.get("template_name") or "brochure_followup"),
                asset_type=str(args.get("asset_type") or "plan_brochure"),
                caption=(str(args["caption"]) if args.get("caption") else None),
            )
            return name, res
        if name == "transfer_to_human":
            res = await self.tools.transfer_to_human(
                self.call_ctx,
                reason=str(args.get("reason") or "Caller requested human advisor"),
                target_phone=args.get("target_phone"),
            )
            return name, res
        if name == "schedule_callback":
            delay_val = args.get("delay_minutes")
            parsed_delay: float | None = None
            if delay_val is not None:
                try:
                    parsed_delay = float(delay_val)
                except (TypeError, ValueError):
                    parsed_delay = None
            res = await self.tools.schedule_callback(
                self.call_ctx,
                delay_minutes=parsed_delay,
                callback_time_text=str(args.get("callback_time_text") or "") or None,
                reason=str(args.get("reason") or "Caller busy — requested callback later"),
                customer_name=str(args.get("customer_name") or "") or None,
                phone_number=str(args.get("phone_number") or "") or None,
            )
            return name, res
        if name == "end_call":
            res = await self.tools.end_call(
                self.call_ctx, reason=str(args.get("reason") or "COMPLETED")
            )
            return name, res
        custom_names = {str(t.get("name") or "") for t in self.call_ctx.custom_tools}
        if name and name in custom_names:
            res = await self.tools.execute_custom_tool(
                self.call_ctx,
                tool_name=name,
                arguments=args,
            )
            return name, res
        return name, None

    async def _run_s2s_turn(
        self, audio_bytes: bytes, *, vad_ms: int, turn_start: float
    ) -> TurnOutput | None:
        if self.s2s_router is None:
            return None

        async def _call_s2s(adapter: Any) -> tuple[str, list[TTSAudioFrame], list[dict[str, Any]], int]:
            t0 = time.perf_counter()
            texts: list[str] = []
            frames: list[TTSAudioFrame] = []
            tool_calls: list[dict[str, Any]] = []
            first_ms: int | None = None
            async for ev in adapter.run_turn(
                audio_bytes,
                system_prompt=self.agent_config.system_prompt,
                language=self.agent_config.language_primary,
                voice_id=self.agent_config.voice_id,
                tools=self.tools.tool_schemas(self.call_ctx),
            ):
                if ev.latency_ms is not None and first_ms is None:
                    first_ms = int(round(ev.latency_ms))
                if ev.event_type == "transcript" and ev.text:
                    texts.append(ev.text)
                elif ev.event_type == "tool_call" and ev.tool_call:
                    tool_calls.append(ev.tool_call)
                elif ev.event_type == "audio" and ev.audio_bytes:
                    pcm = strip_wav_header(ev.audio_bytes)
                    if pcm:
                        frames.append(
                            TTSAudioFrame(
                                audio_bytes=pcm,
                                sample_rate=16000,
                                mime_type="audio/pcm",
                                ttfb_ms=ev.latency_ms,
                                provider_id=adapter.provider_id,
                            )
                        )
            elapsed = first_ms if first_ms is not None else int(round((time.perf_counter() - t0) * 1000.0))
            return " ".join(texts).strip(), frames, tool_calls, elapsed

        (agent_text, audio_frames, tool_calls, s2s_ms), used_s2s = await self.s2s_router.execute(
            _call_s2s
        )

        tool_messages: list[str] = []
        for tc in tool_calls:
            _name, res = await self._execute_tool_call(tc)
            if res is not None:
                tool_messages.append(res.message)

        if not agent_text and tool_messages:
            agent_text = " ".join(tool_messages).strip()
        if not agent_text:
            agent_text = "जी, मैंने आपकी बात समझ ली है। कृपया आगे बताइए।"

        if not audio_frames and agent_text:
            async def _synth_fallback(adapter: Any) -> list[TTSAudioFrame]:
                out: list[TTSAudioFrame] = []
                async for fr in adapter.synthesize_stream(
                    agent_text,
                    voice_id=self.agent_config.voice_id,
                    language=self.agent_config.language_primary,
                ):
                    pcm = strip_wav_header(fr.audio_bytes)
                    if pcm:
                        fr.audio_bytes = pcm
                        out.append(fr)
                return out

            audio_frames, _ = await self.tts_router.execute(_synth_fallback)

        total_ms = int(round((time.perf_counter() - turn_start) * 1000.0)) + vad_ms
        self.turn_latencies_ms.append(total_ms)
        record_turn_latencies(
            vad_ms=vad_ms,
            llm_ttft_ms=s2s_ms,
            tts_ttfb_ms=s2s_ms,
            total_ms=total_ms,
        )

        self._turn_counter += 1
        self.turns.append(
            {
                "turnIndex": self._turn_counter,
                "speaker": "AGENT",
                "text": agent_text,
                "language": self.agent_config.language_primary,
                "llmTtftMs": s2s_ms,
                "ttsTtfbMs": s2s_ms,
            }
        )
        self.history.append(LLMMessage(role="assistant", content=agent_text))

        return TurnOutput(
            user_text="",
            agent_text=agent_text,
            audio_frames=audio_frames,
            vad_ms=vad_ms,
            stt_ms=0,
            rag_ms=0,
            llm_ttft_ms=s2s_ms,
            tts_ttfb_ms=s2s_ms,
            total_ms=total_ms,
            stt_provider=used_s2s,
            llm_provider=used_s2s,
            tts_provider=used_s2s,
            interrupted=False,
        )

    async def run_turn(self, audio_bytes: bytes, *, vad_ms: int = 55) -> TurnOutput:
        """Process one conversational turn via S2S Realtime or modular STT -> RAG -> LLM -> TTS."""
        self.clear_barge_in()
        turn_start = time.perf_counter()

        # Optional Native Speech-to-Speech Realtime path (with automatic failover to modular pipeline)
        if self.s2s_router is not None and not self.settings.voice_sandbox_mode:
            try:
                s2s_out = await self._run_s2s_turn(
                    audio_bytes, vad_ms=vad_ms, turn_start=turn_start
                )
                if s2s_out is not None:
                    return s2s_out
            except Exception as exc:
                logger.warning(
                    "S2S provider %s failed, failing over to modular STT+LLM+TTS pipeline: %s",
                    self.agent_config.llm_provider,
                    exc,
                )
                record_provider_failover(
                    "s2s",
                    self.agent_config.llm_provider,
                    self.settings.llm_provider,
                )

        # 1. Speech-to-Text with Circuit Breaker Failover
        async def _do_stt(adapter: Any) -> STTTranscript:
            return await adapter.transcribe(
                audio_bytes, language=self.agent_config.language_primary
            )

        stt_t0 = time.perf_counter()
        transcript, used_stt = await self.stt_router.execute(_do_stt)
        stt_ms = int(round((time.perf_counter() - stt_t0) * 1000.0))

        user_text = transcript.text.strip()
        if not user_text:
            # Never append empty USER turns (prevents NestJS @IsNotEmpty() validation errors)
            return TurnOutput(
                user_text="",
                agent_text="",
                audio_frames=[],
                vad_ms=vad_ms,
                stt_ms=stt_ms,
                rag_ms=0,
                llm_ttft_ms=0,
                tts_ttfb_ms=0,
                total_ms=stt_ms + vad_ms,
                stt_provider=used_stt,
                llm_provider=self.agent_config.llm_provider,
                tts_provider=self.agent_config.tts_provider,
                interrupted=False,
            )

        self._turn_counter += 1
        self.turns.append(
            {
                "turnIndex": self._turn_counter,
                "speaker": "USER",
                "text": user_text,
                "language": transcript.language,
                "vadMs": vad_ms,
                "sttMs": stt_ms,
            }
        )

        # 2. Sub-30ms Tenant-Isolated Hybrid RAG (bypass on pure 1-word greetings; keep context lean)
        rag_t0 = time.perf_counter()
        if is_pure_greeting(user_text):
            rag_hits = []
        else:
            rag_hits = await self.retriever.retrieve(
                organization_id=self.call_ctx.organization_id,
                agent_id=self.call_ctx.agent_id,
                query=user_text,
            )
        rag_ms = int(round((time.perf_counter() - rag_t0) * 1000.0))

        rag_context = "\n".join(f"- {h.content[:380]}" for h in rag_hits[:2])
        # Keep history bounded to system + last 6 turns so we never hit Groq TPM rate limits
        turn_messages = [self.history[0], *self.history[1:][-6:]]
        if rag_context:
            turn_messages.append(
                LLMMessage(
                    role="system",
                    content=(
                        f"Facts:\n{rag_context}\n"
                        "Reply in 1 to 2 short, natural spoken sentences in the caller's language. No markdown."
                    ),
                )
            )
        turn_messages.append(LLMMessage(role="user", content=user_text))

        # 3. Streaming LLM (attach heavy tool schemas ONLY when caller intent requests an action!)
        active_tools = (
            self.tools.tool_schemas(self.call_ctx)
            if (needs_tool_schemas(user_text) or bool(self.call_ctx.custom_tools))
            else None
        )
        llm_t0 = time.perf_counter()
        llm_ttft_ms = 0
        agent_text = ""
        used_llm = self.agent_config.llm_provider
        tool_result_fallbacks: list[str] = []

        async def _collect_llm(adapter: Any) -> tuple[str, int, list[dict[str, Any]]]:
            local_parts: list[str] = []
            tool_calls_by_index: dict[int, dict[str, Any]] = {}
            first_ttft: int | None = None
            async for chunk in adapter.stream_chat(
                turn_messages,
                tools=active_tools,
                temperature=0.3,
                max_tokens=140,
            ):
                if chunk.ttft_ms is not None and first_ttft is None:
                    first_ttft = int(round(chunk.ttft_ms))
                if chunk.delta:
                    local_parts.append(chunk.delta)
                if chunk.tool_calls:
                    assemble_streamed_tool_calls(tool_calls_by_index, chunk.tool_calls)
            assembled_tools = [
                tool_calls_by_index[idx] for idx in sorted(tool_calls_by_index.keys())
            ]
            return (
                "".join(local_parts).strip(),
                first_ttft or int(round((time.perf_counter() - llm_t0) * 1000.0)),
                assembled_tools,
            )

        for _round in range(2):
            (round_text, round_ttft, pending_tool_calls), used_llm = (
                await self.llm_router.execute(_collect_llm)
            )
            if llm_ttft_ms == 0:
                llm_ttft_ms = round_ttft
            if round_text:
                agent_text = (f"{agent_text} {round_text}").strip() if agent_text else round_text

            if not pending_tool_calls:
                break

            for tc in pending_tool_calls:
                tool_name, tool_res = await self._execute_tool_call(tc)
                if tool_res is not None:
                    tool_result_fallbacks.append(tool_res.message)
                    turn_messages.append(
                        LLMMessage(
                            role="tool",
                            name=tool_name,
                            content=tool_res.message,
                        )
                    )

            if self.call_ctx.should_end_call or agent_text:
                break

        if not agent_text and self.call_ctx.should_end_call:
            agent_text = build_localized_goodbye(
                self.agent_config.language_primary,
                self.call_ctx.ended_reason or "COMPLETED",
                self.call_ctx.callback_scheduled_at_ist,
            )
        elif not agent_text and tool_result_fallbacks:
            agent_text = " ".join(m for m in tool_result_fallbacks if m).strip()
        if not agent_text:
            agent_text = "जी, मैंने आपकी जानकारी नोट कर ली है। क्या मैं आपकी और कोई सहायता कर सकती हूँ?"

        spoken_agent_text = verbalize_for_speech(
            agent_text, language=self.agent_config.language_primary
        ) or agent_text

        # 4. Streaming TTS with WAV Header Stripping, Barge-in & Failover
        tts_t0 = time.perf_counter()

        async def _synthesize(adapter: Any) -> tuple[list[TTSAudioFrame], int, bool]:
            frames: list[TTSAudioFrame] = []
            ttfb: int | None = None
            interrupted = False
            async for frame in adapter.synthesize_stream(
                spoken_agent_text,
                voice_id=self.agent_config.voice_id,
                language=self.agent_config.language_primary,
                sample_rate=24000,
            ):
                if self._barge_in_event.is_set():
                    interrupted = True
                    break
                if frame.ttfb_ms is not None and ttfb is None:
                    ttfb = int(round(frame.ttfb_ms))
                pcm_bytes = strip_wav_header(frame.audio_bytes)
                if pcm_bytes:
                    frame.audio_bytes = pcm_bytes
                    frame.mime_type = "audio/pcm"
                    frames.append(frame)
            return (
                frames,
                ttfb or int(round((time.perf_counter() - tts_t0) * 1000.0)),
                interrupted,
            )

        (audio_frames, tts_ttfb_ms, interrupted), used_tts = await self.tts_router.execute(
            _synthesize
        )

        if self.audio_output_callback is not None and audio_frames and not interrupted:
            for fr in audio_frames:
                if self._barge_in_event.is_set():
                    interrupted = True
                    break
                if fr.audio_bytes:
                    await self.audio_output_callback(fr.audio_bytes, fr.sample_rate or 24000)

        # Track real provider usage for live Super Admin remaining-quota ledger
        self._stt_seconds_used += max(0.5, len(audio_bytes) / (16000.0 * 2.0))
        self._llm_input_tokens_used += max(50, sum(len(m.content) for m in turn_messages) // 4)
        self._llm_output_tokens_used += max(10, len(agent_text) // 4)
        self._tts_chars_used += len(agent_text)
        self._last_stt_provider = used_stt
        self._last_llm_provider = used_llm
        self._last_tts_provider = used_tts

        total_ms = int(round((time.perf_counter() - turn_start) * 1000.0)) + vad_ms
        self.turn_latencies_ms.append(total_ms)

        record_turn_latencies(
            vad_ms=vad_ms,
            stt_ms=stt_ms,
            rag_ms=rag_ms,
            llm_ttft_ms=llm_ttft_ms,
            tts_ttfb_ms=tts_ttfb_ms,
            total_ms=total_ms,
        )

        self.history.append(LLMMessage(role="user", content=user_text))
        self.history.append(LLMMessage(role="assistant", content=agent_text))

        self._turn_counter += 1
        self.turns.append(
            {
                "turnIndex": self._turn_counter,
                "speaker": "AGENT",
                "text": agent_text,
                "language": self.agent_config.language_primary,
                "ragMs": rag_ms,
                "llmTtftMs": llm_ttft_ms,
                "ttsTtfbMs": tts_ttfb_ms,
            }
        )

        return TurnOutput(
            user_text=user_text,
            agent_text=agent_text,
            audio_frames=audio_frames,
            vad_ms=vad_ms,
            stt_ms=stt_ms,
            rag_ms=rag_ms,
            llm_ttft_ms=llm_ttft_ms,
            tts_ttfb_ms=tts_ttfb_ms,
            total_ms=total_ms,
            stt_provider=used_stt,
            llm_provider=used_llm,
            tts_provider=used_tts,
            interrupted=interrupted,
        )

    async def run_turn_streaming(
        self,
        audio_bytes: bytes,
        *,
        vad_ms: int = 750,
        mean_rms: float = 1000.0,
        on_user_transcript: Callable[[str, int], Awaitable[None]] | None = None,
        on_clause: Callable[[str], Awaitable[None]] | None = None,
        on_language_detected: Callable[[str], Awaitable[None]] | None = None,
    ) -> TurnOutput | None:
        """Sub-second streaming turn: auto-language STT -> noise gate -> RAG -> style-mirrored LLM -> verbalized TTS."""
        self.clear_barge_in()
        turn_start = time.perf_counter()

        async def _do_stt(adapter: Any) -> STTTranscript:
            # Pass language="unknown" so Sarvam saaras:v3 auto-detects Hindi/Hinglish/Gujarati/English live!
            return await adapter.transcribe(audio_bytes, language="unknown")

        stt_t0 = time.perf_counter()
        transcript, used_stt = await self.stt_router.execute(_do_stt)
        stt_ms = int(round((time.perf_counter() - stt_t0) * 1000.0))

        user_text = transcript.text.strip()
        if is_noise_hallucination(
            user_text,
            pcm_bytes_len=len(audio_bytes),
            mean_rms=mean_rms,
            neural_verified=self.settings.neural_vad_enabled,
        ):
            logger.info(
                "Dropped background noise/hallucination room=%s rms=%.0f text=%r",
                self.call_ctx.room_name,
                mean_rms,
                user_text,
            )
            return None

        # Detect caller's actual spoken language & Hinglish/Gujarati/English style on EVERY turn
        speech_style = detect_caller_language_style(
            user_text,
            stt_language=transcript.language,
            fallback_language=self.agent_config.language_primary,
        )
        self.agent_config.language_primary = speech_style.tts_language
        if on_language_detected is not None:
            await on_language_detected(speech_style.tts_language)

        if on_user_transcript is not None:
            await on_user_transcript(user_text, stt_ms)

        self._turn_counter += 1
        self.turns.append(
            {
                "turnIndex": self._turn_counter,
                "speaker": "USER",
                "text": user_text,
                "language": speech_style.tts_language,
                "vadMs": vad_ms,
                "sttMs": stt_ms,
            }
        )

        # Fast-path explicit hang-up: bypass RAG + LLM completely and speak ultra-short <0.6s farewell
        if is_explicit_hangup_command(user_text):
            self.call_ctx.should_end_call = True
            self.call_ctx.ended_reason = "CALLER_REQUESTED_HANGUP"
            self.call_ctx.hold_grace_active = False
            agent_text = build_ultra_short_goodbye(speech_style.tts_language)

            fast_audio_frames: list[TTSAudioFrame] = []
            fast_tts_ttfb_ms = 0
            used_tts_fast = self._last_tts_provider or self.agent_config.tts_provider

            if on_clause is not None:
                await on_clause(agent_text)
                self._tts_chars_used += len(agent_text)
            else:
                tts_t0 = time.perf_counter()

                async def _emit_fast_frame(fr: TTSAudioFrame) -> None:
                    nonlocal fast_tts_ttfb_ms
                    if fast_tts_ttfb_ms == 0:
                        fast_tts_ttfb_ms = int(
                            round(
                                fr.ttfb_ms
                                if fr.ttfb_ms is not None
                                else (time.perf_counter() - tts_t0) * 1000.0
                            )
                        )
                    if self.audio_output_callback is not None and fr.audio_bytes:
                        await self.audio_output_callback(fr.audio_bytes, fr.sample_rate or 16000)

                fast_audio_frames, used_tts_fast = await self.synthesize_text(
                    agent_text,
                    sample_rate=16000,
                    on_frame=_emit_fast_frame,
                )

            self._stt_seconds_used += max(0.5, len(audio_bytes) / (16000.0 * 2.0))
            self._last_stt_provider = used_stt

            total_ms = int(round((time.perf_counter() - turn_start) * 1000.0)) + vad_ms
            self.turn_latencies_ms.append(total_ms)
            self.history.append(LLMMessage(role="user", content=user_text))
            self.history.append(LLMMessage(role="assistant", content=agent_text))

            self._turn_counter += 1
            self.turns.append(
                {
                    "turnIndex": self._turn_counter,
                    "speaker": "AGENT",
                    "text": agent_text,
                    "language": self.agent_config.language_primary,
                    "ragMs": 0,
                    "llmTtftMs": 0,
                }
            )
            logger.info(
                "Fast explicit hang-up triggered room=%s lang=%s user=%r reply=%r",
                self.call_ctx.room_name,
                speech_style.tts_language,
                user_text[:80],
                agent_text,
            )
            return TurnOutput(
                user_text=user_text,
                agent_text=agent_text,
                audio_frames=fast_audio_frames,
                vad_ms=vad_ms,
                stt_ms=stt_ms,
                rag_ms=0,
                llm_ttft_ms=0,
                tts_ttfb_ms=fast_tts_ttfb_ms,
                total_ms=total_ms,
                stt_provider=used_stt,
                llm_provider=self._last_llm_provider or self.agent_config.llm_provider,
                tts_provider=used_tts_fast,
                interrupted=self._barge_in_event.is_set(),
            )

        # Hybrid RAG (bypass on pure greetings)
        rag_t0 = time.perf_counter()
        if is_pure_greeting(user_text):
            rag_hits = []
        else:
            rag_hits = await self.retriever.retrieve(
                organization_id=self.call_ctx.organization_id,
                agent_id=self.call_ctx.agent_id,
                query=user_text,
            )
        rag_ms = int(round((time.perf_counter() - rag_t0) * 1000.0))

        rag_context = "\n".join(f"- {h.content[:380]}" for h in rag_hits[:2])
        turn_messages = [self.history[0], *self.history[1:][-6:]]
        human_voice_rules = (
            f"{speech_style.prompt_directive}\n"
            "VOICE ACTING & SALES CLOSER RULES: Speak like a sharp, high-energy, fast-talking Indian sales problem-solver "
            "on a live business call — confident, crisp, direct, zero slow monologue, zero filler fluff! "
            "Give the instant direct answer or solution in 1 short punchy spoken sentence (max 2 brief sentences only if quoting multiple numbers), "
            "immediately followed by 1 sharp action or discovery question to move the deal forward. "
            "NEVER use markdown, bullet points, slashes ('/'), shorthand ('5N/6D', '₹14.99L', 'Rupees 1.45 Cr', 'Mon-Sat', 'p.a.'), "
            "dotted acronyms ('बी. एच. के.'), or parentheses/brackets like '(1680 sq ft)'. "
            "For English-paired numbers (two BHK, three BHK, Class five, three kilowatt), write English number words, NEVER 'तीन BHK'. "
            "Write prices, times, and dates the way a person says them naturally out loud.\n"
            "CALL CLOSING, HOLD & CALLBACK RULES:\n"
            "- If the caller asks to hold on or wait a moment ('hold on', 'ek minute ruko', 'wait a second'), reply briefly in 3 to 6 words that you are holding on the line and do NOT hang up.\n"
            "- If the caller says they are busy, driving, in a meeting, this is not the right time, or asks you to call back "
            "after X minutes/hours or at a specific time, confirm the callback time in 1 crisp polite sentence in the caller's language "
            "AND call schedule_callback (do NOT ask extra questions).\n"
            "- If the caller says goodbye, asks to hang up / cut the call, says not interested, or wrong number, "
            "say a super crisp polite goodbye of at most 8 words in the caller's language (no extra questions) AND call end_call."
        )
        if rag_context:
            turn_messages.append(
                LLMMessage(
                    role="system",
                    content=(
                        f"Verified Business Facts:\n{rag_context}\n"
                        "Answer strictly from Verified Business Facts — never invent prices, dates, or policies.\n"
                        f"{human_voice_rules}"
                    ),
                )
            )
        else:
            turn_messages.append(
                LLMMessage(
                    role="system",
                    content=(
                        "Never invent prices, dates, or policies; if a detail is unknown, warmly offer to connect with our team.\n"
                        f"{human_voice_rules}"
                    ),
                )
            )
        turn_messages.append(LLMMessage(role="user", content=user_text))

        active_tools = (
            self.tools.tool_schemas(self.call_ctx)
            if (needs_tool_schemas(user_text) or bool(self.call_ctx.custom_tools))
            else None
        )
        llm_t0 = time.perf_counter()
        llm_ttft_ms = 0
        used_llm = self.agent_config.llm_provider
        spoken_parts: list[str] = []
        tool_result_fallbacks: list[str] = []

        async def _emit_verbalized_clause(raw_clause: str) -> None:
            if on_clause is None or self._barge_in_event.is_set():
                return
            spoken = verbalize_for_speech(raw_clause, language=speech_style.tts_language)
            if spoken:
                await on_clause(spoken)

        async def _stream_llm(adapter: Any) -> tuple[str, int, list[dict[str, Any]]]:
            clause_buf = ""
            full_parts: list[str] = []
            tool_calls_by_index: dict[int, dict[str, Any]] = {}
            first_ttft: int | None = None
            async for chunk in adapter.stream_chat(
                turn_messages,
                tools=active_tools,
                temperature=0.35,
                max_tokens=95,
            ):
                if self._barge_in_event.is_set():
                    break
                if chunk.ttft_ms is not None and first_ttft is None:
                    first_ttft = int(round(chunk.ttft_ms))
                if chunk.delta:
                    full_parts.append(chunk.delta)
                    clause_buf += chunk.delta
                    if on_clause is not None:
                        ready, clause_buf = extract_ready_clauses(clause_buf, min_chars=16)
                        for clause in ready:
                            if self._barge_in_event.is_set():
                                break
                            await _emit_verbalized_clause(clause)
                if chunk.tool_calls:
                    assemble_streamed_tool_calls(tool_calls_by_index, chunk.tool_calls)

            tail = clause_buf.strip()
            if tail:
                await _emit_verbalized_clause(tail)

            assembled_tools = [
                tool_calls_by_index[idx] for idx in sorted(tool_calls_by_index.keys())
            ]
            return (
                "".join(full_parts).strip(),
                first_ttft or int(round((time.perf_counter() - llm_t0) * 1000.0)),
                assembled_tools,
            )

        (round_text, llm_ttft_ms, pending_tool_calls), used_llm = await self.llm_router.execute(
            _stream_llm
        )
        if round_text:
            spoken_parts.append(round_text)

        if pending_tool_calls:
            for tc in pending_tool_calls:
                _tname, tool_res = await self._execute_tool_call(tc)
                if tool_res is not None and tool_res.message and _tname not in ("end_call", "schedule_callback"):
                    tool_result_fallbacks.append(tool_res.message)

        # Track explicit Smart Hold Grace ("hold on / ek minute ruko") so watchdog waits 30s instead of 10s
        if detect_explicit_hold_request(user_text):
            self.call_ctx.hold_grace_active = True
        else:
            self.call_ctx.hold_grace_active = False

        # Deterministic safety net: if the caller unmistakably asked for a callback or hang-up
        # and a fast LLM replied warmly in text without emitting the tool call, still execute it!
        if not self.call_ctx.should_end_call:
            if detect_explicit_callback_request(user_text):
                await self.tools.schedule_callback(
                    self.call_ctx,
                    callback_time_text=user_text,
                    reason=f"Caller requested callback: {user_text[:180]}",
                )
            else:
                explicit_end_reason = detect_explicit_hangup_reason(user_text)
                if explicit_end_reason:
                    await self.tools.end_call(self.call_ctx, reason=explicit_end_reason)

        agent_text = " ".join(spoken_parts).strip()
        if not agent_text and self.call_ctx.should_end_call:
            agent_text = build_localized_goodbye(
                speech_style.tts_language,
                self.call_ctx.ended_reason or "COMPLETED",
                self.call_ctx.callback_scheduled_at_ist,
            )
            await _emit_verbalized_clause(agent_text)
        elif not agent_text and tool_result_fallbacks:
            agent_text = " ".join(tool_result_fallbacks).strip()
            await _emit_verbalized_clause(agent_text)
        if not agent_text:
            agent_text = (
                "Could you please tell me a bit more? I am here to help."
                if speech_style.tts_language.startswith("en")
                else (
                    "જી, કૃપા કરીને થોડું વધુ જણાવો, હું તમારી મદદ માટે તૈયાર છું."
                    if speech_style.tts_language.startswith("gu")
                    else "जी, कृपया थोड़ा और बताइए, मैं आपकी मदद करने के लिए तैयार हूँ।"
                )
            )
            await _emit_verbalized_clause(agent_text)

        self._stt_seconds_used += max(0.5, len(audio_bytes) / (16000.0 * 2.0))
        self._llm_input_tokens_used += max(40, sum(len(m.content) for m in turn_messages) // 4)
        self._llm_output_tokens_used += max(10, len(agent_text) // 4)
        self._tts_chars_used += len(agent_text)
        self._last_stt_provider = used_stt
        self._last_llm_provider = used_llm

        total_ms = int(round((time.perf_counter() - turn_start) * 1000.0)) + vad_ms
        self.turn_latencies_ms.append(total_ms)
        self.history.append(LLMMessage(role="user", content=user_text))
        self.history.append(LLMMessage(role="assistant", content=agent_text))

        self._turn_counter += 1
        self.turns.append(
            {
                "turnIndex": self._turn_counter,
                "speaker": "AGENT",
                "text": agent_text,
                "language": self.agent_config.language_primary,
                "ragMs": rag_ms,
                "llmTtftMs": llm_ttft_ms,
            }
        )

        return TurnOutput(
            user_text=user_text,
            agent_text=agent_text,
            audio_frames=[],
            vad_ms=vad_ms,
            stt_ms=stt_ms,
            rag_ms=rag_ms,
            llm_ttft_ms=llm_ttft_ms,
            tts_ttfb_ms=0,
            total_ms=total_ms,
            stt_provider=used_stt,
            llm_provider=used_llm,
            tts_provider=self._last_tts_provider or self.agent_config.tts_provider,
            interrupted=self._barge_in_event.is_set(),
        )

    async def finalize_call(self, *, ended_reason: str | None = None) -> dict[str, Any]:
        if self._finalized:
            return {"alreadyFinalized": True}
        self._finalized = True
        if self._started_marked:
            talknex_active_calls.labels(channel=self.call_ctx.channel).dec()
        if self.on_finalize is not None:
            try:
                self.on_finalize(self.call_ctx.call_record_id)
            except Exception as exc:
                logger.debug("on_finalize callback failed: %s", exc)

        duration_seconds = max(1, int(round(time.monotonic() - self._started_at)))
        qualification = await self.scorer.qualify(self.turns)
        p50_ms = (
            int(round(statistics.median(self.turn_latencies_ms)))
            if self.turn_latencies_ms
            else None
        )

        payload: dict[str, Any] = {
            "callRecordId": self.call_ctx.call_record_id,
            "organizationId": self.call_ctx.organization_id,
            "agentId": self.call_ctx.agent_id,
            "campaignId": self.call_ctx.campaign_id,
            "campaignLeadId": self.call_ctx.campaign_lead_id,
            "livekitRoomName": self.call_ctx.room_name,
            "channel": self.call_ctx.channel,
            "durationSeconds": duration_seconds,
            "sttProvider": self._last_stt_provider or self.agent_config.stt_provider,
            "llmProvider": self._last_llm_provider or self.agent_config.llm_provider,
            "ttsProvider": self._last_tts_provider or self.agent_config.tts_provider,
            "amdResult": "HUMAN",
            "endedReason": ended_reason or self.call_ctx.ended_reason or "COMPLETED",
            "latencyP50Ms": p50_ms,
            "turns": self.turns,
            "qualification": qualification.to_internal_payload(),
            "userId": self.user_id,
            "callerLabel": self.caller_label,
            "providerUsage": {
                "sttAdapter": self._last_stt_provider or self.agent_config.stt_provider,
                "sttSeconds": round(self._stt_seconds_used, 2),
                "llmAdapter": self._last_llm_provider or self.agent_config.llm_provider,
                "llmInputTokens": self._llm_input_tokens_used,
                "llmOutputTokens": self._llm_output_tokens_used,
                "ttsAdapter": self._last_tts_provider or self.agent_config.tts_provider,
                "ttsCharacters": self._tts_chars_used,
            },
        }
        await self._post_internal("/api/v1/internal/voice/calls/completed", payload)
        return payload


async def fetch_runtime_providers(
    settings: Settings,
) -> dict[str, list[dict[str, Any]]] | None:
    """Fetch Super Admin ordered, quota-aware AI providers with decrypted keys."""
    url = f"{settings.internal_api_url.rstrip('/')}/api/v1/internal/voice/runtime-providers"
    try:
        async with httpx.AsyncClient(timeout=4.0) as client:
            resp = await client.get(
                url,
                headers={"X-TalkNex-Internal-Secret": settings.internal_service_secret},
            )
            if resp.status_code == 200:
                body = resp.json()
                data = body.get("data", body)
                if isinstance(data, dict):
                    return data
    except Exception as exc:
        logger.warning("Falling back to local env AI provider keys: %s", exc)
    return None


async def fetch_agent_runtime_config(
    settings: Settings,
    *,
    organization_id: str,
    agent_id: str | None,
) -> AgentRuntimeConfig:
    if agent_id:
        url = f"{settings.internal_api_url.rstrip('/')}/api/v1/internal/voice/agent-config"
        try:
            async with httpx.AsyncClient(timeout=4.0) as client:
                resp = await client.get(
                    url,
                    params={"agentId": agent_id, "organizationId": organization_id},
                    headers={"X-TalkNex-Internal-Secret": settings.internal_service_secret},
                )
                if resp.status_code == 200:
                    body = resp.json()
                    data = body.get("data", body)
                    vc = data.get("voiceConfig") if isinstance(data.get("voiceConfig"), dict) else {}
                    mic_sens = str(vc.get("micSensitivity") or "NORMAL").upper()
                    iso_prof = resolve_isolation_profile(mic_sens)
                    default_speech_rms = iso_prof.min_speech_rms
                    default_barge_rms = iso_prof.min_barge_in_rms
                    return AgentRuntimeConfig(
                        agent_id=agent_id,
                        organization_id=organization_id,
                        name=str(data.get("name") or "TalkNex AI Agent"),
                        language_primary=str(data.get("languagePrimary") or "hi-IN"),
                        system_prompt=str(
                            data.get("systemPrompt")
                            or AgentRuntimeConfig.system_prompt
                        ),
                        greeting_message=str(
                            data.get("greetingMessage")
                            or AgentRuntimeConfig.greeting_message
                        ),
                        stt_provider=str(data.get("sttProvider") or settings.stt_provider),
                        llm_provider=str(data.get("llmProvider") or settings.llm_provider),
                        tts_provider=str(data.get("ttsProvider") or settings.tts_provider),
                        voice_id=str(data.get("voiceId") or "hi-IN-SwaraNeural"),
                        allow_whatsapp_transfer=bool(
                            data.get("allowWhatsAppTransfer", True)
                        ),
                        transfer_phone_number=data.get("transferPhoneNumber"),
                        voice_pitch_hz=max(-12, min(12, int(vc.get("pitchHz", 2)))),
                        voice_speed_percent=max(-25, min(40, int(vc.get("speedPercent", 18)))),
                        mic_sensitivity=mic_sens,
                        speech_min_rms=float(vc.get("speechMinRms", default_speech_rms)),
                        barge_in_min_rms=float(vc.get("bargeInMinRms", default_barge_rms)),
                        silence_end_ms=max(450, min(1400, int(vc.get("silenceEndMs", settings.wa_silence_end_ms)))),
                        incomplete_hold_ms=max(600, min(2500, int(vc.get("incompleteHoldMs", settings.wa_incomplete_hold_ms)))),
                    )
        except Exception as exc:
            logger.warning("Falling back to default AgentRuntimeConfig: %s", exc)

    return AgentRuntimeConfig(
        agent_id=agent_id,
        organization_id=organization_id,
        stt_provider=settings.stt_provider,
        llm_provider=settings.llm_provider,
        tts_provider=settings.tts_provider,
    )


@dataclass
class LiveCallState:
    """Centralized mutable state for one live call — eliminates all fragile nested nonlocal bindings."""

    active_turn_id: int = 0
    active_turn_cancel_event: asyncio.Event = field(default_factory=asyncio.Event)
    active_turn_task: asyncio.Task[None] | None = None
    is_ai_speaking: bool = False
    allow_barge_in: bool = True
    speech_active: bool = False
    speech_started_at: float = 0.0
    speech_rms_samples: list[float] = field(default_factory=list)
    noise_floor_rms: float = 180.0
    caller_nearfield_rms: float = 0.0
    last_ai_playback_ended_at: float = 0.0
    pending_pcm_chunks: list[bytes] = field(default_factory=list)
    pending_coalesce_task: asyncio.Task[None] | None = None
    pending_incomplete_pcm: bytes = b""
    pending_incomplete_hold_task: asyncio.Task[None] | None = None
    silence_reprompt_sent: bool = False
    silence_timer_task: asyncio.Task[None] | None = None
    call_ending: bool = False


class LiveTurnController:
    """Testable complete-sentence coalescer + strict single-turn epoch lock + silence watchdog."""

    def __init__(
        self,
        *,
        room_name: str,
        settings: Settings,
        clause_queue: asyncio.Queue[tuple[int, asyncio.Event, str | None]],
        run_turn: Callable[..., Awaitable[TurnOutput | None]],
        publish_data: Callable[[dict[str, Any]], Awaitable[None]],
        on_clear_audio: Callable[[], None],
        on_trigger_barge_in: Callable[[], None],
        on_language_detected: Callable[[str], Awaitable[None]] | None = None,
        on_should_end_call: Callable[[], Awaitable[None]] | None = None,
        should_end_call_check: Callable[[], bool] | None = None,
        get_language: Callable[[], str] | None = None,
        on_silence_hangup: Callable[[], None] | None = None,
        consume_hold_grace: Callable[[], bool] | None = None,
        silence_reprompt_sec: float | None = None,
        silence_hangup_sec: float | None = None,
        silence_hold_grace_sec: float | None = None,
        mic_sensitivity: str = "NORMAL",
        neural_audio_cleaned: bool = False,
        state: LiveCallState | None = None,
    ) -> None:
        self.room_name = room_name
        self.settings = settings
        self.isolation_profile = resolve_isolation_profile(
            mic_sensitivity,
            barge_in_min_ms=settings.vad_barge_in_min_ms,
        )
        self.speaker_lock = CallerVoiceprintLock(enabled=settings.speaker_lock_enabled)
        self.neural_audio_cleaned = neural_audio_cleaned
        self.clause_queue = clause_queue
        self.run_turn = run_turn
        self.publish_data = publish_data
        self.on_clear_audio = on_clear_audio
        self.on_trigger_barge_in = on_trigger_barge_in
        self.on_language_detected = on_language_detected
        self.on_should_end_call = on_should_end_call
        self.should_end_call_check = should_end_call_check
        self.get_language = get_language or (lambda: "hi-IN")
        self.on_silence_hangup = on_silence_hangup
        self.consume_hold_grace = consume_hold_grace
        self.silence_reprompt_sec = (
            float(silence_reprompt_sec)
            if silence_reprompt_sec is not None
            else float(settings.silence_reprompt_sec)
        )
        self.silence_hangup_sec = (
            float(silence_hangup_sec)
            if silence_hangup_sec is not None
            else float(settings.silence_hangup_sec)
        )
        self.silence_hold_grace_sec = (
            float(silence_hold_grace_sec)
            if silence_hold_grace_sec is not None
            else float(settings.silence_hold_grace_sec)
        )
        self.state = state or LiveCallState()

    def _cancel_silence_timer(self) -> None:
        st = self.state
        if st.silence_timer_task is not None and not st.silence_timer_task.done():
            st.silence_timer_task.cancel()
        st.silence_timer_task = None

    def notify_ai_playback_finished(self) -> None:
        """Arm the 10s+8s (or 30s Smart Hold Grace) caller silence watchdog once the AI finishes speaking."""
        st = self.state
        if st.call_ending or self.silence_reprompt_sec <= 0:
            return
        self._cancel_silence_timer()
        if st.silence_reprompt_sent:
            wait_sec = self.silence_hangup_sec
        elif self.consume_hold_grace is not None and self.consume_hold_grace():
            wait_sec = self.silence_hold_grace_sec
            logger.info("Armed %.1fs Smart Hold Grace watchdog room=%s", wait_sec, self.room_name)
        else:
            wait_sec = self.silence_reprompt_sec
        st.silence_timer_task = asyncio.create_task(self._silence_watchdog(wait_sec))

    async def _silence_watchdog(self, wait_sec: float) -> None:
        st = self.state
        try:
            await asyncio.sleep(wait_sec)
            if st.call_ending or st.speech_active or st.is_ai_speaking:
                return
            lang = self.get_language()
            if not st.silence_reprompt_sent:
                st.silence_reprompt_sent = True
                checkin = build_localized_silence_checkin(lang)
                logger.info("Caller silent for %.1fs room=%s — sending check-in", wait_sec, self.room_name)
                await self.publish_data(
                    {"type": "transcript", "speaker": "AGENT", "text": checkin}
                )
                await self.clause_queue.put(
                    (st.active_turn_id, st.active_turn_cancel_event, verbalize_for_speech(checkin, language=lang))
                )
                await self.clause_queue.put((st.active_turn_id, st.active_turn_cancel_event, None))
            else:
                st.call_ending = True
                if self.on_silence_hangup is not None:
                    self.on_silence_hangup()
                goodbye = build_localized_goodbye(lang, "SILENCE_TIMEOUT")
                logger.info("Caller remained silent room=%s — auto-hanging up", self.room_name)
                await self.publish_data(
                    {"type": "transcript", "speaker": "AGENT", "text": goodbye}
                )
                await self.clause_queue.put(
                    (st.active_turn_id, st.active_turn_cancel_event, verbalize_for_speech(goodbye, language=lang))
                )
                await self.clause_queue.put(
                    (st.active_turn_id, st.active_turn_cancel_event, END_CALL_SENTINEL)
                )
        except asyncio.CancelledError:
            pass

    def cancel_playback(self) -> None:
        self.state.active_turn_cancel_event.set()
        self.on_trigger_barge_in()
        if self.state.is_ai_speaking:
            self.state.last_ai_playback_ended_at = time.monotonic()
        self.state.is_ai_speaking = False
        while not self.clause_queue.empty():
            try:
                self.clause_queue.get_nowait()
            except asyncio.QueueEmpty:
                break
        try:
            self.on_clear_audio()
        except Exception:
            pass

    def begin_new_turn_epoch(self) -> tuple[int, asyncio.Event]:
        """Advance turn epoch, cancel any previous turn/hold task, and issue a fresh per-turn cancel event."""
        self.state.active_turn_id += 1
        if self.state.active_turn_task is not None and not self.state.active_turn_task.done():
            self.state.active_turn_task.cancel()
        self.state.active_turn_task = None
        if (
            self.state.pending_incomplete_hold_task is not None
            and not self.state.pending_incomplete_hold_task.done()
        ):
            self.state.pending_incomplete_hold_task.cancel()
        self.state.pending_incomplete_hold_task = None
        self.cancel_playback()
        fresh_cancel = asyncio.Event()
        self.state.active_turn_cancel_event = fresh_cancel
        return self.state.active_turn_id, fresh_cancel

    def on_audio_frame_rms(self, rms: float) -> bool:
        """Track ambient noise floor and evaluate Strict Near-Field Smart Barge-In while AI is speaking."""
        st = self.state
        if not st.speech_active and not st.is_ai_speaking and rms > 15.0:
            if rms < max(360.0, st.noise_floor_rms * 2.1):
                alpha = 0.03 if rms > st.noise_floor_rms else 0.08
                st.noise_floor_rms = min(260.0, max(70.0, st.noise_floor_rms * (1.0 - alpha) + rms * alpha))
            return False
        if not (st.is_ai_speaking and st.speech_active and st.allow_barge_in):
            return False
        st.speech_rms_samples.append(rms)
        elapsed_ms = (time.monotonic() - st.speech_started_at) * 1000.0
        if elapsed_ms < self.settings.vad_barge_in_min_ms:
            return False
        dyn_barge_thr = max(
            min(float(self.settings.vad_barge_in_min_rms), self.isolation_profile.min_barge_in_rms),
            min(460.0, st.noise_floor_rms * 2.2),
        )
        avg_rms = sum(st.speech_rms_samples) / max(1, len(st.speech_rms_samples))
        recent = st.speech_rms_samples[-6:]
        recent_avg = sum(recent) / max(1, len(recent))
        if avg_rms < dyn_barge_thr or recent_avg < dyn_barge_thr * 0.80:
            return False
        logger.info(
            "Smart near-field barge-in confirmed room=%s elapsed_ms=%.0f avg_rms=%.0f thr=%.0f",
            self.room_name,
            elapsed_ms,
            avg_rms,
            dyn_barge_thr,
        )
        self.cancel_playback()
        asyncio.create_task(self.publish_data({"type": "status", "state": "interrupted"}))
        return True

    def on_start_of_speech(self) -> None:
        st = self.state
        if st.call_ending:
            return
        st.speech_active = True
        st.silence_reprompt_sent = False
        self._cancel_silence_timer()
        st.speech_started_at = time.monotonic()
        st.speech_rms_samples = []
        if st.pending_coalesce_task is not None and not st.pending_coalesce_task.done():
            st.pending_coalesce_task.cancel()
        if (
            st.pending_incomplete_hold_task is not None
            and not st.pending_incomplete_hold_task.done()
        ):
            st.pending_incomplete_hold_task.cancel()

    def on_end_of_speech(self, seg_pcm: bytes) -> None:
        st = self.state
        st.speech_active = False
        if not seg_pcm:
            return
        st.pending_pcm_chunks.append(seg_pcm)
        if st.pending_coalesce_task is not None and not st.pending_coalesce_task.done():
            st.pending_coalesce_task.cancel()
        st.pending_coalesce_task = asyncio.create_task(self._flush_coalesced_utterance())

    async def _flush_incomplete_after_hold(self) -> None:
        st = self.state
        try:
            await asyncio.sleep(self.settings.vad_incomplete_hold_ms / 1000.0)
            if st.pending_incomplete_pcm and not st.speech_active:
                held = st.pending_incomplete_pcm
                st.pending_incomplete_pcm = b""
                held_rms = compute_pcm16_rms(held)
                new_tid, cancel_ev = self.begin_new_turn_epoch()
                st.active_turn_task = asyncio.create_task(
                    self._execute_turn(
                        new_tid,
                        cancel_ev,
                        held,
                        held_rms,
                        allow_incomplete_hold=False,
                    )
                )
        except asyncio.CancelledError:
            pass

    async def _execute_turn(
        self,
        turn_id: int,
        cancel_ev: asyncio.Event,
        pcm_bytes: bytes,
        mean_rms: float,
        *,
        allow_incomplete_hold: bool = True,
    ) -> None:
        st = self.state
        await self.publish_data({"type": "status", "state": "thinking"})
        incomplete_detected = False
        try:
            turn_t0 = time.perf_counter()
            first_clause_ms: list[int] = []

            async def _on_user_txt(u_text: str, s_ms: int) -> None:
                nonlocal incomplete_detected
                if turn_id != st.active_turn_id or cancel_ev.is_set():
                    return
                if (
                    allow_incomplete_hold
                    and is_incomplete_utterance(u_text)
                    and not st.pending_incomplete_pcm
                    and len(pcm_bytes) < 160000
                ):
                    incomplete_detected = True
                    st.pending_incomplete_pcm = pcm_bytes
                    logger.info(
                        "Holding incomplete utterance room=%s text=%r for %dms",
                        self.room_name,
                        u_text,
                        self.settings.vad_incomplete_hold_ms,
                    )
                    raise asyncio.CancelledError("INCOMPLETE_HOLD")
                await self.publish_data(
                    {
                        "type": "transcript",
                        "speaker": "USER",
                        "text": u_text,
                        "sttMs": s_ms,
                    }
                )

            async def _on_clause(clause: str) -> None:
                if turn_id != st.active_turn_id or cancel_ev.is_set():
                    return
                if not first_clause_ms:
                    first_clause_ms.append(int(round((time.perf_counter() - turn_t0) * 1000.0)))
                await self.clause_queue.put((turn_id, cancel_ev, clause))

            run_kwargs: dict[str, Any] = {
                "vad_ms": self.settings.vad_min_silence_ms,
                "mean_rms": mean_rms,
                "on_user_transcript": _on_user_txt,
                "on_clause": _on_clause,
            }
            if self.on_language_detected is not None:
                run_kwargs["on_language_detected"] = self.on_language_detected

            turn_out = await self.run_turn(pcm_bytes, **run_kwargs)
            if turn_id != st.active_turn_id or cancel_ev.is_set():
                return
            if turn_out is None:
                await self.publish_data({"type": "status", "state": "listening"})
                self.notify_ai_playback_finished()
                return

            ending_now = bool(
                self.should_end_call_check is not None and self.should_end_call_check()
            )
            if ending_now:
                st.call_ending = True
                self._cancel_silence_timer()
                await self.clause_queue.put((turn_id, cancel_ev, END_CALL_SENTINEL))
            else:
                await self.clause_queue.put((turn_id, cancel_ev, None))
            perceived_ms = first_clause_ms[0] if first_clause_ms else turn_out.total_ms
            logger.info(
                "Streaming turn done room=%s turn=%d stt=%s llm=%s tts=%s first_clause_ms=%d total_ms=%d user=%r",
                self.room_name,
                turn_id,
                turn_out.stt_provider,
                turn_out.llm_provider,
                turn_out.tts_provider,
                perceived_ms,
                turn_out.total_ms,
                turn_out.user_text[:80],
            )
            if turn_out.agent_text:
                await self.publish_data(
                    {
                        "type": "transcript",
                        "speaker": "AGENT",
                        "text": turn_out.agent_text,
                        "latencyMs": perceived_ms,
                        "sttMs": turn_out.stt_ms,
                        "ragMs": turn_out.rag_ms,
                        "llmTtftMs": turn_out.llm_ttft_ms,
                        "providers": {
                            "stt": turn_out.stt_provider,
                            "llm": turn_out.llm_provider,
                            "tts": turn_out.tts_provider,
                        },
                    }
                )
            if ending_now and self.on_should_end_call is not None and self.should_end_call_check is None:
                await self.on_should_end_call()
        except asyncio.CancelledError:
            if incomplete_detected:
                st.pending_incomplete_hold_task = asyncio.create_task(
                    self._flush_incomplete_after_hold()
                )
                await self.publish_data({"type": "status", "state": "listening"})
        except Exception as turn_exc:
            logger.exception("Voice turn failed in room %s: %s", self.room_name, turn_exc)
            await self.publish_data({"type": "status", "state": "listening"})

    async def _flush_coalesced_utterance(self) -> None:
        st = self.state
        try:
            await asyncio.sleep(self.settings.vad_coalesce_ms / 1000.0)
            if st.speech_active:
                return
            chunks = list(st.pending_pcm_chunks)
            st.pending_pcm_chunks = []
            had_incomplete_prefix = bool(st.pending_incomplete_pcm)
            if st.pending_incomplete_pcm:
                chunks.insert(0, st.pending_incomplete_pcm)
                st.pending_incomplete_pcm = b""
            if not chunks:
                return
            pcm_bytes = b"".join(chunks)
            mean_rms = compute_pcm16_rms(pcm_bytes)

            if st.is_ai_speaking and not st.allow_barge_in:
                return

            since_ai_ms = (time.monotonic() - st.last_ai_playback_ended_at) * 1000.0
            if (
                st.last_ai_playback_ended_at > 0
                and since_ai_ms < self.settings.vad_post_playback_echo_guard_ms
                and mean_rms < self.isolation_profile.min_barge_in_rms
            ):
                logger.debug(
                    "Dropped post-playback echo tail room=%s since_ms=%.0f rms=%.0f",
                    self.room_name,
                    since_ai_ms,
                    mean_rms,
                )
                return

            listen_floor = self.isolation_profile.min_speech_rms
            if len(pcm_bytes) < 4800 or mean_rms < listen_floor:
                logger.debug(
                    "Ignored distant/weak sound room=%s bytes=%d rms=%.0f thr=%.0f",
                    self.room_name,
                    len(pcm_bytes),
                    mean_rms,
                    listen_floor,
                )
                return

            # Primary Caller Voiceprint Lock (blocks nearby coworkers/crowd while letting caller speak softly)
            if self.neural_audio_cleaned and self.settings.speaker_lock_enabled:
                spk_ok, spk_sim, clarity = self.speaker_lock.verify_and_update(
                    pcm_bytes,
                    sim_threshold=self.isolation_profile.speaker_sim_threshold,
                    min_direct_clarity=self.isolation_profile.min_direct_clarity,
                    vad_prob=0.75,
                    is_barge_in=False,
                )
                if not spk_ok:
                    logger.info(
                        "Rejected non-caller background speech room=%s rms=%.0f spk_sim=%.2f clarity=%.2f",
                        self.room_name,
                        mean_rms,
                        spk_sim,
                        clarity,
                    )
                    return
                pcm_bytes = apply_speech_soft_agc(
                    pcm_bytes,
                    target_rms=self.isolation_profile.agc_target_rms,
                    max_gain_db=self.isolation_profile.agc_max_gain_db,
                )
                mean_rms = compute_pcm16_rms(pcm_bytes)

            if st.caller_nearfield_rms <= 0.0:
                st.caller_nearfield_rms = min(4000.0, max(220.0, mean_rms))
            else:
                st.caller_nearfield_rms = min(
                    4000.0, max(220.0, st.caller_nearfield_rms * 0.75 + mean_rms * 0.25)
                )

            logger.info(
                "Caller finished complete utterance room=%s pcm_bytes=%d rms=%.0f",
                self.room_name,
                len(pcm_bytes),
                mean_rms,
            )
            my_turn_id, cancel_ev = self.begin_new_turn_epoch()
            st.active_turn_task = asyncio.create_task(
                self._execute_turn(
                    my_turn_id,
                    cancel_ev,
                    pcm_bytes,
                    mean_rms,
                    allow_incomplete_hold=not had_incomplete_prefix,
                )
            )
        except asyncio.CancelledError:
            pass
        except Exception as exc:
            logger.exception("Utterance flush error in room %s: %s", self.room_name, exc)

    def close(self) -> None:
        st = self.state
        self._cancel_silence_timer()
        for t in (st.pending_coalesce_task, st.pending_incomplete_hold_task, st.active_turn_task):
            if t is not None and not t.done():
                t.cancel()
        self.cancel_playback()


async def livekit_entrypoint(ctx: Any) -> None:
    """LiveKit Agents JobContext entrypoint using Silero VAD (<100ms barge-in) + PG/Redis RAG."""
    from livekit import rtc  # type: ignore[import-untyped]
    from livekit.agents import AutoSubscribe  # type: ignore[import-untyped]
    from livekit.plugins import silero  # type: ignore[import-untyped]

    settings = get_settings()
    meta_raw = getattr(ctx.job, "metadata", "") or "{}"
    try:
        meta = json.loads(meta_raw)
    except json.JSONDecodeError:
        meta = {}

    organization_id = str(meta.get("organizationId") or "default-org")
    agent_id = meta.get("agentId")
    channel: VoiceChannelType = meta.get("channel") or "PSTN_SIP"
    call_record_id = str(meta.get("callRecordId") or ctx.room.name)

    pg_pool: asyncpg.Pool | None = None
    redis_client: aioredis.Redis | None = None
    try:
        pg_pool = await asyncpg.create_pool(
            dsn=settings.asyncpg_dsn,
            min_size=1,
            max_size=5,
            command_timeout=3.0,
        )
    except Exception as exc:
        logger.warning("LiveKit worker PostgreSQL pool unavailable: %s", exc)

    try:
        redis_client = aioredis.from_url(
            settings.redis_url,
            decode_responses=False,
            socket_connect_timeout=2.0,
            socket_timeout=2.0,
        )
        await redis_client.ping()
    except Exception as exc:
        logger.warning("LiveKit worker Redis unavailable: %s", exc)
        if redis_client is not None:
            await redis_client.aclose()
            redis_client = None

    cleaned_up = False
    sarvam_ws_session: SarvamPersistentWSSession | None = None

    async def _cleanup_resources(runner_ref: VoiceSessionRunner | None = None) -> None:
        nonlocal cleaned_up, pg_pool, redis_client, sarvam_ws_session
        if cleaned_up:
            return
        cleaned_up = True
        if sarvam_ws_session is not None:
            await sarvam_ws_session.close()
            sarvam_ws_session = None
        if runner_ref is not None:
            await runner_ref.finalize_call()
        if redis_client is not None:
            await redis_client.aclose()
            redis_client = None
        if pg_pool is not None:
            await pg_pool.close()
            pg_pool = None

    # Preload or reuse prewarmed Silero VAD tuned with higher activation threshold to reject room noise
    vad = getattr(ctx.proc, "userdata", {}).get("silero_vad") if hasattr(ctx, "proc") else None
    if vad is None:
        vad = silero.VAD.load(
            min_speech_duration=0.10,
            min_silence_duration=settings.vad_min_silence_ms / 1000.0,
            activation_threshold=settings.vad_activation_threshold,
        )

    # Fetch config & providers BEFORE connecting to LiveKit so track_subscribed never races!
    nested_meta = meta.get("metadata") if isinstance(meta.get("metadata"), dict) else {}
    agent_cfg, runtime_providers = await asyncio.gather(
        fetch_agent_runtime_config(settings, organization_id=organization_id, agent_id=agent_id),
        fetch_runtime_providers(settings),
    )
    if nested_meta.get("language"):
        agent_cfg.language_primary = str(nested_meta["language"])
    if nested_meta.get("voiceId"):
        agent_cfg.voice_id = str(nested_meta["voiceId"]).strip().lower()

    retriever = HybridRetriever(
        settings=settings,
        pg_pool=pg_pool,
        redis_client=redis_client,
    )
    tools = VoiceToolRegistry(settings=settings, retriever=retriever)
    call_ctx = VoiceCallContext(
        call_record_id=call_record_id,
        organization_id=organization_id,
        agent_id=agent_id,
        room_name=ctx.room.name,
        channel=channel,
        caller_number=str(meta.get("callerNumber") or ""),
        participant_identity=str(meta.get("participantIdentity") or "web-caller"),
        transfer_phone_number=agent_cfg.transfer_phone_number,
        campaign_id=meta.get("campaignId"),
        campaign_lead_id=meta.get("campaignLeadId"),
    )
    runner = VoiceSessionRunner(
        settings=settings,
        call_ctx=call_ctx,
        agent_config=agent_cfg,
        retriever=retriever,
        tools=tools,
        runtime_providers=runtime_providers,
        user_id=nested_meta.get("userId"),
        caller_label=nested_meta.get("callerLabel") or str(meta.get("callerNumber") or ""),
    )

    # 24kHz wideband AudioSource for crisp young Indian neural speech (matches Sarvam v3 & Edge Neural)
    OUT_SAMPLE_RATE = 24000
    audio_source = rtc.AudioSource(sample_rate=OUT_SAMPLE_RATE, num_channels=1)
    handled_track_sids: set[str] = set()
    call_state = LiveCallState()
    clause_queue: asyncio.Queue[tuple[int, asyncio.Event, str | None]] = asyncio.Queue()

    # Pre-warm a persistent Sarvam bulbul:v3 WebSocket session if Sarvam TTS is primary
    primary_tts_adapter = runner.tts_router.chain[0] if runner.tts_router.chain else None
    if isinstance(primary_tts_adapter, SarvamBulbulTTSAdapter) and primary_tts_adapter.api_key:
        sarvam_ws_session = SarvamPersistentWSSession(
            primary_tts_adapter.api_key,
            speaker=primary_tts_adapter._resolve_speaker(agent_cfg.voice_id),
            language=agent_cfg.language_primary,
            model=primary_tts_adapter.model,
            sample_rate=OUT_SAMPLE_RATE,
            pace=agent_cfg.sarvam_pace,
        )
        asyncio.create_task(sarvam_ws_session.connect())

    async def _publish_data(payload: dict[str, Any]) -> None:
        try:
            raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            await ctx.room.local_participant.publish_data(raw, reliable=True)
        except Exception as exc:
            logger.debug("LiveKit DataChannel publish skipped: %s", exc)

    def _clear_audio_queue() -> None:
        clear_fn = getattr(audio_source, "clear_queue", None)
        if callable(clear_fn):
            clear_fn()

    async def _delete_livekit_room_best_effort() -> None:
        """Ask LiveKit Server to tear down the room so PSTN SIP, WhatsApp, and WebRTC legs all hang up cleanly."""
        try:
            from livekit import api as lk_server_api  # type: ignore[import-untyped]

            lk_url = settings.livekit_url.replace("ws://", "http://").replace("wss://", "https://")
            lk_client = lk_server_api.LiveKitAPI(
                url=lk_url,
                api_key=settings.livekit_api_key,
                api_secret=settings.livekit_api_secret,
            )
            try:
                await lk_client.room.delete_room(
                    lk_server_api.DeleteRoomRequest(room=ctx.room.name)
                )
            finally:
                await lk_client.aclose()
        except Exception as del_exc:
            logger.debug("LiveKit room delete skipped for %s: %s", ctx.room.name, del_exc)

    async def _perform_graceful_hangup() -> None:
        """Wait for goodbye audio to finish draining, notify browser UI, finalize call DB, and hang up room."""
        reason = (runner.call_ctx.ended_reason or "COMPLETED").upper()
        cb_label = runner.call_ctx.callback_scheduled_at_ist
        if reason == "CALLBACK_SCHEDULED" and cb_label:
            ui_msg = f"Call ended · Callback scheduled for {cb_label}"
        elif reason == "SILENCE_TIMEOUT":
            ui_msg = "Call ended due to inactivity · Start a new call anytime"
        elif reason in ("NOT_INTERESTED", "WRONG_NUMBER"):
            ui_msg = "Call ended · Thank you for your time"
        else:
            ui_msg = f"Call ended · Thank you for speaking with {agent_cfg.name}"

        logger.info(
            "Graceful autonomous hang-up room=%s reason=%s callback=%s",
            ctx.room.name,
            reason,
            cb_label,
        )
        # Allow WebRTC playout jitter buffer to finish speaking the last syllable cleanly
        await asyncio.sleep(0.75)
        await _publish_data(
            {
                "type": "call_ended",
                "reason": reason,
                "callbackAtIst": cb_label,
                "message": ui_msg,
            }
        )
        await asyncio.sleep(0.20)
        turn_controller.close()
        await _cleanup_resources(runner)
        try:
            await ctx.room.disconnect()
        except Exception:
            pass
        await _delete_livekit_room_best_effort()

    async def _on_language_detected(detected_lang: str) -> None:
        agent_cfg.language_primary = detected_lang
        if sarvam_ws_session is not None and sarvam_ws_session.language != detected_lang:
            logger.info(
                "Adapting live TTS language room=%s %s -> %s",
                ctx.room.name,
                sarvam_ws_session.language,
                detected_lang,
            )
            await sarvam_ws_session.switch_language(detected_lang)

    def _mark_silence_timeout() -> None:
        runner.call_ctx.should_end_call = True
        runner.call_ctx.ended_reason = "SILENCE_TIMEOUT"

    def _consume_hold_grace() -> bool:
        if runner.call_ctx.hold_grace_active:
            runner.call_ctx.hold_grace_active = False
            return True
        return False

    turn_controller = LiveTurnController(
        room_name=ctx.room.name,
        settings=settings,
        clause_queue=clause_queue,
        run_turn=runner.run_turn_streaming,
        publish_data=_publish_data,
        on_clear_audio=_clear_audio_queue,
        on_trigger_barge_in=runner.trigger_barge_in,
        on_language_detected=_on_language_detected,
        on_should_end_call=_perform_graceful_hangup,
        should_end_call_check=lambda: runner.call_ctx.should_end_call,
        get_language=lambda: agent_cfg.language_primary,
        on_silence_hangup=_mark_silence_timeout,
        consume_hold_grace=_consume_hold_grace,
        mic_sensitivity=agent_cfg.mic_sensitivity,
        state=call_state,
    )

    async def _capture_pcm_chunks(
        pcm_payload: bytes,
        frame_sr: int,
        turn_id: int,
        cancel_ev: asyncio.Event,
        channels: int = 1,
    ) -> None:
        chunk_bytes = int(frame_sr * 0.02) * 2
        for offset in range(0, len(pcm_payload), chunk_bytes):
            if cancel_ev.is_set() or turn_id != call_state.active_turn_id:
                return
            chunk = pcm_payload[offset : offset + chunk_bytes]
            samples = len(chunk) // 2
            if samples > 0:
                rtc_frame = rtc.AudioFrame(
                    data=chunk,
                    sample_rate=frame_sr,
                    num_channels=channels,
                    samples_per_channel=samples,
                )
                await audio_source.capture_frame(rtc_frame)

    async def _stream_clause_to_speaker(
        clause: str, turn_id: int, cancel_ev: asyncio.Event
    ) -> None:
        """Synthesize a single clause via persistent Sarvam WS (or failover TTS) strictly within its turn epoch."""
        nonlocal sarvam_ws_session
        if cancel_ev.is_set() or turn_id != call_state.active_turn_id or not clause.strip():
            return
        call_state.is_ai_speaking = True
        await _publish_data({"type": "status", "state": "speaking"})
        try:
            if sarvam_ws_session is not None:
                try:
                    got_chunk = False
                    async for fr in sarvam_ws_session.synthesize_clause(
                        clause, cancel_event=cancel_ev
                    ):
                        if cancel_ev.is_set() or turn_id != call_state.active_turn_id:
                            return
                        got_chunk = True
                        runner._last_tts_provider = "sarvam_bulbul"
                        await _capture_pcm_chunks(
                            fr.audio_bytes, fr.sample_rate, turn_id, cancel_ev, fr.channels
                        )
                    if got_chunk:
                        return
                except Exception as ws_exc:
                    ws_err = str(ws_exc).lower()
                    if isinstance(ws_exc, ProviderQuotaExhaustedError) or (
                        "402" in ws_err
                        and (
                            "credit" in ws_err
                            or "http 402" in ws_err
                            or "payment" in ws_err
                            or "status 402" in ws_err
                        )
                    ):
                        breaker = runner.tts_router.get_breaker("sarvam_bulbul")
                        if breaker is not None:
                            await breaker.record_failure(immediate=True)
                        if sarvam_ws_session is not None:
                            await sarvam_ws_session.close()
                            sarvam_ws_session = None
                        logger.warning(
                            "Sarvam WS hit HTTP 402 / quota exhausted — tripped breaker OPEN & failing over to Edge Neural: %s",
                            ws_exc,
                        )
                    else:
                        logger.debug("Persistent Sarvam WS clause fallback: %s", ws_exc)

            async def _stream_lk_frame(fr: TTSAudioFrame) -> None:
                if cancel_ev.is_set() or turn_id != call_state.active_turn_id:
                    return
                await _capture_pcm_chunks(
                    strip_wav_header(fr.audio_bytes),
                    fr.sample_rate or OUT_SAMPLE_RATE,
                    turn_id,
                    cancel_ev,
                    fr.channels,
                )

            _frames, used_tts = await runner.synthesize_text(
                clause, sample_rate=OUT_SAMPLE_RATE, on_frame=_stream_lk_frame
            )
            runner._last_tts_provider = used_tts
            logger.info(
                "Streamed TTS clause room=%s provider=%s frames=%d",
                ctx.room.name,
                used_tts,
                len(_frames),
            )
        except asyncio.CancelledError:
            pass
        except Exception as synth_exc:
            logger.exception(
                "TTS clause synthesis failed in room=%s (clause=%r): %s",
                ctx.room.name,
                clause[:60],
                synth_exc,
            )

    async def _clause_player_worker() -> None:
        """Consumes streamed LLM clauses strictly matching active_turn_id so two replies NEVER overlap."""
        try:
            while True:
                item_turn_id, item_cancel_ev, clause = await clause_queue.get()
                if item_turn_id != call_state.active_turn_id or item_cancel_ev.is_set():
                    continue
                if clause == END_CALL_SENTINEL:
                    call_state.is_ai_speaking = False
                    call_state.last_ai_playback_ended_at = time.monotonic()
                    await _perform_graceful_hangup()
                    return
                if clause is None:
                    call_state.is_ai_speaking = False
                    call_state.last_ai_playback_ended_at = time.monotonic()
                    await _publish_data({"type": "status", "state": "listening"})
                    turn_controller.notify_ai_playback_finished()
                    continue
                try:
                    await _stream_clause_to_speaker(clause, item_turn_id, item_cancel_ev)
                except asyncio.CancelledError:
                    raise
                except Exception as player_exc:
                    logger.exception("Clause player error in room=%s: %s", ctx.room.name, player_exc)
                    call_state.is_ai_speaking = False
                    await _publish_data({"type": "status", "state": "listening"})
                if item_turn_id != call_state.active_turn_id or item_cancel_ev.is_set():
                    continue
                if clause_queue.empty():
                    call_state.is_ai_speaking = False
                    call_state.last_ai_playback_ended_at = time.monotonic()
                    await _publish_data({"type": "status", "state": "listening"})
        except asyncio.CancelledError:
            call_state.is_ai_speaking = False

    player_task = asyncio.create_task(_clause_player_worker())

    async def _handle_track(track: rtc.Track) -> None:
        track_sid = getattr(track, "sid", None) or str(id(track))
        if track_sid in handled_track_sids:
            return
        handled_track_sids.add(track_sid)
        logger.info("Listening to caller audio track sid=%s room=%s", track_sid, ctx.room.name)

        audio_stream = rtc.AudioStream(track, sample_rate=16000, num_channels=1)
        vad_stream = vad.stream()
        track_denoiser = create_audio_denoiser(settings.noise_cancel_provider)
        denoiser_is_noop = getattr(track_denoiser, "provider_name", "") == "off"
        turn_controller.neural_audio_cleaned = not denoiser_is_noop

        async def _pump_audio() -> None:
            nonlocal denoiser_is_noop
            slow_denoise_streak = 0
            try:
                async for event in audio_stream:
                    frame_bytes = bytes(event.frame.data)
                    if denoiser_is_noop:
                        cleaned_bytes = frame_bytes
                    else:
                        t_den = time.monotonic()
                        cleaned_bytes, _den_prob = await asyncio.to_thread(
                            track_denoiser.process_pcm16, frame_bytes, 16000
                        )
                        den_ms = (time.monotonic() - t_den) * 1000.0
                        if den_ms > 25.0:
                            slow_denoise_streak += 1
                            if slow_denoise_streak >= 15:
                                logger.warning(
                                    "Audio denoiser lagging realtime (%.1fms/frame) in room=%s — "
                                    "auto-bypassing to preserve real-time Silero VAD",
                                    den_ms,
                                    ctx.room.name,
                                )
                                denoiser_is_noop = True
                                turn_controller.neural_audio_cleaned = False
                        else:
                            slow_denoise_streak = 0
                    if not cleaned_bytes:
                        continue
                    rms = compute_pcm16_rms(cleaned_bytes)
                    turn_controller.on_audio_frame_rms(rms)
                    n_samples = len(cleaned_bytes) // 2
                    if n_samples > 0:
                        denoised_frame = rtc.AudioFrame(
                            data=cleaned_bytes[: n_samples * 2],
                            sample_rate=16000,
                            num_channels=1,
                            samples_per_channel=n_samples,
                        )
                        vad_stream.push_frame(denoised_frame)
            except Exception as exc:
                logger.warning("Audio pump ended for room %s: %s", ctx.room.name, exc)
            finally:
                vad_stream.end_input()

        pump_task = asyncio.create_task(_pump_audio())
        try:
            async for vad_event in vad_stream:
                evt_name = str(getattr(vad_event, "type", "")).upper()
                if "START_OF_SPEECH" in evt_name:
                    turn_controller.on_start_of_speech()
                elif "END_OF_SPEECH" in evt_name:
                    frames = getattr(vad_event, "frames", []) or []
                    seg_pcm = b"".join(bytes(f.data) for f in frames)
                    turn_controller.on_end_of_speech(seg_pcm)
        except Exception as track_exc:
            logger.exception("Audio track listener failed in room %s: %s", ctx.room.name, track_exc)
        finally:
            turn_controller.close()
            pump_task.cancel()
            player_task.cancel()
            await _cleanup_resources(runner)

    # Listen for live UI config toggles over DataChannel (Smart Interrupts On/Off & Live Voice Switch)
    @ctx.room.on("data_received")
    def on_data_received(packet: Any) -> None:
        try:
            raw = getattr(packet, "data", packet)
            msg = json.loads(bytes(raw).decode("utf-8"))
            if msg.get("type") == "config":
                if "allowBargeIn" in msg:
                    call_state.allow_barge_in = bool(msg["allowBargeIn"])
                    logger.info(
                        "Updated room=%s allow_barge_in=%s", ctx.room.name, call_state.allow_barge_in
                    )
                if msg.get("voiceId"):
                    new_voice = str(msg["voiceId"]).strip().lower()
                    agent_cfg.voice_id = new_voice
                    runner.agent_config.voice_id = new_voice
                    if sarvam_ws_session is not None:
                        asyncio.create_task(sarvam_ws_session.switch_speaker(new_voice))
                    logger.info("Switched live room=%s voice_id=%s", ctx.room.name, new_voice)
        except Exception:
            pass

    # CRITICAL: Register track_subscribed BEFORE ctx.connect() so we NEVER miss the caller's mic track!
    @ctx.room.on("track_subscribed")
    def on_track_subscribed(track: rtc.Track, _pub: Any, _participant: Any) -> None:
        if track.kind == rtc.TrackKind.KIND_AUDIO:
            asyncio.create_task(_handle_track(track))

    @ctx.room.on("participant_disconnected")
    def on_participant_disconnected(_participant: Any) -> None:
        if len(ctx.room.remote_participants) == 0:
            logger.info("Caller left room=%s — finalizing call record cleanly", ctx.room.name)
            turn_controller.close()
            player_task.cancel()
            asyncio.create_task(_cleanup_resources(runner))

    @ctx.room.on("disconnected")
    def on_disconnected(*_args: Any) -> None:
        turn_controller.close()
        player_task.cancel()
        asyncio.create_task(_cleanup_resources(runner))

    add_shutdown = getattr(ctx, "add_shutdown_callback", None)
    if callable(add_shutdown):
        async def _on_job_shutdown() -> None:
            turn_controller.close()
            player_task.cancel()
            await _cleanup_resources(runner)

        add_shutdown(_on_job_shutdown)

    await ctx.connect(auto_subscribe=AutoSubscribe.AUDIO_ONLY)

    # Also attach any caller audio tracks that were already present at connect time!
    for participant in ctx.room.remote_participants.values():
        for pub in participant.track_publications.values():
            if pub.track is not None and pub.track.kind == rtc.TrackKind.KIND_AUDIO:
                asyncio.create_task(_handle_track(pub.track))

    local_track = rtc.LocalAudioTrack.create_audio_track("talknex-agent-voice", audio_source)
    await ctx.room.local_participant.publish_track(local_track)

    asyncio.create_task(runner.mark_started())

    # Immediately speak greeting via streaming player queue while already listening!
    if agent_cfg.greeting_message:
        await _publish_data(
            {
                "type": "transcript",
                "speaker": "AGENT",
                "text": agent_cfg.greeting_message,
                "providers": {
                    "stt": runner.agent_config.stt_provider,
                    "llm": runner.agent_config.llm_provider,
                    "tts": runner.agent_config.tts_provider,
                },
            }
        )
        spoken_greeting = verbalize_for_speech(
            agent_cfg.greeting_message, language=agent_cfg.language_primary
        )
        await clause_queue.put(
            (call_state.active_turn_id, call_state.active_turn_cancel_event, spoken_greeting)
        )
        await clause_queue.put(
            (call_state.active_turn_id, call_state.active_turn_cancel_event, None)
        )


def _prewarm_worker(proc: Any) -> None:
    """Preload Silero VAD once per worker process with noise-resistant activation threshold."""
    try:
        from livekit.plugins import silero  # type: ignore[import-untyped]

        settings = get_settings()
        proc.userdata["silero_vad"] = silero.VAD.load(
            min_speech_duration=0.10,
            min_silence_duration=settings.vad_min_silence_ms / 1000.0,
            activation_threshold=settings.vad_activation_threshold,
        )
    except Exception as exc:
        logger.warning("Silero VAD prewarm skipped: %s", exc)


def run_livekit_worker() -> None:
    from livekit.agents import WorkerOptions, cli  # type: ignore[import-untyped]

    cli.run_app(
        WorkerOptions(
            entrypoint_fnc=livekit_entrypoint,
            prewarm_fnc=_prewarm_worker,
            agent_name="talknex-voice-agent",
        )
    )


if __name__ == "__main__":
    run_livekit_worker()
