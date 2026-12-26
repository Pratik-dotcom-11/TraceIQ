"""Benchmark dataset, live evaluation runner, and stored run history endpoints."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.api.deps import (
    get_benchmark_service,
    get_current_request_id,
    require_jwt_user,
)
from app.core.security import AuthenticatedPrincipal
from app.schemas.benchmark import (
    BenchmarkDatasetResponse,
    BenchmarkRunListResponse,
    BenchmarkRunRequest,
    BenchmarkRunResponse,
    HumanJudgmentUpdateRequest,
)
from app.services.benchmark_service import BenchmarkService

router = APIRouter(prefix="/benchmarks", tags=["Benchmarks"])


@router.get(
    "/dataset",
    response_model=BenchmarkDatasetResponse,
    summary="Fetch the reproducible 20-query benchmark dataset",
)
async def get_benchmark_dataset(
    service: Annotated[BenchmarkService, Depends(get_benchmark_service)],
) -> BenchmarkDatasetResponse:
    return service.get_dataset()


@router.post(
    "/run",
    response_model=BenchmarkRunResponse,
    summary="Run a live Baseline vs. FIND->INSPECT->OPEN benchmark",
)
async def run_benchmark(
    payload: BenchmarkRunRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(require_jwt_user)],
    service: Annotated[BenchmarkService, Depends(get_benchmark_service)],
    request_id: Annotated[str, Depends(get_current_request_id)],
) -> BenchmarkRunResponse:
    return await service.run_benchmark(
        payload,
        request_id=request_id,
        user_id=principal.user_id,
    )


@router.get(
    "/runs",
    response_model=BenchmarkRunListResponse,
    summary="List authenticated user's stored benchmark runs",
)
async def list_benchmark_runs(
    principal: Annotated[AuthenticatedPrincipal, Depends(require_jwt_user)],
    service: Annotated[BenchmarkService, Depends(get_benchmark_service)],
    request_id: Annotated[str, Depends(get_current_request_id)],
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
) -> BenchmarkRunListResponse:
    items = await service.list_runs(principal.user_id, limit=limit)
    return BenchmarkRunListResponse(items=items, total=len(items), request_id=request_id)


@router.get(
    "/runs/{run_id}",
    response_model=BenchmarkRunResponse,
    summary="Fetch a single owned benchmark run",
)
async def get_benchmark_run(
    run_id: str,
    principal: Annotated[AuthenticatedPrincipal, Depends(require_jwt_user)],
    service: Annotated[BenchmarkService, Depends(get_benchmark_service)],
    request_id: Annotated[str, Depends(get_current_request_id)],
) -> BenchmarkRunResponse:
    return await service.get_run(principal.user_id, run_id, request_id=request_id)


@router.patch(
    "/runs/{run_id}/judgments",
    response_model=BenchmarkRunResponse,
    summary="Record a human-verified relevance judgment for a benchmark query",
)
async def update_human_judgment(
    run_id: str,
    payload: HumanJudgmentUpdateRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(require_jwt_user)],
    service: Annotated[BenchmarkService, Depends(get_benchmark_service)],
    request_id: Annotated[str, Depends(get_current_request_id)],
) -> BenchmarkRunResponse:
    return await service.record_human_judgment(
        principal.user_id,
        run_id,
        payload,
        request_id=request_id,
    )
