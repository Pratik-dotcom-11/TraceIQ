"""Unit and integration tests for TraceIQ benchmark dataset, metrics, and APIs."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from httpx import ASGITransport, AsyncClient

from app.core.config import Settings
from app.main import create_app
from app.schemas.find import FindResultItem, FindScoreBreakdown
from app.services.benchmark_metrics import (
    compute_content_reduction_pct,
    compute_freshness_compliance,
    compute_metadata_coverage,
    compute_ndcg_at_k,
    compute_precision_at_k,
    compute_recall_at_k,
    compute_slice_accuracy,
)
from app.services.benchmark_service import load_benchmark_dataset


def _make_result(
    url: str,
    *,
    published: str | None = None,
    source_type: str = "docs",
    title: str = "Title",
    why: str = "Matches intent",
) -> FindResultItem:
    return FindResultItem(
        title=title,
        url=url,
        publication_date=published,
        date_status="verified" if published else "missing",
        trust_score=0.9,
        relevance_score=0.85,
        why_it_fits=why,
        source_type=source_type,  # type: ignore[arg-type]
        score_breakdown=FindScoreBreakdown(
            semantic_relevance=0.8,
            query_coverage=0.8,
            source_quality=0.9,
            freshness=0.8,
            date_verification=0.9 if published else 0.2,
            composite_score=0.85,
        ),
    )


def test_dataset_v1_contains_20_complete_reproducible_queries() -> None:
    ds = load_benchmark_dataset()
    assert ds.total_queries == 20
    assert len(ds.queries) == 20
    assert len({q.id for q in ds.queries}) == 20
    assert len(ds.dataset_sha256) == 64

    # All 6 agent roles are represented.
    assert set(ds.role_counts.keys()) >= {
        "coding_agent",
        "research_agent",
        "academic_agent",
        "business_agent",
        "news_agent",
        "general_agent",
    }
    for q in ds.queries:
        assert q.query
        assert q.expected_relevant_section
        assert q.expected_evidence
        assert len(q.evaluation_criteria) >= 1
        # Human judgments start unlabeled — never pre-faked!
        assert q.human_relevance_label is None


def test_missing_ground_truth_never_counts_as_success() -> None:
    results = [_make_result("https://postgresql.org/docs/17/release-17.html")]
    assert compute_precision_at_k(results, []) is None
    assert compute_recall_at_k(results, []) is None
    assert compute_ndcg_at_k(results, []) is None
    assert (
        compute_slice_accuracy(
            expected_slice_type=None,
            expected_section=None,
            actual_slice_type="section",
            actual_heading="Overview",
            actual_text_preview="Text",
            data_status="available",
        )
        is None
    )


def test_precision_recall_ndcg_and_freshness_metrics() -> None:
    recent = (datetime.now(UTC) - timedelta(days=3)).isoformat()
    old = (datetime.now(UTC) - timedelta(days=200)).isoformat()
    results = [
        _make_result("https://www.postgresql.org/docs/17/release-17.html", published=recent),
        _make_result("https://random-blog.example/post", published=old),
        _make_result("https://neon.tech/blog/pg17", published=None),
    ]
    expected = ["postgresql.org", "neon.tech", "cybertec-postgresql.com"]

    assert compute_precision_at_k(results, expected, k=5) == round(2 / 3, 4)
    assert compute_recall_at_k(results, expected, k=5) == round(2 / 3, 4)
    ndcg = compute_ndcg_at_k(results, expected, k=5)
    assert ndcg is not None and 0.6 < ndcg < 0.9

    # Bounded 30d window: only 1 of 3 has a verified date inside 30d!
    assert compute_freshness_compliance(results, "30d", k=5) == round(1 / 3, 4)
    assert compute_freshness_compliance(results, "all", k=5) == 1.0
    # Metadata coverage: first two have 5/5, third misses publication_date (4/5)
    assert compute_metadata_coverage(results, k=5) == round((1.0 + 1.0 + 0.8) / 3, 4)


def test_slice_accuracy_and_content_reduction() -> None:
    assert (
        compute_slice_accuracy(
            expected_slice_type="table",
            expected_section="Quarterly Spend Comparison",
            actual_slice_type="table",
            actual_heading="Quarterly Spend",
            actual_text_preview="Comparison table rows",
            data_status="available",
        )
        == 1.0
    )
    # Unavailable slice MUST score 0.0, never pass!
    assert (
        compute_slice_accuracy(
            expected_slice_type="chart",
            expected_section="EV Sales Share",
            actual_slice_type="chart",
            actual_heading="EV Sales Share",
            actual_text_preview="",
            data_status="unavailable",
        )
        == 0.0
    )
    assert compute_content_reduction_pct(baseline_tokens=10000, traceiq_tokens=400) == 96.0
    assert compute_content_reduction_pct(baseline_tokens=0, traceiq_tokens=100) is None


async def test_benchmark_dataset_endpoint_and_auth_guards(
    test_settings: Settings,
    make_jwt,
) -> None:
    app = create_app(settings_override=test_settings)
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        ds_resp = await client.get("/api/v1/benchmarks/dataset")
        assert ds_resp.status_code == 200
        assert ds_resp.json()["total_queries"] == 20

        # Private run endpoint rejects missing auth
        unauth = await client.post("/api/v1/benchmarks/run", json={"limit": 3})
        assert unauth.status_code == 401

        # Authenticated run without Tavily key MUST refuse instead of faking results!
        token = make_jwt(sub="user-eval-1")
        no_tavily = await client.post(
            "/api/v1/benchmarks/run",
            headers={"Authorization": f"Bearer {token}"},
            json={"limit": 3},
        )
        assert no_tavily.status_code == 500
        assert no_tavily.json()["error"]["code"] == "TAVILY_NOT_CONFIGURED"
