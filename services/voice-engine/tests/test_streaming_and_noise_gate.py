from __future__ import annotations

import array
import asyncio

import pytest

from app.agent_worker import (
    END_CALL_SENTINEL,
    LiveCallState,
    LiveTurnController,
    TurnOutput,
    compute_pcm16_rms,
    extract_ready_clauses,
    is_incomplete_utterance,
    is_noise_hallucination,
    is_pure_greeting,
    needs_tool_schemas,
)
from app.adapters.llm import GroqLLMAdapter
from app.adapters.stt import GroqWhisperSTTAdapter
from app.adapters.tts import SarvamBulbulTTSAdapter, SarvamPersistentWSSession
from app.config import Settings
from app.speech_naturalizer import (
    detect_caller_language_style,
    verbalize_for_speech,
)


def test_compute_pcm16_rms_distinguishes_silence_from_near_speech() -> None:
    silence = b"\x00\x00" * 1600
    assert compute_pcm16_rms(silence) == 0.0

    loud_samples = array.array("h", [1200, -1200] * 800)
    assert compute_pcm16_rms(loud_samples.tobytes()) == pytest.approx(1200.0, abs=1.0)


def test_noise_hallucination_filter_rejects_background_artifacts_and_passes_real_queries() -> None:
    assert is_noise_hallucination("झाल", pcm_bytes_len=6000, mean_rms=300.0) is True
    assert is_noise_hallucination("यामी, यामी, यामी, यामी.", pcm_bytes_len=24000, mean_rms=800.0) is True
    assert is_noise_hallucination("Thanks for watching.", pcm_bytes_len=16000, mean_rms=900.0) is True
    assert is_noise_hallucination("random murmur", pcm_bytes_len=16000, mean_rms=150.0) is True

    # Real user utterances must ALWAYS pass
    assert is_noise_hallucination("3 BHK ka rate kya hai?", pcm_bytes_len=20000, mean_rms=900.0) is False
    assert is_noise_hallucination("Hello", pcm_bytes_len=8000, mean_rms=700.0) is False
    assert is_noise_hallucination("नमस्ते", pcm_bytes_len=9000, mean_rms=650.0) is False


def test_extract_ready_clauses_streams_hindi_and_english_sentences() -> None:
    clauses, rem = extract_ready_clauses(
        "3 BHK ₹1.08 करोड़ से शुरू है। क्या आप साइट विज़िट बुक करना चाहेंगे? जी "
    )
    assert clauses == [
        "3 BHK ₹1.08 करोड़ से शुरू है।",
        "क्या आप साइट विज़िट बुक करना चाहेंगे?",
    ]
    assert rem.strip() == "जी"


def test_greeting_and_tool_intent_gating_keeps_prompts_lean() -> None:
    assert is_pure_greeting("Namaste") is True
    assert is_pure_greeting("Hello ji") is True
    assert is_pure_greeting("What is the price of 3 BHK?") is False

    assert needs_tool_schemas("What is the price of 3 BHK?") is False
    assert needs_tool_schemas("Saturday 11 baje site visit book kar dijiye") is True
    assert needs_tool_schemas("WhatsApp par brochure bhej do") is True
    assert needs_tool_schemas("Transfer me to a human advisor") is True


def test_groq_candidate_models_prioritize_qwen_fast_then_fallbacks() -> None:
    adapter = GroqLLMAdapter("gsk_test")
    candidates = adapter._candidate_models()
    assert candidates[0] == "qwen/qwen3.8-27b"
    assert "openai/gpt-oss-20b" in candidates
    assert "openai/gpt-oss-120b" in candidates
    # Arabic-only allam-2-7b and unavailable 404 llama-3.1-8b-instant must NEVER be used!
    assert "allam-2-7b" not in candidates
    assert "llama-3.1-8b-instant" not in candidates
    tool_candidates = adapter._candidate_models(require_tools=True)
    assert tool_candidates == ["qwen/qwen3.8-27b", "openai/gpt-oss-20b", "openai/gpt-oss-120b"]


def test_incomplete_utterance_detector_holds_mid_sentence_pauses() -> None:
    assert is_incomplete_utterance("Okay, I'm so...") is True
    assert is_incomplete_utterance("मुझे जानना है कि") is True
    assert is_incomplete_utterance("I wanted to ask about") is True

    # Complete questions and pure greetings should NOT be held
    assert is_incomplete_utterance("3 BHK ka rate kya hai?") is False
    assert is_incomplete_utterance("Hello") is False
    assert is_incomplete_utterance("नमस्ते") is False


def test_groq_whisper_verbose_filter_rejects_low_confidence_hallucinations() -> None:
    hallucinated = {
        "text": "बोट आरम आरम ने लिनक सोलो नायर।",
        "segments": [
            {"text": "बोट आरम आरम ने लिनक सोलो नायर।", "no_speech_prob": 0.78, "avg_logprob": -1.15}
        ],
    }
    txt, conf = GroqWhisperSTTAdapter._filter_verbose_payload(hallucinated)
    assert txt == ""
    assert conf == 0.0

    real_speech = {
        "text": "3 BHK ka rate kya hai?",
        "segments": [
            {"text": "3 BHK ka rate kya hai?", "no_speech_prob": 0.05, "avg_logprob": -0.22}
        ],
    }
    txt2, conf2 = GroqWhisperSTTAdapter._filter_verbose_payload(real_speech)
    assert txt2 == "3 BHK ka rate kya hai?"
    assert conf2 > 0.9


def test_sarvam_default_female_voice_is_bright_young_priya_and_male_is_shubh() -> None:
    tts = SarvamBulbulTTSAdapter("sk_test")
    assert tts._resolve_speaker(None) == "priya"
    assert tts._resolve_speaker("hi-IN-SwaraNeural") == "priya"
    assert tts._resolve_speaker("ritu") == "ritu"
    assert tts._resolve_speaker("suhani") == "suhani"
    assert tts._resolve_speaker("vikram") == "shubh"
    assert tts._resolve_speaker("shubh") == "shubh"


def _make_loud_pcm(duration_ms: int = 400, amplitude: int = 1800) -> bytes:
    n_samples = int(16 * duration_ms)
    return array.array("h", [amplitude, -amplitude] * (n_samples // 2)).tobytes()


async def test_live_turn_controller_handles_first_utterance_after_greeting_without_error() -> None:
    cfg = Settings(vad_coalesce_ms=20, vad_incomplete_hold_ms=40, vad_post_playback_echo_guard_ms=10)
    queue: asyncio.Queue[tuple[int, asyncio.Event, str | None]] = asyncio.Queue()
    events: list[dict] = []
    calls: list[bytes] = []

    async def _fake_run_turn(pcm, *, vad_ms, mean_rms, on_user_transcript, on_clause):
        calls.append(pcm)
        await on_user_transcript("3 BHK ka rate kya hai?", 120)
        await on_clause("3 BHK 1.08 crore se shuru hai.")
        return TurnOutput(
            user_text="3 BHK ka rate kya hai?",
            agent_text="3 BHK 1.08 crore se shuru hai.",
            audio_frames=[],
            vad_ms=vad_ms,
            stt_ms=120,
            rag_ms=15,
            llm_ttft_ms=90,
            tts_ttfb_ms=0,
            total_ms=250,
            stt_provider="sarvam",
            llm_provider="groq",
            tts_provider="sarvam_bulbul",
            interrupted=False,
        )

    async def _pub(payload: dict) -> None:
        events.append(payload)

    ctrl = LiveTurnController(
        room_name="test-room",
        settings=cfg,
        clause_queue=queue,
        run_turn=_fake_run_turn,
        publish_data=_pub,
        on_clear_audio=lambda: None,
        on_trigger_barge_in=lambda: None,
    )
    # Simulate opening greeting on turn_id=0, then caller starts & finishes speaking
    await queue.put((0, ctrl.state.active_turn_cancel_event, "Namaste!"))
    ctrl.on_start_of_speech()
    ctrl.on_end_of_speech(_make_loud_pcm(400))
    await asyncio.sleep(0.12)

    assert len(calls) == 1
    assert ctrl.state.active_turn_id == 1
    assert any(e.get("speaker") == "USER" for e in events)
    assert any(e.get("speaker") == "AGENT" for e in events)
    queued_clauses: list[tuple[int, str | None]] = []
    while not queue.empty():
        tid, _ev, txt = queue.get_nowait()
        queued_clauses.append((tid, txt))
    assert (1, "3 BHK 1.08 crore se shuru hai.") in queued_clauses
    ctrl.close()


async def test_live_turn_controller_coalesces_mid_sentence_pause_into_single_turn() -> None:
    cfg = Settings(vad_coalesce_ms=60, vad_incomplete_hold_ms=50, vad_post_playback_echo_guard_ms=10)
    queue: asyncio.Queue[tuple[int, asyncio.Event, str | None]] = asyncio.Queue()
    received_pcms: list[bytes] = []

    async def _fake_run_turn(pcm, *, vad_ms, mean_rms, on_user_transcript, on_clause):
        received_pcms.append(pcm)
        await on_user_transcript("Hello mujhe 3 BHK ka rate jaanna hai", 100)
        await on_clause("3 BHK 1.08 crore se shuru hai.")
        return TurnOutput(
            user_text="Hello mujhe 3 BHK ka rate jaanna hai",
            agent_text="3 BHK 1.08 crore se shuru hai.",
            audio_frames=[],
            vad_ms=vad_ms,
            stt_ms=100,
            rag_ms=10,
            llm_ttft_ms=80,
            tts_ttfb_ms=0,
            total_ms=200,
            stt_provider="sarvam",
            llm_provider="groq",
            tts_provider="sarvam_bulbul",
            interrupted=False,
        )

    async def _pub(_payload: dict) -> None:
        return None

    ctrl = LiveTurnController(
        room_name="test-coalesce",
        settings=cfg,
        clause_queue=queue,
        run_turn=_fake_run_turn,
        publish_data=_pub,
        on_clear_audio=lambda: None,
        on_trigger_barge_in=lambda: None,
    )
    seg1 = _make_loud_pcm(300)
    seg2 = _make_loud_pcm(350)
    ctrl.on_start_of_speech()
    ctrl.on_end_of_speech(seg1)
    await asyncio.sleep(0.02)  # Caller pauses briefly (< 60ms coalesce window) and continues!
    ctrl.on_start_of_speech()
    ctrl.on_end_of_speech(seg2)
    await asyncio.sleep(0.15)

    assert len(received_pcms) == 1
    assert len(received_pcms[0]) == len(seg1) + len(seg2)
    ctrl.close()


async def test_live_turn_controller_holds_incomplete_utterance_once_then_answers() -> None:
    cfg = Settings(vad_coalesce_ms=20, vad_incomplete_hold_ms=50, vad_post_playback_echo_guard_ms=10)
    queue: asyncio.Queue[tuple[int, asyncio.Event, str | None]] = asyncio.Queue()
    attempts = 0
    replies: list[str] = []

    async def _fake_run_turn(pcm, *, vad_ms, mean_rms, on_user_transcript, on_clause):
        nonlocal attempts
        attempts += 1
        await on_user_transcript("Okay, I'm so...", 80)
        await on_clause("Please go ahead, I am listening.")
        replies.append("Please go ahead, I am listening.")
        return TurnOutput(
            user_text="Okay, I'm so...",
            agent_text="Please go ahead, I am listening.",
            audio_frames=[],
            vad_ms=vad_ms,
            stt_ms=80,
            rag_ms=5,
            llm_ttft_ms=50,
            tts_ttfb_ms=0,
            total_ms=140,
            stt_provider="sarvam",
            llm_provider="groq",
            tts_provider="sarvam_bulbul",
            interrupted=False,
        )

    async def _pub(_payload: dict) -> None:
        return None

    ctrl = LiveTurnController(
        room_name="test-incomplete",
        settings=cfg,
        clause_queue=queue,
        run_turn=_fake_run_turn,
        publish_data=_pub,
        on_clear_audio=lambda: None,
        on_trigger_barge_in=lambda: None,
    )
    ctrl.on_start_of_speech()
    ctrl.on_end_of_speech(_make_loud_pcm(400))
    await asyncio.sleep(0.22)

    # First attempt held once, second attempt after hold answered cleanly (no infinite loop!)
    assert attempts == 2
    assert len(replies) == 1
    ctrl.close()


async def test_live_turn_controller_epoch_lock_cancels_prior_turn_and_drops_stale_clauses() -> None:
    cfg = Settings(vad_coalesce_ms=20, vad_incomplete_hold_ms=50, vad_post_playback_echo_guard_ms=10)
    queue: asyncio.Queue[tuple[int, asyncio.Event, str | None]] = asyncio.Queue()
    cleared = 0

    def _clear() -> None:
        nonlocal cleared
        cleared += 1

    async def _pub(_payload: dict) -> None:
        return None

    async def _noop(*_args, **_kwargs):
        return None

    ctrl = LiveTurnController(
        room_name="test-epoch",
        settings=cfg,
        clause_queue=queue,
        run_turn=_noop,
        publish_data=_pub,
        on_clear_audio=_clear,
        on_trigger_barge_in=lambda: None,
    )
    t1, ev1 = ctrl.begin_new_turn_epoch()
    await queue.put((t1, ev1, "Old stale sentence"))
    t2, ev2 = ctrl.begin_new_turn_epoch()

    assert t2 == t1 + 1
    assert ev1.is_set() is True
    assert ev2.is_set() is False
    assert queue.empty() is True
    assert cleared >= 2
    ctrl.close()


def test_detect_caller_language_style_mirrors_english_hinglish_hindi_and_gujarati() -> None:
    en = detect_caller_language_style("What is the fee structure for class 5?", stt_language="en-IN")
    assert en.style == "english"
    assert en.tts_language == "en-IN"

    hinglish_roman = detect_caller_language_style("SG Highway par 3 BHK ka rate kitna hai?", stt_language="hi-IN")
    assert hinglish_roman.style == "hinglish"
    assert hinglish_roman.tts_language == "hi-IN"

    hinglish_mixed = detect_caller_language_style("जी मुझे 3 BHK flat का rate बताइए", stt_language="hi-IN")
    assert hinglish_mixed.style == "hinglish"
    assert hinglish_mixed.tts_language == "hi-IN"

    hindi_pure = detect_caller_language_style("जी कल सुबह ग्यारह बजे का समय तय कर दीजिए", stt_language="hi-IN")
    assert hindi_pure.style == "hindi"
    assert hindi_pure.tts_language == "hi-IN"

    guj = detect_caller_language_style("શનિવારે સાઇટ વિઝિટ બુક કરવી છે, સમય શું છે?", stt_language="gu-IN")
    assert guj.style == "gujarati"
    assert guj.tts_language == "gu-IN"


def test_verbalize_for_speech_removes_brackets_and_speaks_indian_currency_and_times() -> None:
    raw = "**3 BHK** (1680 sq ft) starts at ₹1.08 Crore. Visits: 10:00 AM - 7:00 PM at 8.55% p.a."
    hi = verbalize_for_speech(raw, language="hi-IN")
    assert "(" not in hi and ")" not in hi and "*" not in hi
    assert "1680 square feet" in hi
    assert "एक पॉइंट ज़ीरो आठ करोड़ रुपये" in hi
    assert "सुबह 10 बजे से शाम 7 बजे" in hi
    assert "आठ पॉइंट पचपन परसेंट per annum" in hi

    en = verbalize_for_speech("2 BHK (745 sq ft) is ₹72 Lakhs.", language="en-IN")
    assert "(" not in en and ")" not in en
    assert "seventy two lakh rupees" in en


async def test_sarvam_ws_switch_language_updates_target_language_cleanly() -> None:
    ws = SarvamPersistentWSSession("sk_test", speaker="priya", language="hi-IN")
    assert ws.language == "hi-IN"
    await ws.switch_language("en-IN")
    assert ws.language == "en-IN"
    await ws.switch_language("gu-IN")
    assert ws.language == "gu-IN"


def test_verbalize_fixes_bhk_lists_dotted_acronyms_and_all_15_industry_traps() -> None:
    # 1. Real Estate greeting & dotted Devanagari acronyms
    g1 = verbalize_for_speech(
        "नमस्ते! आप एस. जी. हाईवे पर 2, 3 या 4 BHK और तीन बी. एच. के. फ्लैट के बारे में जानकारी लेना चाहेंगे?",
        language="hi-IN",
    )
    assert "two, three या four BHK" in g1
    assert "three BHK" in g1
    assert "SG" in g1
    assert "बी." not in g1 and "तीन BHK" not in g1

    # 2. School admissions (Class ranges, Mon-Sat, yrs, 92%+, 22:1, ₹84K/yr)
    s = verbalize_for_speech(
        "Primary (Class 1–5) ₹84K/yr; 22:1 ratio; 92%+ in Class 10; Mon–Sat 9:30 AM–2:30 PM; 2026-27.",
        language="en-IN",
    )
    assert "Class one to five" in s
    assert "eighty four thousand rupees per year" in s
    assert "twenty two to one" in s
    assert "ninety two percent plus" in s
    assert "Monday to Saturday" in s
    assert "2026 to 27" in s

    # 3. Banking / EV / Solar / Travel / CA / Manufacturing / Logistics traps
    b = verbalize_for_speech(
        "Home Loan 8.60% p.a., ₹5L to ₹75L, 12–60 months, ≈ ₹21,854/mo. Empowered+ LR (55 kWh, 490 km, ADAS Level 2) ₹18.45L.",
        language="en-IN",
    )
    assert "eight point six percent per annum" in b
    assert "five lakh rupees to seventy five lakh rupees" in b
    assert "12 to 60 months" in b
    assert "twenty one thousand eight hundred fifty four rupees per month" in b
    assert "Empowered Plus Long Range" in b
    assert "fifty five kilowatt hour" in b
    assert "490 kilometer" in b
    assert "ADAS Level two" in b
    assert "eighteen point forty five lakh rupees" in b

    t = verbalize_for_speech(
        "Dubai 5N/6D ₹54,999, 4-star hotel, T+2 working days, GSTR-3B, ITR-1/ITR-4, HDPE/PP ₹104/kg, B2B 500g slab, 9 AM–9 PM IST.",
        language="hi-IN",
    )
    assert "five nights six days" in t
    assert "four star" in t
    assert "T plus two" in t
    assert "GSTR three B" in t
    assert "ITR one या ITR four" in t
    assert "HDPE या PP" in t
    assert "एक सौ चार रुपये प्रति किलो" in t
    assert "B two B" in t
    assert "500 gram" in t
    assert "सुबह 9 बजे से रात 9 बजे" in t
    assert "IST" not in t

    # 4. Prose em-dash becomes natural comma pause (never "to"/"से")
    em = verbalize_for_speech("This is Devika from Reservations — how may I assist?", language="en-IN")
    assert "Reservations, how may I assist?" in em
    em_hi = verbalize_for_speech("मैं अंजलि बोल रही हूँ — क्या आपको डॉक्टर अपॉइंटमेंट चाहिए?", language="hi-IN")
    assert "बोल रही हूँ, क्या आपको" in em_hi


def test_verbalize_eliminates_all_10_remaining_robotic_patterns_across_languages() -> None:
    # 1. Exact user-reported trap: "Rupees 1.45 Cr" / "INR 1.45 Cr" / bare "1.45 cr"
    assert verbalize_for_speech("Rupees 1.45 Cr", language="en-IN") == "one point forty five crore rupees"
    assert verbalize_for_speech("Rupees 1.45 Cr", language="hi-IN") == "एक पॉइंट पैंतालीस करोड़ रुपये"
    assert verbalize_for_speech("Rupees 1.45 Cr", language="gu-IN") == "એક પોઇન્ટ પિસ્તાળીસ કરોડ રૂપિયા"
    assert verbalize_for_speech("INR 1.08 Cr", language="en-IN") == "one point zero eight crore rupees"
    assert verbalize_for_speech("1.45 cr", language="en-IN") == "one point forty five crore"
    assert verbalize_for_speech("14.99L", language="hi-IN") == "चौदह पॉइंट निन्यानवे लाख"

    # 2. Indian lakh/thousand comma numbers & trailing '+' (never "रुपये+"!)
    ess_hi = verbalize_for_speech(
        "वेबसाइट ₹25,000 से और कस्टम ERP ₹5,00,000+ तक। हमारे 100+ प्रोजेक्ट्स हैं।",
        language="hi-IN",
    )
    assert "पच्चीस हज़ार रुपये" in ess_hi
    assert "पांच लाख रुपये से ज़्यादा" in ess_hi
    assert "सौ से ज़्यादा" in ess_hi
    assert "+" not in ess_hi

    ess_en = verbalize_for_speech("Projects start at ₹25,000 and custom ERP is ₹5,00,000+.", language="en-IN")
    assert "twenty five thousand rupees" in ess_en
    assert "five lakh rupees plus" in ess_en
    assert "+" not in ess_en

    # 3. Phone numbers spoken digit-by-digit (never "sixty three thousand")
    ph = verbalize_for_speech("Call us on +91 63591 20081 anytime.", language="en-IN")
    assert "six three five nine one, two zero zero eight one" in ph
    assert "63591" not in ph

    # 4. Emails & brand domains
    em = verbalize_for_speech("Email sales@emperorsmartsolutions.com or visit emperorsmartsolutions.com.", language="en-IN")
    assert "sales at emperor smart solutions dot com" in em
    assert "emperor smart solutions dot com" in em

    # 5. Dates, ordinals, month/day abbreviations, tech acronyms (UI/UX, ERP/CRM, iOS, vs, hrs/mins)
    tech = verbalize_for_speech(
        "UI/UX, ERP/CRM, iOS vs Android, Dec 2027, 1st floor, 15/08/2026, call after 2 hrs or 30 mins.",
        language="en-IN",
    )
    assert "U I U X" in tech
    assert "ERP and CRM" in tech
    assert "eye O S versus Android" in tech
    assert "December 2027" in tech
    assert "first floor" in tech
    assert "fifteen August 2026" in tech
    assert "2 hours" in tech
    assert "30 minutes" in tech
    assert "UI or UX" not in tech

    # 6. Dotted Devanagari tech acronyms
    dot = verbalize_for_speech("हम सी. आर. एम., ई. आर. पी. और ए. आई. सॉफ्टवेयर बनाते हैं।", language="hi-IN")
    assert "CRM" in dot and "ERP" in dot and "AI" in dot


def test_tool_intent_gating_detects_busy_callback_and_hangup_cues() -> None:
    assert needs_tool_schemas("I am busy right now, call me after 2 hours") is True
    assert needs_tool_schemas("Abhi driving kar raha hoon, baad mein call karo") is True
    assert needs_tool_schemas("अभी व्यस्त हूँ, दो घंटे बाद कॉल कीजिए") is True
    assert needs_tool_schemas("Okay thanks, please hang up now") is True
    assert needs_tool_schemas("Not interested, call cut karo") is True
    assert needs_tool_schemas("હવે મૂકો, પછી કોલ કરજો") is True


async def test_live_turn_controller_queues_end_call_sentinel_and_silence_watchdog() -> None:
    cfg = Settings(vad_coalesce_ms=15, vad_incomplete_hold_ms=30, vad_post_playback_echo_guard_ms=5)
    queue: asyncio.Queue[tuple[int, asyncio.Event, str | None]] = asyncio.Queue()
    events: list[dict] = []
    silence_flagged = False

    def _on_silence_hangup() -> None:
        nonlocal silence_flagged
        silence_flagged = True

    async def _pub(payload: dict) -> None:
        events.append(payload)

    async def _noop(*_args, **_kwargs):
        return None

    ctrl = LiveTurnController(
        room_name="test-silence",
        settings=cfg,
        clause_queue=queue,
        run_turn=_noop,
        publish_data=_pub,
        on_clear_audio=lambda: None,
        on_trigger_barge_in=lambda: None,
        get_language=lambda: "en-IN",
        on_silence_hangup=_on_silence_hangup,
        silence_reprompt_sec=0.05,
        silence_hangup_sec=0.05,
    )
    # 1. First silence -> gentle check-in
    ctrl.notify_ai_playback_finished()
    await asyncio.sleep(0.08)
    assert ctrl.state.silence_reprompt_sent is True
    assert silence_flagged is False
    items1 = []
    while not queue.empty():
        items1.append(queue.get_nowait()[2])
    assert any("still there" in (x or "").lower() for x in items1)

    # 2. Second silence after check-in finishes -> polite goodbye + END_CALL_SENTINEL
    ctrl.notify_ai_playback_finished()
    await asyncio.sleep(0.08)
    assert silence_flagged is True
    assert ctrl.state.call_ending is True
    items2 = []
    while not queue.empty():
        items2.append(queue.get_nowait()[2])
    assert END_CALL_SENTINEL in items2
    ctrl.close()


@pytest.mark.asyncio
async def test_circuit_breaker_uses_30min_cooldown_on_http_402_quota_vs_30s_transient() -> None:
    from app.adapters.circuit_breaker import CircuitBreaker, CircuitState

    now = [100.0]

    def _clock() -> float:
        return now[0]

    cb = CircuitBreaker(
        name="tts:sarvam_bulbul",
        failure_threshold=3,
        recovery_timeout_s=30.0,
        quota_cooldown_s=1800.0,
        clock=_clock,
    )
    # Quota exhaustion (HTTP 402 -> immediate=True) MUST stay OPEN for 30 minutes (1800s)
    await cb.record_failure(immediate=True)
    assert cb.state == CircuitState.OPEN
    now[0] += 600.0  # 10 minutes later -> STILL OPEN (no wasted 402 re-probes every 30s!)
    assert cb.state == CircuitState.OPEN
    now[0] += 1201.0  # 30m 1s later -> HALF_OPEN
    assert cb.state == CircuitState.HALF_OPEN
    await cb.record_success()
    assert cb.state == CircuitState.CLOSED

    # Transient errors recover after 30s as usual
    for _ in range(3):
        await cb.record_failure(immediate=False)
    assert cb.state == CircuitState.OPEN
    now[0] += 31.0
    assert cb.state == CircuitState.HALF_OPEN


@pytest.mark.asyncio
async def test_edge_neural_tts_uses_fast_rate_skips_punctuation_and_sarvam_uses_fast_pace() -> None:
    from app.adapters.tts import EdgeNeuralTTSAdapter

    edge = EdgeNeuralTTSAdapter()
    assert edge.rate == "+18%"
    assert edge.pitch == "+2Hz"

    # Punctuation-only clauses MUST yield zero frames cleanly without raising!
    frames = []
    async for fr in edge.synthesize_stream("... । !", language="hi-IN", sample_rate=48000):
        frames.append(fr)
    assert frames == []

    # Sarvam WS & REST adapters default to crisp smooth sales pace (1.15x)
    sarvam_ws = SarvamPersistentWSSession("sk_test", speaker="priya", language="hi-IN")
    assert sarvam_ws.pace == pytest.approx(1.15, abs=0.01)
    sarvam_rest = SarvamBulbulTTSAdapter("sk_test")
    assert sarvam_rest.pace == pytest.approx(1.15, abs=0.01)


def test_partial_phone_number_and_incomplete_utterance_detection() -> None:
    from app.agent_worker import is_partial_phone_number

    # Mid-mobile-number pauses (even when Whisper appends '.' or '।') MUST hold!
    assert is_partial_phone_number("Mera number hai 98765.") is True
    assert is_incomplete_utterance("Mera number hai 98765.") is True
    assert is_partial_phone_number("63591।") is True
    assert is_incomplete_utterance("63591।") is True
    assert is_partial_phone_number("nine eight seven six five") is True
    assert is_partial_phone_number("मेरा नंबर है छह तीन पांच नौ एक") is True
    assert is_partial_phone_number("My mobile number is") is True

    # Full 10-digit number and normal price/BHK queries must NOT be held!
    assert is_partial_phone_number("Mera number hai 9876543210") is False
    assert is_partial_phone_number("3 BHK ka rate 1.08 crore hai kya?") is False
    assert is_partial_phone_number("Website aur CRM dono banwana hai") is False


def test_groq_whisper_rejects_office_chatter_compression_and_no_speech_hallucinations() -> None:
    # Office chatter hallucination with elevated no_speech_prob=0.50 or compression_ratio=2.35
    chatter = {
        "text": "Thank you thank you thank you",
        "segments": [
            {
                "text": "Thank you thank you thank you",
                "no_speech_prob": 0.50,
                "avg_logprob": -0.40,
                "compression_ratio": 1.5,
            },
            {
                "text": "Subtitles by Amara",
                "no_speech_prob": 0.15,
                "avg_logprob": -0.35,
                "compression_ratio": 2.35,
            },
            {
                "text": "random murmur",
                "no_speech_prob": 0.10,
                "avg_logprob": -0.80,
                "compression_ratio": 1.1,
            },
        ],
    }
    txt, conf = GroqWhisperSTTAdapter._filter_verbose_payload(chatter)
    assert txt == ""
    assert conf == 0.0

    # Real near-field caller speech passes cleanly
    clean = {
        "text": "Website aur CRM dono banwana hai, kitna time lagega?",
        "segments": [
            {
                "text": "Website aur CRM dono banwana hai, kitna time lagega?",
                "no_speech_prob": 0.04,
                "avg_logprob": -0.21,
                "compression_ratio": 1.18,
            }
        ],
    }
    txt2, conf2 = GroqWhisperSTTAdapter._filter_verbose_payload(clean)
    assert txt2 == "Website aur CRM dono banwana hai, kitna time lagega?"
    assert conf2 > 0.90


def test_detect_explicit_hold_request_matches_multilingual_phrases_and_ignores_callbacks() -> None:
    from app.tools.voice_tools import detect_explicit_hold_request

    assert detect_explicit_hold_request("Hold on one second, let me check.") is True
    assert detect_explicit_hold_request("Ek minute ruko bhaiya") is True
    assert detect_explicit_hold_request("थोड़ा रुकिए लाइन पर रहिए") is True
    assert detect_explicit_hold_request("એક મિનિટ રોકાજો") is True
    assert detect_explicit_hold_request("Wait a moment please") is True

    # Callbacks & normal queries must NOT be misclassified as holds
    assert detect_explicit_hold_request("Call me after 2 hours, I am driving") is False
    assert detect_explicit_hold_request("Website aur CRM ka price kitna hai?") is False


@pytest.mark.asyncio
async def test_live_turn_controller_defaults_to_10s_8s_and_honors_30s_smart_hold_grace() -> None:
    cfg = Settings()
    assert cfg.silence_reprompt_sec == pytest.approx(10.0)
    assert cfg.silence_hangup_sec == pytest.approx(8.0)
    assert cfg.silence_hold_grace_sec == pytest.approx(30.0)

    queue: asyncio.Queue[tuple[int, asyncio.Event, str | None]] = asyncio.Queue()

    async def _pub(_payload: dict) -> None:
        return None

    async def _noop(*_args, **_kwargs):
        return None

    hold_flag = [True]

    def _consume_hold() -> bool:
        if hold_flag[0]:
            hold_flag[0] = False
            return True
        return False

    ctrl = LiveTurnController(
        room_name="test-smart-hold",
        settings=cfg,
        clause_queue=queue,
        run_turn=_noop,
        publish_data=_pub,
        on_clear_audio=lambda: None,
        on_trigger_barge_in=lambda: None,
        get_language=lambda: "hi-IN",
        consume_hold_grace=_consume_hold,
        silence_reprompt_sec=0.05,
        silence_hangup_sec=0.05,
        silence_hold_grace_sec=0.22,
    )
    ctrl.notify_ai_playback_finished()
    await asyncio.sleep(0.10)
    # 100ms > 50ms normal timer, but < 220ms hold grace -> must still be holding quietly!
    assert ctrl.state.silence_reprompt_sent is False
    await asyncio.sleep(0.18)
    # 280ms > 220ms -> check-in fired cleanly!
    assert ctrl.state.silence_reprompt_sent is True
    ctrl.close()
