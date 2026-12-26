"""Secret detection and redaction utilities."""

from __future__ import annotations

import re
from collections.abc import Mapping
from typing import Any

REDACTED = "[REDACTED]"

_PLACEHOLDER_MARKERS = (
    "your-",
    "replace-me",
    "changeme",
    "example.com",
    "<",
)

_SENSITIVE_KEY_SUBSTRINGS = (
    "authorization",
    "api_key",
    "apikey",
    "x-api-key",
    "secret",
    "token",
    "password",
    "service_role",
    "cookie",
    "credential",
)

_SECRET_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"(?i)(bearer\s+)[A-Za-z0-9\-._~+/]+=*"),
    re.compile(r"\b(st_live_[A-Za-z0-9_\-]{6,})\b"),
    re.compile(r"\b(tvly-[A-Za-z0-9_\-]{6,})\b"),
    re.compile(r"\b(AIza[0-9A-Za-z_\-]{10,})\b"),
    re.compile(r"\b(sb_secret_[A-Za-z0-9_\-]{6,})\b"),
    re.compile(r"\b(eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{6,})\b"),
)


def is_real_secret(value: str | None) -> bool:
    """Return True only when a value is non-empty and not a template placeholder."""
    if not value:
        return False
    normalized = value.strip().lower()
    if not normalized:
        return False
    return not any(marker in normalized for marker in _PLACEHOLDER_MARKERS)


def is_sensitive_key(key: str) -> bool:
    """Return True if a mapping/header key likely holds a credential or secret."""
    lowered = key.lower().strip()
    return any(marker in lowered for marker in _SENSITIVE_KEY_SUBSTRINGS)


def redact_string(text: str) -> str:
    """Redact known bearer tokens, JWTs, and API key patterns from arbitrary text."""
    result = text
    # Keep the scheme prefix for Authorization headers ("Bearer [REDACTED]")
    result = _SECRET_PATTERNS[0].sub(rf"\1{REDACTED}", result)
    for pattern in _SECRET_PATTERNS[1:]:
        result = pattern.sub(REDACTED, result)
    return result


def redact_mapping(data: Mapping[str, Any]) -> dict[str, Any]:
    """Return a shallow copy of a mapping with sensitive keys and values redacted."""
    sanitized: dict[str, Any] = {}
    for key, value in data.items():
        if is_sensitive_key(str(key)):
            sanitized[str(key)] = REDACTED
        elif isinstance(value, Mapping):
            sanitized[str(key)] = redact_mapping(value)
        elif isinstance(value, str):
            sanitized[str(key)] = redact_string(value)
        else:
            sanitized[str(key)] = value
    return sanitized
