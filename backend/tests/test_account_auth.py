"""Authentication, ownership, and cross-user isolation tests for account & history APIs."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

from httpx import ASGITransport, AsyncClient

from app.api.deps import get_account_repository
from app.core.config import Settings
from app.core.supabase import SupabaseManager
from app.main import create_app
from app.repositories.account_repository import AccountRepository


class _InMemoryQuery:
    def __init__(self, table: str, db: _InMemorySupabase) -> None:
        self._table = table
        self._db = db
        self._action = "select"
        self._payload: dict[str, Any] = {}
        self._eq: dict[str, Any] = {}
        self._in: dict[str, list[Any]] = {}
        self._limit: int | None = None

    def select(self, _columns: str) -> _InMemoryQuery:
        self._action = "select"
        return self

    def update(self, payload: dict[str, Any]) -> _InMemoryQuery:
        self._action = "update"
        self._payload = dict(payload)
        return self

    def delete(self) -> _InMemoryQuery:
        self._action = "delete"
        return self

    def eq(self, column: str, value: Any) -> _InMemoryQuery:
        self._eq[column] = value
        return self

    def in_(self, column: str, values: list[Any]) -> _InMemoryQuery:
        self._in[column] = list(values)
        return self

    def order(self, _column: str, desc: bool = False) -> _InMemoryQuery:  # noqa: ARG002
        return self

    def limit(self, count: int) -> _InMemoryQuery:
        self._limit = count
        return self

    def _matches(self, row: dict[str, Any]) -> bool:
        for col, val in self._eq.items():
            if row.get(col) != val:
                return False
        for col, vals in self._in.items():
            if row.get(col) not in vals:
                return False
        return True

    async def execute(self) -> Any:
        rows = self._db.tables[self._table]
        if self._action == "select":
            matched = [dict(r) for r in rows if self._matches(r)]
            if self._limit is not None:
                matched = matched[: self._limit]
            return type("Resp", (), {"data": matched})()
        if self._action == "update":
            updated = []
            for r in rows:
                if self._matches(r):
                    r.update(self._payload)
                    r["updated_at"] = datetime.now(UTC).isoformat()
                    updated.append(dict(r))
            return type("Resp", (), {"data": updated})()
        deleted = [dict(r) for r in rows if self._matches(r)]
        self._db.tables[self._table] = [r for r in rows if not self._matches(r)]
        return type("Resp", (), {"data": deleted})()


class _InMemorySupabase:
    def __init__(self) -> None:
        now = datetime.now(UTC)
        self.tables: dict[str, list[dict[str, Any]]] = {
            "profiles": [
                {
                    "id": "user-a",
                    "email": "alice@example.com",
                    "full_name": "Alice Smith",
                    "created_at": now.isoformat(),
                    "updated_at": now.isoformat(),
                },
                {
                    "id": "user-b",
                    "email": "bob@example.com",
                    "full_name": "Bob Jones",
                    "created_at": now.isoformat(),
                    "updated_at": now.isoformat(),
                },
            ],
            "search_queries": [
                {
                    "id": "search-a-1",
                    "user_id": "user-a",
                    "query": "private alice query",
                    "role": "researcher",
                    "freshness": "month",
                    "status": "completed",
                    "execution_time_ms": 210,
                    "created_at": now.isoformat(),
                },
                {
                    "id": "search-b-1",
                    "user_id": "user-b",
                    "query": "private bob query",
                    "role": "engineer",
                    "freshness": "week",
                    "status": "completed",
                    "execution_time_ms": 140,
                    "created_at": now.isoformat(),
                },
            ],
            "search_results": [
                {
                    "id": "res-a-1",
                    "query_id": "search-a-1",
                    "title": "Alice Source",
                    "url": "https://example.com/alice",
                    "publication_date": None,
                    "date_status": "missing",
                    "trust_score": 0.9,
                    "relevance_score": 0.95,
                    "why_it_fits": "Relevant",
                    "source_type": "docs",
                }
            ],
            "inspected_pages": [
                {
                    "id": "snap-valid",
                    "canonical_url": "https://example.com/valid-report",
                    "content_hash": "a" * 64,
                    "expires_at": (now + timedelta(hours=1)).isoformat(),
                },
                {
                    "id": "snap-expired",
                    "canonical_url": "https://example.com/old-report",
                    "content_hash": "b" * 64,
                    "expires_at": (now - timedelta(hours=1)).isoformat(),
                },
            ],
            "retrieval_logs": [
                {
                    "id": "log-a-valid",
                    "user_id": "user-a",
                    "operation": "open",
                    "url": "https://example.com/valid-report",
                    "slice_id": "table_001",
                    "status": "success",
                    "execution_time_ms": 22,
                    "created_at": now.isoformat(),
                },
                {
                    "id": "log-a-expired",
                    "user_id": "user-a",
                    "operation": "inspect",
                    "url": "https://example.com/old-report",
                    "slice_id": None,
                    "status": "success",
                    "execution_time_ms": 340,
                    "created_at": now.isoformat(),
                },
                {
                    "id": "log-b-1",
                    "user_id": "user-b",
                    "operation": "open",
                    "url": "https://example.com/valid-report",
                    "slice_id": "section_001",
                    "status": "success",
                    "execution_time_ms": 18,
                    "created_at": now.isoformat(),
                },
            ],
        }

    def table(self, name: str) -> _InMemoryQuery:
        return _InMemoryQuery(name, self)


def _build_app(test_settings: Settings):
    fake_db = _InMemorySupabase()
    manager = SupabaseManager(test_settings)
    manager._client = fake_db  # type: ignore[assignment]
    repo = AccountRepository(manager)

    app = create_app(settings_override=test_settings)
    app.dependency_overrides[get_account_repository] = lambda: repo
    return app, fake_db


async def test_private_endpoints_require_valid_non_expired_jwt(
    test_settings: Settings,
    make_jwt,
) -> None:
    app, _ = _build_app(test_settings)
    expired = make_jwt(sub="user-a", expires_delta=timedelta(seconds=-30))
    bad_sig = make_jwt(sub="user-a", secret="wrong-secret-key-that-is-also-long-enough-123")

    endpoints = [
        ("GET", "/api/v1/me"),
        ("PATCH", "/api/v1/me"),
        ("GET", "/api/v1/history/searches"),
        ("GET", "/api/v1/history/searches/search-a-1"),
        ("DELETE", "/api/v1/history/searches/search-a-1"),
        ("GET", "/api/v1/history/retrievals"),
    ]

    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        for method, path in endpoints:
            r_missing = await client.request(method, path, json={"full_name": "X"})
            assert r_missing.status_code == 401
            assert r_missing.json()["error"]["code"] == "UNAUTHORIZED"

            r_expired = await client.request(
                method,
                path,
                headers={"Authorization": f"Bearer {expired}"},
                json={"full_name": "X"},
            )
            assert r_expired.status_code == 401
            assert r_expired.json()["error"]["code"] == "TOKEN_EXPIRED"

            r_bad = await client.request(
                method,
                path,
                headers={"Authorization": f"Bearer {bad_sig}"},
                json={"full_name": "X"},
            )
            assert r_bad.status_code == 401
            assert r_bad.json()["error"]["code"] == "INVALID_TOKEN"


async def test_profile_ignores_spoofed_browser_user_id_and_updates_only_owner(
    test_settings: Settings,
    make_jwt,
) -> None:
    app, db = _build_app(test_settings)
    token_a = make_jwt(sub="user-a", email="alice@example.com")

    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        me = await client.get(
            "/api/v1/me?user_id=user-b",
            headers={"Authorization": f"Bearer {token_a}"},
        )
        assert me.status_code == 200
        assert me.json()["id"] == "user-a"
        assert me.json()["email"] == "alice@example.com"

        updated = await client.patch(
            "/api/v1/me",
            headers={"Authorization": f"Bearer {token_a}"},
            json={
                "id": "user-b",
                "user_id": "user-b",
                "email": "hacked@example.com",
                "full_name": "Alice Verified",
            },
        )
        assert updated.status_code == 200
        assert updated.json()["id"] == "user-a"
        assert updated.json()["email"] == "alice@example.com"
        assert updated.json()["full_name"] == "Alice Verified"

    bob = next(p for p in db.tables["profiles"] if p["id"] == "user-b")
    assert bob["full_name"] == "Bob Jones"


async def test_cross_user_history_isolation_and_snapshot_validity(
    test_settings: Settings,
    make_jwt,
) -> None:
    app, db = _build_app(test_settings)
    token_a = make_jwt(sub="user-a", email="alice@example.com")
    token_b = make_jwt(sub="user-b", email="bob@example.com")

    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        # User A sees ONLY Alice's searches
        list_a = await client.get(
            "/api/v1/history/searches",
            headers={"Authorization": f"Bearer {token_a}"},
        )
        assert list_a.status_code == 200
        assert [i["id"] for i in list_a.json()["items"]] == ["search-a-1"]

        # User B CANNOT read or delete User A's search record (IDOR blocked)
        read_cross = await client.get(
            "/api/v1/history/searches/search-a-1",
            headers={"Authorization": f"Bearer {token_b}"},
        )
        assert read_cross.status_code == 404
        assert read_cross.json()["error"]["code"] == "SEARCH_NOT_FOUND"

        del_cross = await client.delete(
            "/api/v1/history/searches/search-a-1",
            headers={"Authorization": f"Bearer {token_b}"},
        )
        assert del_cross.status_code == 404
        assert any(s["id"] == "search-a-1" for s in db.tables["search_queries"])

        # User A CAN read and delete their own search
        read_own = await client.get(
            "/api/v1/history/searches/search-a-1",
            headers={"Authorization": f"Bearer {token_a}"},
        )
        assert read_own.status_code == 200
        assert read_own.json()["results"][0]["title"] == "Alice Source"

        del_own = await client.delete(
            "/api/v1/history/searches/search-a-1",
            headers={"Authorization": f"Bearer {token_a}"},
        )
        assert del_own.status_code == 204
        assert not any(s["id"] == "search-a-1" for s in db.tables["search_queries"])

        # Retrieval history reflects snapshot_valid accurately and isolates users
        ret_a = await client.get(
            "/api/v1/history/retrievals",
            headers={"Authorization": f"Bearer {token_a}"},
        )
        assert ret_a.status_code == 200
        items_a = {item["id"]: item for item in ret_a.json()["items"]}
        assert set(items_a.keys()) == {"log-a-valid", "log-a-expired"}
        assert items_a["log-a-valid"]["snapshot_valid"] is True
        assert items_a["log-a-valid"]["snapshot_id"] == "snap-valid"
        assert items_a["log-a-expired"]["snapshot_valid"] is False
        assert items_a["log-a-expired"]["snapshot_id"] is None
