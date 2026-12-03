from __future__ import annotations

from prometheus_client import (
    CONTENT_TYPE_LATEST,
    CollectorRegistry,
    Counter,
    Gauge,
    Histogram,
    generate_latest,
)

METRICS_REGISTRY = CollectorRegistry(auto_describe=True)

CIRCUIT_STATE_NUMERIC: dict[str, int] = {
    "CLOSED": 0,
    "HALF_OPEN": 1,
    "OPEN": 2,
}

talknex_turn_latency_ms = Histogram(
    "talknex_turn_latency_ms",
    "Per-turn voice pipeline stage and end-to-end latency in milliseconds",
    labelnames=("stage",),
    buckets=(5, 10, 20, 35, 50, 80, 120, 180, 250, 350, 450, 550, 750, 1000, 2000),
    registry=METRICS_REGISTRY,
)

talknex_rag_latency_ms = Histogram(
    "talknex_rag_latency_ms",
    "Hybrid RAG retrieval latency in milliseconds",
    labelnames=("source",),
    buckets=(1, 3, 5, 10, 15, 20, 25, 30, 35, 50, 100, 250),
    registry=METRICS_REGISTRY,
)

talknex_provider_failovers_total = Counter(
    "talknex_provider_failovers_total",
    "Total number of AI voice provider circuit-breaker failovers",
    labelnames=("category", "from_provider", "to_provider"),
    registry=METRICS_REGISTRY,
)

talknex_provider_circuit_breaker_state = Gauge(
    "talknex_provider_circuit_breaker_state",
    "Circuit breaker state per provider (0=CLOSED, 1=HALF_OPEN, 2=OPEN)",
    labelnames=("provider", "adapter"),
    registry=METRICS_REGISTRY,
)

talknex_provider_request_latency_ms = Histogram(
    "talknex_provider_request_latency_ms",
    "Provider request latency in milliseconds",
    labelnames=("provider", "role"),
    buckets=(5, 10, 25, 50, 100, 150, 250, 400, 600, 1000, 2000, 5000),
    registry=METRICS_REGISTRY,
)

talknex_provider_errors_total = Counter(
    "talknex_provider_errors_total",
    "Total number of AI provider call errors",
    labelnames=("provider", "error_type"),
    registry=METRICS_REGISTRY,
)

talknex_active_calls = Gauge(
    "talknex_active_calls",
    "Currently active concurrent voice calls handled by this worker",
    labelnames=("channel",),
    registry=METRICS_REGISTRY,
)


def record_turn_latencies(
    *,
    vad_ms: float | None = None,
    stt_ms: float | None = None,
    rag_ms: float | None = None,
    llm_ttft_ms: float | None = None,
    tts_ttfb_ms: float | None = None,
    total_ms: float | None = None,
) -> None:
    if vad_ms is not None:
        talknex_turn_latency_ms.labels(stage="vad").observe(max(0.0, vad_ms))
    if stt_ms is not None:
        talknex_turn_latency_ms.labels(stage="stt").observe(max(0.0, stt_ms))
    if rag_ms is not None:
        talknex_turn_latency_ms.labels(stage="rag").observe(max(0.0, rag_ms))
    if llm_ttft_ms is not None:
        talknex_turn_latency_ms.labels(stage="llm_ttft").observe(max(0.0, llm_ttft_ms))
    if tts_ttfb_ms is not None:
        talknex_turn_latency_ms.labels(stage="tts_ttfb").observe(max(0.0, tts_ttfb_ms))
    if total_ms is not None:
        talknex_turn_latency_ms.labels(stage="total").observe(max(0.0, total_ms))


def record_provider_failover(category: str, from_provider: str, to_provider: str) -> None:
    talknex_provider_failovers_total.labels(
        category=category,
        from_provider=from_provider,
        to_provider=to_provider,
    ).inc()


def record_circuit_breaker_state(provider: str, adapter: str, state: str | int) -> None:
    numeric = (
        int(state)
        if isinstance(state, int)
        else CIRCUIT_STATE_NUMERIC.get(str(state).upper(), 0)
    )
    talknex_provider_circuit_breaker_state.labels(
        provider=provider,
        adapter=adapter,
    ).set(numeric)


def record_provider_latency(provider: str, role: str, latency_ms: float) -> None:
    talknex_provider_request_latency_ms.labels(
        provider=provider,
        role=role,
    ).observe(max(0.0, latency_ms))


def record_provider_error(provider: str, error_type: str) -> None:
    talknex_provider_errors_total.labels(
        provider=provider,
        error_type=error_type,
    ).inc()


def render_prometheus_metrics() -> tuple[bytes, str]:
    return generate_latest(METRICS_REGISTRY), CONTENT_TYPE_LATEST
