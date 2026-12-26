"""Unit and integration tests for SafeHttpFetcher, HTML extractor, and POST /api/v1/inspect."""

from __future__ import annotations

import httpx
import pytest
import respx
from httpx import ASGITransport, AsyncClient

from app.api.deps import get_http_fetcher
from app.core.config import Settings
from app.core.errors import AppError
from app.main import create_app
from app.services.html_extractor import extract_page
from app.services.http_fetcher import SafeHttpFetcher

_RICH_REPORT_HTML = """<!DOCTYPE html>
<html lang="en">
<head>
  <title>2026 AI Adoption Report</title>
  <meta name="description" content="Enterprise AI adoption statistics and trends." />
  <meta name="author" content="Dr. Jane Smith" />
  <meta property="article:published_time" content="2026-11-15T10:00:00Z" />
</head>
<body>
  <nav><a href="/">Home</a></nav>
  <main>
    <h1>2026 AI Adoption Report</h1>
    <p>Global organizations accelerated AI adoption across engineering and operations.</p>
    <h2>Key AI Adoption Statistics</h2>
    <p>Over 72% of surveyed enterprises report active production AI workflows in 2026.</p>
    <table>
      <caption>Adoption by Sector</caption>
      <thead><tr><th>Sector</th><th>Adoption</th></tr></thead>
      <tbody>
        <tr><td>Technology</td><td>84%</td></tr>
        <tr><td>Healthcare</td><td>61%</td></tr>
      </tbody>
    </table>
    <canvas id="adoptionChart" aria-label="Adoption Over Time Chart"></canvas>
  </main>
  <footer>Copyright 2026</footer>
</body>
</html>
"""

_PAYWALL_HTML = """<!DOCTYPE html>
<html>
<head><title>Premium Article</title></head>
<body>
  <article>
    <h1>Premium Research</h1>
    <p>Subscribe to continue reading this report.</p>
  </article>
</body>
</html>
"""


async def _public_dns(_host: str) -> list[str]:
    return ["93.184.216.34"]


def test_extract_page_metadata_slices_tables_and_honest_chart() -> None:
    doc = extract_page(_RICH_REPORT_HTML, query="AI adoption statistics")

    assert doc.page_title == "2026 AI Adoption Report"
    assert doc.description == "Enterprise AI adoption statistics and trends."
    assert doc.author == "Dr. Jane Smith"
    assert doc.date_status == "verified"
    assert doc.publication_date is not None
    assert doc.language == "en"
    assert doc.extraction_status == "extracted"

    ids = [s.slice_id for s in doc.slices]
    assert "section_001" in ids
    assert "section_002" in ids
    assert "table_001" in ids
    assert "chart_001" in ids

    table_slice = next(s for s in doc.slices if s.slice_id == "table_001")
    assert table_slice.type == "table"
    assert table_slice.extraction_status == "extracted"
    assert table_slice.content["headers"] == ["Sector", "Adoption"]

    # Canvas chart MUST honestly report 'unavailable' with null structured_data.
    chart_slice = next(s for s in doc.slices if s.slice_id == "chart_001")
    assert chart_slice.type == "chart"
    assert chart_slice.extraction_status == "unavailable"
    assert chart_slice.content["structured_data"] is None

    warning_codes = {w.code for w in doc.warnings}
    assert "chart_data_unavailable" in warning_codes
    assert "missing_tables" not in warning_codes


def test_extract_page_detects_paywall_and_missing_elements() -> None:
    doc = extract_page(_PAYWALL_HTML, query="premium research")
    warning_codes = {w.code for w in doc.warnings}
    assert doc.extraction_status == "partial"
    assert "paywall_detected" in warning_codes
    assert "missing_publication_date" in warning_codes
    assert "missing_tables" in warning_codes
    assert "missing_charts" in warning_codes
    assert "incomplete_extraction" in warning_codes


@respx.mock
async def test_fetcher_rejects_unsupported_content_type() -> None:
    respx.get("https://example.com/robots.txt").mock(return_value=httpx.Response(404))
    respx.get("https://example.com/doc.pdf").mock(
        return_value=httpx.Response(
            200,
            headers={"Content-Type": "application/pdf"},
            content=b"%PDF-1.7",
        )
    )
    fetcher = SafeHttpFetcher(Settings(_env_file=None), dns_resolver=_public_dns)
    with pytest.raises(AppError) as exc_info:
        await fetcher.fetch_html("https://example.com/doc.pdf")
    assert exc_info.value.code == "UNSUPPORTED_CONTENT_TYPE"
    assert exc_info.value.status_code == 415


@respx.mock
async def test_fetcher_enforces_response_size_limit() -> None:
    respx.get("https://example.com/robots.txt").mock(return_value=httpx.Response(404))
    respx.get("https://example.com/huge.html").mock(
        return_value=httpx.Response(
            200,
            headers={"Content-Type": "text/html"},
            content=b"<html><body>" + b"a" * 2048 + b"</body></html>",
        )
    )
    settings = Settings(_env_file=None, fetch_max_bytes=512)
    fetcher = SafeHttpFetcher(settings, dns_resolver=_public_dns)
    with pytest.raises(AppError) as exc_info:
        await fetcher.fetch_html("https://example.com/huge.html")
    assert exc_info.value.code == "RESPONSE_TOO_LARGE"
    assert exc_info.value.status_code == 413


@respx.mock
async def test_fetcher_respects_robots_txt_disallow() -> None:
    respx.get("https://example.com/robots.txt").mock(
        return_value=httpx.Response(200, text="User-agent: *\nDisallow: /private/\n")
    )
    fetcher = SafeHttpFetcher(Settings(_env_file=None), dns_resolver=_public_dns)
    with pytest.raises(AppError) as exc_info:
        await fetcher.fetch_html("https://example.com/private/report.html")
    assert exc_info.value.code == "ROBOTS_DISALLOWED"
    assert exc_info.value.status_code == 403


@respx.mock
async def test_fetcher_revalidates_redirect_against_ssrf() -> None:
    respx.get("https://example.com/robots.txt").mock(return_value=httpx.Response(404))
    respx.get("https://example.com/redir").mock(
        return_value=httpx.Response(302, headers={"Location": "http://127.0.0.1/secret"})
    )
    fetcher = SafeHttpFetcher(Settings(_env_file=None), dns_resolver=_public_dns)
    with pytest.raises(AppError) as exc_info:
        await fetcher.fetch_html("https://example.com/redir")
    assert exc_info.value.code == "INVALID_URL_BLOCKED"
    assert exc_info.value.status_code == 400


@respx.mock
async def test_inspect_api_returns_structure_and_caches_snapshot(
    test_settings: Settings,
) -> None:
    respx.get("https://example.com/robots.txt").mock(return_value=httpx.Response(404))
    page_route = respx.get("https://example.com/report").mock(
        return_value=httpx.Response(
            200,
            headers={"Content-Type": "text/html; charset=utf-8"},
            text=_RICH_REPORT_HTML,
        )
    )

    app = create_app(settings_override=test_settings)
    app.dependency_overrides[get_http_fetcher] = lambda: SafeHttpFetcher(
        test_settings, dns_resolver=_public_dns
    )
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        r1 = await client.post(
            "/api/v1/inspect",
            json={"url": "https://example.com/report", "query": "AI adoption statistics"},
        )
        r2 = await client.post(
            "/api/v1/inspect",
            json={"url": "https://example.com/report", "query": "Healthcare"},
        )

    assert r1.status_code == 200
    assert r2.status_code == 200
    body1 = r1.json()
    body2 = r2.json()

    assert body1["cache_hit"] is False
    assert body2["cache_hit"] is True
    assert body1["snapshot_id"] == body2["snapshot_id"]
    assert page_route.call_count == 1
    assert body1["metadata"]["content_hash"]
    assert body1["metadata"]["extracted_at"]
    assert body1["metadata"]["expires_at"]
    assert any(s["slice_id"] == "table_001" for s in body1["slices"])
    assert any(s["slice_id"] == "chart_001" for s in body1["slices"])
    # Ensure INSPECT does not dump full raw HTML body.
    assert "<!DOCTYPE html>" not in r1.text
