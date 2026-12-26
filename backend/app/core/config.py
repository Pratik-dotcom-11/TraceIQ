"""Environment-driven application configuration."""

from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


def _is_real_secret(value: str | None) -> bool:
    """Return True only when an env value is non-empty and not a template placeholder."""
    if not value:
        return False
    normalized = value.strip().lower()
    if not normalized:
        return False
    placeholder_markers = ("your-", "replace-me", "changeme", "example.com")
    return not any(marker in normalized for marker in placeholder_markers)


class Settings(BaseSettings):
    """Typed runtime settings loaded from environment variables or backend/.env."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "SignalTruth API"
    app_env: str = "development"
    app_version: str = "0.1.0"
    log_level: str = "INFO"
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    # External services (all optional during Phase 1 initialization)
    supabase_url: str | None = None
    supabase_service_role_key: str | None = None
    supabase_jwt_secret: str | None = None
    gemini_api_key: str | None = None
    gemini_model: str = "gemini-3.8-flash"
    tavily_api_key: str | None = None

    # Fetcher & runtime guards
    fetch_timeout_seconds: float = 10.0
    fetch_max_bytes: int = 5_242_880
    cache_ttl_seconds: int = 3600
    rate_limit_rpm: int = 60

    @field_validator("app_env")
    @classmethod
    def normalize_env(cls, value: str) -> str:
        return value.strip().lower()

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def supabase_configured(self) -> bool:
        return _is_real_secret(self.supabase_url) and _is_real_secret(
            self.supabase_service_role_key
        )

    @property
    def gemini_configured(self) -> bool:
        return _is_real_secret(self.gemini_api_key)

    @property
    def tavily_configured(self) -> bool:
        return _is_real_secret(self.tavily_api_key)


@lru_cache
def get_settings() -> Settings:
    """Return cached Settings instance."""
    return Settings()
