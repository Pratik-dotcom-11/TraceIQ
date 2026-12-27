"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowRight,
  Clock,
  FileCode2,
  History,
  Layers,
  RotateCw,
  Search,
  Server,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { useAuth } from "@/components/providers/AuthProvider";
import { useHistory } from "@/components/providers/HistoryProvider";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ChartCard,
  DepthSurface,
  EmptyState,
  ErrorState,
  Input,
  Select,
  type ChartDatum,
} from "@/components/ui";
import { useBackendHealth } from "@/hooks/useBackendHealth";
import { DISPLAY_API_BASE_URL } from "@/lib/api";
import { formatLatency, formatTimestamp } from "@/lib/utils";
import type { FindRole } from "@/types/api";

const ROLE_OPTIONS = [
  { value: "research_agent", label: "Research Agent" },
  { value: "coding_agent", label: "Coding Agent" },
  { value: "business_agent", label: "Business Agent" },
  { value: "news_agent", label: "News Agent" },
  { value: "academic_agent", label: "Academic Agent" },
  { value: "general_agent", label: "General Agent" },
];

export default function DashboardPage() {
  const router = useRouter();
  const backend = useBackendHealth();
  const history = useHistory();
  const { user, profile } = useAuth();
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<FindRole>("research_agent");
  const displayName = profile?.full_name || user?.email?.split("@")[0] || null;

  function handleSearchSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    const params = new URLSearchParams({
      q: trimmed,
      role,
      freshness: "all",
    });
    router.push(`/search?${params.toString()}`);
  }

  const latencyChartData: ChartDatum[] = [...history.latencySamples]
    .slice(0, 12)
    .reverse()
    .map((sample, idx) => ({
      name: `${sample.operation} #${idx + 1}`,
      value: Math.round(sample.ms),
    }));

  const recentQueries = history.searches.slice(0, 5);

  return (
    <ProtectedRoute>
      <div className="space-y-8">
        {/* Welcome & Status */}
        <section className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[var(--accent)]">Workspace hub</p>
            <h2 className="mt-1.5 font-[var(--font-display)] text-2xl font-semibold tracking-[-0.025em] text-[var(--text-primary)] sm:text-3xl">
              {displayName ? `Welcome back, ${displayName}` : "TraceIQ Command Center"}
            </h2>
            <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
              Launch a live search, inspect any source URL, and open hash-verified slices.
            </p>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={backend.refresh}
            loading={backend.status === "loading"}
          >
            {backend.status !== "loading" && <RotateCw className="h-3.5 w-3.5" />}
            Refresh API Status
          </Button>
        </section>

        {backend.status === "offline" && (
          <ErrorState
            title="FastAPI backend is offline"
            message={`Cannot connect to ${DISPLAY_API_BASE_URL} (${backend.error}). Start the backend with "npm run dev:backend" before running live queries.`}
            onRetry={backend.refresh}
          />
        )}

        {/* Primary Search Console */}
        <DepthSurface maxTilt={1.5} className="rounded-xl">
          <Card className="border-[var(--accent-border)]">
            <CardHeader>
              <CardTitle>Run a Live Agent Search</CardTitle>
              <CardDescription>
                Dispatches your query directly to{" "}
                <code className="font-mono text-xs text-[var(--text-primary)]">
                  POST /api/v1/find
                </code>{" "}
                with role-aware ranking weights.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              <form
                onSubmit={handleSearchSubmit}
                className="grid gap-3 md:grid-cols-[1fr_200px_auto]"
              >
                <Input
                  placeholder="e.g., PostgreSQL 17 vacuum memory improvements benchmark"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  leftIcon={<Search className="h-4 w-4" />}
                  aria-label="Search query"
                />
                <Select
                  aria-label="Agent role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as FindRole)}
                  options={ROLE_OPTIONS}
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  disabled={query.trim().length < 2}
                >
                  Search
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>
            </CardContent>
          </Card>
        </DepthSurface>

        {/* Flat Hairline-Divided KPI Strip (strictly real runtime data) */}
        <section
          aria-label="Retrieval statistics"
          className="grid divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4"
        >
          <div className="p-5 sm:border-b sm:border-r sm:border-[var(--border-subtle)] xl:border-b-0">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Total Searches</span>
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <p className="mt-2.5 font-mono text-2xl font-semibold tracking-tight text-[var(--text-primary)] tabular-nums">
              {history.totalSearches}
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">Via POST /api/v1/find</p>
          </div>

          <div className="p-5 sm:border-b sm:border-[var(--border-subtle)] xl:border-b-0 xl:border-r">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Successful Retrievals</span>
              <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <p className="mt-2.5 font-mono text-2xl font-semibold tracking-tight text-[var(--text-primary)] tabular-nums">
              {history.successfulRetrievals}
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">Slices via POST /api/v1/open</p>
          </div>

          <div className="p-5 sm:border-r sm:border-[var(--border-subtle)]">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Avg API Latency</span>
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <p className="mt-2.5 font-mono text-2xl font-semibold tracking-tight text-[var(--text-primary)] tabular-nums">
              {formatLatency(history.avgLatencyMs)}
            </p>
            <p className="mt-1 font-mono text-xs text-[var(--text-muted)] tabular-nums">
              Last: {formatLatency(history.lastLatencyMs)}
            </p>
          </div>

          <div className="p-5">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>API Health</span>
              <Server className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <div className="mt-2.5 flex items-baseline gap-2.5">
              <span className="font-[var(--font-display)] text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                {backend.status === "online"
                  ? "Online"
                  : backend.status === "loading"
                    ? "Checking"
                    : "Offline"}
              </span>
              <span
                className={`font-mono text-xs tabular-nums ${
                  backend.status === "online"
                    ? "text-[var(--success)]"
                    : backend.status === "loading"
                      ? "text-[var(--text-muted)]"
                      : "text-[var(--warning)]"
                }`}
              >
                {backend.health ? `v${backend.health.version}` : "api"}
              </span>
            </div>
            <p className="mt-1 truncate font-mono text-[11px] text-[var(--text-muted)]">
              {backend.health
                ? `Gemini:${backend.health.dependencies.gemini_configured ? "on" : "off"} · Tavily:${backend.health.dependencies.tavily_configured ? "on" : "off"}`
                : DISPLAY_API_BASE_URL}
            </p>
          </div>
        </section>

        {/* Latency Chart & Recent Queries */}
        <section className="grid gap-5 lg:grid-cols-5">
          <div className="lg:col-span-3">
            <ChartCard
              title="API Latency Statistics"
              description="Actual execution_time_ms returned by live backend calls."
              data={latencyChartData}
              unit="ms"
              emptyLabel="Run Search, Inspect, or Open calls to record live latency measurements."
            />
          </div>

          <Card className="lg:col-span-2">
            <CardHeader className="flex-row items-start justify-between space-y-0 pb-3">
              <div>
                <CardTitle>Recent Queries</CardTitle>
                <CardDescription>Click any entry to reopen results.</CardDescription>
              </div>
              <Link
                href="/history"
                className="shrink-0 text-xs font-medium text-[var(--accent)] hover:underline whitespace-nowrap"
              >
                View all
              </Link>
            </CardHeader>
            <CardContent className="pt-0">
              {recentQueries.length === 0 ? (
                <EmptyState
                  icon={History}
                  title="No queries yet"
                  description="Your live searches appear here automatically once executed."
                  className="py-10"
                />
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                  {recentQueries.map((entry) => (
                    <li key={entry.id}>
                      <Link
                        href={`/search?${new URLSearchParams({
                          q: entry.query,
                          role: entry.role,
                          freshness: entry.freshness,
                        }).toString()}`}
                        className="block py-3 transition-colors hover:bg-[var(--bg-surface-hover)]/50 -mx-2 px-2 rounded-lg"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                            {entry.query}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                            {formatLatency(entry.executionTimeMs)}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                          <span>{entry.role}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{entry.resultCount} results</span>
                          <span className="ml-auto font-mono text-[11px] tabular-nums">
                            {formatTimestamp(entry.timestamp)}
                          </span>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Quick Actions */}
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">Quick actions</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                href: "/search",
                title: "Search Sources",
                desc: "Query POST /api/v1/find",
                icon: Search,
              },
              {
                href: "/inspect",
                title: "Inspect Webpage",
                desc: "Extract outline & slice IDs",
                icon: Layers,
              },
              {
                href: "/open",
                title: "Evidence Viewer",
                desc: "Open exact slice JSON",
                icon: FileCode2,
              },
              {
                href: "/history",
                title: "Search History",
                desc: "Review past retrievals",
                icon: Activity,
              },
            ].map((action) => {
              const Icon = action.icon;
              return (
                <Link
                  key={action.href}
                  href={action.href}
                  className="group flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 transition-[border-color,background-color] duration-150 hover:border-[var(--accent-border)] hover:bg-[var(--bg-surface-hover)]/60"
                >
                  <Icon
                    className="h-4 w-4 shrink-0 text-[var(--accent)]"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-[var(--text-primary)]">
                      {action.title}
                    </p>
                    <p className="truncate text-xs text-[var(--text-muted)]">{action.desc}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </ProtectedRoute>
  );
}
