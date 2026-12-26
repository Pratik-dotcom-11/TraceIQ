"""ASGI middleware for request ID propagation and structured access logging."""

from __future__ import annotations

import logging
import re
import uuid

from starlette.datastructures import Headers, MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.logging import request_id_var
from app.utils.time import elapsed_ms, monotonic_seconds

logger = logging.getLogger("app.access")

_SAFE_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9._\-]{1,128}$")


def _resolve_request_id(raw_value: str | None) -> str:
    if raw_value:
        candidate = raw_value.strip()
        if _SAFE_REQUEST_ID_RE.match(candidate):
            return candidate
    return f"req_{uuid.uuid4().hex[:16]}"


class RequestIdMiddleware:
    """Attach a correlation ID to every HTTP request and log structured completion."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        headers = Headers(scope=scope)
        request_id = _resolve_request_id(headers.get("x-request-id"))

        state = scope.setdefault("state", {})
        state["request_id"] = request_id
        token = request_id_var.set(request_id)

        started_at = monotonic_seconds()
        status_code = 500
        method = scope.get("method", "UNKNOWN")
        path = scope.get("path", "/")

        async def send_wrapper(message: Message) -> None:
            nonlocal status_code
            if message["type"] == "http.response.start":
                status_code = int(message.get("status", 500))
                response_headers = MutableHeaders(scope=message)
                response_headers["X-Request-Id"] = request_id
            await send(message)

        try:
            await self.app(scope, receive, send_wrapper)
        finally:
            logger.info(
                "HTTP request completed",
                extra={
                    "method": method,
                    "path": path,
                    "status_code": status_code,
                    "duration_ms": elapsed_ms(started_at),
                },
            )
            request_id_var.reset(token)
