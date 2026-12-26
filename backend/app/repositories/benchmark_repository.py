"""Repository persisting owner-scoped benchmark runs to Supabase (`benchmark_runs`)."""

from __future__ import annotations

import logging
from typing import Any

from app.core.errors import AppError
from app.repositories.base import BaseRepository
from app.schemas.benchmark import (
    BenchmarkAggregateMetrics,
    BenchmarkCaseResult,
    BenchmarkRunResponse,
    BenchmarkRunSummary,
)

logger = logging.getLogger(__name__)


class BenchmarkRepository(BaseRepository):
    """Stores and retrieves reproducible benchmark runs scoped by verified user ID."""

    async def save_run(
        self,
        *,
        user_id: str | None,
        benchmark_name: str,
        results: list[BenchmarkCaseResult],
        metrics: BenchmarkAggregateMetrics,
    ) -> tuple[str | None, bool]:
        """Insert a run into `public.benchmark_runs` when Supabase and user_id exist."""
        if self.client is None or not user_id:
            return None, False

        try:
            resp = await (
                self.client.table("benchmark_runs")
                .insert(
                    {
                        "user_id": user_id,
                        "benchmark_name": benchmark_name,
                        "results": [r.model_dump() for r in results],
                        "metrics": metrics.model_dump(),
                    }
                )
                .execute()
            )
            rows = getattr(resp, "data", None) or []
            if not rows:
                return None, False
            return str(rows[0]["id"]), True
        except Exception as exc:
            logger.warning(
                "Failed to persist benchmark run to Supabase",
                extra={"error_type": type(exc).__name__},
            )
            return None, False

    def _require_client(self) -> Any:
        if self.client is None:
            raise AppError(
                code="DATABASE_NOT_CONFIGURED",
                message="Supabase database is not configured on this server.",
                status_code=503,
            )
        return self.client

    async def list_runs(self, user_id: str, *, limit: int = 20) -> list[BenchmarkRunSummary]:
        client = self._require_client()
        capped = max(1, min(limit, 50))
        resp = await (
            client.table("benchmark_runs")
            .select("id,benchmark_name,results,metrics,created_at")
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .limit(capped)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        return [
            BenchmarkRunSummary(
                id=str(row["id"]),
                benchmark_name=str(row["benchmark_name"]),
                created_at=str(row["created_at"]),
                metrics=row.get("metrics") or {},
                total_results=len(row.get("results") or []),
            )
            for row in rows
        ]

    async def get_run(
        self,
        user_id: str,
        run_id: str,
        *,
        request_id: str,
    ) -> BenchmarkRunResponse | None:
        client = self._require_client()
        resp = await (
            client.table("benchmark_runs")
            .select("id,user_id,benchmark_name,results,metrics,created_at")
            .eq("id", run_id)
            .eq("user_id", user_id)
            .limit(1)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        if not rows:
            return None
        row = rows[0]
        if str(row.get("user_id")) != user_id:
            return None

        parsed_results = [
            BenchmarkCaseResult.model_validate(item) for item in (row.get("results") or [])
        ]
        parsed_metrics = BenchmarkAggregateMetrics.model_validate(row.get("metrics") or {})
        env = parsed_metrics.environment or {}
        return BenchmarkRunResponse(
            id=str(row["id"]),
            benchmark_name=str(row["benchmark_name"]),
            dataset_version=str(env.get("dataset_version", "unknown")),
            dataset_sha256=str(env.get("dataset_sha256", "")),
            created_at=str(row["created_at"]),
            persisted=True,
            metrics=parsed_metrics,
            results=parsed_results,
            request_id=request_id,
        )

    async def update_results_and_metrics(
        self,
        *,
        user_id: str,
        run_id: str,
        results: list[BenchmarkCaseResult],
        metrics: BenchmarkAggregateMetrics,
    ) -> bool:
        client = self._require_client()
        resp = await (
            client.table("benchmark_runs")
            .update(
                {
                    "results": [r.model_dump() for r in results],
                    "metrics": metrics.model_dump(),
                }
            )
            .eq("id", run_id)
            .eq("user_id", user_id)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        return len(rows) > 0
