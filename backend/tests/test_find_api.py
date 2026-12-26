"""Integration tests for POST /api/v1/find."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock

import pytest
from httpx import ASGITransport, AsyncClient

from app.api.deps import get_gemini_service, get_tavily_service
from app.core.config import Settings
from app.core.errors import ProviderRateLimitError, ProviderTimeoutError
from app.main import create_app
from app.repositories.search_repository import SearchRepository
from app.schemas.integration_schemas import (
    CandidateRelevanceAssessment,
    QueryUnderstandingResult,
    RelevanceEvaluationResult,
    TavilyCandidate,
    TavilySearchResult,
)


def _make_fake_gemini(
    *,
    configured: bool = True,
    fail_with: Exception | None = None,
):
    service = AsyncMock()
    service.configured = configured
    if fail_with is not None:
        service.understand_query.side_effect = fail_with
        service.evaluate_relevance.side_effect = fail_with
    else:
        service.understand_query.return_value = QueryUnderstandingResult(
            normalized_query="AI agent research",
            intent_summary="Discover recent authoritative AI agent research.",
            role_interpretation="Research agent favoring academic and official sources.",
            expanded_queries=["AI agent research"],
            preferred_artifacts=["section", "table"],
            recommended_topic="general",
            recommended_freshness="month",
        )

        async def _eval(request):
            return RelevanceEvaluationResult(
                query=request.query,
                assessments=[
                    CandidateRelevanceAssessment(
                        candidate_id=c.candidate_id,
                        relevance_score=0.9 if "arxiv" in c.url else 0.78,
                        matches_role=True,
                        explanation=f"Evaluated relevance for {c.title}.",
                    )
                    for c in request.candidates
                ],
                overall_reasoning="Evaluated candidate extracts.",
            )

        service.evaluate_relevance.side_effect = _eval
    return service


def _make_fake_tavily(
    candidates: list[TavilyCandidate] | None = None,
    *,
    fail_with: Exception | None = None,
):
    service = AsyncMock()
    service.configured = True
    if fail_with is not None:
        service.discover.side_effect = fail_with
    else:
        service.discover.return_value = TavilySearchResult(
            query="AI agent research",
            topic="general",
            time_range="month",
            results=candidates or [],
            total_results=len(candidates or []),
        )
    return service


def _build_app(test_settings: Settings, gemini, tavily):
    app = create_app(settings_override=test_settings)
    app.dependency_overrides[get_gemini_service] = lambda: gemini
    app.dependency_overrides[get_tavily_service] = lambda: tavily
    return app


async def test_find_valid_query_dedup_freshness_unknown_dates_and_trust(
    test_settings: Settings,
) -> None:
    now = datetime.now(UTC)
    recent_date = (now - timedelta(days=3)).isoformat()
    old_date = (now - timedelta(days=240)).isoformat()

    candidates = [
        # Authoritative recent paper + duplicate with tracking params
        TavilyCandidate(
            url="https://arxiv.org/abs/2601.12345",
            domain="arxiv.org",
            title="AI Agent Research Benchmarks",
            snippet="Comprehensive evaluation of AI agent planning and memory.",
            score=0.92,
            published_date=recent_date,
        ),
        TavilyCandidate(
            url="https://www.arxiv.org/abs/2601.12345/?utm_source=x#top",
            domain="arxiv.org",
            title="AI Agent Research Benchmarks (Dup)",
            snippet="Duplicate entry with tracking parameters.",
            score=0.70,
            published_date=None,
        ),
        # Old forum post with unknown date string
        TavilyCandidate(
            url="http://reddit.com/r/MachineLearning/old-thread",
            domain="reddit.com",
            title="Old AI agent discussion",
            snippet="Casual thread about AI agents.",
            score=0.80,
            published_date="not-a-valid-date",
        ),
        # Old blog post with verified old date
        TavilyCandidate(
            url="https://medium.com/@writer/ai-agents-2025",
            domain="medium.com",
            title="AI Agents Retrospective",
            snippet="Blog post on AI agents.",
            score=0.75,
            published_date=old_date,
        ),
    ]

    app = _build_app(
        test_settings,
        _make_fake_gemini(),
        _make_fake_tavily(candidates),
    )
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        response = await client.post(
            "/api/v1/find",
            json={
                "query": "Latest AI agent research",
                "role": "research_agent",
                "freshness": "30d",
            },
        )

    assert response.status_code == 200
    body = response.json()
    assert body["role"] == "research_agent"
    assert body["freshness"] == "30d"
    assert body["meta"]["raw_candidates_count"] == 4
    assert body["meta"]["deduplicated_count"] == 3
    assert body["meta"]["cache_hit"] is False
    assert body["meta"]["degraded_mode"] is False
    assert body["meta"]["execution_time_ms"] >= 0

    results = body["results"]
    assert len(results) == 3

    # Top result must be the recent verified arxiv paper, above old/forum items.
    top = results[0]
    assert top["url"] == "https://arxiv.org/abs/2601.12345"
    assert top["source_type"] == "research"
    assert top["date_status"] == "verified"
    assert top["publication_date"] is not None
    assert top["trust_score"] > 0.85

    # Unknown date string must NOT be fabricated into a date.
    forum_item = next(r for r in results if "reddit.com" in r["url"])
    assert forum_item["publication_date"] is None
    assert forum_item["date_status"] == "unknown"
    assert forum_item["trust_score"] < 0.45

    # Old blog post freshness must be penalized relative to recent paper.
    blog_item = next(r for r in results if "medium.com" in r["url"])
    assert blog_item["score_breakdown"]["freshness"] < top["score_breakdown"]["freshness"]


async def test_find_cache_hit_and_pagination(test_settings: Settings) -> None:
    candidates = [
        TavilyCandidate(
            url=f"https://docs.python.org/3/library/page{i}.html",
            domain="docs.python.org",
            title=f"Python Doc {i}",
            snippet=f"Documentation excerpt {i} for async Python.",
            score=0.9 - (i * 0.05),
        )
        for i in range(4)
    ]
    tavily = _make_fake_tavily(candidates)
    app = _build_app(test_settings, _make_fake_gemini(), tavily)
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        r1 = await client.post(
            "/api/v1/find",
            json={
                "query": "Python async docs",
                "role": "coding_agent",
                "freshness": "all",
                "page": 1,
                "page_size": 2,
            },
        )
        r2 = await client.post(
            "/api/v1/find",
            json={
                "query": "Python async docs",
                "role": "coding_agent",
                "freshness": "all",
                "page": 2,
                "page_size": 2,
            },
        )

    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r1.json()["meta"]["cache_hit"] is False
    assert r1.json()["pagination"]["total_results"] == 4
    assert r1.json()["pagination"]["has_next"] is True
    assert len(r1.json()["results"]) == 2
    assert r2.json()["meta"]["cache_hit"] is True
    assert r2.json()["pagination"]["has_prev"] is True
    assert len(r2.json()["results"]) == 2
    assert tavily.discover.call_count == 1


@pytest.mark.parametrize(
    "payload",
    [
        {"query": "", "role": "research_agent", "freshness": "30d"},
        {"query": "   ", "role": "research_agent", "freshness": "30d"},
        {"query": "valid query", "role": "unknown_role", "freshness": "30d"},
        {"query": "valid query", "role": "research_agent", "freshness": "5y"},
    ],
)
async def test_find_rejects_invalid_inputs(
    test_settings: Settings,
    payload: dict,
) -> None:
    app = _build_app(test_settings, _make_fake_gemini(), _make_fake_tavily())
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        response = await client.post("/api/v1/find", json=payload)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


async def test_find_degrades_gracefully_when_gemini_fails(test_settings: Settings) -> None:
    candidates = [
        TavilyCandidate(
            url="https://fastapi.tiangolo.com/tutorial/",
            domain="fastapi.tiangolo.com",
            title="FastAPI Tutorial",
            snippet="FastAPI async guide and routing.",
            score=0.88,
        )
    ]
    app = _build_app(
        test_settings,
        _make_fake_gemini(fail_with=ProviderTimeoutError("gemini", 5.0)),
        _make_fake_tavily(candidates),
    )
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        response = await client.post(
            "/api/v1/find",
            json={"query": "FastAPI async", "role": "coding_agent", "freshness": "90d"},
        )

    assert response.status_code == 200
    body = response.json()
    assert body["meta"]["degraded_mode"] is True
    assert any("GEMINI_TIMEOUT" in r for r in body["meta"]["degraded_reasons"])
    assert len(body["results"]) == 1


async def test_find_propagates_tavily_rate_limit_never_fabricates(
    test_settings: Settings,
) -> None:
    app = _build_app(
        test_settings,
        _make_fake_gemini(),
        _make_fake_tavily(fail_with=ProviderRateLimitError("tavily", retry_after=10)),
    )
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        response = await client.post(
            "/api/v1/find",
            json={"query": "Latest AI news", "role": "news_agent", "freshness": "24h"},
        )

    assert response.status_code == 429
    assert response.json()["error"]["code"] == "TAVILY_RATE_LIMITED"
    assert response.headers["Retry-After"] == "10"


async def test_find_persists_to_supabase_for_authenticated_user(
    test_settings: Settings,
    make_jwt,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    saved_calls: list[dict] = []

    async def _fake_save(self, **kwargs):
        saved_calls.append(kwargs)
        return "uuid-search-001", True

    monkeypatch.setattr(SearchRepository, "save_search", _fake_save)

    candidates = [
        TavilyCandidate(
            url="https://reuters.com/technology/ai-agents",
            domain="reuters.com",
            title="AI Agents in Enterprise",
            snippet="Enterprises adopt AI agent workflows.",
            score=0.85,
        )
    ]
    token = make_jwt(sub="user-uuid-999")
    app = _build_app(test_settings, _make_fake_gemini(), _make_fake_tavily(candidates))
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        response = await client.post(
            "/api/v1/find",
            headers={"Authorization": f"Bearer {token}"},
            json={"query": "AI agent enterprise", "role": "business_agent", "freshness": "7d"},
        )

    assert response.status_code == 200
    body = response.json()
    assert body["meta"]["persisted"] is True
    assert body["meta"]["search_id"] == "uuid-search-001"
    assert saved_calls[0]["user_id"] == "user-uuid-999"
    assert saved_calls[0]["role"] == "business_agent"
    assert saved_calls[0]["freshness"] == "7d"
