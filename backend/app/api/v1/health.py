"""Health and readiness endpoints."""

from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Request

from app.core.config import Settings, get_settings
from app.schemas.health import DependencyReadiness, HealthResponse

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthResponse, summary="Service health check")
async def health_check(
    request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
) -> HealthResponse:
    """Return service liveness and boolean configuration readiness without exposing secrets."""
    return HealthResponse(
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.app_env,
        timestamp=datetime.now(UTC).isoformat(),
        dependencies=DependencyReadiness(
            supabase_configured=settings.supabase_configured,
            gemini_configured=settings.gemini_configured,
            tavily_configured=settings.tavily_configured,
        ),
        request_id=getattr(request.state, "request_id", "unknown"),
    )
