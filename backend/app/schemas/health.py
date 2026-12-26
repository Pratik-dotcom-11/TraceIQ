"""Health and status endpoint response schemas."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class DependencyReadiness(BaseModel):
    """Boolean configuration status flags (never exposes credential values)."""

    supabase_configured: bool
    gemini_configured: bool
    tavily_configured: bool


class SimpleHealthResponse(BaseModel):
    """Lightweight liveness payload returned by GET /health."""

    status: Literal["ok"] = "ok"
    service: str
    version: str
    timestamp: str
    request_id: str = Field(..., description="Trace identifier for this request")


class HealthResponse(BaseModel):
    """Payload returned by GET /api/v1/health.

    Preserves the contract consumed by the Next.js frontend.
    """

    status: Literal["ok"] = "ok"
    service: str
    version: str
    environment: str
    timestamp: str
    dependencies: DependencyReadiness
    request_id: str = Field(..., description="Trace identifier for this request")


class ComponentStatus(BaseModel):
    """Secret-safe readiness state for an individual backend dependency."""

    configured: bool
    status: Literal["ok", "degraded", "unconfigured", "error"]
    reachable: bool | None = None
    latency_ms: float | None = None
    message: str | None = None


class StatusResponse(BaseModel):
    """Detailed runtime status payload returned by GET /api/v1/status."""

    status: Literal["ok", "degraded"] = "ok"
    service: str
    version: str
    environment: str
    uptime_seconds: float
    timestamp: str
    components: dict[str, ComponentStatus]
    config: dict[str, object]
    request_id: str = Field(..., description="Trace identifier for this request")
