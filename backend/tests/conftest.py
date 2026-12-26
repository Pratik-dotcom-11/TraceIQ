"""Shared pytest fixtures for backend foundation tests."""

from __future__ import annotations

from collections.abc import AsyncIterator
from datetime import UTC, datetime, timedelta

import jwt
import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient

from app.core.config import Settings
from app.main import create_app

TEST_JWT_SECRET = "test-only-hs256-jwt-secret-minimum-32-chars!"


@pytest.fixture
def test_settings() -> Settings:
    """Return isolated deterministic test settings with no external calls."""
    return Settings(
        _env_file=None,
        app_name="TraceIQ Test API",
        app_env="test",
        app_version="0.1.0",
        log_level="WARNING",
        log_json=True,
        cors_origins="http://localhost:3000,http://127.0.0.1:3000",
        supabase_url=None,
        supabase_secret_key=None,
        supabase_jwt_secret=TEST_JWT_SECRET,
        gemini_api_key=None,
        tavily_api_key=None,
        rate_limit_enabled=True,
        rate_limit_rpm=60,
        request_timeout_seconds=10.0,
    )


@pytest.fixture
def app_instance(test_settings: Settings) -> FastAPI:
    """Create a fresh FastAPI application instance using test settings."""
    return create_app(settings_override=test_settings)


@pytest.fixture
async def api_client(app_instance: FastAPI) -> AsyncIterator[AsyncClient]:
    """Provide an async HTTP client wired directly to the FastAPI app."""
    transport = ASGITransport(app=app_instance, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        yield client


@pytest.fixture
def make_jwt():
    """Factory fixture for generating HS256 test JWTs."""

    def _make_jwt(
        *,
        sub: str | None = "user-123",
        secret: str = TEST_JWT_SECRET,
        audience: str = "authenticated",
        expires_delta: timedelta = timedelta(minutes=30),
        email: str | None = "dev@traceiq.local",
        app_metadata: dict | None = None,
        user_metadata: dict | None = None,
    ) -> str:
        payload: dict[str, object] = {
            "aud": audience,
            "exp": datetime.now(UTC) + expires_delta,
        }
        if sub is not None:
            payload["sub"] = sub
        if email is not None:
            payload["email"] = email
        if app_metadata is not None:
            payload["app_metadata"] = app_metadata
        if user_metadata is not None:
            payload["user_metadata"] = user_metadata
        return jwt.encode(payload, secret, algorithm="HS256")

    return _make_jwt
