# TraceIQ — Security, Performance & QA Audit Report

> **Audit Date:** 2026-12-26  
> **Scope:** Full monorepo (`backend/`, `frontend/`, `supabase/migrations/`, `backend/app/mcp_server/`)  
> **Methodology:** Static code audit, secret/XSS/SQLi scan, live Supabase Security Advisor, `npm audit`, `pytest` unit/integration/security suites, `ruff`, `eslint`, and Next.js production build verification.

---

## Executive Summary

| Domain | Status | Summary |
| :--- | :--- | :--- |
| **Security Posture** | **Strong (3 findings fixed)** | Added inbound `RequestSizeLimitMiddleware` (1 MB cap), outbound fetch concurrency semaphore (`8`), and frontend HTTP security headers. Zero hardcoded secrets, zero Supabase security lints. |
| **Web Extraction Security** | **Pass** | SSRF guard blocks private/loopback/link-local/metadata/IPv4-mapped IPv6/non-HTTP schemes, re-validates every redirect hop, enforces byte & timeout caps, respects `robots.txt`, wraps untrusted text in `<untrusted_content>` delimiters. |
| **Functional Testing** | **Pass** | All 124 backend tests (122 passed, 2 opt-in live tests skipped without API keys) + `ruff` clean. |
| **Dependency Audit** | **1 open planned upgrade** | `npm audit` flagged `postcss <= 8.5.22` bundled inside `next@15.5.31` (1 moderate, 1 high). Fix requires breaking upgrade to `next@16.5.3`. |

---

## 1. Security Audit Matrix (14 Areas)

| # | Area | Status | Evidence / Notes |
| :-: | :--- | :---: | :--- |
| 1 | **API key exposure** | Pass | Secrets use Pydantic `SecretStr`; static regex scan found **0** hardcoded keys (`tvly-`, `AIza`, `sk-`); `.gitignore` excludes `.env*`; `/api/v1/health` returns booleans only. |
| 2 | **Supabase RLS** | Pass | RLS enabled on all 7 tables (`profiles`, `search_queries`, `search_results`, `inspected_pages`, `page_slices`, `retrieval_logs`, `benchmark_runs`); `anon` revoked; explicit least-privilege grants applied; live PL/pgSQL cross-user isolation tests passed; **Supabase Security Advisor: 0 lints**. |
| 3 | **Authentication** | Pass | Backend verifies Supabase JWT HS256 signature, `exp`, `aud`, and `sub` (`401` on missing/malformed/expired/invalid); remote MCP server fails closed when unconfigured; frontend uses `@supabase/ssr` middleware + `AuthProvider`. |
| 4 | **Authorization** | Pass | Reads roles strictly from `app_metadata` (never user-editable `user_metadata`); `/me`, `/history/*`, and `/benchmarks/runs/*` enforce `principal.user_id` ownership (`404` on cross-user IDOR); spoofed `user_id` query/body fields ignored. |
| 5 | **SSRF protection** | Pass | `app/utils/ssrf.py` blocks `localhost`, `*.localhost`, metadata hostnames (`metadata.google.internal`), `169.254.169.254`, `169.254.170.2`, `fd00:ec2::254`, RFC1918, loopback, multicast, reserved, unspecified, IPv4-mapped IPv6 (`::ffff:127.0.0.1`), non-HTTP(S) schemes, and embedded credentials (`user:pass@`). |
| 6 | **Redirect validation** | Pass | `SafeHttpFetcher` disables automatic redirects (`follow_redirects=False`), caps hops at 5, and re-runs full DNS/IP validation + `robots.txt` check on every `Location` target. |
| 7 | **XSS protection** | Pass | Zero `innerHTML`/`outerHTML`/`document.write`/`eval()` in app code. Only 1 `dangerouslySetInnerHTML`: hardcoded static `themeInitScript` in `app/layout.tsx` (no user input). Extracted tables/sections render via escaped React JSX. Added frontend security headers (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`) in `next.config.ts`. |
| 8 | **SQL injection** | Pass | Zero raw string-formatted SQL queries; 100% parameterized Supabase PostgREST query builders and validated UUID/enum/regex inputs (`slice_id` restricted to `^[a-z][a-z0-9_]{1,63}$`). |
| 9 | **CORS** | Pass | Explicit allowlist from `CORS_ORIGINS`; Pydantic validator rejects wildcard `*` in `production` when credentials are enabled. |
| 10 | **Rate limiting** | Pass | `SlidingWindowRateLimiter` active across API routes (`RATE_LIMIT_RPM=60`), emitting `X-RateLimit-*` and `Retry-After` headers (`429 RATE_LIMITED`). |
| 11 | **Request-size limits** | **Fixed** | *Previously missing inbound body limit.* Added `RequestSizeLimitMiddleware` (`MAX_REQUEST_BYTES=1048576` / 1 MB) checking both `Content-Length` and streamed bytes; rejects oversized payloads with `413 PAYLOAD_TOO_LARGE`. |
| 12 | **Dependency vulnerabilities** | **Open (documented)** | `npm audit --audit-level=moderate` reported 2 transitive advisories (1 moderate, 1 high) on `postcss <= 8.5.22` bundled inside `next@15.5.31`. TraceIQ never processes untrusted external CSS through PostCSS; upgrading to `next@16.5.3` is recommended as a planned major upgrade (not forced automatically to avoid breaking changes). |
| 13 | **Secret logging** | Pass | Structured JSON logging + `app/utils/masking.py` redacts secret values; `RequestValidationError` handler strips raw `input` values before returning 422 details; Supabase driver init logs exception class names only. |
| 14 | **Abuse prevention** | **Improved** | Rate limiting, robots.txt enforcement, `fetch_max_bytes` (5 MB), `max_request_bytes` (1 MB), and **newly added** `fetch_max_concurrency` semaphore (`8` max simultaneous outbound fetches) in `SafeHttpFetcher`. |

---

## 2. Web Extraction Security Verification

- URL scheme & credential validation (`http`/`https` only, no `user:pass@`): **Pass**
- Private / loopback / cloud metadata IP blocking + DNS resolution checks: **Pass** (`test_ssrf.py`: 21 cases)
- Redirect hop re-validation + 5-hop cap: **Pass**
- Content-type allowlist (`text/html`, `application/xhtml+xml` only) & 5 MB streamed byte cap: **Pass**
- Safe per-request and outbound fetch timeouts (`FETCH_TIMEOUT_SECONDS=10`, `REQUEST_TIMEOUT_SECONDS=30`, `MCP_TOOL_TIMEOUT_SECONDS=25`): **Pass**
- Prompt-injection defense: untrusted webpage text wrapped in `<untrusted_content>...</untrusted_content>` with explicit never-follow-instructions system notice (`test_prompt_injection_delimiter_guard_present`): **Pass**
- Zero execution of webpage JavaScript or downloaded code (`httpx` + `BeautifulSoup` static HTML parser only): **Pass**

---

## 3. Functional Testing Coverage (`FIND`, `INSPECT`, `OPEN`, Auth, Benchmarks, MCP)

- Invalid inputs (`422 VALIDATION_ERROR`): malformed URLs, non-HTTP schemes, short queries, path-traversal/SQL-like `slice_id`s
- Upstream API failures & provider rate limits (`429`, `502`, `504` with retry/backoff & `Retry-After`)
- Missing data vs. empty data: header-only empty table → `data_status: "empty"`; `<canvas>` / raster chart without static series → `data_status: "unavailable"` (never fabricated!)
- Expired snapshots (`410 SNAPSHOT_EXPIRED`), missing snapshots (`404 SNAPSHOT_NOT_FOUND`), content hash changes (`409 CONTENT_CHANGED`), re-extracted snapshot mismatches (`409 SNAPSHOT_MISMATCH`)
- Duplicate canonical URLs deduplicated cleanly in `FIND` and enforced via `UNIQUE (canonical_url)` in `inspected_pages`
- Invalid / nonexistent `slice_id` (`422` / `404 SLICE_NOT_FOUND`)
- Unsupported pages (`415 UNSUPPORTED_CONTENT_TYPE` for PDFs, `403 ROBOTS_DISALLOWED`, `js_required` warning for SPAs, `paywall_detected` warning)
- Unauthorized & cross-user access (`401` missing/expired/invalid JWT, `404` IDOR isolation on `/history/searches/{id}`, fail-closed remote MCP auth middleware)

---

## 4. Performance & Reliability Controls

- **Single-slice DB optimization:** `OPEN` uses targeted single-row queries against `UNIQUE (canonical_url)` and `UNIQUE (page_id, slice_id)` rather than loading all page slices.
- **Caching:** Bounded `AsyncTTLCache` for `FIND` and `INSPECT` plus persistent canonical snapshot caching in Supabase with `expires_at` TTL and `purge_expired_inspected_pages()`.
- **Provider call discipline:** `GEMINI` is skipped/degraded gracefully without crashing `FIND`; `INSPECT` serves warm cache hits with zero outbound fetch; `OPEN` serves cached slices without invoking Gemini or Tavily.
- **Bounded concurrency & timeouts:** `SafeHttpFetcher` now enforces `asyncio.Semaphore(fetch_max_concurrency)` (default `8`), paired with `httpx.Timeout`, `TimeoutMiddleware`, and MCP `asyncio.wait_for`.
- **Verified local warm latency test:** `test_warm_open_and_health_local_latency_within_budget` asserts warm local `/api/v1/health` and `/api/v1/open` responses stay under `500 ms` (in practice single-digit ms in-process).
- **Clear error envelopes & correlation:** Every response includes `X-Request-Id` and unified `{ error: { code, message, details, request_id } }`.

---

## 5. Issues Fixed During This Audit

1. **Added `RequestSizeLimitMiddleware`** ([request_size_limit.py](file:///c:/Users/Pratik%20Ghosh/OneDrive/Desktop/TraceIQ/backend/app/middleware/request_size_limit.py)) wired in [main.py](file:///c:/Users/Pratik%20Ghosh/OneDrive/Desktop/TraceIQ/backend/app/main.py) with configurable `MAX_REQUEST_BYTES` (default 1 MB).
2. **Added outbound fetch concurrency semaphore** (`FETCH_MAX_CONCURRENCY=8`) in [http_fetcher.py](file:///c:/Users/Pratik%20Ghosh/OneDrive/Desktop/TraceIQ/backend/app/services/http_fetcher.py) and [config.py](file:///c:/Users/Pratik%20Ghosh/OneDrive/Desktop/TraceIQ/backend/app/core/config.py).
3. **Added frontend HTTP security headers** (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) in [next.config.ts](file:///c:/Users/Pratik%20Ghosh/OneDrive/Desktop/TraceIQ/frontend/next.config.ts).
4. **Added security & latency regression suite** in [test_security_audit.py](file:///c:/Users/Pratik%20Ghosh/OneDrive/Desktop/TraceIQ/backend/tests/test_security_audit.py).

---

## 6. Known Open Items (Honest Disclosure)

- **Next.js major upgrade (`15.5.31 → 16.5.3`):** Resolves the two transitive build-time `postcss` advisories reported by `npm audit`. Schedule with regression testing because it is a major framework upgrade.
- **Distributed rate limiting:** Current `SlidingWindowRateLimiter` is in-memory per process; swap to Redis/Upstash if deploying multiple backend replicas.
- **Live external smoke run:** Opt-in live Gemini/Tavily tests remain skipped (`2 skipped`) until real API keys are populated in `backend/.env`.
- **Static-only HTML parsing:** Client-side JS SPAs are flagged honestly as `js_required`; headless browser rendering is intentionally deferred to post-MVP.
