"""Service orchestrating exact slice retrieval for POST /api/v1/open."""

from __future__ import annotations

import logging
import re
from typing import Any

from app.core.errors import AppError, NotFoundError
from app.repositories.retrieval_log_repository import RetrievalLogRepository, RetrievalStatus
from app.schemas.inspect import StoredPageSlice
from app.schemas.open import (
    ChartDataset,
    ChartSliceResponse,
    DataStatus,
    OpenRequest,
    OpenResponse,
    SectionSliceResponse,
    TableSliceResponse,
)
from app.services.inspect_service import InspectService
from app.utils.time import elapsed_ms, monotonic_seconds, utc_now_iso

logger = logging.getLogger(__name__)

_HEX_HASH_RE = re.compile(r"^[0-9a-fA-F]{16,128}$")


def _build_section_response(
    *,
    request_id: str,
    slice_item: StoredPageSlice,
    source_url: str,
    retrieval_timestamp: str,
    snapshot_id: str,
    content_hash: str,
    cache_hit: bool,
    execution_time_ms: float,
) -> SectionSliceResponse:
    content = slice_item.content or {}
    raw_text = content.get("text")
    reason = content.get("reason")

    if slice_item.extraction_status == "unavailable" or raw_text is None:
        data_status: DataStatus = "unavailable"
        text_value: str | None = None
        unavailable_reason = str(reason) if reason else "section_content_unavailable"
    elif not isinstance(raw_text, str):
        data_status = "unavailable"
        text_value = None
        unavailable_reason = "invalid_section_payload"
    elif not raw_text.strip():
        data_status = "empty"
        text_value = ""
        unavailable_reason = None
    elif slice_item.extraction_status == "partial":
        data_status = "partial"
        text_value = raw_text
        unavailable_reason = str(reason) if reason else None
    else:
        data_status = "available"
        text_value = raw_text
        unavailable_reason = None

    return SectionSliceResponse(
        request_id=request_id,
        slice_id=slice_item.slice_id,
        heading=slice_item.heading,
        text=text_value,
        source_url=source_url,
        retrieval_timestamp=retrieval_timestamp,
        snapshot_id=snapshot_id,
        content_hash=content_hash,
        data_status=data_status,
        extraction_status=slice_item.extraction_status,
        unavailable_reason=unavailable_reason,
        cache_hit=cache_hit,
        execution_time_ms=execution_time_ms,
    )


def _build_table_response(
    *,
    request_id: str,
    slice_item: StoredPageSlice,
    source_url: str,
    retrieval_timestamp: str,
    snapshot_id: str,
    content_hash: str,
    cache_hit: bool,
    execution_time_ms: float,
) -> TableSliceResponse:
    content = slice_item.content or {}
    raw_headers = content.get("headers")
    raw_rows = content.get("rows")
    caption = content.get("caption")
    reason = content.get("reason")

    if slice_item.extraction_status == "unavailable" or (
        raw_headers is None and raw_rows is None
    ):
        data_status: DataStatus = "unavailable"
        columns: list[str] | None = None
        rows: list[list[str]] | None = None
        unavailable_reason = str(reason) if reason else "table_content_unavailable"
    else:
        columns = [str(col) for col in raw_headers] if isinstance(raw_headers, list) else []
        rows = [
            [str(cell) for cell in row]
            for row in raw_rows
            if isinstance(row, list)
        ] if isinstance(raw_rows, list) else []

        if not columns and not rows:
            data_status = "empty"
            unavailable_reason = None
        elif columns and not rows:
            data_status = "empty"
            unavailable_reason = None
        elif not columns and rows:
            data_status = "partial"
            unavailable_reason = "table_headers_missing"
        elif slice_item.extraction_status == "partial":
            data_status = "partial"
            unavailable_reason = str(reason) if reason else None
        else:
            data_status = "available"
            unavailable_reason = None

    return TableSliceResponse(
        request_id=request_id,
        slice_id=slice_item.slice_id,
        heading=slice_item.heading,
        columns=columns,
        rows=rows,
        caption=str(caption) if isinstance(caption, str) and caption else None,
        source_url=source_url,
        retrieval_timestamp=retrieval_timestamp,
        snapshot_id=snapshot_id,
        content_hash=content_hash,
        data_status=data_status,
        extraction_status=slice_item.extraction_status,
        unavailable_reason=unavailable_reason,
        cache_hit=cache_hit,
        execution_time_ms=execution_time_ms,
    )


def _extract_chart_fields(
    content: dict[str, Any],
) -> tuple[str | None, list[str] | None, list[ChartDataset] | None, str | None]:
    structured = content.get("structured_data")
    source = structured if isinstance(structured, dict) else content

    chart_type_raw = source.get("chart_type") or content.get("chart_type") or content.get("element")
    chart_type = str(chart_type_raw) if chart_type_raw else None
    unit_raw = source.get("unit") if source.get("unit") is not None else content.get("unit")
    unit = str(unit_raw) if unit_raw is not None else None

    if not isinstance(structured, dict):
        return chart_type, None, None, unit

    labels_raw = source.get("labels")
    datasets_raw = source.get("datasets")
    if not isinstance(labels_raw, list) or not isinstance(datasets_raw, list):
        return chart_type, None, None, unit

    labels = [str(label) for label in labels_raw]
    datasets: list[ChartDataset] = []
    for ds in datasets_raw:
        if not isinstance(ds, dict) or not isinstance(ds.get("data"), list):
            continue
        ds_unit = ds.get("unit")
        datasets.append(
            ChartDataset(
                label=str(ds["label"]) if ds.get("label") is not None else None,
                data=list(ds["data"]),
                unit=str(ds_unit) if ds_unit is not None else unit,
                metadata=ds.get("metadata") if isinstance(ds.get("metadata"), dict) else {},
            )
        )
    return chart_type, labels, datasets, unit


def _build_chart_response(
    *,
    request_id: str,
    slice_item: StoredPageSlice,
    source_url: str,
    retrieval_timestamp: str,
    snapshot_id: str,
    content_hash: str,
    cache_hit: bool,
    execution_time_ms: float,
) -> ChartSliceResponse:
    content = slice_item.content or {}
    reason = content.get("reason")
    chart_type, labels, datasets, unit = _extract_chart_fields(content)

    if slice_item.extraction_status == "unavailable" or labels is None or datasets is None:
        data_status: DataStatus = (
            "partial"
            if slice_item.extraction_status == "partial" and labels is not None
            else "unavailable"
        )
        labels = None if data_status == "unavailable" else labels
        datasets = None if data_status == "unavailable" else datasets
        unavailable_reason = str(reason) if reason else "chart_data_unavailable"
    elif len(labels) == 0 and len(datasets) == 0:
        data_status = "empty"
        unavailable_reason = None
    elif slice_item.extraction_status == "partial":
        data_status = "partial"
        unavailable_reason = str(reason) if reason else None
    else:
        data_status = "available"
        unavailable_reason = None

    return ChartSliceResponse(
        request_id=request_id,
        slice_id=slice_item.slice_id,
        heading=slice_item.heading,
        chart_type=chart_type,
        labels=labels,
        datasets=datasets,
        unit=unit,
        source_url=source_url,
        retrieval_timestamp=retrieval_timestamp,
        snapshot_id=snapshot_id,
        content_hash=content_hash,
        data_status=data_status,
        extraction_status=slice_item.extraction_status,
        unavailable_reason=unavailable_reason,
        cache_hit=cache_hit,
        execution_time_ms=execution_time_ms,
    )


class OpenService:
    """Retrieves exact section, table, or chart slices directly from INSPECT snapshots."""

    def __init__(
        self,
        *,
        inspect_service: InspectService,
        retrieval_log_repository: RetrievalLogRepository,
    ) -> None:
        self._inspect_service = inspect_service
        self._log_repo = retrieval_log_repository

    async def _record_log(
        self,
        *,
        user_id: str | None,
        url: str,
        slice_id: str,
        status: RetrievalStatus,
        duration_ms: float,
        cache_hit: bool,
    ) -> None:
        logger.info(
            "OPEN completed",
            extra={
                "operation": "open",
                "slice_id": slice_id,
                "status": status,
                "cache_hit": cache_hit,
                "duration_ms": duration_ms,
            },
        )
        await self._log_repo.log_event(
            user_id=user_id,
            operation="open",
            url=url,
            slice_id=slice_id,
            status=status,
            execution_time_ms=duration_ms,
        )

    async def open_slice(
        self,
        request: OpenRequest,
        *,
        request_id: str,
        user_id: str | None = None,
    ) -> OpenResponse:
        """Validate snapshot freshness & integrity and return only the requested slice."""
        started_at = monotonic_seconds()
        lookup = await self._inspect_service.lookup_slice_for_open(
            request.url,
            request.slice_id,
        )

        if not lookup.found_snapshot:
            duration_ms = elapsed_ms(started_at)
            await self._record_log(
                user_id=user_id,
                url=request.url,
                slice_id=request.slice_id,
                status="not_found",
                duration_ms=duration_ms,
                cache_hit=False,
            )
            raise NotFoundError(
                code="SNAPSHOT_NOT_FOUND",
                message=(
                    "No inspected snapshot found for this URL. "
                    "Call POST /api/v1/inspect first to generate slice IDs."
                ),
                details={"url": request.url, "slice_id": request.slice_id},
            )

        if lookup.is_expired:
            duration_ms = elapsed_ms(started_at)
            await self._record_log(
                user_id=user_id,
                url=lookup.source_url or request.url,
                slice_id=request.slice_id,
                status="error",
                duration_ms=duration_ms,
                cache_hit=lookup.cache_hit,
            )
            raise AppError(
                code="SNAPSHOT_EXPIRED",
                message=(
                    "The inspected snapshot for this URL has expired. "
                    "Re-run POST /api/v1/inspect to obtain fresh slice IDs."
                ),
                status_code=410,
                details={
                    "url": lookup.source_url or request.url,
                    "snapshot_id": lookup.snapshot_id,
                    "expires_at": lookup.expires_at,
                },
            )

        content_hash = lookup.content_hash or ""
        if not _HEX_HASH_RE.match(content_hash):
            duration_ms = elapsed_ms(started_at)
            await self._record_log(
                user_id=user_id,
                url=lookup.source_url or request.url,
                slice_id=request.slice_id,
                status="error",
                duration_ms=duration_ms,
                cache_hit=lookup.cache_hit,
            )
            raise AppError(
                code="SNAPSHOT_INTEGRITY_ERROR",
                message=(
                    "Snapshot content hash is missing or invalid. "
                    "Re-run POST /api/v1/inspect."
                ),
                status_code=409,
                details={"snapshot_id": lookup.snapshot_id},
            )

        if request.snapshot_id and lookup.snapshot_id != request.snapshot_id:
            duration_ms = elapsed_ms(started_at)
            await self._record_log(
                user_id=user_id,
                url=lookup.source_url or request.url,
                slice_id=request.slice_id,
                status="error",
                duration_ms=duration_ms,
                cache_hit=lookup.cache_hit,
            )
            raise AppError(
                code="SNAPSHOT_MISMATCH",
                message=(
                    "This URL has a newer snapshot than the requested snapshot_id. "
                    "Re-run POST /api/v1/inspect to obtain current slice IDs."
                ),
                status_code=409,
                details={
                    "expected_snapshot_id": request.snapshot_id,
                    "current_snapshot_id": lookup.snapshot_id,
                },
            )

        if request.expected_content_hash and content_hash.lower() != (
            request.expected_content_hash.lower()
        ):
            duration_ms = elapsed_ms(started_at)
            await self._record_log(
                user_id=user_id,
                url=lookup.source_url or request.url,
                slice_id=request.slice_id,
                status="error",
                duration_ms=duration_ms,
                cache_hit=lookup.cache_hit,
            )
            raise AppError(
                code="CONTENT_CHANGED",
                message=(
                    "Webpage content hash changed since inspection. "
                    "Old slice IDs are rejected; re-run POST /api/v1/inspect."
                ),
                status_code=409,
                details={
                    "snapshot_id": lookup.snapshot_id,
                    "expected_content_hash": request.expected_content_hash,
                    "current_content_hash": content_hash,
                },
            )

        if request.verify_live:
            live_hash = await self._inspect_service.fetch_live_content_hash(
                lookup.source_url or request.url
            )
            if live_hash.lower() != content_hash.lower():
                duration_ms = elapsed_ms(started_at)
                await self._record_log(
                    user_id=user_id,
                    url=lookup.source_url or request.url,
                    slice_id=request.slice_id,
                    status="error",
                    duration_ms=duration_ms,
                    cache_hit=lookup.cache_hit,
                )
                raise AppError(
                    code="CONTENT_CHANGED",
                    message=(
                        "Live webpage content changed since inspection. "
                        "Refusing to reuse outdated slice IDs; re-run POST /api/v1/inspect."
                    ),
                    status_code=409,
                    details={
                        "snapshot_id": lookup.snapshot_id,
                        "snapshot_content_hash": content_hash,
                        "live_content_hash": live_hash,
                    },
                )

        if lookup.slice_item is None:
            duration_ms = elapsed_ms(started_at)
            await self._record_log(
                user_id=user_id,
                url=lookup.source_url or request.url,
                slice_id=request.slice_id,
                status="not_found",
                duration_ms=duration_ms,
                cache_hit=lookup.cache_hit,
            )
            details: dict[str, Any] = {
                "url": lookup.source_url or request.url,
                "slice_id": request.slice_id,
                "snapshot_id": lookup.snapshot_id,
            }
            if lookup.total_slice_count is not None:
                details["available_slice_count"] = lookup.total_slice_count
            raise NotFoundError(
                code="SLICE_NOT_FOUND",
                message=(
                    f"Slice '{request.slice_id}' does not exist in the current snapshot. "
                    "Call POST /api/v1/inspect to list valid slice IDs."
                ),
                details=details,
            )

        slice_item = lookup.slice_item
        source_url = lookup.source_url or request.url
        snapshot_id = lookup.snapshot_id or "unknown"
        retrieval_timestamp = utc_now_iso()
        duration_ms = elapsed_ms(started_at)

        await self._record_log(
            user_id=user_id,
            url=source_url,
            slice_id=slice_item.slice_id,
            status="success",
            duration_ms=duration_ms,
            cache_hit=lookup.cache_hit,
        )

        common_kwargs = {
            "request_id": request_id,
            "slice_item": slice_item,
            "source_url": source_url,
            "retrieval_timestamp": retrieval_timestamp,
            "snapshot_id": snapshot_id,
            "content_hash": content_hash,
            "cache_hit": lookup.cache_hit,
            "execution_time_ms": duration_ms,
        }

        if slice_item.type == "section":
            return _build_section_response(**common_kwargs)
        if slice_item.type == "table":
            return _build_table_response(**common_kwargs)
        return _build_chart_response(**common_kwargs)
