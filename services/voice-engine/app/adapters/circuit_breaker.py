from __future__ import annotations

import asyncio
import logging
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from enum import StrEnum
from typing import Generic, TypeVar

from app.adapters.base import ProviderQuotaExhaustedError
from app.metrics import (
    record_circuit_breaker_state,
    record_provider_error,
    record_provider_failover,
    record_provider_latency,
)

logger = logging.getLogger("talknex.circuit_breaker")

T = TypeVar("T")
AdapterT = TypeVar("AdapterT")


class CircuitState(StrEnum):
    CLOSED = "CLOSED"
    OPEN = "OPEN"
    HALF_OPEN = "HALF_OPEN"


class AllProvidersFailedError(RuntimeError):
    """Raised when every adapter in a failover chain fails."""


@dataclass
class CircuitBreaker:
    """Thread/async-safe provider circuit breaker (CLOSED -> OPEN -> HALF_OPEN)."""

    name: str
    failure_threshold: int = 3
    recovery_timeout_s: float = 30.0
    quota_cooldown_s: float = 1800.0
    clock: Callable[[], float] = field(default=time.monotonic)
    _state: CircuitState = field(default=CircuitState.CLOSED, init=False)
    _failure_count: int = field(default=0, init=False)
    _opened_at: float | None = field(default=None, init=False)
    _quota_tripped: bool = field(default=False, init=False)
    _half_open_in_flight: bool = field(default=False, init=False)
    _lock: asyncio.Lock = field(default_factory=asyncio.Lock, init=False)

    def __post_init__(self) -> None:
        self._publish_state(self._state)

    def _label_parts(self) -> tuple[str, str]:
        if ":" in self.name:
            role, provider = self.name.split(":", 1)
            return provider, role
        return self.name, self.name

    def _publish_state(self, state: CircuitState) -> None:
        provider, adapter = self._label_parts()
        record_circuit_breaker_state(provider, adapter, state.value)

    @property
    def state(self) -> CircuitState:
        cooldown_s = self.quota_cooldown_s if self._quota_tripped else self.recovery_timeout_s
        if (
            self._state == CircuitState.OPEN
            and self._opened_at is not None
            and (self.clock() - self._opened_at) >= cooldown_s
        ):
            return CircuitState.HALF_OPEN
        return self._state

    @property
    def failure_count(self) -> int:
        return self._failure_count

    async def allow_request(self) -> bool:
        async with self._lock:
            current = self.state
            if current == CircuitState.CLOSED:
                return True
            if current == CircuitState.OPEN:
                return False
            # HALF_OPEN: allow one probe request at a time
            self._state = CircuitState.HALF_OPEN
            self._publish_state(CircuitState.HALF_OPEN)
            if self._half_open_in_flight:
                return False
            self._half_open_in_flight = True
            return True

    async def release_half_open_probe(self) -> None:
        """Reset in-flight half-open probe flag if a task is cancelled mid-flight."""
        async with self._lock:
            self._half_open_in_flight = False

    async def record_success(self) -> None:
        async with self._lock:
            self._state = CircuitState.CLOSED
            self._failure_count = 0
            self._opened_at = None
            self._quota_tripped = False
            self._half_open_in_flight = False
            self._publish_state(CircuitState.CLOSED)

    async def record_failure(self, *, immediate: bool = False) -> None:
        async with self._lock:
            self._half_open_in_flight = False
            if self._state == CircuitState.HALF_OPEN:
                self._quota_tripped = immediate
                self._trip_locked()
                return
            self._failure_count += 1
            if immediate:
                self._failure_count = max(self._failure_count, self.failure_threshold)
                self._quota_tripped = True
                self._trip_locked()
                return
            if self._failure_count >= self.failure_threshold:
                self._quota_tripped = False
                self._trip_locked()

    def _trip_locked(self) -> None:
        self._state = CircuitState.OPEN
        self._opened_at = self.clock()
        self._publish_state(CircuitState.OPEN)
        cooldown_s = self.quota_cooldown_s if self._quota_tripped else self.recovery_timeout_s
        logger.warning(
            "CircuitBreaker tripped OPEN for provider=%s after failures=%d cooldown_s=%.0f",
            self.name,
            self._failure_count,
            cooldown_s,
        )


class FailoverRouter(Generic[AdapterT]):
    """Routes calls across primary + fallback adapters with CircuitBreaker protection."""

    def __init__(
        self,
        *,
        category: str,
        adapters: list[AdapterT],
        sandbox_adapter: AdapterT | None = None,
        sandbox_mode: bool = False,
        failure_threshold: int = 3,
        recovery_timeout_s: float = 30.0,
        quota_cooldown_s: float = 1800.0,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        if not adapters and sandbox_adapter is None:
            raise ValueError("FailoverRouter requires at least one adapter")
        self.category = category
        self.sandbox_mode = sandbox_mode
        self.chain: list[AdapterT] = list(adapters)
        if sandbox_mode and sandbox_adapter is not None and sandbox_adapter not in self.chain:
            self.chain.append(sandbox_adapter)

        self.breakers: dict[str, CircuitBreaker] = {}
        for idx, adapter in enumerate(self.chain):
            pid = getattr(adapter, "provider_id", f"{category}_{idx}")
            self.breakers[pid] = CircuitBreaker(
                name=f"{category}:{pid}",
                failure_threshold=failure_threshold,
                recovery_timeout_s=recovery_timeout_s,
                quota_cooldown_s=quota_cooldown_s,
                clock=clock,
            )

    def get_breaker(self, provider_id: str) -> CircuitBreaker | None:
        return self.breakers.get(provider_id)

    async def execute(
        self,
        operation: Callable[[AdapterT], Awaitable[T]],
    ) -> tuple[T, str]:
        """Run `operation(adapter)` through the failover chain, returning `(result, provider_id)`."""
        errors: list[str] = []
        failed_primary: str | None = None

        for idx, adapter in enumerate(self.chain):
            pid = getattr(adapter, "provider_id", f"{self.category}_{idx}")
            breaker = self.breakers[pid]

            if not await breaker.allow_request():
                errors.append(f"{pid}: circuit OPEN")
                if failed_primary is None:
                    failed_primary = pid
                continue

            t0 = time.perf_counter()
            completed_cleanly = False
            try:
                result = await operation(adapter)
                elapsed_ms = (time.perf_counter() - t0) * 1000.0
                await breaker.record_success()
                completed_cleanly = True
                record_provider_latency(pid, self.category, elapsed_ms)
                if failed_primary is not None and failed_primary != pid:
                    record_provider_failover(self.category, failed_primary, pid)
                    logger.info(
                        "Provider failover succeeded category=%s from=%s to=%s",
                        self.category,
                        failed_primary,
                        pid,
                    )
                return result, pid
            except Exception as exc:
                elapsed_ms = (time.perf_counter() - t0) * 1000.0
                err_lower = str(exc).lower()
                is_quota_exhausted = isinstance(exc, ProviderQuotaExhaustedError) or (
                    "402" in err_lower
                    and (
                        "http 402" in err_lower
                        or "credit" in err_lower
                        or "payment" in err_lower
                        or "quota" in err_lower
                    )
                )
                await breaker.record_failure(immediate=is_quota_exhausted)
                completed_cleanly = True
                record_provider_latency(pid, self.category, elapsed_ms)
                record_provider_error(pid, type(exc).__name__)
                errors.append(f"{pid}: {type(exc).__name__}: {exc}")
                if failed_primary is None:
                    failed_primary = pid
                logger.warning(
                    "Provider call failed category=%s provider=%s err=%s",
                    self.category,
                    pid,
                    exc,
                )
            except BaseException:
                # Ensure CancelledError or KeyboardInterrupt never wedges HALF_OPEN in-flight probe
                if not completed_cleanly:
                    await breaker.release_half_open_probe()
                raise

        raise AllProvidersFailedError(
            f"All {self.category} providers failed: {'; '.join(errors)}"
        )
