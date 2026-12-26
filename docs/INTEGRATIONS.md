# Gemini & Tavily Integration Guide

This document describes how TraceIQ integrates **Google Gemini** (reasoning) and **Tavily** (web discovery) inside the FastAPI backend.

## Architecture Principle

| Component | Responsibility |
| :--- | :--- |
| **Tavily** (`tavily_service.py`) | Web discovery, candidate URL retrieval, metadata normalization, freshness-aware discovery (`time_range`), and domain filtering. |
| **Gemini** (`gemini_service.py`) | Query understanding, agent-role interpretation, intent expansion, semantic relevance evaluation over **compact excerpts**, relevant section identification from **summaries**, and structured explanations. |
| **FastAPI** (`deps.py` / `main.py`) | Orchestrates both services via dependency injection, enforces timeouts/rate limits/auth, and normalizes all errors to a unified JSON envelope. |

**Key rules enforced in code:**
- **Never send entire webpages to Gemini:** `GEMINI_MAX_INPUT_CHARS` (default `12000`) and Pydantic field length caps ensure only compact excerpts and section summaries reach the model.
- **Never fabricate provider output:** Any failure after retries raises a normalized `AppError` subclass (`ProviderAuthError`, `ProviderRateLimitError`, `ProviderTimeoutError`, `ProviderResponseError`, or `ExternalServiceError`).
- **Prompt-injection boundary:** Untrusted web excerpts and section previews are wrapped inside `<untrusted_content>...</untrusted_content>` tags with system instructions directing Gemini to treat them strictly as data.

## Files Added / Updated

- [`backend/app/schemas/integration_schemas.py`](../backend/app/schemas/integration_schemas.py) — Strict Pydantic v2 contracts for query understanding, relevance evaluation, section selection, Tavily search, and credential verification.
- [`backend/app/services/gemini_service.py`](../backend/app/services/gemini_service.py) — Official Google Gen AI SDK (`google-genai`) async adapter supporting structured JSON outputs, timeouts, retries with exponential backoff + jitter, rate-limit handling, and secret-safe logging.
- [`backend/app/services/tavily_service.py`](../backend/app/services/tavily_service.py) — Async REST API adapter (`POST https://api.tavily.com/search`) using `Authorization: Bearer <key>`, domain/freshness/topic filtering, `Retry-After` handling, retries with backoff, and normalized error handling.
- [`backend/app/core/config.py`](../backend/app/core/config.py) — Typed settings (`SecretStr`) for both providers.
- [`backend/app/core/errors.py`](../backend/app/core/errors.py) — Normalized provider error hierarchy.
- [`backend/app/api/deps.py`](../backend/app/api/deps.py) & [`backend/app/main.py`](../backend/app/main.py) — FastAPI lifecycle and DI wiring (`get_gemini_service`, `get_tavily_service`).

## Environment Configuration

Copy `backend/.env.example` to `backend/.env` and supply real keys locally (never commit `.env`):

```env
GEMINI_API_KEY=your-gemini-api-key
GEMINI_MODEL=gemini-helium
GEMINI_TIMEOUT_SECONDS=20
GEMINI_MAX_RETRIES=2
GEMINI_RETRY_BACKOFF_SECONDS=0.5
GEMINI_MAX_INPUT_CHARS=12000

TAVILY_API_KEY=your-tavily-api-key
TAVILY_BASE_URL=https://api.tavily.com
TAVILY_TIMEOUT_SECONDS=15
TAVILY_MAX_RETRIES=2
TAVILY_RETRY_BACKOFF_SECONDS=0.5
```

## Error Normalization & Retry Policy

| Condition | Retry? | Normalized Error Code | HTTP Status |
| :--- | :--- | :--- | :--- |
| Missing API key | No | `GEMINI_NOT_CONFIGURED` / `TAVILY_NOT_CONFIGURED` | `500` |
| Invalid credentials (`401` / `403`) | No | `GEMINI_AUTH_ERROR` / `TAVILY_AUTH_ERROR` | `502` |
| Rate limited (`429`) | Yes (bounded, honors `Retry-After` on Tavily) | `GEMINI_RATE_LIMITED` / `TAVILY_RATE_LIMITED` | `429` |
| Timeout | Yes (bounded) | `GEMINI_TIMEOUT` / `TAVILY_TIMEOUT` | `504` |
| Server/network error (`5xx` / transient) | Yes (bounded exponential backoff + jitter) | `*_UPSTREAM_ERROR` / `TAVILY_NETWORK_ERROR` | `502` |
| Invalid JSON / schema mismatch | No | `GEMINI_INVALID_RESPONSE` / `TAVILY_INVALID_RESPONSE` | `502` |
| Prompt exceeds input budget | No | `GEMINI_INPUT_TOO_LARGE` | `422` |

## Testing & Live Credential Verification

Run the mocked test suite (offline, no API keys required):

```bash
cd backend
.\.venv\Scripts\python.exe -m pytest -m "not live" -v
```

Verify **real credentials** once `GEMINI_API_KEY` and/or `TAVILY_API_KEY` are configured in your environment:

```bash
cd backend
.\.venv\Scripts\python.exe -m pytest -m live -v
```

Both `GeminiService.verify_credentials()` and `TavilyService.verify_credentials()` return a secret-safe `ProviderVerificationResult` without logging or exposing API keys.
