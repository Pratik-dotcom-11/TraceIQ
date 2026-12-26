"""FastAPI application factory and entry point."""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Annotated

import httpx
from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.deps import get_current_request_id, get_health_service
from app.api.v1.router import api_router
from app.core.cache import AsyncTTLCache
from app.core.config import Settings, get_settings
from app.core.errors import register_exception_handlers
from app.core.logging import configure_logging
from app.core.rate_limit import SlidingWindowRateLimiter
from app.core.supabase import SupabaseManager
from app.middleware import (
    DEFAULT_EXEMPT_PATHS,
    RateLimitMiddleware,
    RequestIdMiddleware,
    RequestSizeLimitMiddleware,
    SecurityHeadersMiddleware,
    TimeoutMiddleware,
)
from app.schemas.common import ErrorEnvelope
from app.schemas.health import SimpleHealthResponse
from app.services.gemini_service import GeminiService
from app.services.health_service import HealthService
from app.services.tavily_service import TavilyService
from app.utils.time import monotonic_seconds

logger = logging.getLogger(__name__)

_OPENAPI_TAGS = [
    {
        "name": "Meta",
        "description": "Service metadata and root-level liveness endpoints.",
    },
    {
        "name": "Health & Status",
        "description": "Versioned health checks and secret-safe runtime diagnostics.",
    },
    {
        "name": "Find",
        "description": "Discover and transparently rank relevant, trustworthy web sources.",
    },
    {
        "name": "Inspect",
        "description": "Analyze webpage structure and generate addressable content slices.",
    },
]

_DEFAULT_ERROR_RESPONSES = {
    422: {"model": ErrorEnvelope, "description": "Request validation error"},
    429: {"model": ErrorEnvelope, "description": "Rate limit exceeded"},
    500: {"model": ErrorEnvelope, "description": "Unexpected internal server error"},
    504: {"model": ErrorEnvelope, "description": "Request timeout"},
}


def create_app(settings_override: Settings | None = None) -> FastAPI:
    """Create and configure the FastAPI application instance."""
    settings = settings_override if settings_override is not None else get_settings()
    rate_limiter = SlidingWindowRateLimiter(
        requests_per_window=settings.rate_limit_rpm,
        window_seconds=60.0,
    )
    find_cache: AsyncTTLCache = AsyncTTLCache(ttl_seconds=settings.cache_ttl_seconds)
    inspect_cache: AsyncTTLCache = AsyncTTLCache(ttl_seconds=settings.cache_ttl_seconds)

    @asynccontextmanager
    async def lifespan(application: FastAPI) -> AsyncIterator[None]:
        """Manage startup initialization and graceful shutdown of shared resources."""
        configure_logging(level=settings.log_level, json_logs=settings.log_json)

        started_at = monotonic_seconds()
        http_client = httpx.AsyncClient(
            timeout=httpx.Timeout(settings.http_client_timeout_seconds),
            follow_redirects=False,
        )
        supabase_manager = SupabaseManager(settings)
        await supabase_manager.initialize()

        application.state.settings = settings
        application.state.started_at_monotonic = started_at
        application.state.http_client = http_client
        application.state.supabase_manager = supabase_manager
        application.state.gemini_service = GeminiService(settings=settings)
        application.state.tavily_service = TavilyService(
            settings=settings,
            http_client=http_client,
        )
        application.state.find_cache = find_cache
        application.state.inspect_cache = inspect_cache
        application.state.rate_limiter = rate_limiter

        logger.info(
            "Starting %s v%s (%s)",
            settings.app_name,
            settings.app_version,
            settings.app_env,
            extra=settings.public_summary(),
        )
        try:
            yield
        finally:
            await supabase_manager.close()
            await http_client.aclose()
            logger.info("Shutting down %s", settings.app_name)

    application = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "TraceIQ progressive-disclosure Agent Search Engine API foundation. "
            "Core FIND, INSPECT, and OPEN primitives will be mounted under /api/v1."
        ),
        debug=settings.debug,
        openapi_tags=_OPENAPI_TAGS,
        responses=_DEFAULT_ERROR_RESPONSES,
        lifespan=lifespan,
    )

    # Pre-populate state for direct ASGI calls where lifespan may not be triggered.
    application.state.settings = settings
    application.state.started_at_monotonic = monotonic_seconds()
    application.state.supabase_manager = SupabaseManager(settings)
    application.state.find_cache = find_cache
    application.state.inspect_cache = inspect_cache
    application.state.rate_limiter = rate_limiter

    # Middleware order: Starlette runs the last-added middleware outermost.
    application.add_middleware(SecurityHeadersMiddleware)
    application.add_middleware(
        RequestSizeLimitMiddleware,
        max_bytes=settings.max_request_bytes,
    )
    if settings.rate_limit_enabled:
        application.add_middleware(
            RateLimitMiddleware,
            limiter=rate_limiter,
            exempt_paths=DEFAULT_EXEMPT_PATHS,
        )
    application.add_middleware(
        TimeoutMiddleware,
        timeout_seconds=settings.request_timeout_seconds,
    )
    application.add_middleware(RequestIdMiddleware)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-API-Key", "X-Request-Id"],
        expose_headers=[
            "X-Request-Id",
            "X-RateLimit-Limit",
            "X-RateLimit-Remaining",
            "X-RateLimit-Reset",
            "Retry-After",
        ],
    )

    register_exception_handlers(application)
    application.include_router(api_router)

    @application.get("/", tags=["Meta"], summary="API root metadata")
    async def root() -> dict[str, str]:
        return {
            "service": settings.app_name,
            "version": settings.app_version,
            "status": "ok",
            "docs": "/docs",
            "redoc": "/redoc",
            "openapi": "/openapi.json",
            "health": "/api/v1/health",
            "status_endpoint": "/api/v1/status",
        }

    @application.get(
        "/health",
        response_model=SimpleHealthResponse,
        tags=["Meta"],
        summary="Root liveness check",
    )
    async def root_health(
        request_id: Annotated[str, Depends(get_current_request_id)],
        health_service: Annotated[HealthService, Depends(get_health_service)],
    ) -> SimpleHealthResponse:
        """Return lightweight liveness confirmation for load balancers and probes."""
        return await health_service.get_liveness(request_id)

    return application


app = create_app()
