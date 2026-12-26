"""Pydantic schemas for POST /api/v1/open exact slice retrieval."""

from __future__ import annotations

import re
from typing import Annotated, Any, Literal
from urllib.parse import urlparse

from pydantic import BaseModel, Field, field_validator

from app.schemas.inspect import SliceExtractionStatus

_SLICE_ID_RE = re.compile(r"^[a-z][a-z0-9_]{1,63}$")

DataStatus = Literal["available", "empty", "partial", "unavailable"]


class OpenRequest(BaseModel):
    """Input payload for POST /api/v1/open."""

    url: str = Field(..., min_length=8, max_length=2048, description="Target HTTP/HTTPS URL.")
    slice_id: str = Field(
        ...,
        min_length=2,
        max_length=64,
        description="Addressable slice ID returned by POST /api/v1/inspect (e.g., table_001).",
    )
    expected_content_hash: str | None = Field(
        default=None,
        min_length=16,
        max_length=128,
        description=(
            "Optional content_hash from INSPECT. When supplied, OPEN rejects mismatches "
            "instead of returning stale content."
        ),
    )
    snapshot_id: str | None = Field(
        default=None,
        min_length=1,
        max_length=128,
        description=(
            "Optional snapshot_id from INSPECT. When supplied, OPEN rejects requests "
            "if the page snapshot was replaced by a newer extraction."
        ),
    )
    verify_live: bool = Field(
        default=False,
        description=(
            "When true, re-fetches the page safely to verify content_hash has not changed "
            "since inspection."
        ),
    )

    @field_validator("url")
    @classmethod
    def validate_url(cls, value: str) -> str:
        cleaned = value.strip()
        parsed = urlparse(cleaned)
        if parsed.scheme.lower() not in {"http", "https"} or not parsed.netloc:
            raise ValueError("URL must be a valid HTTP or HTTPS URL.")
        return cleaned

    @field_validator("slice_id")
    @classmethod
    def validate_slice_id(cls, value: str) -> str:
        cleaned = value.strip()
        if not _SLICE_ID_RE.match(cleaned):
            raise ValueError(
                "Invalid slice_id format. Expected lowercase letters, digits, and underscores "
                "(e.g., section_001, table_001, chart_001)."
            )
        return cleaned

    @field_validator("expected_content_hash", "snapshot_id")
    @classmethod
    def strip_optional(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class ChartDataset(BaseModel):
    """Structured chart data series preserving original labels and units."""

    label: str | None = None
    data: list[int | float | str | None] = Field(default_factory=list)
    unit: str | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class OpenBaseResponse(BaseModel):
    """Shared attribution, provenance, and status fields returned by POST /api/v1/open."""

    request_id: str
    slice_id: str
    heading: str
    source_url: str
    retrieval_timestamp: str
    snapshot_id: str
    content_hash: str
    data_status: DataStatus
    extraction_status: SliceExtractionStatus
    unavailable_reason: str | None = None
    cache_hit: bool = True
    execution_time_ms: float


class SectionSliceResponse(OpenBaseResponse):
    """Exact text section payload returned by POST /api/v1/open."""

    type: Literal["section"] = "section"
    text: str | None = None


class TableSliceResponse(OpenBaseResponse):
    """Exact structured table payload preserving column headers and rows."""

    type: Literal["table"] = "table"
    columns: list[str] | None = None
    rows: list[list[str]] | None = None
    caption: str | None = None


class ChartSliceResponse(OpenBaseResponse):
    """Exact structured chart payload preserving chart type, labels, units, and datasets."""

    type: Literal["chart"] = "chart"
    chart_type: str | None = None
    labels: list[str] | None = None
    datasets: list[ChartDataset] | None = None
    unit: str | None = None


OpenResponse = Annotated[
    SectionSliceResponse | TableSliceResponse | ChartSliceResponse,
    Field(discriminator="type"),
]
