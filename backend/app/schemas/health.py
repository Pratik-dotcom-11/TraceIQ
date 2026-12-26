"""Health check response schemas."""

from typing import Literal

from pydantic import BaseModel, Field


class DependencyReadiness(BaseModel):
    """Boolean configuration status flags (never exposes credential values)."""

    supabase_configured: bool
    gemini_configured: bool
    tavily_configured: bool


class HealthResponse(BaseModel):
    """Payload returned by GET /api/v1/health."""

    status: Literal["ok"] = "ok"
    service: str
    version: str
    environment: str
    timestamp: str
    dependencies: DependencyReadiness
    request_id: str = Field(..., description="Trace identifier for this request")
