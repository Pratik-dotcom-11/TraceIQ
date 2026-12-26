"""POST /api/v1/inspect endpoint."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.deps import (
    get_current_request_id,
    get_inspect_service,
    get_optional_principal,
)
from app.core.security import AuthenticatedPrincipal
from app.schemas.inspect import InspectRequest, InspectResponse
from app.services.inspect_service import InspectService

router = APIRouter(tags=["Inspect"])


@router.post(
    "/inspect",
    response_model=InspectResponse,
    summary="Inspect webpage structure and generate addressable slices",
    description=(
        "Fetches an HTML webpage safely (SSRF-guarded, robots.txt-respecting, size/time capped), "
        "extracts metadata, heading hierarchy, sections, tables, and chart metadata, "
        "and returns stable slice IDs without returning full page content."
    ),
)
async def inspect_page(
    payload: InspectRequest,
    request_id: Annotated[str, Depends(get_current_request_id)],
    inspect_service: Annotated[InspectService, Depends(get_inspect_service)],
    principal: Annotated[AuthenticatedPrincipal | None, Depends(get_optional_principal)],
) -> InspectResponse:
    """Execute progressive-disclosure stage 2: INSPECT."""
    user_id = principal.user_id if principal is not None else None
    return await inspect_service.inspect(payload, request_id=request_id, user_id=user_id)
