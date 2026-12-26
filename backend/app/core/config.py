"""Environment-driven application configuration using Pydantic Settings."""

from __future__ import annotations

from functools import lru_cache
from urllib.parse import urlparse

from pydantic import AliasChoices, Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.utils.masking import is_real_secret

_VALID_ENVS = frozenset({"development", "staging", "production", "test"})
_VALID_LOG_LEVELS = frozenset({"DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"})


def _secret_value(secret: SecretStr | None) -> str | None:
    """Safely unwrap a SecretStr, returning None if unset or a template placeholder."""
    if secret is None:
        return None
    raw = secret.get_secret_value().strip()
    return raw if is_real_secret(raw) else None


class Settings(BaseSettings):
    """Typed runtime settings loaded from environment variables or `.env`.

    Secret values use `SecretStr` so they are masked in representations, logs,
    and exception tracebacks.
    """

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Application metadata
    app_name: str = "TraceIQ API"
    app_env: str = "development"
    app_version: str = "0.1.0"
    debug: bool = False
    log_level: str = "INFO"
    log_json: bool = True

    # CORS — comma-separated list of allowed frontend origins
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    # Supabase configuration
    supabase_url: str | None = None
    supabase_secret_key: SecretStr | None = Field(
        default=None,
        validation_alias=AliasChoices("SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE_KEY"),
    )
    supabase_jwt_secret: SecretStr | None = None
    supabase_jwt_audience: str = "authenticated"

    # Google Gemini configuration
    gemini_api_key: SecretStr | None = None
    gemini_model: str = "gemini-helium"
    gemini_timeout_seconds: float = Field(default=20.0, gt=0.0, le=120.0)
    gemini_max_retries: int = Field(default=2, ge=0, le=5)
    gemini_retry_backoff_seconds: float = Field(default=0.5, ge=0.0, le=10.0)
    gemini_max_input_chars: int = Field(default=12_000, ge=500, le=50_000)

    # Tavily Search API configuration
    tavily_api_key: SecretStr | None = None
    tavily_base_url: str = "https://api.tavily.com"
    tavily_timeout_seconds: float = Field(default=15.0, gt=0.0, le=120.0)
    tavily_max_retries: int = Field(default=2, ge=0, le=5)
    tavily_retry_backoff_seconds: float = Field(default=0.5, ge=0.0, le=10.0)

    # Runtime guards, timeouts & rate limiting
    request_timeout_seconds: float = Field(default=30.0, gt=0.0, le=300.0)
    http_client_timeout_seconds: float = Field(default=10.0, gt=0.0, le=120.0)
    fetch_timeout_seconds: float = Field(default=10.0, gt=0.0, le=120.0)
    fetch_max_bytes: int = Field(default=5_242_880, gt=0)
    fetch_max_concurrency: int = Field(default=8, ge=1, le=64)
    max_request_bytes: int = Field(default=1_048_576, ge=1024, le=10_485_760)
    cache_ttl_seconds: int = Field(default=3600, ge=0)
    rate_limit_enabled: bool = True
    rate_limit_rpm: int = Field(default=60, ge=1)

    # MCP server settings (remote bearer token auth + per-tool timeout)
    mcp_auth_token: SecretStr | None = None
    mcp_tool_timeout_seconds: float = Field(default=25.0, gt=0.0, le=180.0)
    mcp_host: str = "127.0.0.1"
    mcp_port: int = Field(default=8001, ge=1, le=65535)

    @field_validator("app_env")
    @classmethod
    def validate_app_env(cls, value: str) -> str:
        normalized = value.strip().lower()
        if normalized not in _VALID_ENVS:
            allowed = ", ".join(sorted(_VALID_ENVS))
            raise ValueError(f"Invalid APP_ENV '{value}'. Expected one of: {allowed}.")
        return normalized

    @field_validator("log_level")
    @classmethod
    def validate_log_level(cls, value: str) -> str:
        normalized = value.strip().upper()
        if normalized not in _VALID_LOG_LEVELS:
            allowed = ", ".join(sorted(_VALID_LOG_LEVELS))
            raise ValueError(f"Invalid LOG_LEVEL '{value}'. Expected one of: {allowed}.")
        return normalized

    @field_validator("supabase_url")
    @classmethod
    def validate_supabase_url(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip().rstrip("/")
        if not cleaned or not is_real_secret(cleaned):
            return cleaned or None
        parsed = urlparse(cleaned)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            raise ValueError("SUPABASE_URL must be a valid http:// or https:// URL.")
        return cleaned

    @field_validator("tavily_base_url")
    @classmethod
    def validate_tavily_base_url(cls, value: str) -> str:
        cleaned = value.strip().rstrip("/")
        parsed = urlparse(cleaned)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            raise ValueError("TAVILY_BASE_URL must be a valid http:// or https:// URL.")
        return cleaned

    @model_validator(mode="after")
    def validate_cors_for_environment(self) -> Settings:
        origins = self.cors_origins_list
        if not origins:
            raise ValueError("CORS_ORIGINS must specify at least one allowed origin.")
        for origin in origins:
            if origin == "*" and self.app_env == "production":
                raise ValueError(
                    "Wildcard '*' CORS origin is not allowed in production with credentials."
                )
            if origin != "*":
                parsed = urlparse(origin)
                if parsed.scheme not in {"http", "https"} or not parsed.netloc:
                    raise ValueError(f"Invalid origin in CORS_ORIGINS: '{origin}'.")
        return self

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"

    @property
    def cors_origins_list(self) -> list[str]:
        return [
            origin.strip().rstrip("/")
            for origin in self.cors_origins.split(",")
            if origin.strip()
        ]

    @property
    def supabase_secret_value(self) -> str | None:
        return _secret_value(self.supabase_secret_key)

    @property
    def supabase_jwt_secret_value(self) -> str | None:
        return _secret_value(self.supabase_jwt_secret)

    @property
    def gemini_api_key_value(self) -> str | None:
        return _secret_value(self.gemini_api_key)

    @property
    def tavily_api_key_value(self) -> str | None:
        return _secret_value(self.tavily_api_key)

    @property
    def mcp_auth_token_value(self) -> str | None:
        return _secret_value(self.mcp_auth_token)

    @property
    def supabase_configured(self) -> bool:
        return is_real_secret(self.supabase_url) and self.supabase_secret_value is not None

    @property
    def supabase_auth_configured(self) -> bool:
        return self.supabase_jwt_secret_value is not None

    @property
    def gemini_configured(self) -> bool:
        return self.gemini_api_key_value is not None

    @property
    def tavily_configured(self) -> bool:
        return self.tavily_api_key_value is not None

    def public_summary(self) -> dict[str, object]:
        """Return safe, non-secret configuration metadata for diagnostics/status."""
        return {
            "app_env": self.app_env,
            "log_level": self.log_level,
            "gemini_model": self.gemini_model,
            "request_timeout_seconds": self.request_timeout_seconds,
            "rate_limit_enabled": self.rate_limit_enabled,
            "rate_limit_rpm": self.rate_limit_rpm,
            "cors_origins_count": len(self.cors_origins_list),
            "supabase_auth_configured": self.supabase_auth_configured,
        }


@lru_cache
def get_settings() -> Settings:
    """Return cached Settings instance."""
    return Settings()
