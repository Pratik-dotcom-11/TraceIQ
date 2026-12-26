"""SSRF protection and URL validation guards for outbound webpage fetching."""

from __future__ import annotations

import asyncio
import ipaddress
import socket
from collections.abc import Awaitable, Callable
from urllib.parse import urlparse

from app.core.errors import AppError

IPAddress = ipaddress.IPv4Address | ipaddress.IPv6Address
DNSResolver = Callable[[str], Awaitable[list[str]]]

_BLOCKED_HOSTNAMES = frozenset(
    {
        "localhost",
        "localhost.localdomain",
        "ip6-localhost",
        "ip6-loopback",
        "metadata.google.internal",
        "metadata",
        "instance-data",
    }
)

_METADATA_IPS = frozenset(
    {
        ipaddress.ip_address("169.254.169.254"),
        ipaddress.ip_address("169.254.170.2"),
        ipaddress.ip_address("fd00:ec2::254"),
    }
)


def is_blocked_ip(raw_ip: str) -> bool:
    """Return True if an IP is private, loopback, link-local, metadata, or reserved."""
    try:
        addr: IPAddress = ipaddress.ip_address(raw_ip)
    except ValueError:
        return True

    # Unwrap IPv4-mapped IPv6 addresses (e.g., ::ffff:127.0.0.1)
    if isinstance(addr, ipaddress.IPv6Address) and addr.ipv4_mapped is not None:
        addr = addr.ipv4_mapped

    if addr in _METADATA_IPS:
        return True

    return (
        addr.is_private
        or addr.is_loopback
        or addr.is_link_local
        or addr.is_multicast
        or addr.is_reserved
        or addr.is_unspecified
    )


async def default_dns_resolver(hostname: str) -> list[str]:
    """Resolve hostname to IP address strings asynchronously."""
    loop = asyncio.get_running_loop()
    infos = await loop.getaddrinfo(hostname, None, type=socket.SOCK_STREAM)
    ips: list[str] = []
    seen: set[str] = set()
    for info in infos:
        ip_str = str(info[4][0])
        if ip_str not in seen:
            ips.append(ip_str)
            seen.add(ip_str)
    return ips


def _blocked_url_error(reason: str) -> AppError:
    return AppError(
        code="INVALID_URL_BLOCKED",
        message=reason,
        status_code=400,
    )


async def validate_url_for_fetch(
    url: str,
    *,
    resolver: DNSResolver | None = None,
) -> list[str]:
    """Validate that `url` is safe to fetch over HTTP/HTTPS without SSRF risk.

    Checks:
    - Scheme must be `http` or `https` only.
    - Rejects embedded userinfo (`user:pass@host`).
    - Rejects explicit localhost and cloud metadata hostnames.
    - Rejects IP literals and DNS records resolving to private/loopback/link-local/metadata IPs.

    Returns the validated list of resolved IP strings.
    """
    cleaned = url.strip()
    if not cleaned:
        raise _blocked_url_error("URL must not be empty.")

    parsed = urlparse(cleaned)
    scheme = parsed.scheme.lower()
    if scheme not in {"http", "https"}:
        raise _blocked_url_error(f"Unsupported URL scheme '{scheme or 'none'}'. Use http or https.")

    if parsed.username is not None or parsed.password is not None:
        raise _blocked_url_error("URLs containing embedded credentials are not allowed.")

    hostname = (parsed.hostname or "").strip().lower().rstrip(".")
    if not hostname:
        raise _blocked_url_error("URL must include a valid hostname.")

    if hostname in _BLOCKED_HOSTNAMES or hostname.endswith(".localhost"):
        raise _blocked_url_error("Access to localhost or internal metadata hosts is blocked.")

    # Direct IP literal check
    try:
        ip_literal = ipaddress.ip_address(hostname)
    except ValueError:
        ip_literal = None

    if ip_literal is not None:
        if is_blocked_ip(str(ip_literal)):
            raise _blocked_url_error("Target IP address is private, loopback, or restricted.")
        return [str(ip_literal)]

    # DNS resolution check
    dns_fn = resolver or default_dns_resolver
    try:
        resolved_ips = await dns_fn(hostname)
    except OSError as exc:
        raise AppError(
            code="DNS_RESOLUTION_FAILED",
            message=f"Could not resolve hostname '{hostname}'.",
            status_code=400,
        ) from exc

    if not resolved_ips:
        raise AppError(
            code="DNS_RESOLUTION_FAILED",
            message=f"Hostname '{hostname}' resolved to no IP addresses.",
            status_code=400,
        )

    for ip_str in resolved_ips:
        if is_blocked_ip(ip_str):
            raise _blocked_url_error(
                "Target URL resolves to a private, loopback, or restricted IP address."
            )

    return resolved_ips
