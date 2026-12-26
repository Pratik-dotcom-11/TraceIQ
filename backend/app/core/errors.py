"""Standardized API error hierarchy and global FastAPI exception handlers."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.utils.masking import redact_string

logger = logging.getLogger(__name__)


class AppError(Exception):
    """Base domain error serialized using the unified API error envelope."""

    def __init__(
        self,
        code: str,
        message: str,
        status_code: int = 400,
        details: dict[str, Any] | None = None,
        headers: dict[str, str] | None = None,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.details = details or {}
        self.headers = headers or {}


class AuthenticationError(AppError):
    """Raised when authentication credentials are missing or invalid."""

    def __init__(
        self,
        message: str = "Authentication required.",
        code: str = "UNAUTHORIZED",
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(
            code=code,
            message=message,
            status_code=401,
            details=details,
            headers={"WWW-Authenticate": "Bearer"},
        )


class AuthorizationError(AppError):
    """Raised when an authenticated principal lacks permission."""

    def __init__(
        self,
        message: str = "You do not have permission to access this resource.",
        code: str = "FORBIDDEN",
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(code=code, message=message, status_code=403, details=details)


class NotFoundError(AppError):
    """Raised when a requested resource does not exist."""

    def __init__(
        self,
        message: str = "The requested resource was not found.",
        code: str = "NOT_FOUND",
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(code=code, message=message, status_code=404, details=details)


class RateLimitExceededError(AppError):
    """Raised when a client exceeds the configured request rate limit."""

    def __init__(
        self,
        retry_after: int,
        limit: int,
    ) -> None:
        super().__init__(
            code="RATE_LIMITED",
            message="Rate limit exceeded. Please retry later.",
            status_code=429,
            details={"limit_rpm": limit, "retry_after_seconds": retry_after},
            headers={"Retry-After": str(retry_after)},
        )


class RequestTimeoutError(AppError):
    """Raised when a request exceeds the configured timeout budget."""

    def __init__(self, timeout_seconds: float) -> None:
        super().__init__(
            code="REQUEST_TIMEOUT",
            message=f"Request timed out after {timeout_seconds:.1f} seconds.",
            status_code=504,
            details={"timeout_seconds": timeout_seconds},
        )


class ConfigurationError(AppError):
    """Raised when a required runtime configuration or secret is missing/invalid."""

    def __init__(self, message: str = "Service configuration error.") -> None:
        super().__init__(
            code="CONFIGURATION_ERROR",
            message=message,
            status_code=500,
        )


class ExternalServiceError(AppError):
    """Raised when an upstream external dependency fails."""

    def __init__(
        self,
        code: str = "UPSTREAM_ERROR",
        message: str = "An upstream service failed to respond.",
        status_code: int = 502,
        details: dict[str, Any] | None = None,
        headers: dict[str, str] | None = None,
    ) -> None:
        super().__init__(
            code=code,
            message=message,
            status_code=status_code,
            details=details,
            headers=headers,
        )


class ProviderNotConfiguredError(ConfigurationError):
    """Raised when a required external provider API key is missing."""

    def __init__(self, provider: str) -> None:
        super().__init__(
            message=f"{provider.capitalize()} integration is not configured on this server."
        )
        self.code = f"{provider.upper()}_NOT_CONFIGURED"
        self.details = {"provider": provider.lower()}


class ProviderAuthError(ExternalServiceError):
    """Raised when an upstream provider rejects credentials (401/403)."""

    def __init__(self, provider: str, status_code: int = 401) -> None:
        super().__init__(
            code=f"{provider.upper()}_AUTH_ERROR",
            message=f"{provider.capitalize()} rejected the configured API credentials.",
            status_code=502,
            details={"provider": provider.lower(), "upstream_status": status_code},
        )


class ProviderRateLimitError(ExternalServiceError):
    """Raised when an upstream provider returns HTTP 429 after retries."""

    def __init__(self, provider: str, retry_after: int | None = None) -> None:
        headers = {"Retry-After": str(retry_after)} if retry_after is not None else None
        details: dict[str, Any] = {"provider": provider.lower(), "upstream_status": 429}
        if retry_after is not None:
            details["retry_after_seconds"] = retry_after
        super().__init__(
            code=f"{provider.upper()}_RATE_LIMITED",
            message=f"{provider.capitalize()} rate limit exceeded. Please retry shortly.",
            status_code=429,
            details=details,
            headers=headers,
        )


class ProviderTimeoutError(ExternalServiceError):
    """Raised when an upstream provider call times out after retries."""

    def __init__(self, provider: str, timeout_seconds: float) -> None:
        super().__init__(
            code=f"{provider.upper()}_TIMEOUT",
            message=f"{provider.capitalize()} request timed out after {timeout_seconds:.1f}s.",
            status_code=504,
            details={"provider": provider.lower(), "timeout_seconds": timeout_seconds},
        )


class ProviderResponseError(ExternalServiceError):
    """Raised when an upstream provider returns invalid or unparseable output."""

    def __init__(
        self,
        provider: str,
        message: str | None = None,
        upstream_status: int | None = None,
    ) -> None:
        details: dict[str, Any] = {"provider": provider.lower()}
        if upstream_status is not None:
            details["upstream_status"] = upstream_status
        super().__init__(
            code=f"{provider.upper()}_INVALID_RESPONSE",
            message=message or f"{provider.capitalize()} returned an invalid response.",
            status_code=502,
            details=details,
        )


def get_request_id(request: Request) -> str:
    """Return the trace identifier attached to the request state."""
    return getattr(request.state, "request_id", "unknown")


def build_error_response(
    *,
    request_id: str,
    status_code: int,
    code: str,
    message: str,
    details: dict[str, Any] | None = None,
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    """Construct a standardized JSON error envelope response."""
    response_headers = {"X-Request-Id": request_id}
    if headers:
        response_headers.update(headers)
    return JSONResponse(
        status_code=status_code,
        content={
            "error": {
                "code": code,
                "message": redact_string(message),
                "details": details or {},
                "request_id": request_id,
            }
        },
        headers=response_headers,
    )


def _http_code_for_status(status_code: int) -> str:
    mapping = {
        400: "BAD_REQUEST",
        401: "UNAUTHORIZED",
        403: "FORBIDDEN",
        404: "NOT_FOUND",
        405: "METHOD_NOT_ALLOWED",
        408: "REQUEST_TIMEOUT",
        409: "CONFLICT",
        422: "VALIDATION_ERROR",
        429: "RATE_LIMITED",
        503: "SERVICE_UNAVAILABLE",
        504: "GATEWAY_TIMEOUT",
    }
    return mapping.get(status_code, "HTTP_ERROR")


def register_exception_handlers(app: FastAPI) -> None:
    """Attach unified JSON exception handlers to the FastAPI application."""

    @app.exception_handler(AppError)
    async def handle_app_error(request: Request, exc: AppError) -> JSONResponse:
        request_id = get_request_id(request)
        if exc.status_code >= 500:
            logger.error(
                "Application error",
                extra={"code": exc.code, "status_code": exc.status_code},
            )
        return build_error_response(
            request_id=request_id,
            status_code=exc.status_code,
            code=exc.code,
            message=exc.message,
            details=exc.details,
            headers=exc.headers,
        )

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_exception(
        request: Request,
        exc: StarletteHTTPException,
    ) -> JSONResponse:
        request_id = get_request_id(request)
        message = exc.detail if isinstance(exc.detail, str) else "HTTP request failed."
        return build_error_response(
            request_id=request_id,
            status_code=exc.status_code,
            code=_http_code_for_status(exc.status_code),
            message=message,
            headers=dict(exc.headers) if exc.headers else None,
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        request: Request,
        exc: RequestValidationError,
    ) -> JSONResponse:
        # Omit raw `input` values to avoid reflecting sensitive fields back to callers.
        sanitized_issues = [
            {
                "loc": list(issue.get("loc", ())),
                "msg": str(issue.get("msg", "Invalid value.")),
                "type": str(issue.get("type", "value_error")),
            }
            for issue in exc.errors()
        ]
        return build_error_response(
            request_id=get_request_id(request),
            status_code=422,
            code="VALIDATION_ERROR",
            message="Request validation failed.",
            details={"issues": sanitized_issues},
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        request_id = get_request_id(request)
        logger.exception(
            "Unhandled server exception",
            extra={
                "exception_type": type(exc).__name__,
                "path": request.url.path,
                "method": request.method,
            },
        )
        return build_error_response(
            request_id=request_id,
            status_code=500,
            code="INTERNAL_ERROR",
            message="An unexpected internal error occurred.",
        )
