"""POST /api/v1/open endpoint."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.deps import get_current_request_id, get_open_service, get_optional_principal
from app.core.security import AuthenticatedPrincipal
from app.schemas.open import OpenRequest, OpenResponse
from app.services.open_service import OpenService

router = APIRouter(tags=["Open"])


@router.post(
    "/open",
    response_model=OpenResponse,
    summary="Retrieve an exact section, table, or chart slice",
    description=(
        "Fetches only the requested slice from an existing INSPECT snapshot after verifying "
        "snapshot expiration, content hash integrity, and slice ID validity. "
        "Never returns the full webpage or fabricates missing content."
    ),
)
async def open_slice(
    payload: OpenRequest,
    request_id: Annotated[str, Depends(get_current_request_id)],
    open_service: Annotated[OpenService, Depends(get_open_service)],
    principal: Annotated[AuthenticatedPrincipal | None, Depends(get_optional_principal)],
) -> OpenResponse:
    """Execute progressive-disclosure stage 3: OPEN."""
    user_id = principal.user_id if principal is not None else None
    return await open_service.open_slice(
        payload,
        request_id=request_id,
        user_id=user_id,
    )
