# SignalTruth — Agent Search Engine:

Progressive-disclosure search and retrieval platform built for **Hack the Flame 2.0**.  
Instead of forcing AI agents to consume entire webpages, SignalTruth exposes three minimal primitives:

1. `find(query, role, freshness)` — Intelligent web search, query understanding, credibility & freshness ranking.
2. `inspect(url, query)` — Structural webpage parsing into addressable **sections**, **tables**, and **charts** with token estimates.
3. `open(url, slice_id)` — Exact content retrieval with provenance and token-savings telemetry.

## Project Status

- **Current Phase:** Phase 0 — Architecture & Planning (awaiting approval before implementation code).
- **Blueprint:** See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the complete system, technology, database, API, security, and testing architecture, plus the phased roadmap.

## Tech Stack

- **Frontend:** Next.js + TypeScript + Tailwind CSS
- **Backend:** Python + FastAPI + `httpx` + BeautifulSoup
- **Database & Auth:** Supabase PostgreSQL + Supabase Auth
- **AI & Search:** Google Gemini API (`google-genai`) + Tavily API
- **Testing:** `pytest` (+ `pytest-asyncio`, `respx`)
