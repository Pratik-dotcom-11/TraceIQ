"""SSRF-safe asynchronous HTTP fetcher with robots.txt, redirect, and size guards."""

from __future__ import annotations

import asyncio
import hashlib
import logging
from dataclasses import dataclass
from urllib.parse import urljoin, urlparse
from urllib.robotparser import RobotFileParser

import httpx

from app.core.config import Settings
from app.core.errors import AppError
from app.utils.ssrf import DNSResolver, validate_url_for_fetch

logger = logging.getLogger(__name__)

_USER_AGENT = "TraceIQBot/0.1 (+https://github.com/Pratik-dotcom-11/TraceIQ)"
_ALLOWED_CONTENT_TYPES = frozenset({"text/html", "application/xhtml+xml"})
_MAX_REDIRECTS = 5
_REDIRECT_STATUSES = frozenset({301, 302, 303, 307, 308})


@dataclass(frozen=True)
class FetchedPage:
    """Validated HTML payload retrieved from a public webpage."""

    requested_url: str
    final_url: str
    status_code: int
    content_type: str
    html: str
    raw_bytes: int
    content_hash: str


def _normalize_content_type(header_value: str) -> str:
    return header_value.split(";", 1)[0].strip().lower()


class SafeHttpFetcher:
    """Fetches ordinary HTML pages safely using httpx with SSRF and robots.txt controls."""

    def __init__(
        self,
        settings: Settings,
        *,
        http_client: httpx.AsyncClient | None = None,
        dns_resolver: DNSResolver | None = None,
    ) -> None:
        self._settings = settings
        self._http_client = http_client
        self._dns_resolver = dns_resolver
        self._semaphore = asyncio.Semaphore(max(1, settings.fetch_max_concurrency))

    async def _check_robots_txt(self, client: httpx.AsyncClient, url: str) -> None:
        """Respect robots.txt disallow rules when accessible."""
        parsed = urlparse(url)
        robots_url = f"{parsed.scheme}://{parsed.netloc}/robots.txt"
        try:
            await validate_url_for_fetch(robots_url, resolver=self._dns_resolver)
            response = await client.get(
                robots_url,
                headers={"User-Agent": _USER_AGENT},
                timeout=httpx.Timeout(min(4.0, self._settings.fetch_timeout_seconds)),
                follow_redirects=False,
            )
            if response.status_code != 200:
                return
            parser = RobotFileParser()
            parser.parse(response.text.splitlines())
            if not parser.can_fetch(_USER_AGENT, url):
                raise AppError(
                    code="ROBOTS_DISALLOWED",
                    message="Access disallowed by the website's robots.txt policy.",
                    status_code=403,
                )
        except AppError as exc:
            if exc.code == "ROBOTS_DISALLOWED":
                raise
            # Any non-robots error (e.g. blocked/failed robots probe) is ignored safely.
            return
        except httpx.HTTPError:
            return

    async def fetch_html(self, url: str) -> FetchedPage:
        """Safely fetch and validate an HTML page with concurrency, redirect, and size guards."""
        async with self._semaphore:
            return await self._fetch_html_inner(url)

    async def _fetch_html_inner(self, url: str) -> FetchedPage:
        """Inner SSRF-safe fetch implementation executed inside the concurrency semaphore."""
        timeout = httpx.Timeout(self._settings.fetch_timeout_seconds)
        max_bytes = self._settings.fetch_max_bytes
        headers = {
            "User-Agent": _USER_AGENT,
            "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
        }

        owns_client = self._http_client is None
        client = self._http_client or httpx.AsyncClient(follow_redirects=False)

        current_url = url
        try:
            await validate_url_for_fetch(current_url, resolver=self._dns_resolver)
            await self._check_robots_txt(client, current_url)

            for hop in range(_MAX_REDIRECTS + 1):
                try:
                    async with client.stream(
                        "GET",
                        current_url,
                        headers=headers,
                        timeout=timeout,
                        follow_redirects=False,
                    ) as response:
                        status_code = response.status_code

                        if status_code in _REDIRECT_STATUSES:
                            location = response.headers.get("Location")
                            if not location:
                                raise AppError(
                                    code="INVALID_REDIRECT",
                                    message="Server returned a redirect without a Location header.",
                                    status_code=502,
                                )
                            if hop >= _MAX_REDIRECTS:
                                raise AppError(
                                    code="TOO_MANY_REDIRECTS",
                                    message=f"Exceeded maximum redirect limit ({_MAX_REDIRECTS}).",
                                    status_code=502,
                                )
                            next_url = urljoin(current_url, location.strip())
                            await validate_url_for_fetch(next_url, resolver=self._dns_resolver)
                            await self._check_robots_txt(client, next_url)
                            current_url = next_url
                            continue

                        if status_code in (401, 403, 429, 451):
                            raise AppError(
                                code="BLOCKED_ACCESS",
                                message=f"Target website blocked access (HTTP {status_code}).",
                                status_code=403,
                                details={"upstream_status": status_code},
                            )

                        if status_code >= 400:
                            raise AppError(
                                code="FETCH_FAILED",
                                message=f"Target website returned HTTP {status_code}.",
                                status_code=502,
                                details={"upstream_status": status_code},
                            )

                        content_type = _normalize_content_type(
                            response.headers.get("Content-Type", "")
                        )
                        if content_type and content_type not in _ALLOWED_CONTENT_TYPES:
                            raise AppError(
                                code="UNSUPPORTED_CONTENT_TYPE",
                                message=(
                                    f"Unsupported content type '{content_type}'. "
                                    "Only HTML and XHTML pages are supported."
                                ),
                                status_code=415,
                                details={"content_type": content_type},
                            )

                        content_length = response.headers.get("Content-Length")
                        if content_length and content_length.isdigit():
                            if int(content_length) > max_bytes:
                                raise AppError(
                                    code="RESPONSE_TOO_LARGE",
                                    message=f"Response exceeds maximum size of {max_bytes} bytes.",
                                    status_code=413,
                                    details={"max_bytes": max_bytes},
                                )

                        chunks: list[bytes] = []
                        total_bytes = 0
                        async for chunk in response.aiter_bytes():
                            total_bytes += len(chunk)
                            if total_bytes > max_bytes:
                                raise AppError(
                                    code="RESPONSE_TOO_LARGE",
                                    message=f"Response exceeds maximum size of {max_bytes} bytes.",
                                    status_code=413,
                                    details={"max_bytes": max_bytes},
                                )
                            chunks.append(chunk)

                        raw_body = b"".join(chunks)
                        encoding = response.encoding or "utf-8"
                        html = raw_body.decode(encoding, errors="replace")
                        content_hash = hashlib.sha256(raw_body).hexdigest()

                        logger.info(
                            "Fetched HTML page",
                            extra={
                                "status_code": status_code,
                                "raw_bytes": total_bytes,
                                "redirects": hop,
                            },
                        )
                        return FetchedPage(
                            requested_url=url,
                            final_url=current_url,
                            status_code=status_code,
                            content_type=content_type or "text/html",
                            html=html,
                            raw_bytes=total_bytes,
                            content_hash=content_hash,
                        )
                except httpx.TimeoutException as exc:
                    raise AppError(
                        code="FETCH_TIMEOUT",
                        message=(
                            f"Timed out fetching webpage after "
                            f"{self._settings.fetch_timeout_seconds:.1f}s."
                        ),
                        status_code=504,
                    ) from exc
                except httpx.RequestError as exc:
                    raise AppError(
                        code="FETCH_FAILED",
                        message=f"Network error while fetching webpage ({type(exc).__name__}).",
                        status_code=502,
                    ) from exc

            raise AppError(
                code="TOO_MANY_REDIRECTS",
                message="Exceeded maximum redirect limit.",
                status_code=502,
            )
        finally:
            if owns_client:
                await client.aclose()
