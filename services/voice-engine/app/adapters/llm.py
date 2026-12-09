from __future__ import annotations

import json
import time
from collections.abc import AsyncIterator
from typing import Any

import httpx

from app.adapters.base import (
    BaseLLMAdapter,
    LLMMessage,
    LLMResponseChunk,
    ProviderUnavailableError,
)


def _format_openai_messages(messages: list[LLMMessage]) -> list[dict[str, str]]:
    formatted: list[dict[str, str]] = []
    for msg in messages:
        item: dict[str, str] = {"role": msg.role, "content": msg.content}
        if msg.name:
            item["name"] = msg.name
        formatted.append(item)
    return formatted


# Live verified multilingual Groq chat models (excludes Arabic-only allam-2-7b and 404 llama-3.1-8b-instant)
GROQ_FAST_FALLBACK_MODELS = (
    "qwen/qwen3.8-27b",
    "openai/gpt-oss-20b",
    "openai/gpt-oss-120b",
)
_GROQ_NO_TOOL_MODELS: set[str] = set()


class GroqLLMAdapter(BaseLLMAdapter):
    provider_id = "groq"

    def __init__(self, api_key: str, model: str = "qwen/qwen3.8-27b") -> None:
        self.api_key = api_key.strip()
        self.model = model

    def _candidate_models(self, *, require_tools: bool = False) -> list[str]:
        ordered: list[str] = []
        for candidate in (self.model, *GROQ_FAST_FALLBACK_MODELS):
            if not candidate or candidate in ordered:
                continue
            if require_tools and candidate in _GROQ_NO_TOOL_MODELS:
                continue
            ordered.append(candidate)
        return ordered

    async def stream_chat(
        self,
        messages: list[LLMMessage],
        *,
        tools: list[dict[str, Any]] | None = None,
        temperature: float = 0.3,
        max_tokens: int = 160,
    ) -> AsyncIterator[LLMResponseChunk]:
        if not self.api_key:
            raise ProviderUnavailableError("GROQ_API_KEY is not configured")

        last_err = ""
        for model_id in self._candidate_models(require_tools=bool(tools)):
            t0 = time.perf_counter()
            body: dict[str, Any] = {
                "model": model_id,
                "messages": _format_openai_messages(messages),
                "temperature": temperature,
                "max_tokens": max_tokens,
                "stream": True,
            }
            if model_id.startswith("openai/gpt-oss"):
                body["reasoning_effort"] = "low"
            if tools:
                body["tools"] = tools

            first_token = True
            yielded_any = False
            async with httpx.AsyncClient(timeout=12.0) as client:
                async with client.stream(
                    "POST",
                    "https://api.groq.com/openai/v1/chat/completions",
                    headers={
                        "Authorization": f"Bearer {self.api_key}",
                        "Content-Type": "application/json",
                    },
                    json=body,
                ) as resp:
                    if resp.status_code in (429, 404, 503):
                        detail = (await resp.aread()).decode("utf-8", errors="ignore")
                        last_err = f"Groq LLM ({model_id}) HTTP {resp.status_code}: {detail[:180]}"
                        continue
                    if resp.status_code >= 400:
                        detail = (await resp.aread()).decode("utf-8", errors="ignore")
                        lowered_detail = detail.lower()
                        if resp.status_code == 400 and (
                            "tool calling" in lowered_detail
                            or "tool_use_failed" in lowered_detail
                            or "not supported" in lowered_detail
                        ):
                            last_err = f"Groq LLM ({model_id}) HTTP 400: {detail[:180]}"
                            continue
                        raise ProviderUnavailableError(
                            f"Groq LLM HTTP {resp.status_code}: {detail[:200]}"
                        )
                    async for line in resp.aiter_lines():
                        if not line.startswith("data:"):
                            continue
                        data_str = line[5:].strip()
                        if data_str == "[DONE]":
                            yield LLMResponseChunk(
                                delta="", is_final=True, provider_id=self.provider_id
                            )
                            return
                        chunk_json = json.loads(data_str)
                        choice = chunk_json.get("choices", [{}])[0]
                        delta_obj = choice.get("delta", {})
                        content = delta_obj.get("content") or ""
                        tool_calls = delta_obj.get("tool_calls") or []
                        if content or tool_calls:
                            yielded_any = True
                            ttft = (time.perf_counter() - t0) * 1000.0 if first_token else None
                            first_token = False
                            yield LLMResponseChunk(
                                delta=content,
                                is_final=False,
                                tool_calls=tool_calls,
                                ttft_ms=ttft,
                                provider_id=self.provider_id,
                            )
            if yielded_any:
                return

        raise ProviderUnavailableError(last_err or "Groq LLM models rate-limited or unavailable")


class GeminiFlashLLMAdapter(BaseLLMAdapter):
    provider_id = "gemini_flash"

    def __init__(self, api_key: str, model: str = "gemini-2.5-flash") -> None:
        self.api_key = api_key.strip()
        self.model = model

    async def stream_chat(
        self,
        messages: list[LLMMessage],
        *,
        tools: list[dict[str, Any]] | None = None,
        temperature: float = 0.3,
        max_tokens: int = 350,
    ) -> AsyncIterator[LLMResponseChunk]:
        if not self.api_key:
            raise ProviderUnavailableError("GEMINI_API_KEY is not configured")
        t0 = time.perf_counter()
        system_parts = [m.content for m in messages if m.role == "system"]
        contents = [
            {
                "role": "model" if m.role == "assistant" else "user",
                "parts": [{"text": m.content}],
            }
            for m in messages
            if m.role != "system"
        ]
        body: dict[str, Any] = {
            "contents": contents,
            "generationConfig": {
                "temperature": temperature,
                "maxOutputTokens": max_tokens,
            },
        }
        if system_parts:
            body["systemInstruction"] = {"parts": [{"text": "\n".join(system_parts)}]}

        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{self.model}:streamGenerateContent?alt=sse&key={self.api_key}"
        )
        first_token = True
        async with httpx.AsyncClient(timeout=15.0) as client:
            async with client.stream("POST", url, json=body) as resp:
                if resp.status_code >= 400:
                    detail = (await resp.aread()).decode("utf-8", errors="ignore")
                    raise ProviderUnavailableError(
                        f"Gemini Flash HTTP {resp.status_code}: {detail[:200]}"
                    )
                async for line in resp.aiter_lines():
                    if not line.startswith("data:"):
                        continue
                    data_str = line[5:].strip()
                    if not data_str:
                        continue
                    payload = json.loads(data_str)
                    candidates = payload.get("candidates", [])
                    if not candidates:
                        continue
                    parts = candidates[0].get("content", {}).get("parts", [])
                    text = "".join(p.get("text", "") for p in parts)
                    if text:
                        ttft = (time.perf_counter() - t0) * 1000.0 if first_token else None
                        first_token = False
                        yield LLMResponseChunk(
                            delta=text,
                            is_final=False,
                            ttft_ms=ttft,
                            provider_id=self.provider_id,
                        )
        yield LLMResponseChunk(delta="", is_final=True, provider_id=self.provider_id)


class OpenAIGPT4oMiniAdapter(BaseLLMAdapter):
    provider_id = "openai_gpt4o_mini"

    def __init__(self, api_key: str, model: str = "gpt-4o-mini") -> None:
        self.api_key = api_key.strip()
        self.model = model

    async def stream_chat(
        self,
        messages: list[LLMMessage],
        *,
        tools: list[dict[str, Any]] | None = None,
        temperature: float = 0.3,
        max_tokens: int = 350,
    ) -> AsyncIterator[LLMResponseChunk]:
        if not self.api_key:
            raise ProviderUnavailableError("OPENAI_API_KEY is not configured")
        t0 = time.perf_counter()
        body: dict[str, Any] = {
            "model": self.model,
            "messages": _format_openai_messages(messages),
            "temperature": temperature,
            "max_tokens": max_tokens,
            "stream": True,
        }
        if tools:
            body["tools"] = tools

        first_token = True
        async with httpx.AsyncClient(timeout=15.0) as client:
            async with client.stream(
                "POST",
                "https://api.openai.com/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {self.api_key}",
                    "Content-Type": "application/json",
                },
                json=body,
            ) as resp:
                if resp.status_code >= 400:
                    detail = (await resp.aread()).decode("utf-8", errors="ignore")
                    raise ProviderUnavailableError(
                        f"OpenAI HTTP {resp.status_code}: {detail[:200]}"
                    )
                async for line in resp.aiter_lines():
                    if not line.startswith("data:"):
                        continue
                    data_str = line[5:].strip()
                    if data_str == "[DONE]":
                        yield LLMResponseChunk(
                            delta="", is_final=True, provider_id=self.provider_id
                        )
                        break
                    chunk_json = json.loads(data_str)
                    delta_obj = chunk_json.get("choices", [{}])[0].get("delta", {})
                    content = delta_obj.get("content") or ""
                    tool_calls = delta_obj.get("tool_calls") or []
                    if content or tool_calls:
                        ttft = (time.perf_counter() - t0) * 1000.0 if first_token else None
                        first_token = False
                        yield LLMResponseChunk(
                            delta=content,
                            is_final=False,
                            tool_calls=tool_calls,
                            ttft_ms=ttft,
                            provider_id=self.provider_id,
                        )


class SandboxLLMAdapter(BaseLLMAdapter):
    provider_id = "sandbox"

    async def stream_chat(
        self,
        messages: list[LLMMessage],
        *,
        tools: list[dict[str, Any]] | None = None,
        temperature: float = 0.3,
        max_tokens: int = 350,
    ) -> AsyncIterator[LLMResponseChunk]:
        t0 = time.perf_counter()
        last_user = ""
        for msg in reversed(messages):
            if msg.role == "user":
                last_user = msg.content.strip()
                break

        lowered = last_user.lower()
        if any(tok in lowered for tok in ("site visit", "book", "appointment", "कल", "स्लॉट", "મુલાકાત")):
            reply = (
                "ज़रूर! मैं आपका साइट विज़िट स्लॉट कल सुबह 11 बजे के लिए कन्फर्म कर सकती हूँ "
                "और WhatsApp पर प्रोजेक्ट ब्रोशर भी भेज सकती हूँ।"
            )
        elif any(tok in lowered for tok in ("price", "budget", "कीमत", "કિંમત", "bhk")):
            reply = (
                "हमारे प्रोजेक्ट में 2 BHK ₹1.45 Cr से और 3 BHK ₹2.10 Cr से शुरू हैं। "
                "क्या आप इस हफ्ते साइट विज़िट शेड्यूल करना चाहेंगे?"
            )
        elif any(tok in lowered for tok in ("human", "agent", "representative", "बात करनी", "માણસ")):
            reply = "जी बिल्कुल, मैं अभी आपकी कॉल हमारे सीनियर सेल्स एडवाइज़र को ट्रांसफर कर रही हूँ।"
        else:
            reply = (
                "धन्यवाद! मैं आपकी पूरी मदद करने के लिए यहाँ हूँ। कृपया बताएं कि आप किस विकल्प "
                "या समय के बारे में जानकारी चाहते हैं।"
            )

        ttft = (time.perf_counter() - t0) * 1000.0
        words = reply.split(" ")
        for idx, word in enumerate(words):
            suffix = " " if idx < len(words) - 1 else ""
            yield LLMResponseChunk(
                delta=word + suffix,
                is_final=False,
                ttft_ms=ttft if idx == 0 else None,
                provider_id=self.provider_id,
            )
        yield LLMResponseChunk(delta="", is_final=True, provider_id=self.provider_id)
