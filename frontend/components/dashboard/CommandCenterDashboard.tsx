"use client";

import { motion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Compass,
  Cpu,
  Database,
  FileCode2,
  Gauge,
  Globe,
  History,
  Layers,
  Radar,
  RefreshCw,
  Search,
  ShieldCheck,
  TerminalSquare,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  AnalyticsCharts,
  type BreakdownDatum,
  type LatencyPoint,
  type OperationMixDatum,
} from "@/components/dashboard/AnalyticsCharts";
import { AnimatedCounter } from "@/components/dashboard/AnimatedCounter";
import { useAuth } from "@/components/providers/AuthProvider";
import { useHistory } from "@/components/providers/HistoryProvider";
import {
  AnimatedGradientBorder,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DepthSurface,
  EmptyState,
  ErrorState,
  HoverLift,
  Input,
  Magnetic,
  ScrollReveal,
  Select,
  StaggerGroup,
  StaggerItem,
} from "@/components/ui";
import { DURATION, EASE_OUT_EXPO, SPRING_SNAPPY } from "@/components/ui/motion";
import { useBackendHealth } from "@/hooks/useBackendHealth";
import {
  DISPLAY_API_BASE_URL,
  listMyRetrievals,
  listMySearches,
} from "@/lib/api";
import { formatLatency, formatTimestamp } from "@/lib/utils";
import type {
  FindRole,
  RetrievalHistoryItem,
  SearchHistoryItem,
} from "@/types/api";

const ROLE_OPTIONS = [
  { value: "research_agent", label: "Research Agent" },
  { value: "coding_agent", label: "Coding Agent" },
  { value: "business_agent", label: "Business Agent" },
  { value: "news_agent", label: "News Agent" },
  { value: "academic_agent", label: "Academic Agent" },
  { value: "general_agent", label: "General Agent" },
];

const ROLE_SHORT_LABELS: Record<string, string> = {
  research_agent: "Research",
  coding_agent: "Coding",
  business_agent: "Business",
  news_agent: "News",
  academic_agent: "Academic",
  general_agent: "General",
  researcher: "Research",
};

interface NormalizedSearch {
  id: string;
  query: string;
  role: string;
  freshness: string;
  status: string;
  executionTimeMs: number | null;
  timestamp: string;
  resultCount?: number;
}

interface NormalizedRetrieval {
  id: string;
  operation: "inspect" | "open";
  url: string;
  title: string;
  sliceId: string | null;
  sliceType?: string;
  snapshotId: string | null;
  contentHash: string | null;
  snapshotValid: boolean;
  executionTimeMs: number | null;
  timestamp: string;
}

interface TimelineEvent {
  id: string;
  kind: "find" | "inspect" | "open";
  title: string;
  subtitle: string;
  latencyMs: number | null;
  timestamp: string;
  href: string;
}

function formatRoleName(role: string): string {
  return ROLE_SHORT_LABELS[role] ?? role.replace(/_/g, " ");
}

function extractHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function formatUptime(seconds: number | undefined): string {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) {
    return "—";
  }
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${Math.floor(seconds % 60)}s`;
  return `${Math.floor(seconds)}s`;
}

export function CommandCenterDashboard() {
  const router = useRouter();
  const backend = useBackendHealth();
  const history = useHistory();
  const { user, profile, accessToken } = useAuth();

  const [query, setQuery] = useState("");
  const [role, setRole] = useState<FindRole>("research_agent");
  const [formattedDate, setFormattedDate] = useState<string>("");
  const [remoteSearches, setRemoteSearches] = useState<SearchHistoryItem[]>([]);
  const [remoteRetrievals, setRemoteRetrievals] = useState<RetrievalHistoryItem[]>([]);
  const [remoteSearchTotal, setRemoteSearchTotal] = useState<number | null>(null);
  const [remoteRetrievalTotal, setRemoteRetrievalTotal] = useState<number | null>(null);
  const [syncingRemote, setSyncingRemote] = useState(false);

  const displayName = profile?.full_name || user?.email?.split("@")[0] || null;
  const useRemote = Boolean(user && accessToken);

  useEffect(() => {
    setFormattedDate(
      new Intl.DateTimeFormat(undefined, {
        weekday: "long",
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(new Date()),
    );
  }, []);

  const remoteInFlightRef = useRef(false);

  const loadRemoteHistory = useCallback(async () => {
    if (!accessToken || remoteInFlightRef.current) return;
    remoteInFlightRef.current = true;
    setSyncingRemote(true);
    try {
      const [sResp, rResp] = await Promise.all([
        listMySearches(accessToken, 40),
        listMyRetrievals(accessToken, 40),
      ]);
      setRemoteSearches(sResp.items);
      setRemoteSearchTotal(sResp.total);
      setRemoteRetrievals(rResp.items);
      setRemoteRetrievalTotal(rResp.total);
    } catch {
      // Keep local session records cleanly if remote history endpoint is unreachable.
    } finally {
      remoteInFlightRef.current = false;
      setSyncingRemote(false);
    }
  }, [accessToken]);

  useEffect(() => {
    if (useRemote) {
      void loadRemoteHistory();
    } else {
      setRemoteSearches([]);
      setRemoteRetrievals([]);
      setRemoteSearchTotal(null);
      setRemoteRetrievalTotal(null);
    }
  }, [useRemote, loadRemoteHistory]);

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

  /* ------------------------------------------------------------------------ */
  /* Unified Real Telemetry (Remote RLS History + Local Session Records)      */
  /* ------------------------------------------------------------------------ */
  const {
    mergedSearches,
    mergedRetrievals,
    totalSearchesCount,
    inspectedCount,
    activeSnapshotsCount,
    openedSlicesCount,
    avgLatencyMs,
    lastLatencyMs,
    latencyTrend,
    stageLatencyBars,
    roleBreakdownBars,
    operationMix,
    timelineEvents,
    discoveryItems,
  } = useMemo(() => {
    const searchMap = new Map<string, NormalizedSearch>();

    for (const s of remoteSearches) {
      searchMap.set(s.id, {
        id: s.id,
        query: s.query,
        role: s.role,
        freshness: s.freshness,
        status: s.status,
        executionTimeMs: s.execution_time_ms,
        timestamp: s.created_at,
      });
    }
    for (const s of history.searches) {
      if (!searchMap.has(s.id)) {
        searchMap.set(s.id, {
          id: s.id,
          query: s.query,
          role: s.role,
          freshness: s.freshness,
          status: s.degradedMode ? "degraded" : "completed",
          executionTimeMs: s.executionTimeMs,
          timestamp: s.timestamp,
          resultCount: s.resultCount,
        });
      }
    }

    const retrievalMap = new Map<string, NormalizedRetrieval>();

    for (const r of remoteRetrievals) {
      const op: "inspect" | "open" = r.operation === "open" ? "open" : "inspect";
      retrievalMap.set(r.id, {
        id: r.id,
        operation: op,
        url: r.url ?? "",
        title: r.slice_id
          ? `${r.slice_id} · ${extractHostname(r.url ?? "")}`
          : extractHostname(r.url ?? "Source"),
        sliceId: r.slice_id,
        snapshotId: r.snapshot_id,
        contentHash: r.content_hash,
        snapshotValid: r.snapshot_valid,
        executionTimeMs: r.execution_time_ms,
        timestamp: r.created_at,
      });
    }
    for (const e of history.evidences) {
      if (!retrievalMap.has(e.id)) {
        retrievalMap.set(e.id, {
          id: e.id,
          operation: e.operation,
          url: e.url,
          title: e.title || extractHostname(e.url),
          sliceId: e.sliceId ?? null,
          sliceType: e.sliceType,
          snapshotId: e.snapshotId,
          contentHash: e.contentHash,
          snapshotValid: true,
          executionTimeMs: e.executionTimeMs,
          timestamp: e.timestamp,
        });
      }
    }

    const searches = Array.from(searchMap.values()).sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );
    const retrievals = Array.from(retrievalMap.values()).sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );

    const inspectItems = retrievals.filter((r) => r.operation === "inspect");
    const openItems = retrievals.filter((r) => r.operation === "open");
    const validSnapshotIds = new Set(
      retrievals
        .filter((r) => r.snapshotValid && (r.snapshotId || r.url))
        .map((r) => r.snapshotId || r.url),
    );

    const totalSearchesCountVal =
      remoteSearchTotal !== null
        ? Math.max(remoteSearchTotal, searches.length)
        : searches.length;

    const inspectedCountVal = inspectItems.length;
    const openedSlicesCountVal = openItems.length;
    const activeSnapshotsCountVal =
      remoteRetrievalTotal !== null && validSnapshotIds.size === 0
        ? remoteRetrievalTotal
        : validSnapshotIds.size;

    // Build real latency series
    const rawLatencySamples: Array<{
      operation: "find" | "inspect" | "open";
      ms: number;
      timestamp: string;
    }> =
      history.latencySamples.length > 0
        ? history.latencySamples.map((s) => ({
            operation: s.operation,
            ms: s.ms,
            timestamp: s.timestamp,
          }))
        : [
            ...searches
              .filter((s) => typeof s.executionTimeMs === "number")
              .map((s) => ({
                operation: "find" as const,
                ms: s.executionTimeMs as number,
                timestamp: s.timestamp,
              })),
            ...retrievals
              .filter((r) => typeof r.executionTimeMs === "number")
              .map((r) => ({
                operation: r.operation,
                ms: r.executionTimeMs as number,
                timestamp: r.timestamp,
              })),
          ].sort(
            (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
          );

    const avgLatency =
      rawLatencySamples.length > 0
        ? rawLatencySamples.reduce((acc, s) => acc + s.ms, 0) / rawLatencySamples.length
        : null;
    const lastLatency = rawLatencySamples[0]?.ms ?? null;

    const trend: LatencyPoint[] = [...rawLatencySamples]
      .slice(0, 14)
      .reverse()
      .map((sample, idx) => ({
        label: `#${idx + 1}`,
        operation: sample.operation,
        ms: Math.round(sample.ms),
        timestampLabel: formatTimestamp(sample.timestamp),
      }));

    // Stage response times bar data
    const stageAccumulator: Record<"find" | "inspect" | "open", number[]> = {
      find: [],
      inspect: [],
      open: [],
    };
    for (const sample of rawLatencySamples) {
      stageAccumulator[sample.operation].push(sample.ms);
    }
    const stageBars: BreakdownDatum[] = (
      [
        { key: "find", label: "Find" },
        { key: "inspect", label: "Inspect" },
        { key: "open", label: "Open" },
      ] as const
    )
      .filter((entry) => stageAccumulator[entry.key].length > 0)
      .map((entry) => {
        const list = stageAccumulator[entry.key];
        const mean = list.reduce((a, b) => a + b, 0) / list.length;
        return {
          name: entry.label,
          value: Math.round(mean),
          sublabel: `${list.length} call${list.length === 1 ? "" : "s"}`,
        };
      });

    // Agent role breakdown bar data
    const roleCounts = new Map<string, number>();
    for (const s of searches) {
      const label = formatRoleName(s.role);
      roleCounts.set(label, (roleCounts.get(label) ?? 0) + 1);
    }
    const roleBars: BreakdownDatum[] = Array.from(roleCounts.entries()).map(
      ([name, count]) => ({
        name,
        value: count,
        sublabel: "POST /api/v1/find",
      }),
    );

    const mix: OperationMixDatum[] = [
      { name: "Find", value: searches.length, color: "#8B5CF6" },
      { name: "Inspect", value: inspectItems.length, color: "#06B6D4" },
      { name: "Open", value: openItems.length, color: "#10B981" },
    ];

    // Combined Activity Timeline
    const events: TimelineEvent[] = [
      ...searches.map((s) => ({
        id: `find-${s.id}`,
        kind: "find" as const,
        title: s.query,
        subtitle: `${formatRoleName(s.role)} · ${
          typeof s.resultCount === "number" ? `${s.resultCount} results` : s.status
        }`,
        latencyMs: s.executionTimeMs,
        timestamp: s.timestamp,
        href: `/search?${new URLSearchParams({
          q: s.query,
          role: s.role === "researcher" ? "research_agent" : s.role,
          freshness: s.freshness === "any" ? "all" : s.freshness,
        }).toString()}`,
      })),
      ...retrievals.map((r) => ({
        id: `${r.operation}-${r.id}`,
        kind: r.operation,
        title: r.title,
        subtitle: r.sliceId
          ? `Slice ${r.sliceId} · ${r.snapshotValid ? "Verified snapshot" : "Expired snapshot"}`
          : extractHostname(r.url),
        latencyMs: r.executionTimeMs,
        timestamp: r.timestamp,
        href:
          r.operation === "open" && r.sliceId && r.snapshotValid && r.url
            ? `/open?${new URLSearchParams({
                url: r.url,
                slice_id: r.sliceId,
                ...(r.snapshotId ? { snapshot_id: r.snapshotId } : {}),
                ...(r.contentHash ? { expected_content_hash: r.contentHash } : {}),
              }).toString()}`
            : r.url
              ? `/inspect?url=${encodeURIComponent(r.url)}`
              : "/inspect",
      })),
    ]
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 7);

    // Recent Discoveries (inspected pages & top searches)
    const discoveries = [
      ...retrievals.slice(0, 4).map((r) => ({
        id: `disc-r-${r.id}`,
        type: r.operation === "open" ? ("Evidence Slice" as const) : ("Source Outline" as const),
        title: r.title,
        target: r.url ? extractHostname(r.url) : "Source",
        meta: r.contentHash
          ? `SHA ${r.contentHash.slice(0, 10)}`
          : r.snapshotValid
            ? "Snapshot valid"
            : "Needs refresh",
        latencyMs: r.executionTimeMs,
        timestamp: r.timestamp,
        href:
          r.operation === "open" && r.sliceId && r.snapshotValid && r.url
            ? `/open?${new URLSearchParams({
                url: r.url,
                slice_id: r.sliceId,
                ...(r.snapshotId ? { snapshot_id: r.snapshotId } : {}),
                ...(r.contentHash ? { expected_content_hash: r.contentHash } : {}),
              }).toString()}`
            : r.url
              ? `/inspect?url=${encodeURIComponent(r.url)}`
              : "/inspect",
      })),
      ...searches.slice(0, 4).map((s) => ({
        id: `disc-s-${s.id}`,
        type: "Agent Query" as const,
        title: s.query,
        target: formatRoleName(s.role),
        meta:
          typeof s.resultCount === "number"
            ? `${s.resultCount} ranked sources`
            : `Freshness: ${s.freshness}`,
        latencyMs: s.executionTimeMs,
        timestamp: s.timestamp,
        href: `/search?${new URLSearchParams({
          q: s.query,
          role: s.role === "researcher" ? "research_agent" : s.role,
          freshness: s.freshness === "any" ? "all" : s.freshness,
        }).toString()}`,
      })),
    ]
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 6);

    return {
      mergedSearches: searches,
      mergedRetrievals: retrievals,
      totalSearchesCount: totalSearchesCountVal,
      inspectedCount: inspectedCountVal,
      activeSnapshotsCount: activeSnapshotsCountVal,
      openedSlicesCount: openedSlicesCountVal,
      avgLatencyMs: avgLatency,
      lastLatencyMs: lastLatency,
      latencyTrend: trend,
      stageLatencyBars: stageBars,
      roleBreakdownBars: roleBars,
      operationMix: mix,
      timelineEvents: events,
      discoveryItems: discoveries,
    };
  }, [remoteSearches, remoteRetrievals, remoteSearchTotal, remoteRetrievalTotal, history]);

  /* ------------------------------------------------------------------------ */
  /* Real Backend AI & Pipeline Component Status                              */
  /* ------------------------------------------------------------------------ */
  const pipelineModules = useMemo(() => {
    const deps = backend.health?.dependencies;
    const components = backend.systemStatus?.components ?? {};

    const geminiComp = components.gemini;
    const tavilyComp = components.tavily;
    const supabaseComp = components.supabase;

    return [
      {
        id: "gemini",
        name: "Gemini Intent & Scoring",
        detail: "Query normalization & semantic ranking",
        configured: deps?.gemini_configured ?? geminiComp?.configured ?? false,
        status: geminiComp?.status ?? (deps?.gemini_configured ? "ok" : "unconfigured"),
        latencyMs: geminiComp?.latency_ms ?? null,
        icon: Cpu,
      },
      {
        id: "tavily",
        name: "Tavily Live Discovery",
        detail: "Real-time multi-source web retrieval",
        configured: deps?.tavily_configured ?? tavilyComp?.configured ?? false,
        status: tavilyComp?.status ?? (deps?.tavily_configured ? "ok" : "unconfigured"),
        latencyMs: tavilyComp?.latency_ms ?? null,
        icon: Radar,
      },
      {
        id: "supabase",
        name: "Supabase Snapshot Store",
        detail: "RLS-backed history & snapshot persistence",
        configured: deps?.supabase_configured ?? supabaseComp?.configured ?? false,
        status: supabaseComp?.status ?? (deps?.supabase_configured ? "ok" : "unconfigured"),
        latencyMs: supabaseComp?.latency_ms ?? null,
        icon: Database,
      },
      {
        id: "engine",
        name: "FastAPI Retrieval Core",
        detail: backend.health
          ? `v${backend.health.version} · ${backend.health.environment}`
          : DISPLAY_API_BASE_URL,
        configured: backend.status === "online",
        status:
          backend.status === "online"
            ? backend.systemStatus?.status ?? "ok"
            : backend.status === "loading"
              ? "checking"
              : "offline",
        latencyMs: lastLatencyMs,
        icon: TerminalSquare,
      },
    ];
  }, [backend, lastLatencyMs]);

  const statCards = [
    {
      label: "Total Searches",
      value: totalSearchesCount,
      sub: "Live queries via POST /api/v1/find",
      icon: Search,
      accent: "text-[var(--accent-hover)]",
      glow: "group-hover:border-[var(--accent-border)]",
    },
    {
      label: "Sources Inspected",
      value: inspectedCount,
      sub: "Structured outlines via /api/v1/inspect",
      icon: Compass,
      accent: "text-[var(--accent-secondary)]",
      glow: "group-hover:border-[rgba(6,182,212,0.42)]",
    },
    {
      label: "Active Snapshots",
      value: activeSnapshotsCount,
      sub:
        mergedSearches.length > 0 || mergedRetrievals.length > 0
          ? "Verified source snapshots available"
          : "Inspect pages to cache snapshots",
      icon: ShieldCheck,
      accent: "text-[var(--success)]",
      glow: "group-hover:border-[rgba(16,185,129,0.42)]",
    },
    {
      label: "Evidence Slices Opened",
      value: openedSlicesCount,
      sub:
        avgLatencyMs !== null
          ? `Avg response ${formatLatency(avgLatencyMs)}`
          : "Hash-verified via POST /api/v1/open",
      icon: FileCode2,
      accent: "text-[var(--accent-hover)]",
      glow: "group-hover:border-[var(--accent-border)]",
    },
  ];

  return (
    <div className="space-y-9">
      {/* ==================================================================== */}
      {/* SECTION 1: WELCOME HEADER + PRIMARY DISCOVERY CONSOLE                */}
      {/* ==================================================================== */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex min-h-[18px] flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
              <span className="font-medium text-[var(--accent-hover)]">
                Intelligence Command Center
              </span>
              {formattedDate && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{formattedDate}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span
                className={
                  backend.status === "online"
                    ? "text-[var(--success)]"
                    : backend.status === "loading"
                      ? "text-[var(--text-muted)]"
                      : "text-[var(--warning)]"
                }
              >
                {backend.status === "online"
                  ? "API Online"
                  : backend.status === "loading"
                    ? "Checking API"
                    : "API Offline"}
              </span>
            </div>

            <h2 className="mt-2 font-[var(--font-display)] text-2xl font-semibold tracking-[-0.028em] text-[var(--text-primary)] sm:text-[32px] sm:leading-[1.15]">
              {displayName
                ? `Welcome back, ${displayName}`
                : "TraceIQ Command Center"}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              Discover authoritative sources, inspect structured page outlines, and
              retrieve hash-verified evidence slices in real time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                backend.refresh();
                if (useRemote) void loadRemoteHistory();
              }}
              loading={backend.status === "loading" || syncingRemote}
            >
              {backend.status !== "loading" && !syncingRemote && (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Refresh Status
            </Button>

            <Magnetic>
              <Link href="/search">
                <Button variant="primary" size="sm">
                  Start Discovery
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </Magnetic>
          </div>
        </div>

        {backend.status === "offline" && (
          <ErrorState
            title="FastAPI backend is offline"
            message={`Cannot connect to ${DISPLAY_API_BASE_URL} (${backend.error}). Start the backend with "npm run dev:backend" before running live queries.`}
            onRetry={backend.refresh}
          />
        )}

        {/* Primary Discovery Launch Console with subtle 3D DepthSurface & Animated Gradient Border */}
        <DepthSurface maxTilt={1.25} className="rounded-2xl">
          <AnimatedGradientBorder innerClassName="relative overflow-hidden bg-[var(--bg-surface)]/95 p-5 shadow-[var(--shadow-card)] sm:p-6">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-24 -top-24 h-56 w-56 rounded-full bg-[radial-gradient(circle,rgba(139,92,246,0.16),rgba(6,182,212,0.08)_50%,transparent_75%)]"
            />
            <div className="relative flex flex-wrap items-center justify-between gap-2 pb-4">
              <div>
                <h3 className="font-[var(--font-display)] text-base font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                  Live Intelligence Discovery
                </h3>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Dispatch a natural-language query directly to{" "}
                  <code className="font-mono text-[11px] text-[var(--accent-secondary)]">
                    POST /api/v1/find
                  </code>{" "}
                  with role-tuned ranking weights.
                </p>
              </div>
              <Link
                href="/playground"
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--accent-hover)] whitespace-nowrap"
              >
                Open API Playground
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <form
              onSubmit={handleSearchSubmit}
              className="relative grid gap-3 md:grid-cols-[1fr_210px_auto]"
            >
              <Input
                placeholder="e.g., PostgreSQL 17 vacuum memory improvements benchmark"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                leftIcon={<Search className="h-4 w-4" />}
                aria-label="Discovery search query"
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
                Discover
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
          </AnimatedGradientBorder>
        </DepthSurface>
      </section>

      {/* ==================================================================== */}
      {/* SECTION 2: ANIMATED STATISTICS CARDS                                 */}
      {/* ==================================================================== */}
      <section aria-label="Intelligence statistics">
        <StaggerGroup className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {statCards.map((stat) => {
            const Icon = stat.icon;
            return (
              <StaggerItem key={stat.label}>
                <DepthSurface maxTilt={2} className="h-full rounded-xl">
                  <HoverLift lift={-3} className="h-full">
                    <div
                      className={`group relative flex h-full flex-col justify-between overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] transition-[border-color,box-shadow] duration-200 hover:shadow-[var(--shadow-card-hover)] ${stat.glow}`}
                    >
                      {/* Subtle gradient top edge highlight */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,rgba(139,92,246,0.55),rgba(6,182,212,0.55),transparent)] opacity-60 transition-opacity duration-200 group-hover:opacity-100"
                      />

                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-medium text-[var(--text-secondary)]">
                          {stat.label}
                        </span>
                        <motion.span
                          whileHover={{ scale: 1.12, rotate: 4 }}
                          transition={SPRING_SNAPPY}
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80 ${stat.accent}`}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </motion.span>
                      </div>

                      <div className="mt-4">
                        <p className="font-mono text-3xl font-semibold tracking-tight text-[var(--text-primary)] tabular-nums">
                          <AnimatedCounter value={stat.value} />
                        </p>
                        <p className="mt-1.5 truncate text-xs text-[var(--text-muted)]">
                          {stat.sub}
                        </p>
                      </div>
                    </div>
                  </HoverLift>
                </DepthSurface>
              </StaggerItem>
            );
          })}
        </StaggerGroup>
      </section>

      {/* ==================================================================== */}
      {/* SECTION 3: INTERACTIVE ANALYTICS SUITE                               */}
      {/* ==================================================================== */}
      <ScrollReveal>
        <section className="space-y-3" aria-label="Retrieval analytics">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-[var(--font-display)] text-base font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                Telemetry &amp; Retrieval Analytics
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Live response latency, endpoint breakdown, and operation proportions.
              </p>
            </div>
            {useRemote && (
              <span className="font-mono text-[11px] text-[var(--success)]">
                Synced with Supabase history
              </span>
            )}
          </div>

          <AnalyticsCharts
            latencyTrend={latencyTrend}
            stageLatencyBars={stageLatencyBars}
            roleBreakdownBars={roleBreakdownBars}
            operationMix={operationMix}
            avgLatencyMs={avgLatencyMs}
          />
        </section>
      </ScrollReveal>

      {/* ==================================================================== */}
      {/* SECTION 4 & 5: RECENT ACTIVITY TIMELINE & RECENT DISCOVERIES         */}
      {/* ==================================================================== */}
      <section className="grid gap-6 lg:grid-cols-12">
        {/* SECTION 4: Activity Timeline */}
        <Card className="lg:col-span-5">
          <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
            <div>
              <CardTitle>Recent Activity</CardTitle>
              <CardDescription>
                Chronological feed across Search, Inspect, and Open calls.
              </CardDescription>
            </div>
            <Link
              href="/history"
              className="shrink-0 text-xs font-medium text-[var(--accent-hover)] hover:underline whitespace-nowrap"
            >
              Full history
            </Link>
          </CardHeader>
          <CardContent className="pt-2">
            {timelineEvents.length === 0 ? (
              <EmptyState
                icon={History}
                title="No activity recorded yet"
                description="Run a live search or inspect any URL to start building your timeline."
                action={
                  <Link href="/search">
                    <Button variant="secondary" size="sm">
                      Run First Search
                    </Button>
                  </Link>
                }
                className="py-10"
              />
            ) : (
              <ol className="relative space-y-0 border-t border-[var(--border-subtle)] pt-3">
                {timelineEvents.map((event, idx) => {
                  const Icon =
                    event.kind === "find"
                      ? Search
                      : event.kind === "inspect"
                        ? Layers
                        : FileCode2;
                  const iconColor =
                    event.kind === "find"
                      ? "text-[var(--accent-hover)]"
                      : event.kind === "inspect"
                        ? "text-[var(--accent-secondary)]"
                        : "text-[var(--success)]";

                  return (
                    <motion.li
                      key={event.id}
                      initial={{ opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{
                        duration: DURATION.fast,
                        delay: idx * 0.035,
                        ease: EASE_OUT_EXPO,
                      }}
                      className="content-auto-row relative pb-4 pl-9 last:pb-0"
                    >
                      {idx < timelineEvents.length - 1 && (
                        <span
                          aria-hidden="true"
                          className="absolute left-[13px] top-7 bottom-0 w-px bg-[var(--border-subtle)]"
                        />
                      )}
                      <span
                        aria-hidden="true"
                        className={`absolute left-0 top-0.5 flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] ${iconColor}`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </span>

                      <Link
                        href={event.href}
                        className="group block rounded-lg px-2.5 py-1.5 -mx-2.5 transition-colors hover:bg-[var(--bg-surface-hover)]/60"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="truncate text-[13px] font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-hover)]">
                            {event.title}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                            {formatLatency(event.latencyMs)}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
                          <span className="capitalize">{event.kind}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{event.subtitle}</span>
                          <span className="ml-auto font-mono text-[11px] tabular-nums">
                            {formatTimestamp(event.timestamp)}
                          </span>
                        </div>
                      </Link>
                    </motion.li>
                  );
                })}
              </ol>
            )}
          </CardContent>
        </Card>

        {/* SECTION 5: Recent Discoveries */}
        <div className="space-y-3 lg:col-span-7">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h3 className="font-[var(--font-display)] text-base font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                Recent Discoveries
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Recently indexed queries, outlines, and verified evidence slices.
              </p>
            </div>
            <Link
              href="/inspect"
              className="shrink-0 text-xs font-medium text-[var(--accent-secondary)] hover:underline whitespace-nowrap"
            >
              Inspect URL
            </Link>
          </div>

          {discoveryItems.length === 0 ? (
            <EmptyState
              icon={Globe}
              title="No discoveries captured yet"
              description="Discovered sources and inspected evidence slices appear here automatically."
              action={
                <Link href="/inspect">
                  <Button variant="secondary" size="sm">
                    Inspect Webpage
                  </Button>
                </Link>
              }
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-14"
            />
          ) : (
            <StaggerGroup inView stagger={0.05} className="grid gap-3 sm:grid-cols-2">
              {discoveryItems.map((item) => (
                <StaggerItem key={item.id} className="h-full">
                  <DepthSurface maxTilt={1.75} className="h-full rounded-xl">
                    <HoverLift lift={-2} className="h-full">
                      <Link
                        href={item.href}
                        className="group relative flex h-full flex-col justify-between overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] transition-[border-color,box-shadow,background-color] duration-150 hover:border-[var(--accent-border)] hover:bg-[var(--bg-surface-hover)]/75 hover:shadow-[var(--shadow-card-hover)]"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                            <span className="font-medium text-[var(--accent-hover)]">
                              {item.type}
                            </span>
                            <ArrowUpRight
                              className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--text-primary)]"
                              aria-hidden="true"
                            />
                          </div>
                          <p className="mt-2 line-clamp-2 text-[13.5px] font-medium leading-snug text-[var(--text-primary)]">
                            {item.title}
                          </p>
                        </div>

                        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-[11px] text-[var(--text-muted)]">
                          <span className="truncate font-mono">{item.target}</span>
                          <span className="shrink-0 font-mono tabular-nums">
                            {item.meta}
                          </span>
                        </div>
                      </Link>
                    </HoverLift>
                  </DepthSurface>
                </StaggerItem>
              ))}
            </StaggerGroup>
          )}
        </div>
      </section>

      {/* ==================================================================== */}
      {/* SECTION 6: LIVE AI & PIPELINE ACTIVITY + WORKFLOW SHORTCUTS          */}
      {/* ==================================================================== */}
      <section className="space-y-4" aria-label="AI pipeline status and quick actions">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="font-[var(--font-display)] text-base font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
              AI &amp; Retrieval Pipeline Activity
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Real-time readiness from <code className="font-mono text-[11px]">GET /api/v1/health</code>{" "}
              and <code className="font-mono text-[11px]">/api/v1/status</code>.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
              <Gauge className="h-3.5 w-3.5 text-[var(--accent-secondary)]" aria-hidden="true" />
              Uptime: {formatUptime(backend.systemStatus?.uptime_seconds)}
            </span>
            {backend.lastChecked && (
              <span className="hidden font-mono tabular-nums sm:inline">
                Checked {formatTimestamp(backend.lastChecked)}
              </span>
            )}
          </div>
        </div>

        <StaggerGroup inView stagger={0.05} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {pipelineModules.map((mod) => {
            const Icon = mod.icon;
            const isReady = mod.status === "ok" && mod.configured;
            const isChecking = mod.status === "checking";

            return (
              <StaggerItem key={mod.id} className="h-full">
                <HoverLift lift={-2} className="h-full">
                <div className="flex h-full flex-col justify-between rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)]">
                  <div className="flex items-start justify-between gap-2">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent-hover)]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span
                      className={`font-mono text-[11px] font-medium capitalize ${
                        isReady
                          ? "text-[var(--success)]"
                          : isChecking
                            ? "text-[var(--text-muted)]"
                            : "text-[var(--warning)]"
                      }`}
                    >
                      {isReady
                        ? "Active"
                        : isChecking
                          ? "Checking"
                          : mod.status}
                    </span>
                  </div>

                  <div className="mt-3">
                    <p className="text-[13px] font-semibold text-[var(--text-primary)]">
                      {mod.name}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                      {mod.detail}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                    <span>{mod.configured ? "Configured" : "Not configured"}</span>
                    <span>
                      {typeof mod.latencyMs === "number"
                        ? `${Math.round(mod.latencyMs)} ms`
                        : "—"}
                    </span>
                  </div>
                </div>
                </HoverLift>
              </StaggerItem>
            );
          })}
        </StaggerGroup>

        {/* Quick Actions */}
        <div className="grid gap-3 pt-1 sm:grid-cols-2 lg:grid-cols-4">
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
              href: "/benchmarks",
              title: "Run Benchmarks",
              desc: "Evaluate retrieval metrics",
              icon: Activity,
            },
          ].map((action) => {
            const Icon = action.icon;
            return (
              <HoverLift key={action.href} lift={-2}>
                <Link
                  href={action.href}
                  className="group flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 transition-[border-color,background-color] duration-150 hover:border-[var(--accent-border)] hover:bg-[var(--bg-surface-hover)]/70"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent-hover)]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-[var(--text-primary)]">
                        {action.title}
                      </p>
                      <p className="truncate text-xs text-[var(--text-muted)]">
                        {action.desc}
                      </p>
                    </div>
                  </div>
                  <ArrowRight
                    className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--text-primary)]"
                    aria-hidden="true"
                  />
                </Link>
              </HoverLift>
            );
          })}
        </div>
      </section>
    </div>
  );
}
