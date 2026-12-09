from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import AsyncIterator
from dataclasses import dataclass, field
from typing import Any


class ProviderUnavailableError(RuntimeError):
    """Raised when an AI voice provider is unconfigured, rate-limited, or unreachable."""


class ProviderQuotaExhaustedError(ProviderUnavailableError):
    """Raised on HTTP 402 / exhausted credits so the circuit breaker opens immediately."""


@dataclass(slots=True)
class STTTranscript:
    text: str
    language: str = "hi-IN"
    confidence: float = 1.0
    is_final: bool = True
    latency_ms: float = 0.0
    provider_id: str = ""


@dataclass(slots=True)
class LLMMessage:
    role: str  # "system" | "user" | "assistant" | "tool"
    content: str
    name: str | None = None


@dataclass(slots=True)
class LLMResponseChunk:
    delta: str
    is_final: bool = False
    tool_calls: list[dict[str, Any]] = field(default_factory=list)
    ttft_ms: float | None = None
    provider_id: str = ""


@dataclass(slots=True)
class TTSAudioFrame:
    audio_bytes: bytes
    sample_rate: int = 16000
    channels: int = 1
    mime_type: str = "audio/pcm"
    ttfb_ms: float | None = None
    provider_id: str = ""


@dataclass(slots=True)
class S2SEvent:
    event_type: str  # "transcript" | "audio" | "tool_call" | "turn_complete"
    text: str | None = None
    audio_bytes: bytes | None = None
    tool_call: dict[str, Any] | None = None
    latency_ms: float | None = None
    provider_id: str = ""


class BaseSTTAdapter(ABC):
    provider_id: str = "base_stt"

    @abstractmethod
    async def transcribe(
        self,
        audio_bytes: bytes,
        *,
        language: str = "hi-IN",
        sample_rate: int = 16000,
    ) -> STTTranscript:
        """Transcribe a speech utterance into text."""

    async def stream_transcribe(
        self,
        audio_stream: AsyncIterator[bytes],
        *,
        language: str = "hi-IN",
        sample_rate: int = 16000,
    ) -> AsyncIterator[STTTranscript]:
        """Default streaming wrapper buffering utterance chunks into transcribe()."""
        buffer = bytearray()
        async for chunk in audio_stream:
            buffer.extend(chunk)
        if buffer:
            yield await self.transcribe(
                bytes(buffer), language=language, sample_rate=sample_rate
            )


class BaseLLMAdapter(ABC):
    provider_id: str = "base_llm"

    @abstractmethod
    async def stream_chat(
        self,
        messages: list[LLMMessage],
        *,
        tools: list[dict[str, Any]] | None = None,
        temperature: float = 0.3,
        max_tokens: int = 350,
    ) -> AsyncIterator[LLMResponseChunk]:
        """Stream assistant text tokens and/or tool calls."""

    async def complete_json(
        self,
        messages: list[LLMMessage],
        *,
        temperature: float = 0.1,
        max_tokens: int = 600,
    ) -> str:
        """Collect a complete response string (used for structured JSON tasks)."""
        parts: list[str] = []
        async for chunk in self.stream_chat(
            messages, temperature=temperature, max_tokens=max_tokens
        ):
            if chunk.delta:
                parts.append(chunk.delta)
        return "".join(parts)


class BaseTTSAdapter(ABC):
    provider_id: str = "base_tts"

    @abstractmethod
    async def synthesize_stream(
        self,
        text: str,
        *,
        voice_id: str | None = None,
        language: str = "hi-IN",
        sample_rate: int = 16000,
    ) -> AsyncIterator[TTSAudioFrame]:
        """Stream synthesized audio frames for the given text."""


class BaseRealtimeS2SAdapter(ABC):
    provider_id: str = "base_s2s"

    @abstractmethod
    async def run_turn(
        self,
        audio_bytes: bytes,
        *,
        system_prompt: str,
        language: str = "hi-IN",
        voice_id: str | None = None,
        tools: list[dict[str, Any]] | None = None,
    ) -> AsyncIterator[S2SEvent]:
        """Run a native Speech-to-Speech turn."""
