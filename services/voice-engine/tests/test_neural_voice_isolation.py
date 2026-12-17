from __future__ import annotations

import numpy as np
import pytest

from app.agent_worker import is_noise_hallucination
from app.audio_isolation import (
    PCM_16K_RATE,
    CallerVoiceprintLock,
    NeuralUtteranceSegmenter,
    SileroOnnxVad,
    SpectralWienerDenoiser,
    apply_speech_soft_agc,
    compute_rms_pcm16,
    create_audio_denoiser,
    extract_voiceprint_features,
    float32_to_pcm16,
    resolve_isolation_profile,
)


def _synth_voice_pcm16(
    *,
    f0_hz: float,
    formants_hz: tuple[float, float, float],
    duration_ms: int = 800,
    target_rms: float = 900.0,
    sample_rate: int = PCM_16K_RATE,
) -> bytes:
    """Synthesize a realistic formant-shaped harmonic voice signal at exact target RMS."""
    n = int(sample_rate * (duration_ms / 1000.0))
    t = np.arange(n, dtype=np.float32) / float(sample_rate)
    sig = np.zeros(n, dtype=np.float32)
    # Build harmonic buzz shaped by 3 vocal-tract formant resonances (Lorentzian envelope)
    for k in range(1, 24):
        freq = f0_hz * k
        if freq >= sample_rate * 0.45:
            break
        env = 0.0
        for fi, bw in zip(formants_hz, (110.0, 170.0, 240.0)):
            env += 1.0 / (1.0 + ((freq - fi) / bw) ** 2)
        sig += (env / (k ** 0.35)) * np.sin(2.0 * np.pi * freq * t + (k * 0.37))

    cur_rms = float(np.sqrt(np.mean(sig * sig))) + 1e-8
    sig = sig * ((target_rms / 32768.0) / cur_rms)
    return float32_to_pcm16(np.clip(sig, -0.98, 0.98))


def _synth_metro_rumble_pcm16(
    *,
    duration_ms: int = 800,
    target_rms: float = 900.0,
    sample_rate: int = PCM_16K_RATE,
    seed: int = 42,
) -> bytes:
    """Synthesize low-frequency metro rail rumble (<90Hz) + broadband tunnel wind."""
    rng = np.random.default_rng(seed)
    n = int(sample_rate * (duration_ms / 1000.0))
    t = np.arange(n, dtype=np.float32) / float(sample_rate)
    rumble = (
        0.55 * np.sin(2.0 * np.pi * 48.0 * t)
        + 0.35 * np.sin(2.0 * np.pi * 72.0 * t + 1.1)
        + 0.25 * rng.normal(0.0, 1.0, size=n).astype(np.float32)
    )
    cur_rms = float(np.sqrt(np.mean(rumble * rumble))) + 1e-8
    rumble = rumble * ((target_rms / 32768.0) / cur_rms)
    return float32_to_pcm16(np.clip(rumble, -0.98, 0.98))


def _mix_pcm16(a: bytes, b: bytes) -> bytes:
    n = min(len(a), len(b)) - (min(len(a), len(b)) % 2)
    arr_a = np.frombuffer(a[:n], dtype="<i2").astype(np.float32)
    arr_b = np.frombuffer(b[:n], dtype="<i2").astype(np.float32)
    mixed = np.clip(arr_a + arr_b, -32768.0, 32767.0).astype("<i2")
    return mixed.tobytes()


def _feed_in_20ms_chunks(
    seg: NeuralUtteranceSegmenter,
    pcm_16k: bytes,
    *,
    is_ai_speaking: bool = False,
    outbound_ai_rms: float = 0.0,
) -> tuple[bool, list[bytes]]:
    chunk_bytes = 320 * 2  # 20ms @ 16kHz
    any_barge = False
    utterances: list[bytes] = []
    for offset in range(0, len(pcm_16k), chunk_bytes):
        chunk = pcm_16k[offset : offset + chunk_bytes]
        if not chunk:
            continue
        barge, utt = seg.push_pcm_16k(
            chunk,
            is_ai_speaking=is_ai_speaking,
            outbound_ai_rms=outbound_ai_rms,
        )
        if barge:
            any_barge = True
        if utt:
            utterances.append(utt)
    return any_barge, utterances


def test_quiet_whisper_passes_neural_segmenter_and_soft_agc_boosts_for_stt() -> None:
    """A soft 100 RMS whisper must be captured cleanly without shouting and boosted by Soft AGC."""
    seg = NeuralUtteranceSegmenter(
        mic_sensitivity="NORMAL",
        silence_end_ms=320,
        noise_cancel_provider="spectral_only",
        neural_vad_enabled=False,  # deterministic harmonic fallback for synthetic waveform
    )
    whisper = _synth_voice_pcm16(f0_hz=140.0, formants_hz=(500.0, 1450.0, 2600.0), duration_ms=700, target_rms=105.0)
    silence = b"\x00\x00" * int(PCM_16K_RATE * 0.45)

    assert compute_rms_pcm16(whisper) < 120.0
    _, utts = _feed_in_20ms_chunks(seg, whisper + silence)
    assert len(utts) == 1
    assert seg.last_diagnostics is not None
    assert seg.last_diagnostics.decision == "accepted"
    # Post-denoise Soft AGC lifts quiet whisper cleanly for STT
    assert compute_rms_pcm16(utts[0]) > 450.0


def test_pure_metro_rumble_and_street_hiss_trigger_zero_false_turns() -> None:
    """Loud 1300 RMS metro rail rumble + tunnel noise must produce zero false turns or barge-ins."""
    seg = NeuralUtteranceSegmenter(
        mic_sensitivity="NORMAL",
        silence_end_ms=320,
        noise_cancel_provider="spectral_only",
        neural_vad_enabled=False,
    )
    metro = _synth_metro_rumble_pcm16(duration_ms=1400, target_rms=1300.0)
    silence = b"\x00\x00" * int(PCM_16K_RATE * 0.45)

    barge, utts = _feed_in_20ms_chunks(seg, metro + silence, is_ai_speaking=True, outbound_ai_rms=1600.0)
    assert barge is False
    assert utts == []

    # Also test while AI is silent
    _, utts_listen = _feed_in_20ms_chunks(seg, metro + silence, is_ai_speaking=False)
    assert utts_listen == []


def test_spectral_wiener_denoiser_strips_low_freq_metro_rumble_while_preserving_voice() -> None:
    denoiser = SpectralWienerDenoiser(sample_rate=PCM_16K_RATE)
    pure_rumble = _synth_metro_rumble_pcm16(duration_ms=1000, target_rms=1200.0)
    cleaned_chunks: list[bytes] = []
    for off in range(0, len(pure_rumble), 640):
        c, _ = denoiser.process_pcm16(pure_rumble[off : off + 640], PCM_16K_RATE)
        cleaned_chunks.append(c)
    cleaned_rumble = b"".join(cleaned_chunks)
    # Tail half (after adaptive noise floor locks) must be heavily attenuated
    tail_in = compute_rms_pcm16(pure_rumble[len(pure_rumble) // 2 :])
    tail_out = compute_rms_pcm16(cleaned_rumble[len(cleaned_rumble) // 2 :])
    assert tail_out < tail_in * 0.35


def test_caller_voiceprint_lock_accepts_same_caller_whispering_and_rejects_nearby_stranger() -> None:
    """Same caller whispering at 85 RMS must match enrolled 900 RMS voiceprint; nearby stranger rejected."""
    lock = CallerVoiceprintLock(enabled=True, max_consecutive_rejects=3)
    profile = resolve_isolation_profile("NORMAL")

    caller_normal = _synth_voice_pcm16(f0_hz=122.0, formants_hz=(460.0, 1280.0, 2450.0), duration_ms=900, target_rms=950.0)
    caller_whisper = _synth_voice_pcm16(f0_hz=124.0, formants_hz=(470.0, 1300.0, 2480.0), duration_ms=800, target_rms=85.0)
    stranger_nearby = _synth_voice_pcm16(f0_hz=255.0, formants_hz=(780.0, 2150.0, 3200.0), duration_ms=800, target_rms=600.0)

    # Turn 1 enrolls primary caller
    ok1, sim1, _ = lock.verify_and_update(caller_normal, sim_threshold=profile.speaker_sim_threshold, vad_prob=0.85)
    assert ok1 is True
    assert lock.is_enrolled is True
    assert sim1 == pytest.approx(1.0)

    # Same caller whispering at 10x lower volume still scores high similarity and passes!
    ok_whisper, sim_whisper, _ = lock.verify_and_update(
        caller_whisper, sim_threshold=profile.speaker_sim_threshold, vad_prob=0.75
    )
    assert ok_whisper is True
    assert sim_whisper >= profile.speaker_sim_threshold

    # Distinct nearby stranger / coworker talking is rejected!
    ok_stranger, sim_stranger, _ = lock.verify_and_update(
        stranger_nearby, sim_threshold=profile.speaker_sim_threshold, vad_prob=0.75
    )
    assert ok_stranger is False
    assert sim_stranger < profile.speaker_sim_threshold


def test_echo_aware_barge_in_allows_normal_volume_caller_while_blocking_echo_and_stranger() -> None:
    """Caller interrupts Riya cleanly at normal 320 RMS without shouting, while faint echo & strangers stay blocked."""
    seg = NeuralUtteranceSegmenter(
        mic_sensitivity="NORMAL",
        silence_end_ms=320,
        barge_in_min_ms=220,
        noise_cancel_provider="off",
        neural_vad_enabled=False,
    )
    silence = b"\x00\x00" * int(PCM_16K_RATE * 0.40)

    # Enroll primary caller on Turn 1
    caller_t1 = _synth_voice_pcm16(f0_hz=130.0, formants_hz=(480.0, 1320.0, 2500.0), duration_ms=700, target_rms=700.0)
    _, utts1 = _feed_in_20ms_chunks(seg, caller_t1 + silence)
    assert len(utts1) == 1
    assert seg.speaker_lock.is_enrolled is True

    # 1. Faint speaker echo while AI is speaking (outbound_rms=1800, echo=140) -> NO barge-in
    faint_echo = _synth_voice_pcm16(f0_hz=130.0, formants_hz=(480.0, 1320.0, 2500.0), duration_ms=400, target_rms=140.0)
    barge_echo, _ = _feed_in_20ms_chunks(seg, faint_echo, is_ai_speaking=True, outbound_ai_rms=1800.0)
    assert barge_echo is False

    # 2. Nearby stranger trying to talk over Riya -> BLOCKED by speaker lock!
    stranger = _synth_voice_pcm16(f0_hz=260.0, formants_hz=(800.0, 2200.0, 3250.0), duration_ms=450, target_rms=550.0)
    barge_stranger, _ = _feed_in_20ms_chunks(seg, stranger, is_ai_speaking=True, outbound_ai_rms=1200.0)
    assert barge_stranger is False

    # 3. Primary caller speaking at comfortable normal 340 RMS (no shouting!) -> BARGE-IN CONFIRMED!
    caller_normal_interrupt = _synth_voice_pcm16(
        f0_hz=130.0, formants_hz=(480.0, 1320.0, 2500.0), duration_ms=450, target_rms=340.0
    )
    barge_caller, _ = _feed_in_20ms_chunks(
        seg, caller_normal_interrupt, is_ai_speaking=True, outbound_ai_rms=1000.0
    )
    assert barge_caller is True


def test_soft_agc_preserves_headroom_and_hallucination_filter_preserves_quiet_neural_replies() -> None:
    soft = _synth_voice_pcm16(f0_hz=160.0, formants_hz=(520.0, 1500.0, 2600.0), duration_ms=600, target_rms=120.0)
    boosted = apply_speech_soft_agc(soft, target_rms=2200.0, max_gain_db=16.0)
    assert compute_rms_pcm16(boosted) > compute_rms_pcm16(soft) * 4.0

    # Neural-verified short soft replies must NOT be dropped as hallucinations
    assert is_noise_hallucination("Yes", pcm_bytes_len=12000, mean_rms=95.0, neural_verified=True) is False
    assert is_noise_hallucination("Haan ji", pcm_bytes_len=12000, mean_rms=95.0, neural_verified=True) is False
    assert is_noise_hallucination("Website", pcm_bytes_len=14000, mean_rms=95.0, neural_verified=True) is False
    # Known Whisper hallucinations are still blocked even when neural_verified=True
    assert is_noise_hallucination("Thanks for watching.", pcm_bytes_len=16000, mean_rms=900.0, neural_verified=True) is True
    assert is_noise_hallucination("झाल", pcm_bytes_len=12000, mean_rms=800.0, neural_verified=True) is True


def test_pluggable_denoiser_factory_handles_all_modes_gracefully() -> None:
    for mode in ("rnnoise_neural", "spectral_only", "krisp", "off"):
        d = create_audio_denoiser(mode)
        pcm = _synth_voice_pcm16(f0_hz=150.0, formants_hz=(500.0, 1500.0, 2500.0), duration_ms=200, target_rms=500.0)
        out, _ = d.process_pcm16(pcm, PCM_16K_RATE)
        assert isinstance(out, bytes)
        assert extract_voiceprint_features(pcm) is not None
