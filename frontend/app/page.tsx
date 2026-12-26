import { FileCode2, Layers, Search, ShieldCheck, Sparkles, Terminal } from "lucide-react";
import { BackendStatus } from "@/components/BackendStatus";
import { PrimitiveCard } from "@/components/PrimitiveCard";

const STACK_ITEMS = [
  "Next.js + TypeScript",
  "Tailwind CSS",
  "FastAPI + Pydantic",
  "BeautifulSoup + httpx",
  "Supabase PostgreSQL & Auth",
  "Google Gemini API",
  "Tavily Search API",
  "pytest",
];

export default function HomePage() {
  return (
    <main className="relative min-h-screen overflow-hidden bg-zinc-950 text-zinc-100">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(34,211,238,0.12),transparent_55%)]"
      />

      <div className="relative mx-auto max-w-6xl px-6 py-10 sm:py-16">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/80 pb-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-cyan-300">
              <Search className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-semibold tracking-tight text-zinc-100">
                SignalTruth
              </p>
              <p className="font-mono text-[11px] text-zinc-500">
                Hack the Flame 2.0 · Agent Search Engine
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 font-mono text-xs text-zinc-400">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1">
              <Sparkles className="h-3 w-3 text-cyan-400" />
              Project Initialized · v0.1.0
            </span>
          </div>
        </header>

        <section className="py-14 sm:py-20">
          <div className="max-w-3xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-cyan-500/25 bg-cyan-500/10 px-3 py-1 font-mono text-xs text-cyan-300">
              <Terminal className="h-3.5 w-3.5" />
              Progressive-Disclosure Web Retrieval for AI Agents
            </p>

            <h1 className="mt-6 text-4xl font-semibold tracking-tight text-white sm:text-6xl">
              Retrieve the exact{" "}
              <span className="text-cyan-400">section, table, or chart</span>
              —not the entire webpage.
            </h1>

            <p className="mt-6 max-w-2xl text-base leading-relaxed text-zinc-400 sm:text-lg">
              SignalTruth replaces noisy full-page HTML dumps with three structured
              API primitives designed for autonomous agents, RAG pipelines, and
              precision research workflows.
            </p>
          </div>

          <div className="mt-10 max-w-3xl">
            <BackendStatus />
          </div>
        </section>

        <section className="pb-16">
          <div className="mb-6 flex items-end justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-white">
                Core Retrieval Primitives
              </h2>
              <p className="mt-1 text-sm text-zinc-400">
                Planned API contract implemented incrementally in upcoming phases.
              </p>
            </div>
            <span className="hidden font-mono text-xs text-zinc-500 sm:inline">
              /api/v1/*
            </span>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            <PrimitiveCard
              step="01"
              title="Discover & Rank"
              signature="find(query, role, freshness)"
              description="Understands intent, searches live sources, and ranks candidate URLs by relevance, source credibility, and freshness."
              outputSummary="Ranked URLs + score breakdowns"
              icon={Search}
            />
            <PrimitiveCard
              step="02"
              title="Map Page Structure"
              signature="inspect(url, query)"
              description="Parses semantic HTML into addressable sections, tables, and chart candidates with estimated token costs and previews."
              outputSummary="Lightweight slice_id index"
              icon={Layers}
            />
            <PrimitiveCard
              step="03"
              title="Open Exact Slice"
              signature="open(url, slice_id)"
              description="Fetches only the targeted section markdown, structured table JSON, or verified chart dataset with full provenance."
              outputSummary="Exact slice + token savings"
              icon={FileCode2}
            />
          </div>
        </section>

        <section className="grid gap-6 border-t border-zinc-800/80 py-12 md:grid-cols-2">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6">
            <div className="flex items-center gap-2 text-zinc-100">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <h3 className="text-sm font-semibold">Engineering Principles</h3>
            </div>
            <ul className="mt-4 space-y-2 text-sm text-zinc-400">
              <li>• No fabricated search results or invented chart data.</li>
              <li>• Strict SSRF protection on all outbound webpage fetches.</li>
              <li>• Environment-driven credentials — zero hardcoded secrets.</li>
              <li>• Full provenance and token-savings telemetry per request.</li>
            </ul>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6">
            <h3 className="text-sm font-semibold text-zinc-100">Technology Stack</h3>
            <div className="mt-4 flex flex-wrap gap-2">
              {STACK_ITEMS.map((item) => (
                <span
                  key={item}
                  className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 font-mono text-xs text-zinc-300"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/80 pt-6 font-mono text-xs text-zinc-500">
          <span>SignalTruth · Initialized Monorepo Skeleton</span>
          <span>API Docs available at /docs when backend is running</span>
        </footer>
      </div>
    </main>
  );
}
