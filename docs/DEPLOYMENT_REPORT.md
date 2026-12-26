# TraceIQ — Production Deployment Report & Checklist

> **Prepared:** 2026-12-26  
> **Architecture:** Vercel (Next.js) → Render (FastAPI Docker) → Supabase Cloud (PostgreSQL 17 + Auth) + Gemini API + Tavily API  
> **Honesty note:** No public Vercel or Render URL has been fabricated. Backend and frontend are **deployment-ready**; live public deployment requires setting your real API secrets in Render and Vercel dashboards.

---

## 1. Current Verified Readiness Status

| Component | Status | Verified Evidence |
| :--- | :--- | :--- |
| **Supabase Cloud Database** | **LIVE & VERIFIED** | Project `TraceIQ` (`https://dewauhogoixlfmasjrmf.supabase.co`, `eu-central-1`, Postgres 17.12). Migrations applied: `20261226095614` (`initial_schema`) & `20261226095734` (`explicit_role_grants`). |
| **Supabase RLS Policies** | **VERIFIED** | RLS enabled on all 7 tables; `anon` denied; live PL/pgSQL cross-user isolation tests passed; Security Advisor: **0 lints**. |
| **Backend Automated Tests** | **VERIFIED** | `122 passed, 2 skipped` (`pytest`), `ruff check app tests scripts` clean. All 3 endpoints (`/api/v1/find`, `/api/v1/inspect`, `/api/v1/open`) + `/me`, `/history/*`, `/benchmarks/*`, and MCP server tested. |
| **Frontend Production Build** | **VERIFIED** | `eslint .` clean; `next build` passed — **15/15 static routes** + `ƒ Middleware (95.7 kB)`. |
| **API Credentials (Gemini / Tavily / Supabase keys)** | **PENDING USER INPUT** | Local `backend/.env` and `frontend/.env.local` are intentionally not committed. Opt-in live Gemini/Tavily smoke tests remain skipped until real keys are set. |
| **Render Backend Service** | **CONFIG READY** | [render.yaml](../render.yaml) & [backend/Dockerfile](../backend/Dockerfile) authored; **not yet deployed to a public Render URL**. |
| **Vercel Frontend Project** | **CONFIG READY** | [frontend/vercel.json](../frontend/vercel.json) authored; Vercel MCP connected, no `traceiq` project created yet. |
| **Live Public Smoke Test** | **PENDING DEPLOY** | Run checklist in Section 5 after provisioning Render + Vercel + env vars. |

---

## 2. Production Environment Variables

### Backend (Render — `traceiq-api`)
| Variable | Value / Source | Required |
| :--- | :--- | :---: |
| `APP_ENV` | `production` | Yes |
| `CORS_ORIGINS` | Exact Vercel origin (e.g. `https://<your-app>.vercel.app`, **no wildcard `*`**) | Yes |
| `SUPABASE_URL` | `https://dewauhogoixlfmasjrmf.supabase.co` | Yes |
| `SUPABASE_SECRET_KEY` | Supabase Dashboard → Settings → API (secret/service role key) | Yes |
| `SUPABASE_JWT_SECRET` | Supabase Dashboard → Settings → API → JWT Secret | Yes |
| `GEMINI_API_KEY` | Google AI Studio key | Yes |
| `GEMINI_MODEL` | `gemini-helium` (or your active Gemini model ID) | Yes |
| `TAVILY_API_KEY` | Tavily Dashboard API key | Yes |
| `MCP_AUTH_TOKEN` | Long CSPRNG secret (`openssl rand -hex 32`) if exposing remote MCP | Optional |
| `MAX_REQUEST_BYTES` | `1048576` (1 MB inbound cap) | Default set |
| `FETCH_MAX_CONCURRENCY` | `8` (outbound semaphore cap) | Default set |
| `RATE_LIMIT_RPM` | `60` | Default set |

### Frontend (Vercel — Root Directory: `frontend`)
| Variable | Value / Source | Required |
| :--- | :--- | :---: |
| `NEXT_PUBLIC_API_BASE_URL` | Exact Render URL (e.g. `https://traceiq-api.onrender.com`) | Yes |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://dewauhogoixlfmasjrmf.supabase.co` | Yes |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase Dashboard → Settings → API (public anon/publishable key) | Yes |

> **Never** place `SUPABASE_SECRET_KEY`, `SUPABASE_JWT_SECRET`, `GEMINI_API_KEY`, or `TAVILY_API_KEY` in Vercel `NEXT_PUBLIC_*` variables.

---

## 3. Supabase Authentication URLs

In **Supabase Dashboard → Authentication → URL Configuration**:
- **Site URL:** `https://<your-app>.vercel.app`
- **Redirect URLs (add all):**
  - `https://<your-app>.vercel.app/login`
  - `https://<your-app>.vercel.app/reset-password?mode=update`
  - `http://localhost:3000/login`
  - `http://localhost:3000/reset-password?mode=update`

---

## 4. Health Monitoring

| Endpoint | Purpose | Probe Cadence |
| :--- | :--- | :--- |
| `GET /health` | Lightweight container liveness (Render `healthCheckPath` & Docker `HEALTHCHECK`) | Every 30s |
| `GET /api/v1/health` | Frontend status badge + boolean `*_configured` flags (zero secrets) | On load / manual refresh |
| `GET /api/v1/status` | Uptime, component reachability, and latency (secret-safe) | External uptime monitor (e.g., UptimeRobot every 5 min) |

> **Render Free Tier Tip:** Free web services sleep after inactivity. Hit `GET /health` 2–3 minutes before going on stage for the Hack the Flame 2.0 demo to eliminate cold-start delay.

---

## 5. Step-by-Step Deployment & Post-Deploy Verification

### Step A — Deploy Backend on Render
1. Open Render Dashboard → **New → Blueprint** → connect `https://github.com/Pratik-dotcom-11/TraceIQ.git` (`main`).
2. Render detects `render.yaml` (`traceiq-api`). Supply the `sync: false` secrets.
3. Wait for build + `/health` probe to pass; copy the live Render URL.

### Step B — Deploy Frontend on Vercel
1. Open Vercel Dashboard → **Add New → Project** → import `TraceIQ` repo.
2. Set **Root Directory** to `frontend`.
3. Add `NEXT_PUBLIC_API_BASE_URL` (Render URL), `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. Deploy; copy the live Vercel URL.
5. Update Render `CORS_ORIGINS` to the exact Vercel URL (redeploy Render).
6. Update Supabase Auth **Site URL** and **Redirect URLs** with the exact Vercel URL.

### Step C — Post-Deploy Smoke Checks (Run Before Demo!)
```bash
# 1. Backend liveness & readiness (verify all *_configured flags are true)
curl -sf https://<render-url>/health
curl -sf https://<render-url>/api/v1/health
curl -sf https://<render-url>/api/v1/status

# 2. Verify dataset endpoint returns all 20 queries
curl -sf https://<render-url>/api/v1/benchmarks/dataset | head -c 300

# 3. Verify private route rejects missing JWT with 401
curl -i https://<render-url>/api/v1/me

# 4. Run real FIND -> INSPECT -> OPEN end-to-end in the Vercel UI and save a benchmark run!
```

### Final Pre-Demo Sign-Off Checklist
- [ ] All Render env vars set (`*_configured: true` on `/api/v1/health`)
- [ ] Vercel `NEXT_PUBLIC_*` env vars set and frontend rebuilt
- [ ] `CORS_ORIGINS` matches exact Vercel domain
- [ ] Supabase Auth Site URL & Redirect URLs updated
- [ ] Sign up, sign in, password reset, and sign out tested on live URL
- [ ] Live `FIND → INSPECT → OPEN` completed with real sources & attribution
- [ ] At least one live benchmark run executed & saved to Supabase `benchmark_runs`
- [ ] Backend warmed (`GET /health` returns HTTP 200) right before judges arrive
- [ ] Local MCP server tested once via `stdio` with real `.env` keys
