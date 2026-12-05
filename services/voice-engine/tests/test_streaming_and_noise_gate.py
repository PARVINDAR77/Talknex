from __future__ import annotations

import array

import pytest

from app.agent_worker import (
    compute_pcm16_rms,
    extract_ready_clauses,
    is_incomplete_utterance,
    is_noise_hallucination,
    is_pure_greeting,
    needs_tool_schemas,
)
from app.adapters.llm import GroqLLMAdapter
from app.adapters.stt import GroqWhisperSTTAdapter
from app.adapters.tts import SarvamBulbulTTSAdapter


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
    assert "allam-2-7b" in candidates
    assert "openai/gpt-oss-20b" in candidates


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
