"""Tests for global error handling, validation, rate limiting, timeouts, and redaction."""

from __future__ import annotations

import asyncio

from fastapi import APIRouter
from httpx import ASGITransport, AsyncClient
from pydantic import BaseModel

from app.core.config import Settings
from app.main import create_app
from app.utils.masking import redact_mapping, redact_string


async def test_unknown_route_returns_standard_404_envelope(api_client: AsyncClient) -> None:
    response = await api_client.get("/api/v1/does-not-exist")
    assert response.status_code == 404
    body = response.json()
    assert body["error"]["code"] == "NOT_FOUND"
    assert body["error"]["request_id"] == response.headers["X-Request-Id"]


async def test_wrong_http_method_returns_standard_405_envelope(api_client: AsyncClient) -> None:
    response = await api_client.delete("/api/v1/health")
    assert response.status_code == 405
    body = response.json()
    assert body["error"]["code"] == "METHOD_NOT_ALLOWED"
    assert body["error"]["request_id"] == response.headers["X-Request-Id"]


async def test_invalid_query_parameter_returns_sanitized_422(api_client: AsyncClient) -> None:
    response = await api_client.get("/api/v1/status?probe_db=not-a-bool")
    assert response.status_code == 422
    body = response.json()
    assert body["error"]["code"] == "VALIDATION_ERROR"
    assert body["error"]["details"]["issues"]
    # Raw invalid inputs must not be echoed back in error payloads.
    for issue in body["error"]["details"]["issues"]:
        assert "input" not in issue


async def test_unhandled_exception_returns_safe_500_envelope(test_settings: Settings) -> None:
    app = create_app(settings_override=test_settings)
    router = APIRouter()

    @router.get("/boom")
    async def boom() -> dict[str, str]:
        raise RuntimeError("sensitive internal detail: AIzaSySecretValue12345")

    app.include_router(router)
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        response = await client.get("/boom")

    assert response.status_code == 500
    body = response.json()
    assert body["error"]["code"] == "INTERNAL_ERROR"
    assert "AIzaSySecretValue12345" not in response.text
    assert "sensitive internal detail" not in response.text


async def test_validation_error_never_echoes_secret_body(test_settings: Settings) -> None:
    app = create_app(settings_override=test_settings)

    class Payload(BaseModel):
        count: int

    @app.post("/validate-test")
    async def validate_test(payload: Payload) -> dict[str, int]:
        return {"count": payload.count}

    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        response = await client.post("/validate-test", json={"count": "tvly-super-secret-value"})

    assert response.status_code == 422
    assert "tvly-super-secret-value" not in response.text


async def test_rate_limiting_enforces_rpm_and_sets_headers() -> None:
    settings = Settings(
        _env_file=None,
        app_env="test",
        rate_limit_enabled=True,
        rate_limit_rpm=2,
    )
    app = create_app(settings_override=settings)
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        r1 = await client.get("/api/v1/status")
        r2 = await client.get("/api/v1/status")
        r3 = await client.get("/api/v1/status")

    assert r1.status_code == 200
    assert r1.headers["X-RateLimit-Limit"] == "2"
    assert r1.headers["X-RateLimit-Remaining"] == "1"
    assert r2.status_code == 200
    assert r2.headers["X-RateLimit-Remaining"] == "0"
    assert r3.status_code == 429
    assert r3.json()["error"]["code"] == "RATE_LIMITED"
    assert "Retry-After" in r3.headers


async def test_request_timeout_returns_504_envelope() -> None:
    settings = Settings(
        _env_file=None,
        app_env="test",
        request_timeout_seconds=0.05,
    )
    app = create_app(settings_override=settings)

    @app.get("/slow")
    async def slow() -> dict[str, str]:
        await asyncio.sleep(0.3)
        return {"status": "late"}

    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        response = await client.get("/slow")

    assert response.status_code == 504
    assert response.json()["error"]["code"] == "REQUEST_TIMEOUT"


def test_secret_redaction_helpers() -> None:
    text = (
        "Authorization: Bearer abc.def.ghi "
        "gemini=AIzaSyExampleSecret123456789 "
        "tavily=tvly-abcdef123456 "
        "sb=sb_secret_xyz987654"
    )
    redacted = redact_string(text)
    assert "abc.def.ghi" not in redacted
    assert "AIzaSyExampleSecret123456789" not in redacted
    assert "tvly-abcdef123456" not in redacted
    assert "sb_secret_xyz987654" not in redacted
    assert "[REDACTED]" in redacted

    mapping = redact_mapping(
        {
            "authorization": "Bearer should-hide",
            "api_key": "should-hide",
            "path": "/api/v1/health",
        }
    )
    assert mapping["authorization"] == "[REDACTED]"
    assert mapping["api_key"] == "[REDACTED]"
    assert mapping["path"] == "/api/v1/health"
