from __future__ import annotations

import json

import pytest

from app.adapters.base import BaseLLMAdapter, LLMResponseChunk
from app.adapters.circuit_breaker import FailoverRouter
from app.qualification.scorer import LeadQualificationResult, LeadQualificationScorer


class MockJsonLLMAdapter(BaseLLMAdapter):
    provider_id = "mock_llm"

    def __init__(self, payload: str) -> None:
        self.payload = payload

    async def stream_chat(self, messages, *, tools=None, temperature=0.3, max_tokens=350):
        yield LLMResponseChunk(
            delta=self.payload, is_final=True, ttft_ms=10.0, provider_id=self.provider_id
        )


@pytest.mark.asyncio
async def test_qualify_hindi_hot_transcript() -> None:
    scorer = LeadQualificationScorer(sandbox_mode=True)
    transcript = [
        {"speaker": "AGENT", "text": "नमस्ते! क्या आप 2 BHK में रुचि रखते हैं?"},
        {
            "speaker": "USER",
            "text": "हाँ जी, मैं खुद निर्णय लेता हूँ। मेरा बजट ₹1.5 करोड़ है और मैं कल साइट विज़िट बुक करना चाहता हूँ।",
        },
    ]
    res = await scorer.qualify(transcript)
    assert isinstance(res, LeadQualificationResult)
    assert res.language_detected == "hi"
    assert res.temperature == "HOT"
    assert res.score >= 75
    assert res.budget is not None
    assert res.timeline == "Tomorrow"
    assert res.authority == "Primary Decision Maker"


@pytest.mark.asyncio
async def test_qualify_hinglish_transcript() -> None:
    scorer = LeadQualificationScorer(sandbox_mode=True)
    transcript = [
        {
            "speaker": "USER",
            "text": "Mujhe 3 BHK ka price batao, mera budget 2 crore hai aur kal site visit book karna hai.",
        }
    ]
    res = await scorer.qualify(transcript)
    assert res.language_detected == "hinglish"
    assert res.temperature == "HOT"
    assert res.score >= 75
    assert res.need == "3 BHK Residential Unit"
    assert res.timeline == "Tomorrow"


@pytest.mark.asyncio
async def test_qualify_gujarati_transcript() -> None:
    scorer = LeadQualificationScorer(sandbox_mode=True)
    transcript = [
        {
            "speaker": "USER",
            "text": "નમસ્તે, મારે 2 BHK ફ્લેટની કિંમત જાણવી છે. મારું બજેટ 85 લાખ છે અને આવતીકાલે સાઇટ વિઝિટ બુક કરવી છે.",
        }
    ]
    res = await scorer.qualify(transcript)
    assert res.language_detected == "gu"
    assert res.temperature in {"HOT", "WARM"}
    assert res.score >= 60
    assert res.budget is not None
    assert res.need == "2 BHK Residential Unit"


@pytest.mark.asyncio
async def test_qualify_english_cold_transcript() -> None:
    scorer = LeadQualificationScorer(sandbox_mode=True)
    transcript = [
        {
            "speaker": "USER",
            "text": "Not interested at all, please stop calling and remove my number.",
        }
    ]
    res = await scorer.qualify(transcript)
    assert res.language_detected == "en"
    assert res.temperature == "COLD"
    assert res.score < 40


@pytest.mark.asyncio
async def test_live_llm_json_extraction_and_malformed_fallback() -> None:
    valid_json = json.dumps(
        {
            "temperature": "HOT",
            "score": 91,
            "budget": "₹1.8 Cr",
            "authority": "Owner",
            "need": "3 BHK Penthouse",
            "timeline": "This Weekend",
            "language_detected": "hinglish",
            "summary": "Caller confirmed 1.8 Cr budget and requested weekend site visit.",
            "next_action": "Send WhatsApp pin and assign closer.",
        }
    )
    router_ok = FailoverRouter(
        category="llm",
        adapters=[MockJsonLLMAdapter(valid_json)],
        sandbox_mode=False,
    )
    scorer_ok = LeadQualificationScorer(llm_router=router_ok, sandbox_mode=False)
    res_ok = await scorer_ok.qualify("Mujhe 3 BHK weekend dekhna hai")
    assert res_ok.score == 91
    assert res_ok.temperature == "HOT"

    # Malformed LLM output cleanly falls back to multilingual heuristic
    router_bad = FailoverRouter(
        category="llm",
        adapters=[MockJsonLLMAdapter("not valid json {{{")],
        sandbox_mode=False,
    )
    scorer_bad = LeadQualificationScorer(llm_router=router_bad, sandbox_mode=False)
    res_fallback = await scorer_bad.qualify("Not interested, stop calling.")
    assert res_fallback.temperature == "COLD"
    assert res_fallback.language_detected == "en"
