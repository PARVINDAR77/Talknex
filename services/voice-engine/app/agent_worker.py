from __future__ import annotations

import asyncio
import json
import logging
import statistics
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

import asyncpg
import httpx
from redis import asyncio as aioredis

from app.adapters import (
    LLMMessage,
    STTTranscript,
    TTSAudioFrame,
    build_llm_router,
    build_s2s_adapter,
    build_s2s_router,
    build_stt_router,
    build_tts_router,
    strip_wav_header,
)
from app.config import Settings, get_settings
from app.metrics import (
    record_provider_failover,
    record_turn_latencies,
    talknex_active_calls,
)
from app.qualification import LeadQualificationScorer
from app.rag import HybridRetriever
from app.tools import (
    ToolExecutionResult,
    VoiceCallContext,
    VoiceChannelType,
    VoiceToolRegistry,
)

logger = logging.getLogger("talknex.agent_worker")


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
    name: str = "TalkNex AI Agent"
    language_primary: str = "hi-IN"
    system_prompt: str = (
        "You are a concise, polite Indian enterprise voice assistant. "
        "Respond naturally in the caller's language (Hindi, Hinglish, Gujarati, or English)."
    )
    greeting_message: str = (
        "नमस्ते! मैं TalkNex AI असिस्टेंट बोल रही हूँ। बताइए मैं आपकी क्या सहायता कर सकती हूँ?"
    )
    stt_provider: str = "sarvam"
    llm_provider: str = "gemini_flash"
    tts_provider: str = "azure_neural"
    voice_id: str = "hi-IN-SwaraNeural"
    allow_whatsapp_transfer: bool = True
    transfer_phone_number: str | None = None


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

    async def synthesize_text(self, text: str, *, sample_rate: int = 24000) -> tuple[list[TTSAudioFrame], str]:
        """Synthesize arbitrary text (e.g., greeting) through the active failover TTS router."""
        if not text.strip():
            return [], self.agent_config.tts_provider

        async def _synth(adapter: Any) -> list[TTSAudioFrame]:
            out: list[TTSAudioFrame] = []
            async for frame in adapter.synthesize_stream(
                text,
                voice_id=self.agent_config.voice_id,
                language=self.agent_config.language_primary,
                sample_rate=sample_rate,
            ):
                if self._barge_in_event.is_set():
                    break
                pcm = strip_wav_header(frame.audio_bytes)
                if pcm:
                    frame.audio_bytes = pcm
                    frame.mime_type = "audio/pcm"
                    out.append(frame)
            return out

        frames, used_tts = await self.tts_router.execute(_synth)
        self._tts_chars_used += len(text)
        self._last_tts_provider = used_tts
        return frames, used_tts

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
        if name == "send_whatsapp_brochure":
            res = await self.tools.send_whatsapp_brochure(
                self.call_ctx,
                phone_number=args.get("phone_number"),
                template_name=str(args.get("template_name") or "brochure_followup"),
            )
            return name, res
        if name == "transfer_to_human":
            res = await self.tools.transfer_to_human(
                self.call_ctx,
                reason=str(args.get("reason") or "Caller requested human advisor"),
                target_phone=args.get("target_phone"),
            )
            return name, res
        if name == "end_call":
            res = await self.tools.end_call(
                self.call_ctx, reason=str(args.get("reason") or "COMPLETED")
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
                tools=self.tools.tool_schemas(),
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

        # 2. Sub-30ms Tenant-Isolated Hybrid RAG
        rag_t0 = time.perf_counter()
        rag_hits = await self.retriever.retrieve(
            organization_id=self.call_ctx.organization_id,
            agent_id=self.call_ctx.agent_id,
            query=user_text,
        )
        rag_ms = int(round((time.perf_counter() - rag_t0) * 1000.0))

        rag_context = "\n".join(f"- {h.content}" for h in rag_hits)
        turn_messages = list(self.history)
        if rag_context:
            turn_messages.append(
                LLMMessage(
                    role="system",
                    content=f"Grounded Knowledge Base Context:\n{rag_context}",
                )
            )
        turn_messages.append(LLMMessage(role="user", content=user_text))

        # 3. Streaming LLM with Chunked Tool-Call Assembly & Tool Result Continuation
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
                tools=self.tools.tool_schemas(),
                temperature=0.3,
                max_tokens=280,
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

        if not agent_text and tool_result_fallbacks:
            agent_text = " ".join(tool_result_fallbacks).strip()
        if not agent_text:
            agent_text = "जी, मैंने आपकी जानकारी नोट कर ली है। क्या मैं आपकी और कोई सहायता कर सकती हूँ?"

        # 4. Streaming TTS with WAV Header Stripping, Barge-in & Failover
        tts_t0 = time.perf_counter()

        async def _synthesize(adapter: Any) -> tuple[list[TTSAudioFrame], int, bool]:
            frames: list[TTSAudioFrame] = []
            ttfb: int | None = None
            interrupted = False
            async for frame in adapter.synthesize_stream(
                agent_text,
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
                "sttSeconds": round(self._stt_seconds_used or float(duration_seconds), 2),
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

    async def _cleanup_resources(runner_ref: VoiceSessionRunner | None = None) -> None:
        nonlocal cleaned_up, pg_pool, redis_client
        if cleaned_up:
            return
        cleaned_up = True
        if runner_ref is not None:
            await runner_ref.finalize_call()
        if redis_client is not None:
            await redis_client.aclose()
            redis_client = None
        if pg_pool is not None:
            await pg_pool.close()
            pg_pool = None

    # Preload or reuse prewarmed Silero VAD before connecting so no event loop stall happens mid-call
    vad = getattr(ctx.proc, "userdata", {}).get("silero_vad") if hasattr(ctx, "proc") else None
    if vad is None:
        vad = silero.VAD.load(
            min_speech_duration=0.08,
            min_silence_duration=max(0.42, settings.vad_min_silence_ms / 1000.0),
        )

    # Fetch config & providers BEFORE connecting to LiveKit so track_subscribed never races!
    nested_meta = meta.get("metadata") if isinstance(meta.get("metadata"), dict) else {}
    agent_cfg, runtime_providers = await asyncio.gather(
        fetch_agent_runtime_config(settings, organization_id=organization_id, agent_id=agent_id),
        fetch_runtime_providers(settings),
    )
    if nested_meta.get("language"):
        agent_cfg.language_primary = str(nested_meta["language"])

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

    # 24kHz wideband AudioSource for soft, crystal-clear Indian neural speech (matches Sarvam v3 & Edge Neural!)
    OUT_SAMPLE_RATE = 24000
    audio_source = rtc.AudioSource(sample_rate=OUT_SAMPLE_RATE, num_channels=1)
    active_playback_task: asyncio.Task[None] | None = None
    handled_track_sids: set[str] = set()

    async def _publish_data(payload: dict[str, Any]) -> None:
        try:
            raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            await ctx.room.local_participant.publish_data(raw, reliable=True)
        except Exception as exc:
            logger.debug("LiveKit DataChannel publish skipped: %s", exc)

    async def _play_frames(frames: list[TTSAudioFrame]) -> None:
        await _publish_data({"type": "status", "state": "speaking"})
        try:
            for tts_frame in frames:
                if runner._barge_in_event.is_set():
                    break
                pcm_payload = strip_wav_header(tts_frame.audio_bytes)
                frame_sr = tts_frame.sample_rate or OUT_SAMPLE_RATE
                # 20ms chunks for instant <100ms barge-in interruption
                chunk_bytes = int(frame_sr * 0.02) * 2
                for offset in range(0, len(pcm_payload), chunk_bytes):
                    if runner._barge_in_event.is_set():
                        return
                    chunk = pcm_payload[offset : offset + chunk_bytes]
                    samples = len(chunk) // 2
                    if samples > 0:
                        rtc_frame = rtc.AudioFrame(
                            data=chunk,
                            sample_rate=frame_sr,
                            num_channels=tts_frame.channels,
                            samples_per_channel=samples,
                        )
                        await audio_source.capture_frame(rtc_frame)
        except asyncio.CancelledError:
            pass
        finally:
            await _publish_data({"type": "status", "state": "listening"})

    def _cancel_playback() -> None:
        nonlocal active_playback_task
        runner.trigger_barge_in()
        if active_playback_task is not None and not active_playback_task.done():
            active_playback_task.cancel()
        clear_fn = getattr(audio_source, "clear_queue", None)
        if callable(clear_fn):
            try:
                clear_fn()
            except Exception:
                pass

    async def _handle_track(track: rtc.Track) -> None:
        nonlocal active_playback_task
        track_sid = getattr(track, "sid", None) or str(id(track))
        if track_sid in handled_track_sids:
            return
        handled_track_sids.add(track_sid)
        logger.info("Listening to caller audio track sid=%s room=%s", track_sid, ctx.room.name)

        audio_stream = rtc.AudioStream(track, sample_rate=16000, num_channels=1)
        vad_stream = vad.stream()

        async def _pump_audio() -> None:
            try:
                async for event in audio_stream:
                    vad_stream.push_frame(event.frame)
            except Exception as exc:
                logger.warning("Audio pump ended for room %s: %s", ctx.room.name, exc)
            finally:
                vad_stream.end_input()

        pump_task = asyncio.create_task(_pump_audio())
        try:
            async for vad_event in vad_stream:
                evt_name = str(getattr(vad_event, "type", "")).upper()
                if "START_OF_SPEECH" in evt_name:
                    _cancel_playback()
                    await _publish_data({"type": "status", "state": "interrupted"})
                elif "END_OF_SPEECH" in evt_name:
                    frames = getattr(vad_event, "frames", []) or []
                    pcm_bytes = b"".join(bytes(f.data) for f in frames)
                    logger.info(
                        "Caller finished utterance room=%s pcm_bytes=%d",
                        ctx.room.name,
                        len(pcm_bytes),
                    )
                    if len(pcm_bytes) >= 3200:  # >= 100ms of speech (filters tiny clicks)
                        await _publish_data({"type": "status", "state": "thinking"})
                        try:
                            turn_out = await runner.run_turn(
                                pcm_bytes, vad_ms=max(420, settings.vad_min_silence_ms)
                            )
                            logger.info(
                                "Turn done room=%s stt=%s llm=%s tts=%s total_ms=%d user=%r",
                                ctx.room.name,
                                turn_out.stt_provider,
                                turn_out.llm_provider,
                                turn_out.tts_provider,
                                turn_out.total_ms,
                                turn_out.user_text[:80],
                            )
                            if turn_out.user_text:
                                await _publish_data(
                                    {
                                        "type": "transcript",
                                        "speaker": "USER",
                                        "text": turn_out.user_text,
                                        "sttMs": turn_out.stt_ms,
                                    }
                                )
                            if turn_out.agent_text:
                                await _publish_data(
                                    {
                                        "type": "transcript",
                                        "speaker": "AGENT",
                                        "text": turn_out.agent_text,
                                        "latencyMs": turn_out.total_ms,
                                        "sttMs": turn_out.stt_ms,
                                        "ragMs": turn_out.rag_ms,
                                        "llmTtftMs": turn_out.llm_ttft_ms,
                                        "ttsTtfbMs": turn_out.tts_ttfb_ms,
                                        "providers": {
                                            "stt": turn_out.stt_provider,
                                            "llm": turn_out.llm_provider,
                                            "tts": turn_out.tts_provider,
                                        },
                                    }
                                )
                            if turn_out.audio_frames:
                                active_playback_task = asyncio.create_task(
                                    _play_frames(turn_out.audio_frames)
                                )
                            if runner.call_ctx.should_end_call:
                                break
                        except Exception as turn_exc:
                            logger.exception("Voice turn failed in room %s: %s", ctx.room.name, turn_exc)
                            await _publish_data({"type": "status", "state": "listening"})
        finally:
            pump_task.cancel()
            _cancel_playback()
            await _cleanup_resources(runner)

    # CRITICAL: Register track_subscribed BEFORE ctx.connect() so we NEVER miss the caller's mic track!
    @ctx.room.on("track_subscribed")
    def on_track_subscribed(track: rtc.Track, _pub: Any, _participant: Any) -> None:
        if track.kind == rtc.TrackKind.KIND_AUDIO:
            asyncio.create_task(_handle_track(track))

    @ctx.room.on("disconnected")
    def on_disconnected(*_args: Any) -> None:
        asyncio.create_task(_cleanup_resources(runner))

    await ctx.connect(auto_subscribe=AutoSubscribe.AUDIO_ONLY)

    # Also attach any caller audio tracks that were already present at connect time!
    for participant in ctx.room.remote_participants.values():
        for pub in participant.track_publications.values():
            if pub.track is not None and pub.track.kind == rtc.TrackKind.KIND_AUDIO:
                asyncio.create_task(_handle_track(pub.track))

    local_track = rtc.LocalAudioTrack.create_audio_track("talknex-agent-voice", audio_source)
    await ctx.room.local_participant.publish_track(local_track)

    asyncio.create_task(runner.mark_started())

    # Immediately speak greeting on join while already listening for caller barge-in!
    if agent_cfg.greeting_message:
        try:
            greet_frames, greet_tts = await runner.synthesize_text(
                agent_cfg.greeting_message, sample_rate=OUT_SAMPLE_RATE
            )
            await _publish_data(
                {
                    "type": "transcript",
                    "speaker": "AGENT",
                    "text": agent_cfg.greeting_message,
                    "providers": {
                        "stt": runner.agent_config.stt_provider,
                        "llm": runner.agent_config.llm_provider,
                        "tts": greet_tts,
                    },
                }
            )
            active_playback_task = asyncio.create_task(_play_frames(greet_frames))
        except Exception as exc:
            logger.warning("Greeting synthesis failed: %s", exc)


def _prewarm_worker(proc: Any) -> None:
    """Preload Silero VAD once per worker process so first-call latency stays ultra-low."""
    try:
        from livekit.plugins import silero  # type: ignore[import-untyped]

        settings = get_settings()
        proc.userdata["silero_vad"] = silero.VAD.load(
            min_speech_duration=0.08,
            min_silence_duration=max(0.42, settings.vad_min_silence_ms / 1000.0),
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
