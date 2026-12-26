"""Official MCP Python SDK server for TraceIQ (`find`, `inspect`, `open`).

Run locally via stdio:
    python -m app.mcp_server.server --transport stdio

Run remotely via Streamable HTTP (requires MCP_AUTH_TOKEN or SUPABASE_JWT_SECRET):
    python -m app.mcp_server.server --transport streamable-http --host 127.0.0.1 --port 8001
"""

from __future__ import annotations

import argparse
import asyncio
import logging
import uuid
from typing import Any, Literal

import uvicorn
from mcp.server.fastmcp import FastMCP
from pydantic import ValidationError
from starlette.applications import Starlette

from app.core.config import Settings, get_settings
from app.core.errors import AppError
from app.core.logging import configure_logging
from app.mcp_server.auth import MCPAuthMiddleware
from app.mcp_server.service_container import (
    TraceIQServiceContainer,
    create_service_container,
)
from app.schemas.find import FindFreshness, FindRequest, FindRole
from app.schemas.inspect import InspectRequest
from app.schemas.open import OpenRequest
from app.utils.time import elapsed_ms, monotonic_seconds

logger = logging.getLogger(__name__)


def _error_envelope(
    *,
    tool: str,
    code: str,
    message: str,
    request_id: str,
    duration_ms: float,
    details: dict[str, Any] | None = None,
) -> dict[str, Any]:
    return {
        "ok": False,
        "tool": tool,
        "request_id": request_id,
        "execution_time_ms": duration_ms,
        "error": {
            "code": code,
            "message": message,
            "details": details or {},
        },
    }


def _log_tool_usage(
    *,
    tool: str,
    status: str,
    request_id: str,
    duration_ms: float,
    target: str | None = None,
    slice_id: str | None = None,
) -> None:
    logger.info(
        "MCP tool executed",
        extra={
            "mcp_tool": tool,
            "status": status,
            "request_id": request_id,
            "duration_ms": duration_ms,
            "target": target,
            "slice_id": slice_id,
        },
    )


def build_mcp_server(
    container: TraceIQServiceContainer,
    *,
    timeout_seconds: float | None = None,
) -> FastMCP:
    """Create a FastMCP instance exposing TraceIQ `find`, `inspect`, and `open` tools."""
    effective_timeout = (
        timeout_seconds
        if timeout_seconds is not None
        else container.settings.mcp_tool_timeout_seconds
    )

    mcp = FastMCP(
        name="traceiq-agent-search",
        instructions=(
            "TraceIQ progressive-disclosure web retrieval tools for AI agents. "
            "Follow the three-step workflow: "
            "1) call `find` to discover and rank trustworthy URLs, "
            "2) call `inspect` on a chosen URL to list addressable sections, tables, and charts, "
            "3) call `open` with a specific `slice_id` to retrieve only the verified evidence."
        ),
    )

    @mcp.tool(
        name="find",
        description=(
            "Stage 1 (FIND): Search the live web for trustworthy sources matching a query, "
            "role, and freshness window. Uses TraceIQ's existing FindService (Gemini query "
            "understanding + Tavily discovery + transparent credibility/relevance ranking). "
            "Returns ranked candidate URLs with trust_score, relevance_score, publication_date, "
            "date_status, why_it_fits explanation, and score_breakdown. "
            "Does NOT return full webpage bodies."
        ),
    )
    async def find_tool(
        query: str,
        role: FindRole = "general_agent",
        freshness: FindFreshness = "all",
    ) -> dict[str, Any]:
        request_id = f"mcp_find_{uuid.uuid4().hex[:12]}"
        started_at = monotonic_seconds()
        try:
            validated = FindRequest(query=query, role=role, freshness=freshness)
        except ValidationError as exc:
            duration = elapsed_ms(started_at)
            _log_tool_usage(
                tool="find",
                status="validation_error",
                request_id=request_id,
                duration_ms=duration,
            )
            return _error_envelope(
                tool="find",
                code="VALIDATION_ERROR",
                message="Invalid input parameters for `find`.",
                request_id=request_id,
                duration_ms=duration,
                details={"issues": [e["msg"] for e in exc.errors()]},
            )

        try:
            result = await asyncio.wait_for(
                container.find_service.find(validated, request_id=request_id),
                timeout=effective_timeout,
            )
            duration = elapsed_ms(started_at)
            _log_tool_usage(
                tool="find",
                status="ok",
                request_id=request_id,
                duration_ms=duration,
                target=validated.query[:120],
            )
            return {"ok": True, "tool": "find", **result.model_dump()}
        except TimeoutError:
            duration = elapsed_ms(started_at)
            _log_tool_usage(
                tool="find",
                status="timeout",
                request_id=request_id,
                duration_ms=duration,
            )
            return _error_envelope(
                tool="find",
                code="TOOL_TIMEOUT",
                message=f"`find` timed out after {effective_timeout:.1f}s.",
                request_id=request_id,
                duration_ms=duration,
            )
        except AppError as exc:
            duration = elapsed_ms(started_at)
            _log_tool_usage(
                tool="find",
                status="error",
                request_id=request_id,
                duration_ms=duration,
            )
            return _error_envelope(
                tool="find",
                code=exc.code,
                message=exc.message,
                request_id=request_id,
                duration_ms=duration,
                details=exc.details,
            )

    @mcp.tool(
        name="inspect",
        description=(
            "Stage 2 (INSPECT): Safely fetch and parse an HTML webpage (SSRF-hardened, "
            "robots.txt-respecting, size/time capped) using TraceIQ's existing InspectService. "
            "Returns page title, canonical URL, content_hash, snapshot_id, heading hierarchy, "
            "honest warnings (paywall, missing dates, JS-only SPA, unavailable charts), and "
            "lightweight addressable slice summaries (`section_001`, `table_001`, `chart_001`). "
            "Does NOT dump full page HTML."
        ),
    )
    async def inspect_tool(
        url: str,
        query: str | None = None,
    ) -> dict[str, Any]:
        request_id = f"mcp_insp_{uuid.uuid4().hex[:12]}"
        started_at = monotonic_seconds()
        try:
            validated = InspectRequest(url=url, query=query)
        except ValidationError as exc:
            duration = elapsed_ms(started_at)
            _log_tool_usage(
                tool="inspect",
                status="validation_error",
                request_id=request_id,
                duration_ms=duration,
                target=url,
            )
            return _error_envelope(
                tool="inspect",
                code="VALIDATION_ERROR",
                message="Invalid input parameters for `inspect`.",
                request_id=request_id,
                duration_ms=duration,
                details={"issues": [e["msg"] for e in exc.errors()]},
            )

        try:
            result = await asyncio.wait_for(
                container.inspect_service.inspect(validated, request_id=request_id),
                timeout=effective_timeout,
            )
            duration = elapsed_ms(started_at)
            _log_tool_usage(
                tool="inspect",
                status="ok",
                request_id=request_id,
                duration_ms=duration,
                target=result.metadata.url,
            )
            return {"ok": True, "tool": "inspect", **result.model_dump()}
        except TimeoutError:
            duration = elapsed_ms(started_at)
            _log_tool_usage(
                tool="inspect",
                status="timeout",
                request_id=request_id,
                duration_ms=duration,
                target=validated.url,
            )
            return _error_envelope(
                tool="inspect",
                code="TOOL_TIMEOUT",
                message=f"`inspect` timed out after {effective_timeout:.1f}s.",
                request_id=request_id,
                duration_ms=duration,
            )
        except AppError as exc:
            duration = elapsed_ms(started_at)
            _log_tool_usage(
                tool="inspect",
                status="error",
                request_id=request_id,
                duration_ms=duration,
                target=validated.url,
            )
            return _error_envelope(
                tool="inspect",
                code=exc.code,
                message=exc.message,
                request_id=request_id,
                duration_ms=duration,
                details=exc.details,
            )

    @mcp.tool(
        name="open",
        description=(
            "Stage 3 (OPEN): Retrieve ONLY the requested exact section, table, or chart slice "
            "from an existing INSPECT snapshot using TraceIQ's existing OpenService. "
            "Preserves table headers, chart labels/datasets/units, source_url, content_hash, "
            "snapshot_id, and retrieval_timestamp. Distinguishes `empty` from `unavailable` "
            "data honestly and rejects expired snapshots or invalid slice IDs."
        ),
    )
    async def open_tool(
        url: str,
        slice_id: str,
    ) -> dict[str, Any]:
        request_id = f"mcp_open_{uuid.uuid4().hex[:12]}"
        started_at = monotonic_seconds()
        try:
            validated = OpenRequest(url=url, slice_id=slice_id)
        except ValidationError as exc:
            duration = elapsed_ms(started_at)
            _log_tool_usage(
                tool="open",
                status="validation_error",
                request_id=request_id,
                duration_ms=duration,
                target=url,
                slice_id=slice_id,
            )
            return _error_envelope(
                tool="open",
                code="VALIDATION_ERROR",
                message="Invalid input parameters for `open`.",
                request_id=request_id,
                duration_ms=duration,
                details={"issues": [e["msg"] for e in exc.errors()]},
            )

        try:
            result = await asyncio.wait_for(
                container.open_service.open_slice(validated, request_id=request_id),
                timeout=effective_timeout,
            )
            duration = elapsed_ms(started_at)
            _log_tool_usage(
                tool="open",
                status="ok",
                request_id=request_id,
                duration_ms=duration,
                target=result.source_url,
                slice_id=result.slice_id,
            )
            return {"ok": True, "tool": "open", **result.model_dump()}
        except TimeoutError:
            duration = elapsed_ms(started_at)
            _log_tool_usage(
                tool="open",
                status="timeout",
                request_id=request_id,
                duration_ms=duration,
                target=validated.url,
                slice_id=validated.slice_id,
            )
            return _error_envelope(
                tool="open",
                code="TOOL_TIMEOUT",
                message=f"`open` timed out after {effective_timeout:.1f}s.",
                request_id=request_id,
                duration_ms=duration,
            )
        except AppError as exc:
            duration = elapsed_ms(started_at)
            _log_tool_usage(
                tool="open",
                status="error",
                request_id=request_id,
                duration_ms=duration,
                target=validated.url,
                slice_id=validated.slice_id,
            )
            return _error_envelope(
                tool="open",
                code=exc.code,
                message=exc.message,
                request_id=request_id,
                duration_ms=duration,
                details=exc.details,
            )

    return mcp


def build_remote_asgi_app(
    container: TraceIQServiceContainer,
    *,
    transport: Literal["streamable-http", "sse"] = "streamable-http",
    settings: Settings | None = None,
) -> Starlette:
    """Wrap the MCP HTTP/SSE ASGI app with bearer/JWT authentication middleware."""
    active_settings = settings or container.settings
    mcp = build_mcp_server(container)
    asgi_app = mcp.streamable_http_app() if transport == "streamable-http" else mcp.sse_app()
    asgi_app.add_middleware(MCPAuthMiddleware, settings=active_settings)
    return asgi_app


async def _run_stdio(settings: Settings) -> None:
    container = create_service_container(settings)
    await container.initialize()
    try:
        mcp = build_mcp_server(container)
        await mcp.run_stdio_async()
    finally:
        await container.close()


async def _run_remote(
    settings: Settings,
    *,
    transport: Literal["streamable-http", "sse"],
    host: str,
    port: int,
) -> None:
    container = create_service_container(settings)
    await container.initialize()
    try:
        app = build_remote_asgi_app(container, transport=transport, settings=settings)
        config = uvicorn.Config(app, host=host, port=port, log_level=settings.log_level.lower())
        server = uvicorn.Server(config)
        await server.serve()
    finally:
        await container.close()


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the TraceIQ MCP Server.")
    parser.add_argument(
        "--transport",
        choices=("stdio", "streamable-http", "sse"),
        default="stdio",
        help="MCP transport protocol (default: stdio).",
    )
    parser.add_argument("--host", default=None, help="Bind host for remote HTTP/SSE transport.")
    parser.add_argument("--port", type=int, default=None, help="Bind port for remote transport.")
    args = parser.parse_args()

    settings = get_settings()
    configure_logging(settings.log_level)

    if args.transport == "stdio":
        asyncio.run(_run_stdio(settings))
    else:
        asyncio.run(
            _run_remote(
                settings,
                transport=args.transport,
                host=args.host or settings.mcp_host,
                port=args.port or settings.mcp_port,
            )
        )


if __name__ == "__main__":
    main()
