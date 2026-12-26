"""Integration tests for health, status, metadata, CORS, and OpenAPI docs."""

from __future__ import annotations

from httpx import ASGITransport, AsyncClient

from app.core.config import Settings
from app.main import create_app


async def test_root_metadata(api_client: AsyncClient) -> None:
    response = await api_client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["health"] == "/api/v1/health"
    assert data["status_endpoint"] == "/api/v1/status"
    assert data["docs"] == "/docs"
    assert "X-Request-Id" in response.headers
    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert response.headers["X-Frame-Options"] == "DENY"


async def test_root_health_liveness(api_client: AsyncClient) -> None:
    response = await api_client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["service"] == "TraceIQ Test API"
    assert body["version"] == "0.1.0"
    assert body["timestamp"]
    assert body["request_id"] == response.headers["X-Request-Id"]


async def test_versioned_health_check_contract(api_client: AsyncClient) -> None:
    response = await api_client.get("/api/v1/health")
    assert response.status_code == 200

    body = response.json()
    assert body["status"] == "ok"
    assert body["service"]
    assert body["version"]
    assert body["environment"] == "test"
    assert body["timestamp"]
    assert body["request_id"] == response.headers["X-Request-Id"]

    deps = body["dependencies"]
    assert set(deps.keys()) == {
        "supabase_configured",
        "gemini_configured",
        "tavily_configured",
    }
    assert all(isinstance(v, bool) for v in deps.values())


async def test_status_endpoint_contract_and_no_secret_leak() -> None:
    secret_gemini = "AIzaSySecretGeminiKeyForTestingOnly123456"
    secret_tavily = "tvly-secret-tavily-key-for-testing-12345"
    secret_supabase = "sb_secret_super_private_supabase_key_999"

    settings = Settings(
        _env_file=None,
        app_env="test",
        supabase_url="https://example-project.supabase.co",
        supabase_secret_key=secret_supabase,
        gemini_api_key=secret_gemini,
        tavily_api_key=secret_tavily,
    )
    app = create_app(settings_override=settings)
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        health_resp = await client.get("/api/v1/health")
        status_resp = await client.get("/api/v1/status")

    assert health_resp.status_code == 200
    assert status_resp.status_code == 200

    combined_text = health_resp.text + status_resp.text
    for secret in (secret_gemini, secret_tavily, secret_supabase):
        assert secret not in combined_text

    body = status_resp.json()
    assert body["environment"] == "test"
    assert body["uptime_seconds"] >= 0
    assert body["components"]["gemini"]["configured"] is True
    assert body["components"]["tavily"]["configured"] is True
    assert body["components"]["supabase"]["configured"] is True
    assert "config" in body


async def test_health_check_preserves_custom_request_id(api_client: AsyncClient) -> None:
    custom_id = "req_integration_test_01"
    response = await api_client.get("/api/v1/health", headers={"X-Request-Id": custom_id})
    assert response.status_code == 200
    assert response.headers["X-Request-Id"] == custom_id
    assert response.json()["request_id"] == custom_id


async def test_openapi_docs_available(api_client: AsyncClient) -> None:
    openapi_resp = await api_client.get("/openapi.json")
    docs_resp = await api_client.get("/docs")
    assert openapi_resp.status_code == 200
    assert docs_resp.status_code == 200
    paths = openapi_resp.json()["paths"]
    assert "/health" in paths
    assert "/api/v1/health" in paths
    assert "/api/v1/status" in paths
    # FIND is now implemented; INSPECT and OPEN must not be implemented yet.
    assert "/api/v1/find" in paths
    assert "/api/v1/inspect" not in paths
    assert "/api/v1/open" not in paths


async def test_cors_preflight_allows_configured_origin(api_client: AsyncClient) -> None:
    response = await api_client.options(
        "/api/v1/health",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:3000"
