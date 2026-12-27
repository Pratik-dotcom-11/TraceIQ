"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  ExternalLink,
  Layers,
  Search,
} from "lucide-react";
import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { useAuth } from "@/components/providers/AuthProvider";
import { useHistory } from "@/components/providers/HistoryProvider";
import {
  Button,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Input,
  Select,
  SkeletonCard,
} from "@/components/ui";
import { ApiClientError, findSources } from "@/lib/api";
import { formatLatency, formatTimestamp } from "@/lib/utils";
import type {
  FindFreshness,
  FindResponse,
  FindResultItem,
  FindRole,
} from "@/types/api";

const ROLE_OPTIONS = [
  { value: "research_agent", label: "Research Agent" },
  { value: "coding_agent", label: "Coding Agent" },
  { value: "business_agent", label: "Business Agent" },
  { value: "news_agent", label: "News Agent" },
  { value: "academic_agent", label: "Academic Agent" },
  { value: "general_agent", label: "General Agent" },
];

const FRESHNESS_OPTIONS = [
  { value: "all", label: "Any time" },
  { value: "24h", label: "Past 24 hours" },
  { value: "7d", label: "Past 7 days" },
  { value: "30d", label: "Past 30 days" },
  { value: "90d", label: "Past 90 days" },
  { value: "1y", label: "Past year" },
];

function scoreTone(score: number): string {
  if (score >= 0.75) return "text-[var(--success)]";
  if (score >= 0.45) return "text-[var(--accent)]";
  return "text-[var(--warning)]";
}

function ScoreMeter({ label, value }: { label: string; value: number }) {
  const pct = Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs tabular-nums">
        <span className="text-[var(--text-secondary)]">{label}</span>
        <span className="font-mono text-[11px] font-medium text-[var(--text-primary)]">{pct}%</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
        <div
          className="h-full rounded-full bg-[var(--accent)] transition-[transform] duration-300 origin-left"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function ResultCard({
  item,
  rank,
  searchQuery,
}: {
  item: FindResultItem;
  rank: number;
  searchQuery: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const inspectHref = `/inspect?${new URLSearchParams({
    url: item.url,
    query: searchQuery,
  }).toString()}`;

  return (
    <Card className="hover:border-[var(--border-strong)]">
      <CardHeader className="gap-2 pb-3">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--text-muted)] tabular-nums">
          <span className="font-mono text-[11px] font-medium text-[var(--accent)]">
            #{String(rank).padStart(2, "0")}
          </span>
          <span aria-hidden="true">·</span>
          <span>{item.source_type}</span>
          <span aria-hidden="true">·</span>
          <span className={`font-medium ${scoreTone(item.trust_score)}`}>
            Trust {(item.trust_score * 100).toFixed(0)}%
          </span>
          <span aria-hidden="true">·</span>
          <span className={`font-medium ${scoreTone(item.relevance_score)}`}>
            Relevance {(item.relevance_score * 100).toFixed(0)}%
          </span>
        </div>

        <CardTitle className="mt-1 text-base leading-snug">{item.title}</CardTitle>

        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex max-w-full items-center gap-1.5 truncate font-mono text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--accent)]"
        >
          <span className="truncate">{item.url}</span>
          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
        </a>
      </CardHeader>

      <CardContent className="space-y-4 pt-0">
        <div className="border-t border-[var(--border-subtle)] pt-3">
          <p className="text-xs font-medium text-[var(--text-muted)]">Why it fits</p>
          <p className="mt-1 text-[13px] leading-relaxed text-[var(--text-secondary)]">
            {item.why_it_fits}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            {item.publication_date ? formatTimestamp(item.publication_date) : "Date unavailable"}
          </span>
          <span aria-hidden="true">·</span>
          <span
            className={
              item.date_status === "verified"
                ? "text-[var(--success)]"
                : "text-[var(--text-muted)]"
            }
          >
            Date {item.date_status}
          </span>
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="ml-auto inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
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
          <div className="grid gap-4 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-3">
            <ScoreMeter
              label="Semantic Relevance"
              value={item.score_breakdown.semantic_relevance}
            />
            <ScoreMeter
              label="Query Coverage"
              value={item.score_breakdown.query_coverage}
            />
            <ScoreMeter
              label="Source Quality"
              value={item.score_breakdown.source_quality}
            />
            <ScoreMeter label="Freshness" value={item.score_breakdown.freshness} />
            <ScoreMeter
              label="Date Verification"
              value={item.score_breakdown.date_verification}
            />
            <ScoreMeter
              label="Composite Score"
              value={item.score_breakdown.composite_score}
            />
          </div>
        )}
      </CardContent>

      <CardFooter>
        <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
          Composite {(item.score_breakdown.composite_score * 100).toFixed(1)}%
        </span>
        <Link href={inspectHref}>
          <Button variant="primary" size="sm">
            <Layers className="h-3.5 w-3.5" />
            Inspect Page
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </Link>
      </CardFooter>
    </Card>
  );
}

function SearchPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { recordSearch } = useHistory();
  const { accessToken } = useAuth();

  const initialQuery = searchParams.get("q") ?? "";
  const initialRole = (searchParams.get("role") as FindRole) || "research_agent";
  const initialFreshness = (searchParams.get("freshness") as FindFreshness) || "all";
  const initialPage = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);

  const [query, setQuery] = useState(initialQuery);
  const [role, setRole] = useState<FindRole>(initialRole);
  const [freshness, setFreshness] = useState<FindFreshness>(initialFreshness);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [data, setData] = useState<FindResponse | null>(null);

  const executeSearch = useCallback(
    async (
      q: string,
      r: FindRole,
      f: FindFreshness,
      pageNum: number,
      syncUrl: boolean,
    ) => {
      const trimmed = q.trim();
      if (trimmed.length < 2) return;

      if (syncUrl) {
        const params = new URLSearchParams({
          q: trimmed,
          role: r,
          freshness: f,
          page: String(pageNum),
        });
        router.replace(`/search?${params.toString()}`, { scroll: false });
      }

      setLoading(true);
      setError(null);
      try {
        const response = await findSources(
          {
            query: trimmed,
            role: r,
            freshness: f,
            page: pageNum,
            page_size: 10,
            max_results: 15,
          },
          undefined,
          accessToken,
        );
        setData(response);
        recordSearch(response);
      } catch (err) {
        setData(null);
        if (err instanceof ApiClientError) {
          setError(err);
        } else {
          setError(
            new ApiClientError({
              code: "UNKNOWN_ERROR",
              status: 0,
              message: err instanceof Error ? err.message : "Search failed unexpectedly.",
            }),
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [accessToken, recordSearch, router],
  );

  // Auto-run search when arriving with ?q=... from Dashboard/History.
  useEffect(() => {
    if (initialQuery.trim().length >= 2) {
      setQuery(initialQuery);
      setRole(initialRole);
      setFreshness(initialFreshness);
      void executeSearch(initialQuery, initialRole, initialFreshness, initialPage, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery, initialRole, initialFreshness, initialPage]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void executeSearch(query, role, freshness, 1, true);
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
          <span className="font-medium text-[var(--accent)]">01. Find</span>
          <span aria-hidden="true">→</span>
          <Link href="/inspect" className="hover:text-[var(--text-primary)]">
            02. Inspect
          </Link>
          <span aria-hidden="true">→</span>
          <Link href="/open" className="hover:text-[var(--text-primary)]">
            03. Open
          </Link>
          <span aria-hidden="true">·</span>
          <code className="font-mono text-[11px]">POST /api/v1/find</code>
        </div>
        <h2 className="mt-2 font-[var(--font-display)] text-2xl font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
          Source Discovery &amp; Ranking
        </h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          All trust, relevance, freshness, and verification scores are returned verbatim by the
          FastAPI backend — never calculated client-side.
        </p>
      </div>

      {/* Search form */}
      <Card>
        <CardContent className="pt-5">
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Search Query"
              placeholder="e.g., AI enterprise adoption benchmark 2026 report"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              leftIcon={<Search className="h-4 w-4" />}
              hint="Minimum 2 characters. Press Enter or click Search to query live sources."
            />

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto] lg:items-end">
              <Select
                label="Agent Role"
                value={role}
                onChange={(e) => setRole(e.target.value as FindRole)}
                options={ROLE_OPTIONS}
              />
              <Select
                label="Freshness Window"
                value={freshness}
                onChange={(e) => setFreshness(e.target.value as FindFreshness)}
                options={FRESHNESS_OPTIONS}
              />
              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={loading}
                disabled={query.trim().length < 2}
              >
                {!loading && <Search className="h-4 w-4" />}
                Search
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Error state */}
      {error && (
        <ErrorState
          title={`Search failed (${error.code})`}
          message={error.message}
          requestId={error.requestId}
          onRetry={() => void executeSearch(query, role, freshness, initialPage, false)}
        />
      )}

      {/* Loading */}
      {loading && (
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      )}

      {/* Results */}
      {!loading && data && (
        <div className="space-y-4">
          {/* Summary bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3.5">
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium text-[var(--text-primary)]">
                {data.intent_summary}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)] tabular-nums">
                Normalized: &quot;{data.normalized_query}&quot; · {data.pagination.total_results}{" "}
                result(s)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums">
              <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                <Clock className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                {formatLatency(data.meta.execution_time_ms)}
              </span>
              {data.meta.cache_hit && (
                <span className="text-[var(--success)]">Cache hit</span>
              )}
              {data.meta.degraded_mode && (
                <span className="inline-flex items-center gap-1 text-[var(--warning)]">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  Degraded mode
                </span>
              )}
            </div>
          </div>

          {data.meta.degraded_mode && data.meta.degraded_reasons.length > 0 && (
            <div className="rounded-xl border border-[var(--warning)]/25 bg-[var(--warning-muted)] px-4 py-3 text-xs text-[var(--text-secondary)]">
              <span className="font-semibold text-[var(--warning)]">Degraded mode notice: </span>
              {data.meta.degraded_reasons.join(" · ")}
            </div>
          )}

          {data.results.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No matching sources returned"
              description="Try broadening your freshness window or adjusting your search terms."
            />
          ) : (
            <div className="space-y-4">
              {data.results.map((item, idx) => (
                <ResultCard
                  key={item.url}
                  item={item}
                  rank={(data.pagination.page - 1) * data.pagination.page_size + idx + 1}
                  searchQuery={data.query}
                />
              ))}
            </div>
          )}

          {/* Pagination */}
          {data.pagination.total_pages > 1 && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
              <Button
                variant="secondary"
                size="sm"
                disabled={!data.pagination.has_prev || loading}
                onClick={() =>
                  void executeSearch(query, role, freshness, data.pagination.page - 1, true)
                }
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>
              <span className="font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                Page {data.pagination.page} of {data.pagination.total_pages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={!data.pagination.has_next || loading}
                onClick={() =>
                  void executeSearch(query, role, freshness, data.pagination.page + 1, true)
                }
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Initial empty state */}
      {!loading && !data && !error && (
        <EmptyState
          icon={Search}
          title="Enter a query to search live sources"
          description="Results come directly from POST /api/v1/find using your backend's Gemini and Tavily configuration. No fake results are displayed."
        />
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <ProtectedRoute>
      <Suspense fallback={<SkeletonCard />}>
        <SearchPageInner />
      </Suspense>
    </ProtectedRoute>
  );
}
