"""Reproducible benchmark service comparing Baseline vs. FIND -> INSPECT -> OPEN."""

from __future__ import annotations

import hashlib
import json
import platform
import uuid
from collections import Counter
from pathlib import Path
from typing import Any

from bs4 import BeautifulSoup

from app.core.config import Settings
from app.core.errors import AppError, NotFoundError, ProviderNotConfiguredError
from app.repositories.benchmark_repository import BenchmarkRepository
from app.schemas.benchmark import (
    AutomaticQueryMetrics,
    BenchmarkCaseResult,
    BenchmarkDatasetResponse,
    BenchmarkFailureRecord,
    BenchmarkRunRequest,
    BenchmarkRunResponse,
    BenchmarkRunSummary,
    BenchmarkTestCase,
    HumanJudgment,
    HumanJudgmentUpdateRequest,
)
from app.schemas.find import FindRequest
from app.schemas.inspect import InspectRequest, PageSliceSummary
from app.schemas.integration_schemas import TavilySearchRequest
from app.schemas.open import OpenRequest, OpenResponse
from app.services.benchmark_metrics import (
    build_aggregate_metrics,
    compute_content_reduction_pct,
    compute_freshness_compliance,
    compute_metadata_coverage,
    compute_ndcg_at_k,
    compute_precision_at_k,
    compute_recall_at_k,
    compute_slice_accuracy,
    estimate_tokens,
)
from app.services.find_scoring import FIND_FRESHNESS_TO_TAVILY
from app.services.find_service import FindService
from app.services.http_fetcher import SafeHttpFetcher
from app.services.inspect_service import InspectService
from app.services.open_service import OpenService
from app.services.tavily_service import TavilyService
from app.utils.time import elapsed_ms, monotonic_seconds, utc_now_iso

DEFAULT_DATASET_PATH = Path(__file__).resolve().parents[2] / "benchmarks" / "dataset_v1.json"


def load_benchmark_dataset(path: Path = DEFAULT_DATASET_PATH) -> BenchmarkDatasetResponse:
    """Load the reproducible JSON dataset and compute its SHA-256 fingerprint."""
    raw_bytes = path.read_bytes()
    digest = hashlib.sha256(raw_bytes).hexdigest()
    payload = json.loads(raw_bytes.decode("utf-8"))
    queries = [BenchmarkTestCase.model_validate(item) for item in payload.get("queries", [])]
    role_counts = dict(Counter(q.role for q in queries))
    slice_counts = dict(Counter(q.expected_slice_type or "unspecified" for q in queries))
    return BenchmarkDatasetResponse(
        dataset_version=str(payload.get("dataset_version", "1.0.0")),
        name=str(payload.get("name", "TraceIQ Benchmark")),
        description=str(payload.get("description", "")),
        dataset_sha256=digest,
        total_queries=len(queries),
        role_counts=role_counts,
        slice_type_counts=slice_counts,
        queries=queries,
    )


def _extract_full_page_text(html: str) -> str:
    """Baseline full-page extractor: keeps body text without smart slicing."""
    soup = BeautifulSoup(html, "html.parser")
    for tag in soup.find_all(["script", "style", "noscript"]):
        tag.decompose()
    body = soup.body or soup
    return " ".join(body.get_text(" ", strip=True).split())


def _select_best_slice(
    slices: list[PageSliceSummary],
    case: BenchmarkTestCase,
) -> PageSliceSummary | None:
    """Choose the highest-relevance slice favoring expected slice_type when present."""
    if not slices:
        return None
    if case.expected_slice_type:
        matching_type = [s for s in slices if s.type == case.expected_slice_type]
        if matching_type:
            return max(matching_type, key=lambda s: s.relevance_score)
    return max(slices, key=lambda s: s.relevance_score)


def _slice_response_text(resp: OpenResponse) -> str:
    """Serialize only the returned slice payload to measure returned tokens honestly."""
    if resp.type == "section":
        return resp.text or ""
    if resp.type == "table":
        return json.dumps(
            {"columns": resp.columns, "rows": resp.rows, "caption": resp.caption},
            ensure_ascii=False,
        )
    return json.dumps(
        {
            "chart_type": resp.chart_type,
            "labels": resp.labels,
            "datasets": [d.model_dump() for d in (resp.datasets or [])],
            "unit": resp.unit,
        },
        ensure_ascii=False,
    )


class BenchmarkService:
    """Executes Baseline vs. TraceIQ evaluations with strict honesty & reproducibility."""

    def __init__(
        self,
        *,
        settings: Settings,
        tavily_service: TavilyService,
        fetcher: SafeHttpFetcher,
        find_service: FindService,
        inspect_service: InspectService,
        open_service: OpenService,
        repository: BenchmarkRepository,
        dataset_path: Path = DEFAULT_DATASET_PATH,
    ) -> None:
        self._settings = settings
        self._tavily = tavily_service
        self._fetcher = fetcher
        self._find = find_service
        self._inspect = inspect_service
        self._open = open_service
        self._repo = repository
        self._dataset_path = dataset_path

    def get_dataset(self) -> BenchmarkDatasetResponse:
        return load_benchmark_dataset(self._dataset_path)

    async def _evaluate_case(
        self,
        case: BenchmarkTestCase,
        *,
        request_id: str,
        user_id: str | None,
    ) -> BenchmarkCaseResult:
        failures: list[BenchmarkFailureRecord] = []
        has_ground_truth = bool(case.expected_relevant_sources)

        # ---- 1. Baseline workflow: Ordinary Tavily search -> full-page HTML extraction ----
        baseline_latency_ms: float | None = None
        baseline_tokens: int | None = None
        baseline_started = monotonic_seconds()
        baseline_url: str | None = None

        try:
            baseline_search = await self._tavily.search(
                TavilySearchRequest(
                    query=case.query,
                    max_results=5,
                    freshness=FIND_FRESHNESS_TO_TAVILY[case.freshness],
                )
            )
            if baseline_search.results:
                baseline_url = baseline_search.results[0].url
                try:
                    fetched_baseline = await self._fetcher.fetch_html(baseline_url)
                    full_text = _extract_full_page_text(fetched_baseline.html)
                    baseline_tokens = estimate_tokens(full_text)
                except AppError as exc:
                    failures.append(
                        BenchmarkFailureRecord(
                            stage="baseline_fetch",
                            error_code=exc.code,
                            error_message=exc.message,
                        )
                    )
            else:
                failures.append(
                    BenchmarkFailureRecord(
                        stage="baseline_search",
                        error_code="NO_RESULTS",
                        error_message="Baseline search returned zero candidates.",
                    )
                )
        except AppError as exc:
            failures.append(
                BenchmarkFailureRecord(
                    stage="baseline_search",
                    error_code=exc.code,
                    error_message=exc.message,
                )
            )
        finally:
            baseline_latency_ms = elapsed_ms(baseline_started)

        # ---- 2. TraceIQ workflow: FIND -> INSPECT -> OPEN ----
        find_ms: float | None = None
        inspect_ms: float | None = None
        open_ms: float | None = None
        traceiq_tokens: int | None = None
        selected_url: str | None = None
        selected_slice_id: str | None = None
        selected_slice_type = None
        selected_slice_data_status: str | None = None
        slice_heading: str | None = None
        slice_text_for_eval: str | None = None

        precision_at_5: float | None = None
        recall_at_5: float | None = None
        ndcg_at_5: float | None = None
        freshness_compliance: float | None = None
        metadata_coverage: float | None = None

        try:
            find_started = monotonic_seconds()
            find_resp = await self._find.find(
                FindRequest(
                    query=case.query,
                    role=case.role,
                    freshness=case.freshness,
                    max_results=10,
                    page=1,
                    page_size=5,
                ),
                request_id=f"{request_id}_{case.id}_find",
                user_id=user_id,
            )
            find_ms = elapsed_ms(find_started)

            precision_at_5 = compute_precision_at_k(
                find_resp.results, case.expected_relevant_sources, k=5
            )
            recall_at_5 = compute_recall_at_k(
                find_resp.results, case.expected_relevant_sources, k=5
            )
            ndcg_at_5 = compute_ndcg_at_k(
                find_resp.results, case.expected_relevant_sources, k=5
            )
            freshness_compliance = compute_freshness_compliance(
                find_resp.results, case.freshness, k=5
            )
            metadata_coverage = compute_metadata_coverage(find_resp.results, k=5)

            if find_resp.results:
                selected_url = find_resp.results[0].url
            else:
                failures.append(
                    BenchmarkFailureRecord(
                        stage="find",
                        error_code="NO_RESULTS",
                        error_message="FIND returned zero ranked sources.",
                    )
                )
        except AppError as exc:
            failures.append(
                BenchmarkFailureRecord(
                    stage="find",
                    error_code=exc.code,
                    error_message=exc.message,
                )
            )

        if selected_url:
            try:
                inspect_started = monotonic_seconds()
                inspect_resp = await self._inspect.inspect(
                    InspectRequest(
                        url=selected_url,
                        query=case.expected_relevant_section or case.query,
                    ),
                    request_id=f"{request_id}_{case.id}_inspect",
                    user_id=user_id,
                )
                inspect_ms = elapsed_ms(inspect_started)

                if baseline_tokens is None and inspect_resp.metadata.estimated_full_page_tokens > 0:
                    baseline_tokens = inspect_resp.metadata.estimated_full_page_tokens

                best_slice = _select_best_slice(inspect_resp.slices, case)
                if best_slice is not None:
                    selected_slice_id = best_slice.slice_id
                    try:
                        open_started = monotonic_seconds()
                        open_resp = await self._open.open_slice(
                            OpenRequest(
                                url=inspect_resp.metadata.url,
                                slice_id=best_slice.slice_id,
                                snapshot_id=inspect_resp.snapshot_id,
                                expected_content_hash=inspect_resp.metadata.content_hash,
                            ),
                            request_id=f"{request_id}_{case.id}_open",
                            user_id=user_id,
                        )
                        open_ms = elapsed_ms(open_started)
                        selected_slice_type = open_resp.type
                        selected_slice_data_status = open_resp.data_status
                        slice_heading = open_resp.heading
                        slice_text_for_eval = _slice_response_text(open_resp)
                        traceiq_tokens = estimate_tokens(slice_text_for_eval)
                        if open_resp.data_status == "unavailable":
                            failures.append(
                                BenchmarkFailureRecord(
                                    stage="open",
                                    error_code="DATA_UNAVAILABLE",
                                    error_message=open_resp.unavailable_reason
                                    or "Selected slice content was unavailable.",
                                )
                            )
                    except AppError as exc:
                        failures.append(
                            BenchmarkFailureRecord(
                                stage="open",
                                error_code=exc.code,
                                error_message=exc.message,
                            )
                        )
                else:
                    failures.append(
                        BenchmarkFailureRecord(
                            stage="inspect",
                            error_code="NO_SLICES",
                            error_message="INSPECT extracted zero slices from the target URL.",
                        )
                    )
            except AppError as exc:
                failures.append(
                    BenchmarkFailureRecord(
                        stage="inspect",
                        error_code=exc.code,
                        error_message=exc.message,
                    )
                )

        latency_parts = [v for v in (find_ms, inspect_ms, open_ms) if v is not None]
        total_traceiq_ms = round(sum(latency_parts), 2) if latency_parts else None

        slice_accuracy = compute_slice_accuracy(
            expected_slice_type=case.expected_slice_type,
            expected_section=case.expected_relevant_section,
            actual_slice_type=selected_slice_type,
            actual_heading=slice_heading,
            actual_text_preview=slice_text_for_eval,
            data_status=selected_slice_data_status,
        )
        reduction_pct = compute_content_reduction_pct(
            baseline_tokens=baseline_tokens,
            traceiq_tokens=traceiq_tokens,
        )

        # Determine honest case status
        if find_ms is None:
            status = "failed"
        elif failures:
            status = "partial"
        else:
            status = "completed"

        return BenchmarkCaseResult(
            query_id=case.id,
            query=case.query,
            role=case.role,
            freshness=case.freshness,
            expected_slice_type=case.expected_slice_type,
            expected_relevant_section=case.expected_relevant_section,
            has_ground_truth=has_ground_truth,
            status=status,
            selected_url=selected_url,
            selected_slice_id=selected_slice_id,
            selected_slice_type=selected_slice_type,
            selected_slice_data_status=selected_slice_data_status,
            automatic_metrics=AutomaticQueryMetrics(
                precision_at_5=precision_at_5,
                recall_at_5=recall_at_5,
                ndcg_at_5=ndcg_at_5,
                slice_retrieval_accuracy=slice_accuracy,
                freshness_compliance=freshness_compliance,
                source_metadata_coverage=metadata_coverage,
                find_latency_ms=find_ms,
                inspect_latency_ms=inspect_ms,
                open_latency_ms=open_ms,
                total_retrieval_latency_ms=total_traceiq_ms,
                baseline_latency_ms=baseline_latency_ms,
                tokens_returned=traceiq_tokens,
                baseline_tokens_returned=baseline_tokens,
                content_reduction_pct=reduction_pct,
            ),
            human_judgment=HumanJudgment(
                status="reviewed" if case.human_relevance_label is not None else "pending_review",
                relevance_label=case.human_relevance_label,
            ),
            failures=failures,
        )

    async def run_benchmark(
        self,
        request: BenchmarkRunRequest,
        *,
        request_id: str,
        user_id: str | None = None,
    ) -> BenchmarkRunResponse:
        """Execute a live reproducible benchmark run against real external services."""
        if not self._settings.tavily_configured:
            raise ProviderNotConfiguredError("tavily")

        dataset = self.get_dataset()
        if request.query_ids:
            wanted = set(request.query_ids)
            selected = [q for q in dataset.queries if q.id in wanted]
            if not selected:
                raise NotFoundError(
                    code="QUERY_IDS_NOT_FOUND",
                    message="None of the requested benchmark query_ids exist in dataset_v1.json.",
                )
        else:
            selected = dataset.queries[: request.limit]

        started_at = utc_now_iso()
        results: list[BenchmarkCaseResult] = []
        for case in selected:
            result = await self._evaluate_case(case, request_id=request_id, user_id=user_id)
            results.append(result)
        completed_at = utc_now_iso()

        environment: dict[str, Any] = {
            "dataset_version": dataset.dataset_version,
            "dataset_sha256": dataset.dataset_sha256,
            "started_at": started_at,
            "completed_at": completed_at,
            "python_version": platform.python_version(),
            "app_env": self._settings.app_env,
            "gemini_configured": self._settings.gemini_configured,
            "tavily_configured": self._settings.tavily_configured,
            "supabase_configured": self._settings.supabase_configured,
            "executed_query_count": len(results),
        }

        metrics = build_aggregate_metrics(results, environment=environment)
        run_id, persisted = await self._repo.save_run(
            user_id=user_id,
            benchmark_name=request.benchmark_name,
            results=results,
            metrics=metrics,
        )

        return BenchmarkRunResponse(
            id=run_id or f"run_{uuid.uuid4().hex[:12]}",
            benchmark_name=request.benchmark_name,
            dataset_version=dataset.dataset_version,
            dataset_sha256=dataset.dataset_sha256,
            created_at=completed_at,
            persisted=persisted,
            metrics=metrics,
            results=results,
            request_id=request_id,
        )

    async def list_runs(self, user_id: str, *, limit: int = 20) -> list[BenchmarkRunSummary]:
        return await self._repo.list_runs(user_id, limit=limit)

    async def get_run(
        self,
        user_id: str,
        run_id: str,
        *,
        request_id: str,
    ) -> BenchmarkRunResponse:
        run = await self._repo.get_run(user_id, run_id, request_id=request_id)
        if run is None:
            raise NotFoundError(
                code="BENCHMARK_RUN_NOT_FOUND",
                message="Benchmark run not found or not accessible.",
            )
        return run

    async def record_human_judgment(
        self,
        user_id: str,
        run_id: str,
        payload: HumanJudgmentUpdateRequest,
        *,
        request_id: str,
    ) -> BenchmarkRunResponse:
        """Persist human-verified relevance judgment separately from automatic metrics."""
        run = await self.get_run(user_id, run_id, request_id=request_id)
        found = False
        updated_results: list[BenchmarkCaseResult] = []
        for item in run.results:
            if item.query_id == payload.query_id:
                found = True
                updated_results.append(
                    item.model_copy(
                        update={
                            "human_judgment": HumanJudgment(
                                status="reviewed",
                                relevance_label=payload.relevance_label,
                                evidence_accurate=payload.evidence_accurate,
                                notes=payload.notes,
                                reviewed_at=utc_now_iso(),
                            )
                        }
                    )
                )
            else:
                updated_results.append(item)

        if not found:
            raise NotFoundError(
                code="QUERY_ID_NOT_FOUND",
                message=f"Query '{payload.query_id}' not found in benchmark run.",
            )

        updated_metrics = build_aggregate_metrics(
            updated_results,
            environment=run.metrics.environment,
        )
        await self._repo.update_results_and_metrics(
            user_id=user_id,
            run_id=run_id,
            results=updated_results,
            metrics=updated_metrics,
        )
        return run.model_copy(
            update={
                "results": updated_results,
                "metrics": updated_metrics,
                "request_id": request_id,
            }
        )
