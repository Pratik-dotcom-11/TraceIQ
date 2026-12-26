"""Repository encapsulating health and connectivity probes."""

from __future__ import annotations

from app.core.supabase import SupabaseHealthResult
from app.repositories.base import BaseRepository


class HealthRepository(BaseRepository):
    """Performs secret-safe dependency health checks."""

    async def check_supabase(self) -> SupabaseHealthResult:
        """Probe Supabase connectivity without exposing credentials or data."""
        return await self._supabase.check_health()
