"""ASGI middleware enforcing per-request execution timeouts."""

from __future__ import annotations

import asyncio
import logging

from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.errors import build_error_response

logger = logging.getLogger(__name__)


class TimeoutMiddleware:
    """Abort HTTP requests that exceed the configured timeout budget with 504."""

    def __init__(self, app: ASGIApp, timeout_seconds: float) -> None:
        self.app = app
        self.timeout_seconds = timeout_seconds

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        response_started = False

        async def send_wrapper(message: Message) -> None:
            nonlocal response_started
            if message["type"] == "http.response.start":
                response_started = True
            await send(message)

        try:
            await asyncio.wait_for(
                self.app(scope, receive, send_wrapper),
                timeout=self.timeout_seconds,
            )
        except TimeoutError:
            request_id = scope.get("state", {}).get("request_id", "unknown")
            logger.warning(
                "HTTP request timed out",
                extra={
                    "path": scope.get("path", "/"),
                    "method": scope.get("method", "UNKNOWN"),
                    "timeout_seconds": self.timeout_seconds,
                },
            )
            if not response_started:
                response = build_error_response(
                    request_id=request_id,
                    status_code=504,
                    code="REQUEST_TIMEOUT",
                    message=f"Request timed out after {self.timeout_seconds:.1f} seconds.",
                    details={"timeout_seconds": self.timeout_seconds},
                )
                await response(scope, receive, send)
