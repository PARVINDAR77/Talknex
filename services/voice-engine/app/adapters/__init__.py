from __future__ import annotations

from app.adapters.base import (
    BaseLLMAdapter,
    BaseRealtimeS2SAdapter,
    BaseSTTAdapter,
    BaseTTSAdapter,
    LLMMessage,
    LLMResponseChunk,
    ProviderUnavailableError,
    S2SEvent,
    STTTranscript,
    TTSAudioFrame,
)
from app.adapters.circuit_breaker import (
    AllProvidersFailedError,
    CircuitBreaker,
    CircuitState,
    FailoverRouter,
)
from app.adapters.llm import (
    GeminiFlashLLMAdapter,
    GroqLLMAdapter,
    OpenAIGPT4oMiniAdapter,
    SandboxLLMAdapter,
)
from app.adapters.s2s import GeminiLiveAdapter, OpenAIRealtimeAdapter
from app.adapters.stt import (
    DeepgramSTTAdapter,
    GroqWhisperSTTAdapter,
    SandboxSTTAdapter,
    SarvamSTTAdapter,
)
from app.adapters.tts import (
    AzureNeuralTTSAdapter,
    CartesiaTTSAdapter,
    ElevenLabsTTSAdapter,
    SandboxTTSAdapter,
    SarvamBulbulTTSAdapter,
    strip_wav_header,
)
from app.config import Settings


def _prioritize_chain(
    preferred_id: str,
    registry: dict[str, object],
    default_order: list[str],
) -> list:
    ordered_ids: list[str] = []
    if preferred_id in registry:
        ordered_ids.append(preferred_id)
    for pid in default_order:
        if pid not in ordered_ids and pid in registry:
            ordered_ids.append(pid)
    return [registry[pid] for pid in ordered_ids]


def build_stt_router(
    settings: Settings, primary_provider: str | None = None
) -> FailoverRouter[BaseSTTAdapter]:
    preferred = (primary_provider or settings.stt_provider or "sarvam").lower()
    sandbox = SandboxSTTAdapter()
    registry: dict[str, BaseSTTAdapter] = {
        "sarvam": SarvamSTTAdapter(settings.sarvam_api_key),
        "deepgram": DeepgramSTTAdapter(settings.deepgram_api_key),
        "groq_whisper": GroqWhisperSTTAdapter(settings.groq_api_key),
        "sandbox": sandbox,
    }
    if preferred == "sandbox":
        chain: list[BaseSTTAdapter] = [sandbox]
    else:
        chain = _prioritize_chain(preferred, registry, ["sarvam", "deepgram", "groq_whisper"])
    return FailoverRouter(
        category="stt",
        adapters=chain,
        sandbox_adapter=sandbox,
        sandbox_mode=settings.voice_sandbox_mode,
        failure_threshold=settings.circuit_breaker_failure_threshold,
        recovery_timeout_s=settings.circuit_breaker_recovery_timeout_s,
    )


def build_llm_router(
    settings: Settings, primary_provider: str | None = None
) -> FailoverRouter[BaseLLMAdapter]:
    preferred = (primary_provider or settings.llm_provider or "gemini_flash").lower()
    sandbox = SandboxLLMAdapter()
    registry: dict[str, BaseLLMAdapter] = {
        "groq": GroqLLMAdapter(settings.groq_api_key),
        "gemini_flash": GeminiFlashLLMAdapter(settings.gemini_api_key),
        "openai_gpt4o_mini": OpenAIGPT4oMiniAdapter(settings.openai_api_key),
        "sandbox": sandbox,
    }
    if preferred == "sandbox":
        chain: list[BaseLLMAdapter] = [sandbox]
    else:
        chain = _prioritize_chain(
            preferred, registry, ["gemini_flash", "groq", "openai_gpt4o_mini"]
        )
    return FailoverRouter(
        category="llm",
        adapters=chain,
        sandbox_adapter=sandbox,
        sandbox_mode=settings.voice_sandbox_mode,
        failure_threshold=settings.circuit_breaker_failure_threshold,
        recovery_timeout_s=settings.circuit_breaker_recovery_timeout_s,
    )


def build_tts_router(
    settings: Settings, primary_provider: str | None = None
) -> FailoverRouter[BaseTTSAdapter]:
    preferred = (primary_provider or settings.tts_provider or "azure_neural").lower()
    sandbox = SandboxTTSAdapter()
    registry: dict[str, BaseTTSAdapter] = {
        "azure_neural": AzureNeuralTTSAdapter(
            settings.azure_speech_key, settings.azure_speech_region
        ),
        "sarvam_bulbul": SarvamBulbulTTSAdapter(settings.sarvam_api_key),
        "cartesia": CartesiaTTSAdapter(settings.cartesia_api_key),
        "elevenlabs": ElevenLabsTTSAdapter(settings.elevenlabs_api_key),
        "sandbox": sandbox,
    }
    if preferred == "sandbox":
        chain: list[BaseTTSAdapter] = [sandbox]
    else:
        chain = _prioritize_chain(
            preferred, registry, ["azure_neural", "sarvam_bulbul", "cartesia", "elevenlabs"]
        )
    return FailoverRouter(
        category="tts",
        adapters=chain,
        sandbox_adapter=sandbox,
        sandbox_mode=settings.voice_sandbox_mode,
        failure_threshold=settings.circuit_breaker_failure_threshold,
        recovery_timeout_s=settings.circuit_breaker_recovery_timeout_s,
    )


def build_s2s_adapter(
    settings: Settings, provider_id: str
) -> BaseRealtimeS2SAdapter | None:
    normalized = provider_id.lower().strip()
    if normalized == "gemini_live":
        return GeminiLiveAdapter(settings.gemini_api_key)
    if normalized == "openai_realtime":
        return OpenAIRealtimeAdapter(settings.openai_api_key)
    return None


def build_s2s_router(
    settings: Settings, primary_provider: str | None = None
) -> FailoverRouter[BaseRealtimeS2SAdapter] | None:
    preferred = (primary_provider or settings.llm_provider or "").lower().strip()
    if preferred not in ("gemini_live", "openai_realtime"):
        return None
    registry: dict[str, BaseRealtimeS2SAdapter] = {
        "gemini_live": GeminiLiveAdapter(settings.gemini_api_key),
        "openai_realtime": OpenAIRealtimeAdapter(settings.openai_api_key),
    }
    chain = _prioritize_chain(preferred, registry, ["gemini_live", "openai_realtime"])
    return FailoverRouter(
        category="s2s",
        adapters=chain,
        sandbox_adapter=None,
        sandbox_mode=False,
        failure_threshold=settings.circuit_breaker_failure_threshold,
        recovery_timeout_s=settings.circuit_breaker_recovery_timeout_s,
    )


__all__ = [
    "AllProvidersFailedError",
    "AzureNeuralTTSAdapter",
    "BaseLLMAdapter",
    "BaseRealtimeS2SAdapter",
    "BaseSTTAdapter",
    "BaseTTSAdapter",
    "CartesiaTTSAdapter",
    "CircuitBreaker",
    "CircuitState",
    "DeepgramSTTAdapter",
    "ElevenLabsTTSAdapter",
    "FailoverRouter",
    "GeminiFlashLLMAdapter",
    "GeminiLiveAdapter",
    "GroqLLMAdapter",
    "GroqWhisperSTTAdapter",
    "LLMMessage",
    "LLMResponseChunk",
    "OpenAIGPT4oMiniAdapter",
    "OpenAIRealtimeAdapter",
    "ProviderUnavailableError",
    "S2SEvent",
    "STTTranscript",
    "SandboxLLMAdapter",
    "SandboxSTTAdapter",
    "SandboxTTSAdapter",
    "SarvamBulbulTTSAdapter",
    "SarvamSTTAdapter",
    "TTSAudioFrame",
    "build_llm_router",
    "build_s2s_adapter",
    "build_s2s_router",
    "build_stt_router",
    "build_tts_router",
    "strip_wav_header",
]
