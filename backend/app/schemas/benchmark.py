"""Pydantic schemas for the reproducible TraceIQ benchmark and evaluation suite."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

from app.schemas.find import FindFreshness, FindRole
from app.schemas.inspect import SliceType

JudgmentLabel = Literal["relevant", "partially_relevant", "not_relevant"]


class BenchmarkTestCase(BaseModel):
    """Single reproducible query definition inside the benchmark dataset."""

    id: str
    query: str
    role: FindRole
    freshness: FindFreshness
    expected_relevant_sources: list[str] = Field(default_factory=list)
    expected_relevant_section: str | None = None
    expected_slice_type: SliceType | None = None
    expected_evidence: str
    evaluation_criteria: list[str] = Field(default_factory=list)
    human_relevance_label: JudgmentLabel | None = None


class BenchmarkDatasetResponse(BaseModel):
    """Dataset metadata and query catalog returned by GET /api/v1/benchmarks/dataset."""

    dataset_version: str
    name: str
    description: str
    dataset_sha256: str
    total_queries: int
    role_counts: dict[str, int]
    slice_type_counts: dict[str, int]
    queries: list[BenchmarkTestCase]


class BenchmarkRunRequest(BaseModel):
    """Input payload for POST /api/v1/benchmarks/run."""

    benchmark_name: str = Field(
        default="TraceIQ v1 Evaluation",
        min_length=2,
        max_length=120,
    )
    query_ids: list[str] | None = Field(
        default=None,
        description="Optional subset of dataset query IDs. Omit to run up to `limit` queries.",
    )
    limit: int = Field(
        default=5,
        ge=1,
        le=20,
        description="Maximum number of queries to execute when `query_ids` is omitted.",
    )


class AutomaticQueryMetrics(BaseModel):
    """Objective metrics computed purely from live API outputs (null when unlabeled)."""

    precision_at_5: float | None = Field(default=None, ge=0.0, le=1.0)
    recall_at_5: float | None = Field(default=None, ge=0.0, le=1.0)
    ndcg_at_5: float | None = Field(default=None, ge=0.0, le=1.0)
    slice_retrieval_accuracy: float | None = Field(default=None, ge=0.0, le=1.0)
    freshness_compliance: float | None = Field(default=None, ge=0.0, le=1.0)
    source_metadata_coverage: float | None = Field(default=None, ge=0.0, le=1.0)
    find_latency_ms: float | None = None
    inspect_latency_ms: float | None = None
    open_latency_ms: float | None = None
    total_retrieval_latency_ms: float | None = None
    baseline_latency_ms: float | None = None
    tokens_returned: int | None = None
    baseline_tokens_returned: int | None = None
    content_reduction_pct: float | None = None


class HumanJudgment(BaseModel):
    """Human-verified evaluation score kept strictly separate from automatic metrics."""

    status: Literal["pending_review", "reviewed"] = "pending_review"
    relevance_label: JudgmentLabel | None = None
    evidence_accurate: bool | None = None
    notes: str | None = None
    reviewed_at: str | None = None


class BenchmarkFailureRecord(BaseModel):
    """Explicit failure entry — never suppressed or treated as success."""

    stage: Literal["baseline_search", "baseline_fetch", "find", "inspect", "open"]
    error_code: str
    error_message: str


class BenchmarkCaseResult(BaseModel):
    """Complete per-query comparison between Baseline and TraceIQ."""

    query_id: str
    query: str
    role: FindRole
    freshness: FindFreshness
    expected_slice_type: SliceType | None = None
    expected_relevant_section: str | None = None
    has_ground_truth: bool
    status: Literal["completed", "partial", "failed"]
    selected_url: str | None = None
    selected_slice_id: str | None = None
    selected_slice_type: SliceType | None = None
    selected_slice_data_status: str | None = None
    automatic_metrics: AutomaticQueryMetrics
    human_judgment: HumanJudgment = Field(default_factory=HumanJudgment)
    failures: list[BenchmarkFailureRecord] = Field(default_factory=list)


class BenchmarkAggregateMetrics(BaseModel):
    """Aggregate summary strictly separating automatic vs. human metrics."""

    total_cases: int
    completed_cases: int
    partial_cases: int
    failed_cases: int
    unlabeled_ground_truth_cases: int
    automatic: dict[str, float | int | None]
    baseline: dict[str, float | int | None]
    human_judgments: dict[str, float | int | None]
    environment: dict[str, Any]


class BenchmarkRunResponse(BaseModel):
    """Full benchmark execution report (persisted to Supabase `benchmark_runs`)."""

    id: str
    benchmark_name: str
    dataset_version: str
    dataset_sha256: str
    created_at: str
    persisted: bool = False
    metrics: BenchmarkAggregateMetrics
    results: list[BenchmarkCaseResult]
    request_id: str


class BenchmarkRunSummary(BaseModel):
    """Lightweight run entry for historical benchmark comparisons."""

    id: str
    benchmark_name: str
    created_at: str
    metrics: dict[str, Any]
    total_results: int


class BenchmarkRunListResponse(BaseModel):
    """List of stored benchmark runs belonging to the authenticated user."""

    items: list[BenchmarkRunSummary]
    total: int
    request_id: str


class HumanJudgmentUpdateRequest(BaseModel):
    """Payload for PATCH /api/v1/benchmarks/runs/{run_id}/judgments."""

    query_id: str = Field(..., min_length=1, max_length=64)
    relevance_label: JudgmentLabel
    evidence_accurate: bool
    notes: str | None = Field(default=None, max_length=1000)
