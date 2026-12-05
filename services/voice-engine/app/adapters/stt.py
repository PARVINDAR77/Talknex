from __future__ import annotations

import io
import time
import wave

import httpx

from app.adapters.base import BaseSTTAdapter, ProviderUnavailableError, STTTranscript


def _pcm16_to_wav(pcm_bytes: bytes, sample_rate: int = 16000) -> bytes:
    """Wrap raw PCM-16 mono bytes in a WAV header if not already RIFF/WAV."""
    if pcm_bytes[:4] == b"RIFF":
        return pcm_bytes
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm_bytes)
    return buf.getvalue()


class SarvamSTTAdapter(BaseSTTAdapter):
    provider_id = "sarvam"

    def __init__(self, api_key: str, model: str = "saaras:v3") -> None:
        self.api_key = api_key.strip()
        self.model = "saaras:v3" if model in ("saaras:v2", "saarika:v2") else model

    async def transcribe(
        self,
        audio_bytes: bytes,
        *,
        language: str = "hi-IN",
        sample_rate: int = 16000,
    ) -> STTTranscript:
        if not self.api_key:
            raise ProviderUnavailableError("SARVAM_API_KEY is not configured")
        t0 = time.perf_counter()
        wav_bytes = _pcm16_to_wav(audio_bytes, sample_rate=sample_rate)
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                "https://api.sarvam.ai/speech-to-text",
                headers={"api-subscription-key": self.api_key},
                data={"model": self.model, "language_code": language},
                files={"file": ("audio.wav", wav_bytes, "audio/wav")},
            )
            if resp.status_code >= 400:
                raise ProviderUnavailableError(
                    f"Sarvam STT HTTP {resp.status_code}: {resp.text[:200]}"
                )
            payload = resp.json()
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        return STTTranscript(
            text=str(payload.get("transcript", "")).strip(),
            language=str(payload.get("language_code") or language),
            confidence=0.95,
            is_final=True,
            latency_ms=elapsed_ms,
            provider_id=self.provider_id,
        )


class DeepgramSTTAdapter(BaseSTTAdapter):
    provider_id = "deepgram"

    def __init__(self, api_key: str, model: str = "nova-2") -> None:
        self.api_key = api_key.strip()
        self.model = model

    async def transcribe(
        self,
        audio_bytes: bytes,
        *,
        language: str = "en-IN",
        sample_rate: int = 16000,
    ) -> STTTranscript:
        if not self.api_key:
            raise ProviderUnavailableError("DEEPGRAM_API_KEY is not configured")
        t0 = time.perf_counter()
        dg_lang = language.split("-")[0] if "-" in language else language
        if dg_lang not in ("en", "hi", "ta", "te", "kn", "ml", "mr", "bn", "gu", "multi"):
            dg_lang = "multi"
        wav_bytes = _pcm16_to_wav(audio_bytes, sample_rate=sample_rate)
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                "https://api.deepgram.com/v1/listen",
                params={
                    "model": self.model,
                    "language": dg_lang,
                    "smart_format": "true",
                    "punctuate": "true",
                },
                headers={
                    "Authorization": f"Token {self.api_key}",
                    "Content-Type": "audio/wav",
                },
                content=wav_bytes,
            )
            if resp.status_code >= 400:
                raise ProviderUnavailableError(
                    f"Deepgram STT HTTP {resp.status_code}: {resp.text[:200]}"
                )
            payload = resp.json()
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        alt = (
            payload.get("results", {})
            .get("channels", [{}])[0]
            .get("alternatives", [{}])[0]
        )
        return STTTranscript(
            text=str(alt.get("transcript", "")).strip(),
            language=language,
            confidence=float(alt.get("confidence", 0.92)),
            is_final=True,
            latency_ms=elapsed_ms,
            provider_id=self.provider_id,
        )


class GroqWhisperSTTAdapter(BaseSTTAdapter):
    provider_id = "groq_whisper"

    def __init__(self, api_key: str, model: str = "whisper-large-v3-turbo") -> None:
        self.api_key = api_key.strip()
        self.model = model

    async def transcribe(
        self,
        audio_bytes: bytes,
        *,
        language: str = "hi-IN",
        sample_rate: int = 16000,
    ) -> STTTranscript:
        if not self.api_key:
            raise ProviderUnavailableError("GROQ_API_KEY is not configured")
        t0 = time.perf_counter()
        wav_bytes = _pcm16_to_wav(audio_bytes, sample_rate=sample_rate)
        lang_iso = language.split("-")[0]
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                "https://api.groq.com/openai/v1/audio/transcriptions",
                headers={"Authorization": f"Bearer {self.api_key}"},
                data={"model": self.model, "language": lang_iso, "response_format": "json"},
                files={"file": ("audio.wav", wav_bytes, "audio/wav")},
            )
            if resp.status_code >= 400:
                raise ProviderUnavailableError(
                    f"Groq Whisper HTTP {resp.status_code}: {resp.text[:200]}"
                )
            payload = resp.json()
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        return STTTranscript(
            text=str(payload.get("text", "")).strip(),
            language=language,
            confidence=0.93,
            is_final=True,
            latency_ms=elapsed_ms,
            provider_id=self.provider_id,
        )


class SandboxSTTAdapter(BaseSTTAdapter):
    provider_id = "sandbox"

    async def transcribe(
        self,
        audio_bytes: bytes,
        *,
        language: str = "hi-IN",
        sample_rate: int = 16000,
    ) -> STTTranscript:
        t0 = time.perf_counter()
        # Allow UTF-8 text markers inside sandbox test payloads; otherwise produce deterministic Indian prompt
        decoded = ""
        if audio_bytes.startswith(b"TEXT:"):
            decoded = audio_bytes[5:].decode("utf-8", errors="ignore").strip()
        if not decoded:
            if language.startswith("gu"):
                decoded = "નમસ્તે, મને 2 BHK ફ્લેટની કિંમત અને સાઇટ વિઝિટ વિશે જાણવું છે."
            elif language.startswith("en"):
                decoded = "Hi, I would like to know the pricing and schedule a site visit tomorrow."
            else:
                decoded = "नमस्ते, मुझे 2 BHK की कीमत और कल साइट विज़िट के बारे में जानकारी चाहिए।"
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        return STTTranscript(
            text=decoded,
            language=language,
            confidence=0.99,
            is_final=True,
            latency_ms=elapsed_ms,
            provider_id=self.provider_id,
        )
