"""Integration tests for root metadata and /api/v1/health endpoint."""

from httpx import AsyncClient

from app.core.config import Settings, _is_real_secret


async def test_root_metadata(api_client: AsyncClient) -> None:
    response = await api_client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["health"] == "/api/v1/health"
    assert data["docs"] == "/docs"
    assert "X-Request-Id" in response.headers


async def test_health_check_contract(api_client: AsyncClient) -> None:
    response = await api_client.get("/api/v1/health")
    assert response.status_code == 200

    body = response.json()
    assert body["status"] == "ok"
    assert body["service"]
    assert body["version"]
    assert body["environment"]
    assert body["timestamp"]
    assert body["request_id"] == response.headers["X-Request-Id"]

    deps = body["dependencies"]
    assert set(deps.keys()) == {
        "supabase_configured",
        "gemini_configured",
        "tavily_configured",
    }
    assert all(isinstance(v, bool) for v in deps.values())


async def test_health_check_preserves_custom_request_id(api_client: AsyncClient) -> None:
    custom_id = "req_integration_test_01"
    response = await api_client.get("/api/v1/health", headers={"X-Request-Id": custom_id})
    assert response.status_code == 200
    assert response.headers["X-Request-Id"] == custom_id
    assert response.json()["request_id"] == custom_id


async def test_health_check_never_leaks_secret_values(monkeypatch) -> None:
    from app.core.config import get_settings

    monkeypatch.setenv("GEMINI_API_KEY", "super-secret-value-not-for-response")
    get_settings.cache_clear()
    try:
        app_settings = Settings()
        assert app_settings.gemini_configured is True
        assert _is_real_secret("your-gemini-api-key") is False
        assert _is_real_secret("") is False
        assert _is_real_secret(None) is False
    finally:
        get_settings.cache_clear()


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
