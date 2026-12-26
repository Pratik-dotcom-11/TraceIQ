"""Tests for the official MCP Python SDK server (`find`, `inspect`, `open`) and remote auth."""

from __future__ import annotations

import asyncio
import json
from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock

import httpx
from starlette.applications import Starlette
from starlette.responses import JSONResponse
from starlette.routing import Route
from starlette.testclient import TestClient

from app.core.cache import AsyncTTLCache
from app.core.config import Settings
from app.core.errors import AppError
from app.core.supabase import SupabaseManager
from app.mcp_server.auth import MCPAuthMiddleware
from app.mcp_server.server import build_mcp_server
from app.mcp_server.service_container import TraceIQServiceContainer
from app.repositories.inspect_repository import InspectRepository
from app.repositories.retrieval_log_repository import RetrievalLogRepository
from app.schemas.find import (
    FindMeta,
    FindPagination,
    FindResponse,
    FindResultItem,
    FindScoreBreakdown,
)
from app.schemas.inspect import (
    InspectResponse,
    InspectSnapshotRecord,
    InspectSourceMetadata,
    PageSliceSummary,
    StoredPageSlice,
)
from app.schemas.open import TableSliceResponse
from app.services.http_fetcher import SafeHttpFetcher
from app.services.inspect_service import InspectService
from app.services.open_service import OpenService


def _extract_payload(call_result: object) -> dict:
    """Parse JSON returned by FastMCP `call_tool` across SDK return shapes."""
    if isinstance(call_result, tuple):
        content = call_result[0]
    else:
        content = call_result
    first = content[0]
    return json.loads(first.text)


def _make_container(settings: Settings) -> TraceIQServiceContainer:
    supa = SupabaseManager(settings)
    http_client = httpx.AsyncClient()
    repo = InspectRepository(supa, AsyncTTLCache(ttl_seconds=300))
    log_repo = RetrievalLogRepository(supa)
    fetcher = SafeHttpFetcher(settings, http_client=http_client)
    inspect_svc = InspectService(
        settings=settings,
        fetcher=fetcher,
        repository=repo,
        retrieval_log_repository=log_repo,
    )
    open_svc = OpenService(
        inspect_service=inspect_svc,
        retrieval_log_repository=log_repo,
    )
    find_svc = AsyncMock()
    return TraceIQServiceContainer(
        settings=settings,
        supabase_manager=supa,
        http_client=http_client,
        find_service=find_svc,
        inspect_service=inspect_svc,
        open_service=open_svc,
        retrieval_log_repository=log_repo,
    )


async def test_mcp_lists_all_three_tools_with_descriptions(test_settings: Settings) -> None:
    container = _make_container(test_settings)
    mcp = build_mcp_server(container)
    tools = await mcp.list_tools()
    by_name = {t.name: t for t in tools}

    assert set(by_name.keys()) == {"find", "inspect", "open"}
    for name in ("find", "inspect", "open"):
        assert by_name[name].description and len(by_name[name].description) > 40
    assert set(by_name["find"].inputSchema["properties"].keys()) == {"query", "role", "freshness"}
    assert set(by_name["inspect"].inputSchema["properties"].keys()) == {"url", "query"}
    assert set(by_name["open"].inputSchema["properties"].keys()) == {"url", "slice_id"}
    await container.http_client.aclose()


async def test_mcp_find_tool_success_validation_error_and_timeout(
    test_settings: Settings,
) -> None:
    container = _make_container(test_settings)
    container.find_service.find = AsyncMock(
        return_value=FindResponse(
            request_id="mcp_test_1",
            query="pg17 vacuum",
            normalized_query="pg17 vacuum",
            role="coding_agent",
            freshness="all",
            intent_summary="Find PostgreSQL 17 vacuum documentation.",
            results=[
                FindResultItem(
                    title="PostgreSQL 17 Release Notes",
                    url="https://www.postgresql.org/docs/17/release-17.html",
                    publication_date="2024-09-26T00:00:00Z",
                    date_status="verified",
                    trust_score=0.95,
                    relevance_score=0.93,
                    why_it_fits="Official documentation.",
                    source_type="docs",
                    score_breakdown=FindScoreBreakdown(
                        semantic_relevance=0.9,
                        query_coverage=0.9,
                        source_quality=0.95,
                        freshness=0.7,
                        date_verification=0.9,
                        composite_score=0.91,
                    ),
                )
            ],
            pagination=FindPagination(
                page=1,
                page_size=10,
                total_results=1,
                total_pages=1,
                has_next=False,
                has_prev=False,
            ),
            meta=FindMeta(execution_time_ms=120.5),
        )
    )
    mcp = build_mcp_server(container, timeout_seconds=0.1)

    ok_res = _extract_payload(
        await mcp.call_tool(
            "find",
            {"query": "pg17 vacuum", "role": "coding_agent", "freshness": "all"},
        )
    )
    assert ok_res["ok"] is True
    assert ok_res["tool"] == "find"
    assert ok_res["results"][0]["url"] == "https://www.postgresql.org/docs/17/release-17.html"

    # Validation error (query too short)
    bad_res = _extract_payload(await mcp.call_tool("find", {"query": "x"}))
    assert bad_res["ok"] is False
    assert bad_res["error"]["code"] == "VALIDATION_ERROR"

    # Upstream AppError mapped cleanly
    container.find_service.find = AsyncMock(
        side_effect=AppError(code="TAVILY_NOT_CONFIGURED", message="Missing key", status_code=500)
    )
    err_res = _extract_payload(await mcp.call_tool("find", {"query": "pg17 vacuum"}))
    assert err_res["ok"] is False
    assert err_res["error"]["code"] == "TAVILY_NOT_CONFIGURED"

    # Timeout handling
    async def _slow(*_args, **_kwargs):
        await asyncio.sleep(0.5)

    container.find_service.find = _slow
    timeout_res = _extract_payload(await mcp.call_tool("find", {"query": "pg17 vacuum"}))
    assert timeout_res["ok"] is False
    assert timeout_res["error"]["code"] == "TOOL_TIMEOUT"

    await container.http_client.aclose()


async def test_mcp_inspect_tool_independent(test_settings: Settings) -> None:
    container = _make_container(test_settings)
    now = datetime.now(UTC)
    container.inspect_service = AsyncMock()
    container.inspect_service.inspect = AsyncMock(
        return_value=InspectResponse(
            request_id="req_insp_mcp",
            snapshot_id="snap-123",
            page_title="Benchmark Report",
            extraction_status="extracted",
            metadata=InspectSourceMetadata(
                url="https://example.com/report",
                canonical_url="https://example.com/report",
                domain="example.com",
                content_hash="a" * 64,
                extracted_at=now.isoformat(),
                expires_at=(now + timedelta(hours=1)).isoformat(),
            ),
            slices=[
                PageSliceSummary(
                    slice_id="table_001",
                    heading="Latency Table",
                    type="table",
                    position=0,
                    short_description="Columns: Region, p95",
                    relevance_score=0.92,
                    extraction_status="extracted",
                )
            ],
            execution_time_ms=85.0,
        )
    )
    mcp = build_mcp_server(container)

    ok_res = _extract_payload(
        await mcp.call_tool(
            "inspect",
            {"url": "https://example.com/report", "query": "latency"},
        )
    )
    assert ok_res["ok"] is True
    assert ok_res["snapshot_id"] == "snap-123"
    assert ok_res["slices"][0]["slice_id"] == "table_001"

    bad_url = _extract_payload(await mcp.call_tool("inspect", {"url": "short"}))
    assert bad_url["ok"] is False
    assert bad_url["error"]["code"] == "VALIDATION_ERROR"

    await container.http_client.aclose()


async def test_mcp_open_tool_independent_and_preserves_attribution(
    test_settings: Settings,
) -> None:
    container = _make_container(test_settings)
    now = datetime.now(UTC)

    # Seed shared inspect cache directly so real OpenService logic executes!
    await container.inspect_service._repo._cache.set(
        "https://example.com/report",
        InspectSnapshotRecord(
            snapshot_id="snap-open-1",
            url="https://example.com/report",
            canonical_url="https://example.com/report",
            page_title="Report",
            extraction_status="extracted",
            metadata=InspectSourceMetadata(
                url="https://example.com/report",
                canonical_url="https://example.com/report",
                domain="example.com",
                content_hash="b" * 64,
                extracted_at=now.isoformat(),
                expires_at=(now + timedelta(hours=1)).isoformat(),
            ),
            slices=[
                StoredPageSlice(
                    slice_id="table_001",
                    heading="Pricing Table",
                    type="table",
                    position=0,
                    short_description="Plan prices",
                    relevance_score=0.9,
                    extraction_status="extracted",
                    content={"headers": ["Plan", "USD"], "rows": [["Pro", "$20"]]},
                )
            ],
        ),
    )

    mcp = build_mcp_server(container)
    ok_res = _extract_payload(
        await mcp.call_tool(
            "open",
            {"url": "https://example.com/report", "slice_id": "table_001"},
        )
    )
    assert ok_res["ok"] is True
    parsed = TableSliceResponse.model_validate(
        {k: v for k, v in ok_res.items() if k not in {"ok", "tool"}}
    )
    assert parsed.columns == ["Plan", "USD"]
    assert parsed.rows == [["Pro", "$20"]]
    assert parsed.source_url == "https://example.com/report"
    assert parsed.snapshot_id == "snap-open-1"
    assert parsed.content_hash == "b" * 64

    bad_slice = _extract_payload(
        await mcp.call_tool("open", {"url": "https://example.com/report", "slice_id": "../bad"})
    )
    assert bad_slice["ok"] is False
    assert bad_slice["error"]["code"] == "VALIDATION_ERROR"

    missing = _extract_payload(
        await mcp.call_tool("open", {"url": "https://example.com/report", "slice_id": "table_999"})
    )
    assert missing["ok"] is False
    assert missing["error"]["code"] == "SLICE_NOT_FOUND"

    await container.http_client.aclose()


def test_remote_mcp_auth_middleware(make_jwt) -> None:
    async def _echo(_request):
        return JSONResponse({"ok": True})

    # 1. Fail closed when neither MCP_AUTH_TOKEN nor SUPABASE_JWT_SECRET is set
    unconfigured = Settings(_env_file=None, app_env="test", supabase_jwt_secret=None)
    app_closed = Starlette(routes=[Route("/mcp", _echo)])
    app_closed.add_middleware(MCPAuthMiddleware, settings=unconfigured)
    c_closed = TestClient(app_closed)
    assert c_closed.get("/health").status_code == 200
    assert c_closed.get("/mcp").status_code == 401
    assert c_closed.get("/mcp").json()["error"]["code"] == "MCP_AUTH_NOT_CONFIGURED"

    # 2. Accepts valid static MCP_AUTH_TOKEN and valid Supabase JWT, rejects bad/expired tokens
    secret = "test-jwt-secret-key-at-least-32-chars-long"
    configured = Settings(
        _env_file=None,
        app_env="test",
        mcp_auth_token="static-mcp-secret-token-xyz",
        supabase_jwt_secret=secret,
    )
    app_auth = Starlette(routes=[Route("/mcp", _echo)])
    app_auth.add_middleware(MCPAuthMiddleware, settings=configured)
    client = TestClient(app_auth)

    assert client.get("/mcp").status_code == 401
    assert (
        client.get("/mcp", headers={"Authorization": "Bearer wrong-token"}).status_code == 401
    )
    assert (
        client.get(
            "/mcp", headers={"Authorization": "Bearer static-mcp-secret-token-xyz"}
        ).status_code
        == 200
    )

    valid_jwt = make_jwt(sub="user-mcp-1", secret=secret)
    expired_jwt = make_jwt(
        sub="user-mcp-1",
        secret=secret,
        expires_delta=timedelta(seconds=-10),
    )
    assert client.get("/mcp", headers={"Authorization": f"Bearer {valid_jwt}"}).status_code == 200
    exp_resp = client.get("/mcp", headers={"Authorization": f"Bearer {expired_jwt}"})
    assert exp_resp.status_code == 401
    assert exp_resp.json()["error"]["code"] == "TOKEN_EXPIRED"
