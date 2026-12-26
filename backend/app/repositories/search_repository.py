"""Repository persisting FIND search queries and ranked results to Supabase."""

from __future__ import annotations

import logging
from typing import Literal

from app.repositories.base import BaseRepository
from app.schemas.find import FindFreshness, FindResultItem, FindRole

logger = logging.getLogger(__name__)

# Map API roles/freshness values to the CHECK constraints in initial_schema.sql.
_DB_ROLE_MAP: dict[FindRole, str] = {
    "research_agent": "researcher",
    "coding_agent": "developer",
    "business_agent": "analyst",
    "news_agent": "journalist",
    "academic_agent": "researcher",
    "general_agent": "general",
}

_DB_FRESHNESS_MAP: dict[FindFreshness, str] = {
    "24h": "day",
    "7d": "week",
    "30d": "month",
    "90d": "year",
    "1y": "year",
    "all": "any",
}


class SearchRepository(BaseRepository):
    """Stores FIND search metadata and ranked candidates in Supabase."""

    async def save_search(
        self,
        *,
        user_id: str | None,
        query: str,
        role: FindRole,
        freshness: FindFreshness,
        status: Literal["completed", "degraded", "failed"],
        execution_time_ms: int,
        results: list[FindResultItem],
    ) -> tuple[str | None, bool]:
        """Persist a search query and its ranked results when DB and user_id are available.

        Returns `(search_id, persisted)`. Errors are logged safely without leaking
        credentials or breaking the API response.
        """
        if self.client is None or not user_id:
            return None, False

        try:
            query_insert = await (
                self.client.table("search_queries")
                .insert(
                    {
                        "user_id": user_id,
                        "query": query,
                        "role": _DB_ROLE_MAP[role],
                        "freshness": _DB_FRESHNESS_MAP[freshness],
                        "status": status,
                        "execution_time_ms": max(0, int(execution_time_ms)),
                    }
                )
                .execute()
            )
            inserted_rows = getattr(query_insert, "data", None) or []
            if not inserted_rows:
                return None, False
            query_id = str(inserted_rows[0]["id"])

            if results:
                rows = [
                    {
                        "query_id": query_id,
                        "title": item.title,
                        "url": item.url,
                        "publication_date": item.publication_date,
                        "date_status": item.date_status,
                        "trust_score": item.trust_score,
                        "relevance_score": item.relevance_score,
                        "why_it_fits": item.why_it_fits,
                        "source_type": item.source_type,
                    }
                    for item in results
                ]
                await self.client.table("search_results").insert(rows).execute()

            return query_id, True
        except Exception as exc:
            logger.warning(
                "Failed to persist FIND search metadata to Supabase",
                extra={"error_type": type(exc).__name__},
            )
            return None, False
