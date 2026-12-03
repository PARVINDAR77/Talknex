from __future__ import annotations

import base64
import time
from collections.abc import AsyncIterator
from xml.sax.saxutils import escape

import httpx

from app.adapters.base import BaseTTSAdapter, ProviderUnavailableError, TTSAudioFrame


def strip_wav_header(audio_bytes: bytes) -> bytes:
    """Strip RIFF/WAVE header (44+ bytes up to the 'data' subchunk) returning raw PCM frames."""
    if len(audio_bytes) >= 12 and audio_bytes[:4] == b"RIFF" and audio_bytes[8:12] == b"WAVE":
        offset = 12
        total = len(audio_bytes)
        while offset + 8 <= total:
            chunk_id = audio_bytes[offset : offset + 4]
            chunk_size = int.from_bytes(audio_bytes[offset + 4 : offset + 8], "little")
            data_start = offset + 8
            if chunk_id == b"data":
                return audio_bytes[data_start:]
            offset = data_start + chunk_size + (chunk_size % 2)
        if total > 44:
            return audio_bytes[44:]
    return audio_bytes


class AzureNeuralTTSAdapter(BaseTTSAdapter):
    provider_id = "azure_neural"

    def __init__(self, speech_key: str, region: str = "centralindia") -> None:
        self.speech_key = speech_key.strip()
        self.region = region.strip() or "centralindia"

    async def synthesize_stream(
        self,
        text: str,
        *,
        voice_id: str | None = None,
        language: str = "hi-IN",
        sample_rate: int = 16000,
    ) -> AsyncIterator[TTSAudioFrame]:
        if not self.speech_key:
            raise ProviderUnavailableError("AZURE_SPEECH_KEY is not configured")
        t0 = time.perf_counter()
        selected_voice = voice_id or "hi-IN-SwaraNeural"
        ssml = (
            f"<speak version='1.0' xml:lang='{escape(language)}'>"
            f"<voice name='{escape(selected_voice)}'>{escape(text)}</voice></speak>"
        )
        url = f"https://{self.region}.tts.speech.microsoft.com/cognitiveservices/v1"
        output_format = (
            "raw-16khz-16bit-mono-pcm"
            if sample_rate == 16000
            else "raw-24khz-16bit-mono-pcm"
        )
        first = True
        async with httpx.AsyncClient(timeout=15.0) as client:
            async with client.stream(
                "POST",
                url,
                headers={
                    "Ocp-Apim-Subscription-Key": self.speech_key,
                    "Content-Type": "application/ssml+xml",
                    "X-Microsoft-OutputFormat": output_format,
                    "User-Agent": "TalkNexVoiceEngine/1.0",
                },
                content=ssml.encode("utf-8"),
            ) as resp:
                if resp.status_code >= 400:
                    detail = (await resp.aread()).decode("utf-8", errors="ignore")
                    raise ProviderUnavailableError(
                        f"Azure TTS HTTP {resp.status_code}: {detail[:200]}"
                    )
                async for chunk in resp.aiter_bytes(chunk_size=3200):
                    if chunk:
                        ttfb = (time.perf_counter() - t0) * 1000.0 if first else None
                        first = False
                        yield TTSAudioFrame(
                            audio_bytes=chunk,
                            sample_rate=sample_rate,
                            mime_type="audio/pcm",
                            ttfb_ms=ttfb,
                            provider_id=self.provider_id,
                        )


class SarvamBulbulTTSAdapter(BaseTTSAdapter):
    provider_id = "sarvam_bulbul"

    def __init__(self, api_key: str, model: str = "bulbul:v2") -> None:
        self.api_key = api_key.strip()
        self.model = model

    async def synthesize_stream(
        self,
        text: str,
        *,
        voice_id: str | None = None,
        language: str = "hi-IN",
        sample_rate: int = 16000,
    ) -> AsyncIterator[TTSAudioFrame]:
        if not self.api_key:
            raise ProviderUnavailableError("SARVAM_API_KEY is not configured")
        t0 = time.perf_counter()
        speaker = voice_id if voice_id and "-" not in voice_id else "anushka"
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                "https://api.sarvam.ai/text-to-speech",
                headers={
                    "api-subscription-key": self.api_key,
                    "Content-Type": "application/json",
                },
                json={
                    "inputs": [text],
                    "target_language_code": language,
                    "speaker": speaker,
                    "model": self.model,
                    "speech_sample_rate": sample_rate,
                },
            )
            if resp.status_code >= 400:
                raise ProviderUnavailableError(
                    f"Sarvam TTS HTTP {resp.status_code}: {resp.text[:200]}"
                )
            payload = resp.json()

        ttfb = (time.perf_counter() - t0) * 1000.0
        audios = payload.get("audios") or []
        for idx, b64_audio in enumerate(audios):
            raw = strip_wav_header(base64.b64decode(b64_audio))
            yield TTSAudioFrame(
                audio_bytes=raw,
                sample_rate=sample_rate,
                mime_type="audio/pcm",
                ttfb_ms=ttfb if idx == 0 else None,
                provider_id=self.provider_id,
            )


class CartesiaTTSAdapter(BaseTTSAdapter):
    provider_id = "cartesia"

    def __init__(self, api_key: str, model: str = "sonic-2") -> None:
        self.api_key = api_key.strip()
        self.model = model

    async def synthesize_stream(
        self,
        text: str,
        *,
        voice_id: str | None = None,
        language: str = "en-IN",
        sample_rate: int = 16000,
    ) -> AsyncIterator[TTSAudioFrame]:
        if not self.api_key:
            raise ProviderUnavailableError("CARTESIA_API_KEY is not configured")
        t0 = time.perf_counter()
        first = True
        async with httpx.AsyncClient(timeout=15.0) as client:
            async with client.stream(
                "POST",
                "https://api.cartesia.ai/tts/bytes",
                headers={
                    "X-API-Key": self.api_key,
                    "Cartesia-Version": "2024-06-10",
                    "Content-Type": "application/json",
                },
                json={
                    "model_id": self.model,
                    "transcript": text,
                    "voice": {"mode": "id", "id": voice_id or "sonic-indian-english"},
                    "language": language.split("-")[0],
                    "output_format": {
                        "container": "raw",
                        "encoding": "pcm_s16le",
                        "sample_rate": sample_rate,
                    },
                },
            ) as resp:
                if resp.status_code >= 400:
                    detail = (await resp.aread()).decode("utf-8", errors="ignore")
                    raise ProviderUnavailableError(
                        f"Cartesia TTS HTTP {resp.status_code}: {detail[:200]}"
                    )
                async for chunk in resp.aiter_bytes(chunk_size=3200):
                    if chunk:
                        ttfb = (time.perf_counter() - t0) * 1000.0 if first else None
                        first = False
                        yield TTSAudioFrame(
                            audio_bytes=chunk,
                            sample_rate=sample_rate,
                            mime_type="audio/pcm",
                            ttfb_ms=ttfb,
                            provider_id=self.provider_id,
                        )


class ElevenLabsTTSAdapter(BaseTTSAdapter):
    provider_id = "elevenlabs"

    def __init__(self, api_key: str, model: str = "eleven_flash_v2_5") -> None:
        self.api_key = api_key.strip()
        self.model = model

    async def synthesize_stream(
        self,
        text: str,
        *,
        voice_id: str | None = None,
        language: str = "en-IN",
        sample_rate: int = 16000,
    ) -> AsyncIterator[TTSAudioFrame]:
        if not self.api_key:
            raise ProviderUnavailableError("ELEVENLABS_API_KEY is not configured")
        t0 = time.perf_counter()
        vid = voice_id or "21m00Tcm4TlvDq8ikWAM"
        url = f"https://api.elevenlabs.io/v1/text-to-speech/{vid}/stream"
        first = True
        async with httpx.AsyncClient(timeout=15.0) as client:
            async with client.stream(
                "POST",
                url,
                params={"output_format": f"pcm_{sample_rate}"},
                headers={
                    "xi-api-key": self.api_key,
                    "Content-Type": "application/json",
                },
                json={
                    "text": text,
                    "model_id": self.model,
                },
            ) as resp:
                if resp.status_code >= 400:
                    detail = (await resp.aread()).decode("utf-8", errors="ignore")
                    raise ProviderUnavailableError(
                        f"ElevenLabs TTS HTTP {resp.status_code}: {detail[:200]}"
                    )
                async for chunk in resp.aiter_bytes(chunk_size=3200):
                    if chunk:
                        ttfb = (time.perf_counter() - t0) * 1000.0 if first else None
                        first = False
                        yield TTSAudioFrame(
                            audio_bytes=chunk,
                            sample_rate=sample_rate,
                            mime_type="audio/pcm",
                            ttfb_ms=ttfb,
                            provider_id=self.provider_id,
                        )


class SandboxTTSAdapter(BaseTTSAdapter):
    provider_id = "sandbox"

    async def synthesize_stream(
        self,
        text: str,
        *,
        voice_id: str | None = None,
        language: str = "hi-IN",
        sample_rate: int = 16000,
    ) -> AsyncIterator[TTSAudioFrame]:
        t0 = time.perf_counter()
        # Generate deterministic 100ms PCM-16 frame per chunk for local/sandbox streaming
        frame_samples = max(320, int(sample_rate * 0.05))
        pcm_chunk = b"\x00\x00" * frame_samples
        ttfb = (time.perf_counter() - t0) * 1000.0
        yield TTSAudioFrame(
            audio_bytes=pcm_chunk,
            sample_rate=sample_rate,
            mime_type="audio/pcm",
            ttfb_ms=ttfb,
            provider_id=self.provider_id,
        )
