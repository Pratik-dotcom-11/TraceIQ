"""Base repository abstractions for backend data access."""

from __future__ import annotations

from supabase import AsyncClient

from app.core.supabase import SupabaseManager


class BaseRepository:
    """Base class for repositories backed by the managed Supabase AsyncClient."""

    def __init__(self, supabase_manager: SupabaseManager) -> None:
        self._supabase = supabase_manager

    @property
    def client(self) -> AsyncClient | None:
        return self._supabase.client

    @property
    def is_configured(self) -> bool:
        return self._supabase.configured
