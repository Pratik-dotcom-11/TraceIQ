# TraceIQ — Hack the Flame 2.0 Presentation & Demo Playbook

> **Product:** TraceIQ — Progressive-Disclosure Agent Search Engine  
> **Core Primitives:** `FIND` → `INSPECT` → `OPEN`  
> **Honesty Rule:** Update the placeholder `[MEASURE BEFORE STAGE]` metrics strictly with numbers from your **real** Supabase-stored benchmark run right before presenting. Never invent scores.

---

## 1. 60-Second Pitch

> "AI agents are wasting up to tens of thousands of tokens on every web search because existing tools hand them either tiny snippets or entire 30-page HTML dumps full of navbars, ads, and boilerplate. Tables break. Charts get hallucinated. And when a webpage changes after caching, agents silently read stale data.
>
> **TraceIQ** fixes this with a three-stage progressive-disclosure search engine built for AI agents: **FIND** discovers and ranks trustworthy sources with transparent backend scores; **INSPECT** maps a page safely into addressable sections, tables, and chart indicators without dumping HTML; and **OPEN** retrieves **only** the exact verified slice—preserving table headers, chart units, content hashes, and source attribution.
>
> It ships as a Next.js developer console, a FastAPI SSRF-hardened backend backed by Supabase PostgreSQL with Row-Level Security, a reproducible 20-query evaluation suite, and an official **MCP Python SDK** server so compatible AI agents can plug in directly."

---

## 2. Realistic Research Scenario (Live Demo)

**Query:** `PostgreSQL 17 release notes vacuum TidStore memory improvements`  
**Role:** `coding_agent`  
**Freshness:** `all`  
**Why it shines for judges:** Authoritative primary source (`postgresql.org`), crisp technical section (`TidStore` / `VACUUM` memory), immediately understandable token efficiency vs. dumping the entire release-notes webpage, and zero risk of ambiguous paywalls.

*(Backup scenario if you want a **table** showcase: `WHO global air quality guidelines PM2.5 limits table` with `academic_agent`.)*

---

## 3. Three-Minute Live Demonstration Script (11 Steps)

| Time | Step | Action & Talking Point |
| :--- | :--- | :--- |
| `0:00–0:15` | **1. Public Dashboard** | Open `/` (Landing) briefly → click **Get Started** → land on `/dashboard`. Point out live API status badge (real `/api/v1/health`, zero mock KPIs). |
| `0:15–0:30` | **2. Enter Query** | Enter `"PostgreSQL 17 release notes vacuum TidStore memory improvements"`, select `Coding Agent`, click **Search**. |
| `0:30–0:50` | **3. Demonstrate FIND** | Show ranked cards on `/search`: real **backend** `trust_score`, `relevance_score`, `date_status`, `why_it_fits`, expand **Score breakdown**, highlight actual `execution_time_ms`. |
| `0:50–0:55` | **4. Select Source** | Pick the top official `postgresql.org` result and click **Inspect Page →**. |
| `0:55–1:15` | **5. Demonstrate INSPECT** | Show `/inspect`: page title, canonical URL, `snapshot_id`, `content_hash`, estimated full-page tokens, **Heading Outline**, honest **Warnings**, and filter tabs (`Sections`, `Tables`, `Charts`). |
| `1:15–1:25` | **6. Select Slice** | Point out the exact matching `section_001` (or `table_001`) `slice_id` selector and preview text — emphasize no full-page dump occurred. |
| `1:25–1:40` | **7. Demonstrate OPEN** | Click **Open Slice →** (passes `snapshot_id` & `expected_content_hash` to `/open`). |
| `1:40–1:55` | **8. Exact Evidence** | Show **only** the requested section/table/chart rendered cleanly (`data_status: available`; mention how `<canvas>` charts return `unavailable` instead of hallucinating). Click **Copy JSON**. |
| `1:55–2:05` | **9. Source Attribution** | Highlight **Source Attribution & Provenance** card: clickable `source_url`, `snapshot_id`, SHA-256 `content_hash`, `retrieval_timestamp`, cache status & latency. |
| `2:05–2:30` | **10. Benchmarks** | Navigate to `/benchmarks`. Show the reproducible **20-query dataset (SHA-256)**, separate **Automatic Metrics** vs. **Human Judgments**, Baseline vs. TraceIQ **latency & token reduction charts**, and explicit **Failure Reports** panel. |
| `2:30–3:00` | **11. External Agent via MCP** | Show `backend/app/mcp_server/server.py` (or run local `stdio` client from `docs/MCP_INTEGRATION.md`) exposing `find`, `inspect`, and `open` to Claude-compatible hosts, Gemini bridges, and custom Python agents. |

---

## 4. Presentation Deck Content

### Problem Statement
- Full-page HTML retrieval bloats agent context windows with navbars, ads, footers, and unrelated text.
- Naive scrapers break table headers, invent missing chart values, and silently reuse stale cached slices.
- Teams lack reproducible benchmarks separating automatic retrieval metrics from human judgment.

### Solution Explanation
TraceIQ enforces **progressive disclosure** through three composable, verified primitives:
1. **`FIND`** — Intent understanding + live web discovery + transparent role/freshness/trust ranking.
2. **`INSPECT`** — Safe, SSRF-hardened DOM slicing into stable, typed `slice_id` summaries (`section`, `table`, `chart`).
3. **`OPEN`** — Hash-verified retrieval of the exact slice only, preserving headers, units, provenance, and honest `empty` vs. `unavailable` status.

### Architecture Diagram
```mermaid
flowchart LR
    U["User / Next.js UI\n(Vercel)"] -->|"Bearer JWT"| A["FastAPI Backend\n(Render Docker)"]
    M["AI Agents\n(MCP stdio / HTTP)"] -->|"Bearer Token / JWT"| MS["MCP Server\n(Official Python SDK)"]
    MS --> S["Shared Services\nFind · Inspect · Open"]
    A --> S
    S --> G["Google Gemini API\n(Query Plan & Eval)"]
    S --> T["Tavily API\n(Live Discovery)"]
    S --> F["SSRF-Safe Fetcher\n+ BeautifulSoup"]
    S --> DB["Supabase Cloud\n(PostgreSQL 17 + RLS)"]
```

### Technology Stack
- **Frontend:** Next.js 15 (App Router), TypeScript, Tailwind CSS v4, Recharts, Lucide, `@supabase/ssr`
- **Backend:** Python, FastAPI, Pydantic v2, `httpx`, BeautifulSoup 4, official `mcp` SDK
- **Database & Auth:** Supabase PostgreSQL 17 (7 tables, RLS, triggers, GIN/B-tree indexes) + Supabase Auth
- **AI & Search:** Google Gemini API (`google-genai`) + Tavily Search API
- **Testing & CI:** `pytest`, `pytest-asyncio`, `respx`, `ruff`, ESLint, GitHub Actions CI

### Key Innovations
1. **Progressive-disclosure API contract (`find → inspect → open`)** purpose-built for AI agent context budgets.
2. **Honesty by design:** Never fabricates missing chart series; distinguishes `empty` from `unavailable`; flags paywalls and JS-only SPAs; treats missing ground truth as `null`, never pass.
3. **Integrity-checked slice addressing:** Rejects expired snapshots (`410`) and content-hash drift (`409`) instead of silently serving stale slices.
4. **Defense-in-depth security:** SSRF guard (IPv4/IPv6/metadata/redirects), 1 MB inbound cap, 5 MB outbound cap, bounded fetch concurrency, prompt-injection delimiters, JWT + RLS ownership isolation, zero secrets in DB/logs.

### Evaluation Methodology
- Reproducible **20-query dataset** (`backend/benchmarks/dataset_v1.json`, SHA-256 fingerprinted) spanning 6 agent roles, freshness windows, and `section`/`table`/`chart` targets.
- Compares **Ordinary Search → Full-Page Extraction (Baseline)** vs. **FIND → INSPECT → OPEN**.
- Measures 12 metrics: `Precision@5`, `Recall@5`, `NDCG@5`, slice accuracy, freshness compliance, metadata coverage, `FIND`/`INSPECT`/`OPEN`/total latency, tokens returned, and content reduction %.
- Strictly separates **automatic metrics** from **human judgments** and logs every failed stage explicitly.

### Actual Benchmark Results
> **Status at repo preparation:** Automated verification (`122 passed, 2 skipped`) is complete; **live external benchmark run has not yet been executed** because real `TAVILY_API_KEY` and `GEMINI_API_KEY` credentials are not present in this environment.  
> **Before presenting:** Run `backend\.venv\Scripts\python backend/scripts/run_benchmark.py --limit 20 --out benchmark_report.json` (or click **Run Benchmark** on `/benchmarks`) and paste the exact measured values below:
>
> - Precision@5: `[MEASURE BEFORE STAGE]`
> - Recall@5: `[MEASURE BEFORE STAGE]`
> - NDCG@5: `[MEASURE BEFORE STAGE]`
> - Slice Retrieval Accuracy: `[MEASURE BEFORE STAGE]`
> - Mean Content Reduction %: `[MEASURE BEFORE STAGE]`
> - Mean Total Latency (TraceIQ vs Baseline): `[MEASURE BEFORE STAGE]`
> - Human-Reviewed Cases: `[MEASURE BEFORE STAGE] / 20`

### Future Roadmap
1. Optional sandboxed headless-browser rendering fallback for JS-only SPAs and client-side `<canvas>` charts.
2. Distributed Redis/Upstash rate limiting and shared snapshot cache for multi-replica deployments.
3. Database-backed `st_live_*` API key management UI for autonomous external agents.
4. Next.js 16 upgrade to clear transitive `postcss` build-time advisories.
5. Automated nightly CI benchmark regression tracking with historical drift alerts.
