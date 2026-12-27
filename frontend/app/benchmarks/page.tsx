"use client";

import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Play,
  RefreshCw,
} from "lucide-react";
import { useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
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
import { useToast } from "@/components/providers/ToastProvider";
import {
  AnimatedCounter,
  AnimatedGradientBorder,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ChartCard,
  EmptyState,
  ErrorState,
  FadeIn,
  Input,
  Modal,
  ProgressBar,
  ScrollReveal,
  Select,
  SkeletonCard,
  StaggerGroup,
  StaggerItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  type ChartDatum,
} from "@/components/ui";
import {
  ApiClientError,
  getBenchmarkDataset,
  getBenchmarkRun,
  listBenchmarkRuns,
  runBenchmark,
  saveHumanJudgment,
} from "@/lib/api";
import { formatLatency, formatTimestamp } from "@/lib/utils";
import type {
  BenchmarkCaseResult,
  BenchmarkDatasetResponse,
  BenchmarkRunResponse,
  BenchmarkRunSummary,
  JudgmentLabel,
} from "@/types/api";

function pct(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${(value * 100).toFixed(1)}%`;
}

function pctRaw(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${value.toFixed(1)}%`;
}

export default function BenchmarksPage() {
  const { user, accessToken } = useAuth();
  const { toast } = useToast();
  const prefersReduced = useReducedMotion();

  const [dataset, setDataset] = useState<BenchmarkDatasetResponse | null>(null);
  const [datasetError, setDatasetError] = useState<ApiClientError | null>(null);
  const [loadingDataset, setLoadingDataset] = useState(true);

  const [runs, setRuns] = useState<BenchmarkRunSummary[]>([]);
  const [activeRun, setActiveRun] = useState<BenchmarkRunResponse | null>(null);
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<ApiClientError | null>(null);
  const [runName, setRunName] = useState("TraceIQ v1 Evaluation");
  const [limit, setLimit] = useState("5");

  const [reviewCase, setReviewCase] = useState<BenchmarkCaseResult | null>(null);
  const [judgeLabel, setJudgeLabel] = useState<JudgmentLabel>("relevant");
  const [judgeAccurate, setJudgeAccurate] = useState(true);
  const [judgeNotes, setJudgeNotes] = useState("");
  const [savingJudge, setSavingJudge] = useState(false);

  const datasetInFlightRef = useRef(false);
  const runsInFlightRef = useRef(false);

  const loadDataset = useCallback(async () => {
    if (datasetInFlightRef.current) return;
    datasetInFlightRef.current = true;
    setLoadingDataset(true);
    setDatasetError(null);
    try {
      const data = await getBenchmarkDataset();
      setDataset(data);
    } catch (err) {
      setDatasetError(
        err instanceof ApiClientError
          ? err
          : new ApiClientError({
              code: "DATASET_ERROR",
              status: 0,
              message: err instanceof Error ? err.message : "Failed to load benchmark dataset.",
            }),
      );
    } finally {
      datasetInFlightRef.current = false;
      setLoadingDataset(false);
    }
  }, []);

  const loadRuns = useCallback(async () => {
    if (!accessToken || runsInFlightRef.current) return;
    runsInFlightRef.current = true;
    try {
      const resp = await listBenchmarkRuns(accessToken, 20);
      setRuns(resp.items);
    } catch {
      // Non-fatal if Supabase is not configured in local dev.
    } finally {
      runsInFlightRef.current = false;
    }
  }, [accessToken]);

  useEffect(() => {
    void loadDataset();
  }, [loadDataset]);

  useEffect(() => {
    if (user && accessToken) {
      void loadRuns();
    }
  }, [user, accessToken, loadRuns]);

  async function handleRunBenchmark() {
    if (!accessToken) {
      toast({
        variant: "warning",
        title: "Sign in required",
        description: "Running and storing benchmarks requires an authenticated Supabase session.",
      });
      return;
    }
    setRunning(true);
    setRunError(null);
    try {
      const report = await runBenchmark(accessToken, {
        benchmark_name: runName.trim() || "TraceIQ v1 Evaluation",
        limit: Number(limit) || 5,
      });
      setActiveRun(report);
      toast({
        variant: "success",
        title: "Benchmark completed",
        description: `${report.results.length} query case(s) evaluated${
          report.persisted ? " and saved to Supabase." : "."
        }`,
      });
      void loadRuns();
    } catch (err) {
      setRunError(
        err instanceof ApiClientError
          ? err
          : new ApiClientError({
              code: "RUN_ERROR",
              status: 0,
              message: err instanceof Error ? err.message : "Benchmark execution failed.",
            }),
      );
    } finally {
      setRunning(false);
    }
  }

  async function handleSelectRun(runId: string) {
    if (!accessToken) return;
    try {
      const detail = await getBenchmarkRun(accessToken, runId);
      setActiveRun(detail);
    } catch (err) {
      toast({
        variant: "error",
        title: "Could not load run",
        description: err instanceof Error ? err.message : "Request failed.",
      });
    }
  }

  async function handleSaveJudgment() {
    if (!accessToken || !activeRun || !reviewCase) return;
    setSavingJudge(true);
    try {
      const updated = await saveHumanJudgment(accessToken, activeRun.id, {
        query_id: reviewCase.query_id,
        relevance_label: judgeLabel,
        evidence_accurate: judgeAccurate,
        notes: judgeNotes.trim() || null,
      });
      setActiveRun(updated);
      setReviewCase(null);
      setJudgeNotes("");
      toast({ variant: "success", title: "Human judgment recorded" });
      void loadRuns();
    } catch (err) {
      toast({
        variant: "error",
        title: "Save failed",
        description: err instanceof Error ? err.message : "Unable to save judgment.",
      });
    } finally {
      setSavingJudge(false);
    }
  }

  const auto = activeRun?.metrics.automatic ?? {};
  const baseline = activeRun?.metrics.baseline ?? {};
  const human = activeRun?.metrics.human_judgments ?? {};

  const qualityChartData: ChartDatum[] = activeRun
    ? [
        { name: "Precision@5", value: Math.round(Number(auto.mean_precision_at_5 ?? 0) * 100) },
        { name: "Recall@5", value: Math.round(Number(auto.mean_recall_at_5 ?? 0) * 100) },
        { name: "NDCG@5", value: Math.round(Number(auto.mean_ndcg_at_5 ?? 0) * 100) },
        { name: "Slice Acc", value: Math.round(Number(auto.mean_slice_accuracy ?? 0) * 100) },
        { name: "Freshness", value: Math.round(Number(auto.mean_freshness_compliance ?? 0) * 100) },
        { name: "Metadata", value: Math.round(Number(auto.mean_metadata_coverage ?? 0) * 100) },
      ]
    : [];

  const comparisonRows = (activeRun?.results ?? []).map((r) => ({
    id: r.query_id,
    baselineMs: Math.round(r.automatic_metrics.baseline_latency_ms ?? 0),
    traceiqMs: Math.round(r.automatic_metrics.total_retrieval_latency_ms ?? 0),
    baselineTokens: r.automatic_metrics.baseline_tokens_returned ?? 0,
    sliceTokens: r.automatic_metrics.tokens_returned ?? 0,
  }));

  const failedCases = (activeRun?.results ?? []).filter((r) => r.failures.length > 0);

  return (
    <div className="space-y-8">
      {/* Header */}
      <FadeIn>
        <section className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
              <span className="font-medium text-[var(--accent)]">Evaluation lab</span>
              {dataset && (
                <>
                  <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    v{dataset.dataset_version} · <AnimatedCounter value={dataset.total_queries} /> queries · sha256:
                    {dataset.dataset_sha256.slice(0, 10)}
                  </span>
                </>
              )}
            </div>
          <h2 className="mt-1.5 font-[var(--font-display)] text-2xl font-semibold tracking-[-0.025em] text-[var(--text-primary)] sm:text-3xl">
            Benchmarks &amp; Evaluation Suite
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-[var(--text-secondary)]">
            Compares ordinary search + full-page extraction against{" "}
            <code className="font-mono text-xs text-[var(--text-primary)]">
              FIND → INSPECT → OPEN
            </code>
            . Automatic metrics and human judgments are strictly separated; zero fabricated results.
          </p>
        </div>

        <Button variant="secondary" size="sm" onClick={() => void loadDataset()}>
          <RefreshCw className="h-3.5 w-3.5" />
          Reload Dataset
        </Button>
      </section>
      </FadeIn>

      {datasetError && (
        <ErrorState
          title={`Could not load dataset (${datasetError.code})`}
          message={datasetError.message}
          requestId={datasetError.requestId}
          onRetry={() => void loadDataset()}
        />
      )}

      {/* Run Controls */}
      <FadeIn delay={0.04}>
        <AnimatedGradientBorder active={running}>
          <Card className="rounded-[15px] border-0">
            <CardHeader>
              <CardTitle>Run Reproducible Live Benchmark</CardTitle>
              <CardDescription>
                Requires an authenticated session and live Tavily API credentials in{" "}
                <code className="font-mono text-xs">backend/.env</code>. Results persist to Supabase{" "}
                <code className="font-mono text-xs">benchmark_runs</code>.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              <div className="grid gap-3 md:grid-cols-[1fr_180px_auto] md:items-end">
                <Input
                  label="Run Name"
                  value={runName}
                  onChange={(e) => setRunName(e.target.value)}
                  placeholder="TraceIQ v1 Evaluation"
                />
                <Select
                  label="Query Subset"
                  value={limit}
                  onChange={(e) => setLimit(e.target.value)}
                  options={[
                    { value: "3", label: "First 3 queries" },
                    { value: "5", label: "First 5 queries" },
                    { value: "10", label: "First 10 queries" },
                    { value: "20", label: "All 20 queries" },
                  ]}
                />
                <Button
                  variant="primary"
                  loading={running}
                  onClick={() => void handleRunBenchmark()}
                >
                  {!running && <Play className="h-3.5 w-3.5" />}
                  Run Benchmark
                </Button>
              </div>
              {running && (
                <ProgressBar
                  indeterminate
                  size="xs"
                  label={`Evaluating ${limit} query cases against live pipeline…`}
                />
              )}
            </CardContent>
          </Card>
        </AnimatedGradientBorder>
      </FadeIn>

      {runError && (
        <ErrorState
          title={`Benchmark execution stopped (${runError.code})`}
          message={runError.message}
          requestId={runError.requestId}
        />
      )}

      {/* Flat Hairline-Divided Benchmark KPI Strip */}
      <ScrollReveal>
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              {activeRun ? `Run Overview: ${activeRun.benchmark_name}` : "Run Overview (Awaiting Live Run)"}
            </h3>
            {activeRun && (
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                  activeRun.persisted ? "text-[var(--success)]" : "text-[var(--warning)]"
                }`}
              >
                <Database className="h-3.5 w-3.5" aria-hidden="true" />
                {activeRun.persisted ? "Saved in Supabase" : "Not persisted"}
              </span>
            )}
          </div>

          <StaggerGroup
            inView
            className="grid divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4"
          >
            <StaggerItem className="p-5 sm:border-b sm:border-r sm:border-[var(--border-subtle)] xl:border-b-0">
              <p className="text-xs text-[var(--text-muted)]">Auto · Precision@5 / NDCG@5</p>
              <p className="mt-2 font-mono text-xl font-semibold text-[var(--text-primary)] tabular-nums">
                {pct(auto.mean_precision_at_5)} / {pct(auto.mean_ndcg_at_5)}
              </p>
              <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                Recall@5: {pct(auto.mean_recall_at_5)}
              </p>
            </StaggerItem>

            <StaggerItem className="p-5 sm:border-b sm:border-[var(--border-subtle)] xl:border-b-0 xl:border-r">
              <p className="text-xs text-[var(--text-muted)]">Auto · Content Reduction</p>
              <p className="mt-2 font-mono text-xl font-semibold text-[var(--accent)] tabular-nums">
                {pctRaw(auto.mean_content_reduction_pct)}
              </p>
              <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                {auto.mean_tokens_returned != null
                  ? `${Math.round(Number(auto.mean_tokens_returned))} vs ${Math.round(
                      Number(baseline.mean_tokens_returned ?? 0),
                    )} tok`
                  : "No measurement yet"}
              </p>
            </StaggerItem>

            <StaggerItem className="p-5 sm:border-r sm:border-[var(--border-subtle)]">
              <p className="text-xs text-[var(--text-muted)]">Auto · Mean Total Latency</p>
              <p className="mt-2 font-mono text-xl font-semibold text-[var(--text-primary)] tabular-nums">
                {formatLatency(auto.mean_total_latency_ms)}
              </p>
              <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                Baseline: {formatLatency(baseline.mean_total_latency_ms)}
              </p>
            </StaggerItem>

            <StaggerItem className="p-5">
              <p className="text-xs text-[var(--text-muted)]">Human Judgments (Separate)</p>
              <p className="mt-2 font-mono text-xl font-semibold text-[var(--text-primary)] tabular-nums">
                {activeRun ? (
                  <>
                    <AnimatedCounter value={human.reviewed_count ?? 0} /> /{" "}
                    {activeRun.metrics.total_cases}
                  </>
                ) : (
                  "0 / 20"
                )}
              </p>
              <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                Relevance: {pct(human.mean_relevance_score)}
              </p>
            </StaggerItem>
          </StaggerGroup>
        </section>
      </ScrollReveal>

      {/* Charts */}
      <ScrollReveal delay={0.05}>
        <section className="grid gap-4 lg:grid-cols-3">
          <ChartCard
            title="Quality Metrics (%)"
            description="Automatic retrieval & slice quality scores."
            data={qualityChartData}
            unit="%"
            emptyLabel="Run a live benchmark to display quality bars."
          />

          <Card>
            <CardHeader>
              <CardTitle>Latency: Baseline vs. TraceIQ (ms)</CardTitle>
              <CardDescription>Measured monotonic execution times.</CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              {comparisonRows.length === 0 ? (
                <div className="flex h-48 items-center justify-center rounded-lg border border-dashed border-[var(--border-default)] bg-[var(--bg-subtle)]/30 text-xs text-[var(--text-muted)] sm:h-56">
                  Run a live benchmark to compare latency.
                </div>
              ) : (
                <div className="h-48 w-full sm:h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={comparisonRows}>
                      <CartesianGrid strokeDasharray="2 4" stroke="var(--border-subtle)" vertical={false} />
                      <XAxis dataKey="id" tick={{ fill: "var(--text-muted)", fontSize: 10, fontFamily: "var(--font-mono)" }} />
                      <YAxis tick={{ fill: "var(--text-muted)", fontSize: 10, fontFamily: "var(--font-mono)" }} unit="ms" />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "var(--bg-elevated)",
                          borderColor: "var(--border-default)",
                          borderRadius: "10px",
                          fontSize: "12px",
                          fontFamily: "var(--font-mono)",
                          boxShadow: "var(--shadow-popover)",
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: "11px" }} />
                      <Bar
                        dataKey="baselineMs"
                        name="Baseline"
                        fill="var(--warning)"
                        radius={[4, 4, 0, 0]}
                        isAnimationActive={!prefersReduced}
                        animationDuration={550}
                        animationEasing="ease-out"
                      />
                      <Bar
                        dataKey="traceiqMs"
                        name="TraceIQ"
                        fill="var(--accent)"
                        radius={[4, 4, 0, 0]}
                        isAnimationActive={!prefersReduced}
                        animationDuration={550}
                        animationEasing="ease-out"
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Tokens Returned (Reduction)</CardTitle>
              <CardDescription>Full-page baseline vs. opened slice.</CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              {comparisonRows.length === 0 ? (
                <div className="flex h-48 items-center justify-center rounded-lg border border-dashed border-[var(--border-default)] bg-[var(--bg-subtle)]/30 text-xs text-[var(--text-muted)] sm:h-56">
                  Run a live benchmark to measure token reduction.
                </div>
              ) : (
                <div className="h-48 w-full sm:h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={comparisonRows}>
                      <CartesianGrid strokeDasharray="2 4" stroke="var(--border-subtle)" vertical={false} />
                      <XAxis dataKey="id" tick={{ fill: "var(--text-muted)", fontSize: 10, fontFamily: "var(--font-mono)" }} />
                      <YAxis tick={{ fill: "var(--text-muted)", fontSize: 10, fontFamily: "var(--font-mono)" }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "var(--bg-elevated)",
                          borderColor: "var(--border-default)",
                          borderRadius: "10px",
                          fontSize: "12px",
                          fontFamily: "var(--font-mono)",
                          boxShadow: "var(--shadow-popover)",
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: "11px" }} />
                      <Bar
                        dataKey="baselineTokens"
                        name="Baseline"
                        fill="var(--danger)"
                        radius={[4, 4, 0, 0]}
                        isAnimationActive={!prefersReduced}
                        animationDuration={550}
                        animationEasing="ease-out"
                      />
                      <Bar
                        dataKey="sliceTokens"
                        name="TraceIQ Slice"
                        fill="var(--success)"
                        radius={[4, 4, 0, 0]}
                        isAnimationActive={!prefersReduced}
                        animationDuration={550}
                        animationEasing="ease-out"
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>
        </section>
      </ScrollReveal>

      {/* Query-Level Results & Failure Reports */}
      {activeRun && (
        <section className="space-y-4">
          <h3 className="text-sm font-semibold text-[var(--text-primary)] tabular-nums">
            Query-Level Evaluation ({activeRun.results.length})
          </h3>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID / Query</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">P@5</TableHead>
                <TableHead className="text-right">Slice Acc</TableHead>
                <TableHead className="text-right">Reduction</TableHead>
                <TableHead>Human Label</TableHead>
                <TableHead className="text-right">Review</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {activeRun.results.map((row) => (
                <TableRow key={row.query_id} className="content-auto-row">
                  <TableCell className="max-w-xs">
                    <p className="font-mono text-[11px] text-[var(--accent)]">{row.query_id}</p>
                    <p className="truncate font-medium text-[var(--text-primary)]">{row.query}</p>
                  </TableCell>
                  <TableCell>
                    <span
                      className={`text-xs font-medium capitalize ${
                        row.status === "completed"
                          ? "text-[var(--success)]"
                          : row.status === "partial"
                            ? "text-[var(--warning)]"
                            : "text-[var(--danger)]"
                      }`}
                    >
                      {row.status}
                    </span>
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">
                    {pct(row.automatic_metrics.precision_at_5)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">
                    {pct(row.automatic_metrics.slice_retrieval_accuracy)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">
                    {pctRaw(row.automatic_metrics.content_reduction_pct)}
                  </TableCell>
                  <TableCell>
                    <span
                      className={`text-xs ${
                        row.human_judgment.status === "reviewed"
                          ? "font-medium text-[var(--accent)]"
                          : "text-[var(--text-muted)]"
                      }`}
                    >
                      {row.human_judgment.relevance_label ?? "pending"}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setReviewCase(row);
                        setJudgeLabel(row.human_judgment.relevance_label ?? "relevant");
                        setJudgeAccurate(row.human_judgment.evidence_accurate ?? true);
                        setJudgeNotes(row.human_judgment.notes ?? "");
                      }}
                    >
                      <ClipboardCheck className="h-3.5 w-3.5" />
                      Judge
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {/* Failure Reports */}
          <Card className={failedCases.length > 0 ? "border-[var(--danger)]/25" : ""}>
            <CardHeader>
              <div className="flex items-center gap-2">
                {failedCases.length > 0 ? (
                  <AlertTriangle className="h-4 w-4 text-[var(--danger)]" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
                )}
                <CardTitle>Failure Reports ({failedCases.length})</CardTitle>
              </div>
              <CardDescription>
                Failed or partial stages are always logged explicitly — never hidden or counted as
                passes.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 pt-3">
              {failedCases.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  Zero failed stages in this run.
                </p>
              ) : (
                failedCases.map((fc) =>
                  fc.failures.map((f, idx) => (
                    <div
                      key={`${fc.query_id}-${idx}`}
                      className="flex flex-wrap items-baseline gap-2 rounded-lg bg-[var(--danger-muted)] px-3 py-2 text-xs"
                    >
                      <span className="font-mono text-[11px] font-medium text-[var(--danger)]">
                        {fc.query_id}
                      </span>
                      <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                      <span className="text-[var(--text-secondary)]">{f.stage}</span>
                      <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                      <code className="font-mono text-[11px] text-[var(--danger)]">
                        {f.error_code}
                      </code>
                      <span className="text-[var(--text-secondary)]">{f.error_message}</span>
                    </div>
                  )),
                )
              )}
            </CardContent>
          </Card>
        </section>
      )}

      {/* Historical Benchmark Runs */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-[var(--text-primary)] tabular-nums">
          Historical Benchmark Runs ({runs.length})
        </h3>
        {runs.length === 0 ? (
          <EmptyState
            icon={Activity}
            title="No stored benchmark runs yet"
            description="Sign in and execute a live benchmark run above to compare historical results from Supabase."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Run Name</TableHead>
                <TableHead className="text-right">Cases</TableHead>
                <TableHead className="text-right">P@5</TableHead>
                <TableHead className="text-right">Reduction</TableHead>
                <TableHead>Recorded</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {runs.map((r) => (
                <TableRow key={r.id} className="content-auto-row">
                  <TableCell className="font-medium text-[var(--text-primary)]">
                    {r.benchmark_name}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">
                    {r.total_results}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">
                    {pct(r.metrics.automatic?.mean_precision_at_5)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">
                    {pctRaw(r.metrics.automatic?.mean_content_reduction_pct)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap font-mono text-xs tabular-nums">
                    {formatTimestamp(r.created_at)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button size="sm" variant="ghost" onClick={() => void handleSelectRun(r.id)}>
                      Inspect
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      {/* Reproducible 20-Query Dataset Catalog */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-[var(--text-primary)] tabular-nums">
          Reproducible Dataset Catalog ({dataset?.total_queries ?? 0} Queries)
        </h3>
        {loadingDataset ? (
          <SkeletonCard />
        ) : dataset ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>Query &amp; Expected Section</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Freshness</TableHead>
                <TableHead>Slice Type</TableHead>
                <TableHead>Ground Truth Sources</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {dataset.queries.map((q) => (
                <TableRow key={q.id} className="content-auto-row">
                  <TableCell className="whitespace-nowrap font-mono text-xs text-[var(--accent)]">
                    {q.id}
                  </TableCell>
                  <TableCell className="max-w-sm">
                    <p className="font-medium text-[var(--text-primary)]">{q.query}</p>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      Target: {q.expected_relevant_section}
                    </p>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-[var(--text-secondary)]">
                    {q.role}
                  </TableCell>
                  <TableCell className="whitespace-nowrap font-mono text-xs tabular-nums">
                    {q.freshness}
                  </TableCell>
                  <TableCell className="whitespace-nowrap font-mono text-xs text-[var(--accent)]">
                    {q.expected_slice_type ?? "any"}
                  </TableCell>
                  <TableCell className="max-w-xs font-mono text-[11px] text-[var(--text-muted)]">
                    {q.expected_relevant_sources.join(", ")}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : null}
      </section>

      {/* Human Judgment Modal */}
      <Modal
        open={Boolean(reviewCase)}
        onClose={() => setReviewCase(null)}
        title={`Human Judgment · ${reviewCase?.query_id ?? ""}`}
        description="Stored strictly separately from automatic metrics."
        footer={
          <>
            <Button variant="ghost" onClick={() => setReviewCase(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={savingJudge}
              onClick={() => void handleSaveJudgment()}
            >
              Save Judgment
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-[13px] font-medium text-[var(--text-primary)]">{reviewCase?.query}</p>
          <Select
            label="Relevance Label"
            value={judgeLabel}
            onChange={(e) => setJudgeLabel(e.target.value as JudgmentLabel)}
            options={[
              { value: "relevant", label: "Relevant" },
              { value: "partially_relevant", label: "Partially Relevant" },
              { value: "not_relevant", label: "Not Relevant" },
            ]}
          />
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={judgeAccurate}
              onChange={(e) => setJudgeAccurate(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent)]"
            />
            Retrieved evidence accurately answers the expected criteria
          </label>
          <Input
            label="Reviewer Notes (optional)"
            value={judgeNotes}
            onChange={(e) => setJudgeNotes(e.target.value)}
            placeholder="Observed missing units, stale date, or clean table match..."
          />
        </div>
      </Modal>
    </div>
  );
}
