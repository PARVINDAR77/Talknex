from __future__ import annotations

import asyncio
import json
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

from app.adapters.base import (
    BaseLLMAdapter,
    BaseRealtimeS2SAdapter,
    BaseSTTAdapter,
    BaseTTSAdapter,
    LLMResponseChunk,
    ProviderUnavailableError,
    S2SEvent,
    STTTranscript,
    TTSAudioFrame,
)
from app.adapters.circuit_breaker import CircuitState, FailoverRouter
from app.adapters.tts import strip_wav_header
from app.agent_worker import AgentRuntimeConfig, VoiceSessionRunner
from app.config import Settings
from app.main import create_app
from app.metrics import talknex_provider_failovers_total
from app.qualification.scorer import LeadQualificationScorer
from app.rag.hybrid_retriever import HybridRetriever
from app.tools.voice_tools import VoiceCallContext, VoiceToolRegistry


class FakeClock:
    def __init__(self, now: float = 100.0) -> None:
        self.now = now

    def __call__(self) -> float:
        return self.now

    def advance(self, seconds: float) -> None:
        self.now += seconds


@pytest.mark.asyncio
async def test_agent_only_transcript_scores_cold() -> None:
    scorer = LeadQualificationScorer(sandbox_mode=True)
    agent_only_turns = [
        {
            "speaker": "AGENT",
            "text": "Namaste! Our 2 BHK Powai flat is ₹1.45 Cr. Would you like to book a site visit tomorrow?",
        },
        {
            "speaker": "AGENT",
            "text": "Hello? Are you there? I can confirm your appointment right now.",
        },
    ]
    res = await scorer.qualify(agent_only_turns)
    assert res.temperature == "COLD"
    assert res.score <= 15
    assert "no customer response" in res.summary.lower()


@pytest.mark.asyncio
async def test_circuit_breaker_cancelled_error_does_not_wedge_half_open() -> None:
    class HangableAdapter(BaseLLMAdapter):
        provider_id = "groq"

        def __init__(self) -> None:
            self.fail_mode = True
            self.hang_mode = False

        async def stream_chat(self, messages, *, tools=None, temperature=0.3, max_tokens=350):
            if self.hang_mode:
                await asyncio.sleep(10)
            if self.fail_mode:
                raise ProviderUnavailableError("transient error")
            yield LLMResponseChunk(delta="recovered", is_final=True, ttft_ms=5.0, provider_id="groq")

    clock = FakeClock()
    adapter = HangableAdapter()
    router = FailoverRouter(
        category="llm",
        adapters=[adapter],
        sandbox_mode=False,
        failure_threshold=1,
        recovery_timeout_s=10.0,
        clock=clock,
    )
    breaker = router.get_breaker("groq")
    assert breaker is not None

    with pytest.raises(Exception):
        await router.execute(lambda a: a.complete_json([]))
    assert breaker.state == CircuitState.OPEN

    clock.advance(11.0)
    assert breaker.state == CircuitState.HALF_OPEN

    # Cancel half-open probe mid-flight
    adapter.hang_mode = True
    task = asyncio.create_task(router.execute(lambda a: a.complete_json([])))
    await asyncio.sleep(0.02)
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task

    # Half-open probe lock MUST NOT be wedged
    adapter.hang_mode = False
    adapter.fail_mode = False
    result, pid = await router.execute(lambda a: a.complete_json([]))
    assert result == "recovered"
    assert pid == "groq"
    assert breaker.state == CircuitState.CLOSED


@pytest.mark.asyncio
async def test_streamed_tool_calls_assembled_and_continued() -> None:
    class FragmentedToolLLMAdapter(BaseLLMAdapter):
        provider_id = "mock_llm"

        def __init__(self) -> None:
            self.round = 0

        async def stream_chat(self, messages, *, tools=None, temperature=0.3, max_tokens=350):
            self.round += 1
            if self.round == 1:
                yield LLMResponseChunk(
                    delta="",
                    tool_calls=[
                        {
                            "index": 0,
                            "id": "call_1",
                            "type": "function",
                            "function": {"name": "lookup_know", "arguments": '{"que'},
                        }
                    ],
                    ttft_ms=8.0,
                    provider_id=self.provider_id,
                )
                yield LLMResponseChunk(
                    delta="",
                    is_final=True,
                    tool_calls=[
                        {
                            "index": 0,
                            "function": {"name": "ledge", "arguments": 'ry": "2 BHK price"}'},
                        }
                    ],
                    provider_id=self.provider_id,
                )
            else:
                assert any(m.role == "tool" and m.name == "lookup_knowledge" for m in messages)
                yield LLMResponseChunk(
                    delta="2 BHK apartments start at ₹1.45 Cr.",
                    is_final=True,
                    ttft_ms=6.0,
                    provider_id=self.provider_id,
                )

    settings = Settings(VOICE_SANDBOX_MODE=True, STT_PROVIDER="sandbox", TTS_PROVIDER="sandbox")
    retriever = HybridRetriever(settings=settings)
    tools = VoiceToolRegistry(settings=settings, retriever=retriever)
    ctx = VoiceCallContext(
        call_record_id="call-tool-stream",
        organization_id="org-1",
        agent_id="agent-1",
        room_name="room-tool-stream",
        channel="WEB_WEBRTC",
    )
    runner = VoiceSessionRunner(
        settings=settings,
        call_ctx=ctx,
        agent_config=AgentRuntimeConfig(
            agent_id="agent-1",
            organization_id="org-1",
            stt_provider="sandbox",
            llm_provider="sandbox",
            tts_provider="sandbox",
        ),
        retriever=retriever,
        tools=tools,
    )
    runner.llm_router = FailoverRouter(
        category="llm", adapters=[FragmentedToolLLMAdapter()], sandbox_mode=False
    )

    out = await runner.run_turn(b"TEXT:Tell me 2 BHK price")
    assert "1.45 Cr" in out.agent_text
    assert any(ev["tool"] == "lookup_knowledge" for ev in ctx.tool_events)


@pytest.mark.asyncio
async def test_empty_user_transcript_skipped_from_turns() -> None:
    class BlankSTTAdapter(BaseSTTAdapter):
        provider_id = "blank_stt"

        async def transcribe(self, audio_bytes: bytes, *, language: str = "hi-IN", sample_rate: int = 16000):
            return STTTranscript(text="   ", language=language, provider_id=self.provider_id)

    settings = Settings(VOICE_SANDBOX_MODE=True)
    retriever = HybridRetriever(settings=settings)
    tools = VoiceToolRegistry(settings=settings, retriever=retriever)
    ctx = VoiceCallContext(
        call_record_id="call-empty-stt",
        organization_id="org-1",
        agent_id="agent-1",
        room_name="room-empty-stt",
        channel="PSTN_SIP",
    )
    runner = VoiceSessionRunner(
        settings=settings,
        call_ctx=ctx,
        agent_config=AgentRuntimeConfig(agent_id="agent-1", organization_id="org-1"),
        retriever=retriever,
        tools=tools,
    )
    runner.stt_router = FailoverRouter(
        category="stt", adapters=[BlankSTTAdapter()], sandbox_mode=False
    )

    out = await runner.run_turn(b"\x00\x00" * 160)
    assert out.user_text == ""
    assert all(t["speaker"] != "USER" for t in runner.turns)


def test_wav_header_stripped_before_pcm_frames() -> None:
    pcm = b"\x11\x22\x33\x44" * 100
    wav_header = (
        b"RIFF"
        + (36 + len(pcm)).to_bytes(4, "little")
        + b"WAVEfmt "
        + (16).to_bytes(4, "little")
        + (1).to_bytes(2, "little")
        + (1).to_bytes(2, "little")
        + (16000).to_bytes(4, "little")
        + (32000).to_bytes(4, "little")
        + (2).to_bytes(2, "little")
        + (16).to_bytes(2, "little")
        + b"data"
        + len(pcm).to_bytes(4, "little")
    )
    stripped = strip_wav_header(wav_header + pcm)
    assert stripped == pcm
    assert not stripped.startswith(b"RIFF")


@pytest.mark.asyncio
async def test_s2s_realtime_executed_and_failover_to_modular() -> None:
    class MockS2SAdapter(BaseRealtimeS2SAdapter):
        provider_id = "gemini_live"

        def __init__(self, should_fail: bool) -> None:
            self.should_fail = should_fail

        async def run_turn(self, audio_bytes, *, system_prompt, language="hi-IN", voice_id=None, tools=None):
            if self.should_fail:
                raise ProviderUnavailableError("S2S websocket dropped")
            assert tools and len(tools) >= 5
            yield S2SEvent(event_type="transcript", text="Namaste from S2S!", latency_ms=25.0, provider_id="gemini_live")
            yield S2SEvent(event_type="audio", audio_bytes=b"\x01\x02" * 320, latency_ms=25.0, provider_id="gemini_live")
            yield S2SEvent(event_type="turn_complete", provider_id="gemini_live")

    class OkSTT(BaseSTTAdapter):
        provider_id = "sarvam"

        async def transcribe(self, audio_bytes: bytes, *, language: str = "hi-IN", sample_rate: int = 16000):
            return STTTranscript(text="Hello modular", language=language, provider_id="sarvam")

    class OkLLM(BaseLLMAdapter):
        provider_id = "gemini_flash"

        async def stream_chat(self, messages, *, tools=None, temperature=0.3, max_tokens=350):
            yield LLMResponseChunk(delta="Fallback modular response", is_final=True, ttft_ms=10.0, provider_id="gemini_flash")

    class OkTTS(BaseTTSAdapter):
        provider_id = "azure_neural"

        async def synthesize_stream(self, text: str, *, voice_id=None, language="hi-IN", sample_rate=16000):
            yield TTSAudioFrame(audio_bytes=b"\x00\x00" * 320, ttfb_ms=10.0, provider_id="azure_neural")

    settings = Settings(VOICE_SANDBOX_MODE=False, LLM_PROVIDER="gemini_live")
    retriever = HybridRetriever(settings=settings)
    tools = VoiceToolRegistry(settings=settings, retriever=retriever)
    ctx = VoiceCallContext(
        call_record_id="call-s2s-1",
        organization_id="org-1",
        agent_id="agent-1",
        room_name="room-s2s-1",
        channel="WEB_WEBRTC",
    )
    runner = VoiceSessionRunner(
        settings=settings,
        call_ctx=ctx,
        agent_config=AgentRuntimeConfig(
            agent_id="agent-1",
            organization_id="org-1",
            stt_provider="sarvam",
            llm_provider="gemini_live",
            tts_provider="azure_neural",
        ),
        retriever=retriever,
        tools=tools,
    )

    # 1. Working S2S path
    runner.s2s_router = FailoverRouter(category="s2s", adapters=[MockS2SAdapter(should_fail=False)], sandbox_mode=False)
    s2s_out = await runner.run_turn(b"\x00\x00" * 320)
    assert s2s_out.llm_provider == "gemini_live"
    assert s2s_out.agent_text == "Namaste from S2S!"

    # 2. Failing S2S automatically fails over to modular STT+LLM+TTS
    runner.s2s_router = FailoverRouter(category="s2s", adapters=[MockS2SAdapter(should_fail=True)], sandbox_mode=False)
    runner.stt_router = FailoverRouter(category="stt", adapters=[OkSTT()], sandbox_mode=False)
    runner.llm_router = FailoverRouter(category="llm", adapters=[OkLLM()], sandbox_mode=False)
    runner.tts_router = FailoverRouter(category="tts", adapters=[OkTTS()], sandbox_mode=False)

    before = talknex_provider_failovers_total.labels(
        category="s2s", from_provider="gemini_live", to_provider=settings.llm_provider
    )._value.get()
    mod_out = await runner.run_turn(b"\x00\x00" * 320)
    after = talknex_provider_failovers_total.labels(
        category="s2s", from_provider="gemini_live", to_provider=settings.llm_provider
    )._value.get()
    assert mod_out.llm_provider == "gemini_flash"
    assert mod_out.agent_text == "Fallback modular response"
    assert after == before + 1


@pytest.mark.asyncio
async def test_pstn_transfer_passes_sip_refer_executed_flag_and_session_evicted() -> None:
    class DummySIP:
        async def transfer_sip_participant(self, **_kwargs):
            return {"status": "transferred"}

    recorded_bodies: list[dict[str, Any]] = []

    async def handler(request: httpx.Request) -> httpx.Response:
        recorded_bodies.append(json.loads(request.content.decode("utf-8")))
        return httpx.Response(200, json={"ok": True})

    http_client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    live_settings = Settings(VOICE_SANDBOX_MODE=False, INTERNAL_API_URL="http://api.test:4000")
    tools_live = VoiceToolRegistry(
        settings=live_settings,
        retriever=HybridRetriever(settings=live_settings),
        sip_client=DummySIP(),
        http_client=http_client,
    )
    ctx = VoiceCallContext(
        call_record_id="call-sip-flag",
        organization_id="org-1",
        agent_id="agent-1",
        room_name="room-sip-flag",
        channel="PSTN_SIP",
        transfer_phone_number="+919811122233",
    )
    await tools_live.transfer_to_human(ctx, reason="Escalation")
    assert recorded_bodies[-1]["sipReferExecuted"] is True

    # Sandbox mode sets sipReferExecuted = False
    sb_settings = Settings(VOICE_SANDBOX_MODE=True, INTERNAL_API_URL="http://api.test:4000")
    tools_sb = VoiceToolRegistry(
        settings=sb_settings,
        retriever=HybridRetriever(settings=sb_settings),
        sip_client=DummySIP(),
        http_client=http_client,
    )
    await tools_sb.transfer_to_human(ctx, reason="Sandbox escalation")
    assert recorded_bodies[-1]["sipReferExecuted"] is False
    await http_client.aclose()

    # Session eviction via /internal/dispatch -> /internal/calls/{id}/end
    app = create_app(settings=Settings(VOICE_SANDBOX_MODE=True, INTERNAL_SERVICE_SECRET="secret-32-chars-minimum-value-ok"))
    client = TestClient(app)
    headers = {"X-TalkNex-Internal-Secret": "secret-32-chars-minimum-value-ok"}
    d_resp = client.post(
        "/internal/dispatch",
        json={"callRecordId": "evict-1", "organizationId": "org-1", "roomName": "r-evict", "channel": "PSTN_SIP"},
        headers=headers,
    )
    assert d_resp.status_code == 200
    assert "evict-1" in app.state.engine.active_sessions

    e_resp = client.post("/internal/calls/evict-1/end", headers=headers)
    assert e_resp.status_code == 200
    assert "evict-1" not in app.state.engine.active_sessions


def test_prometheus_metrics_export_all_provider_series() -> None:
    app = create_app(settings=Settings(VOICE_SANDBOX_MODE=True))
    client = TestClient(app)
    resp = client.get("/metrics")
    assert resp.status_code == 200
    body = resp.text
    for metric_name in (
        "talknex_turn_latency_ms",
        "talknex_rag_latency_ms",
        "talknex_provider_failovers_total",
        "talknex_provider_circuit_breaker_state",
        "talknex_provider_request_latency_ms",
        "talknex_provider_errors_total",
        "talknex_active_calls",
    ):
        assert metric_name in body
