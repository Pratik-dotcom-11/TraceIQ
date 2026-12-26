"""Repository persisting retrieval performance logs to Supabase (`retrieval_logs`)."""

from __future__ import annotations

import logging
from typing import Literal

from app.repositories.base import BaseRepository

logger = logging.getLogger(__name__)

RetrievalOperation = Literal["find", "inspect", "open"]
RetrievalStatus = Literal["success", "error", "timeout", "blocked", "not_found"]


class RetrievalLogRepository(BaseRepository):
    """Stores append-only execution logs for find, inspect, and open operations."""

    async def log_event(
        self,
        *,
        user_id: str | None,
        operation: RetrievalOperation,
        url: str | None,
        slice_id: str | None,
        status: RetrievalStatus,
        execution_time_ms: float,
    ) -> bool:
        """Persist a retrieval telemetry record when Supabase and user_id are available.

        Never raises or blocks the API response if persistence fails.
        """
        if self.client is None or not user_id:
            return False

        try:
            await (
                self.client.table("retrieval_logs")
                .insert(
                    {
                        "user_id": user_id,
                        "operation": operation,
                        "url": url,
                        "slice_id": slice_id,
                        "status": status,
                        "execution_time_ms": max(0, int(round(execution_time_ms))),
                    }
                )
                .execute()
            )
            return True
        except Exception as exc:
            logger.warning(
                "Failed to persist retrieval log to Supabase",
                extra={
                    "operation": operation,
                    "status": status,
                    "error_type": type(exc).__name__,
                },
            )
            return False
