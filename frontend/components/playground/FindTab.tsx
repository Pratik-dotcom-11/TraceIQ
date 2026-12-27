"use client";

import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  Eraser,
  ExternalLink,
  Layers,
  Play,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { ErrorExplanationCard } from "@/components/playground/ErrorExplanationCard";
import { JsonCodeBlock } from "@/components/playground/JsonCodeBlock";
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
  Select,
  SkeletonCard,
} from "@/components/ui";
import { ApiClientError, findSources } from "@/lib/api";
import {
  buildCurlSnippet,
  FIND_EXAMPLES,
  FRESHNESS_OPTIONS,
  ROLE_OPTIONS,
} from "@/lib/playground";
import { formatLatency, formatTimestamp } from "@/lib/utils";
import type {
  FindFreshness,
  FindRequest,
  FindResponse,
  FindResultItem,
  FindRole,
} from "@/types/api";

interface FindTabProps {
  accessToken: string | null;
  onSendToInspect: (url: string, query: string) => void;
}

function scoreVariant(score: number) {
  if (score >= 0.75) return "success" as const;
  if (score >= 0.45) return "accent" as const;
  return "warning" as const;
}

function ScoreMeter({ label, value }: { label: string; value: number }) {
  const pct = Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between font-mono text-[10px] tabular-nums">
        <span className="text-[var(--text-muted)]">{label}</span>
        <span className="text-[var(--text-primary)]">{pct}%</span>
      </div>
      <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
        <div
          className="h-full rounded-full bg-[var(--accent)]"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function RankedResultCard({
  item,
  rank,
  query,
  onSendToInspect,
}: {
  item: FindResultItem;
  rank: number;
  query: string;
  onSendToInspect: (url: string, query: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <Card className="hover:border-[var(--border-strong)]">
      <CardHeader className="gap-2 pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              <span className="font-semibold text-[var(--accent)]">#{rank}</span>
              <span aria-hidden="true" className="text-[var(--border-strong)]">·</span>
              <span className="text-[var(--text-secondary)]">{item.source_type}</span>
              <span aria-hidden="true" className="text-[var(--border-strong)]">·</span>
              <span
                className={
                  scoreVariant(item.trust_score) === "success"
                    ? "inline-flex items-center gap-1 text-[var(--success)]"
                    : scoreVariant(item.trust_score) === "accent"
                      ? "inline-flex items-center gap-1 text-[var(--accent)]"
                      : "inline-flex items-center gap-1 text-[var(--warning)]"
                }
              >
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                Trust {(item.trust_score * 100).toFixed(0)}%
              </span>
              <span aria-hidden="true" className="text-[var(--border-strong)]">·</span>
              <span
                className={
                  scoreVariant(item.relevance_score) === "success"
                    ? "text-[var(--success)]"
                    : scoreVariant(item.relevance_score) === "accent"
                      ? "text-[var(--accent)]"
                      : "text-[var(--warning)]"
                }
              >
                Relevance {(item.relevance_score * 100).toFixed(0)}%
              </span>
            </div>
            <CardTitle className="mt-2 font-[var(--font-display)] text-sm sm:text-base leading-snug">
              {item.title}
            </CardTitle>
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-flex max-w-full items-center gap-1 truncate font-mono text-[11px] text-[var(--text-muted)] hover:text-[var(--accent)]"
            >
              <span className="truncate">{item.url}</span>
              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
            </a>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => onSendToInspect(item.url, query)}
          >
            <Layers className="h-3.5 w-3.5 text-[var(--accent)]" />
            Send to INSPECT
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 pt-0">
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 p-3">
          <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
            Why it fits
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
            {item.why_it_fits}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-[11px] tabular-nums text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            {item.publication_date ? formatTimestamp(item.publication_date) : "Date unavailable"}
          </span>
          <span aria-hidden="true" className="text-[var(--border-strong)]">·</span>
          <span
            className={
              item.date_status === "verified"
                ? "font-mono text-[10px] text-[var(--success)]"
                : "font-mono text-[10px] text-[var(--text-muted)]"
            }
          >
            date: {item.date_status}
          </span>
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="ml-auto inline-flex cursor-pointer items-center gap-1 font-mono text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            Score breakdown
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {expanded && (
          <div className="grid gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-3 sm:grid-cols-3">
            <ScoreMeter label="Semantic relevance" value={item.score_breakdown.semantic_relevance} />
            <ScoreMeter label="Query coverage" value={item.score_breakdown.query_coverage} />
            <ScoreMeter label="Source quality" value={item.score_breakdown.source_quality} />
            <ScoreMeter label="Freshness" value={item.score_breakdown.freshness} />
            <ScoreMeter label="Date verification" value={item.score_breakdown.date_verification} />
            <ScoreMeter label="Composite" value={item.score_breakdown.composite_score} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function FindTab({ accessToken, onSendToInspect }: FindTabProps) {
  const [query, setQuery] = useState(FIND_EXAMPLES[0].payload.query);
  const [role, setRole] = useState<FindRole>(FIND_EXAMPLES[0].payload.role);
  const [freshness, setFreshness] = useState<FindFreshness>(FIND_EXAMPLES[0].payload.freshness);
  const [maxResults, setMaxResults] = useState<number>(8);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [loading, setLoading] = useState(false);
  const [clientMs, setClientMs] = useState<number | null>(null);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [response, setResponse] = useState<FindResponse | null>(null);

  const requestPayload: FindRequest = {
    query: query.trim(),
    role,
    freshness,
    ...(showAdvanced ? { max_results: maxResults, page: 1, page_size: maxResults } : {}),
  };

  async function executeFind(payloadToRun: FindRequest = requestPayload) {
    const started = performance.now();
    setLoading(true);
    setError(null);
    try {
      const data = await findSources(payloadToRun, undefined, accessToken);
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
            message: err instanceof Error ? err.message : "FIND request failed.",
          }),
        );
      }
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void executeFind();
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
        <div className="flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Example FIND Requests
          </span>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-3">
          {FIND_EXAMPLES.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setQuery(preset.payload.query);
                setRole(preset.payload.role);
                setFreshness(preset.payload.freshness);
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
                  Configure parameters for <code className="font-mono">POST /api/v1/find</code>
                </CardDescription>
              </div>
              <Badge variant="accent">FIND</Badge>
            </div>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <Input
                label="Query"
                placeholder="e.g. Model Context Protocol specification and tool schema"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                hint="Minimum 2 characters. Sent directly to the FIND discovery pipeline."
              />

              <div className="grid gap-3 sm:grid-cols-2">
                <Select
                  label="Role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as FindRole)}
                  options={ROLE_OPTIONS}
                />
                <Select
                  label="Freshness"
                  value={freshness}
                  onChange={(e) => setFreshness(e.target.value as FindFreshness)}
                  options={FRESHNESS_OPTIONS}
                />
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setShowAdvanced((prev) => !prev)}
                  className="inline-flex cursor-pointer items-center gap-1 font-mono text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  {showAdvanced ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                  Optional limits (max_results)
                </button>

                {showAdvanced && (
                  <div className="mt-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3">
                    <Input
                      type="number"
                      min={1}
                      max={20}
                      label="Max Results (1–20)"
                      value={String(maxResults)}
                      onChange={(e) => {
                        const parsed = Number(e.target.value);
                        if (!Number.isNaN(parsed)) {
                          setMaxResults(Math.max(1, Math.min(20, parsed)));
                        }
                      }}
                    />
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

                <Button
                  type="submit"
                  variant="primary"
                  loading={loading}
                >
                  {!loading && <Play className="h-3.5 w-3.5" />}
                  {loading ? "Executing FIND..." : "Execute FIND"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="lg:col-span-6">
          <JsonCodeBlock
            title="Request JSON"
            badge="POST /api/v1/find"
            data={requestPayload}
            copyLabel="Copy Request"
            curlSnippet={buildCurlSnippet("/api/v1/find", requestPayload)}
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
            <span>Calling POST /api/v1/find on backend...</span>
          </div>
          <SkeletonCard />
          <SkeletonCard />
        </div>
      )}

      {/* Error explanation */}
      {!loading && error && (
        <ErrorExplanationCard error={error} onRetry={() => void executeFind()} />
      )}

      {/* Empty prompt state before first run */}
      {!loading && !error && !response && (
        <EmptyState
          icon={Play}
          title="Ready to execute FIND"
          description="Pick an example preset or enter a query, role, and freshness window above, then click Execute FIND to inspect ranked sources and response JSON."
        />
      )}

      {/* Live Response */}
      {!loading && response && (
        <div className="space-y-5">
          {/* Execution summary */}
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3.5">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                <Badge variant="success" dot>
                  HTTP 200 OK
                </Badge>
                <span className="text-[var(--text-primary)]">
                  {response.results.length} ranked{" "}
                  {response.results.length === 1 ? "result" : "results"}
                </span>
                <span aria-hidden="true" className="text-[var(--border-strong)]">·</span>
                <span>role: {response.role}</span>
                <span aria-hidden="true" className="text-[var(--border-strong)]">·</span>
                <span>freshness: {response.freshness}</span>
                {response.meta.cache_hit && (
                  <>
                    <span aria-hidden="true" className="text-[var(--border-strong)]">·</span>
                    <span className="text-[var(--accent)]">cache_hit</span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
                  <Clock className="h-3.5 w-3.5 text-[var(--accent)]" />
                  Server {formatLatency(response.meta.execution_time_ms)}
                </span>
                {clientMs !== null && (
                  <span>Round-trip {formatLatency(clientMs)}</span>
                )}
                <span className="hidden sm:inline">req {response.request_id}</span>
              </div>
            </CardContent>
          </Card>

          {response.meta.degraded_mode && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[var(--warning)]/30 bg-[var(--warning-muted)] px-4 py-3 text-xs text-[var(--text-primary)]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" />
              <div>
                <p className="font-medium">Degraded mode active</p>
                <p className="mt-0.5 text-[var(--text-secondary)]">
                  {response.meta.degraded_reasons.join(" · ") ||
                    "Fallback ranking used for part of this request."}
                </p>
              </div>
            </div>
          )}

          {/* Ranked Results + Raw Response JSON */}
          <div className="grid gap-5 xl:grid-cols-12">
            <div className="space-y-3 xl:col-span-7">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Ranked Results ({response.results.length})
                </h3>
                <span className="font-mono text-[11px] text-[var(--text-muted)]">
                  Intent: {response.intent_summary}
                </span>
              </div>

              {response.results.length === 0 ? (
                <EmptyState
                  icon={Search}
                  title="Zero sources returned"
                  description="Try broadening the freshness window or adjusting the query."
                />
              ) : (
                <div className="space-y-3">
                  {response.results.map((item, idx) => (
                    <RankedResultCard
                      key={item.url}
                      item={item}
                      rank={idx + 1}
                      query={response.query}
                      onSendToInspect={onSendToInspect}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="xl:col-span-5">
              <JsonCodeBlock
                title="Response JSON"
                badge="200 OK"
                data={response}
                copyLabel="Copy Response"
                maxHeightClass="max-h-[680px]"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
