"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Briefcase,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Code2,
  Compass,
  ExternalLink,
  Filter,
  Globe,
  History,
  Layers,
  Newspaper,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useHistory } from "@/components/providers/HistoryProvider";
import {
  DiscoveryOrbFallback,
  type OrbState,
} from "@/components/search/DiscoveryOrbCanvas";

const DiscoveryOrbCanvas = dynamic(
  () =>
    import("@/components/search/DiscoveryOrbCanvas").then(
      (mod) => mod.DiscoveryOrbCanvas,
    ),
  {
    ssr: false,
    loading: () => <DiscoveryOrbFallback />,
  },
);
import {
  AnimatedCounter,
  AnimatedGradientBorder,
  Button,
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
  DepthSurface,
  EmptyState,
  ErrorState,
  Input,
  ProgressBar,
  Select,
  SkeletonCard,
} from "@/components/ui";
import { DURATION, EASE_OUT_EXPO, SPRING_SNAPPY } from "@/components/ui/motion";
import { ApiClientError, findSources } from "@/lib/api";
import { formatLatency, formatTimestamp } from "@/lib/utils";
import type {
  FindFreshness,
  FindResponse,
  FindResultItem,
  FindRole,
} from "@/types/api";

const ROLE_ITEMS: Array<{
  value: FindRole;
  label: string;
  short: string;
  icon: typeof Compass;
}> = [
  { value: "research_agent", label: "Research Agent", short: "Deep synthesis", icon: Compass },
  { value: "coding_agent", label: "Coding Agent", short: "Docs & specs", icon: Code2 },
  { value: "business_agent", label: "Business Agent", short: "Market & orgs", icon: Briefcase },
  { value: "news_agent", label: "News Agent", short: "Recent coverage", icon: Newspaper },
  { value: "academic_agent", label: "Academic Agent", short: "Papers & studies", icon: BookOpen },
  { value: "general_agent", label: "General Agent", short: "Balanced web", icon: Globe },
];

const FRESHNESS_OPTIONS = [
  { value: "all", label: "Any time" },
  { value: "24h", label: "Past 24 hours" },
  { value: "7d", label: "Past 7 days" },
  { value: "30d", label: "Past 30 days" },
  { value: "90d", label: "Past 90 days" },
  { value: "1y", label: "Past year" },
];

const PAGE_SIZE_OPTIONS = [
  { value: "5", label: "5 per page" },
  { value: "10", label: "10 per page" },
  { value: "15", label: "15 per page" },
  { value: "20", label: "20 per page" },
];

const MAX_RESULTS_OPTIONS = [
  { value: "10", label: "10 candidates" },
  { value: "15", label: "15 candidates" },
  { value: "20", label: "20 candidates" },
];

const ORB_STATUS_META: Record<
  OrbState,
  { label: string; description: string; toneClass: string }
> = {
  idle: {
    label: "Idle",
    description: "Ready to dispatch live discovery to POST /api/v1/find.",
    toneClass: "text-[var(--text-secondary)]",
  },
  searching: {
    label: "Searching",
    description: "Awaiting live query normalization, candidate retrieval, and ranking.",
    toneClass: "text-[var(--accent-secondary)]",
  },
  analyzing: {
    label: "Analyzing",
    description: "Inspecting multi-axis scoring signals for the selected source.",
    toneClass: "text-[var(--accent-hover)]",
  },
  completed: {
    label: "Completed",
    description: "Ranked evidence candidates verified and ready to inspect.",
    toneClass: "text-[var(--success)]",
  },
  error: {
    label: "Error",
    description: "Discovery request did not complete. Review error details.",
    toneClass: "text-[var(--danger)]",
  },
};

function parseDomainList(raw: string): string[] {
  return raw
    .split(",")
    .map((part) =>
      part
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, "")
        .split("/")[0]
        .replace(/^www\./, ""),
    )
    .filter((d) => d.length > 0 && d.includes(".") && !d.includes(" "));
}

function scoreTone(score: number): string {
  if (score >= 0.75) return "text-[var(--success)]";
  if (score >= 0.45) return "text-[var(--accent-hover)]";
  return "text-[var(--warning)]";
}

const ScoreMeter = memo(function ScoreMeter({
  label,
  value,
}: {
  label: string;
  value: number;
}) {
  const pct = Math.max(0, Math.min(100, Math.round(value * 100)));
  return <ProgressBar label={label} statusText={`${pct}%`} value={pct} size="sm" />;
});

const ResultCard = memo(function ResultCard({
  item,
  rank,
  searchQuery,
  expanded,
  onToggleExpand,
}: {
  item: FindResultItem;
  rank: number;
  searchQuery: string;
  expanded: boolean;
  onToggleExpand: () => void;
}) {
  const prefersReduced = useReducedMotion();
  const inspectHref = `/inspect?${new URLSearchParams({
    url: item.url,
    query: searchQuery,
  }).toString()}`;

  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: prefersReduced ? 0 : DURATION.base,
        delay: prefersReduced ? 0 : Math.min(rank - 1, 6) * 0.04,
        ease: EASE_OUT_EXPO,
      }}
      className="content-auto"
    >
      <Card className="transition-[border-color,box-shadow] duration-200 hover:border-[var(--accent-border)]">
        <CardHeader className="gap-2 pb-3">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--text-muted)] tabular-nums">
            <span className="font-mono text-[11px] font-semibold text-[var(--accent-hover)]">
              #{String(rank).padStart(2, "0")}
            </span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">{item.source_type}</span>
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
            className="inline-flex max-w-full items-center gap-1.5 truncate font-mono text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--accent-secondary)]"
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
              onClick={onToggleExpand}
              aria-expanded={expanded}
              className="ml-auto inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              {expanded ? "Hide score breakdown" : "Score breakdown"}
              {expanded ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          <AnimatePresence initial={false}>
            {expanded && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: DURATION.fast, ease: EASE_OUT_EXPO }}
                className="overflow-hidden"
              >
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
              </motion.div>
            )}
          </AnimatePresence>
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
    </motion.div>
  );
});

export function DiscoveryWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { recordSearch, searches: historySearches } = useHistory();
  const { accessToken } = useAuth();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const prefersReduced = useReducedMotion();

  const initialQuery = searchParams.get("q") ?? "";
  const initialRole = (searchParams.get("role") as FindRole) || "research_agent";
  const initialFreshness = (searchParams.get("freshness") as FindFreshness) || "all";
  const initialPage = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);

  const [query, setQuery] = useState(initialQuery);
  const [role, setRole] = useState<FindRole>(initialRole);
  const [freshness, setFreshness] = useState<FindFreshness>(initialFreshness);
  const [pageSize, setPageSize] = useState<number>(10);
  const [maxResults, setMaxResults] = useState<number>(15);
  const [includeDomainsText, setIncludeDomainsText] = useState("");
  const [excludeDomainsText, setExcludeDomainsText] = useState("");

  const [loading, setLoading] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [data, setData] = useState<FindResponse | null>(null);
  const [expandedUrl, setExpandedUrl] = useState<string | null>(null);
  const [filtersOpenMobile, setFiltersOpenMobile] = useState(false);

  // Keyboard shortcut: press `/` outside inputs to focus discovery search bar
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA" &&
        document.activeElement?.tagName !== "SELECT"
      ) {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Real client-side elapsed request timer while request is in flight
  useEffect(() => {
    if (!loading) {
      setElapsedMs(0);
      return;
    }
    const started = performance.now();
    const timer = window.setInterval(() => {
      setElapsedMs(performance.now() - started);
    }, 100);
    return () => window.clearInterval(timer);
  }, [loading]);

  const executeSearch = useCallback(
    async (
      q: string,
      r: FindRole,
      f: FindFreshness,
      pageNum: number,
      syncUrl: boolean,
      options?: {
        pageSizeOverride?: number;
        maxResultsOverride?: number;
        includeDomains?: string[];
        excludeDomains?: string[];
      },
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

      const activePageSize = options?.pageSizeOverride ?? pageSize;
      const activeMaxResults = Math.max(
        activePageSize,
        options?.maxResultsOverride ?? maxResults,
      );
      const includeDomains = options?.includeDomains ?? parseDomainList(includeDomainsText);
      const excludeDomains = options?.excludeDomains ?? parseDomainList(excludeDomainsText);

      setLoading(true);
      setError(null);
      setExpandedUrl(null);
      try {
        const response = await findSources(
          {
            query: trimmed,
            role: r,
            freshness: f,
            page: pageNum,
            page_size: activePageSize,
            max_results: activeMaxResults,
            ...(includeDomains.length > 0 ? { include_domains: includeDomains } : {}),
            ...(excludeDomains.length > 0 ? { exclude_domains: excludeDomains } : {}),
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
    [
      accessToken,
      excludeDomainsText,
      includeDomainsText,
      maxResults,
      pageSize,
      recordSearch,
      router,
    ],
  );

  const lastAutoSearchRef = useRef<string | null>(null);

  // Auto-run search when arriving with ?q=... from Dashboard/History (deduped for StrictMode).
  useEffect(() => {
    const trimmed = initialQuery.trim();
    if (trimmed.length < 2) return;
    const key = `${trimmed}::${initialRole}::${initialFreshness}::${initialPage}`;
    if (lastAutoSearchRef.current === key) return;
    lastAutoSearchRef.current = key;
    setQuery(initialQuery);
    setRole(initialRole);
    setFreshness(initialFreshness);
    void executeSearch(initialQuery, initialRole, initialFreshness, initialPage, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery, initialRole, initialFreshness, initialPage]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void executeSearch(query, role, freshness, 1, true);
  }

  // Real Orb visual state driven directly by actual application state
  const orbState: OrbState = useMemo(() => {
    if (error) return "error";
    if (loading) return "searching";
    if (expandedUrl && data) return "analyzing";
    if (data) return "completed";
    return "idle";
  }, [error, loading, expandedUrl, data]);

  // Real insights calculated directly from returned FindResponse
  const insights = useMemo(() => {
    if (!data || data.results.length === 0) return null;
    const count = data.results.length;
    const avgTrust = data.results.reduce((acc, r) => acc + r.trust_score, 0) / count;
    const avgRelevance =
      data.results.reduce((acc, r) => acc + r.relevance_score, 0) / count;
    const verifiedDates = data.results.filter((r) => r.date_status === "verified").length;

    const sourceTypes = new Map<string, number>();
    for (const r of data.results) {
      sourceTypes.set(r.source_type, (sourceTypes.get(r.source_type) ?? 0) + 1);
    }

    return {
      avgTrust,
      avgRelevance,
      verifiedDates,
      totalReturned: count,
      sourceTypeSummary: Array.from(sourceTypes.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4),
      roleWeights: Object.entries(data.meta.role_weights ?? {}),
    };
  }, [data]);

  const recentSearches = historySearches.slice(0, 6);
  const orbMeta = ORB_STATUS_META[orbState];

  return (
    <div className="space-y-5">
      {/* Workspace Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
            <span className="font-medium text-[var(--accent-hover)]">01. Find</span>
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
          <h2 className="mt-1.5 font-[var(--font-display)] text-2xl font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
            AI Discovery Investigation Workspace
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Role-aware source discovery and multi-axis scoring returned verbatim by FastAPI.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => setFiltersOpenMobile((prev) => !prev)}
          aria-expanded={filtersOpenMobile}
          aria-controls="discovery-filters-panel"
          className="xl:hidden"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          {filtersOpenMobile ? "Hide Filters" : "Filters & History"}
        </Button>
      </div>

      {/* ==================================================================== */}
      {/* 3-PANEL INVESTIGATION GRID                                           */}
      {/* ==================================================================== */}
      <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_272px] xl:grid-cols-[248px_minmax(0,1fr)_292px]">
        {/* ------------------------------------------------------------------ */}
        {/* LEFT PANEL: Roles, Filters, Configuration, Search History          */}
        {/* ------------------------------------------------------------------ */}
        <aside
          id="discovery-filters-panel"
          aria-label="Investigation controls and history"
          className={`order-3 space-y-4 md:col-span-2 xl:col-span-1 xl:order-1 xl:block ${
            filtersOpenMobile ? "block" : "hidden"
          }`}
        >
          {/* Search Categories / Agent Roles */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm">Agent Role</CardTitle>
                <Compass className="h-3.5 w-3.5 text-[var(--accent-hover)]" aria-hidden="true" />
              </div>
            </CardHeader>
            <CardContent className="space-y-1 pt-0">
              {ROLE_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = role === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setRole(item.value)}
                    className={`relative flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
                      active
                        ? "text-[var(--text-primary)]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]/70 hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="search-active-role"
                        transition={prefersReduced ? { duration: 0 } : SPRING_SNAPPY}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-muted)]"
                      />
                    )}
                    <span className="relative z-10 flex min-w-0 items-center gap-2">
                      <Icon
                        className={`h-3.5 w-3.5 shrink-0 ${
                          active ? "text-[var(--accent-hover)]" : "text-[var(--text-muted)]"
                        }`}
                        aria-hidden="true"
                      />
                      <span className="truncate text-xs font-medium">{item.label}</span>
                    </span>
                    <span className="relative z-10 shrink-0 text-[10.5px] text-[var(--text-muted)]">
                      {item.short}
                    </span>
                  </button>
                );
              })}
            </CardContent>
          </Card>

          {/* Filters & Investigation Configuration */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm">Filters &amp; Scope</CardTitle>
                <Filter className="h-3.5 w-3.5 text-[var(--accent-secondary)]" aria-hidden="true" />
              </div>
            </CardHeader>
            <CardContent className="space-y-3.5 pt-0">
              <Select
                label="Freshness Window"
                value={freshness}
                onChange={(e) => setFreshness(e.target.value as FindFreshness)}
                options={FRESHNESS_OPTIONS}
              />

              <div className="grid grid-cols-2 gap-2.5">
                <Select
                  label="Per Page"
                  value={String(pageSize)}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  options={PAGE_SIZE_OPTIONS}
                />
                <Select
                  label="Candidates"
                  value={String(maxResults)}
                  onChange={(e) => setMaxResults(Number(e.target.value))}
                  options={MAX_RESULTS_OPTIONS}
                />
              </div>

              <Input
                label="Include Domains"
                placeholder="docs.python.org, arxiv.org"
                value={includeDomainsText}
                onChange={(e) => setIncludeDomainsText(e.target.value)}
                hint="Comma-separated hostnames."
              />

              <Input
                label="Exclude Domains"
                placeholder="medium.com"
                value={excludeDomainsText}
                onChange={(e) => setExcludeDomainsText(e.target.value)}
              />
            </CardContent>
          </Card>

          {/* Search History */}
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
              <CardTitle className="text-sm">Recent Searches</CardTitle>
              <Link
                href="/history"
                className="text-[11px] font-medium text-[var(--accent-hover)] hover:underline"
              >
                View all
              </Link>
            </CardHeader>
            <CardContent className="pt-0">
              {recentSearches.length === 0 ? (
                <p className="py-3 text-xs text-[var(--text-muted)]">
                  Executed queries appear here for instant replay.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                  {recentSearches.map((entry) => (
                    <li key={entry.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setQuery(entry.query);
                          setRole(entry.role);
                          setFreshness(entry.freshness);
                          void executeSearch(entry.query, entry.role, entry.freshness, 1, true);
                        }}
                        className="group flex w-full cursor-pointer flex-col gap-0.5 py-2.5 text-left transition-colors hover:text-[var(--accent-hover)]"
                      >
                        <span className="line-clamp-1 text-xs font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-hover)]">
                          {entry.query}
                        </span>
                        <span className="flex items-center gap-1.5 font-mono text-[10.5px] text-[var(--text-muted)] tabular-nums">
                          <span>{entry.resultCount} results</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatLatency(entry.executionTimeMs)}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </aside>

        {/* ------------------------------------------------------------------ */}
        {/* CENTER PANEL: Search Console, Execution State & Results            */}
        {/* ------------------------------------------------------------------ */}
        <section
          aria-label="Search workspace and results"
          className="order-1 min-w-0 space-y-5 xl:order-2"
        >
          {/* Intelligent Search Bar */}
          <AnimatedGradientBorder active={loading} className="shadow-[var(--shadow-card)]">
            <form
              onSubmit={handleSubmit}
              className="rounded-[15px] bg-[var(--bg-surface)] p-4 transition-shadow duration-200 focus-within:shadow-[var(--shadow-focus-accent)] sm:p-5"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--accent-hover)]"
                    aria-hidden="true"
                  />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Investigate benchmarks, technical docs, research, or market signals..."
                    aria-label="Investigation query"
                    className="h-11 w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-secondary)]/90 pl-10 pr-9 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                  {query.length > 0 && (
                    <button
                      type="button"
                      aria-label="Clear search query"
                      onClick={() => {
                        setQuery("");
                        searchInputRef.current?.focus();
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-md p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={loading}
                  disabled={query.trim().length < 2}
                  className="shrink-0"
                >
                  {!loading && <Search className="h-4 w-4" />}
                  Investigate
                </Button>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--text-muted)]">
                <span>
                  Active profile:{" "}
                  <strong className="font-medium text-[var(--text-secondary)]">
                    {ROLE_ITEMS.find((r) => r.value === role)?.label}
                  </strong>{" "}
                  ·{" "}
                  {FRESHNESS_OPTIONS.find((f) => f.value === freshness)?.label}
                </span>
                <span className="hidden font-mono text-[11px] sm:inline">
                  Press / to focus · Enter to run
                </span>
              </div>
            </form>
          </AnimatedGradientBorder>

          {/* Honest Live Execution Feedback (when request is in flight) */}
          {loading && (
            <div className="space-y-4">
              <div className="space-y-2.5 rounded-xl border border-[var(--accent-border)] bg-[var(--bg-surface)] px-4 py-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--accent-secondary)] border-t-transparent" />
                    <span className="text-xs font-medium text-[var(--text-primary)]">
                      Querying <code className="font-mono">POST /api/v1/find</code> for &ldquo;{query.trim()}&rdquo;
                    </span>
                  </div>
                  <span className="font-mono text-xs text-[var(--accent-secondary)] tabular-nums">
                    {(elapsedMs / 1000).toFixed(1)}s elapsed
                  </span>
                </div>
                <ProgressBar indeterminate size="xs" />
              </div>
              <SkeletonCard />
              <SkeletonCard />
            </div>
          )}

          {/* Error state */}
          {!loading && error && (
            <ErrorState
              title={`Search failed (${error.code})`}
              message={error.message}
              requestId={error.requestId}
              onRetry={() => void executeSearch(query, role, freshness, initialPage, false)}
            />
          )}

          {/* Results + Verified Backend Execution Timeline */}
          {!loading && data && (
            <div className="space-y-4">
              {/* Verified Backend Execution Summary */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:px-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium text-[var(--text-primary)]">
                      {data.intent_summary}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)] tabular-nums">
                      Normalized: &quot;{data.normalized_query}&quot; ·{" "}
                      {data.pagination.total_results} result(s)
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

                {/* Verified Backend Stage Trace (strictly from FindResponse.meta) */}
                <div className="mt-3.5 grid gap-2 border-t border-[var(--border-subtle)] pt-3 text-[11px] text-[var(--text-muted)] sm:grid-cols-4">
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--success)]" aria-hidden="true" />
                    <span className="truncate">Understood query</span>
                  </div>
                  <div className="flex items-center gap-1.5 tabular-nums">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--success)]" aria-hidden="true" />
                    <span className="truncate">
                      Gathered {data.meta.raw_candidates_count} candidates
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 tabular-nums">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--success)]" aria-hidden="true" />
                    <span className="truncate">
                      Analyzed {data.meta.deduplicated_count} sources
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 tabular-nums">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--success)]" aria-hidden="true" />
                    <span className="truncate">Generated {data.results.length} insights</span>
                  </div>
                </div>
              </div>

              {data.meta.degraded_mode && data.meta.degraded_reasons.length > 0 && (
                <div className="rounded-xl border border-[var(--warning)]/25 bg-[var(--warning-muted)] px-4 py-3 text-xs text-[var(--text-secondary)]">
                  <span className="font-semibold text-[var(--warning)]">
                    Degraded mode notice:{" "}
                  </span>
                  {data.meta.degraded_reasons.join(" · ")}
                </div>
              )}

              {data.results.length === 0 ? (
                <EmptyState
                  icon={Search}
                  title="No matching sources returned"
                  description="Try broadening your freshness window, removing domain exclusions, or adjusting your query."
                />
              ) : (
                <div className="space-y-4">
                  {data.results.map((item, idx) => (
                    <ResultCard
                      key={item.url}
                      item={item}
                      rank={(data.pagination.page - 1) * data.pagination.page_size + idx + 1}
                      searchQuery={data.query}
                      expanded={expandedUrl === item.url}
                      onToggleExpand={() =>
                        setExpandedUrl((prev) => (prev === item.url ? null : item.url))
                      }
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

          {/* Initial Empty State */}
          {!loading && !data && !error && (
            <EmptyState
              icon={Search}
              title="Enter a query to launch a live investigation"
              description="Queries execute directly against POST /api/v1/find using your backend Gemini & Tavily engines. Zero mock results are shown."
            />
          )}
        </section>

        {/* ------------------------------------------------------------------ */}
        {/* RIGHT PANEL: 3D AI Intelligence Orb & Real Analytical Insights     */}
        {/* ------------------------------------------------------------------ */}
        <aside
          aria-label="AI intelligence orb and discovery insights"
          className="order-2 space-y-4 xl:order-3"
        >
          {/* 3D AI Intelligence Orb Card */}
          <DepthSurface maxTilt={1.5}>
            <AnimatedGradientBorder
              active={orbState === "searching" || orbState === "analyzing"}
              className="shadow-[var(--shadow-card)]"
            >
              <div className="overflow-hidden rounded-[15px] bg-[var(--bg-surface)]">
                <div className="relative h-52 w-full bg-[radial-gradient(circle_at_50%_45%,rgba(139,92,246,0.14),rgba(6,182,212,0.06)_50%,#080B14_92%)]">
                  <DiscoveryOrbCanvas state={orbState} />
                </div>

                <div className="border-t border-[var(--border-subtle)] px-4 py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--text-muted)]">
                      Intelligence Core
                    </span>
                    <span className={`font-mono text-xs font-semibold ${orbMeta.toneClass}`}>
                      {orbMeta.label}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {orbMeta.description}
                  </p>
                </div>
              </div>
            </AnimatedGradientBorder>
          </DepthSurface>

          {/* Real Insights / Error / Idle Guidance */}
          {error ? (
            <Card className="border-[var(--danger)]/35">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-[var(--danger)]">
                  Execution Interrupted
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 pt-0 text-xs text-[var(--text-secondary)]">
                <p>{error.message}</p>
                {error.requestId && (
                  <p className="font-mono text-[11px] text-[var(--text-muted)]">
                    Request ID: {error.requestId}
                  </p>
                )}
              </CardContent>
            </Card>
          ) : data && insights ? (
            <>
              {/* Confidence & Score Summary */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm">Confidence &amp; Yield</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 pt-0">
                  <div className="grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] pt-3">
                    <div>
                      <p className="text-[11px] text-[var(--text-muted)]">Mean Trust</p>
                      <p
                        className={`mt-0.5 font-mono text-lg font-semibold tabular-nums ${scoreTone(insights.avgTrust)}`}
                      >
                        <AnimatedCounter
                          value={Math.round(insights.avgTrust * 100)}
                          suffix="%"
                        />
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[var(--text-muted)]">Mean Relevance</p>
                      <p
                        className={`mt-0.5 font-mono text-lg font-semibold tabular-nums ${scoreTone(insights.avgRelevance)}`}
                      >
                        <AnimatedCounter
                          value={Math.round(insights.avgRelevance * 100)}
                          suffix="%"
                        />
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5 text-xs">
                    <span className="text-[var(--text-muted)]">Verified dates</span>
                    <span className="font-mono font-medium text-[var(--text-primary)] tabular-nums">
                      <AnimatedCounter value={insights.verifiedDates} /> / {insights.totalReturned}
                    </span>
                  </div>

                  {insights.sourceTypeSummary.length > 0 && (
                    <div className="border-t border-[var(--border-subtle)] pt-2.5">
                      <p className="text-[11px] text-[var(--text-muted)]">Source composition</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--text-secondary)] tabular-nums">
                        {insights.sourceTypeSummary.map(([type, count], idx) => (
                          <span key={type} className="capitalize">
                            {idx > 0 && <span className="mr-2.5 text-[var(--text-muted)]">·</span>}
                            {type} ({count})
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Backend Queries Executed & Role Weights */}
              {(data.meta.queries_executed.length > 0 || insights.roleWeights.length > 0) && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm">Query Synthesis &amp; Weights</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3.5 pt-0">
                    {data.meta.queries_executed.length > 0 && (
                      <div className="border-t border-[var(--border-subtle)] pt-3">
                        <p className="text-[11px] text-[var(--text-muted)]">
                          Executed sub-queries
                        </p>
                        <ul className="mt-1.5 space-y-1.5">
                          {data.meta.queries_executed.map((subQuery, idx) => (
                            <li
                              key={`${subQuery}-${idx}`}
                              className="font-mono text-[11px] leading-snug text-[var(--text-secondary)]"
                            >
                              {idx + 1}. {subQuery}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {insights.roleWeights.length > 0 && (
                      <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                        <p className="text-[11px] text-[var(--text-muted)]">
                          Active ranking weights
                        </p>
                        {insights.roleWeights.map(([key, weight]) => (
                          <div
                            key={key}
                            className="flex items-center justify-between text-xs tabular-nums"
                          >
                            <span className="capitalize text-[var(--text-secondary)]">
                              {key.replace(/_/g, " ")}
                            </span>
                            <span className="font-mono text-[11px] text-[var(--text-primary)]">
                              {(weight * 100).toFixed(0)}%
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Quick Inspect Related Discoveries */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm">Next Step: Inspect</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                  {data.results.slice(0, 3).map((item, idx) => (
                    <Link
                      key={item.url}
                      href={`/inspect?${new URLSearchParams({
                        url: item.url,
                        query: data.query,
                      }).toString()}`}
                      className="group flex items-start justify-between gap-2 rounded-lg px-2 py-1.5 -mx-2 transition-colors hover:bg-[var(--bg-surface-hover)]/70"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-hover)]">
                          #{idx + 1} {item.title}
                        </p>
                        <p className="truncate font-mono text-[10.5px] text-[var(--text-muted)]">
                          {item.source_type} · Trust {(item.trust_score * 100).toFixed(0)}%
                        </p>
                      </div>
                      <ArrowRight
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] group-hover:text-[var(--text-primary)]"
                        aria-hidden="true"
                      />
                    </Link>
                  ))}
                </CardContent>
              </Card>
            </>
          ) : (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Investigation Telemetry</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-secondary)]">
                <p>
                  {loading
                    ? "Gathering sources and evaluating trust, query coverage, and date verification scores."
                    : "Run an investigation query to inspect normalized intent, executed sub-queries, role weights, and per-source confidence metrics."}
                </p>
                <div className="flex items-center gap-2 pt-1 font-mono text-[11px] text-[var(--text-muted)]">
                  <History className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>6 scoring dimensions per result</span>
                </div>
              </CardContent>
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}
