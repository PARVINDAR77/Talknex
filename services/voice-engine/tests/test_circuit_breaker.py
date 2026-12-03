from __future__ import annotations

import pytest

from app.adapters.base import BaseLLMAdapter, LLMMessage, LLMResponseChunk, ProviderUnavailableError
from app.adapters.circuit_breaker import (
    AllProvidersFailedError,
    CircuitBreaker,
    CircuitState,
    FailoverRouter,
)
from app.adapters.llm import SandboxLLMAdapter
from app.metrics import talknex_provider_failovers_total


class FakeClock:
    def __init__(self, now: float = 100.0) -> None:
        self.now = now

    def __call__(self) -> float:
        return self.now

    def advance(self, seconds: float) -> None:
        self.now += seconds


class FailingLLMAdapter(BaseLLMAdapter):
    def __init__(self, provider_id: str) -> None:
        self.provider_id = provider_id
        self.calls = 0

    async def stream_chat(self, messages, *, tools=None, temperature=0.3, max_tokens=350):
        self.calls += 1
        raise ProviderUnavailableError(f"{self.provider_id} simulated outage")
        yield  # pragma: no cover


class HealthyLLMAdapter(BaseLLMAdapter):
    def __init__(self, provider_id: str, reply: str = "healthy reply") -> None:
        self.provider_id = provider_id
        self.reply = reply
        self.calls = 0

    async def stream_chat(self, messages, *, tools=None, temperature=0.3, max_tokens=350):
        self.calls += 1
        yield LLMResponseChunk(
            delta=self.reply, is_final=True, ttft_ms=12.0, provider_id=self.provider_id
        )


@pytest.mark.asyncio
async def test_circuit_breaker_closed_open_half_open_recovery() -> None:
    clock = FakeClock()
    breaker = CircuitBreaker(
        name="llm:groq",
        failure_threshold=3,
        recovery_timeout_s=30.0,
        clock=clock,
    )

    assert breaker.state == CircuitState.CLOSED
    assert await breaker.allow_request() is True

    # 2 failures keep it CLOSED
    await breaker.record_failure()
    await breaker.record_failure()
    assert breaker.state == CircuitState.CLOSED

    # 3rd failure trips OPEN
    await breaker.record_failure()
    assert breaker.state == CircuitState.OPEN
    assert await breaker.allow_request() is False

    # Before 30s timeout -> still OPEN
    clock.advance(29.0)
    assert breaker.state == CircuitState.OPEN
    assert await breaker.allow_request() is False

    # Past 30s timeout -> HALF_OPEN allows one probe
    clock.advance(1.5)
    assert breaker.state == CircuitState.HALF_OPEN
    assert await breaker.allow_request() is True
    assert await breaker.allow_request() is False  # single probe in flight

    # Probe success resets to CLOSED
    await breaker.record_success()
    assert breaker.state == CircuitState.CLOSED
    assert breaker.failure_count == 0


@pytest.mark.asyncio
async def test_failover_router_switches_to_secondary_and_increments_metric() -> None:
    primary = FailingLLMAdapter("groq")
    secondary = HealthyLLMAdapter("gemini_flash", reply="Namaste from Gemini")

    router = FailoverRouter(
        category="llm",
        adapters=[primary, secondary],
        sandbox_mode=False,
        failure_threshold=3,
        recovery_timeout_s=30.0,
    )

    before_count = talknex_provider_failovers_total.labels(
        category="llm", from_provider="groq", to_provider="gemini_flash"
    )._value.get()

    async def _run(adapter: BaseLLMAdapter) -> str:
        return await adapter.complete_json([LLMMessage(role="user", content="hi")])

    result, provider_used = await router.execute(_run)
    assert result == "Namaste from Gemini"
    assert provider_used == "gemini_flash"

    after_count = talknex_provider_failovers_total.labels(
        category="llm", from_provider="groq", to_provider="gemini_flash"
    )._value.get()
    assert after_count == before_count + 1


@pytest.mark.asyncio
async def test_failover_router_falls_back_to_sandbox_when_enabled() -> None:
    primary = FailingLLMAdapter("groq")
    secondary = FailingLLMAdapter("gemini_flash")
    sandbox = SandboxLLMAdapter()

    router = FailoverRouter(
        category="llm",
        adapters=[primary, secondary],
        sandbox_adapter=sandbox,
        sandbox_mode=True,
    )

    async def _run(adapter: BaseLLMAdapter) -> str:
        return await adapter.complete_json([LLMMessage(role="user", content="price batao")])

    result, provider_used = await router.execute(_run)
    assert provider_used == "sandbox"
    assert "2 BHK" in result

    # When sandbox_mode=False and all fail -> raises AllProvidersFailedError
    strict_router = FailoverRouter(
        category="llm",
        adapters=[primary, secondary],
        sandbox_adapter=sandbox,
        sandbox_mode=False,
    )
    with pytest.raises(AllProvidersFailedError):
        await strict_router.execute(_run)
