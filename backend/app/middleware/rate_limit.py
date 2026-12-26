"""ASGI middleware applying sliding-window request rate limiting."""

from __future__ import annotations

from collections.abc import Iterable

from starlette.datastructures import Headers, MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.errors import build_error_response
from app.core.rate_limit import SlidingWindowRateLimiter
from app.core.security import hash_api_key

DEFAULT_EXEMPT_PATHS = frozenset(
    {
        "/health",
        "/api/v1/health",
        "/docs",
        "/redoc",
        "/openapi.json",
        "/docs/oauth2-redirect",
    }
)


def _client_identifier(scope: Scope) -> str:
    """Derive a privacy-safe rate-limit bucket key from API key hash or client IP."""
    headers = Headers(scope=scope)
    api_key = headers.get("x-api-key")
    if api_key and api_key.strip():
        return f"key:{hash_api_key(api_key.strip())[:16]}"

    forwarded_for = headers.get("x-forwarded-for")
    if forwarded_for:
        first_ip = forwarded_for.split(",", 1)[0].strip()
        if first_ip:
            return f"ip:{first_ip}"

    client = scope.get("client")
    host = client[0] if client else "unknown"
    return f"ip:{host}"


class RateLimitMiddleware:
    """Enforce per-client sliding-window rate limits with standard headers."""

    def __init__(
        self,
        app: ASGIApp,
        limiter: SlidingWindowRateLimiter,
        exempt_paths: Iterable[str] = DEFAULT_EXEMPT_PATHS,
    ) -> None:
        self.app = app
        self.limiter = limiter
        self.exempt_paths = frozenset(exempt_paths)

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        path = scope.get("path", "/")
        method = scope.get("method", "GET")
        if method == "OPTIONS" or path in self.exempt_paths:
            await self.app(scope, receive, send)
            return

        result = await self.limiter.check(_client_identifier(scope))
        rate_headers = {
            "X-RateLimit-Limit": str(result.limit),
            "X-RateLimit-Remaining": str(result.remaining),
            "X-RateLimit-Reset": str(result.reset_seconds),
        }

        if not result.allowed:
            request_id = scope.get("state", {}).get("request_id", "unknown")
            rate_headers["Retry-After"] = str(result.reset_seconds)
            response = build_error_response(
                request_id=request_id,
                status_code=429,
                code="RATE_LIMITED",
                message="Rate limit exceeded. Please retry later.",
                details={
                    "limit_rpm": result.limit,
                    "retry_after_seconds": result.reset_seconds,
                },
                headers=rate_headers,
            )
            await response(scope, receive, send)
            return

        async def send_wrapper(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                for header_name, header_value in rate_headers.items():
                    headers[header_name] = header_value
            await send(message)

        await self.app(scope, receive, send_wrapper)
