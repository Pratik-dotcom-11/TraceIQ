import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Database,
  FileCode2,
  Layers,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
  Table2,
  Terminal,
  Zap,
} from "lucide-react";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from "@/components/ui";

const THREE_STEPS = [
  {
    step: "01",
    label: "FIND",
    endpoint: "POST /api/v1/find",
    href: "/search",
    icon: Search,
    title: "Discover & rank trustworthy sources",
    description:
      "Gemini understands intent, Tavily discovers live web candidates, and transparent backend scoring ranks trust, relevance, and freshness.",
    returns: "Ranked URLs + why-it-fits + score breakdown",
  },
  {
    step: "02",
    label: "INSPECT",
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
    label: "OPEN",
    endpoint: "POST /api/v1/open",
    href: "/open",
    icon: FileCode2,
    title: "Retrieve only the exact evidence",
    description:
      "Validates snapshot expiration and content-hash integrity, then returns the exact section, table, or chart with source attribution and timestamps.",
    returns: "Exact slice payload + copyable JSON",
  },
];

const FEATURES = [
  {
    icon: ShieldCheck,
    title: "Backend-Computed Trust Scores",
    description:
      "Every trust, relevance, freshness, and date-verification score is computed transparently server-side — the frontend never fabricates or modifies scores.",
  },
  {
    icon: Lock,
    title: "SSRF-Hardened Retrieval",
    description:
      "Private IPs, loopback addresses, metadata endpoints, invalid schemes, oversized payloads, and disallowed robots.txt paths are blocked before parsing.",
  },
  {
    icon: Table2,
    title: "Header-Preserving Tables",
    description:
      "HTML tables keep exact column headers, captions, and row alignment, distinguishing header-only empty tables from unavailable extractions.",
  },
  {
    icon: BarChart3,
    title: "Honest Chart Handling",
    description:
      "Embedded JSON chart series preserve labels, datasets, and units; client-side canvas or raster charts without static data are marked unavailable.",
  },
  {
    icon: Zap,
    title: "Hash-Verified Slices",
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
    tier: "Client Layer",
    name: "Next.js + TypeScript",
    detail: "Landing, Dashboard, Search, Inspect, Evidence Viewer, and History with dark/light design system.",
  },
  {
    tier: "API Layer",
    name: "FastAPI /api/v1",
    detail: "Typed Pydantic contracts, request IDs, timeouts, rate limiting, and unified error envelopes.",
  },
  {
    tier: "AI & Extraction",
    name: "Gemini · Tavily · BeautifulSoup",
    detail: "Query planning, live web search, SSRF-safe httpx fetching, and deterministic DOM slicing.",
  },
  {
    tier: "Data & Security",
    name: "Supabase PostgreSQL 17",
    detail: "Canonical snapshot caching, slice indexing, RLS ownership policies, and retrieval logs.",
  },
];

export default function LandingPage() {
  return (
    <div className="space-y-12 pb-6">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-10 sm:px-10 sm:py-14">
        <div
          aria-hidden="true"
          className="bg-dev-grid pointer-events-none absolute inset-0 opacity-45 [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_70%)]"
        />
        <div className="relative max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="accent" dot>
              Hack the Flame 2.0
            </Badge>
            <Badge variant="success" dot pulse>
              FIND · INSPECT · OPEN Live
            </Badge>
          </div>

          <h1 className="mt-5 text-3xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-5xl sm:leading-[1.1]">
            Give AI agents the{" "}
            <span className="text-[var(--accent)]">exact section, table, or chart</span>
            —not the entire webpage.
          </h1>

          <p className="mt-5 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
            TraceIQ is a progressive-disclosure Agent Search Engine. Instead of drowning LLM
            context windows in noisy full-page HTML, agents discover trustworthy sources,
            inspect structured page outlines, and open only the verified slice they need.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link href="/dashboard">
              <Button variant="primary" size="lg">
                Get Started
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
              <Button variant="outline" size="lg">
                <Terminal className="h-4 w-4 text-[var(--accent)]" />
                API Playground
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Problem Statement */}
      <section className="grid gap-4 lg:grid-cols-2">
        <Card className="border-[var(--danger)]/20">
          <CardHeader>
            <Badge variant="danger" className="w-fit">
              The Problem
            </Badge>
            <CardTitle className="mt-2 text-base">
              Traditional web retrieval floods agents with noise
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            <p>
              Standard search APIs return either vague snippets or complete webpages filled
              with navigation menus, cookie banners, ads, and unrelated prose.
            </p>
            <ul className="space-y-1.5 font-mono text-[11px] text-[var(--text-muted)]">
              <li>× Wasted context window &amp; higher token spend</li>
              <li>× Broken tables and hallucinated chart numbers</li>
              <li>× No verification when a webpage changes after caching</li>
            </ul>
          </CardContent>
        </Card>

        <Card className="border-[var(--accent-border)]">
          <CardHeader>
            <Badge variant="accent" className="w-fit">
              The TraceIQ Solution
            </Badge>
            <CardTitle className="mt-2 text-base">
              Three-stage precision retrieval with full provenance
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            <p>
              Agents retrieve only what earns its place in context. Every score, table
              header, chart label, and missing-data warning stays strictly grounded in the
              source response.
            </p>
            <ul className="space-y-1.5 font-mono text-[11px] text-[var(--success)]">
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Lightweight structure maps before fetching content
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Explicit empty vs. unavailable data honesty
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Canonical URL, content hash &amp; retrieval timestamps
              </li>
            </ul>
          </CardContent>
        </Card>
      </section>

      {/* Three-step FIND / INSPECT / OPEN */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
              How It Works: FIND → INSPECT → OPEN
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Click any stage to launch the live interactive workspace connected to FastAPI.
            </p>
          </div>
          <code className="font-mono text-[11px] text-[var(--text-muted)]">
            Progressive disclosure
          </code>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {THREE_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <Card
                key={item.step}
                className="flex flex-col hover:border-[var(--border-strong)]"
              >
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <Badge variant="accent">
                      {item.step} · {item.label}
                    </Badge>
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--accent)]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <CardTitle className="mt-3 text-base">{item.title}</CardTitle>
                  <code className="mt-1 inline-block w-fit rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                    {item.endpoint}
                  </code>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-3">
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    {item.description}
                  </p>
                  <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                    <span className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                      {item.returns}
                    </span>
                    <Link
                      href={item.href}
                      className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
                    >
                      Launch
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Features */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Engineered for Reliability &amp; Transparency
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Built with production security guards and strict data-honesty guarantees.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <Card key={feature.title}>
                <CardContent className="space-y-2.5 p-5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--accent)]">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    {feature.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    {feature.description}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Architecture Overview */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Architecture Overview
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Clean end-to-end flow from developer interface to verified PostgreSQL persistence.
          </p>
        </div>

        <div className="grid gap-3 md:grid-cols-4">
          {ARCHITECTURE_LAYERS.map((layer, index) => (
            <div key={layer.tier} className="relative flex flex-col">
              <Card className="h-full">
                <CardContent className="space-y-2 p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent)]">
                      {layer.tier}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">
                      0{index + 1}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    {layer.name}
                  </h3>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    {layer.detail}
                  </p>
                </CardContent>
              </Card>
            </div>
          ))}
        </div>
      </section>

      {/* Closing CTA */}
      <section className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-muted)] p-6 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-[var(--accent)]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span className="font-mono text-xs font-medium uppercase tracking-wider">
              Ready to Explore
            </span>
          </div>
          <h2 className="mt-1.5 text-lg font-semibold text-[var(--text-primary)]">
            Launch the TraceIQ Dashboard
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Run a live query, inspect page slices, and retrieve verified evidence in seconds.
          </p>
        </div>
        <Link href="/dashboard">
          <Button variant="primary" size="lg">
            Get Started
            <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>
      </section>
    </div>
  );
}
