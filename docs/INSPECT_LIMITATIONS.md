# INSPECT Engine — Architecture, Security & Limitations

`POST /api/v1/inspect` analyzes a webpage and returns its structural outline and stable addressable slices (`section_001`, `table_001`, `chart_001`, ...) without returning the complete page content.

## Shared Snapshot Contract for OPEN

Every successful `INSPECT` run stores a snapshot (`inspected_pages`) and its slice records (`page_slices`) with:
- `content_hash` (SHA-256 of the fetched response bytes)
- `extracted_at` and `expires_at` UTC timestamps
- Stable sequential slice IDs (`section_001`, `table_001`, `chart_001`, ...)
- Full structured slice payloads in JSONB/cache so `OPEN` can retrieve exact slices from the same snapshot without re-fetching.

## Security Controls

- **Protocol restriction:** Only `http://` and `https://` URLs are allowed; `file://`, `ftp://`, and embedded credentials (`user:pass@host`) are blocked.
- **SSRF protection:** Blocks `localhost`, `*.localhost`, `metadata.google.internal`, loopback (`127.0.0.0/8`, `::1`), RFC1918 private ranges, link-local / cloud metadata (`169.254.0.0/16`), multicast, reserved, unspecified, and IPv4-mapped IPv6 addresses.
- **Redirect revalidation:** Automatic redirects are disabled; up to 5 hops are followed manually and every target URL/DNS IP is re-validated before connecting.
- **Timeouts & size caps:** Enforces `FETCH_TIMEOUT_SECONDS` and streams response bytes against `FETCH_MAX_BYTES`.
- **Format allowlist:** Accepts `text/html` and `application/xhtml+xml` only (rejects PDF/binary/JSON with HTTP `415`).
- **robots.txt:** Fetches and evaluates `robots.txt` for `TraceIQBot` before retrieving page content.

## Known Limitations

1. **JavaScript-rendered SPAs:** Uses `httpx` + `BeautifulSoup` without a headless browser. Client-rendered shells (`<div id="root"></div>` with minimal HTML text) are reported honestly as `extraction_status: "js_required"` with an `incomplete_extraction` warning.
2. **Charts & visualizations:**
   - `<canvas>` charts without embedded static data are marked `extraction_status: "unavailable"` with `structured_data: null`.
   - Raster chart images (`<figure><img>`) are not OCR'd/digitized in `INSPECT` and are marked `"unavailable"`.
   - `<svg>` charts expose title/desc metadata only (`"partial"` when metadata exists, `"unavailable"` otherwise).
3. **Paywalls & anti-bot protections:** Paywall markers trigger a `paywall_detected` warning and `extraction_status: "partial"`. HTTP `401`/`403`/`429`/`451` responses return `BLOCKED_ACCESS` (`403`) without attempting to bypass access controls.
4. **Irregular HTML tables:** Tables with complex `rowspan`/`colspan` layouts are parsed sequentially and may yield `"partial"` status when headers are absent.
5. **Non-HTML documents:** PDFs, spreadsheets, images, and JSON APIs are rejected with HTTP `415 UNSUPPORTED_CONTENT_TYPE`.
