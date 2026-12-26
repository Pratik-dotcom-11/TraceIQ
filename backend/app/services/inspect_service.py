"""Service orchestrating the INSPECT engine (POST /api/v1/inspect)."""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, datetime, timedelta

from app.core.config import Settings
from app.repositories.inspect_repository import InspectRepository, SliceLookupResult
from app.repositories.retrieval_log_repository import RetrievalLogRepository
from app.schemas.inspect import (
    InspectRequest,
    InspectResponse,
    InspectSnapshotRecord,
    InspectSourceMetadata,
    PageSliceSummary,
)
from app.services.find_scoring import evaluate_query_coverage
from app.services.html_extractor import extract_page
from app.services.http_fetcher import SafeHttpFetcher
from app.utils.time import elapsed_ms, monotonic_seconds
from app.utils.urls import canonicalize_url, extract_domain

logger = logging.getLogger(__name__)


def _to_summaries(
    snapshot: InspectSnapshotRecord,
    query: str | None,
) -> list[PageSliceSummary]:
    """Build lightweight slice summaries, re-scoring against `query` if provided."""
    summaries: list[PageSliceSummary] = []
    for item in snapshot.slices:
        if query:
            text_for_score = item.short_description
            if isinstance(item.content.get("text"), str):
                text_for_score = f"{item.short_description} {item.content['text'][:1500]}"
            score = evaluate_query_coverage(query, item.heading, text_for_score)
        else:
            score = item.relevance_score

        summaries.append(
            PageSliceSummary(
                slice_id=item.slice_id,
                heading=item.heading,
                type=item.type,
                position=item.position,
                short_description=item.short_description,
                relevance_score=score,
                extraction_status=item.extraction_status,
            )
        )
    return summaries


class InspectService:
    """Fetches, parses, scores, caches, and persists webpage structure snapshots."""

    def __init__(
        self,
        *,
        settings: Settings,
        fetcher: SafeHttpFetcher,
        repository: InspectRepository,
        retrieval_log_repository: RetrievalLogRepository | None = None,
    ) -> None:
        self._settings = settings
        self._fetcher = fetcher
        self._repo = repository
        self._log_repo = retrieval_log_repository

    async def _log_inspect(
        self,
        *,
        user_id: str | None,
        url: str,
        duration_ms: float,
    ) -> None:
        if self._log_repo is None or not user_id:
            return
        await self._log_repo.log_event(
            user_id=user_id,
            operation="inspect",
            url=url,
            slice_id=None,
            status="success",
            execution_time_ms=duration_ms,
        )

    async def inspect(
        self,
        request: InspectRequest,
        *,
        request_id: str,
        user_id: str | None = None,
    ) -> InspectResponse:
        """Analyze a webpage and return structured slices without full page content."""
        started_at = monotonic_seconds()
        canonical_url = canonicalize_url(request.url)

        if not request.force_refresh:
            cached = await self._repo.get_fresh_snapshot(canonical_url)
            if cached is not None:
                duration_ms = elapsed_ms(started_at)
                await self._log_inspect(
                    user_id=user_id,
                    url=cached.url,
                    duration_ms=duration_ms,
                )
                logger.info(
                    "INSPECT cache hit",
                    extra={"slice_count": len(cached.slices), "duration_ms": duration_ms},
                )
                return InspectResponse(
                    request_id=request_id,
                    snapshot_id=cached.snapshot_id,
                    page_title=cached.page_title,
                    extraction_status=cached.extraction_status,
                    metadata=cached.metadata,
                    heading_hierarchy=cached.heading_hierarchy,
                    slices=_to_summaries(cached, request.query),
                    warnings=cached.warnings,
                    cache_hit=True,
                    execution_time_ms=duration_ms,
                )

        fetched = await self._fetcher.fetch_html(request.url)
        final_canonical = canonicalize_url(fetched.final_url)
        extracted = extract_page(fetched.html, query=request.query)

        now = datetime.now(UTC)
        ttl_seconds = max(60, self._settings.cache_ttl_seconds)
        expires_at = now + timedelta(seconds=ttl_seconds)

        metadata = InspectSourceMetadata(
            url=fetched.final_url,
            canonical_url=final_canonical,
            domain=extract_domain(fetched.final_url),
            description=extracted.description,
            author=extracted.author,
            publication_date=extracted.publication_date,
            date_status=extracted.date_status,
            language=extracted.language,
            http_status=fetched.status_code,
            content_type=fetched.content_type,
            raw_bytes=fetched.raw_bytes,
            estimated_full_page_tokens=extracted.estimated_full_page_tokens,
            content_hash=fetched.content_hash,
            extracted_at=now.isoformat(),
            expires_at=expires_at.isoformat(),
        )

        snapshot = InspectSnapshotRecord(
            snapshot_id=str(uuid.uuid4()),
            url=fetched.final_url,
            canonical_url=final_canonical,
            page_title=extracted.page_title,
            extraction_status=extracted.extraction_status,
            metadata=metadata,
            heading_hierarchy=extracted.heading_hierarchy,
            slices=extracted.slices,
            warnings=extracted.warnings,
        )
        saved = await self._repo.save_snapshot(snapshot)

        duration_ms = elapsed_ms(started_at)
        await self._log_inspect(
            user_id=user_id,
            url=saved.url,
            duration_ms=duration_ms,
        )
        logger.info(
            "INSPECT completed",
            extra={
                "extraction_status": saved.extraction_status,
                "slice_count": len(saved.slices),
                "warning_count": len(saved.warnings),
                "duration_ms": duration_ms,
            },
        )

        return InspectResponse(
            request_id=request_id,
            snapshot_id=saved.snapshot_id,
            page_title=saved.page_title,
            extraction_status=saved.extraction_status,
            metadata=saved.metadata,
            heading_hierarchy=saved.heading_hierarchy,
            slices=_to_summaries(saved, request.query),
            warnings=saved.warnings,
            cache_hit=False,
            execution_time_ms=duration_ms,
        )

    async def lookup_slice_for_open(
        self,
        url: str,
        slice_id: str,
    ) -> SliceLookupResult:
        """Delegate optimized snapshot+slice lookup directly through the INSPECT service."""
        canonical_url = canonicalize_url(url)
        return await self._repo.lookup_slice(canonical_url, slice_id)

    async def fetch_live_content_hash(self, url: str) -> str:
        """Re-fetch the page through INSPECT's SSRF-safe fetcher and return its content hash."""
        fetched = await self._fetcher.fetch_html(url)
        return fetched.content_hash
