from __future__ import annotations

import hmac
import logging
from contextlib import asynccontextmanager
from typing import Any

import asyncpg
from fastapi import FastAPI, Header, HTTPException, Response, status
from pydantic import BaseModel, Field
from redis import asyncio as aioredis

from app.agent_worker import (
    VoiceSessionRunner,
    fetch_agent_runtime_config,
)
from app.config import Settings, get_settings
from app.metrics import render_prometheus_metrics
from app.rag import HybridRetriever
from app.tools import VoiceCallContext, VoiceChannelType, VoiceToolRegistry

logger = logging.getLogger("talknex.voice_engine")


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


class EngineState:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.pg_pool: asyncpg.Pool | None = None
        self.redis_client: aioredis.Redis | None = None
        self.retriever: HybridRetriever | None = None
        self.tools: VoiceToolRegistry | None = None
        self.active_sessions: dict[str, VoiceSessionRunner] = {}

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

    async def shutdown(self) -> None:
        for runner in list(self.active_sessions.values()):
            await runner.finalize_call(ended_reason="WORKER_SHUTDOWN")
        self.active_sessions.clear()

        if self.redis_client is not None:
            await self.redis_client.aclose()
            self.redis_client = None
        if self.pg_pool is not None:
            await self.pg_pool.close()
            self.pg_pool = None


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
        title="TalkNex Real-Time Voice Engine",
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

    return app


app = create_app()
