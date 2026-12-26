-- SignalTruth / TraceIQ — Initial Database Schema
-- Target: Supabase PostgreSQL 17
-- Migration: 20261226152500_initial_schema.sql
--
-- Security principles:
--   1. Row-Level Security (RLS) is ENABLED on every public table.
--   2. User-owned tables enforce (select auth.uid()) ownership policies.
--   3. Shared page cache tables (inspected_pages, page_slices) are readable
--      by authenticated users and writable ONLY by service_role.
--   4. Zero API keys, secrets, or provider credentials are stored in any table.
--   5. All trigger/helper functions lock search_path = ''.

-- ---------------------------------------------------------------------------
-- Extensions (pgcrypto provides gen_random_uuid on older PG; built-in on PG17)
-- ---------------------------------------------------------------------------
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Utility Trigger Functions
-- ---------------------------------------------------------------------------
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 1. profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique check (char_length(trim(email)) > 0),
  full_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;

create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy "profiles_delete_own"
  on public.profiles for delete
  to authenticated
  using ((select auth.uid()) = id);

-- ---------------------------------------------------------------------------
-- 2. search_queries (user search history)
-- ---------------------------------------------------------------------------
create table if not exists public.search_queries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  query text not null check (char_length(trim(query)) > 0),
  role text not null default 'general'
    check (role in ('general', 'researcher', 'engineer', 'analyst', 'developer', 'journalist', 'legal')),
  freshness text not null default 'any'
    check (freshness in ('any', 'day', 'week', 'month', 'year')),
  status text not null default 'completed'
    check (status in ('pending', 'completed', 'degraded', 'failed')),
  execution_time_ms integer
    check (execution_time_ms is null or execution_time_ms >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_search_queries_user_created
  on public.search_queries (user_id, created_at desc);

create index if not exists idx_search_queries_status
  on public.search_queries (status);

alter table public.search_queries enable row level security;

create policy "search_queries_select_own"
  on public.search_queries for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "search_queries_insert_own"
  on public.search_queries for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "search_queries_update_own"
  on public.search_queries for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "search_queries_delete_own"
  on public.search_queries for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 3. search_results (ranked candidates per search query)
-- ---------------------------------------------------------------------------
create table if not exists public.search_results (
  id uuid primary key default gen_random_uuid(),
  query_id uuid not null references public.search_queries (id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0),
  url text not null check (url ~* '^https?://'),
  publication_date timestamptz,
  date_status text not null default 'unknown'
    check (date_status in ('verified', 'estimated', 'missing', 'unknown')),
  trust_score numeric(5, 4)
    check (trust_score is null or (trust_score >= 0 and trust_score <= 1)),
  relevance_score numeric(5, 4)
    check (relevance_score is null or (relevance_score >= 0 and relevance_score <= 1)),
  why_it_fits text,
  source_type text not null default 'web'
    check (source_type in ('web', 'docs', 'research', 'news', 'gov', 'edu', 'blog', 'forum', 'unknown')),
  created_at timestamptz not null default now(),
  constraint uq_search_results_query_url unique (query_id, url)
);

create index if not exists idx_search_results_query_relevance
  on public.search_results (query_id, relevance_score desc nulls last);

create index if not exists idx_search_results_url
  on public.search_results (url);

alter table public.search_results enable row level security;

create policy "search_results_select_own"
  on public.search_results for select
  to authenticated
  using (
    exists (
      select 1
      from public.search_queries sq
      where sq.id = search_results.query_id
        and sq.user_id = (select auth.uid())
    )
  );

create policy "search_results_insert_own"
  on public.search_results for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.search_queries sq
      where sq.id = search_results.query_id
        and sq.user_id = (select auth.uid())
    )
  );

create policy "search_results_update_own"
  on public.search_results for update
  to authenticated
  using (
    exists (
      select 1
      from public.search_queries sq
      where sq.id = search_results.query_id
        and sq.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.search_queries sq
      where sq.id = search_results.query_id
        and sq.user_id = (select auth.uid())
    )
  );

create policy "search_results_delete_own"
  on public.search_results for delete
  to authenticated
  using (
    exists (
      select 1
      from public.search_queries sq
      where sq.id = search_results.query_id
        and sq.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- 4. inspected_pages (shared webpage snapshot cache, deduped by canonical_url)
-- ---------------------------------------------------------------------------
create table if not exists public.inspected_pages (
  id uuid primary key default gen_random_uuid(),
  url text not null check (url ~* '^https?://'),
  canonical_url text not null check (canonical_url ~* '^https?://'),
  page_title text,
  content_hash text not null check (char_length(trim(content_hash)) >= 16),
  extraction_status text not null default 'extracted'
    check (extraction_status in ('pending', 'extracted', 'partial', 'failed', 'js_required')),
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object'),
  warnings jsonb not null default '[]'::jsonb
    check (jsonb_typeof(warnings) = 'array'),
  extracted_at timestamptz not null default now(),
  expires_at timestamptz not null,
  constraint uq_inspected_pages_canonical_url unique (canonical_url),
  constraint chk_inspected_pages_expiry check (expires_at > extracted_at)
);

create index if not exists idx_inspected_pages_expires_at
  on public.inspected_pages (expires_at);

create index if not exists idx_inspected_pages_url
  on public.inspected_pages (url);

create index if not exists idx_inspected_pages_metadata_gin
  on public.inspected_pages using gin (metadata);

alter table public.inspected_pages enable row level security;

create policy "inspected_pages_select_authenticated"
  on public.inspected_pages for select
  to authenticated
  using (true);

create policy "inspected_pages_service_insert"
  on public.inspected_pages for insert
  to service_role
  with check (true);

create policy "inspected_pages_service_update"
  on public.inspected_pages for update
  to service_role
  using (true)
  with check (true);

create policy "inspected_pages_service_delete"
  on public.inspected_pages for delete
  to service_role
  using (true);

-- ---------------------------------------------------------------------------
-- 5. page_slices (addressable sections, tables, charts per inspected page)
-- ---------------------------------------------------------------------------
create table if not exists public.page_slices (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.inspected_pages (id) on delete cascade,
  slice_id text not null check (char_length(trim(slice_id)) > 0),
  heading text,
  slice_type text not null
    check (slice_type in ('section', 'table', 'chart')),
  position integer not null check (position >= 0),
  relevance_score numeric(5, 4)
    check (relevance_score is null or (relevance_score >= 0 and relevance_score <= 1)),
  content jsonb not null default '{}'::jsonb
    check (jsonb_typeof(content) = 'object'),
  created_at timestamptz not null default now(),
  constraint uq_page_slices_page_slice_id unique (page_id, slice_id),
  constraint uq_page_slices_page_position unique (page_id, position)
);

create index if not exists idx_page_slices_page_type
  on public.page_slices (page_id, slice_type);

create index if not exists idx_page_slices_page_relevance
  on public.page_slices (page_id, relevance_score desc nulls last);

create index if not exists idx_page_slices_content_gin
  on public.page_slices using gin (content);

alter table public.page_slices enable row level security;

create policy "page_slices_select_authenticated"
  on public.page_slices for select
  to authenticated
  using (true);

create policy "page_slices_service_insert"
  on public.page_slices for insert
  to service_role
  with check (true);

create policy "page_slices_service_update"
  on public.page_slices for update
  to service_role
  using (true)
  with check (true);

create policy "page_slices_service_delete"
  on public.page_slices for delete
  to service_role
  using (true);

-- ---------------------------------------------------------------------------
-- 6. retrieval_logs (append/delete-only per-user telemetry for find/inspect/open)
-- ---------------------------------------------------------------------------
create table if not exists public.retrieval_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  operation text not null
    check (operation in ('find', 'inspect', 'open')),
  url text check (url is null or url ~* '^https?://'),
  slice_id text,
  status text not null default 'success'
    check (status in ('success', 'error', 'timeout', 'blocked', 'not_found')),
  execution_time_ms integer
    check (execution_time_ms is null or execution_time_ms >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_retrieval_logs_user_created
  on public.retrieval_logs (user_id, created_at desc);

create index if not exists idx_retrieval_logs_user_operation
  on public.retrieval_logs (user_id, operation, created_at desc);

create index if not exists idx_retrieval_logs_url
  on public.retrieval_logs (url)
  where url is not null;

alter table public.retrieval_logs enable row level security;

create policy "retrieval_logs_select_own"
  on public.retrieval_logs for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "retrieval_logs_insert_own"
  on public.retrieval_logs for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "retrieval_logs_delete_own"
  on public.retrieval_logs for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 7. benchmark_runs (per-user evaluation runs & metrics)
-- ---------------------------------------------------------------------------
create table if not exists public.benchmark_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  benchmark_name text not null check (char_length(trim(benchmark_name)) > 0),
  results jsonb not null default '[]'::jsonb
    check (jsonb_typeof(results) = 'array'),
  metrics jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metrics) = 'object'),
  created_at timestamptz not null default now()
);

create index if not exists idx_benchmark_runs_user_created
  on public.benchmark_runs (user_id, created_at desc);

create index if not exists idx_benchmark_runs_name
  on public.benchmark_runs (benchmark_name);

alter table public.benchmark_runs enable row level security;

create policy "benchmark_runs_select_own"
  on public.benchmark_runs for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "benchmark_runs_insert_own"
  on public.benchmark_runs for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "benchmark_runs_update_own"
  on public.benchmark_runs for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "benchmark_runs_delete_own"
  on public.benchmark_runs for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Defense-in-depth: revoke anonymous table privileges on all public tables
-- ---------------------------------------------------------------------------
revoke all on table public.profiles from anon;
revoke all on table public.search_queries from anon;
revoke all on table public.search_results from anon;
revoke all on table public.inspected_pages from anon;
revoke all on table public.page_slices from anon;
revoke all on table public.retrieval_logs from anon;
revoke all on table public.benchmark_runs from anon;

-- ---------------------------------------------------------------------------
-- Cache Expiration Helper (service_role only)
-- ---------------------------------------------------------------------------
create or replace function public.purge_expired_inspected_pages()
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  deleted_count integer;
begin
  delete from public.inspected_pages
  where expires_at <= now();

  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

revoke all on function public.purge_expired_inspected_pages() from public, anon, authenticated;
grant execute on function public.purge_expired_inspected_pages() to service_role;

-- ---------------------------------------------------------------------------
-- Documentation comments
-- ---------------------------------------------------------------------------
comment on table public.profiles is 'User profile records linked 1:1 to auth.users. Contains no API credentials.';
comment on table public.search_queries is 'User-owned search history for find(query, role, freshness) calls.';
comment on table public.search_results is 'Ranked candidate URLs linked to a search_queries entry.';
comment on table public.inspected_pages is 'Shared webpage snapshot cache deduplicated by canonical_url with expires_at TTL.';
comment on table public.page_slices is 'Addressable section, table, or chart slices extracted from an inspected_pages snapshot.';
comment on table public.retrieval_logs is 'User-owned append/delete-only execution logs for find, inspect, and open operations.';
comment on table public.benchmark_runs is 'User-owned evaluation runs with structured results and aggregate metrics.';
comment on function public.purge_expired_inspected_pages() is 'Deletes expired inspected_pages rows (cascading page_slices) and returns row count.';
