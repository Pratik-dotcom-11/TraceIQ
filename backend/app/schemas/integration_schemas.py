"""Shared Pydantic schemas for Gemini reasoning and Tavily discovery integrations."""

from __future__ import annotations

from typing import Literal
from urllib.parse import urlparse

from pydantic import BaseModel, Field, field_validator

AgentRole = Literal[
    "general",
    "researcher",
    "engineer",
    "developer",
    "analyst",
    "journalist",
    "legal",
]
FreshnessRange = Literal["any", "day", "week", "month", "year"]
ArtifactType = Literal["section", "table", "chart"]
TavilyTopic = Literal["general", "news", "finance"]
TavilySearchDepth = Literal["basic", "advanced"]


def _normalize_domain(raw: str) -> str:
    cleaned = raw.strip().lower()
    if cleaned.startswith(("http://", "https://")):
        cleaned = urlparse(cleaned).netloc
    cleaned = cleaned.split("/", 1)[0].strip().removeprefix("www.")
    if not cleaned or " " in cleaned or "." not in cleaned:
        raise ValueError(f"Invalid domain filter value: '{raw}'.")
    return cleaned


# ---------------------------------------------------------------------------
# Gemini Structured Reasoning Schemas
# ---------------------------------------------------------------------------


class QueryUnderstandingRequest(BaseModel):
    """Input for Gemini query understanding and intent expansion."""

    query: str = Field(..., min_length=2, max_length=1000)
    role: AgentRole = "general"
    freshness: FreshnessRange = "any"
    max_expanded_queries: int = Field(default=3, ge=1, le=5)

    @field_validator("query")
    @classmethod
    def strip_query(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Query must contain at least 2 non-whitespace characters.")
        return cleaned


class QueryUnderstandingResult(BaseModel):
    """Structured query plan returned by Gemini."""

    normalized_query: str = Field(..., description="Cleaned, disambiguated search query.")
    intent_summary: str = Field(..., description="Concise explanation of user information need.")
    role_interpretation: str = Field(
        ...,
        description="How the agent role shapes source authority and content priorities.",
    )
    expanded_queries: list[str] = Field(
        default_factory=list,
        max_length=5,
        description="Targeted web search queries expanding the original intent.",
    )
    preferred_artifacts: list[ArtifactType] = Field(
        default_factory=lambda: ["section"],
        description="Most useful webpage artifact types for this query.",
    )
    recommended_topic: TavilyTopic = "general"
    recommended_freshness: FreshnessRange = "any"
    key_entities: list[str] = Field(default_factory=list, max_length=10)


class CandidateExcerpt(BaseModel):
    """Compact candidate extract sent to Gemini (never a full webpage)."""

    candidate_id: str = Field(..., min_length=1, max_length=128)
    title: str = Field(..., min_length=1, max_length=300)
    url: str = Field(..., min_length=4, max_length=2048)
    excerpt: str = Field(..., min_length=1, max_length=2000)
    published_date: str | None = Field(default=None, max_length=64)


class RelevanceEvaluationRequest(BaseModel):
    """Input for Gemini semantic relevance evaluation across compact excerpts."""

    query: str = Field(..., min_length=2, max_length=1000)
    role: AgentRole = "general"
    candidates: list[CandidateExcerpt] = Field(..., min_length=1, max_length=20)


class CandidateRelevanceAssessment(BaseModel):
    """Per-candidate semantic relevance score and explanation."""

    candidate_id: str
    relevance_score: float = Field(..., ge=0.0, le=1.0)
    matches_role: bool
    explanation: str = Field(..., description="Concise evidence-based reason for the score.")


class RelevanceEvaluationResult(BaseModel):
    """Structured relevance evaluation returned by Gemini."""

    query: str
    assessments: list[CandidateRelevanceAssessment]
    overall_reasoning: str


class SectionSummaryInput(BaseModel):
    """Compact representation of a webpage section/table/chart for Gemini ranking."""

    section_id: str = Field(..., min_length=1, max_length=128)
    section_type: ArtifactType = "section"
    heading_path: list[str] = Field(default_factory=list, max_length=10)
    preview: str = Field(..., min_length=1, max_length=1500)


class SectionSelectionRequest(BaseModel):
    """Input for identifying the most relevant webpage sections from summaries."""

    query: str = Field(..., min_length=2, max_length=1000)
    role: AgentRole = "general"
    sections: list[SectionSummaryInput] = Field(..., min_length=1, max_length=40)
    top_k: int = Field(default=5, ge=1, le=20)


class SelectedSection(BaseModel):
    """Single selected section with relevance score and rationale."""

    section_id: str
    relevance_score: float = Field(..., ge=0.0, le=1.0)
    reason: str = Field(..., description="Why this section helps answer the query.")


class SectionSelectionResult(BaseModel):
    """Structured section identification result returned by Gemini."""

    selected_sections: list[SelectedSection]
    selection_summary: str


# ---------------------------------------------------------------------------
# Tavily Web Discovery Schemas
# ---------------------------------------------------------------------------


class TavilySearchRequest(BaseModel):
    """Validated request parameters for Tavily web discovery."""

    query: str = Field(..., min_length=2, max_length=1000)
    max_results: int = Field(default=8, ge=1, le=20)
    topic: TavilyTopic = "general"
    search_depth: TavilySearchDepth = "basic"
    freshness: FreshnessRange = "any"
    include_domains: list[str] = Field(default_factory=list, max_length=20)
    exclude_domains: list[str] = Field(default_factory=list, max_length=20)

    @field_validator("query")
    @classmethod
    def strip_query(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Search query must contain at least 2 non-whitespace characters.")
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


class TavilyCandidate(BaseModel):
    """Normalized candidate URL and metadata returned by Tavily."""

    url: str
    domain: str
    title: str
    snippet: str
    score: float = Field(default=0.0, ge=0.0, le=1.0)
    published_date: str | None = None


class TavilySearchResult(BaseModel):
    """Normalized discovery response from Tavily."""

    query: str
    topic: TavilyTopic
    time_range: str | None = None
    results: list[TavilyCandidate] = Field(default_factory=list)
    response_time_ms: float = 0.0
    total_results: int = 0


# ---------------------------------------------------------------------------
# Provider Credential Verification Schema
# ---------------------------------------------------------------------------


class ProviderVerificationResult(BaseModel):
    """Secret-safe live verification status for an external AI/search provider."""

    provider: Literal["gemini", "tavily"]
    configured: bool
    verified: bool
    latency_ms: float | None = None
    model: str | None = None
    message: str
