from __future__ import annotations

import asyncio
import base64
import json
import logging
import re
import time
from collections.abc import AsyncIterator
from typing import Any
from xml.sax.saxutils import escape

import httpx

from app.adapters.base import (
    BaseTTSAdapter,
    ProviderQuotaExhaustedError,
    ProviderUnavailableError,
    TTSAudioFrame,
)
from app.config import get_settings

logger = logging.getLogger("talknex.tts")


EDGE_INDIAN_FEMALE_VOICE_BY_LANG: dict[str, str] = {
    "hi": "hi-IN-SwaraNeural",
    "hi-in": "hi-IN-SwaraNeural",
    "gu": "gu-IN-DhwaniNeural",
    "gu-in": "gu-IN-DhwaniNeural",
    "en": "en-IN-NeerjaNeural",
    "en-in": "en-IN-NeerjaNeural",
    "mr": "mr-IN-AarohiNeural",
    "mr-in": "mr-IN-AarohiNeural",
    "ta": "ta-IN-PallaviNeural",
    "ta-in": "ta-IN-PallaviNeural",
    "te": "te-IN-ShrutiNeural",
    "te-in": "te-IN-ShrutiNeural",
}

EDGE_INDIAN_MALE_VOICE_BY_LANG: dict[str, str] = {
    "hi": "hi-IN-MadhurNeural",
    "hi-in": "hi-IN-MadhurNeural",
    "gu": "gu-IN-NiranjanNeural",
    "gu-in": "gu-IN-NiranjanNeural",
    "en": "en-IN-PrabhatNeural",
    "en-in": "en-IN-PrabhatNeural",
    "mr": "mr-IN-ManoharNeural",
    "mr-in": "mr-IN-ManoharNeural",
    "ta": "ta-IN-ValluvarNeural",
    "ta-in": "ta-IN-ValluvarNeural",
    "te": "te-IN-MohanNeural",
    "te-in": "te-IN-MohanNeural",
}

MALE_VOICE_HINTS = {
    "abhilash",
    "karun",
    "hitesh",
    "shubh",
    "aditya",
    "rahul",
    "rohan",
    "amit",
    "dev",
    "ratan",
    "varun",
    "manan",
    "sumit",
    "kabir",
    "aayan",
    "ashutosh",
    "advait",
    "anand",
    "tarun",
    "sunny",
    "mani",
    "gokul",
    "vijay",
    "mohit",
    "rehan",
    "soham",
    "vikram",
    "arjun",
    "siddharth",
    "rajesh",
    "madhur",
    "prabhat",
    "niranjan",
    "male",
}


def _is_male_voice_hint(voice_id: str | None) -> bool:
    raw = (voice_id or "").strip().lower()
    if not raw:
        return False
    return raw in MALE_VOICE_HINTS or any(tok in raw for tok in ("madhur", "prabhat", "niranjan", "abhilash", "shubh", "male"))


# Match real spoken letters/digits across Latin + Indic scripts, explicitly excluding danda (।/॥) & punctuation
_SPEAKABLE_TEXT_RE = re.compile(
    r"[A-Za-z0-9\u0904-\u0939\u0958-\u0961\u0966-\u096F\u0985-\u09B9\u0A85-\u0AB9\u0AE6-\u0AEF\u0B85-\u0BB9\u0C05-\u0C39\u0C85-\u0CB9\u0D05-\u0D39]",
    re.UNICODE,
)


class EdgeNeuralTTSAdapter(BaseTTSAdapter):
    """Zero-cost Indian neural voice TTS (Swara/Madhur/Dhwani/Neerja) streamed live as PCM via piped ffmpeg."""

    provider_id = "edge_neural"

    def __init__(self, rate: str | None = None, pitch: str | None = None) -> None:
        settings = get_settings()
        self.rate = (rate or settings.edge_tts_rate or "+18%").strip()
        self.pitch = (pitch or settings.edge_tts_pitch or "+2Hz").strip()

    def _resolve_voice(self, voice_id: str | None, language: str) -> str:
        if voice_id and voice_id.endswith("Neural") and "-" in voice_id:
            return voice_id
        lang_key = (language or "hi-IN").strip().lower()
        table = EDGE_INDIAN_MALE_VOICE_BY_LANG if _is_male_voice_hint(voice_id) else EDGE_INDIAN_FEMALE_VOICE_BY_LANG
        default_v = "hi-IN-MadhurNeural" if _is_male_voice_hint(voice_id) else "hi-IN-SwaraNeural"
        return table.get(lang_key, table.get(lang_key.split("-")[0], default_v))

    async def synthesize_stream(
        self,
        text: str,
        *,
        voice_id: str | None = None,
        language: str = "hi-IN",
        sample_rate: int = 24000,
        rate: str | None = None,
        pitch: str | None = None,
    ) -> AsyncIterator[TTSAudioFrame]:
        clean = (text or "").strip()
        # Guard against punctuation-only or empty micro-clauses that cause edge-tts to return zero audio
        if not clean or not _SPEAKABLE_TEXT_RE.search(clean):
            return
        try:
            import edge_tts  # type: ignore[import-untyped]
        except Exception as exc:
            raise ProviderUnavailableError(f"edge-tts package unavailable: {exc}") from exc

        t0 = time.perf_counter()
        selected_voice = self._resolve_voice(voice_id, language)
        effective_rate = (rate or self.rate or "+18%").strip()
        effective_pitch = (pitch or self.pitch or "+2Hz").strip()
        comm = edge_tts.Communicate(
            clean,
            selected_voice,
            rate=effective_rate,
            pitch=effective_pitch,
        )

        # Spawn ffmpeg with zero-probe low-delay flags so PCM frames stream out immediately as MP3 chunks arrive
        proc = await asyncio.create_subprocess_exec(
            "ffmpeg",
            "-hide_banner",
            "-loglevel",
            "error",
            "-fflags",
            "+nobuffer",
            "-flags",
            "+low_delay",
            "-probesize",
            "32",
            "-analyzeduration",
            "0",
            "-f",
            "mp3",
            "-i",
            "pipe:0",
            "-f",
            "s16le",
            "-acodec",
            "pcm_s16le",
            "-ar",
            str(sample_rate),
            "-ac",
            "1",
            "-flush_packets",
            "1",
            "pipe:1",
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )

        stream_error: list[Exception] = []
        mp3_bytes_written = 0

        async def _feed_mp3_to_ffmpeg() -> None:
            nonlocal mp3_bytes_written
            try:
                async for chunk in comm.stream():
                    if chunk.get("type") == "audio" and chunk.get("data"):
                        data = chunk["data"]
                        mp3_bytes_written += len(data)
                        if proc.stdin is not None and not proc.stdin.is_closing():
                            proc.stdin.write(data)
                            await proc.stdin.drain()
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                stream_error.append(exc)
            finally:
                if proc.stdin is not None and not proc.stdin.is_closing():
                    try:
                        proc.stdin.close()
                        await proc.stdin.wait_closed()
                    except Exception:
                        pass

        writer_task = asyncio.create_task(_feed_mp3_to_ffmpeg())
        # 40ms PCM chunks (even byte count): 1280B @ 16kHz, 1920B @ 24kHz
        chunk_size = max(640, (int(sample_rate * 2 * 0.04) // 2) * 2)
        first = True
        total_pcm_bytes = 0
        carry = b""

        try:
            assert proc.stdout is not None
            while True:
                raw = await proc.stdout.read(chunk_size)
                if not raw:
                    break
                buf = carry + raw
                usable_len = (len(buf) // 2) * 2
                if usable_len <= 0:
                    carry = buf
                    continue
                piece = buf[:usable_len]
                carry = buf[usable_len:]
                total_pcm_bytes += len(piece)
                ttfb = (time.perf_counter() - t0) * 1000.0 if first else None
                first = False
                yield TTSAudioFrame(
                    audio_bytes=piece,
                    sample_rate=sample_rate,
                    mime_type="audio/pcm",
                    ttfb_ms=ttfb,
                    provider_id=self.provider_id,
                )

            await writer_task
            err_bytes = await proc.stderr.read() if proc.stderr is not None else b""
            await proc.wait()

            if stream_error and total_pcm_bytes == 0:
                raise ProviderUnavailableError(f"Edge Neural TTS stream failed: {stream_error[0]}") from stream_error[0]
            if mp3_bytes_written == 0 or total_pcm_bytes == 0:
                err_msg = err_bytes.decode("utf-8", errors="ignore")[:200]
                detail = err_msg or "Edge Neural TTS returned empty audio"
                raise ProviderUnavailableError(f"Edge Neural TTS decode failed: {detail}")
        finally:
            if not writer_task.done():
                writer_task.cancel()
                try:
                    await writer_task
                except BaseException:
                    pass
            if proc.returncode is None:
                try:
                    proc.kill()
                except ProcessLookupError:
                    pass
                try:
                    await proc.wait()
                except Exception:
                    pass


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


SARVAM_V3_SPEAKERS = {
    "shubh",
    "aditya",
    "ritu",
    "priya",
    "neha",
    "rahul",
    "pooja",
    "rohan",
    "simran",
    "kavya",
    "amit",
    "dev",
    "ishita",
    "shreya",
    "ratan",
    "varun",
    "manan",
    "sumit",
    "roopa",
    "kabir",
    "aayan",
    "ashutosh",
    "advait",
    "amelia",
    "sophia",
    "anand",
    "tanya",
    "tarun",
    "sunny",
    "mani",
    "gokul",
    "vijay",
    "shruti",
    "suhani",
    "mohit",
    "kavitha",
    "rehan",
    "soham",
    "rupali",
}

PREVIEW_VOICES: dict[str, dict[str, str]] = {
    "priya": {"label": "Priya (Young & Bright)", "gender": "female"},
    "ritu": {"label": "Ritu (Lively & Sweet)", "gender": "female"},
    "suhani": {"label": "Suhani (Soft & Gentle)", "gender": "female"},
    "simran": {"label": "Simran (Warm & Friendly)", "gender": "female"},
    "tanya": {"label": "Tanya (Modern & Crisp)", "gender": "female"},
    "ishita": {"label": "Ishita (Polished & Clear)", "gender": "female"},
    "shubh": {"label": "Shubh (Warm Indian Male)", "gender": "male"},
    "rohan": {"label": "Rohan (Young Male)", "gender": "male"},
    "kabir": {"label": "Kabir (Calm Male)", "gender": "male"},
}


class SarvamPersistentWSSession:
    """Keeps a warm Sarvam bulbul:v3 WebSocket open for a call so TTFB stays ~350-450ms per clause."""

    def __init__(
        self,
        api_key: str,
        *,
        speaker: str,
        language: str = "hi-IN",
        model: str = "bulbul:v3",
        sample_rate: int = 24000,
        pace: float | None = None,
    ) -> None:
        self.api_key = api_key.strip()
        self.speaker = speaker
        self.language = language
        self.model = "bulbul:v3" if model == "bulbul:v2" else model
        self.sample_rate = sample_rate
        raw_pace = pace if pace is not None else get_settings().sarvam_tts_pace
        self.pace = max(0.5, min(2.0, float(raw_pace)))
        self._ws: Any = None
        self._lock = asyncio.Lock()

    async def connect(self) -> None:
        if not self.api_key or self._ws is not None:
            return
        import websockets  # type: ignore[import-untyped]

        url = f"wss://api.sarvam.ai/text-to-speech/ws?model={self.model}&send_completion_event=true"
        ws = await websockets.connect(
            url,
            additional_headers={"Api-Subscription-Key": self.api_key},
            open_timeout=5.0,
            ping_interval=20.0,
            ping_timeout=10.0,
        )
        await ws.send(
            json.dumps(
                {
                    "type": "config",
                    "data": {
                        "target_language_code": self.language,
                        "speaker": self.speaker,
                        "speech_sample_rate": self.sample_rate,
                        "output_audio_codec": "linear16",
                        "enable_preprocessing": True,
                        "pace": self.pace,
                        "temperature": 0.68,
                    },
                }
            )
        )
        self._ws = ws

    async def synthesize_clause(
        self, text: str, *, cancel_event: asyncio.Event | None = None
    ) -> AsyncIterator[TTSAudioFrame]:
        clean = (text or "").strip()
        if not clean:
            return
        async with self._lock:
            t0 = time.perf_counter()
            if self._ws is None:
                await self.connect()
            ws = self._ws
            if ws is None:
                raise ProviderUnavailableError("Sarvam WS failed to initialize")
            try:
                await ws.send(json.dumps({"type": "text", "data": {"text": clean}}))
                await ws.send(json.dumps({"type": "flush"}))
                first = True
                while True:
                    if cancel_event is not None and cancel_event.is_set():
                        # Close & reset WS cleanly so stale audio chunks never bleed into next turn
                        await self._drop_ws()
                        return
                    raw_msg = await asyncio.wait_for(ws.recv(), timeout=8.0)
                    msg = json.loads(raw_msg)
                    mtype = msg.get("type")
                    if mtype == "audio":
                        b64 = (msg.get("data") or {}).get("audio")
                        if b64:
                            pcm = strip_wav_header(base64.b64decode(b64))
                            if pcm:
                                ttfb = (time.perf_counter() - t0) * 1000.0 if first else None
                                first = False
                                yield TTSAudioFrame(
                                    audio_bytes=pcm,
                                    sample_rate=self.sample_rate,
                                    mime_type="audio/pcm",
                                    ttfb_ms=ttfb,
                                    provider_id="sarvam_bulbul",
                                )
                    elif mtype == "event" and (msg.get("data") or {}).get("event_type") == "final":
                        return
                    elif mtype == "error":
                        await self._drop_ws()
                        err_txt = str(msg)
                        if "402" in err_txt or "credit" in err_txt.lower() or "payment" in err_txt.lower():
                            raise ProviderQuotaExhaustedError(f"Sarvam WS HTTP 402: {err_txt[:200]}")
                        raise ProviderUnavailableError(f"Sarvam WS error: {err_txt[:200]}")
            except Exception:
                await self._drop_ws()
                raise

    async def _drop_ws(self) -> None:
        ws = self._ws
        self._ws = None
        if ws is not None:
            try:
                await ws.close()
            except Exception:
                pass

    async def switch_speaker(self, new_speaker: str) -> None:
        """Reconnect persistent WebSocket with a newly selected voice mid-call."""
        clean = (new_speaker or "").strip().lower()
        if not clean or clean not in SARVAM_V3_SPEAKERS or clean == self.speaker:
            return
        async with self._lock:
            self.speaker = clean
            await self._drop_ws()

    async def switch_language(self, new_language: str) -> None:
        """Dynamically switch target_language_code mid-call when caller changes language (hi-IN/gu-IN/en-IN)."""
        clean = (new_language or "").strip()
        if not clean or clean == self.language:
            return
        async with self._lock:
            if clean == self.language:
                return
            self.language = clean
            await self._drop_ws()

    async def close(self) -> None:
        async with self._lock:
            await self._drop_ws()


class SarvamBulbulTTSAdapter(BaseTTSAdapter):
    provider_id = "sarvam_bulbul"

    def __init__(self, api_key: str, model: str = "bulbul:v3", pace: float | None = None) -> None:
        self.api_key = api_key.strip()
        self.model = "bulbul:v3" if model == "bulbul:v2" else model
        raw_pace = pace if pace is not None else get_settings().sarvam_tts_pace
        self.pace = max(0.5, min(2.0, float(raw_pace)))

    def _resolve_speaker(self, voice_id: str | None) -> str:
        raw = (voice_id or "").strip().lower()
        if raw in SARVAM_V3_SPEAKERS:
            return raw
        if _is_male_voice_hint(raw):
            return "shubh"
        # Bright, young, cheerful Indian girl default (replaces mature/deeper kavya)
        return "priya"

    async def synthesize_stream(
        self,
        text: str,
        *,
        voice_id: str | None = None,
        language: str = "hi-IN",
        sample_rate: int = 24000,
    ) -> AsyncIterator[TTSAudioFrame]:
        if not self.api_key:
            raise ProviderUnavailableError("SARVAM_API_KEY is not configured")
        speaker = self._resolve_speaker(voice_id)

        # Prefer real-time WebSocket chunk streaming (~2x lower TTFB than REST)
        try:
            ws_session = SarvamPersistentWSSession(
                self.api_key,
                speaker=speaker,
                language=language,
                model=self.model,
                sample_rate=sample_rate,
                pace=self.pace,
            )
            try:
                got_audio = False
                async for frame in ws_session.synthesize_clause(text):
                    got_audio = True
                    yield frame
                if got_audio:
                    return
            finally:
                await ws_session.close()
        except ProviderQuotaExhaustedError:
            raise
        except Exception as exc:
            exc_lower = str(exc).lower()
            if "402" in exc_lower and (
                "http 402" in exc_lower
                or "status 402" in exc_lower
                or "credit" in exc_lower
                or "payment" in exc_lower
            ):
                raise ProviderQuotaExhaustedError(f"Sarvam TTS WS HTTP 402: {exc}") from exc
            logger.debug("Sarvam WS fallback to REST: %s", exc)

        t0 = time.perf_counter()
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
                    "enable_preprocessing": True,
                    "pace": self.pace,
                    "temperature": 0.68,
                    "speech_sample_rate": sample_rate,
                },
            )
            if resp.status_code == 402:
                raise ProviderQuotaExhaustedError(
                    f"Sarvam TTS HTTP 402: {resp.text[:200]}"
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
