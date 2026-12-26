"""Static contract tests for Supabase SQL migrations."""

from pathlib import Path

MIGRATIONS_DIR = Path(__file__).resolve().parents[2] / "supabase" / "migrations"

REQUIRED_TABLES = (
    "profiles",
    "search_queries",
    "search_results",
    "inspected_pages",
    "page_slices",
    "retrieval_logs",
    "benchmark_runs",
)


def _combined_sql() -> str:
    sql_files = sorted(MIGRATIONS_DIR.glob("*.sql"))
    assert sql_files, "Expected at least one SQL migration file"
    return "\n".join(path.read_text(encoding="utf-8").lower() for path in sql_files)


def test_all_required_tables_created_with_rls() -> None:
    sql = _combined_sql()
    for table in REQUIRED_TABLES:
        assert f"create table if not exists public.{table}" in sql, f"Missing table: {table}"
        assert f"alter table public.{table} enable row level security;" in sql, (
            f"RLS not enabled on: {table}"
        )


def test_unique_and_expiry_constraints_present() -> None:
    sql = _combined_sql()
    assert "constraint uq_inspected_pages_canonical_url unique (canonical_url)" in sql
    assert "constraint chk_inspected_pages_expiry check (expires_at > extracted_at)" in sql
    assert "constraint uq_search_results_query_url unique (query_id, url)" in sql
    assert "constraint uq_page_slices_page_slice_id unique (page_id, slice_id)" in sql
    assert "constraint uq_page_slices_page_position unique (page_id, position)" in sql


def test_no_api_credential_columns_in_schema() -> None:
    sql = _combined_sql()
    forbidden_tokens = ("api_key", "secret_key", "service_role_key", "tavily_key", "gemini_key")
    for token in forbidden_tokens:
        assert token not in sql, f"Credential-like identifier found in migration SQL: {token}"


def test_least_privilege_grants_and_anon_revocations() -> None:
    sql = _combined_sql()
    for table in REQUIRED_TABLES:
        assert f"revoke all on table public.{table} from anon;" in sql
    assert "grant select on table public.inspected_pages to authenticated;" in sql
    assert "grant select on table public.page_slices to authenticated;" in sql
    assert "grant select, insert, delete on table public.retrieval_logs to authenticated;" in sql
    assert "grant all on table public.inspected_pages to service_role;" in sql
    assert "grant all on table public.page_slices to service_role;" in sql
