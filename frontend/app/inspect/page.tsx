"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Clock,
  ExternalLink,
  FileText,
  Layers,
  RefreshCw,
  Table2,
} from "lucide-react";
import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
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
  EmptyState,
  ErrorState,
  Input,
  SkeletonCard,
  SkeletonTable,
} from "@/components/ui";
import { ApiClientError, inspectPage } from "@/lib/api";
import { formatLatency, formatTimestamp } from "@/lib/utils";
import type { InspectResponse, PageSliceSummary, SliceType } from "@/types/api";

function sliceIcon(type: SliceType) {
  if (type === "table") return Table2;
  if (type === "chart") return BarChart3;
  return FileText;
}

function statusVariant(status: PageSliceSummary["extraction_status"]) {
  if (status === "extracted") return "success" as const;
  if (status === "partial") return "warning" as const;
  return "danger" as const;
}

function InspectPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { recordInspect } = useHistory();
  const { accessToken } = useAuth();

  const initialUrl = searchParams.get("url") ?? "";
  const initialQuery = searchParams.get("query") ?? "";

  const [url, setUrl] = useState(initialUrl);
  const [focusQuery, setFocusQuery] = useState(initialQuery);
  const [forceRefresh, setForceRefresh] = useState(false);
  const [sliceFilter, setSliceFilter] = useState<"all" | SliceType>("all");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [data, setData] = useState<InspectResponse | null>(null);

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

  useEffect(() => {
    if (initialUrl.trim().length >= 8) {
      setUrl(initialUrl);
      setFocusQuery(initialQuery);
      void runInspect(initialUrl, initialQuery, false, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialUrl, initialQuery]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void runInspect(url, focusQuery, forceRefresh, true);
  }

  const slices = data?.slices ?? [];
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
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="accent" dot>
            Stage 02 · INSPECT
          </Badge>
          <code className="font-mono text-[11px] text-[var(--text-muted)]">
            POST /api/v1/inspect
          </code>
        </div>
        <h2 className="mt-2.5 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          Webpage Structure Inspector
        </h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Maps headings, relevant paragraphs, tables, chart indicators, and honest extraction
          warnings into addressable <code className="font-mono">slice_id</code> selectors.
        </p>
      </div>

      {/* Inspect form */}
      <Card>
        <CardContent className="pt-5">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              <Input
                label="Webpage URL"
                placeholder="https://example.com/report"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                leftIcon={<Layers className="h-4 w-4" />}
              />
              <Input
                label="Focus Query (optional)"
                placeholder="e.g., latency benchmark table"
                value={focusQuery}
                onChange={(e) => setFocusQuery(e.target.value)}
                hint="Scores slice relevance against your target question."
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
              >
                {!loading && <Layers className="h-4 w-4" />}
                Inspect Webpage
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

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
          <SkeletonCard />
          <SkeletonTable rows={4} />
        </div>
      )}

      {!loading && data && (
        <div className="space-y-6">
          {/* Page metadata card */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={
                        data.extraction_status === "extracted"
                          ? "success"
                          : data.extraction_status === "partial"
                            ? "warning"
                            : "danger"
                      }
                      dot
                    >
                      {data.extraction_status}
                    </Badge>
                    <Badge variant="outline">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {formatLatency(data.execution_time_ms)}
                    </Badge>
                    {data.cache_hit && <Badge variant="success">cache hit</Badge>}
                  </div>
                  <CardTitle className="mt-2.5 text-lg">
                    {data.page_title || data.metadata.domain}
                  </CardTitle>
                  <a
                    href={data.metadata.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex max-w-full items-center gap-1 truncate font-mono text-[11px] text-[var(--text-muted)] hover:text-[var(--accent)]"
                  >
                    <span className="truncate">{data.metadata.url}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </a>
                </div>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void runInspect(data.metadata.url, focusQuery, true, false)}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Re-inspect
                </Button>
              </div>
            </CardHeader>
            <CardContent className="grid gap-3 border-t border-[var(--border-subtle)] pt-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  Snapshot ID
                </p>
                <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--text-primary)]">
                  {data.snapshot_id}
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  Content Hash
                </p>
                <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--text-primary)]">
                  {data.metadata.content_hash.slice(0, 16)}…
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  Est. Full-Page Tokens
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-[var(--text-primary)]">
                  {data.metadata.estimated_full_page_tokens.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  Expires At
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-[var(--text-primary)]">
                  {formatTimestamp(data.metadata.expires_at)}
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Warnings */}
          {data.warnings.length > 0 && (
            <Card className="border-[var(--warning)]/30">
              <CardHeader className="pb-2">
                <div className="flex items-center gap-2 text-[var(--warning)]">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  <CardTitle className="text-[var(--warning)]">
                    Extraction Warnings ({data.warnings.length})
                  </CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-2 pt-2">
                {data.warnings.map((warn, idx) => (
                  <div
                    key={`${warn.code}-${idx}`}
                    className="flex flex-wrap items-center gap-2 rounded-lg bg-[var(--warning-muted)] px-3 py-2 text-xs"
                  >
                    <Badge variant="warning">{warn.code}</Badge>
                    <span className="text-[var(--text-secondary)]">{warn.message}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Outline + Slice Selector Grid */}
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Page Outline & Section Hierarchy */}
            <Card className="lg:col-span-4">
              <CardHeader>
                <CardTitle>Page Outline</CardTitle>
                <CardDescription>
                  Heading hierarchy ({data.heading_hierarchy.length} headings)
                </CardDescription>
              </CardHeader>
              <CardContent className="max-h-[480px] overflow-y-auto pt-3">
                {data.heading_hierarchy.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    No headings detected on this page.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {data.heading_hierarchy.map((node, idx) => (
                      <li
                        key={`${node.level}-${idx}`}
                        style={{ paddingLeft: `${Math.max(0, (node.level - 1) * 12)}px` }}
                        className="flex items-start gap-2 text-xs"
                      >
                        <span className="shrink-0 font-mono text-[10px] text-[var(--accent)]">
                          H{node.level}
                        </span>
                        <span className="text-[var(--text-secondary)]">{node.text}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            {/* Addressable Slice Selectors */}
            <div className="space-y-4 lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Addressable Slices ({filteredSlices.length})
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {(["all", "section", "table", "chart"] as const).map((tab) => (
                    <Button
                      key={tab}
                      size="sm"
                      variant={sliceFilter === tab ? "primary" : "outline"}
                      onClick={() => setSliceFilter(tab)}
                    >
                      {tab === "all" ? "All" : `${tab}s`} ({counts[tab]})
                    </Button>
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
                <div className="space-y-3">
                  {filteredSlices.map((slice) => {
                    const Icon = sliceIcon(slice.type);
                    const openHref = `/open?${new URLSearchParams({
                      url: data.metadata.url,
                      slice_id: slice.slice_id,
                      snapshot_id: data.snapshot_id,
                      expected_content_hash: data.metadata.content_hash,
                    }).toString()}`;
                    return (
                      <Card key={slice.slice_id} className="hover:border-[var(--accent-border)]">
                        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-border)] bg-[var(--accent-muted)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--accent)]">
                                <Icon className="h-3 w-3" aria-hidden="true" />
                                {slice.slice_id}
                              </span>
                              <Badge variant="outline">{slice.type}</Badge>
                              <Badge variant={statusVariant(slice.extraction_status)}>
                                {slice.extraction_status}
                              </Badge>
                              <Badge variant="default">
                                Rel {(slice.relevance_score * 100).toFixed(0)}%
                              </Badge>
                            </div>
                            <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                              {slice.heading}
                            </h4>
                            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                              {slice.short_description}
                            </p>
                          </div>

                          <Link href={openHref} className="shrink-0">
                            <Button variant="primary" size="sm">
                              Open Slice
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {!loading && !data && !error && (
        <EmptyState
          icon={Layers}
          title="No webpage inspected yet"
          description="Paste any public HTTP/HTTPS URL above, or click Inspect Page from any Search result card."
        />
      )}
    </div>
  );
}

export default function InspectPage() {
  return (
    <ProtectedRoute>
      <Suspense fallback={<SkeletonCard />}>
        <InspectPageInner />
      </Suspense>
    </ProtectedRoute>
  );
}
