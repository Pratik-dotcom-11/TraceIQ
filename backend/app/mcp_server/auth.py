"""Bearer token and Supabase JWT authentication middleware for remote MCP transports."""

from __future__ import annotations

from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from app.core.config import Settings
from app.core.errors import AuthenticationError
from app.core.security import (
    constant_time_compare,
    extract_bearer_token,
    verify_supabase_jwt,
)


def authenticate_remote_header(authorization: str | None, settings: Settings) -> str | None:
    """Validate remote MCP Authorization header.

    Accepts either:
    1. Configured `MCP_AUTH_TOKEN` (constant-time compare), returning `None` user_id.
    2. Valid non-expired Supabase Auth JWT, returning the verified `user_id`.
    Fails closed when neither auth mechanism is configured.
    """
    static_token = settings.mcp_auth_token_value
    jwt_configured = settings.supabase_auth_configured

    if not static_token and not jwt_configured:
        raise AuthenticationError(
            code="MCP_AUTH_NOT_CONFIGURED",
            message=(
                "Remote MCP server requires MCP_AUTH_TOKEN or SUPABASE_JWT_SECRET "
                "to be configured."
            ),
        )

    bearer = extract_bearer_token(authorization)
    if not bearer:
        raise AuthenticationError(
            code="UNAUTHORIZED",
            message="Missing Authorization: Bearer token for remote MCP connection.",
        )

    if static_token and constant_time_compare(bearer, static_token):
        return None

    if jwt_configured:
        principal = verify_supabase_jwt(bearer, settings)
        return principal.user_id

    raise AuthenticationError(
        code="INVALID_TOKEN",
        message="Invalid remote MCP bearer token.",
    )


class MCPAuthMiddleware(BaseHTTPMiddleware):
    """Protects remote HTTP/SSE MCP endpoints while keeping `/health` public."""

    def __init__(self, app, *, settings: Settings) -> None:
        super().__init__(app)
        self._settings = settings

    async def dispatch(
        self,
        request: Request,
        call_next: RequestResponseEndpoint,
    ) -> Response:
        if request.url.path == "/health":
            return JSONResponse(
                {
                    "status": "ok",
                    "service": "TraceIQ MCP Server",
                    "auth_configured": bool(
                        self._settings.mcp_auth_token_value
                        or self._settings.supabase_auth_configured
                    ),
                }
            )

        try:
            user_id = authenticate_remote_header(
                request.headers.get("authorization"),
                self._settings,
            )
            request.state.mcp_user_id = user_id
        except AuthenticationError as exc:
            return JSONResponse(
                status_code=exc.status_code,
                content={
                    "error": {
                        "code": exc.code,
                        "message": exc.message,
                    }
                },
                headers={"WWW-Authenticate": "Bearer"},
            )

        return await call_next(request)
