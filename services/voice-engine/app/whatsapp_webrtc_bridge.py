from __future__ import annotations

import array
import asyncio
import fractions
import ipaddress
import logging
import random
import re
import socket
import time
from collections import deque
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field, replace
from typing import Any

import httpx

from app.agent_worker import (
    AgentRuntimeConfig,
    VoiceSessionRunner,
    compute_pcm16_rms,
    fetch_agent_runtime_config,
    fetch_runtime_providers,
    is_incomplete_utterance,
)
from app.audio_isolation import NeuralUtteranceSegmenter, compute_rms_pcm16
from app.config import Settings
from app.rag import HybridRetriever
from app.speech_naturalizer import verbalize_for_speech
from app.tools import (
    VoiceCallContext,
    VoiceToolRegistry,
    build_localized_goodbye,
    build_localized_silence_checkin,
)

logger = logging.getLogger("talknex.whatsapp_webrtc")

DEFAULT_STUN_URL = "stun:stun.l.google.com:19302"
WEBRTC_SAMPLE_RATE = 48000
WEBRTC_FRAME_SAMPLES = 960  # 20ms @ 48kHz
WEBRTC_FRAME_BYTES = WEBRTC_FRAME_SAMPLES * 2  # mono s16le
STT_SAMPLE_RATE = 16000

try:
    import numpy as _np  # type: ignore[import-untyped]
except Exception:  # pragma: no cover
    _np = None

try:
    import av as _av  # type: ignore[import-untyped]
    from aiortc import (  # type: ignore[import-untyped]
        MediaStreamTrack as _AiortcMediaStreamTrack,
        RTCConfiguration as _RTCConfiguration,
        RTCIceServer as _RTCIceServer,
        RTCPeerConnection as _RTCPeerConnection,
        RTCSessionDescription as _RTCSessionDescription,
    )

    AIORTC_AVAILABLE = True
except Exception:  # pragma: no cover - allows isolated unit tests without aiortc/av wheels
    _av = None
    _RTCConfiguration = None
    _RTCIceServer = None
    _RTCPeerConnection = None
    _RTCSessionDescription = None
    AIORTC_AVAILABLE = False

    class _AiortcMediaStreamTrack:  # type: ignore[no-redef]
        kind = "audio"

        def __init__(self) -> None:
            self.readyState = "live"

        def stop(self) -> None:
            self.readyState = "ended"


class _FallbackPlane:
    def __init__(self) -> None:
        self.data = b""

    def update(self, raw: bytes) -> None:
        self.data = bytes(raw)

    def __bytes__(self) -> bytes:
        return self.data


class _FallbackAudioFrame:
    """Lightweight AudioFrame mirror used only when PyAV (`av`) is not installed."""

    def __init__(
        self,
        *,
        format: str = "s16",
        layout: str = "mono",
        samples: int = WEBRTC_FRAME_SAMPLES,
    ) -> None:
        self.format_name = format
        self.layout_name = layout
        self.samples = samples
        self.sample_rate = WEBRTC_SAMPLE_RATE
        self.time_base = fractions.Fraction(1, WEBRTC_SAMPLE_RATE)
        self.pts = 0
        self.planes = [_FallbackPlane()]

    def to_pcm_bytes(self) -> bytes:
        return self.planes[0].data


def _build_audio_frame(pcm_bytes: bytes, *, pts: int, sample_rate: int = WEBRTC_SAMPLE_RATE) -> Any:
    if _av is not None:
        frame = _av.AudioFrame(format="s16", layout="mono", samples=WEBRTC_FRAME_SAMPLES)
        frame.sample_rate = sample_rate
        frame.time_base = fractions.Fraction(1, sample_rate)
        frame.pts = pts
        frame.planes[0].update(pcm_bytes)
        return frame
    frame = _FallbackAudioFrame(format="s16", layout="mono", samples=WEBRTC_FRAME_SAMPLES)
    frame.sample_rate = sample_rate
    frame.time_base = fractions.Fraction(1, sample_rate)
    frame.pts = pts
    frame.planes[0].update(pcm_bytes)
    return frame


def resample_pcm16_mono(pcm_bytes: bytes, src_rate: int, dst_rate: int) -> bytes:
    """Linearly resample 16-bit signed little-endian mono PCM between arbitrary sample rates."""
    if not pcm_bytes:
        return b""
    even_len = len(pcm_bytes) - (len(pcm_bytes) % 2)
    if even_len <= 0:
        return b""
    trimmed = pcm_bytes[:even_len]
    if src_rate <= 0 or dst_rate <= 0 or src_rate == dst_rate:
        return trimmed

    src_count = even_len // 2
    dst_count = max(1, int(round(src_count * (dst_rate / float(src_rate)))))

    if _np is not None:
        src_arr = _np.frombuffer(trimmed, dtype="<i2").astype(_np.float32)
        if src_count == 1:
            dst_arr = _np.full(dst_count, src_arr[0], dtype=_np.float32)
        else:
            x_old = _np.linspace(0.0, float(src_count - 1), num=src_count, dtype=_np.float64)
            x_new = _np.linspace(0.0, float(src_count - 1), num=dst_count, dtype=_np.float64)
            dst_arr = _np.interp(x_new, x_old, src_arr)
        clipped = _np.clip(_np.rint(dst_arr), -32768.0, 32767.0).astype("<i2")
        return clipped.tobytes()

    src_samples = array.array("h")
    src_samples.frombytes(trimmed)
    out = array.array("h", [0] * dst_count)
    if src_count == 1:
        val = src_samples[0]
        for i in range(dst_count):
            out[i] = val
        return out.tobytes()

    scale = (src_count - 1) / float(max(1, dst_count - 1))
    for i in range(dst_count):
        pos = i * scale
        idx = int(pos)
        frac = pos - idx
        s0 = src_samples[idx]
        s1 = src_samples[idx + 1] if idx + 1 < src_count else s0
        val = int(round(s0 + (s1 - s0) * frac))
        if val > 32767:
            val = 32767
        elif val < -32768:
            val = -32768
        out[i] = val
    return out.tobytes()


def resample_16k_to_48k(pcm_bytes: bytes) -> bytes:
    """Upsample 16kHz mono s16le PCM to 48kHz mono s16le PCM for WebRTC Opus."""
    return resample_pcm16_mono(pcm_bytes, STT_SAMPLE_RATE, WEBRTC_SAMPLE_RATE)


def resample_48k_to_16k(pcm_bytes: bytes) -> bytes:
    """Downsample 48kHz mono s16le PCM from WebRTC Opus to 16kHz mono s16le PCM for STT."""
    return resample_pcm16_mono(pcm_bytes, WEBRTC_SAMPLE_RATE, STT_SAMPLE_RATE)


def audio_frame_to_pcm16_rate(frame: Any, target_rate: int) -> bytes:
    """Convert an incoming PyAV AudioFrame (or test stub) into target_rate mono s16le PCM bytes."""
    if frame is None:
        return b""
    if isinstance(frame, (bytes, bytearray)):
        return bytes(frame)

    src_rate = int(getattr(frame, "sample_rate", WEBRTC_SAMPLE_RATE) or WEBRTC_SAMPLE_RATE)

    if isinstance(frame, _FallbackAudioFrame):
        return resample_pcm16_mono(frame.to_pcm_bytes(), src_rate, target_rate)

    if hasattr(frame, "to_ndarray") and _np is not None:
        arr = frame.to_ndarray()
        fmt = getattr(frame, "format", None)
        is_planar = bool(getattr(fmt, "is_planar", False))
        layout = getattr(frame, "layout", None)
        n_channels = int(getattr(layout, "nb_channels", 0) or 0)
        if n_channels <= 0:
            ch_attr = getattr(layout, "channels", None)
            n_channels = len(ch_attr) if ch_attr is not None else 1

        if arr.ndim == 2:
            if is_planar or arr.shape[0] == n_channels:
                mono = arr.astype(_np.float32).mean(axis=0)
            else:
                flat = arr.reshape(-1)
                if n_channels > 1 and flat.size % n_channels == 0:
                    mono = flat.reshape(-1, n_channels).astype(_np.float32).mean(axis=1)
                else:
                    mono = flat.astype(_np.float32)
        else:
            flat = arr.reshape(-1)
            if not is_planar and n_channels > 1 and flat.size % n_channels == 0:
                mono = flat.reshape(-1, n_channels).astype(_np.float32).mean(axis=1)
            else:
                mono = flat.astype(_np.float32)

        if _np.issubdtype(arr.dtype, _np.floating):
            pcm_i16 = _np.clip(_np.rint(mono * 32767.0), -32768.0, 32767.0).astype("<i2")
        else:
            pcm_i16 = _np.clip(_np.rint(mono), -32768.0, 32767.0).astype("<i2")
        return resample_pcm16_mono(pcm_i16.tobytes(), src_rate, target_rate)

    planes = getattr(frame, "planes", None)
    if planes:
        raw = bytes(planes[0])
        return resample_pcm16_mono(raw, src_rate, target_rate)

    return b""


def audio_frame_to_pcm16_16k(frame: Any) -> bytes:
    """Convert an incoming PyAV AudioFrame (or test stub) into 16kHz mono s16le PCM bytes."""
    return audio_frame_to_pcm16_rate(frame, STT_SAMPLE_RATE)


def audio_frame_to_pcm16_48k(frame: Any) -> bytes:
    """Convert an incoming PyAV AudioFrame into native 48kHz mono s16le PCM bytes for RNNoise."""
    return audio_frame_to_pcm16_rate(frame, WEBRTC_SAMPLE_RATE)


def _apply_pcm16_ramp(chunk: bytes, *, fade_in: bool = False, fade_out: bool = False, ramp_samples: int = 192) -> bytes:
    """Apply a tiny 4ms linear fade-in/fade-out ramp on s16le mono PCM to eliminate onset/underrun cracks."""
    if not chunk or (not fade_in and not fade_out):
        return chunk
    n = len(chunk) // 2
    if n < 4:
        return chunk
    r = min(ramp_samples, n // 2)
    if r <= 1:
        return chunk
    samples = array.array("h")
    samples.frombytes(chunk[: n * 2])
    if fade_in:
        for i in range(r):
            samples[i] = int(samples[i] * (i / float(r)))
    if fade_out:
        start = n - r
        for i in range(r):
            samples[start + i] = int(samples[start + i] * ((r - 1 - i) / float(r)))
    return samples.tobytes()


class OutboundAIAudioTrack(_AiortcMediaStreamTrack):
    """WebRTC MediaStreamTrack emitting 48kHz mono s16le 20ms (960-sample) audio frames with anti-crack jitter buffering."""

    kind = "audio"

    def __init__(
        self,
        *,
        sample_rate: int = WEBRTC_SAMPLE_RATE,
        pacing: bool = True,
        max_buffer_seconds: float = 60.0,
        prebuffer_ms: int = 120,
    ) -> None:
        super().__init__()
        self.sample_rate = sample_rate
        self.samples_per_frame = int(sample_rate * 0.02)
        self.frame_bytes = self.samples_per_frame * 2
        self.pacing = pacing
        self.max_buffer_bytes = int(sample_rate * 2 * max_buffer_seconds)
        self._prebuffer_bytes = int(sample_rate * 2 * (max(0, prebuffer_ms) / 1000.0)) if pacing else 0
        self._buffer = bytearray()
        self._pts = 0
        self._start_time: float | None = None
        self._ended = False
        self._recv_started = False
        self._playing_active = False
        self._stream_flushed = False
        self._current_rms: float = 0.0
        self._drained_event = asyncio.Event()
        self._drained_event.set()

    def enqueue_pcm(self, pcm_bytes: bytes, sample_rate: int = WEBRTC_SAMPLE_RATE) -> int:
        """Queue mono s16le PCM (48kHz native preferred; resamples 16k/24k cleanly to 48kHz)."""
        if not pcm_bytes or self._ended:
            return 0
        pcm_48k = resample_pcm16_mono(pcm_bytes, sample_rate, self.sample_rate)
        if not pcm_48k:
            return 0
        available = max(0, self.max_buffer_bytes - len(self._buffer))
        if available <= 0:
            return 0
        if len(pcm_48k) > available:
            pcm_48k = pcm_48k[: available - (available % 2)]
        self._buffer.extend(pcm_48k)
        self._stream_flushed = False
        self._drained_event.clear()
        return len(pcm_48k)

    def mark_stream_flushed(self) -> None:
        """Release any short <prebuffer_ms clip (e.g., 'Bye!') immediately without waiting for more PCM."""
        self._stream_flushed = True

    def clear_queue(self) -> None:
        """Immediately flush all queued outbound TTS audio for <100ms barge-in."""
        self._buffer.clear()
        self._playing_active = False
        self._stream_flushed = False
        self._current_rms = 0.0
        self._drained_event.set()

    @property
    def current_rms(self) -> float:
        return self._current_rms

    @property
    def buffered_bytes(self) -> int:
        return len(self._buffer)

    @property
    def is_speaking(self) -> bool:
        return len(self._buffer) > 0

    async def wait_until_drained(self, timeout_s: float = 15.0) -> None:
        """Wait until all queued outbound PCM has been emitted (returns immediately for non-paced test tracks)."""
        self._stream_flushed = True
        if self._ended or len(self._buffer) == 0:
            return
        if not self.pacing and not self._recv_started:
            return
        try:
            await asyncio.wait_for(self._drained_event.wait(), timeout=timeout_s)
        except asyncio.TimeoutError:
            pass

    def stop(self) -> None:
        self._ended = True
        self._buffer.clear()
        self._playing_active = False
        self._stream_flushed = True
        self._drained_event.set()
        super().stop()

    async def recv(self) -> Any:
        if self._ended or getattr(self, "readyState", "live") != "live":
            raise asyncio.CancelledError("OutboundAIAudioTrack stopped")
        self._recv_started = True

        now = time.monotonic()
        if self._start_time is None:
            self._start_time = now
        elif self.pacing:
            target = self._start_time + (self._pts / float(self.sample_rate))
            wait = target - now
            if wait > 0:
                await asyncio.sleep(wait)
            elif wait < -0.25:
                # Resync wall-clock baseline after long scheduling jitter
                self._start_time = time.monotonic() - (self._pts / float(self.sample_rate))

        # Anti-crack jitter pre-buffer: wait for 120ms buffered (or stream flush) before emitting audio
        if (
            not self._playing_active
            and self._prebuffer_bytes > 0
            and not self._stream_flushed
            and 0 < len(self._buffer) < self._prebuffer_bytes
        ):
            chunk = b"\x00" * self.frame_bytes
        elif len(self._buffer) >= self.frame_bytes:
            was_idle = not self._playing_active
            self._playing_active = True
            chunk = bytes(self._buffer[: self.frame_bytes])
            del self._buffer[: self.frame_bytes]
            emitted_tail = len(self._buffer) == 0
            if was_idle or emitted_tail:
                chunk = _apply_pcm16_ramp(chunk, fade_in=was_idle, fade_out=emitted_tail)
            if emitted_tail:
                self._playing_active = False
                self._drained_event.set()
        elif len(self._buffer) > 0:
            was_idle = not self._playing_active
            raw_tail = _apply_pcm16_ramp(bytes(self._buffer), fade_in=was_idle, fade_out=True)
            chunk = raw_tail + b"\x00" * (self.frame_bytes - len(raw_tail))
            self._buffer.clear()
            self._playing_active = False
            self._drained_event.set()
        else:
            self._playing_active = False
            chunk = b"\x00" * self.frame_bytes
            self._drained_event.set()

        self._current_rms = compute_rms_pcm16(chunk) if self._playing_active else 0.0
        frame = _build_audio_frame(chunk, pts=self._pts, sample_rate=self.sample_rate)
        self._pts += self.samples_per_frame
        return frame


class EnergyUtteranceSegmenter:
    """Near-field speaker-locked RMS + adaptive noise-floor VAD segmenter over 16kHz mono s16le PCM.

    Protects live WhatsApp/Convoza calls from background office chatter, side conversations,
    short desk taps, and post-playback speaker echo tails while preserving crisp intentional barge-in.
    """

    def __init__(
        self,
        *,
        sample_rate: int = STT_SAMPLE_RATE,
        speech_rms_threshold: float = 260.0,
        barge_in_rms_threshold: float = 620.0,
        barge_in_min_ms: int = 380,
        silence_end_ms: int = 700,
        min_utterance_ms: int = 260,
        max_utterance_ms: int = 14000,
        pre_roll_ms: int = 200,
        echo_guard_ms: int = 350,
        adaptive_noise_floor: bool = True,
        clock: Callable[[], float] | None = None,
    ) -> None:
        self.sample_rate = sample_rate
        self.speech_rms_threshold = speech_rms_threshold
        self.barge_in_rms_threshold = barge_in_rms_threshold
        self.barge_in_min_ms = barge_in_min_ms
        self.silence_end_ms = silence_end_ms
        self.min_utterance_ms = min_utterance_ms
        self.max_utterance_ms = max_utterance_ms
        self.pre_roll_bytes = int(sample_rate * 2 * (pre_roll_ms / 1000.0))
        self.echo_guard_ms = echo_guard_ms
        self.adaptive_noise_floor = adaptive_noise_floor
        self._clock = clock or time.monotonic

        self._pre_roll: deque[bytes] = deque()
        self._pre_roll_len = 0
        self._active_chunks: list[bytes] = []
        self._in_speech = False
        self._started_during_ai_speech = False
        self._speech_ms = 0.0
        self._silence_ms = 0.0
        self._barge_in_ms = 0.0
        self._barge_in_drop_ms = 0.0
        self._barge_in_fired = False
        self._active_voiced_rms_sum = 0.0
        self._active_voiced_frames = 0
        self._active_peak_rms = 0.0

        # Adaptive ambient room floor & dynamic near-field caller voice lock (comfortable phone levels)
        self._noise_floor_rms = 90.0
        self._caller_voice_rms = 0.0
        self._was_ai_speaking = False
        self._last_ai_speaking_ended_at = 0.0

    @property
    def noise_floor_rms(self) -> float:
        return self._noise_floor_rms

    @property
    def caller_voice_rms(self) -> float:
        return self._caller_voice_rms

    @property
    def is_in_speech(self) -> bool:
        return self._in_speech

    def _dynamic_speech_threshold(self) -> float:
        if not self.adaptive_noise_floor:
            return self.speech_rms_threshold
        return max(
            self.speech_rms_threshold,
            min(580.0, self._noise_floor_rms * 2.1),
            self._caller_voice_rms * 0.35,
        )

    def _dynamic_barge_in_threshold(self) -> float:
        if not self.adaptive_noise_floor:
            return self.barge_in_rms_threshold
        return max(
            self.barge_in_rms_threshold,
            min(950.0, self._noise_floor_rms * 2.8),
            self._caller_voice_rms * 0.50,
        )

    def _chunk_ms(self, pcm_bytes: bytes) -> float:
        return (len(pcm_bytes) / 2.0) / (self.sample_rate / 1000.0)

    def _reset_active(self) -> None:
        self._active_chunks.clear()
        self._in_speech = False
        self._started_during_ai_speech = False
        self._speech_ms = 0.0
        self._silence_ms = 0.0
        self._barge_in_ms = 0.0
        self._barge_in_drop_ms = 0.0
        self._barge_in_fired = False
        self._active_voiced_rms_sum = 0.0
        self._active_voiced_frames = 0
        self._active_peak_rms = 0.0

    def _finalize_if_valid(self, dynamic_speech_thr: float) -> bytes | None:
        if self._speech_ms < self.min_utterance_ms:
            self._reset_active()
            return None
        # Reject brief spikes during AI playback that never satisfied continuous barge-in
        if self._started_during_ai_speech and not self._barge_in_fired:
            self._reset_active()
            return None
        mean_voiced_rms = self._active_voiced_rms_sum / max(1, self._active_voiced_frames)
        if mean_voiced_rms < dynamic_speech_thr or self._active_peak_rms < dynamic_speech_thr:
            self._reset_active()
            return None
        if self.adaptive_noise_floor and mean_voiced_rms >= self.speech_rms_threshold:
            if self._caller_voice_rms <= 0.0:
                self._caller_voice_rms = min(4000.0, max(450.0, mean_voiced_rms))
            else:
                self._caller_voice_rms = min(
                    4000.0,
                    max(450.0, self._caller_voice_rms * 0.75 + mean_voiced_rms * 0.25),
                )
        utterance = b"".join(self._active_chunks)
        self._reset_active()
        return utterance

    def push_pcm(
        self, pcm_16k: bytes, *, is_ai_speaking: bool = False
    ) -> tuple[bool, bytes | None]:
        """Feed 16kHz PCM frame; returns (barge_in_triggered, completed_utterance_pcm)."""
        if not pcm_16k:
            return False, None

        now = self._clock()
        if self._was_ai_speaking and not is_ai_speaking:
            self._last_ai_speaking_ended_at = now
            # Discard any unconfirmed noise spike that occurred while AI was speaking so
            # the caller's real turn right after AI finishes always starts with a clean slate.
            if self._in_speech and not self._barge_in_fired:
                self._reset_active()
        self._was_ai_speaking = is_ai_speaking

        rms = compute_pcm16_rms(pcm_16k)
        dur_ms = self._chunk_ms(pcm_16k)
        dyn_speech_thr = self._dynamic_speech_threshold()
        dyn_barge_thr = self._dynamic_barge_in_threshold()

        in_echo_guard = (
            not is_ai_speaking
            and self.echo_guard_ms > 0
            and self._last_ai_speaking_ended_at > 0.0
            and ((now - self._last_ai_speaking_ended_at) * 1000.0) < self.echo_guard_ms
        )

        if is_ai_speaking and not self._barge_in_fired:
            # Stay strictly at barge-in threshold throughout AI playback until barge-in is confirmed
            threshold = dyn_barge_thr
        elif in_echo_guard and not self._in_speech:
            # Ignore speaker echo tail immediately after AI finishes speaking unless caller speaks loudly
            threshold = dyn_barge_thr
        else:
            threshold = dyn_speech_thr

        is_voiced = rms >= threshold
        barge_in = False

        if not self._in_speech:
            if is_voiced:
                self._in_speech = True
                self._started_during_ai_speech = is_ai_speaking
                self._silence_ms = 0.0
                self._speech_ms = dur_ms
                self._active_voiced_rms_sum = rms
                self._active_voiced_frames = 1
                self._active_peak_rms = rms
                if self._pre_roll:
                    self._active_chunks.extend(self._pre_roll)
                    self._pre_roll.clear()
                    self._pre_roll_len = 0
                self._active_chunks.append(pcm_16k)
                if is_ai_speaking and rms >= dyn_barge_thr:
                    self._barge_in_ms += dur_ms
                    self._barge_in_drop_ms = 0.0
                    if not self._barge_in_fired and self._barge_in_ms >= self.barge_in_min_ms:
                        self._barge_in_fired = True
                        barge_in = True
            else:
                # Adapt ambient room noise floor smoothly on non-speech frames when AI is silent
                # Slow upward attack (0.03) + faster downward release (0.08) capped at 550 RMS so
                # intermittent coworker chatter never locks out a real near-field caller.
                if self.adaptive_noise_floor and not is_ai_speaking and not in_echo_guard and rms > 15.0:
                    alpha = 0.03 if rms > self._noise_floor_rms else 0.08
                    self._noise_floor_rms = min(
                        260.0,
                        max(70.0, self._noise_floor_rms * (1.0 - alpha) + rms * alpha),
                    )
                self._pre_roll.append(pcm_16k)
                self._pre_roll_len += len(pcm_16k)
                while self._pre_roll and self._pre_roll_len > self.pre_roll_bytes:
                    dropped = self._pre_roll.popleft()
                    self._pre_roll_len -= len(dropped)
            return barge_in, None

        # Currently inside an active speech utterance
        self._active_chunks.append(pcm_16k)
        if is_voiced:
            self._speech_ms += dur_ms
            self._silence_ms = 0.0
            self._active_voiced_rms_sum += rms
            self._active_voiced_frames += 1
            if rms > self._active_peak_rms:
                self._active_peak_rms = rms
            if is_ai_speaking and not self._barge_in_fired:
                if rms >= dyn_barge_thr:
                    self._barge_in_ms += dur_ms
                    self._barge_in_drop_ms = 0.0
                    if self._barge_in_ms >= self.barge_in_min_ms:
                        self._barge_in_fired = True
                        barge_in = True
                else:
                    self._barge_in_drop_ms += dur_ms
                    if self._barge_in_drop_ms >= 60.0:
                        self._barge_in_ms = 0.0
        else:
            self._silence_ms += dur_ms
            if is_ai_speaking and not self._barge_in_fired:
                self._barge_in_drop_ms += dur_ms
                if self._barge_in_drop_ms >= 60.0:
                    self._barge_in_ms = 0.0

        total_ms = self._chunk_ms(b"".join(self._active_chunks))
        if total_ms >= self.max_utterance_ms:
            utterance = self._finalize_if_valid(dyn_speech_thr)
            return barge_in, utterance

        if self._silence_ms >= self.silence_end_ms:
            utterance = self._finalize_if_valid(dyn_speech_thr)
            return barge_in, utterance

        return barge_in, None


_UDP_PATCH_INSTALLED = False
_UDP_PORT_MIN = 40000
_UDP_PORT_MAX = 40500
_ORIG_CREATE_DATAGRAM_ENDPOINT: Any = None


def install_udp_port_range_patch(port_min: int, port_max: int) -> None:
    """Bind aioice/WebRTC ephemeral UDP sockets deterministically inside [port_min, port_max].

    Falls back gracefully to OS ephemeral port allocation if all ports in range are busy.
    """
    global _UDP_PATCH_INSTALLED, _UDP_PORT_MIN, _UDP_PORT_MAX, _ORIG_CREATE_DATAGRAM_ENDPOINT
    if port_min <= 0 or port_max < port_min:
        return
    _UDP_PORT_MIN = port_min
    _UDP_PORT_MAX = port_max
    if _UDP_PATCH_INSTALLED:
        return

    _ORIG_CREATE_DATAGRAM_ENDPOINT = asyncio.BaseEventLoop.create_datagram_endpoint

    async def _bounded_create_datagram_endpoint(
        self: asyncio.BaseEventLoop,
        protocol_factory: Any,
        local_addr: tuple[str, int] | None = None,
        *args: Any,
        **kwargs: Any,
    ) -> Any:
        if (
            local_addr is not None
            and "sock" not in kwargs
            and isinstance(local_addr, tuple)
            and len(local_addr) == 2
            and local_addr[1] == 0
        ):
            host = str(local_addr[0])
            family = socket.AF_INET6 if ":" in host else socket.AF_INET
            ports = list(range(_UDP_PORT_MIN, _UDP_PORT_MAX + 1))
            random.shuffle(ports)
            bound_sock: socket.socket | None = None
            for port in ports:
                sock = socket.socket(family, socket.SOCK_DGRAM)
                try:
                    sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
                    sock.setblocking(False)
                    sock.bind((host, port))
                    bound_sock = sock
                    break
                except OSError:
                    sock.close()
                    continue
            if bound_sock is not None:
                try:
                    return await _ORIG_CREATE_DATAGRAM_ENDPOINT(
                        self,
                        protocol_factory,
                        local_addr=None,
                        *args,
                        sock=bound_sock,
                        **kwargs,
                    )
                except Exception:
                    bound_sock.close()
        return await _ORIG_CREATE_DATAGRAM_ENDPOINT(
            self, protocol_factory, local_addr=local_addr, *args, **kwargs
        )

    asyncio.BaseEventLoop.create_datagram_endpoint = _bounded_create_datagram_endpoint  # type: ignore[method-assign]
    _UDP_PATCH_INSTALLED = True


_HOST_CANDIDATE_RE = re.compile(
    r"^a=candidate:(\S+)\s+(\d+)\s+udp\s+(\d+)\s+(\S+)\s+(\d+)\s+typ\s+host(.*)$",
    re.IGNORECASE,
)


def _is_private_ipv4(addr: str) -> bool:
    try:
        ip = ipaddress.ip_address(addr)
        return isinstance(ip, ipaddress.IPv4Address) and (ip.is_private or ip.is_loopback)
    except ValueError:
        return False


def inject_public_ip_candidate(sdp: str, public_ip: str | None) -> str:
    """Ensure SDP contains a publicly routable srflx candidate when running behind Docker NAT."""
    clean_ip = (public_ip or "").strip()
    if not sdp or not clean_ip:
        return sdp
    if clean_ip in sdp:
        return sdp

    line_sep = "\r\n" if "\r\n" in sdp else "\n"
    lines = sdp.splitlines()
    out_lines: list[str] = []
    injected = False

    for line in lines:
        if line.startswith("c=IN IP4 "):
            addr = line.split(" ", 2)[2].strip()
            if _is_private_ipv4(addr):
                out_lines.append(f"c=IN IP4 {clean_ip}")
                continue
        out_lines.append(line)
        m = _HOST_CANDIDATE_RE.match(line)
        if m:
            foundation, comp, prio, host_ip, port, tail = m.groups()
            if _is_private_ipv4(host_ip):
                srflx_prio = max(1, int(prio) - 1000)
                srflx_line = (
                    f"a=candidate:{foundation}s {comp} udp {srflx_prio} "
                    f"{clean_ip} {port} typ srflx raddr {host_ip} rport {port}{tail}"
                )
                out_lines.append(srflx_line)
                injected = True

    result = line_sep.join(out_lines)
    if sdp.endswith("\r\n") or sdp.endswith("\n"):
        result += line_sep
    if injected:
        logger.debug("Injected PUBLIC_IP=%s srflx candidate into WhatsApp WebRTC SDP", clean_ip)
    return result


@dataclass
class ActiveWhatsAppSession:
    session_id: str
    call_record_id: str
    organization_id: str
    agent_id: str | None
    direction: str  # "outbound" | "inbound"
    pc: Any
    outbound_track: OutboundAIAudioTrack
    runner: VoiceSessionRunner
    created_at: float = field(default_factory=time.monotonic)
    answered: bool = False
    greeting_sent: bool = False
    terminated: bool = False
    ttl_task: asyncio.Task[None] | None = None
    greeting_task: asyncio.Task[None] | None = None
    inbound_tasks: list[asyncio.Task[None]] = field(default_factory=list)
    active_turn_task: asyncio.Task[None] | None = None
    silence_task: asyncio.Task[None] | None = None
    silence_reprompt_sent: bool = False
    silence_hangup_in_progress: bool = False
    pending_incomplete_pcm: bytes = b""
    pending_incomplete_hold_task: asyncio.Task[None] | None = None


class WhatsAppWebRTCBridge:
    """Direct Meta WhatsApp Business Calling WebRTC bridge reusing TalkNex VoiceSessionRunner."""

    def __init__(
        self,
        *,
        settings: Settings,
        retriever: HybridRetriever | None = None,
        tools: VoiceToolRegistry | None = None,
        ice_gather_timeout_s: float = 2.5,
        unanswered_ttl_s: float = 90.0,
        greeting_settle_s: float = 0.4,
        silence_reprompt_sec: float | None = None,
        silence_hangup_sec: float | None = None,
        silence_hold_grace_sec: float | None = None,
        peer_connection_factory: Callable[[Any], Any] | None = None,
        runner_factory: Callable[..., Awaitable[VoiceSessionRunner]] | None = None,
        track_pacing: bool = True,
        http_client: httpx.AsyncClient | None = None,
    ) -> None:
        self.settings = settings
        self.retriever = retriever
        self.tools = tools
        self.ice_gather_timeout_s = ice_gather_timeout_s
        self.unanswered_ttl_s = unanswered_ttl_s
        self.greeting_settle_s = greeting_settle_s
        self.silence_reprompt_sec = (
            float(silence_reprompt_sec)
            if silence_reprompt_sec is not None
            else float(settings.silence_reprompt_sec)
        )
        self.silence_hangup_sec = (
            float(silence_hangup_sec)
            if silence_hangup_sec is not None
            else float(settings.silence_hangup_sec)
        )
        self.silence_hold_grace_sec = (
            float(silence_hold_grace_sec)
            if silence_hold_grace_sec is not None
            else float(settings.silence_hold_grace_sec)
        )
        self._peer_connection_factory = peer_connection_factory
        self._runner_factory = runner_factory
        self._track_pacing = track_pacing
        self._http_client = http_client
        self.sessions: dict[str, ActiveWhatsAppSession] = {}
        self._background_finalize_tasks: set[asyncio.Task[Any]] = set()

        if (
            self.settings.wa_webrtc_port_min > 0
            and self.settings.wa_webrtc_port_max >= self.settings.wa_webrtc_port_min
        ):
            install_udp_port_range_patch(
                self.settings.wa_webrtc_port_min,
                self.settings.wa_webrtc_port_max,
            )

    @property
    def udp_port_pool_size(self) -> int:
        if self.settings.wa_webrtc_port_max >= self.settings.wa_webrtc_port_min > 0:
            return (self.settings.wa_webrtc_port_max - self.settings.wa_webrtc_port_min) + 1
        return 0

    @property
    def max_whatsapp_concurrency(self) -> int:
        pool = self.udp_port_pool_size
        if pool <= 0:
            return 120
        return max(10, min(120, pool // 4))

    def _create_peer_connection(self) -> Any:
        if self._peer_connection_factory is not None:
            return self._peer_connection_factory(DEFAULT_STUN_URL)
        if not AIORTC_AVAILABLE or _RTCPeerConnection is None or _RTCConfiguration is None or _RTCIceServer is None:
            raise RuntimeError(
                "aiortc is not installed; install aiortc>=1.9.0,<2.0.0 to accept live WhatsApp WebRTC calls"
            )
        config = _RTCConfiguration(iceServers=[_RTCIceServer(urls=[DEFAULT_STUN_URL])])
        return _RTCPeerConnection(configuration=config)

    def _make_sdp(self, sdp: str, sdp_type: str) -> Any:
        if _RTCSessionDescription is not None:
            return _RTCSessionDescription(sdp=sdp, type=sdp_type)
        return type("SimpleSDP", (), {"sdp": sdp, "type": sdp_type})()

    async def _wait_for_ice_gathering(self, pc: Any) -> str:
        if getattr(pc, "iceGatheringState", None) == "complete":
            local_desc = getattr(pc, "localDescription", None)
            return str(getattr(local_desc, "sdp", "") or "")

        done = asyncio.Event()

        def _check_state(*_args: Any) -> None:
            if getattr(pc, "iceGatheringState", None) == "complete":
                done.set()

        on_fn = getattr(pc, "on", None)
        if callable(on_fn):
            try:
                on_fn("icegatheringstatechange", _check_state)
            except TypeError:
                on_fn("icegatheringstatechange")(_check_state)

        try:
            await asyncio.wait_for(done.wait(), timeout=self.ice_gather_timeout_s)
        except asyncio.TimeoutError:
            logger.debug(
                "ICE gathering timed out after %.2fs; returning gathered SDP candidates",
                self.ice_gather_timeout_s,
            )

        local_desc = getattr(pc, "localDescription", None)
        return str(getattr(local_desc, "sdp", "") or "")

    async def _build_runner(
        self,
        *,
        session_id: str,
        call_record_id: str,
        organization_id: str,
        agent_id: str | None,
        caller_number: str,
        contact_name: str | None,
        conversation_id: str | None,
        conversation_context: str | None,
        reason: str | None,
        outbound_track: OutboundAIAudioTrack,
    ) -> VoiceSessionRunner:
        async def _emit_audio(pcm_bytes: bytes, sr: int) -> None:
            outbound_track.enqueue_pcm(pcm_bytes, sample_rate=sr)

        if self._runner_factory is not None:
            return await self._runner_factory(
                session_id=session_id,
                call_record_id=call_record_id,
                organization_id=organization_id,
                agent_id=agent_id,
                caller_number=caller_number,
                contact_name=contact_name,
                conversation_id=conversation_id,
                conversation_context=conversation_context,
                reason=reason,
                audio_output_callback=_emit_audio,
            )

        retriever = self.retriever or HybridRetriever(settings=self.settings)
        tools = self.tools or VoiceToolRegistry(settings=self.settings, retriever=retriever)
        agent_cfg, runtime_providers = await asyncio.gather(
            fetch_agent_runtime_config(
                self.settings, organization_id=organization_id, agent_id=agent_id
            ),
            fetch_runtime_providers(self.settings),
        )

        # Enrich system prompt with live CONVOZA WhatsApp chat context so Riya continues seamlessly
        context_lines: list[str] = []
        if contact_name:
            context_lines.append(f"Customer Name: {contact_name}")
        if reason:
            context_lines.append(f"Call Reason: {reason}")
        if conversation_context:
            context_lines.append(f"Recent WhatsApp Chat Context:\n{conversation_context[:2500]}")
        if context_lines:
            agent_cfg = replace(
                agent_cfg,
                system_prompt=(
                    f"{agent_cfg.system_prompt}\n\n"
                    "LIVE WHATSAPP CALL CONTEXT:\n"
                    + "\n".join(context_lines)
                ),
            )

        call_ctx = VoiceCallContext(
            call_record_id=call_record_id,
            organization_id=organization_id,
            agent_id=agent_id,
            room_name=session_id,
            channel="WHATSAPP",
            caller_number=caller_number,
            participant_identity=f"wa-{call_record_id}",
            transfer_phone_number=agent_cfg.transfer_phone_number,
        )

        return VoiceSessionRunner(
            settings=self.settings,
            call_ctx=call_ctx,
            agent_config=agent_cfg,
            retriever=retriever,
            tools=tools,
            audio_output_callback=_emit_audio,
            runtime_providers=runtime_providers,
            caller_label=contact_name or caller_number,
        )

    def _cancel_silence_watchdog(self, session: ActiveWhatsAppSession) -> None:
        task = session.silence_task
        session.silence_task = None
        if task is not None and not task.done() and task is not asyncio.current_task():
            task.cancel()

    def _arm_silence_watchdog(self, session: ActiveWhatsAppSession) -> None:
        """Arm the active-call silence & Smart Hold watchdog (10s check-in -> 8s hang-up, or 30s explicit hold)."""
        if (
            session.terminated
            or session.silence_hangup_in_progress
            or session.runner.call_ctx.should_end_call
            or self.silence_reprompt_sec <= 0
        ):
            return
        self._cancel_silence_watchdog(session)
        if session.silence_reprompt_sent:
            wait_sec = self.silence_hangup_sec
        elif session.runner.call_ctx.hold_grace_active:
            session.runner.call_ctx.hold_grace_active = False
            wait_sec = self.silence_hold_grace_sec
            logger.info(
                "Armed %.1fs Smart Hold Grace watchdog session=%s",
                wait_sec,
                session.session_id,
            )
        else:
            wait_sec = self.silence_reprompt_sec
        session.silence_task = asyncio.create_task(
            self._run_silence_watchdog(session, wait_sec)
        )

    async def _speak_watchdog_line(self, session: ActiveWhatsAppSession, raw_text: str) -> None:
        """Synthesize and stream a check-in or goodbye line onto the live WhatsApp WebRTC audio track."""
        lang = session.runner.agent_config.language_primary or "hi-IN"
        spoken = verbalize_for_speech(raw_text, language=lang) or raw_text
        session.runner.clear_barge_in()
        session.runner._turn_counter += 1
        session.runner.turns.append(
            {
                "turnIndex": session.runner._turn_counter,
                "speaker": "AGENT",
                "text": raw_text,
                "language": lang,
            }
        )

        async def _emit(fr: Any) -> None:
            if session.terminated or not fr.audio_bytes:
                return
            session.outbound_track.enqueue_pcm(
                fr.audio_bytes,
                sample_rate=fr.sample_rate or WEBRTC_SAMPLE_RATE,
            )

        try:
            await session.runner.synthesize_text(
                spoken,
                sample_rate=WEBRTC_SAMPLE_RATE,
                on_frame=_emit,
            )
            session.outbound_track.mark_stream_flushed()
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            logger.warning(
                "Silence watchdog TTS failed session=%s text=%r err=%s",
                session.session_id,
                raw_text[:60],
                exc,
            )

    async def _run_silence_watchdog(
        self, session: ActiveWhatsAppSession, wait_sec: float
    ) -> None:
        try:
            # Wait until outbound AI speech finishes draining so countdown starts only on true silence
            await session.outbound_track.wait_until_drained(timeout_s=20.0)
            if session.terminated or session.silence_hangup_in_progress:
                return

            await asyncio.sleep(wait_sec)
            if (
                session.terminated
                or session.silence_hangup_in_progress
                or session.runner.call_ctx.should_end_call
            ):
                return
            if session.active_turn_task is not None and not session.active_turn_task.done():
                return

            lang = session.runner.agent_config.language_primary or "hi-IN"
            if not session.silence_reprompt_sent:
                session.silence_reprompt_sent = True
                checkin = build_localized_silence_checkin(lang)
                logger.info(
                    "WhatsApp caller silent for %.1fs session=%s — speaking check-in",
                    wait_sec,
                    session.session_id,
                )
                await self._speak_watchdog_line(session, checkin)
                if not session.terminated:
                    self._arm_silence_watchdog(session)
            else:
                session.silence_hangup_in_progress = True
                session.runner.call_ctx.should_end_call = True
                session.runner.call_ctx.ended_reason = "SILENCE_TIMEOUT"
                goodbye = build_localized_goodbye(lang, "SILENCE_TIMEOUT")
                logger.info(
                    "WhatsApp caller remained silent for %.1fs after check-in session=%s — auto-hanging up",
                    wait_sec,
                    session.session_id,
                )
                await self._speak_watchdog_line(session, goodbye)
                await session.outbound_track.wait_until_drained(timeout_s=4.5)
                if self._track_pacing and not session.terminated:
                    await asyncio.sleep(0.12)
                if not session.terminated:
                    await self.terminate_session(
                        session_id=session.session_id,
                        reason="SILENCE_TIMEOUT",
                        notify_meta=True,
                    )
        except asyncio.CancelledError:
            pass
        except Exception as exc:
            logger.warning(
                "WhatsApp silence watchdog error session=%s: %s",
                session.session_id,
                exc,
            )

    def _schedule_greeting(self, session: ActiveWhatsAppSession) -> None:
        if session.greeting_sent or session.terminated:
            return
        session.greeting_sent = True

        async def _play() -> None:
            try:
                if self.greeting_settle_s > 0:
                    await asyncio.sleep(self.greeting_settle_s)
                if session.terminated:
                    return
                await session.runner.play_greeting(sample_rate=WEBRTC_SAMPLE_RATE)
                session.outbound_track.mark_stream_flushed()
                if not session.terminated:
                    self._arm_silence_watchdog(session)
            except asyncio.CancelledError:
                pass
            except Exception as exc:
                logger.warning(
                    "WhatsApp WebRTC opening greeting failed session=%s: %s",
                    session.session_id,
                    exc,
                )
                if not session.terminated:
                    self._arm_silence_watchdog(session)

        session.greeting_task = asyncio.create_task(_play())

    def _attach_pc_handlers(self, session: ActiveWhatsAppSession) -> None:
        pc = session.pc
        on_fn = getattr(pc, "on", None)
        if not callable(on_fn):
            return

        def _register(event_name: str, handler: Callable[..., Any]) -> None:
            try:
                on_fn(event_name, handler)
            except TypeError:
                on_fn(event_name)(handler)

        def _on_ice_state_change(*_args: Any) -> None:
            state = str(getattr(pc, "iceConnectionState", "") or "").lower()
            logger.info(
                "WhatsApp WebRTC ICE state session=%s state=%s", session.session_id, state
            )
            if state in ("connected", "completed") and session.answered:
                self._schedule_greeting(session)
            elif state in ("failed", "closed"):
                if not session.terminated:
                    asyncio.create_task(
                        self.terminate_session(
                            session_id=session.session_id,
                            reason="ICE_DISCONNECTED" if state == "failed" else "COMPLETED",
                        )
                    )

        def _on_track(track: Any) -> None:
            if getattr(track, "kind", "") != "audio":
                return
            logger.info("WhatsApp WebRTC inbound customer audio track session=%s", session.session_id)
            task = asyncio.create_task(self._consume_inbound_track(session, track))
            session.inbound_tasks.append(task)

        _register("iceconnectionstatechange", _on_ice_state_change)
        _register("track", _on_track)

    async def _consume_inbound_track(
        self, session: ActiveWhatsAppSession, track: Any
    ) -> None:
        cfg = session.runner.agent_config
        segmenter = NeuralUtteranceSegmenter(
            mic_sensitivity=cfg.mic_sensitivity,
            silence_end_ms=cfg.silence_end_ms,
            barge_in_min_ms=self.settings.wa_barge_in_min_ms,
            echo_guard_ms=self.settings.vad_post_playback_echo_guard_ms,
            noise_cancel_provider=self.settings.noise_cancel_provider,
            neural_vad_enabled=self.settings.neural_vad_enabled,
            speaker_lock_enabled=self.settings.speaker_lock_enabled,
        )
        try:
            while not session.terminated:
                frame = await track.recv()
                if session.terminated:
                    break
                if session.answered and not session.greeting_sent:
                    self._schedule_greeting(session)

                outbound_rms = session.outbound_track.current_rms
                if isinstance(frame, (bytes, bytearray)):
                    pcm_16k = bytes(frame)
                    if not pcm_16k:
                        continue
                    barge_in, utterance_pcm = segmenter.push_pcm_16k(
                        pcm_16k,
                        is_ai_speaking=session.outbound_track.is_speaking,
                        outbound_ai_rms=outbound_rms,
                    )
                else:
                    # Feed native 48kHz Opus-decoded WebRTC audio straight into RNNoise -> 16kHz Silero VAD
                    pcm_48k = audio_frame_to_pcm16_48k(frame)
                    if not pcm_48k:
                        continue
                    barge_in, utterance_pcm = segmenter.push_pcm_48k(
                        pcm_48k,
                        is_ai_speaking=session.outbound_track.is_speaking,
                        outbound_ai_rms=outbound_rms,
                    )
                if not session.silence_hangup_in_progress and (
                    barge_in or segmenter.is_in_speech or utterance_pcm
                ):
                    session.silence_reprompt_sent = False
                    self._cancel_silence_watchdog(session)
                    if (
                        session.pending_incomplete_hold_task is not None
                        and not session.pending_incomplete_hold_task.done()
                    ):
                        session.pending_incomplete_hold_task.cancel()
                        session.pending_incomplete_hold_task = None

                if barge_in and not session.silence_hangup_in_progress:
                    session.runner.trigger_barge_in()
                    session.outbound_track.clear_queue()

                if utterance_pcm and not session.silence_hangup_in_progress:
                    if (
                        session.active_turn_task is not None
                        and not session.active_turn_task.done()
                    ):
                        session.runner.trigger_barge_in()
                        session.outbound_track.clear_queue()
                        session.active_turn_task.cancel()
                    session.active_turn_task = asyncio.create_task(
                        self._handle_utterance(session, utterance_pcm, allow_incomplete_hold=True)
                    )
        except asyncio.CancelledError:
            pass
        except Exception as exc:
            logger.info(
                "Inbound WhatsApp audio track ended session=%s: %s",
                session.session_id,
                exc,
            )

    async def _flush_incomplete_after_hold(self, session: ActiveWhatsAppSession) -> None:
        hold_ms = max(400, int(session.runner.agent_config.incomplete_hold_ms))
        try:
            await asyncio.sleep(hold_ms / 1000.0)
            if session.terminated or session.silence_hangup_in_progress:
                return
            held = session.pending_incomplete_pcm
            session.pending_incomplete_pcm = b""
            if held:
                session.active_turn_task = asyncio.create_task(
                    self._handle_utterance(session, held, allow_incomplete_hold=False)
                )
        except asyncio.CancelledError:
            pass

    async def _handle_utterance(
        self,
        session: ActiveWhatsAppSession,
        utterance_pcm: bytes,
        *,
        allow_incomplete_hold: bool = True,
    ) -> None:
        incomplete_detected = False
        combined_pcm = utterance_pcm
        had_prefix = False
        if session.pending_incomplete_pcm:
            combined_pcm = session.pending_incomplete_pcm + utterance_pcm
            session.pending_incomplete_pcm = b""
            had_prefix = True

        async def _check_incomplete_or_partial_phone(u_text: str, _stt_ms: int) -> None:
            nonlocal incomplete_detected
            if (
                allow_incomplete_hold
                and is_incomplete_utterance(u_text)
                and len(combined_pcm) < 384000
                and (not had_prefix or len(combined_pcm) < 256000)
            ):
                incomplete_detected = True
                session.pending_incomplete_pcm = combined_pcm
                logger.info(
                    "Holding incomplete WhatsApp utterance/phone session=%s text=%r for %dms",
                    session.session_id,
                    u_text,
                    session.runner.agent_config.incomplete_hold_ms,
                )
                raise asyncio.CancelledError("INCOMPLETE_HOLD")

        try:
            self._cancel_silence_watchdog(session)
            await session.runner.process_user_pcm(
                combined_pcm,
                vad_ms=session.runner.agent_config.silence_end_ms,
                sample_rate=WEBRTC_SAMPLE_RATE,
                on_user_transcript=_check_incomplete_or_partial_phone,
            )
            session.outbound_track.mark_stream_flushed()
            if session.runner.call_ctx.should_end_call and not session.terminated:
                end_reason = session.runner.call_ctx.ended_reason or "COMPLETED"
                if end_reason == "CALLER_REQUESTED_HANGUP":
                    drain_timeout = 2.0
                    settle_sleep = 0.10
                else:
                    drain_timeout = 4.5
                    settle_sleep = 0.12
                # Allow queued goodbye audio to play out cleanly before tearing down WebRTC
                await session.outbound_track.wait_until_drained(timeout_s=drain_timeout)
                if self._track_pacing and not session.terminated:
                    await asyncio.sleep(settle_sleep)
                if not session.terminated:
                    await self.terminate_session(
                        session_id=session.session_id,
                        reason=end_reason,
                        notify_meta=True,
                    )
            elif not session.terminated:
                self._arm_silence_watchdog(session)
        except asyncio.CancelledError:
            if incomplete_detected and not session.terminated:
                if (
                    session.pending_incomplete_hold_task is not None
                    and not session.pending_incomplete_hold_task.done()
                ):
                    session.pending_incomplete_hold_task.cancel()
                session.pending_incomplete_hold_task = asyncio.create_task(
                    self._flush_incomplete_after_hold(session)
                )
        except Exception as exc:
            logger.exception(
                "WhatsApp WebRTC turn failed session=%s: %s", session.session_id, exc
            )
            if not session.terminated:
                self._arm_silence_watchdog(session)

    async def _unanswered_ttl_watchdog(self, session_id: str) -> None:
        try:
            await asyncio.sleep(self.unanswered_ttl_s)
            session = self.sessions.get(session_id)
            if session is not None and not session.answered and not session.terminated:
                logger.info(
                    "Cleaning up unanswered WhatsApp WebRTC offer session=%s after %.1fs",
                    session_id,
                    self.unanswered_ttl_s,
                )
                await self.terminate_session(session_id=session_id, reason="NO_ANSWER")
        except asyncio.CancelledError:
            pass

    async def create_outbound_offer(
        self,
        *,
        session_id: str,
        call_record_id: str,
        organization_id: str,
        agent_id: str | None = None,
        caller_number: str = "",
        contact_name: str | None = None,
        conversation_id: str | None = None,
        conversation_context: str | None = None,
        reason: str | None = None,
    ) -> dict[str, Any]:
        if session_id in self.sessions:
            await self.terminate_session(session_id=session_id, reason="REPLACED")

        outbound_track = OutboundAIAudioTrack(pacing=self._track_pacing)
        runner = await self._build_runner(
            session_id=session_id,
            call_record_id=call_record_id,
            organization_id=organization_id,
            agent_id=agent_id,
            caller_number=caller_number,
            contact_name=contact_name,
            conversation_id=conversation_id,
            conversation_context=conversation_context,
            reason=reason,
            outbound_track=outbound_track,
        )
        pc = self._create_peer_connection()
        session = ActiveWhatsAppSession(
            session_id=session_id,
            call_record_id=call_record_id,
            organization_id=organization_id,
            agent_id=agent_id,
            direction="outbound",
            pc=pc,
            outbound_track=outbound_track,
            runner=runner,
        )
        self._attach_pc_handlers(session)
        pc.addTrack(outbound_track)

        offer = await pc.createOffer()
        await pc.setLocalDescription(offer)
        sdp_offer = await self._wait_for_ice_gathering(pc)
        sdp_offer = inject_public_ip_candidate(sdp_offer, self.settings.public_ip)

        self.sessions[session_id] = session
        if self.unanswered_ttl_s > 0:
            session.ttl_task = asyncio.create_task(self._unanswered_ttl_watchdog(session_id))

        return {
            "sessionId": session_id,
            "sdpOffer": sdp_offer,
        }

    async def set_outbound_answer(
        self,
        *,
        session_id: str,
        sdp_answer: str,
    ) -> dict[str, Any]:
        session = self.sessions.get(session_id)
        if session is None or session.terminated:
            raise KeyError(f"WhatsApp WebRTC session '{session_id}' not found")

        if session.ttl_task is not None and not session.ttl_task.done():
            session.ttl_task.cancel()
        session.ttl_task = None

        await session.pc.setRemoteDescription(self._make_sdp(sdp_answer, "answer"))
        session.answered = True
        await session.runner.mark_started()

        ice_state = str(getattr(session.pc, "iceConnectionState", "") or "").lower()
        if ice_state in ("connected", "completed"):
            self._schedule_greeting(session)

        return {
            "ok": True,
            "sessionId": session_id,
            "status": "IN_PROGRESS",
        }

    async def accept_inbound_offer(
        self,
        *,
        session_id: str,
        call_record_id: str,
        organization_id: str,
        agent_id: str | None = None,
        caller_number: str = "",
        contact_name: str | None = None,
        conversation_id: str | None = None,
        sdp_offer: str,
        conversation_context: str | None = None,
    ) -> dict[str, Any]:
        if session_id in self.sessions:
            await self.terminate_session(session_id=session_id, reason="REPLACED")

        outbound_track = OutboundAIAudioTrack(pacing=self._track_pacing)
        runner = await self._build_runner(
            session_id=session_id,
            call_record_id=call_record_id,
            organization_id=organization_id,
            agent_id=agent_id,
            caller_number=caller_number,
            contact_name=contact_name,
            conversation_id=conversation_id,
            conversation_context=conversation_context,
            reason=None,
            outbound_track=outbound_track,
        )
        pc = self._create_peer_connection()
        session = ActiveWhatsAppSession(
            session_id=session_id,
            call_record_id=call_record_id,
            organization_id=organization_id,
            agent_id=agent_id,
            direction="inbound",
            pc=pc,
            outbound_track=outbound_track,
            runner=runner,
            answered=True,
        )
        self._attach_pc_handlers(session)

        await pc.setRemoteDescription(self._make_sdp(sdp_offer, "offer"))
        pc.addTrack(outbound_track)
        answer = await pc.createAnswer()
        await pc.setLocalDescription(answer)
        sdp_answer = await self._wait_for_ice_gathering(pc)
        sdp_answer = inject_public_ip_candidate(sdp_answer, self.settings.public_ip)

        self.sessions[session_id] = session
        await runner.mark_started()

        ice_state = str(getattr(pc, "iceConnectionState", "") or "").lower()
        if ice_state in ("connected", "completed"):
            self._schedule_greeting(session)

        return {
            "sessionId": session_id,
            "sdpAnswer": sdp_answer,
        }

    async def _notify_meta_terminate(
        self, session: ActiveWhatsAppSession, reason: str
    ) -> None:
        base_url = (self.settings.internal_api_url or "").strip()
        if not base_url:
            return
        url = f"{base_url.rstrip('/')}/api/v1/internal/voice/whatsapp-call/terminate-meta"
        headers = {
            "X-TalkNex-Internal-Secret": self.settings.internal_service_secret,
            "Content-Type": "application/json",
        }
        payload = {
            "organizationId": session.organization_id,
            "sessionId": session.session_id,
            "callRecordId": session.call_record_id,
            "reason": reason,
        }
        try:
            shared_client = self._http_client or session.runner.http_client
            if shared_client is not None:
                resp = await shared_client.post(url, headers=headers, json=payload, timeout=4.0)
                resp.raise_for_status()
            else:
                async with httpx.AsyncClient(timeout=4.0) as client:
                    resp = await client.post(url, headers=headers, json=payload)
                    resp.raise_for_status()
        except Exception as exc:
            logger.warning(
                "WhatsApp terminate-meta notify failed session=%s reason=%s: %s",
                session.session_id,
                reason,
                exc,
            )

    async def terminate_session(
        self,
        *,
        session_id: str,
        reason: str = "COMPLETED",
        notify_meta: bool = True,
        await_finalize: bool = False,
    ) -> dict[str, Any]:
        session = self.sessions.pop(session_id, None)
        if session is None or session.terminated:
            return {
                "ok": True,
                "sessionId": session_id,
                "status": "COMPLETED",
                "reason": reason,
                "alreadyTerminated": True,
            }

        session.terminated = True
        session.runner.trigger_barge_in()
        session.outbound_track.stop()

        current_task = asyncio.current_task()
        tasks: list[asyncio.Task[None]] = []
        for task in (
            session.ttl_task,
            session.greeting_task,
            session.silence_task,
            session.pending_incomplete_hold_task,
            session.active_turn_task,
            *session.inbound_tasks,
        ):
            if task is not None and task is not current_task and not task.done():
                task.cancel()
                tasks.append(task)
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)

        async def _close_pc() -> None:
            try:
                close_fn = getattr(session.pc, "close", None)
                if callable(close_fn):
                    await close_fn()
            except Exception as exc:
                logger.debug("RTCPeerConnection close warning session=%s: %s", session_id, exc)

        teardown_coros: list[Awaitable[Any]] = [_close_pc()]
        if notify_meta:
            teardown_coros.append(self._notify_meta_terminate(session, reason))
        await asyncio.gather(*teardown_coros, return_exceptions=True)

        if await_finalize:
            finalize_payload = await session.runner.finalize_call(ended_reason=reason)
            return {
                "ok": True,
                "sessionId": session_id,
                "status": "COMPLETED",
                "reason": reason,
                "alreadyTerminated": False,
                "payload": finalize_payload,
            }

        async def _run_finalize() -> None:
            try:
                await session.runner.finalize_call(ended_reason=reason)
            except Exception as exc:
                logger.warning(
                    "Background finalize_call failed session=%s reason=%s: %s",
                    session_id,
                    reason,
                    exc,
                )

        finalize_task = asyncio.create_task(_run_finalize())
        self._background_finalize_tasks.add(finalize_task)
        finalize_task.add_done_callback(self._background_finalize_tasks.discard)

        return {
            "ok": True,
            "sessionId": session_id,
            "status": "COMPLETED",
            "reason": reason,
            "alreadyTerminated": False,
        }

    async def shutdown(self) -> None:
        for sid in list(self.sessions.keys()):
            await self.terminate_session(
                session_id=sid,
                reason="WORKER_SHUTDOWN",
                notify_meta=True,
                await_finalize=False,
            )
        if self._background_finalize_tasks:
            pending = list(self._background_finalize_tasks)
            await asyncio.gather(*pending, return_exceptions=True)
