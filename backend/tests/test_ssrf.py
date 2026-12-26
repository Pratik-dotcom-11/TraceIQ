"""Unit tests for SSRF protection guards."""

from __future__ import annotations

import pytest

from app.core.errors import AppError
from app.utils.ssrf import is_blocked_ip, validate_url_for_fetch


@pytest.mark.parametrize(
    "ip",
    [
        "127.0.0.1",
        "10.0.0.1",
        "172.16.0.5",
        "192.168.1.1",
        "169.254.169.254",
        "0.0.0.0",
        "::1",
        "fc00::1",
        "fe80::1",
        "::ffff:127.0.0.1",
    ],
)
def test_blocked_ips_detected(ip: str) -> None:
    assert is_blocked_ip(ip) is True


def test_public_ip_allowed() -> None:
    assert is_blocked_ip("93.184.216.34") is False
    assert is_blocked_ip("2606:2800:220:1:248:1893:25c8:1946") is False


@pytest.mark.parametrize(
    "url",
    [
        "file:///etc/passwd",
        "ftp://example.com/file",
        "http://localhost:8000/health",
        "https://sub.localhost/secret",
        "http://127.0.0.1:8080/admin",
        "http://169.254.169.254/latest/meta-data/",
        "http://metadata.google.internal/computeMetadata/v1/",
        "https://user:pass@example.com/page",
    ],
)
async def test_validate_url_blocks_unsafe_targets(url: str) -> None:
    with pytest.raises(AppError) as exc_info:
        await validate_url_for_fetch(url)
    assert exc_info.value.code == "INVALID_URL_BLOCKED"
    assert exc_info.value.status_code == 400


async def test_validate_url_blocks_dns_resolving_to_private_ip() -> None:
    async def _fake_dns(_host: str) -> list[str]:
        return ["10.20.30.40"]

    with pytest.raises(AppError) as exc_info:
        await validate_url_for_fetch("https://evil.example.com/report", resolver=_fake_dns)
    assert exc_info.value.code == "INVALID_URL_BLOCKED"


async def test_validate_url_allows_public_dns() -> None:
    async def _fake_dns(_host: str) -> list[str]:
        return ["93.184.216.34"]

    ips = await validate_url_for_fetch("https://example.com/report", resolver=_fake_dns)
    assert ips == ["93.184.216.34"]
