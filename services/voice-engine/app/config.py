from __future__ import annotations

from functools import lru_cache
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Environment-driven configuration for the EmperorNexus Voice Engine."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    port: int = Field(default=8081, alias="PORT")
    log_level: str = Field(default="info", alias="LOG_LEVEL")
    voice_sandbox_mode: bool = Field(default=True, alias="VOICE_SANDBOX_MODE")

    # PostgreSQL 17 + pgvector & Redis 7
    database_url: str = Field(
        default="postgresql://talknex_user:talknex_dev_secret@localhost:5432/talknex_db",
        alias="DATABASE_URL",
    )
    redis_url: str = Field(default="redis://localhost:6379/0", alias="REDIS_URL")

    # LiveKit Server v1.13.11 + LiveKit SIP v1.25
    livekit_url: str = Field(default="ws://localhost:7880", alias="LIVEKIT_URL")
    livekit_api_key: str = Field(default="talknex_lk_dev_key", alias="LIVEKIT_API_KEY")
    livekit_api_secret: str = Field(
        default="change_me_livekit_secret_min_32_chars", alias="LIVEKIT_API_SECRET"
    )

    # Direct Meta WhatsApp Business Calling WebRTC Media Bridge
    wa_webrtc_port_min: int = Field(default=40000, alias="WA_WEBRTC_PORT_MIN")
    wa_webrtc_port_max: int = Field(default=40500, alias="WA_WEBRTC_PORT_MAX")
    public_ip: str = Field(default="", alias="PUBLIC_IP")

    # NestJS Control Plane Internal Hooks & Public Brand Site URL
    internal_api_url: str = Field(default="http://localhost:4000", alias="INTERNAL_API_URL")
    internal_service_secret: str = Field(
        default="change_me_internal_service_secret_min_32_chars",
        alias="INTERNAL_SERVICE_SECRET",
    )
    public_site_url: str = Field(
        default="https://emperornexus.com",
        alias="NEXT_PUBLIC_SITE_URL",
    )

    # Default Pluggable Provider IDs (Native Indian STT + Ultra-Fast LLM + Sarvam/Edge TTS)
    stt_provider: str = Field(default="sarvam", alias="STT_PROVIDER")
    llm_provider: str = Field(default="groq", alias="LLM_PROVIDER")
    tts_provider: str = Field(default="sarvam_bulbul", alias="TTS_PROVIDER")

    # Configurable Provider Model IDs
    deepgram_stt_model: str = Field(default="nova-2", alias="DEEPGRAM_STT_MODEL")
    sarvam_stt_model: str = Field(default="saaras:v3", alias="SARVAM_STT_MODEL")
    sarvam_tts_model: str = Field(default="bulbul:v3", alias="SARVAM_TTS_MODEL")
    groq_llm_model: str = Field(default="qwen/qwen3.8-27b", alias="GROQ_LLM_MODEL")
    gemini_llm_model: str = Field(default="gemini-2.5-flash", alias="GEMINI_LLM_MODEL")

    # Provider API Keys
    sarvam_api_key: str = Field(default="", alias="SARVAM_API_KEY")
    deepgram_api_key: str = Field(default="", alias="DEEPGRAM_API_KEY")
    groq_api_key: str = Field(default="", alias="GROQ_API_KEY")
    gemini_api_key: str = Field(default="", alias="GEMINI_API_KEY")
    openai_api_key: str = Field(default="", alias="OPENAI_API_KEY")
    azure_speech_key: str = Field(default="", alias="AZURE_SPEECH_KEY")
    azure_speech_region: str = Field(default="centralindia", alias="AZURE_SPEECH_REGION")
    cartesia_api_key: str = Field(default="", alias="CARTESIA_API_KEY")
    elevenlabs_api_key: str = Field(default="", alias="ELEVENLABS_API_KEY")

    # RAG & Circuit Breaker tuning
    rag_top_k: int = Field(default=4, alias="RAG_TOP_K")
    rag_candidate_limit: int = Field(default=10, alias="RAG_CANDIDATE_LIMIT")
    rag_hotfacts_ttl_s: int = Field(default=300, alias="RAG_HOTFACTS_TTL_S")
    circuit_breaker_failure_threshold: int = Field(
        default=3, alias="CIRCUIT_BREAKER_FAILURE_THRESHOLD"
    )
    circuit_breaker_recovery_timeout_s: float = Field(
        default=30.0, alias="CIRCUIT_BREAKER_RECOVERY_TIMEOUT_S"
    )
    circuit_breaker_quota_cooldown_s: float = Field(
        default=1800.0, alias="CIRCUIT_BREAKER_QUOTA_COOLDOWN_S"
    )
    # Studio-Grade Neural Voice Isolation (RNNoise + Silero VAD v5 + Soft AGC + Caller Voiceprint Lock)
    noise_cancel_provider: str = Field(default="rnnoise_neural", alias="NOISE_CANCEL_PROVIDER")
    neural_vad_enabled: bool = Field(default=True, alias="NEURAL_VAD_ENABLED")
    speaker_lock_enabled: bool = Field(default=True, alias="SPEAKER_LOCK_ENABLED")
    vad_min_silence_ms: int = Field(default=650, alias="VAD_MIN_SILENCE_MS")
    vad_activation_threshold: float = Field(default=0.50, alias="VAD_ACTIVATION_THRESHOLD")
    vad_barge_in_min_ms: int = Field(default=260, alias="VAD_BARGE_IN_MIN_MS")
    vad_barge_in_min_rms: int = Field(default=240, alias="VAD_BARGE_IN_MIN_RMS")
    vad_coalesce_ms: int = Field(default=140, alias="VAD_COALESCE_MS")
    vad_incomplete_hold_ms: int = Field(default=1400, alias="VAD_INCOMPLETE_HOLD_MS")
    vad_post_playback_echo_guard_ms: int = Field(default=320, alias="VAD_POST_PLAYBACK_ECHO_GUARD_MS")
    wa_speech_min_rms: float = Field(default=85.0, alias="WA_SPEECH_MIN_RMS")
    wa_barge_in_min_rms: float = Field(default=240.0, alias="WA_BARGE_IN_MIN_RMS")
    wa_barge_in_min_ms: int = Field(default=260, alias="WA_BARGE_IN_MIN_MS")
    wa_silence_end_ms: int = Field(default=700, alias="WA_SILENCE_END_MS")
    wa_incomplete_hold_ms: int = Field(default=1600, alias="WA_INCOMPLETE_HOLD_MS")
    # Crisp Smooth Sales Voice Defaults (tunable per agent from EmperorNexus & Convoza UI)
    edge_tts_rate: str = Field(default="+18%", alias="EDGE_TTS_RATE")
    edge_tts_pitch: str = Field(default="+2Hz", alias="EDGE_TTS_PITCH")
    sarvam_tts_pace: float = Field(default=1.15, alias="SARVAM_TTS_PACE")
    # Active-Call Silence & Smart Hold Watchdog (Convoza WhatsApp WebRTC + LiveKit)
    silence_reprompt_sec: float = Field(default=10.0, alias="SILENCE_REPROMPT_SEC")
    silence_hangup_sec: float = Field(default=8.0, alias="SILENCE_HANGUP_SEC")
    silence_hold_grace_sec: float = Field(default=30.0, alias="SILENCE_HOLD_GRACE_SEC")

    @property
    def asyncpg_dsn(self) -> str:
        """Return a PostgreSQL DSN stripped of Prisma-only query parameters like ?schema=public."""
        parsed = urlparse(self.database_url)
        filtered_params = [
            (k, v) for k, v in parse_qsl(parsed.query, keep_blank_values=True) if k != "schema"
        ]
        return urlunparse(parsed._replace(query=urlencode(filtered_params)))


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
