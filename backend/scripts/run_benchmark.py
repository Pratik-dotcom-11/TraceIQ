"""Reproducible CLI runner for TraceIQ Baseline vs. FIND->INSPECT->OPEN benchmarks.

Usage (from repo root, with real API keys in backend/.env):
    backend\\.venv\\Scripts\\python backend/scripts/run_benchmark.py \\
        --limit 20 --out benchmark_report.json
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.cache import AsyncTTLCache  # noqa: E402
from app.core.config import get_settings  # noqa: E402
from app.core.supabase import SupabaseManager  # noqa: E402
from app.repositories.benchmark_repository import BenchmarkRepository  # noqa: E402
from app.repositories.inspect_repository import InspectRepository  # noqa: E402
from app.repositories.retrieval_log_repository import RetrievalLogRepository  # noqa: E402
from app.repositories.search_repository import SearchRepository  # noqa: E402
from app.schemas.benchmark import BenchmarkRunRequest  # noqa: E402
from app.services.benchmark_service import BenchmarkService  # noqa: E402
from app.services.find_service import FindService  # noqa: E402
from app.services.gemini_service import GeminiService  # noqa: E402
from app.services.http_fetcher import SafeHttpFetcher  # noqa: E402
from app.services.inspect_service import InspectService  # noqa: E402
from app.services.open_service import OpenService  # noqa: E402
from app.services.tavily_service import TavilyService  # noqa: E402


async def _main() -> int:
    parser = argparse.ArgumentParser(description="Run reproducible TraceIQ benchmark.")
    parser.add_argument("--name", default="CLI Reproducible Evaluation", help="Benchmark run name.")
    parser.add_argument("--limit", type=int, default=20, help="Number of dataset queries (1-20).")
    parser.add_argument("--out", default="benchmark_report.json", help="Output JSON report path.")
    args = parser.parse_args()

    settings = get_settings()
    if not settings.tavily_configured:
        print(
            "ERROR: TAVILY_API_KEY is not configured in backend/.env. "
            "Aborting (no fake results)."
        )
        return 1

    supa = SupabaseManager(settings)
    await supa.initialize()

    tavily = TavilyService(settings=settings)
    gemini = GeminiService(settings=settings)
    fetcher = SafeHttpFetcher(settings=settings)
    find_svc = FindService(
        gemini_service=gemini,
        tavily_service=tavily,
        search_repository=SearchRepository(supa),
        cache=AsyncTTLCache(ttl_seconds=0),
    )
    inspect_svc = InspectService(
        settings=settings,
        fetcher=fetcher,
        repository=InspectRepository(supa, AsyncTTLCache(ttl_seconds=0)),
        retrieval_log_repository=RetrievalLogRepository(supa),
    )
    open_svc = OpenService(
        inspect_service=inspect_svc,
        retrieval_log_repository=RetrievalLogRepository(supa),
    )
    service = BenchmarkService(
        settings=settings,
        tavily_service=tavily,
        fetcher=fetcher,
        find_service=find_svc,
        inspect_service=inspect_svc,
        open_service=open_svc,
        repository=BenchmarkRepository(supa),
    )

    try:
        report = await service.run_benchmark(
            BenchmarkRunRequest(benchmark_name=args.name, limit=args.limit),
            request_id="cli_benchmark_run",
        )
        out_path = Path(args.out)
        out_path.write_text(json.dumps(report.model_dump(), indent=2), encoding="utf-8")
        print(f"Saved real benchmark report to {out_path}")
        print(json.dumps(report.metrics.model_dump(), indent=2))
        return 0
    finally:
        await supa.close()


if __name__ == "__main__":
    raise SystemExit(asyncio.run(_main()))
