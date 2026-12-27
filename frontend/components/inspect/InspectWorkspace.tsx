"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Box,
  ChevronDown,
  ChevronRight,
  Clock,
  Crosshair,
  ExternalLink,
  FileText,
  GitBranch,
  Layers,
  ListTree,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Table2,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  buildInspectGraph,
  NODE_CATEGORY_META,
  type GraphEdge,
  type GraphNode,
} from "@/components/inspect/InspectGraphBuilder";

const KnowledgeGraphCanvas = dynamic(
  () =>
    import("@/components/inspect/KnowledgeGraphCanvas").then(
      (mod) => mod.KnowledgeGraphCanvas,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[300px] w-full items-center justify-center bg-[#080B14] text-xs text-[var(--text-muted)] sm:h-[380px] lg:h-[420px]">
        Initializing relationship graph…
      </div>
    ),
  },
);
import { useAuth } from "@/components/providers/AuthProvider";
import { useHistory } from "@/components/providers/HistoryProvider";
import {
  AnimatedCounter,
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
  FadeIn,
  Input,
  ProgressBar,
  SkeletonCard,
  SkeletonTable,
} from "@/components/ui";
import { DURATION, EASE_OUT_EXPO, SPRING_SNAPPY } from "@/components/ui/motion";
import { ApiClientError, inspectPage } from "@/lib/api";
import { formatLatency, formatTimestamp } from "@/lib/utils";
import type { InspectResponse, PageSliceSummary, SliceType } from "@/types/api";

function sliceIcon(type: SliceType) {
  if (type === "table") return Table2;
  if (type === "chart") return BarChart3;
  return FileText;
}

function statusTone(status: PageSliceSummary["extraction_status"]): string {
  if (status === "extracted") return "text-[var(--success)]";
  if (status === "partial") return "text-[var(--warning)]";
  return "text-[var(--danger)]";
}

function pageStatusTone(status: InspectResponse["extraction_status"]): {
  text: string;
  label: string;
} {
  if (status === "extracted") {
    return { text: "text-[var(--success)]", label: "Extracted cleanly" };
  }
  if (status === "partial") {
    return { text: "text-[var(--warning)]", label: "Partial extraction" };
  }
  if (status === "js_required") {
    return { text: "text-[var(--warning)]", label: "JavaScript required" };
  }
  if (status === "pending") {
    return { text: "text-[var(--accent-secondary)]", label: "Pending" };
  }
  return { text: "text-[var(--danger)]", label: "Extraction failed" };
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function InspectWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { recordInspect, evidences } = useHistory();
  const { accessToken } = useAuth();
  const prefersReduced = useReducedMotion();

  const initialUrl = searchParams.get("url") ?? "";
  const initialQuery = searchParams.get("query") ?? "";

  const [url, setUrl] = useState(initialUrl);
  const [focusQuery, setFocusQuery] = useState(initialQuery);
  const [activeGraphQuery, setActiveGraphQuery] = useState(initialQuery);
  const [forceRefresh, setForceRefresh] = useState(false);
  const [sliceFilter, setSliceFilter] = useState<"all" | SliceType>("all");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [data, setData] = useState<InspectResponse | null>(null);

  // Interactive graph & progressive disclosure state
  const [viewMode, setViewMode] = useState<"3d" | "2d">("3d");
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [resetSignal, setResetSignal] = useState(0);
  const [warningsExpanded, setWarningsExpanded] = useState(true);
  const [expandedSliceIds, setExpandedSliceIds] = useState<Record<string, boolean>>({});

  const recentInspections = useMemo(
    () => evidences.filter((item) => item.operation === "inspect").slice(0, 5),
    [evidences],
  );

  const runInspect = useCallback(
    async (targetUrl: string, q: string, refresh: boolean, syncUrl: boolean) => {
      const cleanedUrl = targetUrl.trim();
      if (!cleanedUrl) return;

      if (syncUrl) {
        const params = new URLSearchParams({ url: cleanedUrl });
        if (q.trim()) params.set("query", q.trim());
        router.replace(`/inspect?${params.toString()}`, { scroll: false });
      }

      setLoading(true);
      setError(null);
      setSelectedNode(null);
      setExpandedSliceIds({});

      try {
        const response = await inspectPage(
          {
            url: cleanedUrl,
            query: q.trim() || null,
            force_refresh: refresh,
          },
          undefined,
          accessToken,
        );
        setData(response);
        setActiveGraphQuery(q.trim());
        setWarningsExpanded(response.warnings.length > 0);
        recordInspect(response);
      } catch (err) {
        setData(null);
        if (err instanceof ApiClientError) {
          setError(err);
        } else {
          setError(
            new ApiClientError({
              code: "UNKNOWN_ERROR",
              status: 0,
              message: err instanceof Error ? err.message : "Inspect failed unexpectedly.",
            }),
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [accessToken, recordInspect, router],
  );

  const lastAutoInspectRef = useRef<string | null>(null);

  useEffect(() => {
    const cleaned = initialUrl.trim();
    if (cleaned.length < 8) return;
    const key = `${cleaned}::${initialQuery}`;
    if (lastAutoInspectRef.current === key) return;
    lastAutoInspectRef.current = key;
    setUrl(initialUrl);
    setFocusQuery(initialQuery);
    void runInspect(initialUrl, initialQuery, false, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialUrl, initialQuery]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void runInspect(url, focusQuery, forceRefresh, true);
  }

  const graph = useMemo(() => {
    if (!data) return null;
    return buildInspectGraph(data, activeGraphQuery);
  }, [data, activeGraphQuery]);

  const nodeMap = useMemo(() => {
    const map = new Map<string, GraphNode>();
    graph?.nodes.forEach((n) => map.set(n.id, n));
    return map;
  }, [graph]);

  const selectedConnections = useMemo(() => {
    if (!graph || !selectedNode) {
      return { incoming: [] as Array<{ edge: GraphEdge; node: GraphNode }>, outgoing: [] as Array<{ edge: GraphEdge; node: GraphNode }> };
    }
    const incoming: Array<{ edge: GraphEdge; node: GraphNode }> = [];
    const outgoing: Array<{ edge: GraphEdge; node: GraphNode }> = [];

    for (const edge of graph.edges) {
      if (edge.to === selectedNode.id) {
        const source = nodeMap.get(edge.from);
        if (source) incoming.push({ edge, node: source });
      }
      if (edge.from === selectedNode.id) {
        const target = nodeMap.get(edge.to);
        if (target) outgoing.push({ edge, node: target });
      }
    }
    return { incoming, outgoing };
  }, [graph, selectedNode, nodeMap]);

  const activeCategories = useMemo(() => {
    if (!graph) return [] as Array<keyof typeof NODE_CATEGORY_META>;
    const seen = new Set<keyof typeof NODE_CATEGORY_META>();
    graph.nodes.forEach((n) => seen.add(n.kind));
    return Array.from(seen);
  }, [graph]);

  const slices = data?.slices ?? [];
  const filteredSlices =
    sliceFilter === "all" ? slices : slices.filter((s) => s.type === sliceFilter);

  const counts = {
    all: slices.length,
    section: slices.filter((s) => s.type === "section").length,
    table: slices.filter((s) => s.type === "table").length,
    chart: slices.filter((s) => s.type === "chart").length,
  };

  function toggleSliceExpanded(sliceId: string) {
    setExpandedSliceIds((prev) => ({ ...prev, [sliceId]: !prev[sliceId] }));
  }

  function focusGraphNodeById(nodeId: string) {
    const target = nodeMap.get(nodeId) ?? null;
    if (target) {
      setSelectedNode(target);
    }
  }

  const pageTone = data ? pageStatusTone(data.extraction_status) : null;

  return (
    <div className="space-y-6">
      {/* Investigation Pipeline Header */}
      <FadeIn>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
              <Link href="/search" className="transition-colors hover:text-[var(--text-primary)]">
                01. Find
              </Link>
              <span aria-hidden="true">→</span>
              <span className="font-medium text-[var(--accent)]">02. Inspect</span>
              <span aria-hidden="true">→</span>
              <Link href="/open" className="transition-colors hover:text-[var(--text-primary)]">
                03. Open
              </Link>
              <span aria-hidden="true">·</span>
              <code className="font-mono text-[11px]">POST /api/v1/inspect</code>
            </div>
            <h2 className="mt-2 font-[var(--font-display)] text-2xl font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
              Investigation &amp; Structural Relationship Graph
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Explore extracted document hierarchy, addressable slices, cryptographic provenance,
              and interactive 3D source relationships.
            </p>
          </div>
        </div>
      </FadeIn>

      {/* Target URL & Focus Query Console */}
      <FadeIn delay={0.04}>
        <Card glass>
          <CardContent className="pt-5">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-3 md:grid-cols-2">
                <Input
                  label="Target Source URL"
                  placeholder="https://example.com/report"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  leftIcon={<Layers className="h-4 w-4" />}
                />
                <Input
                  label="Investigation Focus Query (optional)"
                  placeholder="e.g., latency benchmark table"
                  value={focusQuery}
                  onChange={(e) => setFocusQuery(e.target.value)}
                  hint="Ranks slice relevance against your target question and highlights links in the graph."
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={forceRefresh}
                    onChange={(e) => setForceRefresh(e.target.checked)}
                    className="h-4 w-4 rounded border-[var(--border-default)] accent-[var(--accent)]"
                  />
                  Force refresh snapshot (bypass cache)
                </label>

                <Button
                  type="submit"
                  variant="primary"
                  loading={loading}
                  disabled={url.trim().length < 8}
                  className="whitespace-nowrap"
                >
                  {!loading && <Layers className="h-4 w-4" />}
                  Inspect Webpage
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </FadeIn>

      {error && (
        <ErrorState
          title={`Inspect failed (${error.code})`}
          message={error.message}
          requestId={error.requestId}
          onRetry={() => void runInspect(url, focusQuery, forceRefresh, false)}
        />
      )}

      {loading && (
        <div className="space-y-4">
          <div className="space-y-2 rounded-xl border border-[var(--accent-border)] bg-[var(--bg-surface)] px-4 py-3">
            <p className="text-xs font-medium text-[var(--text-primary)]">
              Inspecting structure &amp; addressable slices via{" "}
              <code className="font-mono text-[var(--accent-secondary)]">POST /api/v1/inspect</code>
            </p>
            <ProgressBar indeterminate size="xs" />
          </div>
          <SkeletonCard />
          <SkeletonTable rows={4} />
        </div>
      )}

      {!loading && data && graph && (
        <div className="space-y-6">
          {/* Structured Investigation Overview */}
          <FadeIn>
            <DepthSurface maxTilt={2.5}>
              <Card glass className="overflow-hidden">
                <CardHeader className="pb-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs tabular-nums">
                        <span
                          className={`inline-flex items-center gap-1.5 font-medium ${pageTone?.text ?? "text-[var(--text-secondary)]"}`}
                        >
                          {data.extraction_status === "extracted" ? (
                            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {pageTone?.label ?? data.extraction_status}
                        </span>
                        <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--text-secondary)]">
                          <Clock className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                          {formatLatency(data.execution_time_ms)}
                        </span>
                        {data.cache_hit && (
                          <>
                            <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                            <span className="text-[var(--success)]">Cache hit</span>
                          </>
                        )}
                        {data.metadata.http_status && (
                          <>
                            <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                            <span className="font-mono text-[11px] text-[var(--text-muted)]">
                              HTTP {data.metadata.http_status}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">
                          {data.warnings.length === 0
                            ? "0 warnings"
                            : `${data.warnings.length} warning${data.warnings.length === 1 ? "" : "s"}`}
                        </span>
                      </div>

                      <CardTitle className="mt-2 text-xl">
                        {data.page_title || data.metadata.domain}
                      </CardTitle>

                      {data.metadata.description && (
                        <p className="mt-1.5 max-w-3xl text-[13px] leading-relaxed text-[var(--text-secondary)]">
                          {data.metadata.description}
                        </p>
                      )}

                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <a
                          href={data.metadata.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex max-w-full items-center gap-1.5 truncate font-mono text-[11px] text-[var(--accent-secondary)] hover:underline"
                        >
                          <span className="truncate">{data.metadata.url}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                        </a>
                        {data.metadata.canonical_url &&
                          data.metadata.canonical_url !== data.metadata.url && (
                            <span className="font-mono text-[11px] text-[var(--text-muted)]">
                              Canonical: {data.metadata.domain}
                            </span>
                          )}
                      </div>
                    </div>

                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void runInspect(data.metadata.url, focusQuery, true, false)}
                      className="whitespace-nowrap"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Re-inspect
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="grid gap-4 border-t border-[var(--border-subtle)] pt-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <p className="text-[var(--text-muted)]">Snapshot Provenance</p>
                    <p className="mt-1 truncate font-mono text-[11px] text-[var(--text-primary)] tabular-nums">
                      {data.snapshot_id}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[10.5px] text-[var(--text-muted)] tabular-nums">
                      Hash {data.metadata.content_hash.slice(0, 16)}…
                    </p>
                  </div>
                  <div>
                    <p className="text-[var(--text-muted)]">Payload Footprint</p>
                    <p className="mt-1 font-mono text-[11px] text-[var(--text-primary)] tabular-nums">
                      <AnimatedCounter value={data.metadata.estimated_full_page_tokens} /> est. tokens
                    </p>
                    <p className="mt-0.5 font-mono text-[10.5px] text-[var(--text-muted)] tabular-nums">
                      {formatBytes(data.metadata.raw_bytes)} raw ·{" "}
                      {data.metadata.content_type?.split(";")[0] || "text/html"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[var(--text-muted)]">Authorship &amp; Publication</p>
                    <p className="mt-1 truncate font-mono text-[11px] text-[var(--text-primary)]">
                      {data.metadata.author || "Author unattributed"}
                    </p>
                    <p className="mt-0.5 font-mono text-[10.5px] text-[var(--text-muted)] tabular-nums">
                      {data.metadata.publication_date || "No date"} ({data.metadata.date_status})
                      {data.metadata.language ? ` · ${data.metadata.language}` : ""}
                    </p>
                  </div>
                  <div>
                    <p className="text-[var(--text-muted)]">Snapshot Window</p>
                    <p className="mt-1 font-mono text-[11px] text-[var(--text-primary)] tabular-nums">
                      Extracted {formatTimestamp(data.metadata.extracted_at)}
                    </p>
                    <p className="mt-0.5 font-mono text-[10.5px] text-[var(--text-muted)] tabular-nums">
                      Expires {formatTimestamp(data.metadata.expires_at)}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </DepthSurface>
          </FadeIn>

          {/* Expandable Extraction Warnings / Diagnostics */}
          {data.warnings.length > 0 && (
            <FadeIn delay={0.04}>
              <div className="rounded-xl border border-[var(--warning)]/25 bg-[var(--warning-muted)]">
                <button
                  type="button"
                  aria-expanded={warningsExpanded}
                  onClick={() => setWarningsExpanded((v) => !v)}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left"
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-[var(--warning)]">
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Extraction Warnings ({data.warnings.length})
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--warning)]">
                    {warningsExpanded ? "Collapse" : "Expand"}
                    {warningsExpanded ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                  </span>
                </button>
                <AnimatePresence initial={false}>
                  {warningsExpanded && (
                    <motion.div
                      initial={prefersReduced ? false : { opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={prefersReduced ? undefined : { opacity: 0, height: 0 }}
                      transition={{ duration: prefersReduced ? 0 : DURATION.fast, ease: EASE_OUT_EXPO }}
                      className="overflow-hidden"
                    >
                      <ul className="space-y-2 border-t border-[var(--warning)]/15 px-4 py-3 text-xs">
                        {data.warnings.map((warn, idx) => (
                          <li key={`${warn.code}-${idx}`} className="flex flex-wrap items-baseline gap-2">
                            <code className="font-mono text-[11px] font-medium text-[var(--warning)]">
                              {warn.code}
                            </code>
                            <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                            <span className="text-[var(--text-secondary)]">{warn.message}</span>
                          </li>
                        ))}
                      </ul>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </FadeIn>
          )}

          {/* 3D Relationship Knowledge Graph + Node Inspector */}
          <FadeIn delay={0.06}>
            <div className="grid gap-5 lg:grid-cols-12">
              <AnimatedGradientBorder
                active={Boolean(selectedNode)}
                className="shadow-[var(--shadow-card)] lg:col-span-8"
              >
                <Card className="overflow-hidden rounded-[15px] border-0">
                  <CardHeader className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <GitBranch className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                        <CardTitle>Structural Relationship Graph</CardTitle>
                      </div>
                      <CardDescription className="mt-1 tabular-nums">
                        <AnimatedCounter value={graph.nodes.length} /> real entities ·{" "}
                        <AnimatedCounter value={graph.edges.length} /> verified structural links
                      </CardDescription>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5">
                        <button
                          type="button"
                          onClick={() => setViewMode("3d")}
                          className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                            viewMode === "3d"
                              ? "text-[var(--text-primary)]"
                              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          {viewMode === "3d" && (
                            <motion.span
                              layoutId="inspect-view-mode"
                              transition={prefersReduced ? { duration: 0 } : SPRING_SNAPPY}
                              aria-hidden="true"
                              className="absolute inset-0 rounded-md bg-[var(--bg-surface)] shadow-[var(--shadow-card)]"
                            />
                          )}
                          <Box className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
                          <span className="relative z-10">3D Graph</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewMode("2d")}
                          className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                            viewMode === "2d"
                              ? "text-[var(--text-primary)]"
                              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          {viewMode === "2d" && (
                            <motion.span
                              layoutId="inspect-view-mode"
                              transition={prefersReduced ? { duration: 0 } : SPRING_SNAPPY}
                              aria-hidden="true"
                              className="absolute inset-0 rounded-md bg-[var(--bg-surface)] shadow-[var(--shadow-card)]"
                            />
                          )}
                          <ListTree className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
                          <span className="relative z-10">2D Map</span>
                        </button>
                      </div>

                      {viewMode === "3d" && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setSelectedNode(null);
                            setResetSignal((n) => n + 1);
                          }}
                          className="whitespace-nowrap"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Reset View
                        </Button>
                      )}
                    </div>
                  </CardHeader>

                  <KnowledgeGraphCanvas
                    graph={graph}
                    selectedNodeId={selectedNode?.id ?? null}
                    onSelectNode={setSelectedNode}
                    viewMode={viewMode}
                    resetSignal={resetSignal}
                  />

                  {/* Category Legend */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)]/60 px-4 py-2.5 text-[11px] text-[var(--text-muted)]">
                    {activeCategories.map((kind) => (
                      <span key={kind} className="inline-flex items-center gap-1.5">
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: NODE_CATEGORY_META[kind].color }}
                        />
                        {NODE_CATEGORY_META[kind].label}
                      </span>
                    ))}
                  </div>
                </Card>
              </AnimatedGradientBorder>

              {/* Node Details & Connected Relationship Inspector */}
              <Card className="flex flex-col lg:col-span-4">
                <CardHeader className="border-b border-[var(--border-subtle)] pb-4">
                  <CardTitle>
                    {selectedNode ? "Selected Node Details" : "Relationship Inspector"}
                  </CardTitle>
                  <CardDescription>
                    {selectedNode
                      ? NODE_CATEGORY_META[selectedNode.kind].label
                      : "Click any node in the graph to inspect details and connected relationships."}
                  </CardDescription>
                </CardHeader>

                <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-4">
                  {selectedNode ? (
                    <div className="space-y-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            aria-hidden="true"
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: selectedNode.color }}
                          />
                          <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                            {selectedNode.label}
                          </h4>
                        </div>
                        <p className="mt-1 break-all font-mono text-[11px] text-[var(--text-muted)]">
                          {selectedNode.subtitle}
                        </p>
                      </div>

                      {/* Real Metadata Attributes */}
                      <dl className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-3 text-xs">
                        {Object.entries(selectedNode.meta).map(([key, value]) => (
                          <div key={key} className="flex items-baseline justify-between gap-3">
                            <dt className="shrink-0 text-[var(--text-muted)]">{key}</dt>
                            <dd className="truncate text-right font-mono text-[11px] text-[var(--text-primary)]">
                              {value}
                            </dd>
                          </div>
                        ))}
                      </dl>

                      {/* Connected Edges (clickable to traverse relationships) */}
                      <div className="space-y-2">
                        <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                          Connected Nodes ({selectedConnections.incoming.length + selectedConnections.outgoing.length})
                        </p>
                        <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                          {selectedConnections.incoming.map(({ edge, node }) => (
                            <button
                              key={edge.id}
                              type="button"
                              onClick={() => setSelectedNode(node)}
                              className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)]/70 px-2.5 py-1.5 text-left text-xs transition-colors hover:border-[var(--accent-border)]"
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                <span
                                  aria-hidden="true"
                                  className="h-2 w-2 shrink-0 rounded-full"
                                  style={{ backgroundColor: node.color }}
                                />
                                <span className="truncate text-[var(--text-primary)]">{node.label}</span>
                              </span>
                              <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">
                                ← {edge.relation}
                              </span>
                            </button>
                          ))}
                          {selectedConnections.outgoing.map(({ edge, node }) => (
                            <button
                              key={edge.id}
                              type="button"
                              onClick={() => setSelectedNode(node)}
                              className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)]/70 px-2.5 py-1.5 text-left text-xs transition-colors hover:border-[var(--accent-border)]"
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                <span
                                  aria-hidden="true"
                                  className="h-2 w-2 shrink-0 rounded-full"
                                  style={{ backgroundColor: node.color }}
                                />
                                <span className="truncate text-[var(--text-primary)]">{node.label}</span>
                              </span>
                              <span className="shrink-0 font-mono text-[10px] text-[var(--accent-secondary)]">
                                {edge.relation} →
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="rounded-xl border border-dashed border-[var(--border-default)] bg-[var(--bg-subtle)]/30 p-4 text-xs leading-relaxed text-[var(--text-secondary)]">
                        Nodes represent the inspected webpage root, optional focus query,
                        heading outline (<code className="font-mono">H1–H6</code>), addressable
                        slices, and any backend extraction warnings.
                      </div>

                      <dl className="space-y-2.5 text-xs tabular-nums">
                        <div className="flex items-center justify-between">
                          <dt className="text-[var(--text-muted)]">Headings indexed</dt>
                          <dd className="font-mono text-[var(--text-primary)]">
                            {data.heading_hierarchy.length}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between">
                          <dt className="text-[var(--text-muted)]">Addressable slices</dt>
                          <dd className="font-mono text-[var(--text-primary)]">
                            {data.slices.length}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between">
                          <dt className="text-[var(--text-muted)]">Extraction warnings</dt>
                          <dd className="font-mono text-[var(--text-primary)]">
                            {data.warnings.length}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  )}

                  {selectedNode?.slice && (
                    <Link
                      href={`/open?${new URLSearchParams({
                        url: data.metadata.url,
                        slice_id: selectedNode.slice.slice_id,
                        snapshot_id: data.snapshot_id,
                        expected_content_hash: data.metadata.content_hash,
                      }).toString()}`}
                      className="block pt-2"
                    >
                      <Button variant="primary" size="sm" className="w-full whitespace-nowrap">
                        Open Selected Slice
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  )}
                </CardContent>
              </Card>
            </div>
          </FadeIn>

          {/* Outline + Expandable Slice Cards Grid */}
          <FadeIn delay={0.08}>
            <div className="grid gap-5 lg:grid-cols-12">
              {/* Page Outline */}
              <Card className="lg:col-span-4">
                <CardHeader>
                  <CardTitle>Page Outline</CardTitle>
                  <CardDescription>
                    Heading hierarchy ({data.heading_hierarchy.length} headings)
                  </CardDescription>
                </CardHeader>
                <CardContent className="max-h-[520px] overflow-y-auto pt-3">
                  {data.heading_hierarchy.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      No headings detected on this page.
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {data.heading_hierarchy.map((node, idx) => {
                        const graphId = `heading-${idx}`;
                        const isSelected = selectedNode?.id === graphId;
                        return (
                          <li key={`${node.level}-${idx}`} className="content-auto-row">
                            <button
                              type="button"
                              onClick={() => focusGraphNodeById(graphId)}
                              style={{ paddingLeft: `${Math.max(8, (node.level - 1) * 12 + 8)}px` }}
                              className={`flex w-full cursor-pointer items-baseline gap-2 rounded-lg py-1 pr-2 text-left text-xs transition-colors ${
                                isSelected
                                  ? "bg-[var(--accent-muted)] text-[var(--text-primary)]"
                                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]/50 hover:text-[var(--text-primary)]"
                              }`}
                            >
                              <span className="shrink-0 font-mono text-[10px] text-[var(--accent)] tabular-nums">
                                H{node.level}
                              </span>
                              <span className="truncate">{node.text}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </CardContent>
              </Card>

              {/* Expandable Addressable Slice Cards */}
              <div className="space-y-4 lg:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                    Addressable Evidence Slices ({filteredSlices.length})
                  </h3>
                  <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1">
                    {(["all", "section", "table", "chart"] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setSliceFilter(tab)}
                        className={`relative cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap tabular-nums ${
                          sliceFilter === tab
                            ? "text-[var(--text-primary)]"
                            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {sliceFilter === tab && (
                          <motion.span
                            layoutId="inspect-slice-filter"
                            transition={prefersReduced ? { duration: 0 } : SPRING_SNAPPY}
                            aria-hidden="true"
                            className="absolute inset-0 rounded-md bg-[var(--bg-surface)] shadow-[var(--shadow-card)]"
                          />
                        )}
                        <span className="relative z-10">
                          {tab === "all" ? "All" : `${tab}s`} ({counts[tab]})
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {filteredSlices.length === 0 ? (
                  <EmptyState
                    icon={Layers}
                    title="No slices in this category"
                    description="Switch filters to inspect other extracted slice types."
                  />
                ) : (
                  <div className="space-y-2.5">
                    {filteredSlices.map((slice) => {
                      const Icon = sliceIcon(slice.type);
                      const isExpanded = Boolean(expandedSliceIds[slice.slice_id]);
                      const graphNodeId = `slice-${slice.slice_id}`;
                      const isFocused = selectedNode?.id === graphNodeId;
                      const openHref = `/open?${new URLSearchParams({
                        url: data.metadata.url,
                        slice_id: slice.slice_id,
                        snapshot_id: data.snapshot_id,
                        expected_content_hash: data.metadata.content_hash,
                      }).toString()}`;

                      return (
                        <div
                          key={slice.slice_id}
                          className={`content-auto rounded-xl border transition-colors ${
                            isFocused
                              ? "border-[var(--accent-border)] bg-[var(--accent-muted)]/35"
                              : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-default)]"
                          }`}
                        >
                          <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs tabular-nums">
                                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-[var(--accent)]">
                                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                                  {slice.slice_id}
                                </span>
                                <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                                <span className="capitalize text-[var(--text-secondary)]">
                                  {slice.type}
                                </span>
                                <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                                <span className={`capitalize ${statusTone(slice.extraction_status)}`}>
                                  {slice.extraction_status}
                                </span>
                                <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                                <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                                  {(slice.relevance_score * 100).toFixed(0)}% rel
                                </span>
                              </div>
                              <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                                {slice.heading}
                              </h4>
                              <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
                                {slice.short_description}
                              </p>
                            </div>

                            <div className="flex shrink-0 flex-wrap items-center gap-2">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                aria-expanded={isExpanded}
                                onClick={() => toggleSliceExpanded(slice.slice_id)}
                                className="whitespace-nowrap"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronRight className="h-3.5 w-3.5" />
                                )}
                                Details
                              </Button>
                              <Link href={openHref}>
                                <Button variant="primary" size="sm" className="whitespace-nowrap">
                                  Open Slice
                                  <ArrowRight className="h-3.5 w-3.5" />
                                </Button>
                              </Link>
                            </div>
                          </div>

                          <AnimatePresence initial={false}>
                            {isExpanded && (
                              <motion.div
                                initial={prefersReduced ? false : { opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: "auto" }}
                                exit={prefersReduced ? undefined : { opacity: 0, height: 0 }}
                                transition={{
                                  duration: prefersReduced ? 0 : DURATION.fast,
                                  ease: EASE_OUT_EXPO,
                                }}
                                className="overflow-hidden"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/35 px-4 py-3 text-xs">
                                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                                    <span>Position #{slice.position}</span>
                                    <span>Relevance {slice.relevance_score.toFixed(3)}</span>
                                    <span>Status {slice.extraction_status}</span>
                                  </div>

                                  {nodeMap.has(graphNodeId) && (
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      onClick={() => focusGraphNodeById(graphNodeId)}
                                      className="whitespace-nowrap"
                                    >
                                      <Crosshair className="h-3.5 w-3.5" />
                                      Focus in Graph
                                    </Button>
                                  )}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </FadeIn>
        </div>
      )}

      {!loading && !data && !error && (
        <FadeIn delay={0.08}>
          <div className="space-y-4">
            <EmptyState
              icon={Layers}
              title="No webpage inspected yet"
              description="Paste any public HTTP/HTTPS URL above, or click Inspect Page from any Search result card to launch the 3D relationship graph."
            />

            {recentInspections.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>Recent Session Inspections</CardTitle>
                  <CardDescription>
                    Quickly re-open a recently inspected source in the structural graph.
                  </CardDescription>
                </CardHeader>
                <CardContent className="divide-y divide-[var(--border-subtle)] pt-3">
                  {recentInspections.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => {
                        setUrl(entry.url);
                        void runInspect(entry.url, focusQuery, false, true);
                      }}
                      className="flex w-full cursor-pointer items-center justify-between gap-4 py-2.5 text-left transition-colors hover:text-[var(--accent)]"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {entry.title}
                        </p>
                        <p className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                          {entry.url}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                        {formatLatency(entry.executionTimeMs)}
                      </span>
                    </button>
                  ))}
                </CardContent>
              </Card>
            )}
          </div>
        </FadeIn>
      )}
    </div>
  );
}
