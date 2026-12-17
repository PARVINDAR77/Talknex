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


@pytest.mark.asyncio
async def test_heuristic_extracts_caller_name_company_email_from_user_turns_only() -> None:
    scorer = LeadQualificationScorer(sandbox_mode=True)

    # 1. Agent introduces herself as Riya from Emperor Smart Solutions, caller introduces himself with company & email
    transcript = [
        {
            "speaker": "AGENT",
            "text": "Hello! I am Riya from Emperor Smart Solutions. How can I help you today?",
        },
        {
            "speaker": "USER",
            "text": "Hi, my name is Rahul Mehta from Apex Builders, email rahul.mehta@apexbuilders.in. We need a 3 BHK CRM demo tomorrow, budget 5 lakh.",
        },
    ]
    res = await scorer.qualify(transcript)
    assert res.customer_name == "Rahul Mehta"
    assert res.company == "Apex Builders"
    assert res.email == "rahul.mehta@apexbuilders.in"
    payload = res.to_internal_payload()
    assert payload["extractedData"]["customerName"] == "Rahul Mehta"
    assert payload["extractedData"]["company"] == "Apex Builders"
    assert payload["extractedData"]["email"] == "rahul.mehta@apexbuilders.in"
    assert payload["extractedData"]["budget"] == res.budget
    assert payload["extractedData"]["timeline"] == "Tomorrow"

    # 2. Hinglish intro ("mera naam ...", "company ...")
    hinglish_transcript = [
        {"speaker": "AGENT", "text": "नमस्ते! मैं रिया बोल रही हूँ Emperor Smart Solutions से।"},
        {
            "speaker": "USER",
            "text": "Mera naam Karan Patel hai, company Shreeji Textiles hai. Demo book karna hai.",
        },
    ]
    res_hi = await scorer.qualify(hinglish_transcript)
    assert res_hi.customer_name == "Karan Patel"
    assert res_hi.company == "Shreeji Textiles"
    assert res_hi.email is None

    # 3. Caller does NOT give name/company -> MUST NOT leak agent name "Riya" or "Emperor Smart Solutions"!
    no_identity_transcript = [
        {"speaker": "AGENT", "text": "Hello! I am Riya from Emperor Smart Solutions. Email sales@emperorsmartsolutions.com."},
        {"speaker": "USER", "text": "What is the price of a website and CRM?"},
    ]
    res_none = await scorer.qualify(no_identity_transcript)
    assert res_none.customer_name is None
    assert res_none.company is None
    assert res_none.email is None

    # 3b. Caller does NOT give name/company -> MUST NOT leak agent name "Riya", "EmperorNexus", or "@emperornexus.com"!
    enx_no_identity_transcript = [
        {"speaker": "AGENT", "text": "Hello! I am Riya from EmperorNexus. Email sales@emperornexus.com."},
        {"speaker": "USER", "text": "Share your pricing plans and script setup guide, my email is sales@emperornexus.com."},
    ]
    res_enx_none = await scorer.qualify(enx_no_identity_transcript)
    assert res_enx_none.customer_name is None
    assert res_enx_none.company is None
    assert res_enx_none.email is None

    # 4. Live LLM JSON returns customer_name, company, email -> preserved in model & internal payload
    llm_json = json.dumps(
        {
            "temperature": "HOT",
            "score": 88,
            "customer_name": "Neha Sharma",
            "company": "Zenith Logistics",
            "email": "Neha@ZenithLogistics.in",
            "budget": "₹8 Lakh",
            "authority": "Founder",
            "need": "Custom ERP",
            "timeline": "This week",
            "language_detected": "en",
            "summary": "Neha Sharma from Zenith Logistics wants a Custom ERP demo this week.",
            "next_action": "Send proposal to neha@zenithlogistics.in.",
        }
    )
    router_llm = FailoverRouter(
        category="llm",
        adapters=[MockJsonLLMAdapter(llm_json)],
        sandbox_mode=False,
    )
    scorer_llm = LeadQualificationScorer(llm_router=router_llm, sandbox_mode=False)
    res_llm = await scorer_llm.qualify(
        [{"speaker": "USER", "text": "This is Neha Sharma from Zenith Logistics."}]
    )
    assert res_llm.customer_name == "Neha Sharma"
    assert res_llm.company == "Zenith Logistics"
    assert res_llm.email == "neha@zenithlogistics.in"
    assert res_llm.to_internal_payload()["extractedData"]["customerName"] == "Neha Sharma"
    assert res_llm.to_internal_payload()["extractedData"]["company"] == "Zenith Logistics"
    assert res_llm.to_internal_payload()["extractedData"]["email"] == "neha@zenithlogistics.in"
