from __future__ import annotations

import base64
import time
from collections.abc import AsyncIterator
from typing import Any

import httpx

from app.adapters.base import BaseRealtimeS2SAdapter, ProviderUnavailableError, S2SEvent
from app.adapters.tts import strip_wav_header


def _to_gemini_tools(tools: list[dict[str, Any]] | None) -> list[dict[str, Any]] | None:
    if not tools:
        return None
    declarations: list[dict[str, Any]] = []
    for tool in tools:
        fn = tool.get("function") or {}
        if fn.get("name"):
            declarations.append(
                {
                    "name": fn["name"],
                    "description": fn.get("description", ""),
                    "parameters": fn.get("parameters", {"type": "object", "properties": {}}),
                }
            )
    return [{"functionDeclarations": declarations}] if declarations else None


class GeminiLiveAdapter(BaseRealtimeS2SAdapter):
    provider_id = "gemini_live"

    def __init__(self, api_key: str, model: str = "gemini-2.5-flash-native-audio-preview") -> None:
        self.api_key = api_key.strip()
        self.model = model

    async def run_turn(
        self,
        audio_bytes: bytes,
        *,
        system_prompt: str,
        language: str = "hi-IN",
        voice_id: str | None = None,
        tools: list[dict[str, Any]] | None = None,
    ) -> AsyncIterator[S2SEvent]:
        if not self.api_key:
            raise ProviderUnavailableError("GEMINI_API_KEY is not configured for Gemini Live")
        t0 = time.perf_counter()
        encoded_audio = base64.b64encode(audio_bytes).decode("ascii")
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{self.model}:generateContent?key={self.api_key}"
        )
        body: dict[str, Any] = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": [
                {
                    "role": "user",
                    "parts": [
                        {
                            "inlineData": {
                                "mimeType": "audio/pcm;rate=16000",
                                "data": encoded_audio,
                            }
                        }
                    ],
                }
            ],
            "generationConfig": {
                "responseModalities": ["AUDIO", "TEXT"],
            },
        }
        gemini_tools = _to_gemini_tools(tools)
        if gemini_tools:
            body["tools"] = gemini_tools

        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(url, json=body)
            if resp.status_code >= 400:
                raise ProviderUnavailableError(
                    f"Gemini Live HTTP {resp.status_code}: {resp.text[:200]}"
                )
            payload = resp.json()

        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        parts = (
            payload.get("candidates", [{}])[0]
            .get("content", {})
            .get("parts", [])
        )
        for part in parts:
            if "text" in part and part["text"]:
                yield S2SEvent(
                    event_type="transcript",
                    text=part["text"],
                    latency_ms=elapsed_ms,
                    provider_id=self.provider_id,
                )
            if "functionCall" in part and part["functionCall"]:
                fc = part["functionCall"]
                yield S2SEvent(
                    event_type="tool_call",
                    tool_call={
                        "type": "function",
                        "function": {
                            "name": fc.get("name"),
                            "arguments": fc.get("args") or {},
                        },
                    },
                    latency_ms=elapsed_ms,
                    provider_id=self.provider_id,
                )
            inline = part.get("inlineData")
            if inline and inline.get("data"):
                yield S2SEvent(
                    event_type="audio",
                    audio_bytes=strip_wav_header(base64.b64decode(inline["data"])),
                    latency_ms=elapsed_ms,
                    provider_id=self.provider_id,
                )
        yield S2SEvent(event_type="turn_complete", provider_id=self.provider_id)


class OpenAIRealtimeAdapter(BaseRealtimeS2SAdapter):
    provider_id = "openai_realtime"

    def __init__(self, api_key: str, model: str = "gpt-4o-mini-realtime-preview") -> None:
        self.api_key = api_key.strip()
        self.model = model

    async def run_turn(
        self,
        audio_bytes: bytes,
        *,
        system_prompt: str,
        language: str = "en-IN",
        voice_id: str | None = None,
        tools: list[dict[str, Any]] | None = None,
    ) -> AsyncIterator[S2SEvent]:
        if not self.api_key:
            raise ProviderUnavailableError("OPENAI_API_KEY is not configured for OpenAI Realtime")
        t0 = time.perf_counter()
        encoded_audio = base64.b64encode(audio_bytes).decode("ascii")
        body: dict[str, Any] = {
            "model": self.model,
            "modalities": ["text", "audio"],
            "audio": {"voice": voice_id or "alloy", "format": "pcm16"},
            "messages": [
                {"role": "system", "content": system_prompt},
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "input_audio",
                            "input_audio": {"data": encoded_audio, "format": "wav"},
                        }
                    ],
                },
            ],
        }
        if tools:
            body["tools"] = tools

        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                "https://api.openai.com/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {self.api_key}",
                    "Content-Type": "application/json",
                },
                json=body,
            )
            if resp.status_code >= 400:
                raise ProviderUnavailableError(
                    f"OpenAI Realtime HTTP {resp.status_code}: {resp.text[:200]}"
                )
            payload = resp.json()

        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        msg = payload.get("choices", [{}])[0].get("message", {})
        for tc in msg.get("tool_calls") or []:
            yield S2SEvent(
                event_type="tool_call",
                tool_call=tc,
                latency_ms=elapsed_ms,
                provider_id=self.provider_id,
            )
        audio_obj = msg.get("audio") or {}
        if audio_obj.get("transcript"):
            yield S2SEvent(
                event_type="transcript",
                text=audio_obj["transcript"],
                latency_ms=elapsed_ms,
                provider_id=self.provider_id,
            )
        elif msg.get("content"):
            yield S2SEvent(
                event_type="transcript",
                text=msg["content"],
                latency_ms=elapsed_ms,
                provider_id=self.provider_id,
            )
        if audio_obj.get("data"):
            yield S2SEvent(
                event_type="audio",
                audio_bytes=strip_wav_header(base64.b64decode(audio_obj["data"])),
                latency_ms=elapsed_ms,
                provider_id=self.provider_id,
            )
        yield S2SEvent(event_type="turn_complete", provider_id=self.provider_id)
