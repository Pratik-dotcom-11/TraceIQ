"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  FileCode2,
  Layers,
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
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAuth } from "@/components/providers/AuthProvider";
import { useHistory } from "@/components/providers/HistoryProvider";
import { useToast } from "@/components/providers/ToastProvider";
import {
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui";
import { DURATION, EASE_OUT_EXPO } from "@/components/ui/motion";
import { ApiClientError, openSlice } from "@/lib/api";
import { formatLatency, formatTimestamp } from "@/lib/utils";
import type { ChartSliceResponse, OpenResponse } from "@/types/api";

function ChartEvidence({ chart }: { chart: ChartSliceResponse }) {
  const prefersReduced = useReducedMotion();
  if (chart.data_status === "unavailable" || !chart.labels || !chart.datasets) {
    return (
      <div className="rounded-xl border border-[var(--warning)]/25 bg-[var(--warning-muted)] p-5">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--warning)]" />
          <div>
            <h4 className="text-sm font-semibold text-[var(--text-primary)]">
              Chart data unavailable
            </h4>
            <p className="mt-1 text-[13px] leading-relaxed text-[var(--text-secondary)]">
              TraceIQ does not fabricate missing series. Reason:{" "}
              <code className="font-mono text-xs text-[var(--warning)]">
                {chart.unavailable_reason || "no_static_chart_data"}
              </code>
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (chart.data_status === "empty" || chart.labels.length === 0) {
    return (
      <EmptyState
        icon={BarChart3}
        title="Chart container is empty"
        description="The embedded chart data was extracted successfully, but contains zero labels and datasets."
      />
    );
  }

  const series = chart.datasets.map((ds, idx) => ({
    key: `s${idx}`,
    label: ds.label || `Series ${idx + 1}`,
    unit: ds.unit || chart.unit || "",
  }));

  const rows = chart.labels.map((label, i) => {
    const point: Record<string, string | number | null> = { label };
    chart.datasets!.forEach((ds, idx) => {
      const raw = ds.data[i];
      point[`s${idx}`] = typeof raw === "number" ? raw : Number(raw ?? 0);
    });
    return point;
  });

  const palette = ["#8B5CF6", "#06B6D4", "#10B981", "#F59E0B"];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)] tabular-nums">
        <span>Type: {chart.chart_type || "chart"}</span>
        {chart.unit && (
          <>
            <span aria-hidden="true">·</span>
            <span>Unit: {chart.unit}</span>
          </>
        )}
        <span aria-hidden="true">·</span>
        <span>{chart.labels.length} label(s)</span>
        <span aria-hidden="true">·</span>
        <span>{chart.datasets.length} dataset(s)</span>
      </div>

      <div className="h-56 w-full rounded-xl border border-[var(--border-subtle)] bg-[#080B14]/70 p-3 sm:h-72 sm:p-4">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 16, left: -4, bottom: 0 }}>
            <CartesianGrid strokeDasharray="2 4" stroke="var(--border-subtle)" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fill: "var(--text-muted)", fontSize: 11, fontFamily: "var(--font-mono)" }}
              axisLine={{ stroke: "var(--border-subtle)" }}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: "var(--text-muted)", fontSize: 11, fontFamily: "var(--font-mono)" }}
              axisLine={false}
              tickLine={false}
              unit={chart.unit ? ` ${chart.unit}` : ""}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "#172033",
                borderColor: "var(--border-default)",
                borderRadius: "10px",
                fontSize: "12px",
                fontFamily: "var(--font-mono)",
                color: "var(--text-primary)",
                boxShadow: "var(--shadow-popover)",
              }}
            />
            <Legend wrapperStyle={{ fontSize: "11px" }} />
            {series.map((s, idx) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                name={s.unit ? `${s.label} (${s.unit})` : s.label}
                fill={palette[idx % palette.length]}
                radius={[4, 4, 0, 0]}
                isAnimationActive={!prefersReduced}
                animationDuration={550}
                animationEasing="ease-out"
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function EvidenceViewerWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { recordOpen, evidences } = useHistory();
  const { accessToken } = useAuth();
  const { toast } = useToast();
  const prefersReduced = useReducedMotion();

  const initialUrl = searchParams.get("url") ?? "";
  const initialSliceId = searchParams.get("slice_id") ?? "";
  const initialSnapshotId = searchParams.get("snapshot_id") ?? "";
  const initialHash = searchParams.get("expected_content_hash") ?? "";

  const [url, setUrl] = useState(initialUrl);
  const [sliceId, setSliceId] = useState(initialSliceId);
  const [verifyLive, setVerifyLive] = useState(false);
  const [copied, setCopied] = useState(false);
  const [provenanceExpanded, setProvenanceExpanded] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [data, setData] = useState<OpenResponse | null>(null);

  const recentSlices = useMemo(
    () => evidences.filter((e) => e.operation === "open" && e.sliceId).slice(0, 5),
    [evidences],
  );

  const runOpen = useCallback(
    async (
      targetUrl: string,
      targetSlice: string,
      snapId: string,
      expectedHash: string,
      liveCheck: boolean,
      syncUrl: boolean,
    ) => {
      const cleanUrl = targetUrl.trim();
      const cleanSlice = targetSlice.trim();
      if (!cleanUrl || !cleanSlice) return;

      if (syncUrl) {
        const params = new URLSearchParams({ url: cleanUrl, slice_id: cleanSlice });
        if (snapId) params.set("snapshot_id", snapId);
        if (expectedHash) params.set("expected_content_hash", expectedHash);
        router.replace(`/open?${params.toString()}`, { scroll: false });
      }

      setLoading(true);
      setError(null);
      try {
        const response = await openSlice(
          {
            url: cleanUrl,
            slice_id: cleanSlice,
            snapshot_id: snapId || null,
            expected_content_hash: expectedHash || null,
            verify_live: liveCheck,
          },
          undefined,
          accessToken,
        );
        setData(response);
        recordOpen(response);
      } catch (err) {
        setData(null);
        if (err instanceof ApiClientError) {
          setError(err);
        } else {
          setError(
            new ApiClientError({
              code: "UNKNOWN_ERROR",
              status: 0,
              message: err instanceof Error ? err.message : "Evidence retrieval failed.",
            }),
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [accessToken, recordOpen, router],
  );

  const lastAutoOpenRef = useRef<string | null>(null);

  useEffect(() => {
    const cleanUrl = initialUrl.trim();
    const cleanSlice = initialSliceId.trim();
    if (cleanUrl.length < 8 || cleanSlice.length < 2) return;
    const key = `${cleanUrl}::${cleanSlice}::${initialSnapshotId}::${initialHash}`;
    if (lastAutoOpenRef.current === key) return;
    lastAutoOpenRef.current = key;
    setUrl(initialUrl);
    setSliceId(initialSliceId);
    void runOpen(initialUrl, initialSliceId, initialSnapshotId, initialHash, false, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialUrl, initialSliceId, initialSnapshotId, initialHash]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void runOpen(url, sliceId, "", "", verifyLive, true);
  }

  async function handleCopyJson() {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(data, null, 2));
      setCopied(true);
      toast({
        variant: "success",
        title: "Copied slice JSON",
        description: `${data.slice_id} copied to clipboard.`,
      });
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast({
        variant: "error",
        title: "Clipboard unavailable",
        description: "Browser denied clipboard access.",
      });
    }
  }

  return (
    <div className="space-y-6">
      <FadeIn>
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
            <Link href="/search" className="transition-colors hover:text-[var(--text-primary)]">
              01. Find
            </Link>
            <span aria-hidden="true">→</span>
            <Link href="/inspect" className="transition-colors hover:text-[var(--text-primary)]">
              02. Inspect
            </Link>
            <span aria-hidden="true">→</span>
            <span className="font-medium text-[var(--accent)]">03. Open</span>
            <span aria-hidden="true">·</span>
            <code className="font-mono text-[11px]">POST /api/v1/open</code>
          </div>
          <h2 className="mt-2 font-[var(--font-display)] text-2xl font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
            Exact Evidence Viewer
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Displays only the requested section, table, or chart with content-hash provenance,
            timestamps, and explicit empty vs. unavailable status.
          </p>
        </div>
      </FadeIn>

      {/* Retrieval Console */}
      <FadeIn delay={0.04}>
        <Card glass>
          <CardContent className="pt-5">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-3 md:grid-cols-[1fr_220px]">
                <Input
                  label="Inspected Source URL"
                  placeholder="https://example.com/report"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  leftIcon={<FileCode2 className="h-4 w-4" />}
                />
                <Input
                  label="Slice ID"
                  placeholder="table_001"
                  value={sliceId}
                  onChange={(e) => setSliceId(e.target.value)}
                  className="font-mono"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={verifyLive}
                    onChange={(e) => setVerifyLive(e.target.checked)}
                    className="h-4 w-4 rounded border-[var(--border-default)] accent-[var(--accent)]"
                  />
                  Verify live webpage content hash before returning slice
                </label>

                <Button
                  type="submit"
                  variant="primary"
                  loading={loading}
                  disabled={url.trim().length < 8 || sliceId.trim().length < 2}
                  className="whitespace-nowrap"
                >
                  {!loading && <FileCode2 className="h-4 w-4" />}
                  Retrieve Evidence
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </FadeIn>

      {error && (
        <ErrorState
          title={`Evidence retrieval failed (${error.code})`}
          message={error.message}
          requestId={error.requestId}
          onRetry={() =>
            void runOpen(url, sliceId, initialSnapshotId, initialHash, verifyLive, false)
          }
        />
      )}

      {loading && (
        <div className="space-y-4">
          <div className="space-y-2 rounded-xl border border-[var(--accent-border)] bg-[var(--bg-surface)] px-4 py-3">
            <p className="text-xs font-medium text-[var(--text-primary)]">
              Retrieving exact slice via{" "}
              <code className="font-mono text-[var(--accent-secondary)]">POST /api/v1/open</code>
            </p>
            <ProgressBar indeterminate size="xs" />
          </div>
          <SkeletonCard />
        </div>
      )}

      {!loading && data && (
        <div className="space-y-5">
          {/* Primary Evidence Payload */}
          <FadeIn>
            <DepthSurface maxTilt={2}>
              <Card glass>
                <CardHeader>
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs tabular-nums">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-[var(--accent)]">
                          {data.type === "table" && (
                            <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {data.type === "chart" && (
                            <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {data.slice_id}
                        </span>
                        <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                        <span className="capitalize text-[var(--text-secondary)]">{data.type}</span>
                        <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                        <span
                          className={`font-medium capitalize ${
                            data.data_status === "available"
                              ? "text-[var(--success)]"
                              : data.data_status === "empty"
                                ? "text-[var(--text-muted)]"
                                : "text-[var(--warning)]"
                          }`}
                        >
                          {data.data_status}
                        </span>
                        <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--text-secondary)]">
                          <Clock className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                          {formatLatency(data.execution_time_ms)}
                        </span>
                      </div>
                      <CardTitle className="text-xl">{data.heading}</CardTitle>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={handleCopyJson}
                        className="whitespace-nowrap"
                      >
                        {copied ? (
                          <Check className="h-3.5 w-3.5 text-[var(--success)]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copied ? "Copied" : "Copy JSON"}
                      </Button>
                      <Link href={`/inspect?url=${encodeURIComponent(data.source_url)}`}>
                        <Button variant="outline" size="sm" className="whitespace-nowrap">
                          <Layers className="h-3.5 w-3.5" />
                          Inspect Structure
                        </Button>
                      </Link>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="pt-5">
                  {/* SECTION */}
                  {data.type === "section" && (
                    <>
                      {data.data_status === "unavailable" || data.text === null ? (
                        <div className="rounded-lg border border-[var(--warning)]/25 bg-[var(--warning-muted)] p-4 text-[13px] text-[var(--text-secondary)]">
                          Section content unavailable ({data.unavailable_reason || "unknown"}).
                        </div>
                      ) : data.data_status === "empty" ? (
                        <EmptyState
                          icon={FileCode2}
                          title="Section is empty"
                          description="This section heading exists in the document with no extracted body text."
                        />
                      ) : (
                        <div className="max-w-[75ch] whitespace-pre-wrap rounded-xl border border-[var(--border-subtle)] bg-[#080B14]/65 p-5 text-[15px] leading-[1.7] text-[var(--text-primary)]">
                          {data.text}
                        </div>
                      )}
                    </>
                  )}

                  {/* TABLE */}
                  {data.type === "table" && (
                    <div className="space-y-3">
                      {data.caption && (
                        <p className="text-[13px] font-medium text-[var(--text-secondary)]">
                          {data.caption}
                        </p>
                      )}
                      {data.data_status === "unavailable" ||
                      data.columns === null ||
                      data.rows === null ? (
                        <div className="rounded-lg border border-[var(--warning)]/25 bg-[var(--warning-muted)] p-4 text-[13px] text-[var(--text-secondary)]">
                          Table content unavailable ({data.unavailable_reason || "unknown"}).
                        </div>
                      ) : (
                        <Table>
                          {data.columns.length > 0 && (
                            <TableHeader>
                              <TableRow>
                                {data.columns.map((col, idx) => (
                                  <TableHead key={`${col}-${idx}`}>{col}</TableHead>
                                ))}
                              </TableRow>
                            </TableHeader>
                          )}
                          <TableBody>
                            {data.rows.length === 0 ? (
                              <TableRow>
                                <TableCell
                                  colSpan={Math.max(1, data.columns.length)}
                                  className="py-6 text-center text-[var(--text-muted)]"
                                >
                                  Table headers extracted successfully; zero data rows present.
                                </TableCell>
                              </TableRow>
                            ) : (
                              data.rows.map((row, rIdx) => (
                                <TableRow key={rIdx} className="content-auto-row">
                                  {row.map((cell, cIdx) => (
                                    <TableCell key={cIdx} className="text-[var(--text-primary)]">
                                      {cell}
                                    </TableCell>
                                  ))}
                                </TableRow>
                              ))
                            )}
                          </TableBody>
                        </Table>
                      )}
                    </div>
                  )}

                  {/* CHART */}
                  {data.type === "chart" && <ChartEvidence chart={data} />}
                </CardContent>
              </Card>
            </DepthSurface>
          </FadeIn>

          {/* Expandable Source Attribution & Provenance */}
          <FadeIn delay={0.06}>
            <Card>
              <button
                type="button"
                aria-expanded={provenanceExpanded}
                onClick={() => setProvenanceExpanded((v) => !v)}
                className="flex w-full cursor-pointer items-center justify-between gap-4 p-5 text-left sm:p-6"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[var(--success)]" aria-hidden="true" />
                    <CardTitle>Source Attribution &amp; Provenance</CardTitle>
                  </div>
                  <CardDescription className="mt-1">
                    Exact snapshot, verification status, and hash metadata returned with this slice.
                  </CardDescription>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-[var(--text-muted)]">
                  {provenanceExpanded ? "Hide" : "Show"}
                  {provenanceExpanded ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                </span>
              </button>

              <AnimatePresence initial={false}>
                {provenanceExpanded && (
                  <motion.div
                    initial={prefersReduced ? false : { opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={prefersReduced ? undefined : { opacity: 0, height: 0 }}
                    transition={{ duration: prefersReduced ? 0 : DURATION.fast, ease: EASE_OUT_EXPO }}
                    className="overflow-hidden"
                  >
                    <CardContent className="grid gap-5 border-t border-[var(--border-subtle)] pt-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
                      <div>
                        <p className="text-[var(--text-muted)]">Source URL</p>
                        <a
                          href={data.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex max-w-full items-center gap-1.5 truncate font-mono text-[11px] text-[var(--accent-secondary)] hover:underline"
                        >
                          <span className="truncate">{data.source_url}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      </div>
                      <div>
                        <p className="text-[var(--text-muted)]">Retrieval Timestamp</p>
                        <p className="mt-1 font-mono text-[11px] text-[var(--text-primary)] tabular-nums">
                          {formatTimestamp(data.retrieval_timestamp)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[var(--text-muted)]">Cache / Latency</p>
                        <p className="mt-1 font-mono text-[11px] text-[var(--text-primary)] tabular-nums">
                          {data.cache_hit ? "cache hit" : "db lookup"} ·{" "}
                          {formatLatency(data.execution_time_ms)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[var(--text-muted)]">Snapshot ID</p>
                        <p className="mt-1 truncate font-mono text-[11px] text-[var(--text-primary)] tabular-nums">
                          {data.snapshot_id}
                        </p>
                      </div>
                      <div>
                        <p className="text-[var(--text-muted)]">Content Hash</p>
                        <p className="mt-1 truncate font-mono text-[11px] text-[var(--text-primary)] tabular-nums">
                          {data.content_hash}
                        </p>
                      </div>
                      <div>
                        <p className="text-[var(--text-muted)]">Request ID</p>
                        <p className="mt-1 truncate font-mono text-[11px] text-[var(--text-primary)] tabular-nums">
                          {data.request_id}
                        </p>
                      </div>
                    </CardContent>
                  </motion.div>
                )}
              </AnimatePresence>
            </Card>
          </FadeIn>
        </div>
      )}

      {!loading && !data && !error && (
        <FadeIn delay={0.08}>
          <div className="space-y-4">
            <EmptyState
              icon={FileCode2}
              title="No slice opened yet"
              description="Pick any slice_id on the Inspect page or structural graph, or enter an inspected URL and slice_id above."
              action={
                <Link href="/inspect">
                  <Button variant="secondary" size="sm">
                    Go to Inspect
                  </Button>
                </Link>
              }
            />

            {recentSlices.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>Recently Opened Slices</CardTitle>
                  <CardDescription>
                    Jump back into verified evidence retrieved during this session.
                  </CardDescription>
                </CardHeader>
                <CardContent className="divide-y divide-[var(--border-subtle)] pt-3">
                  {recentSlices.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => {
                        if (!entry.sliceId) return;
                        setUrl(entry.url);
                        setSliceId(entry.sliceId);
                        void runOpen(
                          entry.url,
                          entry.sliceId,
                          entry.snapshotId,
                          entry.contentHash,
                          false,
                          true,
                        );
                      }}
                      className="flex w-full cursor-pointer items-center justify-between gap-4 py-2.5 text-left transition-colors hover:text-[var(--accent)]"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {entry.title}
                        </p>
                        <p className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                          {entry.sliceId} · {entry.url}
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
