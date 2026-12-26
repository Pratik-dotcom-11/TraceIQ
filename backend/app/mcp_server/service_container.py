"""Shared backend service container for the TraceIQ MCP server.

Reuses existing FastAPI service classes directly so search, ranking, SSRF checks,
HTML extraction, snapshot caching, and provenance stay in one single source of truth.
"""

from __future__ import annotations

from dataclasses import dataclass

import httpx

from app.core.cache import AsyncTTLCache
from app.core.config import Settings
from app.core.supabase import SupabaseManager
from app.repositories.inspect_repository import InspectRepository
from app.repositories.retrieval_log_repository import RetrievalLogRepository
from app.repositories.search_repository import SearchRepository
from app.services.find_service import FindService
from app.services.gemini_service import GeminiService
from app.services.http_fetcher import SafeHttpFetcher
from app.services.inspect_service import InspectService
from app.services.open_service import OpenService
from app.services.tavily_service import TavilyService


@dataclass
class TraceIQServiceContainer:
    """Lifecycle-managed bundle of existing TraceIQ backend services."""

    settings: Settings
    supabase_manager: SupabaseManager
    http_client: httpx.AsyncClient
    find_service: FindService
    inspect_service: InspectService
    open_service: OpenService
    retrieval_log_repository: RetrievalLogRepository

    async def initialize(self) -> None:
        await self.supabase_manager.initialize()

    async def close(self) -> None:
        await self.http_client.aclose()
        await self.supabase_manager.close()


def create_service_container(settings: Settings) -> TraceIQServiceContainer:
    """Instantiate TraceIQ services reusing shared caches and HTTP pool."""
    supabase_manager = SupabaseManager(settings)
    http_client = httpx.AsyncClient(
        timeout=httpx.Timeout(settings.http_client_timeout_seconds),
        follow_redirects=False,
    )
    find_cache: AsyncTTLCache = AsyncTTLCache(ttl_seconds=settings.cache_ttl_seconds)
    inspect_cache: AsyncTTLCache = AsyncTTLCache(ttl_seconds=settings.cache_ttl_seconds)

    gemini_service = GeminiService(settings=settings)
    tavily_service = TavilyService(settings=settings, http_client=http_client)
    fetcher = SafeHttpFetcher(settings=settings, http_client=http_client)

    search_repo = SearchRepository(supabase_manager)
    inspect_repo = InspectRepository(supabase_manager=supabase_manager, cache=inspect_cache)
    retrieval_log_repo = RetrievalLogRepository(supabase_manager)

    find_service = FindService(
        gemini_service=gemini_service,
        tavily_service=tavily_service,
        search_repository=search_repo,
        cache=find_cache,
    )
    inspect_service = InspectService(
        settings=settings,
        fetcher=fetcher,
        repository=inspect_repo,
        retrieval_log_repository=retrieval_log_repo,
    )
    open_service = OpenService(
        inspect_service=inspect_service,
        retrieval_log_repository=retrieval_log_repo,
    )

    return TraceIQServiceContainer(
        settings=settings,
        supabase_manager=supabase_manager,
        http_client=http_client,
        find_service=find_service,
        inspect_service=inspect_service,
        open_service=open_service,
        retrieval_log_repository=retrieval_log_repo,
    )
