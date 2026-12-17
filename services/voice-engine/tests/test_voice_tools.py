from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

from app.agent_worker import AgentRuntimeConfig, VoiceSessionRunner, needs_tool_schemas
from app.config import Settings
from app.main import create_app
from app.rag.hybrid_retriever import HybridRetriever
from app.tools.voice_tools import (
    BRAND_ASSET_ENUM,
    BRAND_ASSETS,
    VoiceCallContext,
    VoiceToolRegistry,
    build_localized_goodbye,
    compute_ist_callback_time,
    detect_explicit_callback_request,
    detect_explicit_hangup_reason,
    resolve_brand_assets,
)


class SpySIPClient:
    def __init__(self) -> None:
        self.calls: list[dict[str, Any]] = []

    async def transfer_sip_participant(
        self,
        *,
        room_name: str,
        participant_identity: str,
        transfer_to: str,
        play_dialtone: bool = True,
    ) -> dict[str, Any]:
        call = {
            "room_name": room_name,
            "participant_identity": participant_identity,
            "transfer_to": transfer_to,
            "play_dialtone": play_dialtone,
        }
        self.calls.append(call)
        return {"status": "transferred", "transferTo": transfer_to}


def _make_mock_http_client(recorded: list[tuple[str, dict[str, str], dict[str, Any]]]) -> httpx.AsyncClient:
    async def handler(request: httpx.Request) -> httpx.Response:
        import json

        body = json.loads(request.content.decode("utf-8")) if request.content else {}
        recorded.append((str(request.url), dict(request.headers), body))
        return httpx.Response(200, json={"ok": True, "received": True})

    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


@pytest.mark.asyncio
async def test_transfer_to_human_pstn_uses_sip_refer() -> None:
    settings = Settings(
        VOICE_SANDBOX_MODE=True,
        INTERNAL_API_URL="http://api.test:4000",
        INTERNAL_SERVICE_SECRET="test_internal_secret_1234567890",
    )
    sip_spy = SpySIPClient()
    http_calls: list[tuple[str, dict[str, str], dict[str, Any]]] = []
    http_client = _make_mock_http_client(http_calls)

    tools = VoiceToolRegistry(
        settings=settings,
        retriever=HybridRetriever(settings=settings),
        sip_client=sip_spy,
        http_client=http_client,
    )
    ctx = VoiceCallContext(
        call_record_id="call-pstn-1",
        organization_id="org-1",
        agent_id="agent-1",
        room_name="room-pstn-1",
        channel="PSTN_SIP",
        caller_number="+919820012345",
        transfer_phone_number="+919811122233",
    )

    result = await tools.transfer_to_human(ctx, reason="Caller wants senior sales advisor")

    assert result.ok is True
    assert result.data["transferMode"] == "SIP_REFER"
    assert len(sip_spy.calls) == 1
    assert sip_spy.calls[0]["transfer_to"] == "tel:+919811122233"
    assert len(http_calls) == 1
    assert http_calls[0][0].endswith("/api/v1/internal/voice/tools/transfer-human")
    assert http_calls[0][2]["transferMode"] == "SIP_REFER"
    await http_client.aclose()


@pytest.mark.asyncio
async def test_transfer_to_human_whatsapp_never_bridges_pstn() -> None:
    settings = Settings(
        VOICE_SANDBOX_MODE=True,
        INTERNAL_API_URL="http://api.test:4000",
        INTERNAL_SERVICE_SECRET="test_internal_secret_1234567890",
    )
    sip_spy = SpySIPClient()
    http_calls: list[tuple[str, dict[str, str], dict[str, Any]]] = []
    http_client = _make_mock_http_client(http_calls)

    tools = VoiceToolRegistry(
        settings=settings,
        retriever=HybridRetriever(settings=settings),
        sip_client=sip_spy,
        http_client=http_client,
    )
    ctx = VoiceCallContext(
        call_record_id="call-wa-1",
        organization_id="org-1",
        agent_id="agent-1",
        room_name="room-wa-1",
        channel="WHATSAPP",
        caller_number="+919820012345",
        transfer_phone_number="+919811122233",  # Must STILL NOT be bridged via SIP!
    )

    result = await tools.transfer_to_human(ctx, reason="WhatsApp caller requested live agent")

    assert result.ok is True
    assert result.data["transferMode"] == "WEBRTC_INBOX"
    # Meta policy guardrail: zero SIP REFER / PSTN bridge calls allowed on WhatsApp channel
    assert len(sip_spy.calls) == 0
    assert len(http_calls) == 1
    assert http_calls[0][0].endswith("/api/v1/internal/voice/tools/transfer-human")
    assert http_calls[0][2]["channel"] == "WHATSAPP"
    assert http_calls[0][2]["transferMode"] == "WEBRTC_INBOX"
    await http_client.aclose()


@pytest.mark.asyncio
async def test_full_sandbox_turn_and_finalize_call() -> None:
    settings = Settings(
        VOICE_SANDBOX_MODE=True,
        STT_PROVIDER="sandbox",
        LLM_PROVIDER="sandbox",
        TTS_PROVIDER="sandbox",
        INTERNAL_API_URL="http://api.test:4000",
        INTERNAL_SERVICE_SECRET="test_internal_secret_1234567890",
    )
    http_calls: list[tuple[str, dict[str, str], dict[str, Any]]] = []
    http_client = _make_mock_http_client(http_calls)

    retriever = HybridRetriever(settings=settings)
    tools = VoiceToolRegistry(settings=settings, retriever=retriever, http_client=http_client)
    ctx = VoiceCallContext(
        call_record_id="call-sandbox-1",
        organization_id="org-1",
        agent_id="agent-1",
        room_name="room-sandbox-1",
        channel="WEB_WEBRTC",
        caller_number="+919820012345",
    )
    cfg = AgentRuntimeConfig(
        agent_id="agent-1",
        organization_id="org-1",
        stt_provider="sandbox",
        llm_provider="sandbox",
        tts_provider="sandbox",
    )
    runner = VoiceSessionRunner(
        settings=settings,
        call_ctx=ctx,
        agent_config=cfg,
        retriever=retriever,
        tools=tools,
        http_client=http_client,
    )

    await runner.mark_started()
    turn = await runner.run_turn(
        b"TEXT:Mujhe 2 BHK ka price batao, mera budget 1.5 crore hai aur kal site visit book karna hai.",
        vad_ms=48,
    )
    assert turn.stt_provider == "sandbox"
    assert turn.llm_provider == "sandbox"
    assert turn.tts_provider == "sandbox"
    assert turn.vad_ms == 48
    assert len(turn.audio_frames) >= 1

    # Barge-in immediately interrupts TTS loop
    runner.trigger_barge_in()
    assert runner._barge_in_event.is_set() is True

    completed_payload = await runner.finalize_call()
    assert completed_payload["qualification"]["temperature"] == "HOT"
    assert completed_payload["qualification"]["languageDetected"] == "hinglish"
    assert any(url.endswith("/api/v1/internal/voice/calls/started") for url, _, _ in http_calls)
    assert any(url.endswith("/api/v1/internal/voice/calls/completed") for url, _, _ in http_calls)
    await http_client.aclose()


def test_internal_dispatch_requires_secret_and_metrics_endpoint() -> None:
    settings = Settings(
        VOICE_SANDBOX_MODE=True,
        INTERNAL_SERVICE_SECRET="super_secret_token_for_tests_32ch",
    )
    app = create_app(settings=settings)
    client = TestClient(app)

    health_resp = client.get("/health")
    assert health_resp.status_code == 200
    assert health_resp.json()["sandboxMode"] is True

    metrics_resp = client.get("/metrics")
    assert metrics_resp.status_code == 200
    assert "talknex_turn_latency_ms" in metrics_resp.text
    assert "talknex_rag_latency_ms" in metrics_resp.text

    unauth_resp = client.post(
        "/internal/dispatch",
        json={
            "callRecordId": "c1",
            "organizationId": "o1",
            "roomName": "r1",
            "channel": "PSTN_SIP",
        },
        headers={"X-TalkNex-Internal-Secret": "wrong-secret"},
    )
    assert unauth_resp.status_code == 401

    auth_resp = client.post(
        "/internal/dispatch",
        json={
            "callRecordId": "c1",
            "organizationId": "o1",
            "roomName": "r1",
            "channel": "PSTN_SIP",
        },
        headers={"X-TalkNex-Internal-Secret": "super_secret_token_for_tests_32ch"},
    )
    assert auth_resp.status_code == 200
    assert auth_resp.json()["dispatched"] is True


@pytest.mark.asyncio
async def test_capture_qualified_lead_validates_10_digit_confirmation_and_saves() -> None:
    settings = Settings(
        VOICE_SANDBOX_MODE=False,
        INTERNAL_API_URL="http://api.test:4000",
        INTERNAL_SERVICE_SECRET="test_internal_secret_1234567890",
    )
    http_calls: list[tuple[str, dict[str, str], dict[str, Any]]] = []
    http_client = _make_mock_http_client(http_calls)
    tools = VoiceToolRegistry(
        settings=settings,
        retriever=HybridRetriever(settings=settings),
        http_client=http_client,
    )
    ctx = VoiceCallContext(
        call_record_id="call-ess-1",
        organization_id="org-ess",
        agent_id="agent-riya",
        room_name="room-ess-1",
        channel="WEB_WEBRTC",
        caller_number="web-webrtc",
    )

    # 1. Incomplete 9-digit number rejected cleanly
    bad_len = await tools.capture_qualified_lead(
        ctx,
        customer_name="Karan",
        phone_number="982501100",
        phone_confirmed=True,
        service_interest="Custom ERP",
    )
    assert bad_len.ok is False
    assert len(http_calls) == 0

    # 2. Valid 10-digit number without caller read-back confirmation returns read-back instruction
    unconfirmed = await tools.capture_qualified_lead(
        ctx,
        customer_name="Karan",
        phone_number="98250 11001",
        phone_confirmed=False,
        service_interest="Custom ERP",
    )
    assert unconfirmed.ok is False
    assert "98250, 11001" in unconfirmed.message
    assert len(http_calls) == 0

    # 3. Confirmed 10-digit number posts to /api/v1/internal/voice/tools/capture-lead and updates ctx.caller_number
    saved = await tools.capture_qualified_lead(
        ctx,
        customer_name="Karan Patel",
        phone_number="98250 11001",
        phone_confirmed=True,
        company_name="Shreeji Textiles",
        service_interest="Custom ERP",
        budget_range="₹3L–₹5L",
        timeline="2 months",
        preferred_slot="Tomorrow 4 PM",
        project_summary="Needs GST billing + inventory ERP for 3 branches.",
        lead_temperature="HOT",
    )
    assert saved.ok is True
    assert ctx.caller_number == "+919825011001"
    assert len(http_calls) == 1
    assert http_calls[0][0].endswith("/api/v1/internal/voice/tools/capture-lead")
    assert http_calls[0][2]["phoneNumber"] == "+919825011001"
    assert http_calls[0][2]["phoneConfirmed"] is True
    assert http_calls[0][2]["customerName"] == "Karan Patel"
    await http_client.aclose()


@pytest.mark.asyncio
async def test_schedule_callback_computes_ist_persists_and_arms_graceful_hangup() -> None:
    settings = Settings(
        VOICE_SANDBOX_MODE=False,
        INTERNAL_API_URL="http://api.test:4000",
        INTERNAL_SERVICE_SECRET="test_internal_secret_1234567890",
    )
    http_calls: list[tuple[str, dict[str, str], dict[str, Any]]] = []
    http_client = _make_mock_http_client(http_calls)
    tools = VoiceToolRegistry(
        settings=settings,
        retriever=HybridRetriever(settings=settings),
        http_client=http_client,
    )
    ctx = VoiceCallContext(
        call_record_id="call-cb-1",
        organization_id="org-ess",
        agent_id="agent-riya",
        room_name="room-cb-1",
        channel="PSTN_SIP",
        caller_number="+919825011001",
        campaign_id="camp-1",
        campaign_lead_id="lead-1",
    )

    # 1. Verify IST computation at 11:00 UTC (16:30 IST) + 2 hours -> 6:30 PM IST today
    fixed_utc = datetime(2026, 12, 5, 11, 0, 0, tzinfo=timezone.utc)
    target_ist, label_ist, delay_mins = compute_ist_callback_time(
        callback_time_text="call me after 2 hours", now_utc=fixed_utc
    )
    assert target_ist.hour == 18 and target_ist.minute == 30
    assert "6:30 PM IST" in label_ist
    assert delay_mins == 120

    # 2. Verify TRAI 9 PM IST guardrail pushes late-night callback to next morning 9:30 AM IST
    late_utc = datetime(2026, 12, 5, 15, 0, 0, tzinfo=timezone.utc)  # 20:30 IST
    late_target, late_label, _ = compute_ist_callback_time(delay_minutes=120, now_utc=late_utc)
    assert late_target.hour == 9 and late_target.minute == 30
    assert "tomorrow at 9:30 AM IST" in late_label

    # 3. Execute schedule_callback tool -> calls NestJS internal hook + sets should_end_call
    res = await tools.schedule_callback(
        ctx,
        delay_minutes=120,
        callback_time_text="after 2 hours",
        reason="Caller is driving right now",
        customer_name="Amit Shah",
    )
    assert res.ok is True
    assert ctx.should_end_call is True
    assert ctx.ended_reason == "CALLBACK_SCHEDULED"
    assert ctx.callback_scheduled_at_ist is not None
    assert len(http_calls) == 1
    assert http_calls[0][0].endswith("/api/v1/internal/voice/tools/schedule-callback")
    assert http_calls[0][2]["campaignLeadId"] == "lead-1"
    assert http_calls[0][2]["delayMinutes"] >= 1

    # 4. Verify end_call NEVER returns robotic English status string & localized goodbyes work in all 3 languages
    end_res = await tools.end_call(ctx, reason="CALLER_GOODBYE")
    assert end_res.ok is True
    assert end_res.message == ""
    assert "कॉलबैक" in build_localized_goodbye("hi-IN", "CALLBACK_SCHEDULED", "today at 6:30 PM IST")
    assert "કોલબેક" in build_localized_goodbye("gu-IN", "CALLBACK_SCHEDULED", "today at 6:30 PM IST")
    assert "scheduled a callback" in build_localized_goodbye("en-IN", "CALLBACK_SCHEDULED", "today at 6:30 PM IST")

    # 5. Deterministic safety-net detectors for fast LLMs
    assert detect_explicit_callback_request("I am driving right now, please call me after 2 hours") is True
    assert detect_explicit_callback_request("Abhi busy hoon, shaam ko call karo") is True
    assert detect_explicit_hangup_reason("Okay thanks, please hang up the call. Bye!") == "CALLER_GOODBYE"
    assert detect_explicit_hangup_reason("Not interested, call cut karo") == "NOT_INTERESTED"
    assert detect_explicit_hangup_reason("Wrong number") == "WRONG_NUMBER"
    assert detect_explicit_hangup_reason("What is the price of 3 BHK?") is None
    await http_client.aclose()


@pytest.mark.asyncio
async def test_send_whatsapp_brochure_schema_and_asset_forwarding() -> None:
    settings = Settings(
        VOICE_SANDBOX_MODE=False,
        INTERNAL_API_URL="http://api.test:4000",
        INTERNAL_SERVICE_SECRET="test_internal_secret_1234567890",
        NEXT_PUBLIC_SITE_URL="https://emperornexus.com",
    )
    http_calls: list[tuple[str, dict[str, str], dict[str, Any]]] = []
    http_client = _make_mock_http_client(http_calls)
    tools = VoiceToolRegistry(
        settings=settings,
        retriever=HybridRetriever(settings=settings),
        http_client=http_client,
    )
    ctx = VoiceCallContext(
        call_record_id="call-enx-1",
        organization_id="org-enx",
        agent_id="agent-riya-enx",
        room_name="room-enx-1",
        channel="WEB_WEBRTC",
        caller_number="+919825011001",
    )

    # 1. Tool schema exposes canonical EmperorNexus asset_type enum & caption
    schemas = tools.tool_schemas(ctx)
    brochure_schema = next(
        s["function"] for s in schemas if s["function"]["name"] == "send_whatsapp_brochure"
    )
    props = brochure_schema["parameters"]["properties"]
    assert set(props["asset_type"]["enum"]) == set(BRAND_ASSET_ENUM)
    assert "caption" in props

    # 2. Canonical BRAND_ASSETS resolution
    assert len(resolve_brand_assets("all_features")) == 3
    assert len(resolve_brand_assets("all_setup_guides")) == 2
    assert resolve_brand_assets("plan_brochure")[0]["mediaUrl"] == (
        "https://emperornexus.com/brand/emperornexus-plan-brochure.png"
    )
    assert resolve_brand_assets("plan_brochure_pdf")[0]["mediaType"] == "document"
    assert set(BRAND_ASSETS.keys()) == set(BRAND_ASSET_ENUM)

    # 3. Direct tool invocations forward assetType & caption
    for asset_key in (
        "plan_brochure",
        "feature_voice_calls",
        "feature_ai_chat",
        "feature_script_api",
        "setup_script_embed",
        "setup_call_now",
        "all_features",
        "all_setup_guides",
    ):
        res = await tools.send_whatsapp_brochure(
            ctx,
            phone_number="+919825011001",
            asset_type=asset_key,
            caption=f"Here is {asset_key}",
        )
        assert res.ok is True
        _, _, body = http_calls[-1]
        assert body["assetType"] == asset_key
        assert body["caption"] == f"Here is {asset_key}"

    # 4. VoiceSessionRunner._execute_tool_call wires asset_type and caption cleanly
    runner = VoiceSessionRunner(
        settings=settings,
        call_ctx=ctx,
        agent_config=AgentRuntimeConfig(
            agent_id="agent-riya-enx",
            organization_id="org-enx",
            stt_provider="sandbox",
            llm_provider="sandbox",
            tts_provider="sandbox",
        ),
        retriever=HybridRetriever(settings=settings),
        tools=tools,
        http_client=http_client,
    )
    name, tool_res = await runner._execute_tool_call(
        {
            "function": {
                "name": "send_whatsapp_brochure",
                "arguments": (
                    '{"phone_number": "+919825011001", '
                    '"asset_type": "setup_call_now", '
                    '"caption": "4-step Call Now guide"}'
                ),
            }
        }
    )
    assert name == "send_whatsapp_brochure"
    assert tool_res is not None and tool_res.ok is True
    assert http_calls[-1][0].endswith("/api/v1/internal/voice/tools/send-whatsapp-brochure")
    assert http_calls[-1][2]["assetType"] == "setup_call_now"
    assert http_calls[-1][2]["caption"] == "4-step Call Now guide"

    # 5. Tool intent keywords cover pricing, plan, setup, guide, script, feature, image
    for utterance in (
        "EmperorNexus ke pricing plans batao",
        "Website script embed karne ki setup guide bhej do",
        "All features ke image WhatsApp par bhejo",
    ):
        assert needs_tool_schemas(utterance) is True

    await http_client.aclose()
