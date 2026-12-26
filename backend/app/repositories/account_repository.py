"""Repository for owner-scoped user profiles, search history, and retrieval logs."""

from __future__ import annotations

import logging
from datetime import UTC, datetime
from typing import Any

from app.core.errors import AppError
from app.repositories.base import BaseRepository
from app.schemas.account import (
    ProfileResponse,
    RetrievalHistoryItem,
    SearchHistoryDetailResponse,
    SearchHistoryItem,
    SearchHistoryResultItem,
)
from app.utils.urls import canonicalize_url

logger = logging.getLogger(__name__)


def _parse_iso(value: str | None) -> datetime | None:
    if not value:
        return None
    normalized = value.strip()
    if normalized.endswith("Z"):
        normalized = normalized[:-1] + "+00:00"
    try:
        parsed = datetime.fromisoformat(normalized)
    except ValueError:
        return None
    return parsed if parsed.tzinfo is not None else parsed.replace(tzinfo=UTC)


class AccountRepository(BaseRepository):
    """Enforces explicit `user_id` scoping on every user-data query.

    Note: The backend receives `user_id` strictly from the verified Supabase JWT
    (`AuthenticatedPrincipal.user_id`), never from request bodies or query strings.
    """

    def _require_client(self) -> Any:
        if self.client is None:
            raise AppError(
                code="DATABASE_NOT_CONFIGURED",
                message="Supabase database is not configured on this server.",
                status_code=503,
            )
        return self.client

    async def get_profile(self, user_id: str, fallback_email: str | None = None) -> ProfileResponse:
        client = self._require_client()
        resp = await (
            client.table("profiles")
            .select("id,email,full_name,created_at,updated_at")
            .eq("id", user_id)
            .limit(1)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        if rows:
            row = rows[0]
            return ProfileResponse(
                id=str(row["id"]),
                email=str(row["email"]),
                full_name=row.get("full_name"),
                created_at=row.get("created_at"),
                updated_at=row.get("updated_at"),
            )

        # Fallback read-only representation if profile row has not yet been synced.
        return ProfileResponse(
            id=user_id,
            email=fallback_email or "",
            full_name=None,
        )

    async def update_profile(
        self,
        user_id: str,
        *,
        full_name: str | None,
        fallback_email: str | None = None,
    ) -> ProfileResponse:
        client = self._require_client()
        resp = await (
            client.table("profiles")
            .update({"full_name": full_name})
            .eq("id", user_id)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        if rows:
            row = rows[0]
            return ProfileResponse(
                id=str(row["id"]),
                email=str(row["email"]),
                full_name=row.get("full_name"),
                created_at=row.get("created_at"),
                updated_at=row.get("updated_at"),
            )

        return await self.get_profile(user_id, fallback_email=fallback_email)

    async def list_searches(self, user_id: str, *, limit: int = 25) -> list[SearchHistoryItem]:
        client = self._require_client()
        capped = max(1, min(limit, 100))
        resp = await (
            client.table("search_queries")
            .select("id,query,role,freshness,status,execution_time_ms,created_at")
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .limit(capped)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        return [
            SearchHistoryItem(
                id=str(row["id"]),
                query=str(row["query"]),
                role=str(row["role"]),
                freshness=str(row["freshness"]),
                status=str(row["status"]),
                execution_time_ms=row.get("execution_time_ms"),
                created_at=str(row["created_at"]),
            )
            for row in rows
        ]

    async def get_search_detail(
        self,
        user_id: str,
        search_id: str,
        *,
        request_id: str,
    ) -> SearchHistoryDetailResponse | None:
        client = self._require_client()
        query_resp = await (
            client.table("search_queries")
            .select("id,user_id,query,role,freshness,status,execution_time_ms,created_at")
            .eq("id", search_id)
            .eq("user_id", user_id)
            .limit(1)
            .execute()
        )
        query_rows = getattr(query_resp, "data", None) or []
        if not query_rows:
            return None

        row = query_rows[0]
        # Defense-in-depth ownership check.
        if str(row.get("user_id")) != user_id:
            return None

        results_resp = await (
            client.table("search_results")
            .select(
                "id,title,url,publication_date,date_status,trust_score,"
                "relevance_score,why_it_fits,source_type"
            )
            .eq("query_id", search_id)
            .order("relevance_score", desc=True)
            .execute()
        )
        result_rows = getattr(results_resp, "data", None) or []

        return SearchHistoryDetailResponse(
            query=SearchHistoryItem(
                id=str(row["id"]),
                query=str(row["query"]),
                role=str(row["role"]),
                freshness=str(row["freshness"]),
                status=str(row["status"]),
                execution_time_ms=row.get("execution_time_ms"),
                created_at=str(row["created_at"]),
            ),
            results=[
                SearchHistoryResultItem(
                    id=str(r["id"]),
                    title=str(r["title"]),
                    url=str(r["url"]),
                    publication_date=r.get("publication_date"),
                    date_status=str(r.get("date_status") or "unknown"),
                    trust_score=r.get("trust_score"),
                    relevance_score=r.get("relevance_score"),
                    why_it_fits=r.get("why_it_fits"),
                    source_type=str(r.get("source_type") or "web"),
                )
                for r in result_rows
            ],
            request_id=request_id,
        )

    async def delete_search(self, user_id: str, search_id: str) -> bool:
        client = self._require_client()
        resp = await (
            client.table("search_queries")
            .delete()
            .eq("id", search_id)
            .eq("user_id", user_id)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        return len(rows) > 0

    async def list_retrievals(
        self,
        user_id: str,
        *,
        limit: int = 30,
    ) -> list[RetrievalHistoryItem]:
        client = self._require_client()
        capped = max(1, min(limit, 100))
        resp = await (
            client.table("retrieval_logs")
            .select("id,operation,url,slice_id,status,execution_time_ms,created_at")
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .limit(capped)
            .execute()
        )
        rows = getattr(resp, "data", None) or []

        # Batch check live snapshot validity for referenced canonical URLs.
        canonical_map: dict[str, str] = {}
        for row in rows:
            raw_url = row.get("url")
            if isinstance(raw_url, str) and raw_url.startswith(("http://", "https://")):
                canonical_map[raw_url] = canonicalize_url(raw_url)

        snapshot_by_canonical: dict[str, dict[str, Any]] = {}
        unique_canonicals = list(set(canonical_map.values()))
        if unique_canonicals:
            try:
                snap_resp = await (
                    client.table("inspected_pages")
                    .select("id,canonical_url,content_hash,expires_at")
                    .in_("canonical_url", unique_canonicals)
                    .execute()
                )
                for srow in getattr(snap_resp, "data", None) or []:
                    snapshot_by_canonical[str(srow["canonical_url"])] = srow
            except Exception as exc:
                logger.warning(
                    "Unable to enrich retrieval history with snapshot validity",
                    extra={"error_type": type(exc).__name__},
                )

        now = datetime.now(UTC)
        items: list[RetrievalHistoryItem] = []
        for row in rows:
            raw_url = row.get("url")
            canonical = canonical_map.get(raw_url) if isinstance(raw_url, str) else None
            snap = snapshot_by_canonical.get(canonical) if canonical else None
            expires_at_str = snap.get("expires_at") if snap else None
            expires_dt = _parse_iso(expires_at_str)
            is_valid = bool(snap and expires_dt and expires_dt > now)

            items.append(
                RetrievalHistoryItem(
                    id=str(row["id"]),
                    operation=str(row["operation"]),
                    url=raw_url,
                    slice_id=row.get("slice_id"),
                    status=str(row["status"]),
                    execution_time_ms=row.get("execution_time_ms"),
                    created_at=str(row["created_at"]),
                    snapshot_valid=is_valid,
                    snapshot_id=str(snap["id"]) if is_valid and snap else None,
                    content_hash=snap.get("content_hash") if is_valid and snap else None,
                    snapshot_expires_at=expires_at_str if snap else None,
                )
            )
        return items
