"""Tests for JWT and API key authentication dependencies."""

from __future__ import annotations

from datetime import timedelta
from typing import Annotated

from fastapi import Depends
from httpx import ASGITransport, AsyncClient

from app.api.deps import require_authenticated_user, require_jwt_user
from app.core.config import Settings
from app.core.security import AuthenticatedPrincipal
from app.main import create_app


def _build_auth_test_app(settings: Settings):
    app = create_app(settings_override=settings)

    @app.get("/protected")
    async def protected(
        principal: Annotated[AuthenticatedPrincipal, Depends(require_authenticated_user)],
    ) -> dict[str, object]:
        return {
            "user_id": principal.user_id,
            "auth_method": principal.auth_method,
            "role": principal.role,
        }

    @app.get("/protected-jwt-only")
    async def protected_jwt_only(
        principal: Annotated[AuthenticatedPrincipal, Depends(require_jwt_user)],
    ) -> dict[str, str]:
        return {"user_id": principal.user_id}

    return app


async def test_missing_auth_header_returns_401(test_settings: Settings) -> None:
    app = _build_auth_test_app(test_settings)
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        response = await client.get("/protected")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "UNAUTHORIZED"


async def test_malformed_auth_header_returns_401(test_settings: Settings) -> None:
    app = _build_auth_test_app(test_settings)
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        response = await client.get("/protected", headers={"Authorization": "Basic abc123"})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "INVALID_AUTH_HEADER"


async def test_valid_jwt_succeeds_and_ignores_user_metadata_role(
    test_settings: Settings,
    make_jwt,
) -> None:
    token = make_jwt(
        sub="user-abc",
        app_metadata={"role": "member"},
        user_metadata={"role": "admin"},
    )
    app = _build_auth_test_app(test_settings)
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        resp = await client.get("/protected", headers={"Authorization": f"Bearer {token}"})
        jwt_only = await client.get(
            "/protected-jwt-only",
            headers={"Authorization": f"Bearer {token}"},
        )

    assert resp.status_code == 200
    assert resp.json() == {"user_id": "user-abc", "auth_method": "jwt", "role": "member"}
    assert jwt_only.status_code == 200
    assert jwt_only.json() == {"user_id": "user-abc"}


async def test_expired_jwt_returns_401(test_settings: Settings, make_jwt) -> None:
    token = make_jwt(expires_delta=timedelta(seconds=-10))
    app = _build_auth_test_app(test_settings)
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        response = await client.get("/protected", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "TOKEN_EXPIRED"


async def test_invalid_signature_jwt_returns_401(test_settings: Settings, make_jwt) -> None:
    token = make_jwt(secret="wrong-secret-key-that-is-also-long-enough-123")
    app = _build_auth_test_app(test_settings)
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        response = await client.get("/protected", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "INVALID_TOKEN"


async def test_jwt_missing_subject_returns_401(test_settings: Settings, make_jwt) -> None:
    token = make_jwt(sub=None)
    app = _build_auth_test_app(test_settings)
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        response = await client.get("/protected", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "INVALID_TOKEN"


async def test_auth_not_configured_returns_401(make_jwt) -> None:
    settings = Settings(_env_file=None, app_env="test", supabase_jwt_secret=None)
    token = make_jwt(secret="some-secret-long-enough-for-hs256-signing")
    app = _build_auth_test_app(settings)
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        response = await client.get("/protected", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "AUTH_NOT_CONFIGURED"


async def test_invalid_api_key_format_returns_401(test_settings: Settings) -> None:
    app = _build_auth_test_app(test_settings)
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        response = await client.get("/protected", headers={"X-API-Key": "bad_prefix_123"})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "INVALID_API_KEY"
