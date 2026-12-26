"""Repository for shared INSPECT snapshots and slices (Supabase + TTL cache fallback)."""

from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import UTC, datetime

from app.core.cache import AsyncTTLCache
from app.core.supabase import SupabaseManager
from app.repositories.base import BaseRepository
from app.schemas.inspect import (
    HeadingNode,
    InspectSnapshotRecord,
    InspectSourceMetadata,
    InspectWarning,
    StoredPageSlice,
)

logger = logging.getLogger(__name__)


def _parse_iso_datetime(value: str | None) -> datetime | None:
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


def _is_snapshot_expired(expires_at: str | None, *, now: datetime) -> bool:
    parsed = _parse_iso_datetime(expires_at)
    if parsed is None:
        return False
    return parsed <= now


@dataclass(frozen=True)
class SliceLookupResult:
    """Result of a single-slice lookup for OPEN without loading unrelated slices."""

    found_snapshot: bool
    is_expired: bool = False
    cache_hit: bool = False
    snapshot_id: str | None = None
    source_url: str | None = None
    canonical_url: str | None = None
    content_hash: str | None = None
    extracted_at: str | None = None
    expires_at: str | None = None
    total_slice_count: int | None = None
    slice_item: StoredPageSlice | None = None


class InspectRepository(BaseRepository):
    """Persists and retrieves extraction snapshots shared by INSPECT and OPEN."""

    def __init__(
        self,
        supabase_manager: SupabaseManager,
        cache: AsyncTTLCache[InspectSnapshotRecord],
    ) -> None:
        super().__init__(supabase_manager)
        self._cache = cache

    async def get_fresh_snapshot(self, canonical_url: str) -> InspectSnapshotRecord | None:
        """Return a non-expired snapshot from memory cache or Supabase."""
        now = datetime.now(UTC)
        cached = await self._cache.get(canonical_url)
        if cached is not None:
            if not _is_snapshot_expired(cached.metadata.expires_at, now=now):
                return cached
            # Snapshot expired logically even if monotonic TTL hasn't elapsed.
            return None

        if self.client is None:
            return None

        try:
            now_iso = datetime.now(UTC).isoformat()
            page_resp = await (
                self.client.table("inspected_pages")
                .select("*")
                .eq("canonical_url", canonical_url)
                .gt("expires_at", now_iso)
                .limit(1)
                .execute()
            )
            page_rows = getattr(page_resp, "data", None) or []
            if not page_rows:
                return None

            row = page_rows[0]
            page_id = str(row["id"])
            slice_resp = await (
                self.client.table("page_slices")
                .select("*")
                .eq("page_id", page_id)
                .order("position")
                .execute()
            )
            slice_rows = getattr(slice_resp, "data", None) or []

            raw_meta = row.get("metadata") or {}
            metadata = InspectSourceMetadata(
                url=row["url"],
                canonical_url=row["canonical_url"],
                domain=raw_meta.get("domain", ""),
                description=raw_meta.get("description"),
                author=raw_meta.get("author"),
                publication_date=raw_meta.get("publication_date"),
                date_status=raw_meta.get("date_status", "unknown"),
                language=raw_meta.get("language"),
                http_status=raw_meta.get("http_status"),
                content_type=raw_meta.get("content_type"),
                raw_bytes=raw_meta.get("raw_bytes", 0),
                estimated_full_page_tokens=raw_meta.get("estimated_full_page_tokens", 0),
                content_hash=row["content_hash"],
                extracted_at=row["extracted_at"],
                expires_at=row["expires_at"],
            )
            headings = [
                HeadingNode.model_validate(h)
                for h in raw_meta.get("heading_hierarchy", [])
                if isinstance(h, dict)
            ]
            warnings = [
                InspectWarning.model_validate(w)
                for w in (row.get("warnings") or [])
                if isinstance(w, dict)
            ]
            slices = [
                StoredPageSlice(
                    slice_id=s["slice_id"],
                    heading=s.get("heading") or s["slice_id"],
                    type=s["slice_type"],
                    position=s["position"],
                    short_description=str((s.get("content") or {}).get("short_description", "")),
                    relevance_score=float(s.get("relevance_score") or 0.0),
                    extraction_status=(s.get("content") or {}).get(
                        "extraction_status", "extracted"
                    ),
                    content=s.get("content") or {},
                )
                for s in slice_rows
            ]

            snapshot = InspectSnapshotRecord(
                snapshot_id=page_id,
                url=row["url"],
                canonical_url=row["canonical_url"],
                page_title=row.get("page_title"),
                extraction_status=row["extraction_status"],
                metadata=metadata,
                heading_hierarchy=headings,
                slices=slices,
                warnings=warnings,
            )
            await self._cache.set(canonical_url, snapshot)
            return snapshot
        except Exception as exc:
            logger.warning(
                "Failed to load inspected_pages snapshot from Supabase",
                extra={"error_type": type(exc).__name__},
            )
            return None

    async def save_snapshot(self, snapshot: InspectSnapshotRecord) -> InspectSnapshotRecord:
        """Persist snapshot + slices to Supabase (when configured) and shared cache."""
        saved_snapshot = snapshot

        if self.client is not None:
            try:
                db_meta = snapshot.metadata.model_dump()
                db_meta["heading_hierarchy"] = [
                    h.model_dump() for h in snapshot.heading_hierarchy
                ]
                page_upsert = await (
                    self.client.table("inspected_pages")
                    .upsert(
                        {
                            "url": snapshot.url,
                            "canonical_url": snapshot.canonical_url,
                            "page_title": snapshot.page_title,
                            "content_hash": snapshot.metadata.content_hash,
                            "extraction_status": snapshot.extraction_status,
                            "metadata": db_meta,
                            "warnings": [w.model_dump() for w in snapshot.warnings],
                            "extracted_at": snapshot.metadata.extracted_at,
                            "expires_at": snapshot.metadata.expires_at,
                        },
                        on_conflict="canonical_url",
                    )
                    .execute()
                )
                rows = getattr(page_upsert, "data", None) or []
                if rows:
                    page_id = str(rows[0]["id"])
                    saved_snapshot = snapshot.model_copy(update={"snapshot_id": page_id})

                    # Replace slice rows for this snapshot so IDs/positions stay consistent.
                    await (
                        self.client.table("page_slices")
                        .delete()
                        .eq("page_id", page_id)
                        .execute()
                    )
                    if snapshot.slices:
                        slice_payloads = [
                            {
                                "page_id": page_id,
                                "slice_id": s.slice_id,
                                "heading": s.heading,
                                "slice_type": s.type,
                                "position": s.position,
                                "relevance_score": s.relevance_score,
                                "content": {
                                    **s.content,
                                    "short_description": s.short_description,
                                    "extraction_status": s.extraction_status,
                                },
                            }
                            for s in snapshot.slices
                        ]
                        await self.client.table("page_slices").insert(slice_payloads).execute()
            except Exception as exc:
                logger.warning(
                    "Failed to persist INSPECT snapshot to Supabase",
                    extra={"error_type": type(exc).__name__},
                )

        await self._cache.set(saved_snapshot.canonical_url, saved_snapshot)
        return saved_snapshot

    async def get_slice(
        self,
        canonical_url: str,
        slice_id: str,
    ) -> tuple[InspectSnapshotRecord, StoredPageSlice] | None:
        """Retrieve a specific slice from a cached/persisted snapshot for OPEN."""
        snapshot = await self.get_fresh_snapshot(canonical_url)
        if snapshot is None:
            return None
        for item in snapshot.slices:
            if item.slice_id == slice_id:
                return snapshot, item
        return None

    async def lookup_slice(
        self,
        canonical_url: str,
        slice_id: str,
    ) -> SliceLookupResult:
        """Optimized O(1) lookup for OPEN that distinguishes missing vs expired snapshots.

        Checks the shared in-memory snapshot cache first; on a miss, queries Supabase
        for only the matching `inspected_pages` metadata row (via unique `canonical_url`)
        and the single requested `page_slices` row (via unique `(page_id, slice_id)`).
        """
        now = datetime.now(UTC)
        cached = await self._cache.get(canonical_url)
        if cached is not None:
            expired = _is_snapshot_expired(cached.metadata.expires_at, now=now)
            matched = next((s for s in cached.slices if s.slice_id == slice_id), None)
            return SliceLookupResult(
                found_snapshot=True,
                is_expired=expired,
                cache_hit=True,
                snapshot_id=cached.snapshot_id,
                source_url=cached.url,
                canonical_url=cached.canonical_url,
                content_hash=cached.metadata.content_hash,
                extracted_at=cached.metadata.extracted_at,
                expires_at=cached.metadata.expires_at,
                total_slice_count=len(cached.slices),
                slice_item=None if expired else matched,
            )

        if self.client is None:
            return SliceLookupResult(found_snapshot=False)

        try:
            page_resp = await (
                self.client.table("inspected_pages")
                .select("id,url,canonical_url,content_hash,extracted_at,expires_at")
                .eq("canonical_url", canonical_url)
                .limit(1)
                .execute()
            )
            page_rows = getattr(page_resp, "data", None) or []
            if not page_rows:
                return SliceLookupResult(found_snapshot=False)

            page_row = page_rows[0]
            page_id = str(page_row["id"])
            expired = _is_snapshot_expired(page_row.get("expires_at"), now=now)
            if expired:
                return SliceLookupResult(
                    found_snapshot=True,
                    is_expired=True,
                    cache_hit=False,
                    snapshot_id=page_id,
                    source_url=page_row["url"],
                    canonical_url=page_row["canonical_url"],
                    content_hash=page_row.get("content_hash"),
                    extracted_at=page_row.get("extracted_at"),
                    expires_at=page_row.get("expires_at"),
                    slice_item=None,
                )

            slice_resp = await (
                self.client.table("page_slices")
                .select("slice_id,heading,slice_type,position,relevance_score,content")
                .eq("page_id", page_id)
                .eq("slice_id", slice_id)
                .limit(1)
                .execute()
            )
            slice_rows = getattr(slice_resp, "data", None) or []
            matched_slice: StoredPageSlice | None = None
            if slice_rows:
                s = slice_rows[0]
                content = s.get("content") or {}
                matched_slice = StoredPageSlice(
                    slice_id=s["slice_id"],
                    heading=s.get("heading") or s["slice_id"],
                    type=s["slice_type"],
                    position=s["position"],
                    short_description=str(content.get("short_description", "")),
                    relevance_score=float(s.get("relevance_score") or 0.0),
                    extraction_status=content.get("extraction_status", "extracted"),
                    content=content,
                )

            return SliceLookupResult(
                found_snapshot=True,
                is_expired=False,
                cache_hit=False,
                snapshot_id=page_id,
                source_url=page_row["url"],
                canonical_url=page_row["canonical_url"],
                content_hash=page_row.get("content_hash"),
                extracted_at=page_row.get("extracted_at"),
                expires_at=page_row.get("expires_at"),
                slice_item=matched_slice,
            )
        except Exception as exc:
            logger.warning(
                "Failed to lookup slice from Supabase",
                extra={"error_type": type(exc).__name__},
            )
            return SliceLookupResult(found_snapshot=False)
