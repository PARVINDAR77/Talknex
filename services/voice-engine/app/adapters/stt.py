from __future__ import annotations

import io
import time
import wave

import httpx

from app.adapters.base import (
    BaseSTTAdapter,
    ProviderQuotaExhaustedError,
    ProviderUnavailableError,
    STTTranscript,
)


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
        self._client: httpx.AsyncClient | None = None

    def _get_client(self) -> httpx.AsyncClient:
        if self._client is None or self._client.is_closed:
            self._client = httpx.AsyncClient(timeout=10.0)
        return self._client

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
        # saaras:v3 supports language_code="unknown" auto-detection + mode="codemix" for Hinglish/Gujarati/English
        if self.model == "saaras:v3":
            form_data: dict[str, str] = {
                "model": self.model,
                "language_code": "unknown" if language in ("", "unknown", "auto") else language,
                "mode": "codemix",
            }
        else:
            form_data = {
                "model": self.model,
                "language_code": "hi-IN" if language in ("", "unknown", "auto") else language,
            }
        client = self._get_client()
        resp = await client.post(
            "https://api.sarvam.ai/speech-to-text",
            headers={"api-subscription-key": self.api_key},
            data=form_data,
            files={"file": ("audio.wav", wav_bytes, "audio/wav")},
        )
        if resp.status_code == 402:
            raise ProviderQuotaExhaustedError(
                f"Sarvam STT HTTP 402: {resp.text[:200]}"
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
            if resp.status_code == 402:
                raise ProviderQuotaExhaustedError(
                    f"Deepgram STT HTTP 402: {resp.text[:200]}"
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
        self._client: httpx.AsyncClient | None = None

    def _get_client(self) -> httpx.AsyncClient:
        if self._client is None or self._client.is_closed:
            self._client = httpx.AsyncClient(timeout=10.0)
        return self._client

    @staticmethod
    def _filter_verbose_payload(payload: dict) -> tuple[str, float]:
        """Reject Whisper noise/silence hallucinations using segment no_speech_prob & avg_logprob."""
        raw_text = str(payload.get("text", "")).strip()
        segments = payload.get("segments")
        if not isinstance(segments, list) or not segments:
            return raw_text, 0.90

        kept_parts: list[str] = []
        confidences: list[float] = []
        for seg in segments:
            if not isinstance(seg, dict):
                continue
            no_speech = float(seg.get("no_speech_prob", 0.0) or 0.0)
            avg_logprob = float(seg.get("avg_logprob", -0.2) or -0.2)
            compression = float(seg.get("compression_ratio", 1.0) or 1.0)
            if no_speech >= 0.48 or avg_logprob <= -0.78 or compression >= 2.3:
                continue
            seg_txt = str(seg.get("text", "")).strip()
            if seg_txt:
                kept_parts.append(seg_txt)
                confidences.append(max(0.1, min(0.99, 1.0 - no_speech)))
        if not kept_parts:
            return "", 0.0
        avg_conf = sum(confidences) / len(confidences)
        return " ".join(kept_parts).strip(), avg_conf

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
        whisper_data: dict[str, str] = {
            "model": self.model,
            "response_format": "verbose_json",
            "temperature": "0",
        }
        if language and language not in ("unknown", "auto"):
            whisper_data["language"] = language.split("-")[0]
        client = self._get_client()
        resp = await client.post(
            "https://api.groq.com/openai/v1/audio/transcriptions",
            headers={"Authorization": f"Bearer {self.api_key}"},
            data=whisper_data,
            files={"file": ("audio.wav", wav_bytes, "audio/wav")},
        )
        if resp.status_code == 402:
            raise ProviderQuotaExhaustedError(
                f"Groq Whisper HTTP 402: {resp.text[:200]}"
            )
        if resp.status_code >= 400:
            raise ProviderUnavailableError(
                f"Groq Whisper HTTP {resp.status_code}: {resp.text[:200]}"
            )
        payload = resp.json()
        filtered_text, confidence = self._filter_verbose_payload(payload)
        detected_raw = str(payload.get("language") or "").strip().lower()
        resolved_lang = language
        if language in ("", "unknown", "auto"):
            if detected_raw.startswith("gu"):
                resolved_lang = "gu-IN"
            elif detected_raw.startswith("en"):
                resolved_lang = "en-IN"
            elif detected_raw.startswith("hi"):
                resolved_lang = "hi-IN"
            else:
                resolved_lang = "hi-IN"
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        return STTTranscript(
            text=filtered_text,
            language=resolved_lang,
            confidence=confidence,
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


SarvamSaarasSTTAdapter = SarvamSTTAdapter
