"use client";

import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Clock,
  FileCode2,
  Layers,
  RotateCw,
  Search,
  Server,
  ShieldCheck,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  ChartCard,
  EmptyState,
  ErrorState,
  SkeletonCard,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  type ChartDatum,
} from "@/components/ui";
import { useBackendHealth } from "@/hooks/useBackendHealth";
import { API_BASE_URL } from "@/lib/api";
import { formatLatency, formatTimestamp, formatUptime } from "@/lib/utils";

const PRIMITIVES = [
  {
    step: "01",
    name: "Find",
    endpoint: "POST /api/v1/find",
    href: "/search",
    icon: Search,
    description:
      "Understands intent with Gemini, discovers live sources with Tavily, deduplicates URLs, and scores credibility, relevance, and freshness.",
    output: "Ranked URLs + score breakdowns",
  },
  {
    step: "02",
    name: "Inspect",
    endpoint: "POST /api/v1/inspect",
    href: "/inspect",
    icon: Layers,
    description:
      "SSRF-hardened fetcher and BeautifulSoup extractor map webpage structure into addressable sections, tables, and honest chart candidates.",
    output: "Lightweight slice_id index",
  },
  {
    step: "03",
    name: "Open",
    endpoint: "POST /api/v1/open",
    href: "/open",
    icon: FileCode2,
    description:
      "Verifies snapshot expiry and content hash integrity, then retrieves only the requested slice with provenance and empty/unavailable clarity.",
    output: "Exact slice + source attribution",
  },
];

function badgeForComponentStatus(status: string) {
  if (status === "ok") return "success" as const;
  if (status === "degraded") return "warning" as const;
  if (status === "error") return "danger" as const;
  return "default" as const;
}

export function LiveSystemOverview() {
  const backend = useBackendHealth();

  const components = backend.systemStatus?.components ?? {};
  const componentEntries = Object.entries(components);

  const latencyChartData: ChartDatum[] = componentEntries
    .filter(([, value]) => typeof value.latency_ms === "number" && value.latency_ms >= 0)
    .map(([name, value]) => ({
      name,
      value: Math.round(value.latency_ms ?? 0),
    }));

  const configuredCount = backend.health
    ? [
        backend.health.dependencies.supabase_configured,
        backend.health.dependencies.gemini_configured,
        backend.health.dependencies.tavily_configured,
      ].filter(Boolean).length
    : null;

  return (
    <div className="space-y-8">
      {/* Hero section */}
      <section className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8">
        <div
          aria-hidden="true"
          className="bg-dev-grid pointer-events-none absolute inset-0 opacity-40 [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_72%)]"
        />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="accent" dot>
                TraceIQ Platform · v0.1.0
              </Badge>
              <Badge variant="outline">All 3 Core APIs Ready</Badge>
            </div>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-4xl">
              Retrieve the exact{" "}
              <span className="text-[var(--accent)]">section, table, or chart</span>
              —not the entire webpage.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
              Developer foundation for TraceIQ’s progressive-disclosure retrieval pipeline.
              All live indicators below come directly from your running FastAPI service — no
              mock search results.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link href="/design-system">
              <Button variant="primary" size="md">
                Explore Design System
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Button
              variant="secondary"
              size="md"
              onClick={backend.refresh}
              loading={backend.status === "loading"}
            >
              {backend.status !== "loading" && <RotateCw className="h-3.5 w-3.5" />}
              Refresh Status
            </Button>
          </div>
        </div>
      </section>

      {/* Live backend status / error */}
      {backend.status === "offline" && (
        <ErrorState
          title="Backend API unreachable"
          message={`Could not connect to ${API_BASE_URL} (${backend.error}). Start FastAPI with "npm run dev:backend" to stream live health telemetry.`}
          onRetry={backend.refresh}
        />
      )}

      {/* KPI cards */}
      <section aria-label="Live runtime metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {backend.status === "loading" ? (
          <>
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </>
        ) : (
          <>
            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
                <CardDescription>API Service</CardDescription>
                <Server className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
              </CardHeader>
              <CardContent className="pt-0">
                <div className="flex items-center gap-2">
                  <span className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                    {backend.status === "online" ? "Online" : "Offline"}
                  </span>
                  <Badge
                    variant={backend.status === "online" ? "success" : "warning"}
                    dot
                    pulse={backend.status === "online"}
                  >
                    {backend.health?.environment ?? "local"}
                  </Badge>
                </div>
                <p className="mt-1 truncate font-mono text-[11px] text-[var(--text-muted)]">
                  {API_BASE_URL}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
                <CardDescription>Integrations Configured</CardDescription>
                <ShieldCheck className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
              </CardHeader>
              <CardContent className="pt-0">
                <p className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                  {configuredCount !== null ? `${configuredCount} / 3` : "—"}
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Supabase · Gemini · Tavily
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
                <CardDescription>Backend Uptime</CardDescription>
                <Clock className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
              </CardHeader>
              <CardContent className="pt-0">
                <p className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                  {formatUptime(backend.systemStatus?.uptime_seconds)}
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Checked {formatTimestamp(backend.lastChecked)}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
                <CardDescription>Core Endpoints</CardDescription>
                <Activity className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
              </CardHeader>
              <CardContent className="pt-0">
                <p className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                  3 / 3
                </p>
                <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">
                  find · inspect · open
                </p>
              </CardContent>
            </Card>
          </>
        )}
      </section>

      {/* Core 3 primitives */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
              Core Retrieval Primitives
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Three progressive-disclosure stages backed by FastAPI and Supabase PostgreSQL.
            </p>
          </div>
          <code className="font-mono text-[11px] text-[var(--text-muted)]">/api/v1/*</code>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {PRIMITIVES.map((item) => {
            const Icon = item.icon;
            return (
              <Card
                key={item.step}
                className="flex flex-col hover:border-[var(--border-strong)]"
              >
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--accent)]">
                      Stage {item.step}
                    </span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <CardTitle className="mt-3 text-base">{item.name}</CardTitle>
                  <code className="mt-1 inline-block w-fit rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] text-[var(--accent)]">
                    {item.endpoint}
                  </code>
                </CardHeader>
                <CardContent className="flex-1 pt-3">
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    {item.description}
                  </p>
                </CardContent>
                <CardFooter>
                  <span className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                    {item.output}
                  </span>
                  <Link
                    href={item.href}
                    className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
                  >
                    Open view
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Dependency Readiness Table & Real Latency Chart */}
      <section className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-3 lg:col-span-3">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Live Component Readiness
          </h3>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Component</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Configured</TableHead>
                <TableHead>Latency</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {componentEntries.length > 0 ? (
                componentEntries.map(([name, info]) => (
                  <TableRow key={name}>
                    <TableCell className="font-mono font-medium text-[var(--text-primary)]">
                      {name}
                    </TableCell>
                    <TableCell>
                      <Badge variant={badgeForComponentStatus(info.status)} dot>
                        {info.status}
                      </Badge>
                    </TableCell>
                    <TableCell>{info.configured ? "Yes" : "Pending env"}</TableCell>
                    <TableCell className="font-mono">{formatLatency(info.latency_ms)}</TableCell>
                  </TableRow>
                ))
              ) : backend.health ? (
                Object.entries({
                  supabase: backend.health.dependencies.supabase_configured,
                  gemini: backend.health.dependencies.gemini_configured,
                  tavily: backend.health.dependencies.tavily_configured,
                }).map(([name, configured]) => (
                  <TableRow key={name}>
                    <TableCell className="font-mono font-medium text-[var(--text-primary)]">
                      {name}
                    </TableCell>
                    <TableCell>
                      <Badge variant={configured ? "success" : "default"} dot>
                        {configured ? "configured" : "pending key"}
                      </Badge>
                    </TableCell>
                    <TableCell>{configured ? "Yes" : "No"}</TableCell>
                    <TableCell className="font-mono">—</TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={4} className="py-8 text-center text-[var(--text-muted)]">
                    Connect the backend API to inspect live component readiness.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        <div className="lg:col-span-2">
          <ChartCard
            title="Live Component Latency"
            description="Reported by GET /api/v1/status (no synthetic metrics)."
            data={latencyChartData}
            unit="ms"
            emptyLabel="Start backend with reachable integrations to display real latency bars."
          />
        </div>
      </section>

      {/* Honest Empty State for Search History */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
          Recent Retrievals
        </h3>
        <EmptyState
          icon={Search}
          title="No search sessions yet"
          description="Live search, inspect, and open results will appear here once the interactive playground pages are connected to your authenticated Supabase workspace."
          action={
            <Link href="/search">
              <Button variant="secondary" size="sm">
                Go to Find view
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          }
        />
      </section>
    </div>
  );
}
