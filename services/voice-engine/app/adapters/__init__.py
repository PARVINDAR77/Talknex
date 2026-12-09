from __future__ import annotations

from typing import Any

from app.adapters.base import (
    BaseLLMAdapter,
    BaseRealtimeS2SAdapter,
    BaseSTTAdapter,
    BaseTTSAdapter,
    LLMMessage,
    LLMResponseChunk,
    ProviderQuotaExhaustedError,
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
    SarvamSaarasSTTAdapter,
)
from app.adapters.tts import (
    AzureNeuralTTSAdapter,
    CartesiaTTSAdapter,
    EdgeNeuralTTSAdapter,
    ElevenLabsTTSAdapter,
    SandboxTTSAdapter,
    SarvamBulbulTTSAdapter,
    SarvamPersistentWSSession,
    strip_wav_header,
)
from app.config import Settings


def _canonical_adapter_key(raw: str | None) -> str:
    val = (raw or "").strip().lower()
    if not val:
        return ""
    if "deepgram" in val:
        return "deepgram"
    if "groq_whisper" in val or "whisper" in val:
        return "groq_whisper"
    if "sarvam_tts" in val or "sarvam_bulbul" in val or "bulbul" in val:
        return "sarvam_bulbul"
    if "sarvam" in val:
        return "sarvam"
    if "groq" in val:
        return "groq"
    if "gemini_live" in val:
        return "gemini_live"
    if "gemini" in val:
        return "gemini_flash"
    if "openai_realtime" in val:
        return "openai_realtime"
    if "openai" in val or "gpt" in val:
        return "openai_gpt4o_mini"
    if "edge_neural" in val or "edge_tts" in val:
        return "edge_neural"
    if "azure" in val:
        return "azure_neural"
    if "cartesia" in val:
        return "cartesia"
    if "elevenlabs" in val:
        return "elevenlabs"
    return val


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


def _extract_runtime_override(
    runtime_entries: list[dict[str, Any]] | None,
    canonical_key: str,
) -> tuple[str | None, str | None]:
    if not runtime_entries:
        return None, None
    for entry in runtime_entries:
        if _canonical_adapter_key(entry.get("adapterId")) == canonical_key:
            key = entry.get("apiKey") or None
            model = entry.get("defaultModel") or None
            return (str(key).strip() if key else None, str(model).strip() if model else None)
    return None, None


def build_stt_router(
    settings: Settings,
    primary_provider: str | None = None,
    runtime_providers: list[dict[str, Any]] | None = None,
) -> FailoverRouter[BaseSTTAdapter]:
    sandbox = SandboxSTTAdapter()

    dg_key, dg_model = _extract_runtime_override(runtime_providers, "deepgram")
    sv_key, sv_model = _extract_runtime_override(runtime_providers, "sarvam")
    gw_key, gw_model = _extract_runtime_override(runtime_providers, "groq_whisper")

    resolved_dg_key = (dg_key or settings.deepgram_api_key or "").strip()
    resolved_sv_key = (sv_key or settings.sarvam_api_key or "").strip()
    resolved_gw_key = (gw_key or settings.groq_api_key or "").strip()

    registry: dict[str, BaseSTTAdapter] = {
        "deepgram": DeepgramSTTAdapter(
            resolved_dg_key,
            model=dg_model or settings.deepgram_stt_model,
        ),
        "sarvam": SarvamSTTAdapter(
            resolved_sv_key,
            model=sv_model or settings.sarvam_stt_model,
        ),
        "groq_whisper": GroqWhisperSTTAdapter(
            resolved_gw_key,
            model=gw_model or "whisper-large-v3-turbo",
        ),
        "sandbox": sandbox,
    }

    preferred = _canonical_adapter_key(primary_provider or settings.stt_provider or "sarvam")
    if preferred == "sandbox":
        chain: list[BaseSTTAdapter] = [sandbox]
    elif runtime_providers:
        # Respect Super Admin Priority + Quota Auto-Failover ordering first,
        # while guaranteeing Groq Whisper automatic failover after Sarvam whenever GROQ_API_KEY is configured.
        ordered: list[str] = []
        for entry in runtime_providers:
            ck = _canonical_adapter_key(entry.get("adapterId"))
            if ck in registry and ck not in ordered:
                ordered.append(ck)
        if resolved_gw_key and "groq_whisper" not in ordered:
            if "sarvam" in ordered:
                ordered.insert(ordered.index("sarvam") + 1, "groq_whisper")
            else:
                ordered.append("groq_whisper")
        fallback_order = (
            ("sarvam", "groq_whisper", "deepgram")
            if resolved_gw_key
            else ("sarvam", "deepgram", "groq_whisper")
        )
        for fallback_id in fallback_order:
            if fallback_id not in ordered and fallback_id in registry:
                ordered.append(fallback_id)
        chain = [registry[pid] for pid in ordered]
    else:
        default_order = (
            ["sarvam", "groq_whisper", "deepgram"]
            if resolved_gw_key
            else ["deepgram", "sarvam", "groq_whisper"]
        )
        chain = _prioritize_chain(preferred, registry, default_order)
        if resolved_gw_key and registry["groq_whisper"] not in chain:
            chain.append(registry["groq_whisper"])

    return FailoverRouter(
        category="stt",
        adapters=chain,
        sandbox_adapter=sandbox,
        sandbox_mode=settings.voice_sandbox_mode,
        failure_threshold=settings.circuit_breaker_failure_threshold,
        recovery_timeout_s=settings.circuit_breaker_recovery_timeout_s,
        quota_cooldown_s=settings.circuit_breaker_quota_cooldown_s,
    )


def build_llm_router(
    settings: Settings,
    primary_provider: str | None = None,
    runtime_providers: list[dict[str, Any]] | None = None,
) -> FailoverRouter[BaseLLMAdapter]:
    sandbox = SandboxLLMAdapter()

    gr_key, gr_model = _extract_runtime_override(runtime_providers, "groq")
    gm_key, gm_model = _extract_runtime_override(runtime_providers, "gemini_flash")
    oa_key, oa_model = _extract_runtime_override(runtime_providers, "openai_gpt4o_mini")

    registry: dict[str, BaseLLMAdapter] = {
        "groq": GroqLLMAdapter(
            gr_key or settings.groq_api_key,
            model=gr_model or settings.groq_llm_model,
        ),
        "gemini_flash": GeminiFlashLLMAdapter(
            gm_key or settings.gemini_api_key,
            model=gm_model or settings.gemini_llm_model,
        ),
        "openai_gpt4o_mini": OpenAIGPT4oMiniAdapter(
            oa_key or settings.openai_api_key,
            model=oa_model or "gpt-4o-mini",
        ),
        "sandbox": sandbox,
    }

    preferred = _canonical_adapter_key(primary_provider or settings.llm_provider or "groq")
    if preferred == "sandbox":
        chain: list[BaseLLMAdapter] = [sandbox]
    elif runtime_providers:
        ordered: list[str] = []
        for entry in runtime_providers:
            ck = _canonical_adapter_key(entry.get("adapterId"))
            if ck in registry and ck not in ordered:
                ordered.append(ck)
        for fallback_id in ("groq", "gemini_flash", "openai_gpt4o_mini"):
            if fallback_id not in ordered and fallback_id in registry:
                ordered.append(fallback_id)
        chain = [registry[pid] for pid in ordered]
    else:
        chain = _prioritize_chain(
            preferred, registry, ["groq", "gemini_flash", "openai_gpt4o_mini"]
        )

    return FailoverRouter(
        category="llm",
        adapters=chain,
        sandbox_adapter=sandbox,
        sandbox_mode=settings.voice_sandbox_mode,
        failure_threshold=settings.circuit_breaker_failure_threshold,
        recovery_timeout_s=settings.circuit_breaker_recovery_timeout_s,
        quota_cooldown_s=settings.circuit_breaker_quota_cooldown_s,
    )


def build_tts_router(
    settings: Settings,
    primary_provider: str | None = None,
    runtime_providers: list[dict[str, Any]] | None = None,
) -> FailoverRouter[BaseTTSAdapter]:
    sandbox = SandboxTTSAdapter()

    sv_key, sv_model = _extract_runtime_override(runtime_providers, "sarvam_bulbul")
    az_key, _ = _extract_runtime_override(runtime_providers, "azure_neural")
    ct_key, ct_model = _extract_runtime_override(runtime_providers, "cartesia")
    el_key, el_model = _extract_runtime_override(runtime_providers, "elevenlabs")

    resolved_sv_key = (sv_key or settings.sarvam_api_key or "").strip()
    resolved_az_key = (az_key or settings.azure_speech_key or "").strip()
    resolved_ct_key = (ct_key or settings.cartesia_api_key or "").strip()
    resolved_el_key = (el_key or settings.elevenlabs_api_key or "").strip()

    registry: dict[str, BaseTTSAdapter] = {
        "edge_neural": EdgeNeuralTTSAdapter(
            rate=settings.edge_tts_rate,
            pitch=settings.edge_tts_pitch,
        ),
        "sarvam_bulbul": SarvamBulbulTTSAdapter(
            resolved_sv_key,
            model=sv_model or settings.sarvam_tts_model,
            pace=settings.sarvam_tts_pace,
        ),
        "azure_neural": AzureNeuralTTSAdapter(
            resolved_az_key, settings.azure_speech_region
        ),
        "cartesia": CartesiaTTSAdapter(
            resolved_ct_key,
            model=ct_model or "sonic-2",
        ),
        "elevenlabs": ElevenLabsTTSAdapter(
            resolved_el_key,
            model=el_model or "eleven_flash_v2_5",
        ),
        "sandbox": sandbox,
    }
    configured_paid_keys = {
        "sarvam_bulbul": bool(resolved_sv_key),
        "azure_neural": bool(resolved_az_key),
        "cartesia": bool(resolved_ct_key),
        "elevenlabs": bool(resolved_el_key),
    }

    preferred = _canonical_adapter_key(primary_provider or settings.tts_provider or "sarvam_bulbul")
    if preferred == "sandbox":
        chain: list[BaseTTSAdapter] = [sandbox]
    elif runtime_providers:
        ordered: list[str] = []
        for entry in runtime_providers:
            ck = _canonical_adapter_key(entry.get("adapterId"))
            if ck in registry and ck not in ordered:
                if ck == "edge_neural" or configured_paid_keys.get(ck, False):
                    ordered.append(ck)
        # Always guarantee EdgeNeuralTTSAdapter as zero-silence failover (even when VOICE_SANDBOX_MODE=false)
        if "edge_neural" not in ordered:
            if "sarvam_bulbul" in ordered:
                ordered.insert(ordered.index("sarvam_bulbul") + 1, "edge_neural")
            else:
                ordered.append("edge_neural")
        for fallback_id in ("sarvam_bulbul", "edge_neural", "azure_neural", "cartesia", "elevenlabs"):
            if fallback_id not in ordered and fallback_id in registry:
                ordered.append(fallback_id)
        chain = [registry[pid] for pid in ordered]
    else:
        chain = _prioritize_chain(
            preferred, registry, ["edge_neural", "sarvam_bulbul", "azure_neural", "cartesia", "elevenlabs"]
        )
        if registry["edge_neural"] not in chain:
            chain.append(registry["edge_neural"])

    return FailoverRouter(
        category="tts",
        adapters=chain,
        sandbox_adapter=sandbox,
        sandbox_mode=settings.voice_sandbox_mode,
        failure_threshold=settings.circuit_breaker_failure_threshold,
        recovery_timeout_s=settings.circuit_breaker_recovery_timeout_s,
        quota_cooldown_s=settings.circuit_breaker_quota_cooldown_s,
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
        quota_cooldown_s=settings.circuit_breaker_quota_cooldown_s,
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
    "EdgeNeuralTTSAdapter",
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
    "ProviderQuotaExhaustedError",
    "ProviderUnavailableError",
    "S2SEvent",
    "STTTranscript",
    "SandboxLLMAdapter",
    "SandboxSTTAdapter",
    "SandboxTTSAdapter",
    "SarvamBulbulTTSAdapter",
    "SarvamPersistentWSSession",
    "SarvamSTTAdapter",
    "SarvamSaarasSTTAdapter",
    "TTSAudioFrame",
    "build_llm_router",
    "build_s2s_adapter",
    "build_s2s_router",
    "build_stt_router",
    "build_tts_router",
    "strip_wav_header",
]
