"use client";

import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eraser,
  ExternalLink,
  FileText,
  Layers,
  ListTree,
  Play,
  Sparkles,
  Table2,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { ErrorExplanationCard } from "@/components/playground/ErrorExplanationCard";
import { JsonCodeBlock } from "@/components/playground/JsonCodeBlock";
import { useToast } from "@/components/providers/ToastProvider";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  SkeletonCard,
  SkeletonTable,
} from "@/components/ui";
import { ApiClientError, inspectPage } from "@/lib/api";
import { buildCurlSnippet, INSPECT_EXAMPLES } from "@/lib/playground";
import { cn, formatLatency } from "@/lib/utils";
import type {
  InspectRequest,
  InspectResponse,
  PageSliceSummary,
  SliceType,
} from "@/types/api";

interface InspectTabProps {
  accessToken: string | null;
  incomingUrl?: string;
  incomingQuery?: string;
  onSendToOpen: (params: {
    url: string;
    sliceId: string;
    snapshotId?: string;
    contentHash?: string;
  }) => void;
}

function sliceIcon(type: SliceType) {
  if (type === "table") return Table2;
  if (type === "chart") return BarChart3;
  return FileText;
}

function sliceStatusVariant(status: PageSliceSummary["extraction_status"]) {
  if (status === "extracted") return "success" as const;
  if (status === "partial") return "warning" as const;
  return "danger" as const;
}

export function InspectTab({
  accessToken,
  incomingUrl,
  incomingQuery,
  onSendToOpen,
}: InspectTabProps) {
  const { toast } = useToast();
  const [url, setUrl] = useState(INSPECT_EXAMPLES[0].payload.url);
  const [query, setQuery] = useState(INSPECT_EXAMPLES[0].payload.query ?? "");
  const [forceRefresh, setForceRefresh] = useState(false);
  const [sliceFilter, setSliceFilter] = useState<"all" | SliceType>("all");
  const [copiedSliceId, setCopiedSliceId] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [clientMs, setClientMs] = useState<number | null>(null);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [response, setResponse] = useState<InspectResponse | null>(null);

  useEffect(() => {
    if (incomingUrl) {
      setUrl(incomingUrl);
      if (incomingQuery !== undefined) {
        setQuery(incomingQuery);
      }
    }
  }, [incomingUrl, incomingQuery]);

  const requestPayload: InspectRequest = {
    url: url.trim(),
    ...(query.trim() ? { query: query.trim() } : { query: null }),
    ...(forceRefresh ? { force_refresh: true } : {}),
  };

  async function executeInspect(payloadToRun: InspectRequest = requestPayload) {
    const started = performance.now();
    setLoading(true);
    setError(null);
    try {
      const data = await inspectPage(payloadToRun, undefined, accessToken);
      setClientMs(Math.round(performance.now() - started));
      setResponse(data);
      setSliceFilter("all");
    } catch (err) {
      setClientMs(Math.round(performance.now() - started));
      setResponse(null);
      if (err instanceof ApiClientError) {
        setError(err);
      } else {
        setError(
          new ApiClientError({
            code: "UNKNOWN_ERROR",
            status: 0,
            message: err instanceof Error ? err.message : "INSPECT request failed.",
          }),
        );
      }
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void executeInspect();
  }

  function handleClearOutput() {
    setResponse(null);
    setError(null);
    setClientMs(null);
  }

  async function handleCopySliceId(sliceId: string) {
    try {
      await navigator.clipboard.writeText(sliceId);
      setCopiedSliceId(sliceId);
      toast({
        variant: "success",
        title: "Slice ID copied",
        description: `${sliceId} copied to clipboard.`,
      });
      window.setTimeout(() => setCopiedSliceId(null), 1500);
    } catch {
      toast({
        variant: "error",
        title: "Clipboard unavailable",
      });
    }
  }

  const slices = response?.slices ?? [];
  const filteredSlices =
    sliceFilter === "all" ? slices : slices.filter((s) => s.type === sliceFilter);

  const counts = {
    all: slices.length,
    section: slices.filter((s) => s.type === "section").length,
    table: slices.filter((s) => s.type === "table").length,
    chart: slices.filter((s) => s.type === "chart").length,
  };

  return (
    <div className="space-y-6">
      {/* Example presets */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Example INSPECT Requests
          </span>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-3">
          {INSPECT_EXAMPLES.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setUrl(preset.payload.url);
                setQuery(preset.payload.query ?? "");
                setForceRefresh(false);
              }}
              className="group cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-left transition hover:border-[var(--accent-border)] hover:bg-[var(--bg-surface-hover)]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)]">
                  {preset.label}
                </span>
                <Badge variant="outline">{preset.badge}</Badge>
              </div>
              <p className="mt-1 line-clamp-2 text-[11px] text-[var(--text-muted)]">
                {preset.description}
              </p>
            </button>
          ))}
        </div>
      </div>

      {/* Builder + Request JSON split */}
      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Request Builder</CardTitle>
                <CardDescription>
                  Configure parameters for <code className="font-mono">POST /api/v1/inspect</code>
                </CardDescription>
              </div>
              <Badge variant="accent">INSPECT</Badge>
            </div>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <Input
                label="URL"
                placeholder="https://docs.python.org/3/library/json.html"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                hint="Public HTTP/HTTPS webpage URL (SSRF-guarded on backend)."
              />

              <Input
                label="Query (optional focus query)"
                placeholder="e.g. JSONDecoder and type conversion table"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                hint="Used by INSPECT to rank slice relevance_score against your intent."
              />

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={forceRefresh}
                  onChange={(e) => setForceRefresh(e.target.checked)}
                  className="h-4 w-4 rounded border-[var(--border-default)] accent-[var(--accent)]"
                />
                Force live refresh (bypass cached snapshot)
              </label>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleClearOutput}
                  disabled={!response && !error && clientMs === null}
                >
                  <Eraser className="h-3.5 w-3.5" />
                  Clear Output
                </Button>

                <Button type="submit" variant="primary" loading={loading}>
                  {!loading && <Play className="h-3.5 w-3.5" />}
                  {loading ? "Inspecting Page..." : "Execute INSPECT"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="lg:col-span-6">
          <JsonCodeBlock
            title="Request JSON"
            badge="POST /api/v1/inspect"
            data={requestPayload}
            copyLabel="Copy Request"
            curlSnippet={buildCurlSnippet("/api/v1/inspect", requestPayload)}
            maxHeightClass="max-h-[340px]"
            className="h-full"
          />
        </div>
      </div>

      {/* Loading skeleton */}
      {loading && (
        <div className="space-y-3" aria-live="polite">
          <div className="flex items-center gap-2 font-mono text-xs text-[var(--accent)]">
            <Clock className="h-3.5 w-3.5 animate-pulse" />
            <span>Fetching &amp; slicing webpage via POST /api/v1/inspect...</span>
          </div>
          <SkeletonCard />
          <SkeletonTable rows={4} />
        </div>
      )}

      {/* Error explanation */}
      {!loading && error && (
        <ErrorExplanationCard error={error} onRetry={() => void executeInspect()} />
      )}

      {/* Empty state */}
      {!loading && !error && !response && (
        <EmptyState
          icon={ListTree}
          title="Ready to execute INSPECT"
          description="Enter a webpage URL and optional focus query to map its heading outline, addressable slice IDs, and extraction warnings."
        />
      )}

      {/* Live Response */}
      {!loading && response && (
        <div className="space-y-5">
          {/* Execution & snapshot metadata */}
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3.5">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                <Badge variant="success" dot>
                  HTTP 200 OK
                </Badge>
                <span>status: {response.extraction_status}</span>
                <span aria-hidden="true" className="text-[var(--border-strong)]">·</span>
                <span className="text-[var(--text-primary)]">{response.slices.length} slices</span>
                <span aria-hidden="true" className="text-[var(--border-strong)]">·</span>
                <span>
                  ~{response.metadata.estimated_full_page_tokens.toLocaleString()} full-page tokens
                </span>
                {response.cache_hit && (
                  <>
                    <span aria-hidden="true" className="text-[var(--border-strong)]">·</span>
                    <span className="text-[var(--accent)]">cache_hit</span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
                  <Clock className="h-3.5 w-3.5 text-[var(--accent)]" />
                  Server {formatLatency(response.execution_time_ms)}
                </span>
                {clientMs !== null && (
                  <span>Round-trip {formatLatency(clientMs)}</span>
                )}
                <span className="hidden sm:inline">req {response.request_id}</span>
              </div>
            </CardContent>
          </Card>

          {/* Page title & canonical URL */}
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {response.page_title || response.metadata.domain}
                </p>
                <a
                  href={response.metadata.canonical_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex max-w-full items-center gap-1 truncate font-mono text-[11px] text-[var(--accent)] hover:underline"
                >
                  <span className="truncate">{response.metadata.canonical_url}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--text-muted)]">
                <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5">
                  snapshot: {response.snapshot_id.slice(0, 12)}…
                </span>
                <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5">
                  sha256: {response.metadata.content_hash.slice(0, 12)}…
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Warnings */}
          {response.warnings.length > 0 ? (
            <Card className="border-[var(--warning)]/35 bg-[var(--warning-muted)]/50">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm text-[var(--text-primary)]">
                  <AlertTriangle className="h-4 w-4 text-[var(--warning)]" />
                  Extraction Warnings ({response.warnings.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 pt-0">
                {response.warnings.map((w, idx) => (
                  <div
                    key={`${w.code}-${idx}`}
                    className="flex flex-wrap items-baseline gap-2 rounded-lg border border-[var(--warning)]/25 bg-[var(--bg-surface)] px-3 py-2 text-xs"
                  >
                    <Badge variant="warning">{w.code}</Badge>
                    <span className="text-[var(--text-secondary)]">{w.message}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-[var(--success)]/25 bg-[var(--success-muted)]/50 px-4 py-2.5 text-xs text-[var(--text-secondary)]">
              <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
              <span>0 extraction warnings reported for this snapshot.</span>
            </div>
          )}

          {/* Page Outline + Slice IDs */}
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Page outline */}
            <Card className="lg:col-span-5">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-sm">Page Outline</CardTitle>
                  <Badge variant="outline">
                    {response.heading_hierarchy.length} headings
                  </Badge>
                </div>
                <CardDescription>Extracted H1–H6 document hierarchy</CardDescription>
              </CardHeader>
              <CardContent className="max-h-[460px] overflow-y-auto">
                {response.heading_hierarchy.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    No heading tags were found in the HTML document.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {response.heading_hierarchy.map((node, idx) => (
                      <li
                        key={`${node.level}-${idx}`}
                        style={{ paddingLeft: `${Math.max(0, node.level - 1) * 12}px` }}
                        className="flex items-baseline gap-2 text-xs"
                      >
                        <span className="shrink-0 font-mono text-[10px] font-semibold text-[var(--accent)]">
                          H{node.level}
                        </span>
                        <span className="text-[var(--text-secondary)]">{node.text}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            {/* Slice IDs */}
            <Card className="lg:col-span-7">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-sm">
                      Addressable Slice IDs ({filteredSlices.length})
                    </CardTitle>
                    <CardDescription>
                      Click Open in TAB 3 to retrieve an exact slice via POST /api/v1/open
                    </CardDescription>
                  </div>

                  <div className="inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5">
                    {(["all", "section", "table", "chart"] as const).map((typeKey) => (
                      <button
                        key={typeKey}
                        type="button"
                        onClick={() => setSliceFilter(typeKey)}
                        className={cn(
                          "cursor-pointer rounded-md px-2.5 py-1 font-mono text-[10px] tabular-nums transition",
                          sliceFilter === typeKey
                            ? "bg-[var(--bg-surface)] text-[var(--text-primary)] ring-1 ring-[var(--border-default)]"
                            : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
                        )}
                      >
                        {typeKey} ({counts[typeKey]})
                      </button>
                    ))}
                  </div>
                </div>
              </CardHeader>

              <CardContent className="max-h-[460px] space-y-2.5 overflow-y-auto">
                {filteredSlices.length === 0 ? (
                  <EmptyState
                    icon={Layers}
                    title="No slices in this category"
                    description="Switch the type filter above to view other extracted slices."
                  />
                ) : (
                  filteredSlices.map((slice) => {
                    const Icon = sliceIcon(slice.type);
                    return (
                      <div
                        key={slice.slice_id}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-3.5 transition hover:border-[var(--border-strong)]"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] tabular-nums">
                              <span className="inline-flex items-center gap-1 font-semibold text-[var(--accent)]">
                                <Icon className="h-3 w-3" />
                                {slice.slice_id}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleCopySliceId(slice.slice_id)}
                                title="Copy slice_id"
                                className="inline-flex cursor-pointer items-center rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                              >
                                {copiedSliceId === slice.slice_id ? (
                                  <Check className="h-3 w-3 text-[var(--success)]" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </button>
                              <span aria-hidden="true" className="text-[var(--border-strong)]">·</span>
                              <span
                                className={
                                  sliceStatusVariant(slice.extraction_status) === "success"
                                    ? "text-[10px] text-[var(--success)]"
                                    : sliceStatusVariant(slice.extraction_status) === "warning"
                                      ? "text-[10px] text-[var(--warning)]"
                                      : "text-[10px] text-[var(--danger)]"
                                }
                              >
                                {slice.extraction_status}
                              </span>
                              <span aria-hidden="true" className="text-[var(--border-strong)]">·</span>
                              <span className="text-[10px] text-[var(--text-muted)]">
                                rel {(slice.relevance_score * 100).toFixed(0)}%
                              </span>
                            </div>

                            <p className="mt-2 text-xs font-semibold text-[var(--text-primary)]">
                              {slice.heading}
                            </p>
                            <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                              {slice.short_description}
                            </p>
                          </div>

                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                              onSendToOpen({
                                url: response.metadata.url,
                                sliceId: slice.slice_id,
                                snapshotId: response.snapshot_id,
                                contentHash: response.metadata.content_hash,
                              })
                            }
                          >
                            Open in TAB 3
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          </div>

          {/* Raw Response JSON */}
          <JsonCodeBlock
            title="Response JSON"
            badge="200 OK"
            data={response}
            copyLabel="Copy Response"
            maxHeightClass="max-h-[440px]"
          />
        </div>
      )}
    </div>
  );
}
