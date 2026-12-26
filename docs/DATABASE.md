# Database Schema & Security Documentation

> **Platform:** Supabase PostgreSQL 17  
> **Project:** `TraceIQ` (`eu-central-1`)  
> **Migrations:**
> - [`supabase/migrations/20261226152500_initial_schema.sql`](../supabase/migrations/20261226152500_initial_schema.sql)
> - [`supabase/migrations/20261226153000_explicit_role_grants.sql`](../supabase/migrations/20261226153000_explicit_role_grants.sql)

---

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "1:1 cascade"
    PROFILES ||--o{ SEARCH_QUERIES : "owns"
    SEARCH_QUERIES ||--o{ SEARCH_RESULTS : "produces"
    INSPECTED_PAGES ||--o{ PAGE_SLICES : "contains"
    PROFILES ||--o{ RETRIEVAL_LOGS : "records"
    PROFILES ||--o{ BENCHMARK_RUNS : "runs"

    PROFILES {
        uuid id PK "FK -> auth.users.id"
        text email UK "NOT NULL"
        text full_name
        timestamptz created_at
        timestamptz updated_at "auto-updated by trigger"
    }

    SEARCH_QUERIES {
        uuid id PK "gen_random_uuid()"
        uuid user_id FK "FK -> profiles.id"
        text query "NOT NULL"
        text role "CHECK enum"
        text freshness "CHECK enum"
        text status "CHECK enum"
        integer execution_time_ms ">= 0"
        timestamptz created_at
    }

    SEARCH_RESULTS {
        uuid id PK "gen_random_uuid()"
        uuid query_id FK "FK -> search_queries.id"
        text title "NOT NULL"
        text url "http(s) CHECK, UNIQUE(query_id, url)"
        timestamptz publication_date
        text date_status "CHECK enum"
        numeric trust_score "0..1"
        numeric relevance_score "0..1"
        text why_it_fits
        text source_type "CHECK enum"
        timestamptz created_at
    }

    INSPECTED_PAGES {
        uuid id PK "gen_random_uuid()"
        text url "http(s) CHECK"
        text canonical_url UK "http(s) CHECK, dedupes snapshots"
        text page_title
        text content_hash "len >= 16"
        text extraction_status "CHECK enum"
        jsonb metadata "object"
        jsonb warnings "array"
        timestamptz extracted_at
        timestamptz expires_at "> extracted_at"
    }

    PAGE_SLICES {
        uuid id PK "gen_random_uuid()"
        uuid page_id FK "FK -> inspected_pages.id"
        text slice_id "UNIQUE(page_id, slice_id)"
        text heading
        text slice_type "section | table | chart"
        integer position "UNIQUE(page_id, position)"
        numeric relevance_score "0..1"
        jsonb content "object"
        timestamptz created_at
    }

    RETRIEVAL_LOGS {
        uuid id PK "gen_random_uuid()"
        uuid user_id FK "FK -> profiles.id"
        text operation "find | inspect | open"
        text url "nullable http(s)"
        text slice_id
        text status "CHECK enum"
        integer execution_time_ms ">= 0"
        timestamptz created_at
    }

    BENCHMARK_RUNS {
        uuid id PK "gen_random_uuid()"
        uuid user_id FK "FK -> profiles.id"
        text benchmark_name "NOT NULL"
        jsonb results "array"
        jsonb metrics "object"
        timestamptz created_at
    }
```

---

## 2. Table Details & Constraints

| Table | Primary Key | Foreign Keys | Unique Constraints | Key Checks |
| :--- | :--- | :--- | :--- | :--- |
| `profiles` | `id` (`uuid`) | `id → auth.users(id)` `ON DELETE CASCADE` | `email` | Non-empty `email` |
| `search_queries` | `id` (`uuid`) | `user_id → profiles(id)` `ON DELETE CASCADE` | — | Allowed `role`, `freshness`, `status`; `execution_time_ms >= 0` |
| `search_results` | `id` (`uuid`) | `query_id → search_queries(id)` `ON DELETE CASCADE` | `(query_id, url)` | `http(s)` URL; `trust_score`/`relevance_score` in `[0, 1]`; `date_status`, `source_type` |
| `inspected_pages` | `id` (`uuid`) | — | `canonical_url` | `http(s)` URLs; `content_hash` length ≥ 16; `expires_at > extracted_at`; JSONB types |
| `page_slices` | `id` (`uuid`) | `page_id → inspected_pages(id)` `ON DELETE CASCADE` | `(page_id, slice_id)`, `(page_id, position)` | `slice_type` in `section/table/chart`; `position >= 0`; `relevance_score` in `[0, 1]` |
| `retrieval_logs` | `id` (`uuid`) | `user_id → profiles(id)` `ON DELETE CASCADE` | — | `operation` in `find/inspect/open`; `status` enum; `execution_time_ms >= 0` |
| `benchmark_runs` | `id` (`uuid`) | `user_id → profiles(id)` `ON DELETE CASCADE` | — | `results` JSONB array; `metrics` JSONB object |

---

## 3. Indexes

- **User history & telemetry:**
  - `idx_search_queries_user_created (user_id, created_at DESC)`
  - `idx_search_queries_status (status)`
  - `idx_retrieval_logs_user_created (user_id, created_at DESC)`
  - `idx_retrieval_logs_user_operation (user_id, operation, created_at DESC)`
  - `idx_retrieval_logs_url (url) WHERE url IS NOT NULL` (partial index)
  - `idx_benchmark_runs_user_created (user_id, created_at DESC)`
  - `idx_benchmark_runs_name (benchmark_name)`
- **Result & slice lookup:**
  - `idx_search_results_query_relevance (query_id, relevance_score DESC NULLS LAST)`
  - `idx_search_results_url (url)`
  - `idx_page_slices_page_type (page_id, slice_type)`
  - `idx_page_slices_page_relevance (page_id, relevance_score DESC NULLS LAST)`
- **Cache expiration & JSONB search:**
  - `idx_inspected_pages_expires_at (expires_at)`
  - `idx_inspected_pages_url (url)`
  - `idx_inspected_pages_metadata_gin USING gin (metadata)`
  - `idx_page_slices_content_gin USING gin (content)`

---

## 4. Row-Level Security (RLS) Policy Matrix

RLS is **enabled on all 7 tables**, and all privileges are **revoked from `anon`**. Every ownership predicate wraps `auth.uid()` in `(select auth.uid())` for Postgres query-planner `initPlan` caching.

| Table | `anon` | `authenticated` | `service_role` |
| :--- | :--- | :--- | :--- |
| `profiles` | Denied | `SELECT`, `INSERT`, `UPDATE`, `DELETE` own row (`id = auth.uid()`) | Full backend access |
| `search_queries` | Denied | `SELECT`, `INSERT`, `UPDATE`, `DELETE` own rows (`user_id = auth.uid()`) | Full backend access |
| `search_results` | Denied | `SELECT`, `INSERT`, `UPDATE`, `DELETE` rows belonging to own `search_queries` | Full backend access |
| `inspected_pages` | Denied | `SELECT` only (shared public-web cache) | `INSERT`, `UPDATE`, `DELETE` (cache writer) |
| `page_slices` | Denied | `SELECT` only (shared public-web cache) | `INSERT`, `UPDATE`, `DELETE` (cache writer) |
| `retrieval_logs` | Denied | `SELECT`, `INSERT`, `DELETE` own rows (no client `UPDATE`) | Full backend access |
| `benchmark_runs` | Denied | `SELECT`, `INSERT`, `UPDATE`, `DELETE` own rows (`user_id = auth.uid()`) | Full backend access |

### Credential Hygiene
- **Zero** API keys, Gemini/Tavily tokens, or Supabase secrets are stored in any database table.
- `SUPABASE_SERVICE_ROLE_KEY` lives strictly in backend environment variables—never in client bundles or migrations.

---

## 5. Timestamp Management & Cache Expiration

- `public.handle_updated_at()` automatically updates `profiles.updated_at` on every `UPDATE`.
- `public.handle_new_user()` (`SECURITY DEFINER`, `SET search_path = ''`, execute revoked from `public`/`anon`/`authenticated`) automatically inserts a `profiles` row whenever a user signs up in `auth.users`.
- `inspected_pages.canonical_url` is `UNIQUE`, guaranteeing **one active snapshot per canonical URL** (no duplicates). Re-fetching after `expires_at` upserts the row in place.
- `public.purge_expired_inspected_pages()` (`service_role` only) removes expired rows from `inspected_pages` and cascades their `page_slices`. Call it periodically via FastAPI background job or `pg_cron` once scheduled.

---

## 6. Verification Results (Executed Against Live Supabase Project)

- Both migrations applied cleanly via Supabase MCP `apply_migration`:
  - `initial_schema` (`20261226095614`)
  - `explicit_role_grants` (`20261226095734`) — added after live RLS testing caught Postgres 17 denying `authenticated` DML without explicit table grants.
- Live PL/pgSQL verification passed (`ALL_DATABASE_AND_RLS_TESTS_PASSED`, **0 leftover rows**):
  - Verified `handle_new_user()` auto-creates `profiles` on `auth.users` insert and `handle_updated_at()` refreshes `updated_at`.
  - Verified cross-user RLS isolation (`user_b` saw `0` rows of `user_a`'s `search_queries`, `search_results`, `retrieval_logs`, `benchmark_runs`, and could not insert into or delete `user_a`'s data).
  - Verified `authenticated` users can `SELECT` `inspected_pages`/`page_slices`, cannot `INSERT` into them, and cannot `UPDATE` `retrieval_logs`.
  - Verified `anon` is denied access across all tables.
  - Verified uniqueness & check constraints (`canonical_url`, `(query_id, url)`, `(page_id, slice_id)`, `(page_id, position)`, `expires_at > extracted_at`, `trust_score` in `[0, 1]`).
  - Verified `purge_expired_inspected_pages()` deletes expired rows and cascades `page_slices`.
- Supabase Security Advisor (`get_advisors` type `security`): **0 lints**.
- Supabase Performance Advisor (`get_advisors` type `performance`): **0 warnings/errors** (only expected `INFO unused_index` notices while tables are empty).
