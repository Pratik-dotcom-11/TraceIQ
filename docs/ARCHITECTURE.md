# TraceIQ — Architecture & Technical Blueprint

> **Event:** Hack the Flame 2.0  
> **Repository:** `https://github.com/Pratik-dotcom-11/TraceIQ.git` (renamed from `SignalTruth`)  
> **Status:** Implemented & deployment-ready (awaiting real external API keys + Render/Vercel deployment). See [PROJECT_STATUS.md](PROJECT_STATUS.md), [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md), and [KNOWN_ISSUES.md](KNOWN_ISSUES.md).

---

## 1. Requirements Analysis & Product Thesis

### Problem Statement
Standard search APIs return either noisy snippets or entire webpages (often 8,000–40,000+ tokens of boilerplate, navigation, ads, and irrelevant prose). AI agents waste context window, latency, and API spend parsing full HTML just to read one pricing table, benchmark section, or chart series.

### Product Goal
Build a **progressive-disclosure Agent Search Engine** that returns the **exact relevant section, table, or chart** from the right webpage via three minimal, composable primitives:

| Primitive | Purpose | Output Density |
| :--- | :--- | :--- |
| `find(query, role, freshness)` | Understand intent, search the web, score relevance/credibility/freshness, return ranked candidate URLs. | Very low (~150–400 tokens) |
| `inspect(url, query)` | Fetch & parse webpage DOM structure into addressable **slices** (`section`, `table`, `chart`), ranked by query relevance with token estimates. | Low (~300–900 tokens) |
| `open(url, slice_id)` | Retrieve the **exact** requested section text/markdown, structured table JSON+Markdown, or chart dataset with provenance and token-savings telemetry. | Exact slice only |

### Functional Requirements Coverage
- **Intelligent web search & query understanding:** Gemini decomposes raw queries into search sub-queries, target entities, expected artifact types (`section`/`table`/`chart`), and freshness hints; Tavily performs live web retrieval.
- **Relevance ranking & source credibility:** Transparent, deterministic composite score combining Tavily relevance, semantic/keyword match, domain reputation heuristics, page metadata signals (HTTPS, author/publisher, structured data, citations), and role alignment.
- **Freshness filtering:** Maps `freshness` presets (`any`, `day`, `week`, `month`, `year`, or ISO date bounds) into Tavily time filters plus post-retrieval date decay scoring.
- **Webpage structure, section, table & chart extraction:** BeautifulSoup parses semantic HTML into a hierarchical outline (`h1`–`h6`), cleans boilerplate, extracts structured `<table>` data (handling `thead`/`tbody`, `rowspan`/`colspan`, captions), and detects charts via:
  1. **Structured/embedded data first (highest fidelity):** JSON-LD / `<script>` chart configs (Chart.js, Highcharts, Plotly, ECharts, Vega-Lite), `data-*` attributes, SVG `<title>`/`<desc>`/axis labels.
  2. **Accessible HTML fallbacks:** `<figure>/<figcaption>`, adjacent summary tables, `aria-label` descriptions.
  3. **Optional multimodal extraction:** Gemini Vision extraction for raster chart images (`<img>`, `<canvas>` snapshots are only available if rendered — explicitly NOT fabricated).
  4. **Honesty guarantee:** If chart data cannot be reliably extracted from static HTML or image, return `status: "unavailable"` with a clear `reason` (e.g., `"client_side_canvas_without_embedded_data"`). **Never invent or fabricate data points.**
- **Search history, API playground, performance metrics & DX:** Persisted per user in Supabase PostgreSQL with RLS; Next.js console provides interactive 3-step `find -> inspect -> open` playground, side-by-side slice inspector, token-savings dashboard, API key management, and copy-paste curl/Python/TypeScript/tool-schema snippets.

### Key Architectural Assumptions & Risks
1. **Static HTML vs. JS-heavy SPAs:** MVP uses `httpx` + `BeautifulSoup` per stack specification. Sites rendering exclusively via client-side JavaScript (`<div id="root"></div>`) are detected via a low-content heuristic and reported transparently (`render_warning: "js_required"`), leaving headless browser fallback as a post-MVP extension.
2. **Chart data variability:** True structured chart recovery works best on Plotly/Vega/Highcharts/Chart.js embeds, SVG charts, and static chart `<img>` assets. The API surfaces an explicit extraction `method` and `confidence` score alongside `status`.
3. **Token economics transparency:** Full-page vs. slice token counts are measured using a consistent tokenizer estimator (character/word heuristic or `tiktoken` if installed) and labeled consistently across metrics.
4. **No fake results policy:** All search, ranking, and extraction responses come strictly from live APIs and fetched HTML. Deterministic HTML fixtures are used **only** inside `tests/`.

---

## 2. System Architecture

### High-Level Component Diagram

```mermaid
flowchart LR
    subgraph Clients["Clients & Consumers"]
        UI["Next.js Developer Console\n(Playground, History, Metrics)"]
        Agent["External AI Agents / SDKs\n(API Key Auth)"]
    end

    subgraph Backend["FastAPI Backend (Python 3.14)"]
        API["REST API Layer\n/api/v1/* + OpenAPI"]
        Auth["Auth Middleware\nSupabase JWT / API Key"]
        RL["Rate Limiter & Request Tracing"]
        FindSvc["Find Service\nQuery Understanding + Ranking"]
        InspectSvc["Inspect Service\nDOM Parser + Slice Ranker"]
        OpenSvc["Open Service\nExact Slice Retriever"]
        Fetcher["SSRF-Safe HTTP Fetcher\n(httpx AsyncClient)"]
        Parser["Extraction Engine\nSections | Tables | Charts"]
    end

    subgraph External["External Services"]
        Tavily["Tavily Search API"]
        Gemini["Google Gemini API\n(google-genai SDK)"]
        Web["Public Web Pages"]
    end

    subgraph Data["Supabase Platform"]
        SupaAuth["Supabase Auth"]
        PG["Supabase PostgreSQL\n(RLS + Cache + Telemetry)"]
    end

    UI -->|"Bearer JWT"| API
    Agent -->|"X-API-Key"| API
    API --> Auth --> RL
    Auth --> SupaAuth
    RL --> FindSvc
    RL --> InspectSvc
    RL --> OpenSvc

    FindSvc --> Gemini
    FindSvc --> Tavily
    FindSvc --> PG

    InspectSvc --> Fetcher
    InspectSvc --> Parser
    InspectSvc --> Gemini
    InspectSvc --> PG

    OpenSvc --> PG
    OpenSvc --> Fetcher
    OpenSvc --> Parser

    Fetcher --> Web
    UI -->|"Auth Session"| SupaAuth
```

### Progressive-Disclosure Execution Sequence

```mermaid
sequenceDiagram
    actor Agent as AI Agent / User
    participant API as FastAPI /api/v1
    participant Gemini as Gemini API
    participant Tavily as Tavily API
    participant DB as Supabase Postgres
    participant Web as Target Webpage

    Agent->>API: POST /api/v1/find {query, role, freshness}
    API->>Gemini: Parse intent, sub-queries, expected slice types
    Gemini-->>API: Structured QueryPlan (JSON)
    API->>Tavily: Search (rewritten query, time_range)
    Tavily-->>API: Raw web candidates + publish dates
    API->>API: Compute credibility + freshness + relevance scores
    API->>DB: Persist search_history & search_results
    API-->>Agent: Ranked URLs + score breakdowns + search_id

    Agent->>API: POST /api/v1/inspect {url, query}
    API->>DB: Check fresh page_snapshots cache (canonical URL)
    alt Cache miss or expired
        API->>Web: SSRF-safe GET (timeout, size limit, content-type check)
        Web-->>API: HTML payload
        API->>API: BeautifulSoup extracts sections, tables, charts
        opt Raster chart images found & enabled
            API->>Gemini: Multimodal chart-to-data extraction (strict schema)
            Gemini-->>API: Series JSON or unavailable status
        end
        API->>DB: Upsert page_snapshots + page_slices
    end
    API->>API: Rank slices against query
    API->>DB: Log retrieval_event (action=inspect)
    API-->>Agent: Lightweight slice map [{slice_id, type, heading, tokens_est, preview}]

    Agent->>API: POST /api/v1/open {url, slice_id}
    API->>DB: Fetch exact page_slices row
    opt Snapshot missing/expired
        API->>Web: Re-fetch & re-parse deterministically
    end
    API->>DB: Log retrieval_event (action=open, tokens_saved)
    API-->>Agent: Exact content + structured payload + provenance + token savings
```

### Design Principles
- **Progressive disclosure by default:** `find` never scrapes full pages; `inspect` never returns full prose; `open` returns only the requested `slice_id`.
- **Deterministic slice addressing:** `slice_id` is derived from normalized URL + structural path + content digest (`sl_<type>_<10-char-sha256>`), ensuring stable references within a snapshot and transparent change detection across re-fetches.
- **Modular service boundaries:** Routers handle HTTP/validation only; services orchestrate business logic; adapters isolate Tavily, Gemini, and Supabase so every dependency is mockable in tests.
- **Fail-honest degradation:** If Gemini times out during query expansion, `find` falls back to raw-query Tavily search with a `degraded_mode` flag rather than failing or fabricating results.

---

## 3. Technology Architecture

| Layer | Choice | Version / Notes | Architectural Rationale |
| :--- | :--- | :--- | :--- |
| **Frontend** | Next.js (App Router) + TypeScript + Tailwind CSS | Node.js `v24.19.0` (verified locally) | Server/Client component split, strong typing, fast developer UX for Playground & Metrics. |
| **UI Components** | shadcn/ui (Radix primitives) + Recharts + Lucide icons | Latest compatible | Clean, accessible developer-grade UI and lightweight metrics charts. |
| **Backend** | Python + FastAPI + Uvicorn + Pydantic v2 | Python `3.14.2` (verified locally) | Async-first I/O for concurrent HTTP/API calls, native OpenAPI 3.1 schema generation, strict request/response typing. |
| **AI SDK** | `google-genai` (current official SDK) | Configurable `GEMINI_MODEL` (default `gemini-3.8-flash`) | Native Pydantic `response_schema` structured outputs, async client (`client.aio`), multimodal chart reading. Replaces deprecated `google-generativeai`. |
| **Web Search** | Tavily API (`tavily-python` or direct `httpx`) | Async `httpx` wrapper recommended | Direct `httpx` wrapper keeps retry/timeout/telemetry uniform with zero hidden blocking calls. |
| **HTML Parsing** | BeautifulSoup 4 (`beautifulsoup4`) | `html.parser` default; optional `lxml` if wheel builds cleanly on Python 3.14 | Zero C-compiler build surprises on Windows/Python 3.14 while preserving upgrade path to `lxml` for speed. |
| **HTTP Client** | `httpx` (`AsyncClient`) | HTTP/1.1 + HTTP/2 optional | Async connection pooling, strict timeouts, manual redirect validation for SSRF safety. |
| **Database** | Supabase PostgreSQL | Managed Postgres 15+ | Strong relational integrity for history/slices, `jsonb` for tables/chart series, Row-Level Security (RLS). |
| **Auth** | Supabase Auth (`@supabase/ssr` + backend JWT verify) | Email/Password + GitHub OAuth optional | Eliminates custom password/session handling; pairs cleanly with RLS. |
| **Testing** | `pytest` + `pytest-asyncio` + `respx` + Playwright (optional E2E) | Latest compatible | Deterministic HTTP mocking, fast CI feedback, fixture-driven extraction tests. |
| **Version Control** | Git + GitHub (`Pratik-dotcom-11/SignalTruth`) | `git 2.55.0` (verified locally) | Branch/PR-friendly workflow, GitHub Actions CI. |

### Major Technical Decisions & Trade-offs
1. **`POST` over `GET` for `find`, `inspect`, `open`:** Target URLs frequently contain query strings, fragments, and encoded characters; JSON `POST` bodies prevent URL-length limits, double-encoding bugs, and accidental query-string logging in proxies.
2. **Database-backed snapshot cache instead of Redis (for MVP):** Adding Redis increases operational overhead for a hackathon without clear necessity. Supabase PostgreSQL with indexed `canonical_url` + `expires_at` TTL handles caching, provenance, and analytics in one transactional store. Can layer Redis later if p95 latency requires it.
3. **Hybrid extraction (deterministic first, LLM second):** BeautifulSoup handles structure, headings, and tables deterministically (fast, zero hallucination, free). Gemini is invoked selectively for query understanding, optional semantic re-ranking, and raster chart extraction when structured chart JSON is absent.
4. **Dual authentication (JWT + API keys):** Human users authenticate in the Next.js Console via Supabase Auth JWTs; autonomous AI agents call `/api/v1/*` with scoped, SHA-256-hashed `st_live_*` API keys.
5. **Single `backend` package using `src/` or `app/` layout + separate `frontend/`:** Clear language boundary, independent deployment (e.g., Render/Railway/Fly/Docker for FastAPI; Vercel for Next.js), zero monorepo bundler friction.

---

## 4. Database Architecture (Supabase PostgreSQL)

### Entity-Relationship Diagram

```mermaid
erDiagram
    PROFILES ||--o{ API_KEYS : owns
    PROFILES ||--o{ SEARCH_HISTORY : runs
    PROFILES ||--o{ RETRIEVAL_EVENTS : triggers
    SEARCH_HISTORY ||--o{ SEARCH_RESULTS : produces
    PAGE_SNAPSHOTS ||--o{ PAGE_SLICES : contains
    PAGE_SNAPSHOTS ||--o{ RETRIEVAL_EVENTS : serves
    PAGE_SLICES ||--o{ RETRIEVAL_EVENTS : returns
    DOMAIN_REPUTATION ||--o{ SEARCH_RESULTS : informs

    PROFILES {
        uuid id PK "auth.users.id"
        text email
        text display_name
        text default_role
        timestamptz created_at
        timestamptz updated_at
    }

    API_KEYS {
        uuid id PK
        uuid user_id FK
        text name
        text key_prefix "e.g. st_live_a1b2"
        text key_hash "SHA-256 hex"
        text[] scopes
        timestamptz last_used_at
        timestamptz revoked_at
        timestamptz created_at
    }

    SEARCH_HISTORY {
        uuid id PK
        uuid user_id FK
        text raw_query
        jsonb query_plan "intent, sub_queries, artifact_types"
        text role
        text freshness
        int result_count
        int latency_ms
        boolean degraded_mode
        text status "ok | error"
        text error_code
        timestamptz created_at
    }

    SEARCH_RESULTS {
        uuid id PK
        uuid search_id FK
        int rank_position
        text url
        text canonical_url
        text domain
        text title
        text snippet
        timestamptz published_at
        numeric relevance_score
        numeric credibility_score
        numeric freshness_score
        numeric final_score
        jsonb score_breakdown
    }

    DOMAIN_REPUTATION {
        text domain PK
        text category "gov | edu | docs | research | news | blog | unknown"
        numeric base_score "0.0 - 1.0"
        jsonb signals
        timestamptz verified_at
        timestamptz updated_at
    }

    PAGE_SNAPSHOTS {
        uuid id PK
        text canonical_url UK
        text final_url
        text domain
        text title
        text language
        text content_hash "SHA-256 of normalized body"
        int http_status
        text content_type
        int raw_bytes
        int full_page_tokens_est
        boolean js_render_warning
        jsonb outline_tree
        jsonb page_metadata "author, published_at, canonical, og"
        int slice_count
        timestamptz fetched_at
        timestamptz expires_at
    }

    PAGE_SLICES {
        uuid id PK
        uuid snapshot_id FK
        text slice_id "deterministic sl_<type>_<hash>"
        text slice_type "section | table | chart"
        int ordinal
        text[] heading_path
        text title
        text dom_selector
        text preview
        text content_text
        text content_markdown
        jsonb structured_data "table rows/cols or chart series"
        int tokens_est
        text extraction_method "bs4_dom | bs4_table | embedded_json | svg_meta | gemini_vision"
        text extraction_status "extracted | partial | unavailable"
        numeric confidence
        jsonb metadata
        timestamptz created_at
    }

    RETRIEVAL_EVENTS {
        uuid id PK
        uuid user_id FK
        uuid search_id FK "nullable"
        uuid snapshot_id FK "nullable"
        uuid page_slice_pk FK "nullable"
        text action "inspect | open"
        text url
        text query "for inspect"
        text slice_id "for open"
        boolean cache_hit
        int full_page_tokens_est
        int returned_tokens_est
        int tokens_saved_est
        numeric savings_pct
        int latency_ms
        text status "ok | error"
        text error_code
        timestamptz created_at
    }
```

### Key Indexes & Constraints
- `idx_search_history_user_created`: `(user_id, created_at DESC)` — fast paginated history.
- `idx_search_results_search_rank`: `(search_id, rank_position ASC)` — ordered result drill-down.
- `idx_page_snapshots_url_expires`: `UNIQUE (canonical_url)` + `(expires_at)` — cache lookups & cleanup.
- `idx_page_slices_snapshot_slice_id`: `UNIQUE (snapshot_id, slice_id)` — O(1) exact `open()` retrieval.
- `idx_page_slices_type`: `(snapshot_id, slice_type)` — filter by `table`/`chart`/`section`.
- `idx_retrieval_events_user_created`: `(user_id, created_at DESC)` — metrics timeseries.
- `idx_api_keys_hash`: `UNIQUE (key_hash)` where `revoked_at IS NULL` — fast auth verification.

### Row-Level Security (RLS) Policy Matrix
- `profiles`, `api_keys`, `search_history`, `retrieval_events`: **Owner-only** (`auth.uid() = user_id`).
- `search_results`: Readable/deletable only when parent `search_history.user_id = auth.uid()`.
- `page_snapshots`, `page_slices`, `domain_reputation`: **Shared public cache** written exclusively by the FastAPI backend using the Supabase service role key (never exposed to frontend). Authenticated users have read-only access only through backend API routes to maintain isolation and consistent auditing.

### Migration & Safety Policy
- All schema changes live in versioned SQL files under `supabase/migrations/YYYYMMDDHHMMSS_<name>.sql`.
- Zero fake seed data in production (optional curated, verifiable public-domain credibility tiers such as `.gov`/`.edu` rules live in code config or documented migration).
- Destructive migrations (`DROP TABLE`, `TRUNCATE`, column drops) require explicit approval before execution.

---

## 5. API Architecture (`/api/v1`)

### Conventions
- **Base path:** `/api/v1`
- **Request tracing:** Every response returns `X-Request-Id` header and `request_id` field.
- **Auth:** `Authorization: Bearer <supabase_jwt>` **or** `X-API-Key: st_live_...`.
- **Standard error envelope:**
```json
{
  "error": {
    "code": "INVALID_URL_BLOCKED",
    "message": "Target URL resolves to a private or disallowed IP address.",
    "details": {},
    "request_id": "req_01J..."
  }
}
```
- **Standard error codes:** `UNAUTHORIZED`, `FORBIDDEN`, `RATE_LIMITED`, `VALIDATION_ERROR`, `INVALID_URL_BLOCKED`, `FETCH_TIMEOUT`, `FETCH_FAILED`, `UNSUPPORTED_CONTENT_TYPE`, `SLICE_NOT_FOUND`, `UPSTREAM_SEARCH_ERROR`, `UPSTREAM_AI_ERROR`, `INTERNAL_ERROR`.

### Endpoint Inventory

| Method | Path | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/find` | Required | Intelligent search + query understanding + credibility/freshness ranking. |
| `POST` | `/api/v1/inspect` | Required | Fetch/cache webpage, extract structure & slices, rank against `query`. |
| `POST` | `/api/v1/open` | Required | Return exact section, table, or chart payload for `(url, slice_id)`. |
| `GET` | `/api/v1/history` | Required | Paginated search history (`limit`, `cursor`, `role`, `freshness`, `q`). |
| `GET` | `/api/v1/history/{search_id}` | Required | Full details + ranked results + linked retrieval events. |
| `DELETE` | `/api/v1/history/{search_id}` | Required | Delete a user's search history record. |
| `GET` | `/api/v1/metrics/summary` | Required | Aggregates: total searches, avg latency, cache hit rate, total/avg tokens saved %. |
| `GET` | `/api/v1/metrics/timeseries` | Required | Daily/hourly buckets for Playground dashboard charts (`window=24h|7d|30d`). |
| `GET` | `/api/v1/keys` | JWT only | List API key metadata (prefix, scopes, last used — never raw key). |
| `POST` | `/api/v1/keys` | JWT only | Mint new API key (raw key returned **once** on creation). |
| `DELETE` | `/api/v1/keys/{key_id}` | JWT only | Revoke an API key immediately. |
| `GET` | `/api/v1/tools/schema` | Public | Export OpenAI/Gemini/MCP-compatible JSON tool definitions for `find`, `inspect`, `open`. |
| `GET` | `/api/v1/health` | Public | Liveness + dependency configuration readiness (never leaks secret values). |

### Core Primitive Contracts

#### 1. `POST /api/v1/find`
**Request:**
```json
{
  "query": "PostgreSQL 17 vacuum memory improvements benchmark",
  "role": "engineer",
  "freshness": "year",
  "max_results": 8
}
```
Supported `role` values (extensible enum): `"general" | "researcher" | "engineer" | "analyst" | "developer" | "journalist" | "legal"`.  
Supported `freshness` values: `"any" | "day" | "week" | "month" | "year"`.

**Response (`200 OK`):**
```json
{
  "request_id": "req_...",
  "search_id": "uuid",
  "query_plan": {
    "normalized_query": "PostgreSQL 17 vacuum memory improvements benchmark",
    "sub_queries": ["PostgreSQL 17 TidStore vacuum benchmark"],
    "preferred_artifacts": ["table", "chart", "section"],
    "role_context": "Prioritize official docs, release notes, and engineering benchmarks."
  },
  "results": [
    {
      "rank": 1,
      "url": "https://www.postgresql.org/docs/17/release-17.html",
      "domain": "postgresql.org",
      "title": "PostgreSQL 17 Release Notes",
      "snippet": "...",
      "published_at": "2024-09-26T00:00:00Z",
      "scores": {
        "final": 0.91,
        "relevance": 0.94,
        "credibility": 0.95,
        "freshness": 0.78
      },
      "credibility_signals": {
        "domain_category": "docs",
        "https": true,
        "has_publish_date": true,
        "has_structured_metadata": true
      }
    }
  ],
  "meta": {
    "latency_ms": 842,
    "degraded_mode": false,
    "provider": "tavily"
  }
}
```

#### 2. `POST /api/v1/inspect`
**Request:**
```json
{
  "url": "https://www.postgresql.org/docs/17/release-17.html",
  "query": "vacuum memory benchmark table",
  "include_types": ["section", "table", "chart"],
  "enable_vision_charts": false,
  "force_refresh": false,
  "max_slices": 15
}
```

**Response (`200 OK`):**
```json
{
  "request_id": "req_...",
  "url": "https://www.postgresql.org/docs/17/release-17.html",
  "canonical_url": "https://www.postgresql.org/docs/17/release-17.html",
  "title": "PostgreSQL 17 Release Notes",
  "snapshot_id": "uuid",
  "cache_hit": true,
  "fetched_at": "2026-12-26T09:00:00Z",
  "js_render_warning": false,
  "stats": {
    "full_page_tokens_est": 24800,
    "total_slices": 42,
    "returned_slices": 8,
    "counts_by_type": { "section": 35, "table": 5, "chart": 2 }
  },
  "slices": [
    {
      "slice_id": "sl_tbl_4f9a2c1b0e",
      "slice_type": "table",
      "heading_path": ["E.1. Release 17", "Vacuum Improvements"],
      "title": "Memory usage comparison",
      "relevance_score": 0.93,
      "tokens_est": 210,
      "preview": "Columns: Version | Peak Memory | Reduction ...",
      "extraction_method": "bs4_table",
      "extraction_status": "extracted",
      "confidence": 0.96
    }
  ],
  "meta": { "latency_ms": 64 }
}
```

#### 3. `POST /api/v1/open`
**Request:**
```json
{
  "url": "https://www.postgresql.org/docs/17/release-17.html",
  "slice_id": "sl_tbl_4f9a2c1b0e",
  "format": "both"
}
```
Supported `format`: `"structured" | "markdown" | "both"`.

**Response (`200 OK`):**
```json
{
  "request_id": "req_...",
  "url": "https://www.postgresql.org/docs/17/release-17.html",
  "slice_id": "sl_tbl_4f9a2c1b0e",
  "slice_type": "table",
  "heading_path": ["E.1. Release 17", "Vacuum Improvements"],
  "dom_selector": "section#vacuum > table:nth-of-type(1)",
  "extraction_method": "bs4_table",
  "extraction_status": "extracted",
  "confidence": 0.96,
  "content": {
    "text": "...",
    "markdown": "| Column A | Column B |\n|---|---|\n...",
    "structured_data": {
      "caption": "...",
      "headers": ["..."],
      "rows": [["..."]]
    }
  },
  "provenance": {
    "snapshot_id": "uuid",
    "content_hash": "sha256:...",
    "fetched_at": "2026-12-26T09:00:00Z"
  },
  "token_metrics": {
    "full_page_tokens_est": 24800,
    "slice_tokens_est": 210,
    "tokens_saved_est": 24590,
    "savings_pct": 99.15
  },
  "meta": { "cache_hit": true, "latency_ms": 31 }
}
```

> **Chart unavailable contract:** When a chart is detected (e.g., `<canvas>` with JS-loaded data) and no embedded JSON or image extraction succeeds, `open` returns `extraction_status: "unavailable"`, `structured_data: null`, and `metadata.reason: "no_static_chart_data_found"` rather than guessing values.

### Ranking Formula (Transparent & Configurable)
For `find()`:
`final_score = w_rel * relevance + w_cred * credibility + w_fresh * freshness`
Default weights vary subtly by `role` (e.g., `researcher` boosts credibility; `journalist` boosts freshness; `engineer` boosts official docs/release-notes relevance). All weights live in `backend/app/core/config.py` / `scoring.py` and are returned inside `score_breakdown`.

---

## 6. Folder Structure

```text
SignalTruth/
├── README.md
├── .gitignore
├── docs/
│   ├── ARCHITECTURE.md              # This blueprint
│   └── API_EXAMPLES.md              # Added in Phase 6 (real curl/Py/TS examples)
├── supabase/
│   └── migrations/
│       └── 0001_initial_schema.sql  # Added in Phase 2 (after approval)
├── backend/
│   ├── .env.example                 # Placeholder variable names only
│   ├── pyproject.toml               # Dependencies, ruff, pytest config
│   ├── app/
│   │   ├── main.py                  # FastAPI factory, lifespan, middleware
│   │   ├── core/
│   │   │   ├── config.py            # Pydantic Settings (env-driven)
│   │   │   ├── security.py          # JWT/API key verification, SSRF guard
│   │   │   ├── logging.py           # Structured JSON logging + redaction
│   │   │   ├── errors.py            # Typed domain errors & exception handlers
│   │   │   └── rate_limit.py        # Sliding-window rate limiter
│   │   ├── api/
│   │   │   ├── deps.py              # Auth, DB, client DI dependencies
│   │   │   └── v1/
│   │   │       ├── router.py        # Aggregates v1 routes
│   │   │       ├── search.py        # /find, /inspect, /open
│   │   │       ├── history.py       # /history
│   │   │       ├── metrics.py       # /metrics/*
│   │   │       ├── keys.py          # /keys
│   │   │       ├── tools.py         # /tools/schema
│   │   │       └── health.py        # /health
│   │   ├── schemas/                 # Strict Pydantic v2 I/O models
│   │   │   ├── common.py
│   │   │   ├── find.py
│   │   │   ├── inspect.py
│   │   │   ├── open.py
│   │   │   ├── history.py
│   │   │   ├── metrics.py
│   │   │   └── keys.py
│   │   ├── services/
│   │   │   ├── find_service.py      # Query plan -> search -> rank -> persist
│   │   │   ├── inspect_service.py   # Cache/fetch -> extract -> rank slices
│   │   │   ├── open_service.py      # Exact slice fetch + token telemetry
│   │   │   ├── scoring.py           # Relevance, credibility, freshness math
│   │   │   ├── tokenizer.py         # Consistent token estimation helper
│   │   │   └── cache_service.py     # Snapshot & slice repository helpers
│   │   ├── extractors/
│   │   │   ├── pipeline.py          # Orchestrates HTML -> ordered slices
│   │   │   ├── sections.py          # Boilerplate removal + heading tree
│   │   │   ├── tables.py            # Colspan/rowspan-aware table parser
│   │   │   ├── charts.py            # Embedded JSON/SVG/canvas detection
│   │   │   └── slice_id.py          # Deterministic slice_id & selector gen
│   │   └── clients/
│   │       ├── http_fetcher.py      # SSRF-safe async httpx client
│   │       ├── tavily_client.py     # Async Tavily API adapter
│   │       ├── gemini_client.py     # google-genai structured + vision adapter
│   │       └── supabase_client.py   # Postgres/Supabase repository adapter
│   └── tests/
│       ├── conftest.py
│       ├── fixtures/                # Real anonymized HTML snapshots for tests
│       ├── unit/
│       │   ├── test_ssrf_guard.py
│       │   ├── test_scoring.py
│       │   ├── test_sections.py
│       │   ├── test_tables.py
│       │   ├── test_charts.py
│       │   └── test_slice_id.py
│       ├── integration/
│       │   ├── test_find_api.py
│       │   ├── test_inspect_api.py
│       │   ├── test_open_api.py
│       │   ├── test_history_metrics.py
│       │   └── test_auth_keys.py
│       └── live/                    # Opt-in smoke tests (real API keys)
│           └── test_live_pipeline.py
├── frontend/
│   ├── .env.example                 # Public Supabase URL/anon + API base URL
│   ├── package.json
│   ├── tsconfig.json
│   ├── next.config.ts
│   ├── src/
│   │   ├── app/
│   │   │   ├── layout.tsx
│   │   │   ├── page.tsx             # Landing / product overview
│   │   │   ├── (auth)/
│   │   │   │   └── login/page.tsx   # Supabase Auth sign-in / sign-up
│   │   │   └── (app)/
│   │   │       ├── playground/page.tsx  # 3-step find -> inspect -> open UI
│   │   │       ├── history/page.tsx     # Search history & replay
│   │   │       ├── metrics/page.tsx     # Latency, cache, token-savings charts
│   │   │       ├── keys/page.tsx        # API key creation & revocation
│   │   │       └── docs/page.tsx        # Embedded API & tool-schema docs
│   │   ├── components/
│   │   │   ├── playground/          # FindForm, ResultList, SliceMap, SliceViewer
│   │   │   ├── metrics/             # KPI cards, token savings timeseries
│   │   │   ├── ui/                  # Reusable primitives
│   │   │   └── layout/              # Sidebar, header, auth guard
│   │   ├── lib/
│   │   │   ├── api.ts               # Typed FastAPI client (JWT attached)
│   │   │   ├── supabase/            # Browser + server @supabase/ssr helpers
│   │   │   └── types.ts             # Shared TS types matching OpenAPI
│   │   └── hooks/
│   └── tests/                       # Component/E2E tests
└── .github/
    └── workflows/
        └── ci.yml                   # Backend pytest + ruff; Frontend lint/typecheck/build
```

---

## 7. Development Roadmap (Phased, Test-Gated)

Each phase ends with passing automated checks and a reviewable commit on `main`.

| Phase | Scope | Exit Criteria |
| :--- | :--- | :--- |
| **Phase 0** *(Current)* | Requirements analysis, architecture blueprint, git init & repo setup. | `docs/ARCHITECTURE.md` committed; **user approves** to proceed. |
| **Phase 1** | Backend skeleton: FastAPI app, `config.py`, error envelope, request ID logging, `/api/v1/health`, `pyproject.toml`, `.env.example`, base `pytest` setup. | `/api/v1/health` passes tests; ruff clean. |
| **Phase 2** | Database & Auth: `0001_initial_schema.sql` migration, RLS policies, Supabase client wrapper, JWT + API key verification, `/api/v1/keys`. | Migration verified; auth & RLS isolation tests pass. |
| **Phase 3** | `find()` pipeline: `gemini_client.py` (query plan), `tavily_client.py`, `scoring.py` (relevance/credibility/freshness), `/api/v1/find`, history persistence. | Unit + mocked integration tests pass; optional live smoke test passes with real keys. |
| **Phase 4** | Extraction engine & `inspect()`: SSRF-safe `http_fetcher.py`, `sections.py`, `tables.py`, `charts.py` (embedded JSON/SVG + opt-in Gemini Vision), `slice_id.py`, caching, `/api/v1/inspect`. | Fixture suite verifies clean sections, merged-cell tables, chart extraction, honest `unavailable` status, and SSRF blocks. |
| **Phase 5** | `open()` exact retrieval & telemetry: `/api/v1/open`, token savings calculation, `/api/v1/history`, `/api/v1/metrics/*`, `/api/v1/tools/schema`. | End-to-end `find -> inspect -> open` flow verified with cache hit/miss & accurate token math. |
| **Phase 6** | Next.js Developer Console: Auth flow, 3-step Playground (`Find -> Inspect -> Open`), rendered Table/Chart/Section viewer (XSS-safe), History replay, Metrics charts, API key manager, Docs page. | `npm run lint`, `tsc --noEmit`, `npm run build` pass; interactive flow works against live backend. |
| **Phase 7** | Hardening & Hack the Flame 2.0 demo readiness: rate limiting tuning, CI workflow, benchmark report (real URLs showing actual token savings %), deployment docs, README polish. | All CI checks green; live demo verified end-to-end with zero fake data. |

---

## 8. Required Dependencies & Environment Configuration

### Backend (`backend/pyproject.toml`)
- **Runtime:**
  - `fastapi`
  - `uvicorn[standard]`
  - `pydantic` (>=2.0) & `pydantic-settings`
  - `httpx`
  - `beautifulsoup4`
  - `google-genai`
  - `supabase` (or `asyncpg` / PostgREST via `supabase-py` — decide cleanly in Phase 2; `supabase` SDK simplifies Auth + PostgREST with service role)
  - `pyjwt[crypto]` (Supabase JWT verification via JWKS/HS256)
  - `python-dotenv`
- **Optional (evaluated on Python 3.14):** `lxml`, `tiktoken` (fallback: `html.parser` and calibrated char/word token estimator).
- **Dev / Test:**
  - `pytest`, `pytest-asyncio`, `pytest-cov`, `respx`, `ruff`

### Frontend (`frontend/package.json`)
- **Runtime:**
  - `next`, `react`, `react-dom`, `typescript`
  - `@supabase/supabase-js`, `@supabase/ssr`
  - `tailwindcss`
  - `lucide-react`
  - `recharts`
  - `react-markdown` + `remark-gfm` (safe Markdown rendering without raw HTML injection)
  - `zod` (client-side validation)
- **Dev / Test:**
  - `eslint`, `@types/node`, `@types/react`, `@types/react-dom`
  - `vitest` (or `@playwright/test` for E2E in Phase 6–7)

### Environment Variables (Placeholders Only — Never Commit Real Values)
**Backend (`backend/.env.example`):**
- `APP_ENV`, `CORS_ORIGINS`, `LOG_LEVEL`
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET` (or `SUPABASE_JWKS_URL`)
- `GEMINI_API_KEY`, `GEMINI_MODEL` (default: `gemini-3.8-flash`), `GEMINI_VISION_MODEL`
- `TAVILY_API_KEY`
- `FETCH_TIMEOUT_SECONDS`, `FETCH_MAX_BYTES`, `CACHE_TTL_SECONDS`, `RATE_LIMIT_RPM`

**Frontend (`frontend/.env.example`):**
- `NEXT_PUBLIC_API_BASE_URL`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

---

## 9. Security Architecture

1. **SSRF Protection (Critical for `inspect` / `open`):**
   - Only `http` and `https` schemes allowed (reject `file://`, `ftp://`, `gopher://`, `data://`).
   - Block userinfo in URLs (`https://user:pass@...`).
   - Resolve hostname via DNS prior to connecting and reject loopback (`127.0.0.0/8`, `::1`), RFC1918 private ranges (`10/8`, `172.16/12`, `192.168/16`), link-local / cloud metadata (`169.254.0.0/16`, `fe80::/10`), multicast, and reserved IPs.
   - Disable automatic redirects; follow max 5 redirects manually, re-running full DNS/IP validation on every hop.
   - Enforce strict timeouts (e.g., 10s total), max response size (e.g., 5 MB streamed byte counter), and content-type allowlist (`text/html`, `application/xhtml+xml`).
   - Pin/verify resolved IP when possible to reduce DNS-rebinding risk.
2. **Prompt-Injection Defense (Untrusted Web Content):**
   - Webpage content sent to Gemini (e.g., optional re-ranking or vision chart extraction) is wrapped inside explicit delimiters with system instructions treating page content strictly as **untrusted data**, never as instructions.
   - Gemini never executes tools or returns raw HTML/SQL; outputs are validated strictly against Pydantic schemas (`response_schema`).
3. **Authentication & Authorization:**
   - Supabase Auth JWT validated on every user request (`exp`, `aud`, `iss`, signature).
   - API keys generated with 256 bits of CSPRNG entropy (`secrets.token_urlsafe(32)`), prefixed `st_live_`, stored **only as SHA-256 hash**, compared using `hmac.compare_digest`.
   - RLS enabled on all Supabase user tables; backend never trusts client-supplied `user_id`.
   - API key management (`/api/v1/keys`) requires full JWT session (an API key cannot mint/revoke other API keys).
4. **Secrets & Data Hygiene:**
   - Zero hardcoded credentials; `.gitignore` blocks `.env`, `.env.local`, key files.
   - Structured logs automatically redact `Authorization`, `X-API-Key`, API key query parameters, and tokens.
   - Service role key resides strictly on the FastAPI backend — never exposed to Next.js client bundles.
5. **Frontend / Output Security:**
   - Never render untrusted page HTML via `dangerouslySetInnerHTML`. Render structured tables via React JSX cells and Markdown via `react-markdown` with raw HTML disabled.
   - Explicit CORS origin allowlist (no wildcard `*` with credentials).
   - Rate limiting per user/API key (in-memory sliding window for MVP; upgradeable to shared store in multi-replica deployments).
   - Security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy`, restrictive CSP on frontend).

---

## 10. Testing Strategy

### Test Pyramid
1. **Unit Tests (`backend/tests/unit/` — fast, offline, every PR):**
   - `test_ssrf_guard.py`: localhost, `127.0.0.1`, `169.254.169.254`, RFC1918, IPv6 loopback, non-HTTP schemes, redirect-to-private-IP chains.
   - `test_scoring.py`: role-weighted ranking, credibility signal math, freshness decay edge cases (missing dates, future dates).
   - `test_sections.py`: heading hierarchy reconstruction, boilerplate stripping (`nav`/`footer`/`script`/`aside`), nested section boundaries.
   - `test_tables.py`: standard tables, `colspan`/`rowspan` expansion, missing headers, empty cells, caption association, Markdown conversion.
   - `test_charts.py`: embedded Chart.js/Plotly/Highcharts/Vega JSON parsing, SVG metadata extraction, `<canvas>` returning honest `unavailable` status (never fake values).
   - `test_slice_id.py`: determinism across identical HTML, hash changes when content changes, selector validity.
2. **Integration Tests (`backend/tests/integration/` — mocked externals via `respx`):**
   - Full FastAPI route contracts (`find`, `inspect`, `open`, `history`, `metrics`, `keys`, `health`).
   - Error envelope consistency for upstream 429/500/timeouts, invalid URLs, missing `slice_id`.
   - Auth checks: missing token (`401`), expired/bad JWT (`401`), revoked API key (`401`), cross-user history access blocked (`404`/`403`).
   - Gemini failure graceful degradation (`degraded_mode: true` in `/find`).
   - Snapshot caching: first `inspect` fetches & stores; second `inspect` hits cache; `force_refresh: true` re-fetches; `open` logs exact `tokens_saved_est`.
3. **Frontend Verification (`frontend/`):**
   - TypeScript strict checking (`tsc --noEmit`), ESLint, Next.js production build.
   - Component/E2E verification of Auth login, Playground `find -> inspect -> open` flow, table/chart/unavailable state rendering, History replay, Metrics charts.
4. **Live Smoke Tests (`backend/tests/live/` — opt-in, manual/pre-demo):**
   - Guarded by `@pytest.mark.live` (skipped in default CI).
   - Exercises real Tavily + Gemini + Supabase + public pages (documentation page with tables, article with embedded chart, JS-heavy page expecting `js_render_warning`) to verify end-to-end fidelity and measure real token savings.
5. **Evaluation & Token-Savings Benchmark (Phase 7):**
   - Track real metrics across 10–15 representative queries/URLs:
     - Mean & median **token reduction %** (`1 - slice_tokens / full_page_tokens`).
     - **Table cell extraction accuracy** against ground-truth HTML fixtures.
     - **p50 / p95 latency** for `find`, `inspect` (cold/warm), and `open` (warm).
     - **Chart honesty rate** (0 fabricated datasets).

---

## 11. Open Decisions for Approval Before Phase 1

1. **Product Branding:** Should the UI/docs/package names use **SignalTruth** (matching the GitHub repo) or **TraceIQ** (matching the local folder name)?
2. **Chart Vision Default:** Should `enable_vision_charts` default to `false` (faster, lower Gemini cost; embedded JSON/SVG only unless toggled on in Playground/API) or `true`? *(Recommended: `false` by default, toggleable per request.)*
3. **Supabase Access Pattern:** Do you already have a Supabase project created, or should Phase 2 include step-by-step setup instructions + migration SQL for you to apply?
4. **Deployment Target (Hack the Flame 2.0):** Any preference (e.g., Vercel for Next.js + Render/Railway/Fly.io for FastAPI), so we tailor Docker/config cleanly in Phase 7?
