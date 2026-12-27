# TraceIQ — Development Log

Chronological log of completed engineering phases mapped directly to verified commits on `main`.

| Date | Commit | Author | Phase / Summary |
| :--- | :--- | :--- | :--- |
| 2026-12-26 | `7a9a48e` | Pratik-dotcom-11 | Phase 0: Initial requirements analysis & architecture blueprint (`docs/ARCHITECTURE.md`). |
| 2026-12-26 | `a9fb6cb` | Tusar Mallick | Documentation formatting update in `README.md`. |
| 2026-12-26 | `3e46223` | Pratik-dotcom-11 | Phase 1: Initialized Next.js + FastAPI monorepo, env templates, health check, landing page, and `pytest`. |
| 2026-12-26 | `df0e060`–`01fec0f` | Team | README clarity updates and canonical product rename to **TraceIQ**. |
| 2026-12-26 | `8dd4bf3` | Pratik-dotcom-11 | Phase 2: Applied Supabase migrations (`initial_schema`, `explicit_role_grants`), RLS policies, live PL/pgSQL tests, and `docs/DATABASE.md`. |
| 2026-12-26 | `6875d24` | Ayusi04 | Modular FastAPI foundation with middleware (request ID, timeout, rate limit, security headers) and JWT auth deps. |
| 2026-12-26 | `e7656ff` | Ayusi04 | Integrated Gemini (`google-genai`) and Tavily REST services with retries, schemas, and `docs/INTEGRATIONS.md`. |
| 2026-12-26 | `8cfef11` | Ayusi04 | Implemented `POST /api/v1/find` engine with ranking, caching, dedup, and tests. |
| 2026-12-26 | `7b19fe1` | Ayusi04 | Implemented SSRF-hardened `POST /api/v1/inspect` engine, slice snapshots, tests, and `docs/INSPECT_LIMITATIONS.md`. |
| 2026-12-26 | `220d71a` | Pratik-dotcom-11 | Implemented `POST /api/v1/open` connected to `InspectService`, embedded JSON chart parsing, single-row DB lookup, expiry/hash verification, and `retrieval_logs`. |
| 2026-12-26 | `e6adeab` | Pratik-dotcom-11 | Built 14-part dark/light CSS-token design system, reusable `components/ui/*`, global responsive shell, and `/design-system`. |
| 2026-12-26 | `415a823` | Pratik-dotcom-11 | Built complete Landing (`/`), Dashboard (`/dashboard`), Search (`/search`), Inspect (`/inspect`), Evidence Viewer (`/open`), and History (`/history`). |
| 2026-12-26 | `b537edf` | Pratik-dotcom-11 | Integrated full Supabase Auth (`/login`, `/signup`, `/reset-password`, middleware, `AuthProvider`), protected routes, `/me`, `/history/*`, and cross-user isolation tests. |
| 2026-12-26 | `e9f29cd` | tusarmallick27 | Added interactive `/playground` for `FIND`, `INSPECT`, and `OPEN`. |
| 2026-12-26 | `b3cdb75` | Pratik-dotcom-11 | Built reproducible 20-query benchmark suite (`dataset_v1.json`), metrics engine, Baseline comparison, Supabase persistence, CLI runner, and `/benchmarks` dashboard. |
| 2026-12-26 | `2ba574c` | Pratik-dotcom-11 | Built official `mcp 1.30.0` Python SDK server (`find`, `inspect`, `open`) with remote bearer/JWT auth, timeouts, logging, tests, and `docs/MCP_INTEGRATION.md`. |
| 2026-12-26 | `db8f64c` | Pratik-dotcom-11 | Security/QA audit fixes: `RequestSizeLimitMiddleware` (1 MB), `SafeHttpFetcher` concurrency semaphore (8), frontend security headers, regression tests, and `docs/QA_AUDIT_REPORT.md`. |
| 2026-12-26 | `1fc83b2` | Pratik-dotcom-11 | Prepared Render (`render.yaml`, `backend/Dockerfile`), Vercel (`frontend/vercel.json`), GitHub Actions CI, `docs/DEPLOYMENT_REPORT.md`, and `docs/HACKATHON_DEMO_PLAYBOOK.md`. |
| 2026-12-27 | pending | Pratik-dotcom-11 | Configured root `vercel.json` for **Vercel Services (Beta)** (`frontend` + `backend`, top-level public rewrites & security headers, `BACKEND_URL` service binding), and updated frontend API client/UI for same-origin `/api/*` and server-side binding resolution. |

## Working Rules Adopted (2026-12-26)
- Inspect existing code before changing it; implement one verified phase at a time.
- Ask for explicit approval before deleting important files, dropping DB tables, destructive migrations, major architecture changes, purchasing services, changing production credentials, or breaking deployments.
- Never invent API keys, mock production responses, or hide failing tests.
- Maintain `PROJECT_STATUS.md`, `ARCHITECTURE.md`, `DEVELOPMENT_LOG.md`, and `KNOWN_ISSUES.md` after each phase.
- Report all 7 summary items after every major phase.
