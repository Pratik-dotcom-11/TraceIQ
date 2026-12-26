"""ASGI middleware enforcing a strict inbound HTTP request body size limit."""

from __future__ import annotations

import uuid

from starlette.datastructures import Headers
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.errors import build_error_response


class RequestSizeLimitMiddleware:
    """Rejects requests whose declared or streamed body exceeds `max_bytes`."""

    def __init__(self, app: ASGIApp, *, max_bytes: int = 1_048_576) -> None:
        self.app = app
        self.max_bytes = max(1, max_bytes)

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        headers = Headers(scope=scope)
        content_length = headers.get("content-length")
        if content_length and content_length.isdigit() and int(content_length) > self.max_bytes:
            request_id = headers.get("x-request-id") or f"req_{uuid.uuid4().hex[:16]}"
            response = build_error_response(
                request_id=request_id,
                status_code=413,
                code="PAYLOAD_TOO_LARGE",
                message=f"Request body exceeds maximum allowed size of {self.max_bytes} bytes.",
                details={"max_bytes": self.max_bytes},
            )
            await response(scope, receive, send)
            return

        total_received = 0
        too_large = False

        async def limited_receive() -> Message:
            nonlocal total_received, too_large
            message = await receive()
            if message["type"] == "http.request":
                body = message.get("body", b"")
                total_received += len(body)
                if total_received > self.max_bytes:
                    too_large = True
                    return {"type": "http.request", "body": b"", "more_body": False}
            return message

        response_started = False

        async def guarded_send(message: Message) -> None:
            nonlocal response_started
            if too_large:
                if not response_started:
                    response_started = True
                    request_id = headers.get("x-request-id") or f"req_{uuid.uuid4().hex[:16]}"
                    err = build_error_response(
                        request_id=request_id,
                        status_code=413,
                        code="PAYLOAD_TOO_LARGE",
                        message=(
                            f"Request body exceeds maximum allowed size of {self.max_bytes} bytes."
                        ),
                        details={"max_bytes": self.max_bytes},
                    )
                    await err(scope, receive, send)
                return
            if message["type"] == "http.response.start":
                response_started = True
            await send(message)

        await self.app(scope, limited_receive, guarded_send)
