"use client";

import {
  AlertTriangle,
  BarChart3,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Eraser,
  ExternalLink,
  FileCode2,
  FileText,
  Layers,
  Play,
  ShieldCheck,
  Sparkles,
  Table2,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui";
import { ApiClientError, inspectPage, openSlice } from "@/lib/api";
import { buildCurlSnippet, OPEN_EXAMPLES } from "@/lib/playground";
import { formatLatency, formatTimestamp } from "@/lib/utils";
import type {
  ChartSliceResponse,
  OpenRequest,
  OpenResponse,
  SectionSliceResponse,
  TableSliceResponse,
} from "@/types/api";

interface OpenTabProps {
  accessToken: string | null;
  incomingParams?: {
    url: string;
    sliceId: string;
    snapshotId?: string;
    contentHash?: string;
  } | null;
}

function SectionRenderer({ data }: { data: SectionSliceResponse }) {
  const { toast } = useToast();
  const [copiedText, setCopiedText] = useState(false);

  if (data.data_status === "unavailable" || data.text === null) {
    return (
      <div className="rounded-xl border border-[var(--warning)]/30 bg-[var(--warning-muted)] p-4 text-xs">
        <p className="font-semibold text-[var(--text-primary)]">Section text unavailable</p>
        <p className="mt-1 text-[var(--text-secondary)]">
          Reason:{" "}
          <code className="font-mono text-[var(--warning)]">
            {data.unavailable_reason || "section_unavailable"}
          </code>
        </p>
      </div>
    );
  }

  if (data.data_status === "empty" || !data.text.trim()) {
    return (
      <EmptyState
        icon={FileText}
        title="Section contains no text"
        description="The heading was detected on the page, but no extracted text body belongs to this slice."
      />
    );
  }

  async function handleCopySection() {
    if (!data.text) return;
    try {
      await navigator.clipboard.writeText(data.text);
      setCopiedText(true);
      toast({ variant: "success", title: "Section text copied" });
      window.setTimeout(() => setCopiedText(false), 1600);
    } catch {
      toast({ variant: "error", title: "Clipboard unavailable" });
    }
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
          {data.text.length.toLocaleString()} characters
        </span>
        <Button variant="ghost" size="sm" onClick={() => void handleCopySection()}>
          {copiedText ? (
            <Check className="h-3.5 w-3.5 text-[var(--success)]" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
          {copiedText ? "Copied text" : "Copy text"}
        </Button>
      </div>
      <div className="max-h-[420px] overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-4 text-sm leading-relaxed whitespace-pre-wrap text-[var(--text-primary)]">
        {data.text}
      </div>
    </div>
  );
}

function TableRenderer({ data }: { data: TableSliceResponse }) {
  if (data.data_status === "unavailable") {
    return (
      <div className="rounded-xl border border-[var(--warning)]/30 bg-[var(--warning-muted)] p-4 text-xs">
        <p className="font-semibold text-[var(--text-primary)]">Table data unavailable</p>
        <p className="mt-1 text-[var(--text-secondary)]">
          Reason:{" "}
          <code className="font-mono text-[var(--warning)]">
            {data.unavailable_reason || "table_unavailable"}
          </code>
        </p>
      </div>
    );
  }

  const columns = data.columns ?? [];
  const rows = data.rows ?? [];

  if (columns.length === 0 && rows.length === 0) {
    return (
      <EmptyState
        icon={Table2}
        title="Table is empty"
        description="The HTML table element had no extractable headers or rows."
      />
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
        {data.caption && (
          <>
            <span className="font-sans font-medium text-[var(--text-secondary)]">
              Caption: {data.caption}
            </span>
            <span aria-hidden="true" className="text-[var(--border-strong)]">·</span>
          </>
        )}
        <span>{columns.length} columns</span>
        <span aria-hidden="true" className="text-[var(--border-strong)]">·</span>
        <span>{rows.length} rows</span>
      </div>

      <Table className="max-h-[420px] overflow-auto">
        {columns.length > 0 && (
          <TableHeader>
            <TableRow>
              {columns.map((col, idx) => (
                <TableHead key={`${col}-${idx}`}>{col || `Col ${idx + 1}`}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
        )}
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={Math.max(1, columns.length)}
                className="text-center text-xs text-[var(--text-muted)]"
              >
                Header-only table (0 data rows).
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row, rowIdx) => (
              <TableRow key={rowIdx}>
                {row.map((cell, cellIdx) => (
                  <TableCell key={cellIdx} className="text-xs text-[var(--text-secondary)]">
                    {cell || "—"}
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}

function ChartRenderer({ data }: { data: ChartSliceResponse }) {
  if (data.data_status === "unavailable" || !data.labels || !data.datasets) {
    return (
      <div className="rounded-xl border border-[var(--warning)]/30 bg-[var(--warning-muted)] p-4">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" />
          <div className="text-xs">
            <p className="font-semibold text-[var(--text-primary)]">
              Chart data unavailable (not fabricated)
            </p>
            <p className="mt-1 text-[var(--text-secondary)]">
              TraceIQ preserves strict data honesty when charts rely on client-side rendering
              without static series. Reason:{" "}
              <code className="font-mono text-[var(--warning)]">
                {data.unavailable_reason || "no_static_chart_data"}
              </code>
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (data.data_status === "empty" || data.labels.length === 0) {
    return (
      <EmptyState
        icon={BarChart3}
        title="Chart container is empty"
        description="Static chart schema was found, but it contains zero labels or data points."
      />
    );
  }

  const series = data.datasets.map((ds, idx) => ({
    key: `s${idx}`,
    label: ds.label || `Series ${idx + 1}`,
    unit: ds.unit || data.unit || "",
  }));

  const chartRows = data.labels.map((label, i) => {
    const point: Record<string, string | number | null> = { label };
    data.datasets!.forEach((ds, idx) => {
      const raw = ds.data[i];
      point[`s${idx}`] = typeof raw === "number" ? raw : Number(raw ?? 0);
    });
    return point;
  });

  const palette = ["var(--accent)", "var(--success)", "var(--info)", "var(--warning)"];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
        <span>type: {data.chart_type || "chart"}</span>
        {data.unit && (
          <>
            <span aria-hidden="true" className="text-[var(--border-strong)]">·</span>
            <span>unit: {data.unit}</span>
          </>
        )}
        <span aria-hidden="true" className="text-[var(--border-strong)]">·</span>
        <span>{data.labels.length} labels</span>
        <span aria-hidden="true" className="text-[var(--border-strong)]">·</span>
        <span>{data.datasets.length} datasets</span>
      </div>

      <div className="h-64 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-3">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartRows} margin={{ top: 8, right: 16, left: -4, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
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
              unit={data.unit ? ` ${data.unit}` : ""}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-default)",
                borderRadius: "10px",
                fontSize: "12px",
                color: "var(--text-primary)",
              }}
            />
            <Legend wrapperStyle={{ fontSize: "11px", fontFamily: "var(--font-mono)" }} />
            {series.map((s, idx) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                name={s.unit ? `${s.label} (${s.unit})` : s.label}
                fill={palette[idx % palette.length]}
                radius={[5, 5, 0, 0]}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function OpenTab({ accessToken, incomingParams }: OpenTabProps) {
  const { toast } = useToast();
  const [url, setUrl] = useState(OPEN_EXAMPLES[0].payload.url);
  const [sliceId, setSliceId] = useState(OPEN_EXAMPLES[0].payload.slice_id);
  const [expectedHash, setExpectedHash] = useState("");
  const [snapshotId, setSnapshotId] = useState("");
  const [verifyLive, setVerifyLive] = useState(false);
  const [showIntegrity, setShowIntegrity] = useState(false);

  const [loading, setLoading] = useState(false);
  const [preparingSnapshot, setPreparingSnapshot] = useState(false);
  const [clientMs, setClientMs] = useState<number | null>(null);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [response, setResponse] = useState<OpenResponse | null>(null);

  useEffect(() => {
    if (incomingParams) {
      setUrl(incomingParams.url);
      setSliceId(incomingParams.sliceId);
      setSnapshotId(incomingParams.snapshotId ?? "");
      setExpectedHash(incomingParams.contentHash ?? "");
      if (incomingParams.snapshotId || incomingParams.contentHash) {
        setShowIntegrity(true);
      }
    }
  }, [incomingParams]);

  const requestPayload: OpenRequest = {
    url: url.trim(),
    slice_id: sliceId.trim(),
    ...(expectedHash.trim() ? { expected_content_hash: expectedHash.trim() } : {}),
    ...(snapshotId.trim() ? { snapshot_id: snapshotId.trim() } : {}),
    ...(verifyLive ? { verify_live: true } : {}),
  };

  async function executeOpen(payloadToRun: OpenRequest = requestPayload) {
    const started = performance.now();
    setLoading(true);
    setError(null);
    try {
      const data = await openSlice(payloadToRun, undefined, accessToken);
      setClientMs(Math.round(performance.now() - started));
      setResponse(data);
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
            message: err instanceof Error ? err.message : "OPEN request failed.",
          }),
        );
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleInspectThenOpen() {
    const cleanedUrl = url.trim();
    if (!cleanedUrl) return;
    setPreparingSnapshot(true);
    setError(null);
    try {
      const inspected = await inspectPage(
        { url: cleanedUrl, query: null },
        undefined,
        accessToken,
      );
      const nextSliceId =
        inspected.slices.find((s) => s.slice_id === sliceId.trim())?.slice_id ||
        inspected.slices[0]?.slice_id ||
        sliceId.trim();

      setSliceId(nextSliceId);
      setSnapshotId(inspected.snapshot_id);
      setExpectedHash(inspected.metadata.content_hash);
      toast({
        variant: "info",
        title: "Snapshot captured",
        description: `Inspected ${inspected.slices.length} slices; opening ${nextSliceId}...`,
      });
      await executeOpen({
        url: cleanedUrl,
        slice_id: nextSliceId,
        snapshot_id: inspected.snapshot_id,
        expected_content_hash: inspected.metadata.content_hash,
        verify_live: verifyLive,
      });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err);
      } else {
        setError(
          new ApiClientError({
            code: "UNKNOWN_ERROR",
            status: 0,
            message: err instanceof Error ? err.message : "Inspect before OPEN failed.",
          }),
        );
      }
    } finally {
      setPreparingSnapshot(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void executeOpen();
  }

  function handleClearOutput() {
    setResponse(null);
    setError(null);
    setClientMs(null);
  }

  return (
    <div className="space-y-6">
      {/* Example presets */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Example OPEN Requests
            </span>
          </div>
          <span className="font-mono text-[10px] text-[var(--text-muted)]">
            Note: OPEN requires an existing INSPECT snapshot for the URL.
          </span>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-3">
          {OPEN_EXAMPLES.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setUrl(preset.payload.url);
                setSliceId(preset.payload.slice_id);
                setExpectedHash("");
                setSnapshotId("");
                setVerifyLive(false);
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
                  Configure parameters for <code className="font-mono">POST /api/v1/open</code>
                </CardDescription>
              </div>
              <Badge variant="accent">OPEN</Badge>
            </div>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <Input
                label="URL"
                placeholder="https://docs.python.org/3/library/json.html"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                hint="Exact URL of a previously inspected webpage."
              />

              <Input
                label="Slice ID"
                placeholder="section_001 or table_001"
                value={sliceId}
                onChange={(e) => setSliceId(e.target.value)}
                className="font-mono"
                hint="Lowercase handle returned by INSPECT (e.g. section_001, table_001, chart_001)."
              />

              <div>
                <button
                  type="button"
                  onClick={() => setShowIntegrity((prev) => !prev)}
                  className="inline-flex cursor-pointer items-center gap-1 font-mono text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  {showIntegrity ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                  Optional hash &amp; snapshot verification
                </button>

                {showIntegrity && (
                  <div className="mt-2.5 space-y-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3">
                    <Input
                      label="Expected Content Hash (optional)"
                      placeholder="SHA-256 hash from INSPECT"
                      value={expectedHash}
                      onChange={(e) => setExpectedHash(e.target.value)}
                      className="font-mono text-xs"
                    />
                    <Input
                      label="Snapshot ID (optional)"
                      placeholder="Snapshot UUID from INSPECT"
                      value={snapshotId}
                      onChange={(e) => setSnapshotId(e.target.value)}
                      className="font-mono text-xs"
                    />
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                      <input
                        type="checkbox"
                        checked={verifyLive}
                        onChange={(e) => setVerifyLive(e.target.checked)}
                        className="h-4 w-4 rounded border-[var(--border-default)] accent-[var(--accent)]"
                      />
                      Verify live page content hash before returning slice
                    </label>
                  </div>
                )}
              </div>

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

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={preparingSnapshot}
                    disabled={loading || url.trim().length < 8}
                    onClick={() => void handleInspectThenOpen()}
                    title="Runs INSPECT on this URL first, then immediately runs OPEN"
                  >
                    {!preparingSnapshot && <Layers className="h-3.5 w-3.5 text-[var(--accent)]" />}
                    Inspect &amp; Open
                  </Button>

                  <Button
                    type="submit"
                    variant="primary"
                    loading={loading}
                    disabled={preparingSnapshot}
                  >
                    {!loading && <Play className="h-3.5 w-3.5" />}
                    {loading ? "Opening Slice..." : "Execute OPEN"}
                  </Button>
                </div>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="lg:col-span-6">
          <JsonCodeBlock
            title="Request JSON"
            badge="POST /api/v1/open"
            data={requestPayload}
            copyLabel="Copy Request"
            curlSnippet={buildCurlSnippet("/api/v1/open", requestPayload)}
            maxHeightClass="max-h-[340px]"
            className="h-full"
          />
        </div>
      </div>

      {/* Loading skeleton */}
      {(loading || preparingSnapshot) && (
        <div className="space-y-3" aria-live="polite">
          <div className="flex items-center gap-2 font-mono text-xs text-[var(--accent)]">
            <Clock className="h-3.5 w-3.5 animate-pulse" />
            <span>
              {preparingSnapshot
                ? "Inspecting URL snapshot first, then opening exact slice..."
                : "Retrieving exact slice via POST /api/v1/open..."}
            </span>
          </div>
          <SkeletonCard />
        </div>
      )}

      {/* Error explanation + quick Inspect recovery for SNAPSHOT_NOT_FOUND */}
      {!loading && !preparingSnapshot && error && (
        <div className="space-y-3">
          <ErrorExplanationCard error={error} onRetry={() => void executeOpen()} />
          {error.code === "SNAPSHOT_NOT_FOUND" && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-muted)] px-4 py-3">
              <p className="text-xs text-[var(--text-primary)]">
                Want to create the snapshot right now and open{" "}
                <code className="font-mono font-semibold">{sliceId || "section_001"}</code>?
              </p>
              <Button
                variant="primary"
                size="sm"
                onClick={() => void handleInspectThenOpen()}
              >
                <Layers className="h-3.5 w-3.5" />
                Inspect URL &amp; Retry OPEN
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Empty state */}
      {!loading && !preparingSnapshot && !error && !response && (
        <EmptyState
          icon={FileCode2}
          title="Ready to execute OPEN"
          description="Provide an inspected URL and slice_id (or click Inspect & Open) to retrieve the exact section, table, or chart with source attribution."
        />
      )}

      {/* Live Response */}
      {!loading && !preparingSnapshot && response && (
        <div className="space-y-5">
          {/* Execution summary */}
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3.5">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                <Badge variant="success" dot>
                  HTTP 200 OK
                </Badge>
                <span className="font-semibold text-[var(--accent)]">{response.slice_id}</span>
                <span aria-hidden="true" className="text-[var(--border-strong)]">·</span>
                <span>type: {response.type}</span>
                <span aria-hidden="true" className="text-[var(--border-strong)]">·</span>
                <span
                  className={
                    response.data_status === "available"
                      ? "text-[var(--success)]"
                      : response.data_status === "partial" || response.data_status === "empty"
                        ? "text-[var(--warning)]"
                        : "text-[var(--danger)]"
                  }
                >
                  data: {response.data_status}
                </span>
                <span aria-hidden="true" className="text-[var(--border-strong)]">·</span>
                <span>extract: {response.extraction_status}</span>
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

          {/* Retrieved Content + Source Attribution */}
          <div className="grid gap-5 xl:grid-cols-12">
            <Card className="xl:col-span-7">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">{response.heading}</CardTitle>
                    <CardDescription>
                      Retrieved {response.type} payload for{" "}
                      <code className="font-mono">{response.slice_id}</code>
                    </CardDescription>
                  </div>
                  <Badge variant="accent">
                    {response.type === "table" && <Table2 className="h-3 w-3" />}
                    {response.type === "chart" && <BarChart3 className="h-3 w-3" />}
                    {response.type === "section" && <FileText className="h-3 w-3" />}
                    {response.type}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                {response.type === "section" && <SectionRenderer data={response} />}
                {response.type === "table" && <TableRenderer data={response} />}
                {response.type === "chart" && <ChartRenderer data={response} />}
              </CardContent>
            </Card>

            {/* Source Attribution */}
            <Card className="xl:col-span-5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShieldCheck className="h-4 w-4 text-[var(--success)]" />
                  Source Attribution &amp; Provenance
                </CardTitle>
                <CardDescription>
                  Cryptographic &amp; snapshot lineage returned by backend
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    Source URL
                  </p>
                  <a
                    href={response.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex max-w-full items-center gap-1 break-all font-mono text-[11px] text-[var(--accent)] hover:underline"
                  >
                    <span>{response.source_url}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                </div>

                <dl className="grid gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3 font-mono text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[var(--text-muted)]">slice_id</dt>
                    <dd className="text-[var(--accent)]">{response.slice_id}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[var(--text-muted)]">snapshot_id</dt>
                    <dd className="truncate text-[var(--text-primary)]">{response.snapshot_id}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[var(--text-muted)]">content_hash</dt>
                    <dd className="truncate text-[var(--text-primary)]">
                      {response.content_hash}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[var(--text-muted)]">retrieved_at</dt>
                    <dd className="text-[var(--text-primary)]">
                      {formatTimestamp(response.retrieval_timestamp)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[var(--text-muted)]">data_status</dt>
                    <dd className="text-[var(--text-primary)]">{response.data_status}</dd>
                  </div>
                </dl>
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
