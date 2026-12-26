"""Versioned health and runtime status endpoints (/api/v1)."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.api.deps import get_current_request_id, get_health_service
from app.schemas.health import HealthResponse, StatusResponse
from app.services.health_service import HealthService

router = APIRouter(tags=["Health & Status"])


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Service health check",
    description=(
        "Returns service liveness and boolean configuration readiness without exposing secrets."
    ),
)
async def health_check(
    request_id: Annotated[str, Depends(get_current_request_id)],
    health_service: Annotated[HealthService, Depends(get_health_service)],
) -> HealthResponse:
    """Return service liveness and dependency configuration flags."""
    return await health_service.get_health(request_id)


@router.get(
    "/status",
    response_model=StatusResponse,
    summary="Detailed runtime status",
    description=(
        "Returns uptime, component readiness, and safe non-secret configuration metadata. "
        "Pass `probe_db=true` to execute a lightweight Supabase connectivity check."
    ),
)
async def service_status(
    request_id: Annotated[str, Depends(get_current_request_id)],
    health_service: Annotated[HealthService, Depends(get_health_service)],
    probe_db: Annotated[
        bool,
        Query(description="When true, executes a lightweight Supabase readiness query."),
    ] = False,
) -> StatusResponse:
    """Return detailed, secret-safe backend status information."""
    return await health_service.get_status(request_id, probe_database=probe_db)
