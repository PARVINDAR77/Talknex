from __future__ import annotations

import array
import asyncio
import json
import math
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

from app.adapters import (
    CircuitState,
    EdgeNeuralTTSAdapter,
    GroqWhisperSTTAdapter,
    ProviderQuotaExhaustedError,
    SarvamBulbulTTSAdapter,
    SarvamSTTAdapter,
    TTSAudioFrame,
    build_stt_router,
    build_tts_router,
)
from app.agent_worker import (
    AgentRuntimeConfig,
    VoiceSessionRunner,
    build_ultra_short_goodbye,
    is_explicit_hangup_command,
)
from app.config import Settings
from app.main import create_app
from app.rag.hybrid_retriever import HybridRetriever
from app.tools.voice_tools import VoiceCallContext, VoiceToolRegistry
from app.whatsapp_webrtc_bridge import (
    EnergyUtteranceSegmenter,
    OutboundAIAudioTrack,
    WhatsAppWebRTCBridge,
    _build_audio_frame,
    audio_frame_to_pcm16_16k,
    inject_public_ip_candidate,
    resample_16k_to_48k,
    resample_48k_to_16k,
    resample_pcm16_mono,
)


def _make_sine_pcm16(sample_rate: int, duration_ms: int, freq_hz: float = 440.0, amp: int = 8000) -> bytes:
    n = int(sample_rate * (duration_ms / 1000.0))
    samples = array.array(
        "h",
        (int(amp * math.sin(2.0 * math.pi * freq_hz * i / sample_rate)) for i in range(n)),
    )
    return samples.tobytes()


class _FakeInboundAudioTrack:
    kind = "audio"

    def __init__(self, frames: list[Any]) -> None:
        self._queue: asyncio.Queue[Any] = asyncio.Queue()
        for f in frames:
            self._queue.put_nowait(f)

    async def recv(self) -> Any:
        item = await self._queue.get()
        if item is None:
            raise asyncio.CancelledError("fake track ended")
        return item


class _FakePeerConnection:
    def __init__(self, stun_url: str = "") -> None:
        self.stun_url = stun_url
        self.iceGatheringState = "complete"
        self.iceConnectionState = "new"
        self.localDescription: Any = None
        self.remoteDescription: Any = None
        self.tracks: list[Any] = []
        self.closed = False
        self._handlers: dict[str, list[Any]] = {}

    def on(self, event: str, handler: Any = None) -> Any:
        def _reg(fn: Any) -> Any:
            self._handlers.setdefault(event, []).append(fn)
            return fn

        if handler is not None:
            return _reg(handler)
        return _reg

    def emit(self, event: str, *args: Any) -> None:
        for fn in list(self._handlers.get(event, [])):
            fn(*args)

    def addTrack(self, track: Any) -> None:
        self.tracks.append(track)

    async def createOffer(self) -> Any:
        sdp = (
            "v=0\r\n"
            "o=- 1 2 IN IP4 172.18.0.5\r\n"
            "s=-\r\n"
            "t=0 0\r\n"
            "m=audio 40012 UDP/TLS/RTP/SAVPF 111\r\n"
            "c=IN IP4 172.18.0.5\r\n"
            "a=rtpmap:111 opus/48000/2\r\n"
            "a=candidate:1 1 udp 2122260223 172.18.0.5 40012 typ host\r\n"
        )
        return type("Offer", (), {"sdp": sdp, "type": "offer"})()

    async def createAnswer(self) -> Any:
        sdp = (
            "v=0\r\n"
            "o=- 1 2 IN IP4 172.18.0.5\r\n"
            "s=-\r\n"
            "t=0 0\r\n"
            "m=audio 40014 UDP/TLS/RTP/SAVPF 111\r\n"
            "c=IN IP4 172.18.0.5\r\n"
            "a=rtpmap:111 opus/48000/2\r\n"
            "a=candidate:1 1 udp 2122260223 172.18.0.5 40014 typ host\r\n"
        )
        return type("Answer", (), {"sdp": sdp, "type": "answer"})()

    async def setLocalDescription(self, desc: Any) -> None:
        self.localDescription = desc

    async def setRemoteDescription(self, desc: Any) -> None:
        self.remoteDescription = desc

    async def close(self) -> None:
        self.closed = True
        self.iceConnectionState = "closed"


def test_pcm_16k_48k_resampling_preserves_lengths_and_signal() -> None:
    pcm_16k = _make_sine_pcm16(16000, 20, freq_hz=440.0, amp=10000)
    assert len(pcm_16k) == 320 * 2  # 20ms @ 16kHz = 320 samples

    pcm_48k = resample_16k_to_48k(pcm_16k)
    assert len(pcm_48k) == 960 * 2  # 20ms @ 48kHz = 960 samples

    roundtrip_16k = resample_48k_to_16k(pcm_48k)
    assert len(roundtrip_16k) == 320 * 2

    # 24kHz TTS -> 48kHz WebRTC doubles sample count cleanly
    pcm_24k = _make_sine_pcm16(24000, 20, freq_hz=440.0, amp=6000)
    pcm_48k_from_24k = resample_pcm16_mono(pcm_24k, 24000, 48000)
    assert len(pcm_48k_from_24k) == 960 * 2


@pytest.mark.asyncio
async def test_outbound_ai_audio_track_resamples_and_clears_on_barge_in() -> None:
    track = OutboundAIAudioTrack(pacing=False)
    pcm_16k_40ms = _make_sine_pcm16(16000, 40, amp=9000)
    queued_bytes = track.enqueue_pcm(pcm_16k_40ms, sample_rate=16000)
    assert queued_bytes == 960 * 2 * 2
    assert track.is_speaking is True

    frame1 = await track.recv()
    assert frame1.sample_rate == 48000
    assert frame1.samples == 960
    assert frame1.pts == 0
    raw1 = bytes(frame1.planes[0])
    assert len(raw1) == 1920
    assert any(b != 0 for b in raw1)

    # Instant barge-in flush (<100ms): next frame MUST be pure silence
    track.clear_queue()
    assert track.is_speaking is False
    assert track.buffered_bytes == 0

    frame2 = await track.recv()
    assert frame2.pts == 960
    assert bytes(frame2.planes[0]) == b"\x00" * 1920


def test_energy_utterance_segmenter_barge_in_and_end_of_utterance() -> None:
    seg = EnergyUtteranceSegmenter(
        speech_rms_threshold=400.0,
        barge_in_rms_threshold=600.0,
        barge_in_min_ms=100,
        silence_end_ms=650,
        min_utterance_ms=300,
    )
    silence_20ms = b"\x00\x00" * 320
    loud_20ms = _make_sine_pcm16(16000, 20, amp=3000)

    barge_in_seen = False
    finalized: bytes | None = None

    # 1. Feed 400ms of customer speech while AI is speaking -> triggers barge-in
    for _ in range(20):
        bi, utt = seg.push_pcm(loud_20ms, is_ai_speaking=True)
        barge_in_seen = barge_in_seen or bi
        assert utt is None
    assert barge_in_seen is True

    # 2. Feed 700ms of silence -> finalizes complete utterance
    for _ in range(35):
        _bi, utt = seg.push_pcm(silence_20ms, is_ai_speaking=False)
        if utt is not None:
            finalized = utt
            break

    assert finalized is not None
    assert len(finalized) >= 320 * 2 * 15  # >= 300ms


def test_inject_public_ip_candidate_rewrites_private_docker_sdp() -> None:
    sdp = (
        "v=0\r\n"
        "c=IN IP4 172.18.0.5\r\n"
        "a=candidate:1 1 udp 2122260223 172.18.0.5 40020 typ host\r\n"
    )
    rewritten = inject_public_ip_candidate(sdp, "95.111.242.173")
    assert "c=IN IP4 95.111.242.173" in rewritten
    assert "95.111.242.173 40020 typ srflx raddr 172.18.0.5 rport 40020" in rewritten


@pytest.mark.asyncio
async def test_whatsapp_webrtc_bridge_full_outbound_and_inbound_lifecycle() -> None:
    settings = Settings(
        VOICE_SANDBOX_MODE=True,
        STT_PROVIDER="sandbox",
        LLM_PROVIDER="sandbox",
        TTS_PROVIDER="sandbox",
        NOISE_CANCEL_PROVIDER="off",
        NEURAL_VAD_ENABLED=False,
        INTERNAL_API_URL="http://api.test:4000",
        INTERNAL_SERVICE_SECRET="secret-min-32-chars-for-wa-bridge",
        PUBLIC_IP="95.111.242.173",
    )
    http_calls: list[tuple[str, dict[str, Any]]] = []

    async def _http_handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8")) if request.content else {}
        http_calls.append((str(request.url), body))
        return httpx.Response(200, json={"ok": True})

    http_client = httpx.AsyncClient(transport=httpx.MockTransport(_http_handler))
    retriever = HybridRetriever(settings=settings)
    tools = VoiceToolRegistry(settings=settings, retriever=retriever, http_client=http_client)

    created_pcs: list[_FakePeerConnection] = []

    def _pc_factory(stun_url: str) -> _FakePeerConnection:
        pc = _FakePeerConnection(stun_url=stun_url)
        created_pcs.append(pc)
        return pc

    async def _runner_factory(**kwargs: Any) -> VoiceSessionRunner:
        ctx = VoiceCallContext(
            call_record_id=kwargs["call_record_id"],
            organization_id=kwargs["organization_id"],
            agent_id=kwargs["agent_id"],
            room_name=kwargs["session_id"],
            channel="WHATSAPP",
            caller_number=kwargs["caller_number"],
        )
        cfg = AgentRuntimeConfig(
            agent_id=kwargs["agent_id"],
            organization_id=kwargs["organization_id"],
            name="Riya",
            greeting_message="Hello! I am Riya from TalkNex.",
            stt_provider="sandbox",
            llm_provider="sandbox",
            tts_provider="sandbox",
        )
        return VoiceSessionRunner(
            settings=settings,
            call_ctx=ctx,
            agent_config=cfg,
            retriever=retriever,
            tools=tools,
            http_client=http_client,
            audio_output_callback=kwargs["audio_output_callback"],
        )

    bridge = WhatsAppWebRTCBridge(
        settings=settings,
        retriever=retriever,
        tools=tools,
        ice_gather_timeout_s=0.2,
        unanswered_ttl_s=5.0,
        greeting_settle_s=0.01,
        peer_connection_factory=_pc_factory,
        runner_factory=_runner_factory,
        track_pacing=False,
    )

    # 1. Outbound Offer
    offer_res = await bridge.create_outbound_offer(
        session_id="wa-convoza-out1",
        call_record_id="call-out-1",
        organization_id="org-1",
        agent_id="agent-riya",
        caller_number="+919876543210",
        contact_name="Aarav",
        conversation_id="conv-1",
        conversation_context="Customer asked for 2 BHK pricing",
        reason="WhatsApp escalation",
    )
    assert offer_res["sessionId"] == "wa-convoza-out1"
    assert "95.111.242.173" in offer_res["sdpOffer"]
    assert "wa-convoza-out1" in bridge.sessions

    # 2. Apply Meta SDP Answer -> ICE connected -> automatic opening greeting plays
    ans_res = await bridge.set_outbound_answer(
        session_id="wa-convoza-out1",
        sdp_answer="v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n",
    )
    assert ans_res == {"ok": True, "sessionId": "wa-convoza-out1", "status": "IN_PROGRESS"}

    pc_out = created_pcs[0]
    pc_out.iceConnectionState = "connected"
    pc_out.emit("iceconnectionstatechange")
    await asyncio.sleep(0.08)

    sess_out = bridge.sessions["wa-convoza-out1"]
    assert sess_out.greeting_sent is True
    assert sess_out.outbound_track.buffered_bytes > 0

    # 3. Simulate inbound customer audio track (400ms speech + 700ms silence) -> triggers VoiceSessionRunner
    sess_out.outbound_track.clear_queue()
    loud_48k = _make_sine_pcm16(48000, 20, amp=4500)
    silent_48k = b"\x00\x00" * 960
    frames = [_build_audio_frame(loud_48k, pts=i * 960) for i in range(20)]
    frames += [_build_audio_frame(silent_48k, pts=(20 + i) * 960) for i in range(36)]
    frames.append(None)
    assert len(audio_frame_to_pcm16_16k(frames[0])) == 640

    pc_out.emit("track", _FakeInboundAudioTrack(frames))
    await asyncio.sleep(0.25)

    assert len(sess_out.runner.turns) >= 2  # Greeting + USER + AGENT
    assert sess_out.outbound_track.buffered_bytes > 0

    # 4. Terminate session -> closes pc + notifies Meta terminate + posts completed summary (idempotent!)
    term_res = await bridge.terminate_session(
        session_id="wa-convoza-out1",
        reason="COMPLETED",
        await_finalize=True,
    )
    assert term_res["ok"] is True
    assert term_res["alreadyTerminated"] is False
    assert pc_out.closed is True
    assert "wa-convoza-out1" not in bridge.sessions
    assert any(url.endswith("/api/v1/internal/voice/whatsapp-call/terminate-meta") for url, _ in http_calls)
    assert any(url.endswith("/api/v1/internal/voice/calls/completed") for url, _ in http_calls)

    term_again = await bridge.terminate_session(session_id="wa-convoza-out1", reason="COMPLETED")
    assert term_again["alreadyTerminated"] is True

    # 5. Inbound Accept lifecycle
    in_res = await bridge.accept_inbound_offer(
        session_id="wa-convoza-in1",
        call_record_id="call-in-1",
        organization_id="org-1",
        agent_id="agent-riya",
        caller_number="+919820012345",
        contact_name="Priya",
        conversation_id="conv-2",
        sdp_offer="v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n",
    )
    assert in_res["sessionId"] == "wa-convoza-in1"
    assert "95.111.242.173" in in_res["sdpAnswer"]
    assert "wa-convoza-in1" in bridge.sessions

    await bridge.shutdown()
    assert len(bridge.sessions) == 0
    await http_client.aclose()


@pytest.mark.asyncio
async def test_unanswered_outbound_offer_cleaned_by_ttl_watchdog() -> None:
    settings = Settings(VOICE_SANDBOX_MODE=True, STT_PROVIDER="sandbox", LLM_PROVIDER="sandbox", TTS_PROVIDER="sandbox")
    http_client = httpx.AsyncClient(
        transport=httpx.MockTransport(lambda _req: httpx.Response(200, json={"ok": True}))
    )
    retriever = HybridRetriever(settings=settings)
    tools = VoiceToolRegistry(settings=settings, retriever=retriever, http_client=http_client)

    async def _runner_factory(**kwargs: Any) -> VoiceSessionRunner:
        return VoiceSessionRunner(
            settings=settings,
            call_ctx=VoiceCallContext(
                call_record_id=kwargs["call_record_id"],
                organization_id=kwargs["organization_id"],
                agent_id=kwargs["agent_id"],
                room_name=kwargs["session_id"],
                channel="WHATSAPP",
            ),
            agent_config=AgentRuntimeConfig(
                agent_id=kwargs["agent_id"],
                organization_id=kwargs["organization_id"],
                stt_provider="sandbox",
                llm_provider="sandbox",
                tts_provider="sandbox",
            ),
            retriever=retriever,
            tools=tools,
            http_client=http_client,
        )

    bridge = WhatsAppWebRTCBridge(
        settings=settings,
        unanswered_ttl_s=0.05,
        peer_connection_factory=lambda stun: _FakePeerConnection(stun),
        runner_factory=_runner_factory,
        track_pacing=False,
    )
    await bridge.create_outbound_offer(
        session_id="wa-ttl-1",
        call_record_id="call-ttl-1",
        organization_id="org-1",
    )
    assert "wa-ttl-1" in bridge.sessions
    await asyncio.sleep(0.15)
    assert "wa-ttl-1" not in bridge.sessions
    await http_client.aclose()


@pytest.mark.asyncio
async def test_sarvam_402_stt_fails_over_to_groq_whisper_and_opens_breaker_immediately() -> None:
    settings = Settings(
        VOICE_SANDBOX_MODE=False,
        STT_PROVIDER="sarvam",
        SARVAM_API_KEY="sk_sarvam_zero_credit",
        GROQ_API_KEY="gsk_live_key",
        DEEPGRAM_API_KEY="",
    )
    router = build_stt_router(
        settings,
        primary_provider="sarvam",
        runtime_providers=[{"adapterId": "sarvam", "apiKey": "sk_sarvam_zero_credit"}],
    )

    # Chain MUST put GroqWhisperSTTAdapter directly after SarvamSTTAdapter when GROQ_API_KEY is configured
    assert isinstance(router.chain[0], SarvamSTTAdapter)
    assert isinstance(router.chain[1], GroqWhisperSTTAdapter)

    sarvam_adapter = router.chain[0]
    groq_adapter = router.chain[1]

    async def _sarvam_402(_req: httpx.Request) -> httpx.Response:
        return httpx.Response(402, json={"error": "No credits available"})

    async def _groq_200(_req: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "text": "3 BHK ka rate kya hai?",
                "language": "hi",
                "segments": [
                    {"text": "3 BHK ka rate kya hai?", "no_speech_prob": 0.02, "avg_logprob": -0.15}
                ],
            },
        )

    sarvam_adapter._client = httpx.AsyncClient(transport=httpx.MockTransport(_sarvam_402))
    groq_adapter._client = httpx.AsyncClient(transport=httpx.MockTransport(_groq_200))

    transcript, used_provider = await router.execute(
        lambda ad: ad.transcribe(b"\x01\x00" * 1600, language="unknown")
    )
    assert used_provider == "groq_whisper"
    assert transcript.text == "3 BHK ka rate kya hai?"

    # Sarvam circuit breaker MUST trip OPEN immediately on HTTP 402 (failure #1)
    sarvam_breaker = router.get_breaker("sarvam")
    assert sarvam_breaker is not None
    assert sarvam_breaker.state == CircuitState.OPEN

    await sarvam_adapter._client.aclose()
    await groq_adapter._client.aclose()


@pytest.mark.asyncio
async def test_sarvam_402_tts_fails_over_to_edge_neural_zero_silence_even_without_sandbox(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    settings = Settings(
        VOICE_SANDBOX_MODE=False,
        TTS_PROVIDER="sarvam_bulbul",
        SARVAM_API_KEY="sk_sarvam_zero_credit",
    )
    router = build_tts_router(
        settings,
        primary_provider="sarvam_bulbul",
        runtime_providers=[{"adapterId": "sarvam_bulbul", "apiKey": "sk_sarvam_zero_credit"}],
    )

    # EdgeNeuralTTSAdapter MUST ALWAYS follow SarvamBulbulTTSAdapter even when VOICE_SANDBOX_MODE=False
    assert isinstance(router.chain[0], SarvamBulbulTTSAdapter)
    assert isinstance(router.chain[1], EdgeNeuralTTSAdapter)

    async def _sarvam_402_stream(self, text: str, **kwargs: Any):
        raise ProviderQuotaExhaustedError("Sarvam TTS HTTP 402: No credits available")
        yield  # pragma: no cover

    sample_pcm = _make_sine_pcm16(16000, 100, amp=5000)

    async def _edge_ok_stream(self, text: str, **kwargs: Any):
        # Verify EdgeNeuralTTSAdapter resolves Indian neural voices cleanly
        assert self._resolve_voice("priya", "hi-IN") == "hi-IN-SwaraNeural"
        assert self._resolve_voice("priya", "en-IN") == "en-IN-NeerjaNeural"
        assert self._resolve_voice("priya", "gu-IN") == "gu-IN-DhwaniNeural"
        yield TTSAudioFrame(
            audio_bytes=sample_pcm,
            sample_rate=16000,
            mime_type="audio/pcm",
            ttfb_ms=42.0,
            provider_id="edge_neural",
        )

    monkeypatch.setattr(SarvamBulbulTTSAdapter, "synthesize_stream", _sarvam_402_stream)
    monkeypatch.setattr(EdgeNeuralTTSAdapter, "synthesize_stream", _edge_ok_stream)

    emitted: list[tuple[bytes, int]] = []

    async def _on_audio(pcm: bytes, sr: int) -> None:
        emitted.append((pcm, sr))

    retriever = HybridRetriever(settings=settings)
    tools = VoiceToolRegistry(settings=settings, retriever=retriever)
    runner = VoiceSessionRunner(
        settings=settings,
        call_ctx=VoiceCallContext(
            call_record_id="call-402-tts",
            organization_id="org-1",
            agent_id="agent-riya",
            room_name="wa-convoza-402",
            channel="WHATSAPP",
        ),
        agent_config=AgentRuntimeConfig(
            agent_id="agent-riya",
            organization_id="org-1",
            name="Riya",
            greeting_message="नमस्ते! मैं रिया बोल रही हूँ।",
            stt_provider="sarvam",
            llm_provider="groq",
            tts_provider="sarvam_bulbul",
            voice_id="priya",
        ),
        retriever=retriever,
        tools=tools,
        audio_output_callback=_on_audio,
    )

    # First sentence (opening greeting) MUST succeed with ZERO silence via Edge Neural!
    pcm_out, out_sr = await runner.play_greeting(sample_rate=16000)
    assert out_sr == 16000
    assert pcm_out == sample_pcm
    assert len(emitted) == 1
    assert runner._last_tts_provider == "edge_neural"

    # Circuit breaker for sarvam_bulbul MUST be OPEN immediately after first 402
    breaker = runner.tts_router.get_breaker("sarvam_bulbul")
    assert breaker is not None
    assert breaker.state == CircuitState.OPEN


def test_fastapi_whatsapp_webrtc_internal_endpoints_auth_and_routing() -> None:
    secret = "internal-secret-for-whatsapp-webrtc-32ch"
    settings = Settings(
        VOICE_SANDBOX_MODE=True,
        STT_PROVIDER="sandbox",
        LLM_PROVIDER="sandbox",
        TTS_PROVIDER="sandbox",
        INTERNAL_SERVICE_SECRET=secret,
        PUBLIC_IP="95.111.242.173",
    )
    app = create_app(settings=settings)
    app.state.engine.whatsapp_bridge._peer_connection_factory = lambda stun: _FakePeerConnection(stun)
    app.state.engine.whatsapp_bridge._track_pacing = False
    app.state.engine.whatsapp_bridge.greeting_settle_s = 0.01

    client = TestClient(app)
    headers = {"X-TalkNex-Internal-Secret": secret}

    # Unauthenticated request -> 401
    unauth = client.post(
        "/internal/whatsapp-webrtc/create-offer",
        json={"sessionId": "s1", "callRecordId": "c1", "organizationId": "o1"},
        headers={"X-TalkNex-Internal-Secret": "wrong"},
    )
    assert unauth.status_code == 401

    # Offer -> Answer -> Terminate round-trip
    r_offer = client.post(
        "/internal/whatsapp-webrtc/create-offer",
        json={
            "sessionId": "wa-http-1",
            "callRecordId": "call-http-1",
            "organizationId": "org-1",
            "callerNumber": "+919876543210",
        },
        headers=headers,
    )
    assert r_offer.status_code == 200
    assert "95.111.242.173" in r_offer.json()["sdpOffer"]

    r_answer = client.post(
        "/internal/whatsapp-webrtc/set-answer",
        json={"sessionId": "wa-http-1", "sdpAnswer": "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n"},
        headers=headers,
    )
    assert r_answer.status_code == 200
    assert r_answer.json()["status"] == "IN_PROGRESS"

    r_term = client.post(
        "/internal/whatsapp-webrtc/terminate",
        json={"sessionId": "wa-http-1", "reason": "COMPLETED"},
        headers=headers,
    )
    assert r_term.status_code == 200
    assert r_term.json()["status"] == "COMPLETED"

    # Inbound accept -> Terminate
    r_in = client.post(
        "/internal/whatsapp-webrtc/accept-offer",
        json={
            "sessionId": "wa-http-in-1",
            "callRecordId": "call-http-in-1",
            "organizationId": "org-1",
            "callerNumber": "+919876543210",
            "sdpOffer": "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n",
        },
        headers=headers,
    )
    assert r_in.status_code == 200
    assert "95.111.242.173" in r_in.json()["sdpAnswer"]

    r_in_term = client.post(
        "/internal/whatsapp-webrtc/terminate",
        json={"sessionId": "wa-http-in-1", "reason": "CALLER_HANGUP"},
        headers=headers,
    )
    assert r_in_term.status_code == 200
    assert r_in_term.json()["ok"] is True


def test_energy_segmenter_blocks_office_chatter_side_voices_short_spikes_and_echo_tail() -> None:
    now = [100.0]

    def _clock() -> float:
        return now[0]

    seg = EnergyUtteranceSegmenter(
        speech_rms_threshold=680.0,
        barge_in_rms_threshold=1150.0,
        barge_in_min_ms=420,
        silence_end_ms=420,
        min_utterance_ms=300,
        echo_guard_ms=350,
        adaptive_noise_floor=True,
        clock=_clock,
    )
    silence_20ms = b"\x00\x00" * 320
    # Sine RMS = amp / sqrt(2)
    ambient_550 = _make_sine_pcm16(16000, 20, amp=780)      # ~551 RMS (office AC / distant voices)
    side_talk_780 = _make_sine_pcm16(16000, 20, amp=1100)   # ~778 RMS (coworkers talking nearby)
    desk_bang = _make_sine_pcm16(16000, 20, amp=3400)       # ~2404 RMS (brief spike)
    near_caller = _make_sine_pcm16(16000, 20, amp=3500)     # ~2475 RMS (real caller close to mic)

    # 1. Warm up ambient room floor (~550 RMS) while idle -> zero false utterances
    for _ in range(30):
        now[0] += 0.02
        bi, utt = seg.push_pcm(ambient_550, is_ai_speaking=False)
        assert bi is False
        assert utt is None

    # 2. Short desk bang (<300ms) + side chatter while AI is speaking -> ZERO barge-in!
    for _ in range(10):  # 200ms loud spike
        now[0] += 0.02
        bi, utt = seg.push_pcm(desk_bang, is_ai_speaking=True)
        assert bi is False
        assert utt is None
    for _ in range(25):  # 500ms side talk (below dynamic barge-in threshold)
        now[0] += 0.02
        bi, utt = seg.push_pcm(side_talk_780, is_ai_speaking=True)
        assert bi is False
        assert utt is None

    # 3. AI finishes speaking -> echo tail within 350ms MUST be ignored!
    for _ in range(12):  # 240ms within 350ms echo guard
        now[0] += 0.02
        bi, utt = seg.push_pcm(side_talk_780, is_ai_speaking=False)
        assert bi is False
        assert utt is None

    # Advance past echo guard & let room settle
    now[0] += 0.50
    for _ in range(15):
        now[0] += 0.02
        seg.push_pcm(silence_20ms, is_ai_speaking=False)

    # 4. Near-field caller speaks clearly (500ms @ ~2475 RMS + 440ms silence) -> accepted & locks caller proximity!
    emitted: bytes | None = None
    for _ in range(25):
        now[0] += 0.02
        bi, utt = seg.push_pcm(near_caller, is_ai_speaking=False)
        assert bi is False
        assert utt is None
    for _ in range(24):
        now[0] += 0.02
        _bi, utt = seg.push_pcm(silence_20ms, is_ai_speaking=False)
        if utt is not None:
            emitted = utt
            break
    assert emitted is not None
    assert seg.caller_voice_rms >= 2000.0

    # 5. Now two coworkers chat beside caller (~778 RMS < 0.35 * 2475 = 866) -> ZERO false turn!
    for _ in range(30):
        now[0] += 0.02
        bi, utt = seg.push_pcm(side_talk_780, is_ai_speaking=False)
        assert bi is False
        assert utt is None
    for _ in range(25):
        now[0] += 0.02
        bi, utt = seg.push_pcm(silence_20ms, is_ai_speaking=False)
        assert bi is False
        assert utt is None

    # 6. Genuine near-field caller barge-in (>=420ms continuous @ ~2475 RMS while AI speaks) -> triggers cleanly!
    barge_in_fired = False
    for _ in range(25):  # 500ms continuous near-field speech
        now[0] += 0.02
        bi, _utt = seg.push_pcm(near_caller, is_ai_speaking=True)
        barge_in_fired = barge_in_fired or bi
    assert barge_in_fired is True
    # Finish that turn cleanly
    for _ in range(25):
        now[0] += 0.02
        seg.push_pcm(silence_20ms, is_ai_speaking=False)

    # 7. Unconfirmed brief desk bang while AI speaks must NOT swallow the real caller's next turn!
    for _ in range(10):  # 200ms bang during AI speech
        now[0] += 0.02
        bi, utt = seg.push_pcm(desk_bang, is_ai_speaking=True)
        assert bi is False and utt is None
    # AI stops speaking; caller immediately speaks clearly -> MUST capture cleanly!
    captured_after_bang: bytes | None = None
    for _ in range(25):
        now[0] += 0.02
        _bi, utt = seg.push_pcm(near_caller, is_ai_speaking=False)
        if utt is not None:
            captured_after_bang = utt
    for _ in range(25):
        now[0] += 0.02
        _bi, utt = seg.push_pcm(silence_20ms, is_ai_speaking=False)
        if utt is not None:
            captured_after_bang = utt
            break
    assert captured_after_bang is not None


@pytest.mark.asyncio
async def test_process_user_pcm_decouples_tts_and_isolates_tts_errors_from_llm_router(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    settings = Settings(
        VOICE_SANDBOX_MODE=True,
        STT_PROVIDER="sandbox",
        LLM_PROVIDER="sandbox",
        TTS_PROVIDER="sandbox",
    )
    retriever = HybridRetriever(settings=settings)
    tools = VoiceToolRegistry(settings=settings, retriever=retriever)
    runner = VoiceSessionRunner(
        settings=settings,
        call_ctx=VoiceCallContext(
            call_record_id="call-iso-tts",
            organization_id="org-1",
            agent_id="agent-1",
            room_name="wa-iso-tts",
            channel="WHATSAPP",
        ),
        agent_config=AgentRuntimeConfig(
            agent_id="agent-1",
            organization_id="org-1",
            name="Riya",
            stt_provider="sandbox",
            llm_provider="sandbox",
            tts_provider="sandbox",
        ),
        retriever=retriever,
        tools=tools,
    )

    synth_calls: list[str] = []

    async def _flaky_synth(text: str, *, sample_rate: int = 24000, on_frame: Any = None):
        synth_calls.append(text)
        if len(synth_calls) == 1:
            raise RuntimeError("Simulated isolated Edge TTS micro-clause failure")
        frame = TTSAudioFrame(
            audio_bytes=_make_sine_pcm16(sample_rate, 40, amp=4000),
            sample_rate=sample_rate,
            mime_type="audio/pcm",
            provider_id="edge_neural",
        )
        if on_frame is not None:
            await on_frame(frame)
        return [frame], "edge_neural"

    monkeypatch.setattr(runner, "synthesize_text", _flaky_synth)

    turn_out, audio_out, out_sr = await runner.process_user_pcm(
        b"TEXT:3 BHK ka price batao",
        vad_ms=420,
        mean_rms=1800.0,
        sample_rate=16000,
    )
    assert turn_out is not None
    assert turn_out.agent_text
    assert out_sr == 16000
    # LLM circuit breaker MUST remain CLOSED even though TTS raised on clause #1!
    llm_breaker = runner.llm_router.get_breaker("sandbox")
    assert llm_breaker is not None
    assert llm_breaker.state == CircuitState.CLOSED
    assert llm_breaker.failure_count == 0
    assert len(synth_calls) >= 1


@pytest.mark.asyncio
async def test_whatsapp_bridge_silence_watchdog_checks_in_then_auto_hangs_up() -> None:
    settings = Settings(
        VOICE_SANDBOX_MODE=True,
        STT_PROVIDER="sandbox",
        LLM_PROVIDER="sandbox",
        TTS_PROVIDER="sandbox",
        INTERNAL_API_URL="http://api.test:4000",
        INTERNAL_SERVICE_SECRET="secret-min-32-chars-for-wa-silence",
        PUBLIC_IP="95.111.242.173",
    )
    completed_payloads: list[dict[str, Any]] = []

    async def _http_handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8")) if request.content else {}
        if str(request.url).endswith("/api/v1/internal/voice/calls/completed"):
            completed_payloads.append(body)
        return httpx.Response(200, json={"ok": True})

    http_client = httpx.AsyncClient(transport=httpx.MockTransport(_http_handler))
    retriever = HybridRetriever(settings=settings)
    tools = VoiceToolRegistry(settings=settings, retriever=retriever, http_client=http_client)
    created_pcs: list[_FakePeerConnection] = []

    def _pc_factory(stun_url: str) -> _FakePeerConnection:
        pc = _FakePeerConnection(stun_url=stun_url)
        created_pcs.append(pc)
        return pc

    async def _runner_factory(**kwargs: Any) -> VoiceSessionRunner:
        return VoiceSessionRunner(
            settings=settings,
            call_ctx=VoiceCallContext(
                call_record_id=kwargs["call_record_id"],
                organization_id=kwargs["organization_id"],
                agent_id=kwargs["agent_id"],
                room_name=kwargs["session_id"],
                channel="WHATSAPP",
                caller_number=kwargs["caller_number"],
            ),
            agent_config=AgentRuntimeConfig(
                agent_id=kwargs["agent_id"],
                organization_id=kwargs["organization_id"],
                name="Riya",
                language_primary="en-IN",
                greeting_message="Hello! I am Riya from TalkNex.",
                stt_provider="sandbox",
                llm_provider="sandbox",
                tts_provider="sandbox",
            ),
            retriever=retriever,
            tools=tools,
            http_client=http_client,
            audio_output_callback=kwargs["audio_output_callback"],
        )

    bridge = WhatsAppWebRTCBridge(
        settings=settings,
        retriever=retriever,
        tools=tools,
        ice_gather_timeout_s=0.1,
        unanswered_ttl_s=5.0,
        greeting_settle_s=0.01,
        silence_reprompt_sec=0.06,
        silence_hangup_sec=0.06,
        silence_hold_grace_sec=0.25,
        peer_connection_factory=_pc_factory,
        runner_factory=_runner_factory,
        track_pacing=False,
    )

    await bridge.create_outbound_offer(
        session_id="wa-silence-1",
        call_record_id="call-silence-1",
        organization_id="org-1",
        agent_id="agent-riya",
        caller_number="+919876543210",
    )
    await bridge.set_outbound_answer(
        session_id="wa-silence-1",
        sdp_answer="v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n",
    )
    pc = created_pcs[0]
    pc.iceConnectionState = "connected"
    pc.emit("iceconnectionstatechange")

    # Wait through greeting + 60ms reprompt + 60ms hang-up + background finalize
    await asyncio.sleep(0.32)
    if bridge._background_finalize_tasks:
        await asyncio.gather(*list(bridge._background_finalize_tasks), return_exceptions=True)

    assert "wa-silence-1" not in bridge.sessions
    assert pc.closed is True
    assert len(completed_payloads) == 1
    payload = completed_payloads[0]
    assert payload["endedReason"] == "SILENCE_TIMEOUT"
    agent_texts = [t["text"] for t in payload["turns"] if t.get("speaker") == "AGENT"]
    assert any("still there" in txt.lower() for txt in agent_texts)
    assert any("call us back anytime" in txt.lower() for txt in agent_texts)
    await http_client.aclose()


@pytest.mark.asyncio
async def test_whatsapp_bridge_silence_watchdog_resets_when_caller_speaks_and_honors_hold_grace() -> None:
    settings = Settings(
        VOICE_SANDBOX_MODE=True,
        STT_PROVIDER="sandbox",
        LLM_PROVIDER="sandbox",
        TTS_PROVIDER="sandbox",
        NOISE_CANCEL_PROVIDER="off",
        NEURAL_VAD_ENABLED=False,
        INTERNAL_API_URL="http://api.test:4000",
        INTERNAL_SERVICE_SECRET="secret-min-32-chars-for-wa-hold",
        PUBLIC_IP="95.111.242.173",
    )
    http_client = httpx.AsyncClient(
        transport=httpx.MockTransport(lambda _req: httpx.Response(200, json={"ok": True}))
    )
    retriever = HybridRetriever(settings=settings)
    tools = VoiceToolRegistry(settings=settings, retriever=retriever, http_client=http_client)
    created_pcs: list[_FakePeerConnection] = []

    def _pc_factory(stun_url: str) -> _FakePeerConnection:
        pc = _FakePeerConnection(stun_url=stun_url)
        created_pcs.append(pc)
        return pc

    async def _runner_factory(**kwargs: Any) -> VoiceSessionRunner:
        return VoiceSessionRunner(
            settings=settings,
            call_ctx=VoiceCallContext(
                call_record_id=kwargs["call_record_id"],
                organization_id=kwargs["organization_id"],
                agent_id=kwargs["agent_id"],
                room_name=kwargs["session_id"],
                channel="WHATSAPP",
                caller_number=kwargs["caller_number"],
            ),
            agent_config=AgentRuntimeConfig(
                agent_id=kwargs["agent_id"],
                organization_id=kwargs["organization_id"],
                name="Riya",
                language_primary="hi-IN",
                greeting_message="नमस्ते! मैं रिया बोल रही हूँ।",
                stt_provider="sandbox",
                llm_provider="sandbox",
                tts_provider="sandbox",
            ),
            retriever=retriever,
            tools=tools,
            http_client=http_client,
            audio_output_callback=kwargs["audio_output_callback"],
        )

    bridge = WhatsAppWebRTCBridge(
        settings=settings,
        retriever=retriever,
        tools=tools,
        ice_gather_timeout_s=0.1,
        unanswered_ttl_s=5.0,
        greeting_settle_s=0.01,
        silence_reprompt_sec=0.06,
        silence_hangup_sec=0.08,
        silence_hold_grace_sec=0.26,
        peer_connection_factory=_pc_factory,
        runner_factory=_runner_factory,
        track_pacing=False,
    )

    await bridge.create_outbound_offer(
        session_id="wa-hold-1",
        call_record_id="call-hold-1",
        organization_id="org-1",
        agent_id="agent-riya",
        caller_number="+919876543210",
    )
    await bridge.set_outbound_answer(
        session_id="wa-hold-1",
        sdp_answer="v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n",
    )
    pc = created_pcs[0]
    pc.iceConnectionState = "connected"
    pc.emit("iceconnectionstatechange")

    # Wait for greeting + Stage 1 check-in (60ms), BEFORE Stage 2 hangup (80ms)
    await asyncio.sleep(0.11)
    sess = bridge.sessions["wa-hold-1"]
    assert sess.silence_reprompt_sent is True
    assert sess.terminated is False

    # Caller speaks up -> cancels hangup watchdog & resets reprompt flag!
    sess.outbound_track.clear_queue()
    loud_48k = _make_sine_pcm16(48000, 20, amp=4500)
    silent_48k = b"\x00\x00" * 960
    frames = [_build_audio_frame(loud_48k, pts=i * 960) for i in range(20)]
    frames += [_build_audio_frame(silent_48k, pts=(20 + i) * 960) for i in range(38)]
    frames.append(None)
    # Mark explicit hold grace as if caller said "ek minute ruko"
    sess.runner.call_ctx.hold_grace_active = True
    pc.emit("track", _FakeInboundAudioTrack(frames))

    # After 120ms, call MUST still be alive AND hold grace (260ms) must NOT have fired reprompt yet!
    await asyncio.sleep(0.12)
    assert "wa-hold-1" in bridge.sessions
    assert sess.terminated is False
    # Re-arm explicitly with hold grace active to verify 260ms > 60ms delay
    sess.silence_reprompt_sent = False
    sess.runner.call_ctx.hold_grace_active = True
    bridge._arm_silence_watchdog(sess)
    await asyncio.sleep(0.11)
    assert sess.silence_reprompt_sent is False  # Still patiently holding (110ms < 260ms)!
    await asyncio.sleep(0.20)
    assert sess.silence_reprompt_sent is True   # Now 310ms > 260ms -> check-in fired cleanly!

    await bridge.shutdown()
    await http_client.aclose()


@pytest.mark.asyncio
async def test_outbound_track_anti_crack_prebuffer_and_smooth_fade_ramps() -> None:
    track = OutboundAIAudioTrack(pacing=True, prebuffer_ms=120)
    # Enqueue only 40ms of 48kHz PCM (< 120ms prebuffer) -> recv emits silence while prebuffering
    pcm_40ms = _make_sine_pcm16(48000, 40, amp=12000)
    track.enqueue_pcm(pcm_40ms, sample_rate=48000)
    f_pre = await track.recv()
    assert bytes(f_pre.planes[0]) == b"\x00" * 1920

    # Flush stream (e.g. short clip finished) -> next frame plays with smooth 4ms fade-in (sample 0 == 0)
    track.mark_stream_flushed()
    f_on = await track.recv()
    s_on = array.array("h")
    s_on.frombytes(bytes(f_on.planes[0]))
    assert s_on[0] == 0
    assert max(abs(x) for x in s_on) > 4000

    # Last frame fades smoothly to 0 at end (no pop/crack on tail!)
    f_tail = await track.recv()
    s_tail = array.array("h")
    s_tail.frombytes(bytes(f_tail.planes[0]))
    assert s_tail[-1] == 0
    track.stop()


def test_energy_segmenter_captures_comfortable_320_rms_phone_voice_without_shouting() -> None:
    now = [50.0]
    seg = EnergyUtteranceSegmenter(clock=lambda: now[0])
    hum_100 = _make_sine_pcm16(16000, 20, amp=145)       # ~102 RMS (quiet room/AC)
    normal_340 = _make_sine_pcm16(16000, 20, amp=490)    # ~346 RMS (comfortable phone speaking voice)
    sil = b"\x00\x00" * 320

    for _ in range(30):
        now[0] += 0.02
        bi, utt = seg.push_pcm(hum_100, is_ai_speaking=False)
        assert bi is False and utt is None

    emitted: bytes | None = None
    for _ in range(25):  # 500ms comfortable speech
        now[0] += 0.02
        _bi, utt = seg.push_pcm(normal_340, is_ai_speaking=False)
    for _ in range(40):  # 800ms silence (> 700ms default)
        now[0] += 0.02
        _bi, utt = seg.push_pcm(sil, is_ai_speaking=False)
        if utt is not None:
            emitted = utt
            break
    assert emitted is not None
    assert len(emitted) >= 320 * 2 * 20


@pytest.mark.asyncio
async def test_whatsapp_bridge_holds_partial_mobile_number_and_combines_complete_number() -> None:
    settings = Settings(
        VOICE_SANDBOX_MODE=True,
        STT_PROVIDER="sandbox",
        LLM_PROVIDER="sandbox",
        TTS_PROVIDER="sandbox",
        INTERNAL_API_URL="http://api.test:4000",
        INTERNAL_SERVICE_SECRET="secret-min-32-chars-for-wa-phone-hold",
        PUBLIC_IP="95.111.242.173",
    )
    http_client = httpx.AsyncClient(
        transport=httpx.MockTransport(lambda _req: httpx.Response(200, json={"ok": True}))
    )
    retriever = HybridRetriever(settings=settings)
    tools = VoiceToolRegistry(settings=settings, retriever=retriever, http_client=http_client)
    seen_transcripts: list[str] = []

    async def _runner_factory(**kwargs: Any) -> VoiceSessionRunner:
        runner = VoiceSessionRunner(
            settings=settings,
            call_ctx=VoiceCallContext(
                call_record_id=kwargs["call_record_id"],
                organization_id=kwargs["organization_id"],
                agent_id=kwargs["agent_id"],
                room_name=kwargs["session_id"],
                channel="WHATSAPP",
                caller_number=kwargs["caller_number"],
            ),
            agent_config=AgentRuntimeConfig(
                agent_id=kwargs["agent_id"],
                organization_id=kwargs["organization_id"],
                name="Riya",
                stt_provider="sandbox",
                llm_provider="sandbox",
                tts_provider="sandbox",
                incomplete_hold_ms=400,
            ),
            retriever=retriever,
            tools=tools,
            http_client=http_client,
            audio_output_callback=kwargs["audio_output_callback"],
        )
        orig_stt = runner.stt_router.chain[0]

        async def _split_phone_stt(audio_bytes: bytes, *, language: str = "hi-IN", sample_rate: int = 16000):
            from app.adapters.base import STTTranscript

            # Part 1 alone (~16KB) -> partial 5 digits; Part 1 + Part 2 (~32KB) -> full 10 digits!
            txt = "Mera number hai 98765." if len(audio_bytes) < 20000 else "Mera number hai 9876543210."
            seen_transcripts.append(txt)
            return STTTranscript(text=txt, language="hi-IN", confidence=0.98, is_final=True, latency_ms=10.0, provider_id="sandbox")

        orig_stt.transcribe = _split_phone_stt  # type: ignore[method-assign]
        return runner

    bridge = WhatsAppWebRTCBridge(
        settings=settings,
        retriever=retriever,
        tools=tools,
        ice_gather_timeout_s=0.1,
        unanswered_ttl_s=5.0,
        greeting_settle_s=0.01,
        silence_reprompt_sec=5.0,
        peer_connection_factory=lambda stun: _FakePeerConnection(stun),
        runner_factory=_runner_factory,
        track_pacing=False,
    )
    await bridge.create_outbound_offer(
        session_id="wa-phone-hold-1",
        call_record_id="call-phone-hold-1",
        organization_id="org-1",
        agent_id="agent-riya",
        caller_number="+919876543210",
    )
    sess = bridge.sessions["wa-phone-hold-1"]
    part1 = _make_sine_pcm16(16000, 400, amp=2000)  # 12800B
    part2 = _make_sine_pcm16(16000, 400, amp=2000)  # 12800B

    # Part 1 ("Mera number hai 98765.") MUST be held without replying yet!
    await bridge._handle_utterance(sess, part1, allow_incomplete_hold=True)
    assert sess.pending_incomplete_pcm == part1
    assert not any(t["speaker"] == "USER" for t in sess.runner.turns)

    # Caller speaks Part 2 ("43210") within hold window -> combined into ONE complete 10-digit turn!
    await bridge._handle_utterance(sess, part2, allow_incomplete_hold=True)
    assert sess.pending_incomplete_pcm == b""
    user_turns = [t["text"] for t in sess.runner.turns if t["speaker"] == "USER"]
    assert user_turns == ["Mera number hai 9876543210."]
    assert len(seen_transcripts) == 2

    await bridge.shutdown()
    await http_client.aclose()


def test_is_explicit_hangup_command_and_ultra_short_goodbye_multilingual() -> None:
    # Explicit cut/disconnect commands across EN, Hinglish, HI, GU -> True
    positive_cases = [
        "cut the call",
        "Please cut call now",
        "hang up",
        "hangup",
        "disconnect",
        "end call",
        "end the call",
        "phone rakho",
        "call rakho",
        "call kaat",
        "phone kaat",
        "phone rakh do",
        "call band karo",
        "फोन रखो",
        "कॉल काटो",
        "फोन काटो",
        "ફોન મૂકો",
        "કોલ કાપો",
        "bye",
        "bye bye",
        "goodbye",
        "ok bye",
        "okay bye",
        "theek hai bye",
        "chalo bye",
        "alvida",
        "बाय",
        "બાય",
        "આવજો",
    ]
    for phrase in positive_cases:
        assert is_explicit_hangup_command(phrase) is True, f"Expected True for {phrase!r}"

    # Negations, holds, callbacks, and real questions -> False
    negative_cases = [
        "",
        "   ",
        "don't cut",
        "don't cut the call",
        "do not hang up",
        "mat kaato",
        "phone mat rakho",
        "phone cut mat karo",
        "कॉल मत काटो",
        "ફોન ન મૂકશો",
        "hold on",
        "wait",
        "wait a second, let me check",
        "ek minute ruko",
        "I am busy, call me after 2 hours, bye",
        "What is the price of 3 BHK?",
        "Before goodbye, what is the fee?",
        "Send brochure on WhatsApp, bye",
    ]
    for phrase in negative_cases:
        assert is_explicit_hangup_command(phrase) is False, f"Expected False for {phrase!r}"

    assert build_ultra_short_goodbye("en-IN") == "Bye!"
    assert build_ultra_short_goodbye("en") == "Bye!"
    assert build_ultra_short_goodbye("hi-IN") == "जी, बाय!"
    assert build_ultra_short_goodbye("hinglish") == "जी, बाय!"
    assert build_ultra_short_goodbye("gu-IN") == "આવજો!"


@pytest.mark.asyncio
async def test_process_user_pcm_fast_hangup_skips_rag_and_llm_and_streams_goodbye(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    settings = Settings(
        VOICE_SANDBOX_MODE=True,
        STT_PROVIDER="sandbox",
        LLM_PROVIDER="sandbox",
        TTS_PROVIDER="sandbox",
    )
    retriever = HybridRetriever(settings=settings)
    tools = VoiceToolRegistry(settings=settings, retriever=retriever)

    rag_called = False
    llm_called = False

    async def _fail_rag(*args: Any, **kwargs: Any):
        nonlocal rag_called
        rag_called = True
        raise AssertionError("RAG must be skipped on explicit hang-up")

    async def _fail_llm(*args: Any, **kwargs: Any):
        nonlocal llm_called
        llm_called = True
        raise AssertionError("LLM must be skipped on explicit hang-up")

    emitted_audio: list[tuple[bytes, int]] = []

    async def _on_audio(pcm: bytes, sr: int) -> None:
        emitted_audio.append((pcm, sr))

    runner = VoiceSessionRunner(
        settings=settings,
        call_ctx=VoiceCallContext(
            call_record_id="call-fast-hangup",
            organization_id="org-1",
            agent_id="agent-1",
            room_name="wa-fast-hangup",
            channel="WHATSAPP",
        ),
        agent_config=AgentRuntimeConfig(
            agent_id="agent-1",
            organization_id="org-1",
            name="Riya",
            language_primary="hi-IN",
            stt_provider="sandbox",
            llm_provider="sandbox",
            tts_provider="sandbox",
        ),
        retriever=retriever,
        tools=tools,
        audio_output_callback=_on_audio,
    )
    monkeypatch.setattr(retriever, "retrieve", _fail_rag)
    monkeypatch.setattr(runner.llm_router, "execute", _fail_llm)

    turn_out, audio_bytes, out_sr = await runner.process_user_pcm(
        b"TEXT:Please cut the call",
        vad_ms=420,
        mean_rms=1800.0,
        sample_rate=16000,
    )

    assert rag_called is False
    assert llm_called is False
    assert turn_out is not None
    assert turn_out.agent_text == "Bye!"
    assert turn_out.rag_ms == 0
    assert turn_out.llm_ttft_ms == 0
    assert runner.call_ctx.should_end_call is True
    assert runner.call_ctx.ended_reason == "CALLER_REQUESTED_HANGUP"
    assert len(audio_bytes) > 0
    assert len(emitted_audio) >= 1
    assert out_sr == 16000
    assert [t["speaker"] for t in runner.turns] == ["USER", "AGENT"]
    assert runner.turns[1]["text"] == "Bye!"
    assert [m.role for m in runner.history[-2:]] == ["user", "assistant"]


@pytest.mark.asyncio
async def test_whatsapp_terminate_session_instant_meta_notify_true_vs_false_and_nonblocking_finalize(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    secret = "secret-min-32-chars-for-meta-term-test"
    settings = Settings(
        VOICE_SANDBOX_MODE=True,
        STT_PROVIDER="sandbox",
        LLM_PROVIDER="sandbox",
        TTS_PROVIDER="sandbox",
        INTERNAL_API_URL="http://api.test:4000",
        INTERNAL_SERVICE_SECRET=secret,
        PUBLIC_IP="95.111.242.173",
    )
    http_calls: list[tuple[str, dict[str, str], dict[str, Any]]] = []

    async def _http_handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8")) if request.content else {}
        http_calls.append((str(request.url), dict(request.headers), body))
        return httpx.Response(200, json={"ok": True})

    http_client = httpx.AsyncClient(transport=httpx.MockTransport(_http_handler))
    retriever = HybridRetriever(settings=settings)
    tools = VoiceToolRegistry(settings=settings, retriever=retriever, http_client=http_client)
    created_pcs: list[_FakePeerConnection] = []
    finalize_finished = asyncio.Event()

    def _pc_factory(stun_url: str) -> _FakePeerConnection:
        pc = _FakePeerConnection(stun_url=stun_url)
        created_pcs.append(pc)
        return pc

    async def _runner_factory(**kwargs: Any) -> VoiceSessionRunner:
        runner = VoiceSessionRunner(
            settings=settings,
            call_ctx=VoiceCallContext(
                call_record_id=kwargs["call_record_id"],
                organization_id=kwargs["organization_id"],
                agent_id=kwargs["agent_id"],
                room_name=kwargs["session_id"],
                channel="WHATSAPP",
                caller_number=kwargs["caller_number"],
            ),
            agent_config=AgentRuntimeConfig(
                agent_id=kwargs["agent_id"],
                organization_id=kwargs["organization_id"],
                name="Riya",
                stt_provider="sandbox",
                llm_provider="sandbox",
                tts_provider="sandbox",
            ),
            retriever=retriever,
            tools=tools,
            http_client=http_client,
            audio_output_callback=kwargs["audio_output_callback"],
        )
        orig_finalize = runner.finalize_call

        async def _slow_finalize(*, ended_reason: str | None = None) -> dict[str, Any]:
            await asyncio.sleep(0.25)
            res = await orig_finalize(ended_reason=ended_reason)
            finalize_finished.set()
            return res

        monkeypatch.setattr(runner, "finalize_call", _slow_finalize)
        return runner

    bridge = WhatsAppWebRTCBridge(
        settings=settings,
        retriever=retriever,
        tools=tools,
        ice_gather_timeout_s=0.1,
        unanswered_ttl_s=5.0,
        greeting_settle_s=0.01,
        peer_connection_factory=_pc_factory,
        runner_factory=_runner_factory,
        track_pacing=False,
    )

    # Case 1: notify_meta=True (AI-initiated hang-up) -> returns immediately without waiting for 250ms finalize
    await bridge.create_outbound_offer(
        session_id="wa-meta-notify-1",
        call_record_id="call-meta-1",
        organization_id="org-1",
        caller_number="+919876543210",
    )
    t0 = asyncio.get_running_loop().time()
    res1 = await bridge.terminate_session(
        session_id="wa-meta-notify-1",
        reason="CALLER_REQUESTED_HANGUP",
        notify_meta=True,
    )
    elapsed = asyncio.get_running_loop().time() - t0

    assert res1["ok"] is True
    assert res1["alreadyTerminated"] is False
    assert "payload" not in res1
    assert elapsed < 0.18
    assert created_pcs[0].closed is True
    assert finalize_finished.is_set() is False

    meta_calls = [
        (url, hdrs, body)
        for url, hdrs, body in http_calls
        if url.endswith("/api/v1/internal/voice/whatsapp-call/terminate-meta")
    ]
    assert len(meta_calls) == 1
    assert meta_calls[0][1].get("x-talknex-internal-secret") == secret
    assert meta_calls[0][2] == {
        "organizationId": "org-1",
        "sessionId": "wa-meta-notify-1",
        "callRecordId": "call-meta-1",
        "reason": "CALLER_REQUESTED_HANGUP",
    }

    # Case 2: notify_meta=False (external CONVOZA/Meta terminate) -> MUST NOT loop back to terminate-meta
    await bridge.create_outbound_offer(
        session_id="wa-meta-notify-2",
        call_record_id="call-meta-2",
        organization_id="org-1",
        caller_number="+919876543210",
    )
    res2 = await bridge.terminate_session(
        session_id="wa-meta-notify-2",
        reason="CALLER_HANGUP",
        notify_meta=False,
    )
    assert res2["ok"] is True
    assert created_pcs[1].closed is True
    meta_calls_after = [
        url for url, _, _ in http_calls if url.endswith("/api/v1/internal/voice/whatsapp-call/terminate-meta")
    ]
    assert len(meta_calls_after) == 1  # unchanged!

    # shutdown() MUST cleanly await all tracked background finalize tasks
    await bridge.shutdown()
    assert finalize_finished.is_set() is True
    assert len(bridge._background_finalize_tasks) == 0
    completed_calls = [
        url for url, _, _ in http_calls if url.endswith("/api/v1/internal/voice/calls/completed")
    ]
    assert len(completed_calls) == 2
    await http_client.aclose()
