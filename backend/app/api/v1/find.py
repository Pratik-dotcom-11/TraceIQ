"""POST /api/v1/find endpoint."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.deps import get_current_request_id, get_find_service, get_optional_principal
from app.core.security import AuthenticatedPrincipal
from app.schemas.find import FindRequest, FindResponse
from app.services.find_service import FindService

router = APIRouter(tags=["Find"])


@router.post(
    "/find",
    response_model=FindResponse,
    summary="Discover and rank trustworthy web sources",
    description=(
        "Understands query intent with Gemini, discovers candidate sources with Tavily, "
        "deduplicates canonical URLs, scores relevance, credibility, and freshness transparently, "
        "and returns paginated ranked sources."
    ),
)
async def find_sources(
    payload: FindRequest,
    request_id: Annotated[str, Depends(get_current_request_id)],
    find_service: Annotated[FindService, Depends(get_find_service)],
    principal: Annotated[AuthenticatedPrincipal | None, Depends(get_optional_principal)],
) -> FindResponse:
    """Execute progressive-disclosure stage 1: FIND."""
    user_id = principal.user_id if principal is not None else None
    return await find_service.find(
        payload,
        request_id=request_id,
        user_id=user_id,
    )
