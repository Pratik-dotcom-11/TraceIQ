"""Reusable FastAPI dependency providers for settings, clients, and auth."""

from __future__ import annotations

from typing import Annotated

import httpx
from fastapi import Depends, Header, Request

from app.core.cache import AsyncTTLCache
from app.core.config import Settings, get_settings
from app.core.errors import AuthenticationError, AuthorizationError, get_request_id
from app.core.security import (
    AuthenticatedPrincipal,
    extract_bearer_token,
    verify_supabase_jwt,
)
from app.core.supabase import SupabaseManager
from app.repositories.account_repository import AccountRepository
from app.repositories.benchmark_repository import BenchmarkRepository
from app.repositories.health_repository import HealthRepository
from app.repositories.inspect_repository import InspectRepository
from app.repositories.retrieval_log_repository import RetrievalLogRepository
from app.repositories.search_repository import SearchRepository
from app.services.benchmark_service import BenchmarkService
from app.services.find_service import FindService
from app.services.gemini_service import GeminiService
from app.services.health_service import HealthService
from app.services.http_fetcher import SafeHttpFetcher
from app.services.inspect_service import InspectService
from app.services.open_service import OpenService
from app.services.tavily_service import TavilyService


def get_app_settings(request: Request) -> Settings:
    """Return the active Settings instance (overridable via app.state or DI)."""
    app_settings: Settings | None = getattr(request.app.state, "settings", None)
    return app_settings if app_settings is not None else get_settings()


def get_supabase_manager(request: Request) -> SupabaseManager:
    """Return the managed SupabaseManager attached during app lifespan."""
    return request.app.state.supabase_manager


def get_http_client(request: Request) -> httpx.AsyncClient:
    """Return the shared async httpx client attached during app lifespan."""
    return request.app.state.http_client


def get_account_repository(
    supabase_manager: Annotated[SupabaseManager, Depends(get_supabase_manager)],
) -> AccountRepository:
    """Construct an AccountRepository scoped to the managed Supabase client."""
    return AccountRepository(supabase_manager)


def get_health_service(
    request: Request,
    settings: Annotated[Settings, Depends(get_app_settings)],
    supabase_manager: Annotated[SupabaseManager, Depends(get_supabase_manager)],
) -> HealthService:
    """Construct a HealthService bound to the current app state."""
    repository = HealthRepository(supabase_manager)
    started_at: float = getattr(request.app.state, "started_at_monotonic", 0.0)
    return HealthService(
        settings=settings,
        health_repository=repository,
        started_at_monotonic=started_at,
    )


def get_gemini_service(
    request: Request,
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> GeminiService:
    """Return the managed GeminiService bound to the current app state."""
    existing: GeminiService | None = getattr(request.app.state, "gemini_service", None)
    return existing if existing is not None else GeminiService(settings=settings)


def get_tavily_service(
    request: Request,
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> TavilyService:
    """Return the managed TavilyService bound to the current app state."""
    existing: TavilyService | None = getattr(request.app.state, "tavily_service", None)
    if existing is not None:
        return existing
    http_client: httpx.AsyncClient | None = getattr(request.app.state, "http_client", None)
    return TavilyService(settings=settings, http_client=http_client)


def get_find_service(
    request: Request,
    settings: Annotated[Settings, Depends(get_app_settings)],
    supabase_manager: Annotated[SupabaseManager, Depends(get_supabase_manager)],
    gemini_service: Annotated[GeminiService, Depends(get_gemini_service)],
    tavily_service: Annotated[TavilyService, Depends(get_tavily_service)],
) -> FindService:
    """Construct a FindService wired to managed services and cache."""
    cache: AsyncTTLCache = getattr(
        request.app.state,
        "find_cache",
        AsyncTTLCache(ttl_seconds=settings.cache_ttl_seconds),
    )
    return FindService(
        gemini_service=gemini_service,
        tavily_service=tavily_service,
        search_repository=SearchRepository(supabase_manager),
        cache=cache,
    )


def get_http_fetcher(
    request: Request,
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> SafeHttpFetcher:
    """Return an SSRF-safe HTTP fetcher using the managed httpx client."""
    http_client: httpx.AsyncClient | None = getattr(request.app.state, "http_client", None)
    return SafeHttpFetcher(settings=settings, http_client=http_client)


def get_inspect_repository(
    request: Request,
    settings: Annotated[Settings, Depends(get_app_settings)],
    supabase_manager: Annotated[SupabaseManager, Depends(get_supabase_manager)],
) -> InspectRepository:
    """Construct an InspectRepository sharing the app-level snapshot cache."""
    cache: AsyncTTLCache = getattr(
        request.app.state,
        "inspect_cache",
        AsyncTTLCache(ttl_seconds=settings.cache_ttl_seconds),
    )
    return InspectRepository(supabase_manager=supabase_manager, cache=cache)


def get_inspect_service(
    settings: Annotated[Settings, Depends(get_app_settings)],
    supabase_manager: Annotated[SupabaseManager, Depends(get_supabase_manager)],
    fetcher: Annotated[SafeHttpFetcher, Depends(get_http_fetcher)],
    repository: Annotated[InspectRepository, Depends(get_inspect_repository)],
) -> InspectService:
    """Construct an InspectService wired to safe fetcher and snapshot repository."""
    return InspectService(
        settings=settings,
        fetcher=fetcher,
        repository=repository,
        retrieval_log_repository=RetrievalLogRepository(supabase_manager),
    )


def get_open_service(
    supabase_manager: Annotated[SupabaseManager, Depends(get_supabase_manager)],
    inspect_service: Annotated[InspectService, Depends(get_inspect_service)],
) -> OpenService:
    """Construct an OpenService backed directly by the shared InspectService."""
    return OpenService(
        inspect_service=inspect_service,
        retrieval_log_repository=RetrievalLogRepository(supabase_manager),
    )


def get_benchmark_service(
    settings: Annotated[Settings, Depends(get_app_settings)],
    supabase_manager: Annotated[SupabaseManager, Depends(get_supabase_manager)],
    tavily_service: Annotated[TavilyService, Depends(get_tavily_service)],
    fetcher: Annotated[SafeHttpFetcher, Depends(get_http_fetcher)],
    find_service: Annotated[FindService, Depends(get_find_service)],
    inspect_service: Annotated[InspectService, Depends(get_inspect_service)],
    open_service: Annotated[OpenService, Depends(get_open_service)],
) -> BenchmarkService:
    """Construct a BenchmarkService reusing live FIND, INSPECT, and OPEN services."""
    return BenchmarkService(
        settings=settings,
        tavily_service=tavily_service,
        fetcher=fetcher,
        find_service=find_service,
        inspect_service=inspect_service,
        open_service=open_service,
        repository=BenchmarkRepository(supabase_manager),
    )


def get_current_request_id(request: Request) -> str:
    """Return the request correlation identifier."""
    return get_request_id(request)


async def get_optional_principal(
    settings: Annotated[Settings, Depends(get_app_settings)],
    authorization: Annotated[str | None, Header()] = None,
    x_api_key: Annotated[str | None, Header()] = None,
) -> AuthenticatedPrincipal | None:
    """Authenticate via Bearer JWT or X-API-Key if credentials are provided.

    Returns None when no authentication header is present. Raises 401 when
    a header is supplied but malformed, expired, or invalid.
    """
    if authorization is not None:
        token = extract_bearer_token(authorization)
        if token is not None:
            return verify_supabase_jwt(token, settings)

    if x_api_key is not None:
        cleaned = x_api_key.strip()
        if not cleaned or not cleaned.startswith("st_live_"):
            raise AuthenticationError(
                message="Invalid API key format.",
                code="INVALID_API_KEY",
            )
        # Database-backed API key hash lookup will be wired once key management is implemented.
        raise AuthenticationError(
            message="API key authentication is not yet enabled on this endpoint.",
            code="API_KEY_NOT_SUPPORTED",
        )

    return None


async def require_authenticated_user(
    principal: Annotated[AuthenticatedPrincipal | None, Depends(get_optional_principal)],
) -> AuthenticatedPrincipal:
    """Require a valid authenticated principal (JWT or API key)."""
    if principal is None:
        raise AuthenticationError(
            message="Authentication credentials were not provided.",
            code="UNAUTHORIZED",
        )
    return principal


async def require_jwt_user(
    principal: Annotated[AuthenticatedPrincipal, Depends(require_authenticated_user)],
) -> AuthenticatedPrincipal:
    """Require authentication specifically via a Supabase Auth JWT."""
    if principal.auth_method != "jwt":
        raise AuthorizationError(
            message="This endpoint requires a user JWT session.",
            code="JWT_REQUIRED",
        )
    return principal
