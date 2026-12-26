"""Pydantic schemas for POST /api/v1/inspect and shared extraction snapshots."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

from app.schemas.find import DateStatus

SliceType = Literal["section", "table", "chart"]
PageExtractionStatus = Literal["pending", "extracted", "partial", "failed", "js_required"]
SliceExtractionStatus = Literal["extracted", "partial", "unavailable"]


class InspectRequest(BaseModel):
    """Input payload for POST /api/v1/inspect."""

    url: str = Field(..., min_length=8, max_length=2048, description="Target HTTP/HTTPS URL.")
    query: str | None = Field(
        default=None,
        max_length=1000,
        description="Optional focus query used to score slice relevance.",
    )
    force_refresh: bool = Field(
        default=False,
        description="Bypass cached extraction snapshot when true.",
    )

    @field_validator("url")
    @classmethod
    def strip_url(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("URL must not be empty.")
        return cleaned

    @field_validator("query")
    @classmethod
    def strip_query(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class HeadingNode(BaseModel):
    """Heading element inside the extracted document outline."""

    level: int = Field(..., ge=1, le=6)
    text: str


class InspectWarning(BaseModel):
    """Structured warning explaining gaps, paywalls, or extraction limits."""

    code: str
    message: str


class PageSliceSummary(BaseModel):
    """Lightweight addressable slice returned by INSPECT (no full body dump)."""

    slice_id: str = Field(..., description="Stable ID (e.g., section_001, table_001, chart_001).")
    heading: str
    type: SliceType
    position: int = Field(..., ge=0)
    short_description: str
    relevance_score: float = Field(..., ge=0.0, le=1.0)
    extraction_status: SliceExtractionStatus


class StoredPageSlice(BaseModel):
    """Full slice record stored in Supabase/cache so OPEN reuses exact slice mapping."""

    slice_id: str
    heading: str
    type: SliceType
    position: int = Field(..., ge=0)
    short_description: str
    relevance_score: float = Field(..., ge=0.0, le=1.0)
    extraction_status: SliceExtractionStatus
    content: dict[str, Any] = Field(default_factory=dict)


class InspectSourceMetadata(BaseModel):
    """Document, HTTP, and snapshot provenance metadata."""

    url: str
    canonical_url: str
    domain: str
    description: str | None = None
    author: str | None = None
    publication_date: str | None = None
    date_status: DateStatus = "unknown"
    language: str | None = None
    http_status: int | None = None
    content_type: str | None = None
    raw_bytes: int = 0
    estimated_full_page_tokens: int = 0
    content_hash: str
    extracted_at: str
    expires_at: str


class InspectSnapshotRecord(BaseModel):
    """Complete snapshot record saved in Supabase (`inspected_pages` + `page_slices`)."""

    snapshot_id: str
    url: str
    canonical_url: str
    page_title: str | None = None
    extraction_status: PageExtractionStatus
    metadata: InspectSourceMetadata
    heading_hierarchy: list[HeadingNode] = Field(default_factory=list)
    slices: list[StoredPageSlice] = Field(default_factory=list)
    warnings: list[InspectWarning] = Field(default_factory=list)


class InspectResponse(BaseModel):
    """Structured response returned by POST /api/v1/inspect."""

    request_id: str
    snapshot_id: str
    page_title: str | None = None
    extraction_status: PageExtractionStatus
    metadata: InspectSourceMetadata
    heading_hierarchy: list[HeadingNode] = Field(default_factory=list)
    slices: list[PageSliceSummary] = Field(default_factory=list)
    warnings: list[InspectWarning] = Field(default_factory=list)
    cache_hit: bool = False
    execution_time_ms: float
