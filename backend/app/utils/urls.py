"""URL canonicalization and domain extraction utilities."""

from __future__ import annotations

from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

_TRACKING_PARAM_PREFIXES = ("utm_",)
_TRACKING_PARAM_EXACT = frozenset(
    {
        "fbclid",
        "gclid",
        "dclid",
        "msclkid",
        "mc_cid",
        "mc_eid",
        "ref",
        "ref_src",
        "igshid",
        "spm",
    }
)


def extract_domain(url: str) -> str:
    """Return normalized lowercase domain without a leading `www.` prefix."""
    netloc = urlparse(url.strip()).netloc.lower()
    if ":" in netloc:
        netloc = netloc.split(":", 1)[0]
    return netloc.removeprefix("www.")


def canonicalize_url(url: str) -> str:
    """Normalize a URL into a stable deduplication key.

    Normalization rules:
    - Lowercases scheme and host.
    - Treats `http` and `https` identically for deduplication via `https`.
    - Removes default ports (`:80`, `:443`) and leading `www.`.
    - Strips fragments (`#...`).
    - Removes common tracking query parameters and sorts the rest.
    - Strips trailing slash except for the root path `/`.
    """
    parsed = urlparse(url.strip())
    scheme = "https" if parsed.scheme.lower() in {"http", "https"} else parsed.scheme.lower()
    host = parsed.netloc.lower()

    if ":" in host:
        hostname, port = host.rsplit(":", 1)
        if port in {"80", "443"}:
            host = hostname
    host = host.removeprefix("www.")

    path = parsed.path or "/"
    if path != "/" and path.endswith("/"):
        path = path.rstrip("/")

    filtered_params = [
        (key, value)
        for key, value in parse_qsl(parsed.query, keep_blank_values=False)
        if key.lower() not in _TRACKING_PARAM_EXACT
        and not key.lower().startswith(_TRACKING_PARAM_PREFIXES)
    ]
    filtered_params.sort()
    query = urlencode(filtered_params, doseq=True)

    return urlunparse((scheme, host, path, "", query, ""))
