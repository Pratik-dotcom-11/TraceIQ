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
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ChartCard,
  EmptyState,
  ErrorState,
  Input,
  Select,
  type ChartDatum,
} from "@/components/ui";
import { useBackendHealth } from "@/hooks/useBackendHealth";
import { API_BASE_URL } from "@/lib/api";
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
    <div className="space-y-6">
      {/* Welcome & Status */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Badge variant="accent" dot>
            Workspace Hub
          </Badge>
          <h2 className="mt-2.5 text-2xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-3xl">
            {displayName ? `Welcome back, ${displayName}` : "Welcome to TraceIQ"}
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Start with a query, inspect any source URL, and open verified slices with full
            attribution.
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
          message={`Cannot connect to ${API_BASE_URL} (${backend.error}). Start the backend with "npm run dev:backend" before running live queries.`}
          onRetry={backend.refresh}
        />
      )}

      {/* Main Search Bar */}
      <Card className="border-[var(--accent-border)]">
        <CardHeader>
          <CardTitle>Run a Live Agent Search</CardTitle>
          <CardDescription>
            Dispatches your query directly to <code className="font-mono">POST /api/v1/find</code>{" "}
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

      {/* KPI Metrics (strictly real runtime data!) */}
      <section aria-label="Retrieval statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardDescription>Total Searches</CardDescription>
            <Search className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
          </CardHeader>
          <CardContent className="pt-0">
            <p className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              {history.totalSearches}
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Executed via POST /api/v1/find
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardDescription>Successful Retrievals</CardDescription>
            <FileCode2 className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
          </CardHeader>
          <CardContent className="pt-0">
            <p className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              {history.successfulRetrievals}
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Slices opened via POST /api/v1/open
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardDescription>Avg API Latency</CardDescription>
            <Clock className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
          </CardHeader>
          <CardContent className="pt-0">
            <p className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              {formatLatency(history.avgLatencyMs)}
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Last call: {formatLatency(history.lastLatencyMs)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <CardDescription>API Health</CardDescription>
            <Server className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
          </CardHeader>
          <CardContent className="pt-0">
            <div className="flex items-center gap-2">
              <span className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                {backend.status === "online"
                  ? "Online"
                  : backend.status === "loading"
                    ? "..."
                    : "Offline"}
              </span>
              <Badge
                variant={
                  backend.status === "online"
                    ? "success"
                    : backend.status === "loading"
                      ? "default"
                      : "warning"
                }
                dot
                pulse={backend.status === "online"}
              >
                {backend.health ? `v${backend.health.version}` : "api"}
              </Badge>
            </div>
            <p className="mt-1 truncate font-mono text-[11px] text-[var(--text-muted)]">
              {backend.health
                ? `Gemini:${backend.health.dependencies.gemini_configured ? "on" : "off"} · Tavily:${backend.health.dependencies.tavily_configured ? "on" : "off"}`
                : API_BASE_URL}
            </p>
          </CardContent>
        </Card>
      </section>

      {/* Latency Chart & Recent Queries */}
      <section className="grid gap-4 lg:grid-cols-5">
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
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <div>
              <CardTitle>Recent Queries</CardTitle>
              <CardDescription>Click any query to reopen results.</CardDescription>
            </div>
            <Link href="/history" className="text-xs font-medium text-[var(--accent)] hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent className="pt-2">
            {recentQueries.length === 0 ? (
              <EmptyState
                icon={History}
                title="No queries yet"
                description="Your live searches appear here automatically once executed."
                className="py-8"
              />
            ) : (
              <ul className="space-y-2">
                {recentQueries.map((entry) => (
                  <li key={entry.id}>
                    <Link
                      href={`/search?${new URLSearchParams({
                        q: entry.query,
                        role: entry.role,
                        freshness: entry.freshness,
                      }).toString()}`}
                      className="block rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 px-3 py-2.5 transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-medium text-[var(--text-primary)]">
                          {entry.query}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">
                          {formatLatency(entry.executionTimeMs)}
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline">{entry.role}</Badge>
                        <Badge variant="default">{entry.resultCount} results</Badge>
                        <span className="ml-auto font-mono text-[10px] text-[var(--text-muted)]">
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
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">Quick Actions</h3>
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
              <Link key={action.href} href={action.href}>
                <Card className="h-full hover:border-[var(--accent-border)] hover:bg-[var(--bg-surface-hover)]">
                  <CardContent className="flex items-center gap-3 p-4">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--accent)]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        {action.title}
                      </p>
                      <p className="truncate text-[11px] text-[var(--text-muted)]">
                        {action.desc}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
    </ProtectedRoute>
  );
}
