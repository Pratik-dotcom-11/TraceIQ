"""UTC timestamp and monotonic duration helpers."""

from __future__ import annotations

import time
from datetime import UTC, datetime


def utc_now() -> datetime:
    """Return the current timezone-aware UTC datetime."""
    return datetime.now(UTC)


def utc_now_iso() -> str:
    """Return the current UTC timestamp as an ISO-8601 string."""
    return utc_now().isoformat()


def monotonic_seconds() -> float:
    """Return monotonic clock reading in seconds for duration/uptime calculations."""
    return time.monotonic()


def elapsed_ms(started_at: float) -> float:
    """Return elapsed milliseconds since `started_at` (monotonic clock)."""
    return round((time.monotonic() - started_at) * 1000.0, 2)
