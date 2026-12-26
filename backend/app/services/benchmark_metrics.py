"""Pure, deterministic evaluation metrics for TraceIQ benchmarks.

Research integrity rules:
- Never treat missing ground truth as a successful result (returns `None`).
- Never fabricate token savings or latency values when a step fails.
- Separate automatic metrics strictly from human-verified judgments.
"""

from __future__ import annotations

import math
import re
from datetime import UTC, datetime, timedelta

from app.schemas.benchmark import (
    AutomaticQueryMetrics,
    BenchmarkAggregateMetrics,
    BenchmarkCaseResult,
)
from app.schemas.find import FindFreshness, FindResultItem
from app.schemas.inspect import SliceType
from app.utils.urls import extract_domain

_TOKEN_WORD_RE = re.compile(r"[a-z0-9]{2,}")

_FRESHNESS_MAX_DAYS: dict[FindFreshness, int | None] = {
    "24h": 1,
    "7d": 7,
    "30d": 30,
    "90d": 90,
    "1y": 365,
    "all": None,
}


def _url_matches_expected(url: str, expected_sources: list[str]) -> str | None:
    """Return the matched expected source identifier, or None if no match."""
    domain = extract_domain(url)
    lowered_url = url.lower()
    for expected in expected_sources:
        norm = expected.strip().lower().removeprefix("www.")
        if not norm:
            continue
        if norm.startswith(("http://", "https://")):
            if lowered_url.startswith(norm.rstrip("/")):
                return norm
        elif domain == norm or domain.endswith(f".{norm}"):
            return norm
    return None


def compute_precision_at_k(
    results: list[FindResultItem],
    expected_sources: list[str],
    *,
    k: int = 5,
) -> float | None:
    """Precision@k against expected relevant domains/URLs (None if unlabeled)."""
    if not expected_sources:
        return None
    top_k = results[:k]
    if not top_k:
        return 0.0
    hits = sum(1 for item in top_k if _url_matches_expected(item.url, expected_sources) is not None)
    return round(hits / len(top_k), 4)


def compute_recall_at_k(
    results: list[FindResultItem],
    expected_sources: list[str],
    *,
    k: int = 5,
) -> float | None:
    """Recall@k over unique expected relevant sources (None if unlabeled)."""
    if not expected_sources:
        return None
    matched: set[str] = set()
    for item in results[:k]:
        hit = _url_matches_expected(item.url, expected_sources)
        if hit is not None:
            matched.add(hit)
    return round(len(matched) / len({s.strip().lower() for s in expected_sources if s.strip()}), 4)


def compute_ndcg_at_k(
    results: list[FindResultItem],
    expected_sources: list[str],
    *,
    k: int = 5,
) -> float | None:
    """Binary NDCG@k ranking quality score (None if unlabeled)."""
    if not expected_sources:
        return None
    top_k = results[:k]
    if not top_k:
        return 0.0

    relevances = [
        1.0 if _url_matches_expected(item.url, expected_sources) is not None else 0.0
        for item in top_k
    ]
    dcg = sum(rel / math.log2(idx + 2) for idx, rel in enumerate(relevances))
    ideal_hits = min(len(expected_sources), len(top_k))
    idcg = sum(1.0 / math.log2(idx + 2) for idx in range(ideal_hits))
    if idcg <= 0:
        return None
    return round(dcg / idcg, 4)


def compute_freshness_compliance(
    results: list[FindResultItem],
    freshness: FindFreshness,
    *,
    now: datetime | None = None,
    k: int = 5,
) -> float | None:
    """Fraction of top-k results strictly within the freshness window.

    Missing or unparseable dates are counted as non-compliant for bounded windows
    (never assumed fresh). Returns 1.0 when `freshness == 'all'` and results exist.
    """
    top_k = results[:k]
    if not top_k:
        return None

    max_days = _FRESHNESS_MAX_DAYS.get(freshness)
    if max_days is None:
        return 1.0

    ref_now = now or datetime.now(UTC)
    cutoff = ref_now - timedelta(days=max_days)
    compliant = 0
    for item in top_k:
        if not item.publication_date:
            continue
        raw = item.publication_date.strip()
        if raw.endswith("Z"):
            raw = raw[:-1] + "+00:00"
        try:
            dt = datetime.fromisoformat(raw)
        except ValueError:
            continue
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=UTC)
        if dt >= cutoff:
            compliant += 1

    return round(compliant / len(top_k), 4)


def compute_metadata_coverage(results: list[FindResultItem], *, k: int = 5) -> float | None:
    """Average completeness across title, url, publication_date, source_type, and why_it_fits."""
    top_k = results[:k]
    if not top_k:
        return None
    total_ratio = 0.0
    for item in top_k:
        present = sum(
            1
            for flag in (
                bool(item.title and item.title.strip()),
                bool(item.url and item.url.strip()),
                bool(item.publication_date and item.publication_date.strip()),
                bool(item.source_type and item.source_type != "unknown"),
                bool(item.why_it_fits and item.why_it_fits.strip()),
            )
            if flag
        )
        total_ratio += present / 5.0
    return round(total_ratio / len(top_k), 4)


def compute_slice_accuracy(
    *,
    expected_slice_type: SliceType | None,
    expected_section: str | None,
    actual_slice_type: SliceType | None,
    actual_heading: str | None,
    actual_text_preview: str | None,
    data_status: str | None,
) -> float | None:
    """Measure slice alignment with ground truth (None when ground truth missing)."""
    if expected_slice_type is None and not expected_section:
        return None
    if actual_slice_type is None or data_status in (None, "unavailable"):
        return 0.0

    checks: list[float] = []
    if expected_slice_type is not None:
        checks.append(1.0 if actual_slice_type == expected_slice_type else 0.0)

    if expected_section:
        expected_terms = set(_TOKEN_WORD_RE.findall(expected_section.lower()))
        candidate_text = f"{actual_heading or ''} {actual_text_preview or ''}".lower()
        actual_terms = set(_TOKEN_WORD_RE.findall(candidate_text))
        if expected_terms:
            overlap = len(expected_terms & actual_terms) / len(expected_terms)
            checks.append(round(min(1.0, overlap * 1.5), 4))

    if not checks:
        return None
    return round(sum(checks) / len(checks), 4)


def compute_content_reduction_pct(
    *,
    baseline_tokens: int | None,
    traceiq_tokens: int | None,
) -> float | None:
    """Percentage reduction from full-page baseline tokens to returned slice tokens."""
    if baseline_tokens is None or traceiq_tokens is None or baseline_tokens <= 0:
        return None
    reduction = ((baseline_tokens - traceiq_tokens) / baseline_tokens) * 100.0
    return round(max(-100.0, min(100.0, reduction)), 2)


def estimate_tokens(text: str) -> int:
    """Consistent lightweight token estimate (~4 chars/token)."""
    if not text:
        return 0
    return max(1, (len(text) + 3) // 4)


def _mean(values: list[float | int | None]) -> float | None:
    valid = [float(v) for v in values if v is not None]
    if not valid:
        return None
    return round(sum(valid) / len(valid), 4)


def build_aggregate_metrics(
    results: list[BenchmarkCaseResult],
    *,
    environment: dict[str, object],
) -> BenchmarkAggregateMetrics:
    """Aggregate automatic metrics separately from human judgments."""
    auto_list: list[AutomaticQueryMetrics] = [r.automatic_metrics for r in results]
    reviewed = [r.human_judgment for r in results if r.human_judgment.status == "reviewed"]
    label_score_map = {
        "relevant": 1.0,
        "partially_relevant": 0.5,
        "not_relevant": 0.0,
    }
    human_scores = [
        label_score_map[j.relevance_label]
        for j in reviewed
        if j.relevance_label is not None
    ]
    accurate_flags = [
        1.0 if j.evidence_accurate else 0.0
        for j in reviewed
        if j.evidence_accurate is not None
    ]

    return BenchmarkAggregateMetrics(
        total_cases=len(results),
        completed_cases=sum(1 for r in results if r.status == "completed"),
        partial_cases=sum(1 for r in results if r.status == "partial"),
        failed_cases=sum(1 for r in results if r.status == "failed"),
        unlabeled_ground_truth_cases=sum(1 for r in results if not r.has_ground_truth),
        automatic={
            "mean_precision_at_5": _mean([m.precision_at_5 for m in auto_list]),
            "mean_recall_at_5": _mean([m.recall_at_5 for m in auto_list]),
            "mean_ndcg_at_5": _mean([m.ndcg_at_5 for m in auto_list]),
            "mean_slice_accuracy": _mean([m.slice_retrieval_accuracy for m in auto_list]),
            "mean_freshness_compliance": _mean([m.freshness_compliance for m in auto_list]),
            "mean_metadata_coverage": _mean([m.source_metadata_coverage for m in auto_list]),
            "mean_find_latency_ms": _mean([m.find_latency_ms for m in auto_list]),
            "mean_inspect_latency_ms": _mean([m.inspect_latency_ms for m in auto_list]),
            "mean_open_latency_ms": _mean([m.open_latency_ms for m in auto_list]),
            "mean_total_latency_ms": _mean([m.total_retrieval_latency_ms for m in auto_list]),
            "mean_tokens_returned": _mean([m.tokens_returned for m in auto_list]),
            "mean_content_reduction_pct": _mean([m.content_reduction_pct for m in auto_list]),
        },
        baseline={
            "mean_total_latency_ms": _mean([m.baseline_latency_ms for m in auto_list]),
            "mean_tokens_returned": _mean([m.baseline_tokens_returned for m in auto_list]),
        },
        human_judgments={
            "reviewed_count": len(reviewed),
            "pending_count": len(results) - len(reviewed),
            "mean_relevance_score": _mean(human_scores),
            "evidence_accuracy_rate": _mean(accurate_flags),
        },
        environment=environment,
    )
