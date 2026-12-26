"""Service layer for liveness, readiness, and detailed runtime status."""

from __future__ import annotations

from typing import Literal

from app.core.config import Settings
from app.repositories.health_repository import HealthRepository
from app.schemas.health import (
    ComponentStatus,
    DependencyReadiness,
    HealthResponse,
    SimpleHealthResponse,
    StatusResponse,
)
from app.utils.time import monotonic_seconds, utc_now_iso


class HealthService:
    """Assembles secret-safe liveness, readiness, and status responses."""

    def __init__(
        self,
        settings: Settings,
        health_repository: HealthRepository,
        started_at_monotonic: float,
    ) -> None:
        self._settings = settings
        self._repo = health_repository
        self._started_at = started_at_monotonic

    @property
    def uptime_seconds(self) -> float:
        return round(max(0.0, monotonic_seconds() - self._started_at), 2)

    async def get_liveness(self, request_id: str) -> SimpleHealthResponse:
        """Return lightweight liveness info for GET /health."""
        return SimpleHealthResponse(
            service=self._settings.app_name,
            version=self._settings.app_version,
            timestamp=utc_now_iso(),
            request_id=request_id,
        )

    async def get_health(self, request_id: str) -> HealthResponse:
        """Return versioned health response for GET /api/v1/health."""
        return HealthResponse(
            service=self._settings.app_name,
            version=self._settings.app_version,
            environment=self._settings.app_env,
            timestamp=utc_now_iso(),
            dependencies=DependencyReadiness(
                supabase_configured=self._settings.supabase_configured,
                gemini_configured=self._settings.gemini_configured,
                tavily_configured=self._settings.tavily_configured,
            ),
            request_id=request_id,
        )

    async def get_status(
        self,
        request_id: str,
        *,
        probe_database: bool = False,
    ) -> StatusResponse:
        """Return detailed runtime status for GET /api/v1/status.

        Never exposes secret keys, raw tokens, or internal URLs.
        """
        supabase_status: ComponentStatus
        if not self._settings.supabase_configured:
            supabase_status = ComponentStatus(
                configured=False,
                status="unconfigured",
                message="Supabase credentials not configured.",
            )
        elif probe_database:
            probe = await self._repo.check_supabase()
            supabase_status = ComponentStatus(
                configured=True,
                status="ok" if probe.reachable else "degraded",
                reachable=probe.reachable,
                latency_ms=probe.latency_ms,
                message=None if probe.reachable else f"Probe failed ({probe.error}).",
            )
        else:
            supabase_status = ComponentStatus(
                configured=True,
                status="ok" if self._repo.client is not None else "degraded",
                message=(
                    "Client initialized."
                    if self._repo.client is not None
                    else "Client not yet initialized."
                ),
            )

        components = {
            "supabase": supabase_status,
            "gemini": ComponentStatus(
                configured=self._settings.gemini_configured,
                status="ok" if self._settings.gemini_configured else "unconfigured",
                message=(
                    "API key configured."
                    if self._settings.gemini_configured
                    else "GEMINI_API_KEY not configured."
                ),
            ),
            "tavily": ComponentStatus(
                configured=self._settings.tavily_configured,
                status="ok" if self._settings.tavily_configured else "unconfigured",
                message=(
                    "API key configured."
                    if self._settings.tavily_configured
                    else "TAVILY_API_KEY not configured."
                ),
            ),
        }

        overall_status: Literal["ok", "degraded"] = (
            "degraded"
            if any(c.status in {"degraded", "error"} for c in components.values())
            else "ok"
        )

        return StatusResponse(
            status=overall_status,
            service=self._settings.app_name,
            version=self._settings.app_version,
            environment=self._settings.app_env,
            uptime_seconds=self.uptime_seconds,
            timestamp=utc_now_iso(),
            components=components,
            config=self._settings.public_summary(),
            request_id=request_id,
        )
