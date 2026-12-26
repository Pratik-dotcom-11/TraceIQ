"""Transparent, explainable scoring heuristics for the FIND engine.

Principles:
- Never equate high semantic relevance with high source trust.
- Never fabricate publication dates or date verification status.
- Expose exact component scores and role weights for auditability.
"""

from __future__ import annotations

import math
import re
from datetime import UTC, datetime, timedelta
from email.utils import parsedate_to_datetime
from urllib.parse import urlparse

from app.schemas.find import (
    DateStatus,
    FindFreshness,
    FindRole,
    FindScoreBreakdown,
    SourceType,
)
from app.schemas.integration_schemas import AgentRole, FreshnessRange

_WORD_RE = re.compile(r"[a-z0-9]{2,}")

_STOPWORDS = frozenset(
    {
        "the",
        "and",
        "for",
        "are",
        "but",
        "not",
        "you",
        "all",
        "can",
        "had",
        "her",
        "was",
        "one",
        "our",
        "out",
        "with",
        "from",
        "this",
        "that",
        "what",
        "when",
        "where",
        "which",
        "how",
        "who",
        "into",
        "about",
        "over",
        "after",
        "under",
        "between",
        "latest",
        "best",
        "find",
    }
)

_GOV_DOMAINS = frozenset({"europa.eu", "who.int", "un.org", "nih.gov", "cdc.gov", "nist.gov"})
_RESEARCH_DOMAINS = frozenset(
    {
        "arxiv.org",
        "nature.com",
        "science.org",
        "acm.org",
        "ieee.org",
        "pubmed.ncbi.nlm.nih.gov",
        "semanticscholar.org",
        "openreview.net",
        "springer.com",
        "wiley.com",
        "biorxiv.org",
        "medrxiv.org",
        "huggingface.co",
        "openai.com",
        "deepmind.google",
        "research.google",
        "anthropic.com",
    }
)
_DOCS_DOMAINS = frozenset(
    {
        "fastapi.tiangolo.com",
        "postgresql.org",
        "python.org",
        "react.dev",
        "nextjs.org",
        "supabase.com",
        "pydantic.dev",
        "github.com",
        "developer.mozilla.org",
        "kubernetes.io",
        "typescriptlang.org",
        "nodejs.org",
        "redis.io",
    }
)
_NEWS_DOMAINS = frozenset(
    {
        "reuters.com",
        "apnews.com",
        "bbc.com",
        "bbc.co.uk",
        "ft.com",
        "bloomberg.com",
        "wsj.com",
        "nytimes.com",
        "theguardian.com",
        "techcrunch.com",
        "theverge.com",
        "arstechnica.com",
        "wired.com",
        "cnbc.com",
    }
)
_FORUM_DOMAINS = frozenset(
    {
        "reddit.com",
        "news.ycombinator.com",
        "stackoverflow.com",
        "stackexchange.com",
        "quora.com",
        "discourse.org",
    }
)
_BLOG_DOMAINS = frozenset(
    {
        "medium.com",
        "substack.com",
        "dev.to",
        "hashnode.dev",
        "wordpress.com",
        "blogspot.com",
    }
)

# Base source trust strictly independent from semantic relevance.
_BASE_TRUST_BY_SOURCE_TYPE: dict[SourceType, float] = {
    "gov": 0.90,
    "edu": 0.86,
    "research": 0.84,
    "docs": 0.82,
    "news": 0.68,
    "web": 0.48,
    "blog": 0.44,
    "forum": 0.36,
    "unknown": 0.25,
}

# Maps FIND freshness windows to Tavily's supported time_range values.
FIND_FRESHNESS_TO_TAVILY: dict[FindFreshness, FreshnessRange] = {
    "24h": "day",
    "7d": "week",
    "30d": "month",
    "90d": "year",
    "1y": "year",
    "all": "any",
}

FIND_FRESHNESS_WINDOW_DAYS: dict[FindFreshness, float | None] = {
    "24h": 1.0,
    "7d": 7.0,
    "30d": 30.0,
    "90d": 90.0,
    "1y": 365.0,
    "all": None,
}

# Maps FIND agent roles to GeminiService AgentRole values.
FIND_ROLE_TO_GEMINI_ROLE: dict[FindRole, AgentRole] = {
    "research_agent": "researcher",
    "coding_agent": "developer",
    "business_agent": "analyst",
    "news_agent": "journalist",
    "academic_agent": "researcher",
    "general_agent": "general",
}

# Transparent per-role composite ranking weights (each sums to 1.0).
ROLE_WEIGHTS: dict[FindRole, dict[str, float]] = {
    "research_agent": {
        "semantic_relevance": 0.35,
        "query_coverage": 0.15,
        "source_quality": 0.30,
        "freshness": 0.12,
        "date_verification": 0.08,
    },
    "academic_agent": {
        "semantic_relevance": 0.30,
        "query_coverage": 0.15,
        "source_quality": 0.35,
        "freshness": 0.10,
        "date_verification": 0.10,
    },
    "coding_agent": {
        "semantic_relevance": 0.35,
        "query_coverage": 0.25,
        "source_quality": 0.25,
        "freshness": 0.10,
        "date_verification": 0.05,
    },
    "business_agent": {
        "semantic_relevance": 0.30,
        "query_coverage": 0.15,
        "source_quality": 0.25,
        "freshness": 0.20,
        "date_verification": 0.10,
    },
    "news_agent": {
        "semantic_relevance": 0.25,
        "query_coverage": 0.15,
        "source_quality": 0.20,
        "freshness": 0.28,
        "date_verification": 0.12,
    },
    "general_agent": {
        "semantic_relevance": 0.35,
        "query_coverage": 0.20,
        "source_quality": 0.25,
        "freshness": 0.12,
        "date_verification": 0.08,
    },
}


def _matches_domain(domain: str, targets: frozenset[str]) -> bool:
    return any(domain == target or domain.endswith(f".{target}") for target in targets)


def classify_source_type(url: str, domain: str) -> SourceType:
    """Classify a source's type using transparent domain and path heuristics."""
    cleaned_domain = domain.lower().strip()
    if not cleaned_domain:
        return "unknown"

    path = urlparse(url).path.lower()

    if cleaned_domain.endswith((".gov", ".mil")) or _matches_domain(cleaned_domain, _GOV_DOMAINS):
        return "gov"
    if cleaned_domain.endswith((".edu", ".ac.uk", ".ac.in", ".edu.au")):
        return "edu"
    if _matches_domain(cleaned_domain, _RESEARCH_DOMAINS):
        return "research"
    if (
        _matches_domain(cleaned_domain, _DOCS_DOMAINS)
        or cleaned_domain.startswith(("docs.", "developer.", "api."))
        or "/docs/" in path
    ):
        return "docs"
    if _matches_domain(cleaned_domain, _NEWS_DOMAINS):
        return "news"
    if _matches_domain(cleaned_domain, _FORUM_DOMAINS):
        return "forum"
    if _matches_domain(cleaned_domain, _BLOG_DOMAINS) or "/blog/" in path or path.endswith("/blog"):
        return "blog"
    return "web"


def _parse_datetime(raw_date: str) -> datetime | None:
    candidate = raw_date.strip()
    if not candidate:
        return None

    # ISO-8601 (handles YYYY-MM-DD, YYYY-MM-DDTHH:MM:SSZ, offsets)
    iso_candidate = candidate.replace("Z", "+00:00")
    try:
        dt = datetime.fromisoformat(iso_candidate)
        return dt.astimezone(UTC) if dt.tzinfo else dt.replace(tzinfo=UTC)
    except ValueError:
        pass

    # RFC 2822 (common in RSS/news metadata)
    try:
        dt = parsedate_to_datetime(candidate)
        return dt.astimezone(UTC) if dt.tzinfo else dt.replace(tzinfo=UTC)
    except (TypeError, ValueError, IndexError):
        return None


def evaluate_publication_date(
    raw_date: str | None,
    freshness: FindFreshness,
    now: datetime | None = None,
) -> tuple[str | None, DateStatus, float, float]:
    """Evaluate publication date honestly without fabricating values.

    Returns `(iso_date_or_none, date_status, freshness_score, date_verification_score)`.
    """
    reference_now = now or datetime.now(UTC)

    if raw_date is None or not raw_date.strip():
        return None, "missing", 0.35, 0.0

    parsed = _parse_datetime(raw_date)
    if parsed is None:
        return None, "unknown", 0.35, 0.0

    # Reject suspicious future dates rather than trusting them.
    if parsed > reference_now + timedelta(days=1):
        return None, "unknown", 0.35, 0.0

    age_days = max(0.0, (reference_now - parsed).total_seconds() / 86400.0)
    window_days = FIND_FRESHNESS_WINDOW_DAYS[freshness]

    if window_days is None:
        # 'all' freshness: gentle decay over ~2 years
        freshness_score = max(0.25, math.exp(-age_days / 730.0))
    elif age_days <= window_days:
        # Inside requested freshness window: smooth score between 0.70 and 1.00
        ratio = age_days / window_days
        freshness_score = 1.0 - (0.30 * ratio)
    else:
        # Outside window: exponential decay below 0.65 down to 0.05 floor
        overdue_ratio = (age_days - window_days) / max(window_days, 1.0)
        freshness_score = max(0.05, 0.65 * math.exp(-overdue_ratio * 0.9))

    return parsed.isoformat(), "verified", round(freshness_score, 4), 1.0


def evaluate_trust_score(
    url: str,
    source_type: SourceType,
    date_status: DateStatus,
) -> float:
    """Estimate source credibility independently from semantic relevance."""
    base = _BASE_TRUST_BY_SOURCE_TYPE.get(source_type, 0.25)
    bonus = 0.0
    if url.lower().startswith("https://"):
        bonus += 0.05
    if date_status == "verified":
        bonus += 0.05
    return round(max(0.0, min(1.0, base + bonus)), 4)


def _tokenize(text: str) -> set[str]:
    return {tok for tok in _WORD_RE.findall(text.lower()) if tok not in _STOPWORDS}


def evaluate_query_coverage(query: str, title: str, snippet: str) -> float:
    """Measure stopword-filtered lexical coverage of query terms in title and snippet."""
    query_tokens = _tokenize(query)
    if not query_tokens:
        return 0.0
    title_tokens = _tokenize(title)
    snippet_tokens = _tokenize(snippet)
    title_hits = len(query_tokens & title_tokens) / len(query_tokens)
    snippet_hits = len(query_tokens & snippet_tokens) / len(query_tokens)
    return round(min(1.0, (0.6 * title_hits) + (0.4 * snippet_hits)), 4)


def compute_score_breakdown(
    *,
    role: FindRole,
    semantic_relevance: float,
    query_coverage: float,
    trust_score: float,
    freshness_score: float,
    date_verification_score: float,
) -> FindScoreBreakdown:
    """Compute transparent role-weighted composite score breakdown."""
    weights = ROLE_WEIGHTS[role]
    sem = round(max(0.0, min(1.0, semantic_relevance)), 4)
    cov = round(max(0.0, min(1.0, query_coverage)), 4)
    qual = round(max(0.0, min(1.0, trust_score)), 4)
    fresh = round(max(0.0, min(1.0, freshness_score)), 4)
    ver = round(max(0.0, min(1.0, date_verification_score)), 4)

    composite = (
        weights["semantic_relevance"] * sem
        + weights["query_coverage"] * cov
        + weights["source_quality"] * qual
        + weights["freshness"] * fresh
        + weights["date_verification"] * ver
    )
    return FindScoreBreakdown(
        semantic_relevance=sem,
        query_coverage=cov,
        source_quality=qual,
        freshness=fresh,
        date_verification=ver,
        composite_score=round(max(0.0, min(1.0, composite)), 4),
    )
