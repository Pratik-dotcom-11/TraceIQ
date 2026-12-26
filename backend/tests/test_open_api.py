"""Unit and integration tests for POST /api/v1/open connected to INSPECT."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
import respx
from httpx import ASGITransport, AsyncClient

from app.api.deps import get_http_fetcher, get_open_service
from app.core.cache import AsyncTTLCache
from app.core.config import Settings
from app.core.supabase import SupabaseManager
from app.main import create_app
from app.repositories.inspect_repository import InspectRepository
from app.repositories.retrieval_log_repository import RetrievalLogRepository
from app.schemas.inspect import (
    InspectSnapshotRecord,
    InspectSourceMetadata,
    StoredPageSlice,
)
from app.services.http_fetcher import SafeHttpFetcher
from app.services.inspect_service import InspectService
from app.services.open_service import OpenService

_FULL_REPORT_HTML = """<!DOCTYPE html>
<html lang="en">
<head>
  <title>2026 Cloud Cost Benchmark</title>
  <meta property="article:published_time" content="2026-12-01T12:00:00Z" />
  <script type="application/json" data-chart="true">
    {
      "chart_type": "bar",
      "title": "Latency by Region",
      "unit": "ms",
      "labels": ["us-east", "eu-central", "ap-south"],
      "datasets": [
        {
          "label": "p95 Latency",
          "data": [42, 68, 95],
          "unit": "ms"
        }
      ]
    }
  </script>
  <script type="application/json" data-chart="true">
    {
      "chart_type": "line",
      "title": "Empty Series Placeholder",
      "labels": [],
      "datasets": []
    }
  </script>
</head>
<body>
  <main>
    <h1>Executive Summary</h1>
    <p>Total spend declined 18% year-over-year after right-sizing compute clusters.</p>
    <table>
      <caption>Quarterly Spend</caption>
      <thead><tr><th>Quarter</th><th>Cost (USD)</th></tr></thead>
      <tbody>
        <tr><td>Q1 2026</td><td>$120,000</td></tr>
        <tr><td>Q2 2026</td><td>$98,400</td></tr>
      </tbody>
    </table>
    <table>
      <caption>Upcoming Forecasts</caption>
      <thead><tr><th>Quarter</th><th>Forecast (USD)</th></tr></thead>
      <tbody></tbody>
    </table>
    <canvas id="liveSpendChart" aria-label="Live Spend Canvas Chart"></canvas>
  </main>
</body>
</html>
"""

_CHANGED_REPORT_HTML = _FULL_REPORT_HTML.replace("18%", "31%").replace("$98,400", "$82,100")


async def _public_dns(_host: str) -> list[str]:
    return ["93.184.216.34"]


def _build_app(settings: Settings):
    app = create_app(settings_override=settings)
    app.dependency_overrides[get_http_fetcher] = lambda: SafeHttpFetcher(
        settings, dns_resolver=_public_dns
    )
    return app


@respx.mock
async def test_open_retrieves_section_table_chart_and_honest_unavailable(
    test_settings: Settings,
) -> None:
    respx.get("https://example.com/robots.txt").mock(return_value=httpx.Response(404))
    respx.get("https://example.com/report").mock(
        return_value=httpx.Response(
            200,
            headers={"Content-Type": "text/html; charset=utf-8"},
            text=_FULL_REPORT_HTML,
        )
    )

    app = _build_app(test_settings)
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        inspect_resp = await client.post(
            "/api/v1/inspect",
            json={"url": "https://example.com/report", "query": "cost latency"},
        )
        assert inspect_resp.status_code == 200
        inspect_body = inspect_resp.json()
        content_hash = inspect_body["metadata"]["content_hash"]

        # 1. Valid section (must NOT return the entire webpage)
        sec = await client.post(
            "/api/v1/open",
            json={"url": "https://example.com/report", "slice_id": "section_001"},
        )
        assert sec.status_code == 200
        sec_body = sec.json()
        assert sec_body["type"] == "section"
        assert sec_body["slice_id"] == "section_001"
        assert sec_body["heading"] == "Executive Summary"
        assert "18% year-over-year" in sec_body["text"]
        assert sec_body["data_status"] == "available"
        assert sec_body["source_url"] == "https://example.com/report"
        assert sec_body["retrieval_timestamp"]
        assert sec_body["content_hash"] == content_hash
        assert sec_body["execution_time_ms"] >= 0
        assert "<!DOCTYPE html>" not in sec.text
        assert "Quarterly Spend" not in sec.text

        # 2. Valid table (preserves headers & rows)
        tbl = await client.post(
            "/api/v1/open",
            json={"url": "https://example.com/report", "slice_id": "table_001"},
        )
        assert tbl.status_code == 200
        tbl_body = tbl.json()
        assert tbl_body["type"] == "table"
        assert tbl_body["slice_id"] == "table_001"
        assert tbl_body["heading"] == "Quarterly Spend"
        assert tbl_body["columns"] == ["Quarter", "Cost (USD)"]
        assert tbl_body["rows"] == [["Q1 2026", "$120,000"], ["Q2 2026", "$98,400"]]
        assert tbl_body["data_status"] == "available"
        assert tbl_body["source_url"] == "https://example.com/report"
        assert tbl_body["retrieval_timestamp"]

        # 3. Header-only empty table -> data_status == "empty" (NOT "unavailable")
        empty_tbl = await client.post(
            "/api/v1/open",
            json={"url": "https://example.com/report", "slice_id": "table_002"},
        )
        assert empty_tbl.status_code == 200
        empty_tbl_body = empty_tbl.json()
        assert empty_tbl_body["data_status"] == "empty"
        assert empty_tbl_body["columns"] == ["Quarter", "Forecast (USD)"]
        assert empty_tbl_body["rows"] == []
        assert empty_tbl_body["unavailable_reason"] is None

        # 4. Embedded JSON chart -> preserves chart_type, labels, datasets, and units
        chart = await client.post(
            "/api/v1/open",
            json={"url": "https://example.com/report", "slice_id": "chart_001"},
        )
        assert chart.status_code == 200
        chart_body = chart.json()
        assert chart_body["type"] == "chart"
        assert chart_body["slice_id"] == "chart_001"
        assert chart_body["heading"] == "Latency by Region"
        assert chart_body["chart_type"] == "bar"
        assert chart_body["labels"] == ["us-east", "eu-central", "ap-south"]
        assert chart_body["unit"] == "ms"
        assert chart_body["datasets"] == [
            {"label": "p95 Latency", "data": [42, 68, 95], "unit": "ms", "metadata": {}}
        ]
        assert chart_body["data_status"] == "available"
        assert chart_body["source_url"] == "https://example.com/report"
        assert chart_body["retrieval_timestamp"]

        # 5. Embedded empty chart -> data_status == "empty" (distinguished from unavailable!)
        empty_chart = await client.post(
            "/api/v1/open",
            json={"url": "https://example.com/report", "slice_id": "chart_002"},
        )
        assert empty_chart.status_code == 200
        empty_chart_body = empty_chart.json()
        assert empty_chart_body["data_status"] == "empty"
        assert empty_chart_body["labels"] == []
        assert empty_chart_body["datasets"] == []

        # 6. Canvas chart without static data -> data_status == "unavailable" (NEVER fabricated!)
        unavail_chart = await client.post(
            "/api/v1/open",
            json={"url": "https://example.com/report", "slice_id": "chart_003"},
        )
        assert unavail_chart.status_code == 200
        unavail_body = unavail_chart.json()
        assert unavail_body["type"] == "chart"
        assert unavail_body["data_status"] == "unavailable"
        assert unavail_body["extraction_status"] == "unavailable"
        assert unavail_body["labels"] is None
        assert unavail_body["datasets"] is None
        assert unavail_body["unavailable_reason"] == "client_side_canvas_without_embedded_data"


async def test_open_rejects_invalid_slice_id_and_url(test_settings: Settings) -> None:
    app = _build_app(test_settings)
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        for bad_slice_id in ("../etc/passwd", "BAD-ID!", "table_001; DROP TABLE", "a"):
            resp = await client.post(
                "/api/v1/open",
                json={"url": "https://example.com/report", "slice_id": bad_slice_id},
            )
            assert resp.status_code == 422
            assert resp.json()["error"]["code"] == "VALIDATION_ERROR"

        bad_url = await client.post(
            "/api/v1/open",
            json={"url": "file:///etc/passwd", "slice_id": "section_001"},
        )
        assert bad_url.status_code == 422
        assert bad_url.json()["error"]["code"] == "VALIDATION_ERROR"


@respx.mock
async def test_open_missing_snapshot_and_unknown_slice_id(test_settings: Settings) -> None:
    respx.get("https://example.com/robots.txt").mock(return_value=httpx.Response(404))
    respx.get("https://example.com/report").mock(
        return_value=httpx.Response(
            200,
            headers={"Content-Type": "text/html"},
            text=_FULL_REPORT_HTML,
        )
    )
    app = _build_app(test_settings)
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        # Before INSPECT -> SNAPSHOT_NOT_FOUND
        missing_snap = await client.post(
            "/api/v1/open",
            json={"url": "https://example.com/report", "slice_id": "table_001"},
        )
        assert missing_snap.status_code == 404
        assert missing_snap.json()["error"]["code"] == "SNAPSHOT_NOT_FOUND"

        # After INSPECT, nonexistent slice -> SLICE_NOT_FOUND
        inspected = await client.post("/api/v1/inspect", json={"url": "https://example.com/report"})
        assert inspected.status_code == 200

        missing_slice = await client.post(
            "/api/v1/open",
            json={"url": "https://example.com/report", "slice_id": "table_999"},
        )
        assert missing_slice.status_code == 404
        err = missing_slice.json()["error"]
        assert err["code"] == "SLICE_NOT_FOUND"
        assert err["details"]["available_slice_count"] >= 4


@respx.mock
async def test_open_detects_changed_webpage_and_snapshot_mismatch(
    test_settings: Settings,
) -> None:
    respx.get("https://example.com/robots.txt").mock(return_value=httpx.Response(404))
    page_route = respx.get("https://example.com/report").mock(
        return_value=httpx.Response(
            200,
            headers={"Content-Type": "text/html"},
            text=_FULL_REPORT_HTML,
        )
    )
    app = _build_app(test_settings)
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        inspected = await client.post("/api/v1/inspect", json={"url": "https://example.com/report"})
        assert inspected.status_code == 200
        old_snapshot_id = inspected.json()["snapshot_id"]
        old_hash = inspected.json()["metadata"]["content_hash"]

        # Expected content hash mismatch
        mismatch_hash = await client.post(
            "/api/v1/open",
            json={
                "url": "https://example.com/report",
                "slice_id": "table_001",
                "expected_content_hash": "0" * 64,
            },
        )
        assert mismatch_hash.status_code == 409
        assert mismatch_hash.json()["error"]["code"] == "CONTENT_CHANGED"

        # Live webpage changes -> verify_live=True refuses stale slice ID
        page_route.mock(
            return_value=httpx.Response(
                200,
                headers={"Content-Type": "text/html"},
                text=_CHANGED_REPORT_HTML,
            )
        )
        live_changed = await client.post(
            "/api/v1/open",
            json={
                "url": "https://example.com/report",
                "slice_id": "table_001",
                "verify_live": True,
            },
        )
        assert live_changed.status_code == 409
        assert live_changed.json()["error"]["code"] == "CONTENT_CHANGED"

        # Re-extraction produces a new snapshot_id; caller passing old snapshot_id is rejected
        refreshed = await client.post(
            "/api/v1/inspect",
            json={"url": "https://example.com/report", "force_refresh": True},
        )
        assert refreshed.status_code == 200
        assert refreshed.json()["snapshot_id"] != old_snapshot_id
        assert refreshed.json()["metadata"]["content_hash"] != old_hash

        stale_snap = await client.post(
            "/api/v1/open",
            json={
                "url": "https://example.com/report",
                "slice_id": "table_001",
                "snapshot_id": old_snapshot_id,
            },
        )
        assert stale_snap.status_code == 409
        assert stale_snap.json()["error"]["code"] == "SNAPSHOT_MISMATCH"


async def test_open_detects_expired_snapshot(test_settings: Settings) -> None:
    app = _build_app(test_settings)
    expired_time = datetime.now(UTC) - timedelta(minutes=5)
    extracted_time = expired_time - timedelta(hours=1)

    expired_snapshot = InspectSnapshotRecord(
        snapshot_id="snap-expired-001",
        url="https://example.com/old",
        canonical_url="https://example.com/old",
        page_title="Old Report",
        extraction_status="extracted",
        metadata=InspectSourceMetadata(
            url="https://example.com/old",
            canonical_url="https://example.com/old",
            domain="example.com",
            content_hash="a" * 64,
            extracted_at=extracted_time.isoformat(),
            expires_at=expired_time.isoformat(),
        ),
        slices=[
            StoredPageSlice(
                slice_id="section_001",
                heading="Old",
                type="section",
                position=0,
                short_description="Old summary",
                relevance_score=0.5,
                extraction_status="extracted",
                content={"text": "Stale content"},
            )
        ],
    )
    await app.state.inspect_cache.set("https://example.com/old", expired_snapshot)

    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        resp = await client.post(
            "/api/v1/open",
            json={"url": "https://example.com/old", "slice_id": "section_001"},
        )
    assert resp.status_code == 410
    assert resp.json()["error"]["code"] == "SNAPSHOT_EXPIRED"


class _FakeQueryBuilder:
    def __init__(self, table_name: str, client: _FakeSupabaseClient) -> None:
        self._table = table_name
        self._client = client
        self._filters: dict[str, Any] = {}
        self._payload: dict[str, Any] | None = None
        self._selected: str | None = None
        self._limit: int | None = None

    def select(self, columns: str) -> _FakeQueryBuilder:
        self._selected = columns
        return self

    def eq(self, col: str, val: Any) -> _FakeQueryBuilder:
        self._filters[col] = val
        return self

    def limit(self, count: int) -> _FakeQueryBuilder:
        self._limit = count
        return self

    def insert(self, payload: dict[str, Any]) -> _FakeQueryBuilder:
        self._payload = payload
        return self

    async def execute(self) -> Any:
        self._client.calls.append(
            {
                "table": self._table,
                "select": self._selected,
                "filters": dict(self._filters),
                "limit": self._limit,
                "insert": self._payload,
            }
        )
        future_exp = (datetime.now(UTC) + timedelta(hours=1)).isoformat()
        now_iso = datetime.now(UTC).isoformat()

        class _Resp:
            def __init__(self, data: Any) -> None:
                self.data = data

        if self._table == "inspected_pages":
            return _Resp(
                [
                    {
                        "id": "page-uuid-123",
                        "url": "https://example.com/db-report",
                        "canonical_url": "https://example.com/db-report",
                        "content_hash": "b" * 64,
                        "extracted_at": now_iso,
                        "expires_at": future_exp,
                    }
                ]
            )
        if self._table == "page_slices":
            return _Resp(
                [
                    {
                        "slice_id": "table_001",
                        "heading": "DB Table",
                        "slice_type": "table",
                        "position": 1,
                        "relevance_score": 0.9,
                        "content": {
                            "headers": ["Metric", "Value"],
                            "rows": [["Savings", "94%"]],
                            "extraction_status": "extracted",
                        },
                    }
                ]
            )
        return _Resp([{"id": "log-1"}])


class _FakeSupabaseClient:
    def __init__(self) -> None:
        self.calls: list[dict[str, Any]] = []

    def table(self, name: str) -> _FakeQueryBuilder:
        return _FakeQueryBuilder(name, self)


async def test_open_uses_single_slice_db_query_and_logs_performance(
    test_settings: Settings,
) -> None:
    fake_client = _FakeSupabaseClient()
    supa_manager = SupabaseManager(test_settings)
    supa_manager._client = fake_client  # type: ignore[assignment]

    repo = InspectRepository(supa_manager, AsyncTTLCache(ttl_seconds=300))
    inspect_svc = InspectService(
        settings=test_settings,
        fetcher=SafeHttpFetcher(test_settings, dns_resolver=_public_dns),
        repository=repo,
    )
    log_repo = RetrievalLogRepository(supa_manager)
    open_svc = OpenService(inspect_service=inspect_svc, retrieval_log_repository=log_repo)

    app = _build_app(test_settings)
    app.dependency_overrides[get_open_service] = lambda: open_svc

    from app.schemas.open import OpenRequest

    result = await open_svc.open_slice(
        OpenRequest(url="https://example.com/db-report", slice_id="table_001"),
        request_id="req_db_opt_01",
        user_id="00000000-0000-4000-8000-000000000001",
    )

    assert result.type == "table"
    assert result.columns == ["Metric", "Value"]
    assert result.rows == [["Savings", "94%"]]
    assert result.cache_hit is False

    # Verify targeted single-row queries (never SELECT * of all slices!)
    page_call = fake_client.calls[0]
    slice_call = fake_client.calls[1]
    log_call = fake_client.calls[2]

    assert page_call["table"] == "inspected_pages"
    assert page_call["limit"] == 1
    assert page_call["filters"] == {"canonical_url": "https://example.com/db-report"}

    assert slice_call["table"] == "page_slices"
    assert slice_call["limit"] == 1
    assert slice_call["filters"] == {"page_id": "page-uuid-123", "slice_id": "table_001"}

    assert log_call["table"] == "retrieval_logs"
    assert log_call["insert"]["operation"] == "open"
    assert log_call["insert"]["slice_id"] == "table_001"
    assert log_call["insert"]["status"] == "success"
    assert log_call["insert"]["execution_time_ms"] >= 0
