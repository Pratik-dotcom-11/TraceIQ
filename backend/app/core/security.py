"""Authentication and cryptographic security helpers."""

from __future__ import annotations

import hashlib
import hmac
from typing import Literal

import jwt
from pydantic import BaseModel, Field

from app.core.config import Settings
from app.core.errors import AuthenticationError


class AuthenticatedPrincipal(BaseModel):
    """Identity resolved from a verified Supabase JWT or API key."""

    user_id: str
    auth_method: Literal["jwt", "api_key"]
    email: str | None = None
    role: str | None = None
    key_prefix: str | None = None
    scopes: list[str] = Field(default_factory=list)


def extract_bearer_token(authorization_header: str | None) -> str | None:
    """Extract token from an `Authorization: Bearer <token>` header."""
    if not authorization_header:
        return None
    parts = authorization_header.strip().split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        raise AuthenticationError(
            message="Authorization header must use the Bearer scheme.",
            code="INVALID_AUTH_HEADER",
        )
    token = parts[1].strip()
    if not token:
        raise AuthenticationError(
            message="Bearer token must not be empty.",
            code="INVALID_AUTH_HEADER",
        )
    return token


def verify_supabase_jwt(token: str, settings: Settings) -> AuthenticatedPrincipal:
    """Verify a Supabase Auth JWT and return an AuthenticatedPrincipal.

    Security notes:
    - Verifies signature (HS256), `exp`, and `aud`.
    - Reads authorization role exclusively from `app_metadata`, never from
      user-editable `user_metadata`.
    """
    jwt_secret = settings.supabase_jwt_secret_value
    if not jwt_secret:
        raise AuthenticationError(
            message="JWT authentication is not configured on this server.",
            code="AUTH_NOT_CONFIGURED",
        )

    try:
        payload = jwt.decode(
            token,
            jwt_secret,
            algorithms=["HS256"],
            audience=settings.supabase_jwt_audience,
            options={"require": ["exp", "sub"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise AuthenticationError(
            message="Authentication token has expired.",
            code="TOKEN_EXPIRED",
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise AuthenticationError(
            message="Invalid authentication token.",
            code="INVALID_TOKEN",
        ) from exc

    subject = str(payload.get("sub", "")).strip()
    if not subject:
        raise AuthenticationError(
            message="Authentication token is missing subject claim.",
            code="INVALID_TOKEN",
        )

    app_metadata = payload.get("app_metadata")
    app_role = app_metadata.get("role") if isinstance(app_metadata, dict) else None

    return AuthenticatedPrincipal(
        user_id=subject,
        auth_method="jwt",
        email=payload.get("email"),
        role=str(app_role) if app_role else None,
        scopes=["*"],
    )


def hash_api_key(raw_key: str) -> str:
    """Return the SHA-256 hex digest of an API key."""
    return hashlib.sha256(raw_key.encode("utf-8")).hexdigest()


def constant_time_compare(left: str, right: str) -> bool:
    """Compare two secrets/hashes in constant time to prevent timing attacks."""
    return hmac.compare_digest(left.encode("utf-8"), right.encode("utf-8"))
