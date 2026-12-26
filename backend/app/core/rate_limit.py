"""In-memory sliding-window rate limiter."""

from __future__ import annotations

import asyncio
import math
import time
from collections import defaultdict, deque
from dataclasses import dataclass


@dataclass(frozen=True)
class RateLimitResult:
    """Outcome of a rate-limit evaluation for a single client key."""

    allowed: bool
    limit: int
    remaining: int
    reset_seconds: int


class SlidingWindowRateLimiter:
    """Async-safe sliding-window rate limiter keyed by client identifier.

    Uses a per-key deque of monotonic request timestamps within the last
    `window_seconds`. Suitable for single-instance deployments; can be
    swapped for a shared store (e.g., Redis) in multi-replica environments.
    """

    def __init__(self, requests_per_window: int, window_seconds: float = 60.0) -> None:
        self._limit = max(1, requests_per_window)
        self._window_seconds = float(window_seconds)
        self._buckets: dict[str, deque[float]] = defaultdict(deque)
        self._lock = asyncio.Lock()

    @property
    def limit(self) -> int:
        return self._limit

    async def check(self, key: str) -> RateLimitResult:
        """Record a hit for `key` if allowed, or return retry timing if limited."""
        now = time.monotonic()
        cutoff = now - self._window_seconds

        async with self._lock:
            bucket = self._buckets[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= self._limit:
                retry_after = max(1, math.ceil(self._window_seconds - (now - bucket[0])))
                return RateLimitResult(
                    allowed=False,
                    limit=self._limit,
                    remaining=0,
                    reset_seconds=retry_after,
                )

            bucket.append(now)
            remaining = max(0, self._limit - len(bucket))
            reset_seconds = max(1, math.ceil(self._window_seconds - (now - bucket[0])))
            return RateLimitResult(
                allowed=True,
                limit=self._limit,
                remaining=remaining,
                reset_seconds=reset_seconds,
            )

    async def reset(self) -> None:
        """Clear all rate-limit buckets (useful in tests)."""
        async with self._lock:
            self._buckets.clear()
