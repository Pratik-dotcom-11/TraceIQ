"""Unit tests for canonical URL dedup, credibility, freshness, and ranking heuristics."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from app.services.find_scoring import (
    ROLE_WEIGHTS,
    classify_source_type,
    compute_score_breakdown,
    evaluate_publication_date,
    evaluate_query_coverage,
    evaluate_trust_score,
)
from app.utils.urls import canonicalize_url, extract_domain


def test_canonicalize_url_deduplicates_tracking_www_scheme_and_fragment() -> None:
    u1 = "https://www.arxiv.org/abs/2501.00001/?utm_source=twitter&utm_medium=social#abstract"
    u2 = "http://arxiv.org/abs/2501.00001"
    assert canonicalize_url(u1) == canonicalize_url(u2)
    assert extract_domain(u1) == "arxiv.org"


def test_source_type_classification() -> None:
    assert classify_source_type("https://nist.gov/ai", "nist.gov") == "gov"
    assert classify_source_type("https://mit.edu/research", "mit.edu") == "edu"
    assert classify_source_type("https://arxiv.org/abs/1234", "arxiv.org") == "research"
    assert classify_source_type("https://fastapi.tiangolo.com/", "fastapi.tiangolo.com") == "docs"
    assert classify_source_type("https://reuters.com/tech", "reuters.com") == "news"
    assert classify_source_type("https://reddit.com/r/MachineLearning", "reddit.com") == "forum"
    assert classify_source_type("https://medium.com/@author/post", "medium.com") == "blog"
    assert classify_source_type("https://example.org/about", "example.org") == "web"


def test_publication_date_verification_and_no_fabrication() -> None:
    now = datetime(2026, 12, 26, 12, 0, tzinfo=UTC)

    # Missing date -> None, status=missing, verification=0
    dt, status, fresh, ver = evaluate_publication_date(None, "30d", now=now)
    assert dt is None
    assert status == "missing"
    assert ver == 0.0
    assert 0.0 < fresh < 0.5

    # Unparseable date -> None, status=unknown, verification=0
    dt, status, _, ver = evaluate_publication_date("sometime last year", "30d", now=now)
    assert dt is None
    assert status == "unknown"
    assert ver == 0.0

    # Suspicious future date -> None, status=unknown, verification=0
    future = (now + timedelta(days=30)).isoformat()
    dt, status, _, ver = evaluate_publication_date(future, "30d", now=now)
    assert dt is None
    assert status == "unknown"
    assert ver == 0.0

    # Recent source vs old source under 30d window
    recent = (now - timedelta(days=2)).isoformat()
    old = (now - timedelta(days=200)).isoformat()
    _, recent_status, recent_fresh, recent_ver = evaluate_publication_date(recent, "30d", now=now)
    _, old_status, old_fresh, old_ver = evaluate_publication_date(old, "30d", now=now)

    assert recent_status == "verified"
    assert old_status == "verified"
    assert recent_ver == 1.0 and old_ver == 1.0
    assert recent_fresh > 0.90
    assert old_fresh < 0.20


def test_high_relevance_does_not_equate_to_high_trust() -> None:
    gov_trust = evaluate_trust_score("https://nist.gov/report", "gov", "verified")
    forum_trust = evaluate_trust_score("http://reddit.com/r/ai/thread", "forum", "missing")
    blog_trust = evaluate_trust_score("https://medium.com/@x/post", "blog", "unknown")

    assert gov_trust > 0.90
    assert forum_trust < 0.40
    assert blog_trust < 0.55


def test_role_weights_all_sum_to_one() -> None:
    for role, weights in ROLE_WEIGHTS.items():
        total = sum(weights.values())
        assert abs(total - 1.0) < 1e-6, f"Weights for {role} sum to {total}"


def test_query_coverage_and_score_breakdown() -> None:
    cov_high = evaluate_query_coverage(
        "AI agent memory",
        "AI Agent Memory Architectures",
        "Long-term memory benchmarks for AI agents.",
    )
    cov_low = evaluate_query_coverage(
        "AI agent memory",
        "Cooking Pasta",
        "Tomato sauce recipes and basil tips.",
    )
    assert cov_high > cov_low

    breakdown = compute_score_breakdown(
        role="research_agent",
        semantic_relevance=0.9,
        query_coverage=cov_high,
        trust_score=0.9,
        freshness_score=0.85,
        date_verification_score=1.0,
    )
    assert 0.8 <= breakdown.composite_score <= 1.0
