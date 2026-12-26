"""Pydantic request and response schemas for POST /api/v1/find."""

from __future__ import annotations

from typing import Literal
from urllib.parse import urlparse

from pydantic import BaseModel, Field, field_validator

FindRole = Literal[
    "research_agent",
    "coding_agent",
    "business_agent",
    "news_agent",
    "academic_agent",
    "general_agent",
]

FindFreshness = Literal["24h", "7d", "30d", "90d", "1y", "all"]

DateStatus = Literal["verified", "estimated", "missing", "unknown"]

SourceType = Literal[
    "web",
    "docs",
    "research",
    "news",
    "gov",
    "edu",
    "blog",
    "forum",
    "unknown",
]


def _normalize_domain(raw: str) -> str:
    cleaned = raw.strip().lower()
    if cleaned.startswith(("http://", "https://")):
        cleaned = urlparse(cleaned).netloc
    cleaned = cleaned.split("/", 1)[0].strip().removeprefix("www.")
    if not cleaned or " " in cleaned or "." not in cleaned:
        raise ValueError(f"Invalid domain filter value: '{raw}'.")
    return cleaned


class FindRequest(BaseModel):
    """Input payload for POST /api/v1/find."""

    query: str = Field(
        ...,
        min_length=2,
        max_length=1000,
        description="User or agent search query.",
    )
    role: FindRole = Field(
        default="general_agent",
        description="Agent role guiding ranking weights.",
    )
    freshness: FindFreshness = Field(
        default="all",
        description="Desired source recency window.",
    )
    max_results: int = Field(
        default=10,
        ge=1,
        le=20,
        description="Max candidate sources to discover.",
    )
    page: int = Field(default=1, ge=1, description="1-indexed page number.")
    page_size: int = Field(default=10, ge=1, le=20, description="Number of results per page.")
    include_domains: list[str] = Field(default_factory=list, max_length=20)
    exclude_domains: list[str] = Field(default_factory=list, max_length=20)

    @field_validator("query")
    @classmethod
    def validate_query_non_empty(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Query must contain at least 2 non-whitespace characters.")
        return cleaned

    @field_validator("include_domains", "exclude_domains")
    @classmethod
    def normalize_domains(cls, values: list[str]) -> list[str]:
        normalized: list[str] = []
        seen: set[str] = set()
        for value in values:
            domain = _normalize_domain(value)
            if domain not in seen:
                normalized.append(domain)
                seen.add(domain)
        return normalized


class FindScoreBreakdown(BaseModel):
    """Transparent component scores explaining the final ranking order."""

    semantic_relevance: float = Field(..., ge=0.0, le=1.0)
    query_coverage: float = Field(..., ge=0.0, le=1.0)
    source_quality: float = Field(..., ge=0.0, le=1.0)
    freshness: float = Field(..., ge=0.0, le=1.0)
    date_verification: float = Field(..., ge=0.0, le=1.0)
    composite_score: float = Field(..., ge=0.0, le=1.0)


class FindResultItem(BaseModel):
    """Ranked source candidate returned by POST /api/v1/find."""

    title: str
    url: str
    publication_date: str | None = None
    date_status: DateStatus = "unknown"
    trust_score: float = Field(..., ge=0.0, le=1.0)
    relevance_score: float = Field(..., ge=0.0, le=1.0)
    why_it_fits: str
    source_type: SourceType = "unknown"
    score_breakdown: FindScoreBreakdown


class FindPagination(BaseModel):
    """Pagination metadata for FIND results."""

    page: int
    page_size: int
    total_results: int
    total_pages: int
    has_next: bool
    has_prev: bool


class FindMeta(BaseModel):
    """Execution telemetry and transparency metadata."""

    execution_time_ms: float
    cache_hit: bool = False
    degraded_mode: bool = False
    degraded_reasons: list[str] = Field(default_factory=list)
    search_id: str | None = None
    persisted: bool = False
    queries_executed: list[str] = Field(default_factory=list)
    raw_candidates_count: int = 0
    deduplicated_count: int = 0
    role_weights: dict[str, float] = Field(default_factory=dict)


class FindResponse(BaseModel):
    """Structured response envelope for POST /api/v1/find."""

    request_id: str
    query: str
    normalized_query: str
    role: FindRole
    freshness: FindFreshness
    intent_summary: str
    results: list[FindResultItem]
    pagination: FindPagination
    meta: FindMeta
