# TraceIQ — Known Issues & Open Actions

> **Last Updated:** 2026-12-26  
> **Policy:** Document all verified gaps, dependency advisories, and limitations honestly. Never suppress failures or fake passing states.

---

## Active Open Items

| ID | Severity | Area | Description | Owner / Status |
| :--- | :--- | :--- | :--- | :--- |
| `ISS-001` | High (setup blocker for live search) | Credentials | Real `GEMINI_API_KEY`, `TAVILY_API_KEY`, `SUPABASE_SECRET_KEY`, `SUPABASE_JWT_SECRET`, and `NEXT_PUBLIC_SUPABASE_*` values are not yet configured locally or on Render/Vercel. Live external smoke tests (`2 skipped`) and live benchmark runs await these keys. | **Product Owner action required** |
| `ISS-002` | High (setup blocker for public URL) | Deployment | `render.yaml` and `frontend/vercel.json` are ready, but Render (`traceiq-api`) and Vercel (`traceiq`) services have not yet been created/deployed with live URLs. Supabase Auth Redirect URLs must be updated once Vercel URL exists. | **Product Owner action required** |
| `ISS-003` | Medium (build-time dep) | Dependencies | `npm audit` reported 2 transitive advisories (1 moderate, 1 high) on `postcss <= 8.5.22` bundled inside `next@15.5.31`. Not forced because fix requires major breaking upgrade to `next@16.5.3`. TraceIQ never passes untrusted webpage CSS into PostCSS. | Planned upgrade (needs approval) |
| `ISS-004` | Low | Scalability | `SlidingWindowRateLimiter` and `AsyncTTLCache` are in-memory per process. Multi-replica backend deployments should move to Redis/Upstash. | Deferred post-MVP |
| `ISS-005` | Low | Extraction | Static `httpx` + `BeautifulSoup` parser cannot execute JavaScript on client-side SPAs or read `<canvas>` pixel charts without embedded JSON. These are flagged honestly (`js_required` / `unavailable`). | Deferred post-MVP |
| `ISS-006` | Low | Tooling / Warnings | `pytest` emits Python 3.16 deprecation warnings from `pytest-asyncio 0.26` (`asyncio.get_event_loop_policy`) and `starlette.testclient` (`httpx2`). All tests pass functionally. | Deferred cleanup |
| `ISS-007` | Low | Git Remote | Local `origin` still points to `https://github.com/Pratik-dotcom-11/SignalTruth.git`, which GitHub redirects to `https://github.com/Pratik-dotcom-11/TraceIQ.git`. | Can update anytime |
| `ISS-008` | Low | Verification | Automated browser E2E check on `localhost:3000` timed out waiting for IDE navigation permission approval; manual browser click-through recommended after setting live keys. | Ready to re-run when approved |

---

## Resolved Issues

| ID | Resolution | Commit |
| :--- | :--- | :--- |
| `RES-001` | Postgres 17 denied `authenticated` table DML without explicit grants (caught during live RLS testing); fixed via `20261226153000_explicit_role_grants.sql` without disabling RLS. | `8dd4bf3` |
| `RES-002` | Backend lacked inbound HTTP body size limit; added `RequestSizeLimitMiddleware` (`MAX_REQUEST_BYTES=1048576`). | `db8f64c` |
| `RES-003` | `SafeHttpFetcher` lacked outbound concurrency cap; added `asyncio.Semaphore(fetch_max_concurrency=8)`. | `db8f64c` |
| `RES-004` | Frontend lacked HTTP security headers; added `nosniff`, `DENY`, `Referrer-Policy`, and `Permissions-Policy` in `next.config.ts` & `vercel.json`. | `db8f64c` / `1fc83b2` |
