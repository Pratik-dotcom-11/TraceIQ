import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Database,
  FileCode2,
  Layers,
  Lock,
  Search,
  ShieldCheck,
  Table2,
  Terminal,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui";

const THREE_STEPS = [
  {
    step: "01",
    label: "Find",
    endpoint: "POST /api/v1/find",
    href: "/search",
    icon: Search,
    title: "Discover & rank trustworthy sources",
    description:
      "Gemini understands intent, Tavily discovers live web candidates, and transparent backend scoring ranks trust, relevance, and freshness.",
    returns: "Ranked URLs · why-it-fits · score breakdown",
  },
  {
    step: "02",
    label: "Inspect",
    endpoint: "POST /api/v1/inspect",
    href: "/inspect",
    icon: Layers,
    title: "Map webpage structure safely",
    description:
      "An SSRF-hardened fetcher and BeautifulSoup extractor identify headings, relevant paragraphs, tables, chart indicators, and honest warnings.",
    returns: "Stable slice_id index without full-page dumps",
  },
  {
    step: "03",
    label: "Open",
    endpoint: "POST /api/v1/open",
    href: "/open",
    icon: FileCode2,
    title: "Retrieve only the exact evidence",
    description:
      "Validates snapshot expiration and content-hash integrity, then returns the exact section, table, or chart with source attribution and timestamps.",
    returns: "Exact slice payload · SHA-256 provenance",
  },
];

const FEATURES = [
  {
    icon: ShieldCheck,
    title: "Backend-computed trust scores",
    description:
      "Every trust, relevance, freshness, and date-verification score is computed transparently server-side — the frontend never fabricates or alters scores.",
  },
  {
    icon: Lock,
    title: "SSRF-hardened retrieval",
    description:
      "Private IPs, loopback addresses, metadata endpoints, invalid schemes, oversized payloads, and disallowed robots.txt paths are blocked before parsing.",
  },
  {
    icon: Table2,
    title: "Header-preserving tables",
    description:
      "HTML tables keep exact column headers, captions, and row alignment, distinguishing header-only empty tables from unavailable extractions.",
  },
  {
    icon: BarChart3,
    title: "Honest chart handling",
    description:
      "Embedded JSON chart series preserve labels, datasets, and units; client-side canvas or raster charts without static data are marked unavailable.",
  },
  {
    icon: Zap,
    title: "Hash-verified slices",
    description:
      "Each snapshot tracks canonical URL, TTL expiration, and SHA-256 content hash so stale slice IDs are rejected rather than silently reused.",
  },
  {
    icon: Database,
    title: "Supabase PostgreSQL + RLS",
    description:
      "7-table schema with owner-only Row-Level Security, least-privilege grants, cascading foreign keys, and append-only retrieval telemetry.",
  },
];

const ARCHITECTURE_LAYERS = [
  {
    index: "01",
    tier: "Client Layer",
    name: "Next.js + TypeScript",
    detail:
      "Landing, Dashboard, Search, Inspect, Evidence Viewer, Benchmarks, and History with dual-theme precision tokens.",
  },
  {
    index: "02",
    tier: "API Layer",
    name: "FastAPI /api/v1",
    detail:
      "Typed Pydantic contracts, request IDs, timeouts, rate limiting, and unified error envelopes.",
  },
  {
    index: "03",
    tier: "AI & Extraction",
    name: "Gemini · Tavily · BeautifulSoup",
    detail:
      "Query planning, live web search, SSRF-safe httpx fetching, and deterministic DOM slicing.",
  },
  {
    index: "04",
    tier: "Data & Security",
    name: "Supabase PostgreSQL 17",
    detail:
      "Canonical snapshot caching, slice indexing, RLS ownership policies, and retrieval logs.",
  },
];

function PipelineDiagram() {
  return (
    <div
      aria-label="TraceIQ three-stage retrieval architecture diagram"
      className="relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-6"
    >
      <div
        aria-hidden="true"
        className="bg-dev-grid pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_80%)]"
      />
      <div className="relative space-y-5">
        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span>Progressive disclosure flow</span>
          <span className="font-mono text-[11px] tabular-nums">3 stages</span>
        </div>

        <div className="space-y-3">
          {/* Stage 1 */}
          <div className="flex items-center justify-between gap-4 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-3">
            <div className="min-w-0">
              <p className="font-mono text-[11px] text-[var(--accent)]">01 · Find</p>
              <p className="mt-0.5 text-[13px] font-medium text-[var(--text-primary)]">
                Rank authoritative web sources
              </p>
            </div>
            <span className="shrink-0 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
              URLs
            </span>
          </div>

          <div className="ml-5 h-3 w-px bg-[var(--border-strong)]" aria-hidden="true" />

          {/* Stage 2 */}
          <div className="flex items-center justify-between gap-4 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-3">
            <div className="min-w-0">
              <p className="font-mono text-[11px] text-[var(--accent)]">02 · Inspect</p>
              <p className="mt-0.5 text-[13px] font-medium text-[var(--text-primary)]">
                Outline headings, tables &amp; charts
              </p>
            </div>
            <span className="shrink-0 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
              slice_id
            </span>
          </div>

          <div className="ml-5 h-3 w-px bg-[var(--border-strong)]" aria-hidden="true" />

          {/* Stage 3 */}
          <div className="flex items-center justify-between gap-4 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-muted)] px-4 py-3">
            <div className="min-w-0">
              <p className="font-mono text-[11px] text-[var(--accent)]">03 · Open</p>
              <p className="mt-0.5 text-[13px] font-medium text-[var(--text-primary)]">
                Return exact verified evidence slice
              </p>
            </div>
            <span className="shrink-0 font-mono text-[11px] text-[var(--accent)] tabular-nums">
              SHA-256
            </span>
          </div>
        </div>

        <p className="border-t border-[var(--border-subtle)] pt-3.5 text-xs text-[var(--text-secondary)]">
          Full HTML stays out of context windows. Agents inspect structure first, then open only the slice that answers the query.
        </p>
      </div>
    </div>
  );
}

export default function LandingPage() {
  return (
    <div className="space-y-16 pb-10">
      {/* Hero — 2-column balanced asymmetric split */}
      <section className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-10 sm:px-10 sm:py-14">
        <div
          aria-hidden="true"
          className="bg-dev-grid pointer-events-none absolute inset-0 opacity-45 [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_72%)]"
        />
        <div className="relative grid items-center gap-10 lg:grid-cols-[1.25fr_0.95fr]">
          <div>
            <p className="text-xs font-medium text-[var(--accent)]">
              TraceIQ · Progressive-Disclosure Agent Search
            </p>

            <h1 className="mt-4 font-[var(--font-display)] text-[clamp(2.15rem,4vw,3.35rem)] font-semibold leading-[1.08] tracking-[-0.03em] text-[var(--text-primary)]">
              Give AI agents the exact section, table, or chart — not the entire webpage.
            </h1>

            <p className="mt-5 max-w-xl text-[15px] leading-[1.65] text-[var(--text-secondary)]">
              Instead of drowning model context windows in noisy HTML dumps, TraceIQ discovers
              trustworthy sources, maps structured page outlines, and returns only hash-verified
              evidence slices with full provenance.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/dashboard">
                <Button variant="primary" size="lg">
                  Open Workspace
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/search">
                <Button variant="secondary" size="lg">
                  <Search className="h-4 w-4" />
                  Try Live Search
                </Button>
              </Link>
              <Link href="/playground">
                <Button variant="ghost" size="lg">
                  <Terminal className="h-4 w-4 text-[var(--accent)]" />
                  API Playground
                </Button>
              </Link>
            </div>
          </div>

          <PipelineDiagram />
        </div>
      </section>

      {/* Problem vs Solution — clean hairline divider pair */}
      <section className="grid gap-8 border-y border-[var(--border-subtle)] py-10 lg:grid-cols-2 lg:gap-12">
        <div>
          <p className="text-xs font-medium text-[var(--danger)]">The problem</p>
          <h2 className="mt-2 font-[var(--font-display)] text-xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Traditional web retrieval floods agents with noise
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
            Standard search APIs return either vague snippets or complete webpages filled with
            navigation menus, cookie banners, ads, and unrelated prose.
          </p>
          <ul className="mt-4 space-y-2 text-[13px] text-[var(--text-secondary)]">
            <li>— Wasted context budget and higher token spend</li>
            <li>— Broken table headers and hallucinated chart numbers</li>
            <li>— No verification when a webpage changes after caching</li>
          </ul>
        </div>

        <div className="border-t border-[var(--border-subtle)] pt-8 lg:border-l lg:border-t-0 lg:pl-12 lg:pt-0">
          <p className="text-xs font-medium text-[var(--accent)]">The TraceIQ approach</p>
          <h2 className="mt-2 font-[var(--font-display)] text-xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Three deliberate stages from discovery to proof
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
            Agents inspect structure before committing tokens. Every returned slice binds back to a
            canonical URL, snapshot ID, and SHA-256 content hash.
          </p>
          <ul className="mt-4 space-y-2 text-[13px] text-[var(--text-secondary)]">
            <li>— Transparent server-side ranking across 6 agent roles</li>
            <li>— Header-preserving tables and honest unavailable chart states</li>
            <li>— Explicit rejection of expired or drifted snapshots</li>
          </ul>
        </div>
      </section>

      {/* Three-Stage Workflow */}
      <section className="space-y-6">
        <div className="max-w-2xl">
          <h2 className="font-[var(--font-display)] text-2xl font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
            How the retrieval pipeline works
          </h2>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Each stage maps directly to a typed FastAPI endpoint under <code className="font-mono text-xs text-[var(--text-primary)]">/api/v1</code>.
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          {THREE_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.step}
                href={item.href}
                className="group flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 transition-[border-color,background-color] duration-150 hover:border-[var(--accent-border)] hover:bg-[var(--bg-surface-hover)]/40"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-[11px] font-medium text-[var(--accent)] tabular-nums">
                      {item.step}. {item.label}
                    </span>
                    <Icon
                      className="h-4 w-4 text-[var(--text-muted)] transition-colors group-hover:text-[var(--accent)]"
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="mt-4 font-[var(--font-display)] text-base font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                    {item.description}
                  </p>
                </div>

                <div className="mt-6 space-y-1.5 border-t border-[var(--border-subtle)] pt-4">
                  <code className="block font-mono text-[11px] text-[var(--text-primary)]">
                    {item.endpoint}
                  </code>
                  <p className="text-xs text-[var(--text-muted)]">{item.returns}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Capabilities Grid */}
      <section className="space-y-6">
        <div className="max-w-2xl">
          <h2 className="font-[var(--font-display)] text-2xl font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
            Engineered for verifiable agent retrieval
          </h2>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Every design choice favors truthfulness, security boundaries, and predictable contracts.
          </p>
        </div>

        <div className="grid gap-x-8 gap-y-8 border-t border-[var(--border-subtle)] pt-8 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <div key={feature.title} className="space-y-2">
                <Icon className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                <h3 className="font-[var(--font-display)] text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                  {feature.title}
                </h3>
                <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
                  {feature.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Architecture Matrix */}
      <section className="space-y-5">
        <h2 className="font-[var(--font-display)] text-2xl font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
          System architecture
        </h2>

        <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          {ARCHITECTURE_LAYERS.map((layer) => (
            <div
              key={layer.tier}
              className="grid gap-2 px-6 py-4 sm:grid-cols-[180px_220px_1fr] sm:items-center sm:gap-6"
            >
              <span className="text-xs text-[var(--text-muted)]">
                <span className="mr-2 font-mono text-[11px] tabular-nums">{layer.index}</span>
                {layer.tier}
              </span>
              <span className="font-[var(--font-display)] text-sm font-semibold text-[var(--text-primary)]">
                {layer.name}
              </span>
              <span className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
                {layer.detail}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
