-- SignalTruth / TraceIQ — Explicit Least-Privilege Table Grants
-- Target: Supabase PostgreSQL 17
-- Migration: 20261226153000_explicit_role_grants.sql
--
-- RLS remains STRICTLY ENABLED on every table.
-- These grants provide only the minimum table privileges required so RLS
-- policies can evaluate per-user ownership for `authenticated` and allow
-- backend cache writes strictly via `service_role`.

-- User-owned tables: CRUD allowed under owner-only RLS policies
grant select, insert, update, delete on table public.profiles to authenticated;
grant select, insert, update, delete on table public.search_queries to authenticated;
grant select, insert, update, delete on table public.search_results to authenticated;
grant select, insert, update, delete on table public.benchmark_runs to authenticated;

-- Append/delete-only telemetry (no UPDATE privilege for authenticated clients)
grant select, insert, delete on table public.retrieval_logs to authenticated;

-- Shared web cache: read-only for authenticated users; writes strictly service_role
grant select on table public.inspected_pages to authenticated;
grant select on table public.page_slices to authenticated;

-- Backend service role full access
grant all on table public.profiles to service_role;
grant all on table public.search_queries to service_role;
grant all on table public.search_results to service_role;
grant all on table public.inspected_pages to service_role;
grant all on table public.page_slices to service_role;
grant all on table public.retrieval_logs to service_role;
grant all on table public.benchmark_runs to service_role;

-- Defense-in-depth: ensure anon remains denied
revoke all on table public.profiles from anon;
revoke all on table public.search_queries from anon;
revoke all on table public.search_results from anon;
revoke all on table public.inspected_pages from anon;
revoke all on table public.page_slices from anon;
revoke all on table public.retrieval_logs from anon;
revoke all on table public.benchmark_runs from anon;
