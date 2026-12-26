"""Async-safe in-memory TTL cache for search results."""

from __future__ import annotations

import asyncio
import time
from typing import Generic, TypeVar

T = TypeVar("T")


class AsyncTTLCache(Generic[T]):
    """Bounded in-memory cache with monotonic TTL expiration."""

    def __init__(self, ttl_seconds: float = 3600.0, max_entries: int = 256) -> None:
        self._ttl_seconds = float(ttl_seconds)
        self._max_entries = max(1, max_entries)
        self._entries: dict[str, tuple[float, T]] = {}
        self._lock = asyncio.Lock()

    async def get(self, key: str) -> T | None:
        """Return cached value if present and not expired; otherwise None."""
        if self._ttl_seconds <= 0:
            return None
        now = time.monotonic()
        async with self._lock:
            entry = self._entries.get(key)
            if entry is None:
                return None
            expires_at, value = entry
            if expires_at <= now:
                self._entries.pop(key, None)
                return None
            return value

    async def set(self, key: str, value: T) -> None:
        """Store a value with configured TTL, evicting oldest entries when full."""
        if self._ttl_seconds <= 0:
            return
        expires_at = time.monotonic() + self._ttl_seconds
        async with self._lock:
            if key not in self._entries and len(self._entries) >= self._max_entries:
                oldest_key = next(iter(self._entries))
                self._entries.pop(oldest_key, None)
            self._entries[key] = (expires_at, value)

    async def clear(self) -> None:
        """Remove all cached entries."""
        async with self._lock:
            self._entries.clear()
