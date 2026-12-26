"""Pydantic schemas for authenticated user profile and owned history endpoints."""

from __future__ import annotations

from pydantic import BaseModel, Field, field_validator


class ProfileResponse(BaseModel):
    """Current authenticated user's profile record."""

    id: str
    email: str
    full_name: str | None = None
    created_at: str | None = None
    updated_at: str | None = None


class ProfileUpdateRequest(BaseModel):
    """Allowlisted user-editable profile fields (never accepts id, email, or role)."""

    full_name: str | None = Field(default=None, max_length=120)

    @field_validator("full_name")
    @classmethod
    def clean_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class SearchHistoryResultItem(BaseModel):
    """Single ranked source stored in `public.search_results`."""

    id: str
    title: str
    url: str
    publication_date: str | None = None
    date_status: str = "unknown"
    trust_score: float | None = None
    relevance_score: float | None = None
    why_it_fits: str | None = None
    source_type: str = "web"


class SearchHistoryItem(BaseModel):
    """Summary of one user-owned row in `public.search_queries`."""

    id: str
    query: str
    role: str
    freshness: str
    status: str
    execution_time_ms: int | None = None
    created_at: str


class SearchHistoryListResponse(BaseModel):
    """Paginated list of the current user's past searches."""

    items: list[SearchHistoryItem]
    total: int
    request_id: str


class SearchHistoryDetailResponse(BaseModel):
    """Detailed user-owned search query with its persisted ranked results."""

    query: SearchHistoryItem
    results: list[SearchHistoryResultItem]
    request_id: str


class RetrievalHistoryItem(BaseModel):
    """User-owned retrieval log enriched with live snapshot validity status."""

    id: str
    operation: str
    url: str | None = None
    slice_id: str | None = None
    status: str
    execution_time_ms: int | None = None
    created_at: str
    snapshot_valid: bool = False
    snapshot_id: str | None = None
    content_hash: str | None = None
    snapshot_expires_at: str | None = None


class RetrievalHistoryListResponse(BaseModel):
    """List of the current user's retrieval logs and snapshot reopen availability."""

    items: list[RetrievalHistoryItem]
    total: int
    request_id: str
