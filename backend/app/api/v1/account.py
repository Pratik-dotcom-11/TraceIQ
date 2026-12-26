"""Authenticated profile and owned search/retrieval history endpoints."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.api.deps import get_account_repository, get_current_request_id, require_jwt_user
from app.core.errors import NotFoundError
from app.core.security import AuthenticatedPrincipal
from app.repositories.account_repository import AccountRepository
from app.schemas.account import (
    ProfileResponse,
    ProfileUpdateRequest,
    RetrievalHistoryListResponse,
    SearchHistoryDetailResponse,
    SearchHistoryListResponse,
)

router = APIRouter(tags=["Account & History"])


@router.get("/me", response_model=ProfileResponse, summary="Get authenticated user profile")
async def get_my_profile(
    principal: Annotated[AuthenticatedPrincipal, Depends(require_jwt_user)],
    repo: Annotated[AccountRepository, Depends(get_account_repository)],
) -> ProfileResponse:
    """Return the verified user's profile from Supabase (never trusts browser user IDs)."""
    return await repo.get_profile(principal.user_id, fallback_email=principal.email)


@router.patch("/me", response_model=ProfileResponse, summary="Update authenticated user profile")
async def update_my_profile(
    payload: ProfileUpdateRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(require_jwt_user)],
    repo: Annotated[AccountRepository, Depends(get_account_repository)],
) -> ProfileResponse:
    """Update only allowlisted fields for the verified JWT user."""
    return await repo.update_profile(
        principal.user_id,
        full_name=payload.full_name,
        fallback_email=principal.email,
    )


@router.get(
    "/history/searches",
    response_model=SearchHistoryListResponse,
    summary="List authenticated user's previous searches",
)
async def list_my_searches(
    principal: Annotated[AuthenticatedPrincipal, Depends(require_jwt_user)],
    repo: Annotated[AccountRepository, Depends(get_account_repository)],
    request_id: Annotated[str, Depends(get_current_request_id)],
    limit: Annotated[int, Query(ge=1, le=100)] = 25,
) -> SearchHistoryListResponse:
    items = await repo.list_searches(principal.user_id, limit=limit)
    return SearchHistoryListResponse(items=items, total=len(items), request_id=request_id)


@router.get(
    "/history/searches/{search_id}",
    response_model=SearchHistoryDetailResponse,
    summary="Get a single owned search query and its results",
)
async def get_my_search_detail(
    search_id: str,
    principal: Annotated[AuthenticatedPrincipal, Depends(require_jwt_user)],
    repo: Annotated[AccountRepository, Depends(get_account_repository)],
    request_id: Annotated[str, Depends(get_current_request_id)],
) -> SearchHistoryDetailResponse:
    detail = await repo.get_search_detail(
        principal.user_id,
        search_id,
        request_id=request_id,
    )
    if detail is None:
        raise NotFoundError(
            code="SEARCH_NOT_FOUND",
            message="Search record not found or not accessible.",
        )
    return detail


@router.delete(
    "/history/searches/{search_id}",
    status_code=204,
    summary="Delete an owned search query",
)
async def delete_my_search(
    search_id: str,
    principal: Annotated[AuthenticatedPrincipal, Depends(require_jwt_user)],
    repo: Annotated[AccountRepository, Depends(get_account_repository)],
) -> None:
    deleted = await repo.delete_search(principal.user_id, search_id)
    if not deleted:
        raise NotFoundError(
            code="SEARCH_NOT_FOUND",
            message="Search record not found or not accessible.",
        )


@router.get(
    "/history/retrievals",
    response_model=RetrievalHistoryListResponse,
    summary="List authenticated user's retrieval logs with snapshot validity",
)
async def list_my_retrievals(
    principal: Annotated[AuthenticatedPrincipal, Depends(require_jwt_user)],
    repo: Annotated[AccountRepository, Depends(get_account_repository)],
    request_id: Annotated[str, Depends(get_current_request_id)],
    limit: Annotated[int, Query(ge=1, le=100)] = 30,
) -> RetrievalHistoryListResponse:
    items = await repo.list_retrievals(principal.user_id, limit=limit)
    return RetrievalHistoryListResponse(items=items, total=len(items), request_id=request_id)
