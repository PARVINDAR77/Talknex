from __future__ import annotations

import base64
import hmac
import logging
from contextlib import asynccontextmanager
from typing import Any

import asyncpg
from fastapi import FastAPI, Header, HTTPException, Response, status
from pydantic import BaseModel, Field
from redis import asyncio as aioredis

from app.adapters.stt import _pcm16_to_wav
from app.adapters.tts import PREVIEW_VOICES, SarvamBulbulTTSAdapter, EdgeNeuralTTSAdapter
from app.agent_worker import (
    VoiceSessionRunner,
    fetch_agent_runtime_config,
    fetch_runtime_providers,
)
from app.config import Settings, get_settings
from app.metrics import render_prometheus_metrics
from app.rag import HybridRetriever
from app.tools import VoiceCallContext, VoiceChannelType, VoiceToolRegistry
from app.whatsapp_webrtc_bridge import WhatsAppWebRTCBridge

logger = logging.getLogger("talknex.voice_engine")


class VoicePreviewRequest(BaseModel):
    voiceId: str = Field(default="priya", min_length=2, max_length=32)
    language: str = Field(default="hi-IN", min_length=2, max_length=16)


class DispatchCallRequest(BaseModel):
    callRecordId: str = Field(min_length=1)
    organizationId: str = Field(min_length=1)
    agentId: str | None = None
    campaignId: str | None = None
    campaignLeadId: str | None = None
    roomName: str = Field(min_length=1)
    channel: VoiceChannelType = "PSTN_SIP"
    callerNumber: str = ""
    participantIdentity: str = "sip-caller"
    metadata: dict[str, Any] = Field(default_factory=dict)


class WhatsAppWebRTCCreateOfferRequest(BaseModel):
    sessionId: str = Field(min_length=1, max_length=160)
    callRecordId: str = Field(min_length=1, max_length=160)
    organizationId: str = Field(min_length=1, max_length=160)
    agentId: str | None = None
    callerNumber: str = ""
    contactName: str | None = None
    conversationId: str | None = None
    conversationContext: str | None = None
    reason: str | None = None


class WhatsAppWebRTCSetAnswerRequest(BaseModel):
    sessionId: str = Field(min_length=1, max_length=160)
    sdpAnswer: str = Field(min_length=1)


class WhatsAppWebRTCAcceptOfferRequest(BaseModel):
    sessionId: str = Field(min_length=1, max_length=160)
    callRecordId: str = Field(min_length=1, max_length=160)
    organizationId: str = Field(min_length=1, max_length=160)
    agentId: str | None = None
    callerNumber: str = ""
    contactName: str | None = None
    conversationId: str | None = None
    sdpOffer: str = Field(min_length=1)
    conversationContext: str | None = None


class WhatsAppWebRTCTerminateRequest(BaseModel):
    sessionId: str = Field(min_length=1, max_length=160)
    reason: str = Field(default="COMPLETED", min_length=1, max_length=64)


class EngineState:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.pg_pool: asyncpg.Pool | None = None
        self.redis_client: aioredis.Redis | None = None
        self.retriever: HybridRetriever | None = None
        self.tools: VoiceToolRegistry | None = None
        self.active_sessions: dict[str, VoiceSessionRunner] = {}
        self.whatsapp_bridge: WhatsAppWebRTCBridge = WhatsAppWebRTCBridge(
            settings=settings,
        )

    async def startup(self) -> None:
        try:
            self.pg_pool = await asyncpg.create_pool(
                dsn=self.settings.asyncpg_dsn,
                min_size=1,
                max_size=10,
                command_timeout=3.0,
            )
        except Exception as exc:
            logger.warning("PostgreSQL pool deferred on startup: %s", exc)
            self.pg_pool = None

        try:
            self.redis_client = aioredis.from_url(
                self.settings.redis_url,
                decode_responses=False,
                socket_connect_timeout=2.0,
                socket_timeout=2.0,
            )
            await self.redis_client.ping()
        except Exception as exc:
            logger.warning("Redis client unavailable on startup: %s", exc)
            self.redis_client = None

        self.retriever = HybridRetriever(
            settings=self.settings,
            pg_pool=self.pg_pool,
            redis_client=self.redis_client,
        )
        self.tools = VoiceToolRegistry(
            settings=self.settings,
            retriever=self.retriever,
        )
        self.whatsapp_bridge.retriever = self.retriever
        self.whatsapp_bridge.tools = self.tools

    async def shutdown(self) -> None:
        await self.whatsapp_bridge.shutdown()
        for runner in list(self.active_sessions.values()):
            await runner.finalize_call(ended_reason="WORKER_SHUTDOWN")
        self.active_sessions.clear()

        if self.retriever is not None:
            await self.retriever.aclose()
        if self.redis_client is not None:
            await self.redis_client.aclose()
            self.redis_client = None
        if self.pg_pool is not None:
            await self.pg_pool.close()
            self.pg_pool = None


def _verify_internal_secret(cfg: Settings, provided_header: str | None) -> None:
    expected = cfg.internal_service_secret
    provided = provided_header or ""
    if not expected or not hmac.compare_digest(provided, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid internal service secret",
        )


def create_app(settings: Settings | None = None) -> FastAPI:
    cfg = settings or get_settings()
    engine_state = EngineState(cfg)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.engine = engine_state
        await engine_state.startup()
        try:
            yield
        finally:
            await engine_state.shutdown()

    app = FastAPI(
        title="EmperorNexus Real-Time Voice Engine",
        version="1.0.0",
        lifespan=lifespan,
    )
    app.state.engine = engine_state

    @app.get("/health")
    async def health() -> dict[str, Any]:
        return {
            "status": "ok",
            "service": "talknex-voice-engine",
            "sandboxMode": cfg.voice_sandbox_mode,
            "dbConnected": engine_state.pg_pool is not None,
            "redisConnected": engine_state.redis_client is not None,
            "activeCalls": len(engine_state.active_sessions),
            "activeWhatsAppCalls": len(engine_state.whatsapp_bridge.sessions),
            "maxWhatsAppConcurrency": engine_state.whatsapp_bridge.max_whatsapp_concurrency,
            "udpPortPoolSize": engine_state.whatsapp_bridge.udp_port_pool_size,
            "ragCacheHitRate": engine_state.retriever.cache_hit_rate if engine_state.retriever else 0.0,
        }

    @app.get("/metrics")
    async def metrics() -> Response:
        payload, content_type = render_prometheus_metrics()
        return Response(content=payload, media_type=content_type)

    @app.post("/internal/dispatch")
    async def dispatch_call(
        req: DispatchCallRequest,
        x_talknex_internal_secret: str | None = Header(
            default=None, alias="X-TalkNex-Internal-Secret"
        ),
    ) -> dict[str, Any]:
        expected = cfg.internal_service_secret
        provided = x_talknex_internal_secret or ""
        if not expected or not hmac.compare_digest(provided, expected):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid internal service secret",
            )

        retriever = engine_state.retriever or HybridRetriever(
            settings=cfg,
            pg_pool=engine_state.pg_pool,
            redis_client=engine_state.redis_client,
        )
        tools = engine_state.tools or VoiceToolRegistry(
            settings=cfg, retriever=retriever
        )
        agent_cfg = await fetch_agent_runtime_config(
            cfg, organization_id=req.organizationId, agent_id=req.agentId
        )
        call_ctx = VoiceCallContext(
            call_record_id=req.callRecordId,
            organization_id=req.organizationId,
            agent_id=req.agentId,
            room_name=req.roomName,
            channel=req.channel,
            caller_number=req.callerNumber,
            participant_identity=req.participantIdentity,
            transfer_phone_number=agent_cfg.transfer_phone_number,
            campaign_id=req.campaignId,
            campaign_lead_id=req.campaignLeadId,
        )
        runner = VoiceSessionRunner(
            settings=cfg,
            call_ctx=call_ctx,
            agent_config=agent_cfg,
            retriever=retriever,
            tools=tools,
            on_finalize=lambda cid: engine_state.active_sessions.pop(cid, None),
        )
        engine_state.active_sessions[req.callRecordId] = runner
        await runner.mark_started()

        if not cfg.voice_sandbox_mode:
            try:
                from livekit import api  # type: ignore[import-untyped]

                lk_url = cfg.livekit_url.replace("ws://", "http://").replace(
                    "wss://", "https://"
                )
                lk_api = api.LiveKitAPI(
                    url=lk_url,
                    api_key=cfg.livekit_api_key,
                    api_secret=cfg.livekit_api_secret,
                )
                try:
                    await lk_api.agent_dispatch.create_dispatch(
                        api.CreateAgentDispatchRequest(
                            room=req.roomName,
                            agent_name="talknex-voice-agent",
                            metadata=req.model_dump_json(),
                        )
                    )
                finally:
                    await lk_api.aclose()
            except Exception as exc:
                logger.warning("LiveKit agent dispatch fallback: %s", exc)

        return {
            "dispatched": True,
            "callRecordId": req.callRecordId,
            "roomName": req.roomName,
            "channel": req.channel,
            "sandboxMode": cfg.voice_sandbox_mode,
        }

    @app.post("/internal/calls/{call_record_id}/end")
    async def end_call_session(
        call_record_id: str,
        x_talknex_internal_secret: str | None = Header(
            default=None, alias="X-TalkNex-Internal-Secret"
        ),
    ) -> dict[str, Any]:
        expected = cfg.internal_service_secret
        provided = x_talknex_internal_secret or ""
        if not expected or not hmac.compare_digest(provided, expected):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid internal service secret",
            )
        runner = engine_state.active_sessions.get(call_record_id)
        if runner is None:
            return {"ended": False, "callRecordId": call_record_id, "reason": "NOT_FOUND"}
        payload = await runner.finalize_call(ended_reason="CONTROL_PLANE_END")
        engine_state.active_sessions.pop(call_record_id, None)
        return {"ended": True, "callRecordId": call_record_id, "payload": payload}

    @app.post("/internal/voice-preview")
    async def voice_preview(
        req: VoicePreviewRequest,
        x_talknex_internal_secret: str | None = Header(
            default=None, alias="X-TalkNex-Internal-Secret"
        ),
    ) -> dict[str, Any]:
        expected = cfg.internal_service_secret
        provided = x_talknex_internal_secret or ""
        if not expected or not hmac.compare_digest(provided, expected):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid internal service secret",
            )
        voice_id = req.voiceId.strip().lower()
        if voice_id not in PREVIEW_VOICES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported voiceId '{voice_id}'",
            )
        lang = req.language.strip() or "hi-IN"
        cache_key = f"voice:preview:v2:{voice_id}:{lang}"
        if engine_state.redis_client is not None:
            try:
                cached = await engine_state.redis_client.get(cache_key)
                if cached:
                    return {
                        "voiceId": voice_id,
                        "language": lang,
                        "mimeType": "audio/wav",
                        "cached": True,
                        "audioBase64": cached.decode("utf-8"),
                    }
            except Exception:
                pass

        # Pick a crisp, friendly 2-second sample line matching the voice's gender & language
        voice_meta = PREVIEW_VOICES[voice_id]
        is_male = voice_meta["gender"] == "male"
        display_name = voice_id.capitalize()
        if lang.startswith("en"):
            sample_text = f"Hi! I am {display_name}, your EmperorNexus voice assistant. How can I help you today?"
        elif lang.startswith("gu"):
            sample_text = f"નમસ્તે! હું {display_name} છું, તમારી EmperorNexus વૉઇસ આસિસ્ટન્ટ. આજે હું તમારી શું મદદ કરી શકું?"
        else:
            verb = "बोल रहा हूँ" if is_male else "बोल रही हूँ"
            sample_text = f"नमस्ते! मैं {display_name} {verb}, आपकी EmperorNexus असिस्टेंट। बताइए मैं आपकी क्या मदद कर सकती हूँ?"
            if is_male:
                sample_text = f"नमस्ते! मैं {display_name} {verb}, आपका EmperorNexus असिस्टेंट। बताइए मैं आपकी क्या मदद कर सकता हूँ?"

        sarvam_key = cfg.sarvam_api_key
        if not sarvam_key:
            try:
                provs = await fetch_runtime_providers(cfg)
                for p in provs.get("tts", []):
                    if p.get("adapterId") == "sarvam_bulbul" and p.get("apiKey"):
                        sarvam_key = str(p["apiKey"])
                        break
            except Exception:
                pass

        pcm_parts: list[bytes] = []
        sample_rate = 24000
        if sarvam_key:
            try:
                adapter = SarvamBulbulTTSAdapter(api_key=sarvam_key, model=cfg.sarvam_tts_model)
                async for frame in adapter.synthesize_stream(
                    sample_text, voice_id=voice_id, language=lang, sample_rate=sample_rate
                ):
                    if frame.audio_bytes:
                        pcm_parts.append(frame.audio_bytes)
                        sample_rate = frame.sample_rate or sample_rate
            except Exception as exc:
                logger.warning("Sarvam preview failed (%s); falling back to Edge Neural TTS", exc)
                pcm_parts.clear()

        if not pcm_parts:
            edge = EdgeNeuralTTSAdapter()
            async for frame in edge.synthesize_stream(
                sample_text, voice_id=voice_id, language=lang, sample_rate=sample_rate
            ):
                if frame.audio_bytes:
                    pcm_parts.append(frame.audio_bytes)
                    sample_rate = frame.sample_rate or sample_rate

        wav_bytes = _pcm16_to_wav(b"".join(pcm_parts), sample_rate=sample_rate)
        b64_wav = base64.b64encode(wav_bytes).decode("ascii")
        if engine_state.redis_client is not None and wav_bytes:
            try:
                await engine_state.redis_client.setex(cache_key, 86400, b64_wav.encode("utf-8"))
            except Exception:
                pass

        return {
            "voiceId": voice_id,
            "language": lang,
            "mimeType": "audio/wav",
            "cached": False,
            "audioBase64": b64_wav,
        }

    @app.post("/internal/whatsapp-webrtc/create-offer")
    async def whatsapp_webrtc_create_offer(
        req: WhatsAppWebRTCCreateOfferRequest,
        x_talknex_internal_secret: str | None = Header(
            default=None, alias="X-TalkNex-Internal-Secret"
        ),
    ) -> dict[str, Any]:
        _verify_internal_secret(cfg, x_talknex_internal_secret)
        try:
            return await engine_state.whatsapp_bridge.create_outbound_offer(
                session_id=req.sessionId,
                call_record_id=req.callRecordId,
                organization_id=req.organizationId,
                agent_id=req.agentId,
                caller_number=req.callerNumber,
                contact_name=req.contactName,
                conversation_id=req.conversationId,
                conversation_context=req.conversationContext,
                reason=req.reason,
            )
        except Exception as exc:
            logger.exception("Failed creating WhatsApp WebRTC offer session=%s", req.sessionId)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Failed to create WhatsApp WebRTC offer: {exc}",
            ) from exc

    @app.post("/internal/whatsapp-webrtc/set-answer")
    async def whatsapp_webrtc_set_answer(
        req: WhatsAppWebRTCSetAnswerRequest,
        x_talknex_internal_secret: str | None = Header(
            default=None, alias="X-TalkNex-Internal-Secret"
        ),
    ) -> dict[str, Any]:
        _verify_internal_secret(cfg, x_talknex_internal_secret)
        try:
            return await engine_state.whatsapp_bridge.set_outbound_answer(
                session_id=req.sessionId,
                sdp_answer=req.sdpAnswer,
            )
        except KeyError as exc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=str(exc),
            ) from exc
        except Exception as exc:
            logger.exception("Failed setting WhatsApp WebRTC answer session=%s", req.sessionId)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Failed to apply WhatsApp WebRTC answer: {exc}",
            ) from exc

    @app.post("/internal/whatsapp-webrtc/accept-offer")
    async def whatsapp_webrtc_accept_offer(
        req: WhatsAppWebRTCAcceptOfferRequest,
        x_talknex_internal_secret: str | None = Header(
            default=None, alias="X-TalkNex-Internal-Secret"
        ),
    ) -> dict[str, Any]:
        _verify_internal_secret(cfg, x_talknex_internal_secret)
        try:
            return await engine_state.whatsapp_bridge.accept_inbound_offer(
                session_id=req.sessionId,
                call_record_id=req.callRecordId,
                organization_id=req.organizationId,
                agent_id=req.agentId,
                caller_number=req.callerNumber,
                contact_name=req.contactName,
                conversation_id=req.conversationId,
                sdp_offer=req.sdpOffer,
                conversation_context=req.conversationContext,
            )
        except Exception as exc:
            logger.exception("Failed accepting inbound WhatsApp WebRTC offer session=%s", req.sessionId)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Failed to accept inbound WhatsApp WebRTC offer: {exc}",
            ) from exc

    @app.post("/internal/whatsapp-webrtc/terminate")
    async def whatsapp_webrtc_terminate(
        req: WhatsAppWebRTCTerminateRequest,
        x_talknex_internal_secret: str | None = Header(
            default=None, alias="X-TalkNex-Internal-Secret"
        ),
    ) -> dict[str, Any]:
        _verify_internal_secret(cfg, x_talknex_internal_secret)
        return await engine_state.whatsapp_bridge.terminate_session(
            session_id=req.sessionId,
            reason=req.reason,
            notify_meta=False,
        )

    return app


app = create_app()
