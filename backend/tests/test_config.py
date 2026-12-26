"""Unit tests for Pydantic Settings validation and secret handling."""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from app.core.config import Settings
from app.utils.masking import is_real_secret


def test_default_settings_load_cleanly() -> None:
    settings = Settings(_env_file=None)
    assert settings.app_env == "development"
    assert settings.log_level == "INFO"
    assert settings.cors_origins_list == ["http://localhost:3000", "http://127.0.0.1:3000"]
    assert settings.supabase_configured is False
    assert settings.gemini_configured is False
    assert settings.tavily_configured is False


def test_invalid_app_env_raises_validation_error() -> None:
    with pytest.raises(ValidationError, match="APP_ENV"):
        Settings(_env_file=None, app_env="invalid-env")


def test_invalid_log_level_raises_validation_error() -> None:
    with pytest.raises(ValidationError, match="LOG_LEVEL"):
        Settings(_env_file=None, log_level="LOUD")


def test_invalid_supabase_url_raises_validation_error() -> None:
    with pytest.raises(ValidationError, match="SUPABASE_URL"):
        Settings(_env_file=None, supabase_url="ftp://not-valid-http")


def test_empty_cors_origins_raises_validation_error() -> None:
    with pytest.raises(ValidationError, match="CORS_ORIGINS"):
        Settings(_env_file=None, cors_origins="   ")


def test_wildcard_cors_blocked_in_production() -> None:
    with pytest.raises(ValidationError, match="Wildcard"):
        Settings(_env_file=None, app_env="production", cors_origins="*")


def test_invalid_cors_origin_raises_validation_error() -> None:
    with pytest.raises(ValidationError, match="Invalid origin"):
        Settings(_env_file=None, cors_origins="not-a-url")


def test_invalid_timeout_and_rate_limit_raise_validation_error() -> None:
    with pytest.raises(ValidationError):
        Settings(_env_file=None, request_timeout_seconds=0)
    with pytest.raises(ValidationError):
        Settings(_env_file=None, rate_limit_rpm=0)


def test_supabase_secret_key_alias_and_masking(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("SUPABASE_SECRET_KEY", raising=False)
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "sb_secret_legacy_alias_12345")
    settings = Settings(
        _env_file=None,
        supabase_url="https://my-project.supabase.co",
    )
    assert settings.supabase_configured is True
    assert "sb_secret_legacy_alias_12345" not in repr(settings)
    assert "sb_secret_legacy_alias_12345" not in str(settings.public_summary())


def test_placeholder_secrets_treated_as_unconfigured() -> None:
    assert is_real_secret("your-gemini-api-key") is False
    assert is_real_secret("replace-me") is False
    assert is_real_secret("") is False
    assert is_real_secret(None) is False
    assert is_real_secret("AIzaRealLookingKey12345") is True
