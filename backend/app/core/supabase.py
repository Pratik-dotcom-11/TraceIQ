"""Async Supabase client lifecycle manager."""

from __future__ import annotations

import logging
from dataclasses import dataclass

from supabase import AsyncClient, acreate_client

from app.core.config import Settings
from app.utils.time import elapsed_ms, monotonic_seconds

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class SupabaseHealthResult:
    """Secret-safe connectivity report for Supabase."""

    configured: bool
    reachable: bool | None
    latency_ms: float | None = None
    error: str | None = None


class SupabaseManager:
    """Owns the backend Supabase AsyncClient lifecycle.

    The secret key stays strictly on the backend and is never logged or
    included in any status response.
    """

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._client: AsyncClient | None = None
        self._init_error: str | None = None

    @property
    def configured(self) -> bool:
        return self._settings.supabase_configured

    @property
    def client(self) -> AsyncClient | None:
        return self._client

    async def initialize(self) -> None:
        """Initialize the async Supabase client when credentials are configured."""
        if not self.configured:
            logger.info("Supabase not configured; skipping client initialization.")
            return

        url = self._settings.supabase_url
        secret_key = self._settings.supabase_secret_value
        if not url or not secret_key:
            return

        try:
            self._client = await acreate_client(url, secret_key)
            self._init_error = None
            logger.info("Supabase async client initialized.")
        except Exception as exc:
            # Log only exception class to avoid leaking URLs/keys from driver errors.
            self._client = None
            self._init_error = type(exc).__name__
            logger.warning(
                "Supabase async client initialization failed",
                extra={"exception_type": self._init_error},
            )

    async def check_health(self) -> SupabaseHealthResult:
        """Perform a lightweight, secret-safe readiness check against Supabase."""
        if not self.configured:
            return SupabaseHealthResult(configured=False, reachable=None)

        if self._client is None:
            return SupabaseHealthResult(
                configured=True,
                reachable=False,
                error=self._init_error or "client_not_initialized",
            )

        started_at = monotonic_seconds()
        try:
            # Minimal head-style query against a schema table; never logs key or rows.
            await (
                self._client.table("profiles")
                .select("id", count="exact")
                .limit(0)
                .execute()
            )
            return SupabaseHealthResult(
                configured=True,
                reachable=True,
                latency_ms=elapsed_ms(started_at),
            )
        except Exception as exc:
            return SupabaseHealthResult(
                configured=True,
                reachable=False,
                latency_ms=elapsed_ms(started_at),
                error=type(exc).__name__,
            )

    async def close(self) -> None:
        """Release underlying HTTP resources if the client supports closing."""
        if self._client is None:
            return
        try:
            postgrest_session = getattr(self._client.postgrest, "session", None)
            if postgrest_session is not None and hasattr(postgrest_session, "aclose"):
                await postgrest_session.aclose()
        except Exception as exc:
            logger.debug(
                "Supabase cleanup raised non-fatal error",
                extra={"exception_type": type(exc).__name__},
            )
        finally:
            self._client = None
