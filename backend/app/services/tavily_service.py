"""Tavily web discovery service using Tavily's documented REST API (`POST /search`).

Responsibilities:
- Web discovery and candidate URL retrieval.
- Normalized search result metadata (URL, domain, title, snippet, score, published_date).
- Freshness-aware discovery via `time_range`.
- Domain filtering via `include_domains` and `exclude_domains`.

Security guarantees:
- Authenticates via `Authorization: Bearer` header (never puts API key in URLs/logs).
- Enforces timeouts, limited retries with exponential backoff, and HTTP 429 `Retry-After`.
- Never fabricates search results when Tavily fails.
"""

from __future__ import annotations

import asyncio
import logging
import random
from typing import Any
from urllib.parse import urlparse

import httpx

from app.core.config import Settings
from app.core.errors import (
    AppError,
    ExternalServiceError,
    ProviderAuthError,
    ProviderNotConfiguredError,
    ProviderRateLimitError,
    ProviderResponseError,
    ProviderTimeoutError,
)
from app.schemas.integration_schemas import (
    FreshnessRange,
    ProviderVerificationResult,
    TavilyCandidate,
    TavilySearchRequest,
    TavilySearchResult,
)
from app.utils.time import elapsed_ms, monotonic_seconds

logger = logging.getLogger(__name__)

_RETRYABLE_STATUS_CODES = frozenset({429, 500, 502, 503, 504})

_FRESHNESS_TO_TIME_RANGE: dict[FreshnessRange, str | None] = {
    "any": None,
    "day": "day",
    "week": "week",
    "month": "month",
    "year": "year",
}


def _extract_domain(url: str) -> str:
    netloc = urlparse(url).netloc.lower()
    return netloc[4:] if netloc.startswith("www.") else netloc


def _parse_retry_after(header_value: str | None) -> int | None:
    if not header_value:
        return None
    stripped = header_value.strip()
    if stripped.isdigit():
        return max(1, min(60, int(stripped)))
    return None


def _clamp_score(raw: Any) -> float:
    try:
        value = float(raw)
    except (TypeError, ValueError):
        return 0.0
    return round(max(0.0, min(1.0, value)), 4)


class TavilyService:
    """Async web discovery adapter backed by Tavily's REST API."""

    def __init__(
        self,
        settings: Settings,
        http_client: httpx.AsyncClient | None = None,
    ) -> None:
        self._settings = settings
        self._http_client = http_client

    @property
    def configured(self) -> bool:
        return self._settings.tavily_configured

    def _backoff_delay(self, attempt: int, retry_after: int | None = None) -> float:
        if retry_after is not None:
            return float(min(retry_after, 10))
        base = self._settings.tavily_retry_backoff_seconds * (2**attempt)
        jitter = random.uniform(0.0, min(0.25, base * 0.25)) if base > 0 else 0.0
        return base + jitter

    async def _post_search(self, payload: dict[str, Any]) -> dict[str, Any]:
        api_key = self._settings.tavily_api_key_value
        if not api_key:
            raise ProviderNotConfiguredError("tavily")

        url = f"{self._settings.tavily_base_url}/search"
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        }
        timeout = httpx.Timeout(self._settings.tavily_timeout_seconds)
        max_retries = self._settings.tavily_max_retries

        owns_client = self._http_client is None
        client = self._http_client or httpx.AsyncClient(follow_redirects=False)

        try:
            for attempt in range(max_retries + 1):
                started_at = monotonic_seconds()
                try:
                    response = await client.post(
                        url,
                        json=payload,
                        headers=headers,
                        timeout=timeout,
                    )
                except httpx.TimeoutException as exc:
                    logger.warning(
                        "Tavily request timed out",
                        extra={
                            "provider": "tavily",
                            "attempt": attempt + 1,
                            "latency_ms": elapsed_ms(started_at),
                        },
                    )
                    if attempt < max_retries:
                        await asyncio.sleep(self._backoff_delay(attempt))
                        continue
                    raise ProviderTimeoutError(
                        "tavily",
                        self._settings.tavily_timeout_seconds,
                    ) from exc
                except httpx.RequestError as exc:
                    logger.warning(
                        "Tavily network error",
                        extra={
                            "provider": "tavily",
                            "attempt": attempt + 1,
                            "error_type": type(exc).__name__,
                        },
                    )
                    if attempt < max_retries:
                        await asyncio.sleep(self._backoff_delay(attempt))
                        continue
                    raise ExternalServiceError(
                        code="TAVILY_NETWORK_ERROR",
                        message="Failed to reach Tavily search API.",
                        status_code=502,
                        details={"provider": "tavily"},
                    ) from exc

                status_code = response.status_code
                if status_code in (401, 403):
                    logger.error(
                        "Tavily authentication failed",
                        extra={"provider": "tavily", "status_code": status_code},
                    )
                    raise ProviderAuthError("tavily", status_code=status_code)

                if status_code == 429:
                    retry_after = _parse_retry_after(response.headers.get("Retry-After"))
                    logger.warning(
                        "Tavily rate limit hit",
                        extra={
                            "provider": "tavily",
                            "attempt": attempt + 1,
                            "status_code": 429,
                            "retry_after_seconds": retry_after,
                        },
                    )
                    if attempt < max_retries:
                        await asyncio.sleep(self._backoff_delay(attempt, retry_after))
                        continue
                    raise ProviderRateLimitError("tavily", retry_after=retry_after)

                if status_code in _RETRYABLE_STATUS_CODES:
                    logger.warning(
                        "Tavily transient upstream error",
                        extra={
                            "provider": "tavily",
                            "attempt": attempt + 1,
                            "status_code": status_code,
                        },
                    )
                    if attempt < max_retries:
                        await asyncio.sleep(self._backoff_delay(attempt))
                        continue
                    raise ExternalServiceError(
                        code="TAVILY_UPSTREAM_ERROR",
                        message="Tavily search API returned a server error.",
                        status_code=502,
                        details={"provider": "tavily", "upstream_status": status_code},
                    )

                if status_code >= 400:
                    raise ProviderResponseError(
                        provider="tavily",
                        message=f"Tavily search API rejected the request (HTTP {status_code}).",
                        upstream_status=status_code,
                    )

                try:
                    data = response.json()
                except ValueError as exc:
                    raise ProviderResponseError(
                        provider="tavily",
                        message="Tavily returned non-JSON response content.",
                        upstream_status=status_code,
                    ) from exc

                if not isinstance(data, dict) or not isinstance(data.get("results"), list):
                    raise ProviderResponseError(
                        provider="tavily",
                        message="Tavily response is missing the expected 'results' list.",
                        upstream_status=status_code,
                    )

                logger.info(
                    "Tavily search completed",
                    extra={
                        "provider": "tavily",
                        "attempt": attempt + 1,
                        "status_code": status_code,
                        "result_count": len(data["results"]),
                        "latency_ms": elapsed_ms(started_at),
                    },
                )
                return data
        finally:
            if owns_client:
                await client.aclose()

        raise ExternalServiceError(
            code="TAVILY_UPSTREAM_ERROR",
            message="Tavily search request failed after retries.",
            status_code=502,
        )

    async def discover(self, request: TavilySearchRequest) -> TavilySearchResult:
        """Discover candidate web sources with optional freshness and domain filters."""
        time_range = _FRESHNESS_TO_TIME_RANGE[request.freshness]
        payload: dict[str, Any] = {
            "query": request.query,
            "topic": request.topic,
            "search_depth": request.search_depth,
            "max_results": request.max_results,
            "include_answer": False,
            "include_raw_content": False,
        }
        if time_range is not None:
            payload["time_range"] = time_range
        if request.include_domains:
            payload["include_domains"] = request.include_domains
        if request.exclude_domains:
            payload["exclude_domains"] = request.exclude_domains

        started_at = monotonic_seconds()
        data = await self._post_search(payload)

        candidates: list[TavilyCandidate] = []
        for item in data["results"]:
            if not isinstance(item, dict):
                continue
            raw_url = str(item.get("url", "")).strip()
            if not raw_url.startswith(("http://", "https://")):
                continue
            title = str(item.get("title") or raw_url).strip()
            snippet = str(item.get("content") or item.get("snippet") or "").strip()
            published_date = item.get("published_date")
            candidates.append(
                TavilyCandidate(
                    url=raw_url,
                    domain=_extract_domain(raw_url),
                    title=title,
                    snippet=snippet,
                    score=_clamp_score(item.get("score", 0.0)),
                    published_date=str(published_date).strip() if published_date else None,
                )
            )

        return TavilySearchResult(
            query=request.query,
            topic=request.topic,
            time_range=time_range,
            results=candidates,
            response_time_ms=elapsed_ms(started_at),
            total_results=len(candidates),
        )

    async def verify_credentials(self) -> ProviderVerificationResult:
        """Verify live Tavily connectivity and credentials when configured."""
        if not self.configured:
            return ProviderVerificationResult(
                provider="tavily",
                configured=False,
                verified=False,
                message="TAVILY_API_KEY is not configured.",
            )

        started_at = monotonic_seconds()
        try:
            await self.discover(
                TavilySearchRequest(
                    query="FastAPI official documentation",
                    max_results=1,
                    search_depth="basic",
                )
            )
            return ProviderVerificationResult(
                provider="tavily",
                configured=True,
                verified=True,
                latency_ms=elapsed_ms(started_at),
                message="Tavily credentials verified successfully.",
            )
        except AppError as exc:
            return ProviderVerificationResult(
                provider="tavily",
                configured=True,
                verified=False,
                latency_ms=elapsed_ms(started_at),
                message=f"Verification failed ({exc.code}).",
            )
