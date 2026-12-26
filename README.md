🔍 TraceAI
Read less. Know more. Trace everything.

A progressive-disclosure search engine built for AI agents **Hack the Flame 2.0**.  
Instead of forcing AI agents to consume entire webpages, SignalTruth exposes three minimal primitives:

1. `find(query, role, freshness)` — Intelligent web search, query understanding, credibility & freshness ranking.
2. `inspect(url, query)` — Structural webpage parsing into addressable **sections**, **tables**, and **charts** with token estimates.
3. `open(url, slice_id)` — Exact content retrieval with provenance and token-savings telemetry.

> **Status:** Project initialized (monorepo skeleton, backend health check, frontend landing page, and `pytest` integration tests). Full search engine features are intentionally held for the next approved phases. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Monorepo Structure

```text
.
├── frontend/                  # Next.js + TypeScript + Tailwind CSS
│   ├── app/                   # App Router pages & styles
│   ├── components/            # Reusable UI components
│   ├── hooks/                 # Custom React hooks
│   ├── lib/                   # API client helpers
│   ├── types/                 # Shared TypeScript interfaces
│   ├── public/                # Static assets (favicon.svg)
│   ├── .env.example
│   └── package.json
├── backend/                   # Python + FastAPI
│   ├── app/
│   │   ├── api/v1/            # Versioned REST routes (/api/v1/health)
│   │   ├── core/              # Settings, logging, error envelope
│   │   ├── services/          # Business logic (upcoming phases)
│   │   ├── models/            # Domain models (upcoming phases)
│   │   ├── schemas/           # Pydantic I/O models
│   │   ├── repositories/      # DB & external API adapters (upcoming phases)
│   │   ├── utils/             # Shared helpers
│   │   └── main.py            # FastAPI app factory
│   ├── tests/                 # pytest + API integration tests
│   ├── .env.example
│   ├── pyproject.toml
│   ├── requirements.txt
│   └── requirements-dev.txt
├── supabase/
│   ├── migrations/            # Versioned SQL migrations (Phase 2)
│   └── seed/                  # Verifiable reference data only (no fake data)
├── docs/
│   └── ARCHITECTURE.md        # Complete architecture blueprint
├── .env.example               # Combined placeholder reference
├── .gitignore
├── package.json               # Convenient monorepo helper scripts
└── README.md
```

---

## Prerequisites

- **Python** `3.11+` (verified locally on `3.14.2`)
- **Node.js** `20+` and `npm` (verified locally on `v24.19.0` / `npm 11.17.0`)
- **Git**

---

## Local Setup

### 1. Environment Variables (Placeholders Only — Never Commit Secrets)

Copy the templates and add your own real keys locally when ready (not required for the health check or landing page):

**PowerShell (Windows):**
```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env.local
```

**macOS / Linux:**
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

### 2. Backend Setup (FastAPI)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python -m pip install --upgrade pip
.\.venv\Scripts\python -m pip install -r requirements-dev.txt
```

*(On macOS/Linux, use `./.venv/bin/python` instead of `.\.venv\Scripts\python`.)*

### 3. Frontend Setup (Next.js)

```powershell
cd frontend
npm install
```

---

## Local Development Commands

From the **repository root**:

| Command | Description |
| :--- | :--- |
| `npm run dev:backend` | Start FastAPI on `http://127.0.0.1:8000` (auto-reload) |
| `npm run test:backend` | Run `pytest` API integration tests |
| `npm run dev:frontend` | Start Next.js on `http://localhost:3000` |
| `npm run build:frontend` | Build production Next.js bundle |
| `npm run lint:frontend` | Run ESLint across `frontend/` |
| `npm run typecheck:frontend` | Run TypeScript `tsc --noEmit` |

Or directly inside each folder:

```powershell
# Backend
cd backend
.\.venv\Scripts\python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
.\.venv\Scripts\python -m pytest

# Frontend
cd frontend
npm run dev
```

---

## Verification Endpoints

- **Frontend Landing Page:** `http://localhost:3000`
- **Backend Root:** `http://127.0.0.1:8000/`
- **Backend Health Check:** `http://127.0.0.1:8000/api/v1/health`
- **OpenAPI Interactive Docs:** `http://127.0.0.1:8000/docs`

> The `/api/v1/health` endpoint reports boolean `*_configured` flags for Supabase, Gemini, and Tavily—it ignores template placeholders and never returns credential values.
