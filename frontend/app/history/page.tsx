"use client";

import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import {
  ArrowRight,
  Copy,
  History,
  Layers,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { useAuth } from "@/components/providers/AuthProvider";
import { useHistory } from "@/components/providers/HistoryProvider";
import { useToast } from "@/components/providers/ToastProvider";
import {
  Button,
  EmptyState,
  ErrorState,
  FadeIn,
  Input,
  Modal,
  ScrollReveal,
  SkeletonTable,
  SPRING_SNAPPY,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui";
import {
  ApiClientError,
  deleteMySearch,
  listMyRetrievals,
  listMySearches,
} from "@/lib/api";
import { formatLatency, formatTimestamp } from "@/lib/utils";
import type { RetrievalHistoryItem, SearchHistoryItem } from "@/types/api";

export default function HistoryPage() {
  const { user, accessToken } = useAuth();
  const { searches: localSearches, evidences: localEvidences, clearHistory } = useHistory();
  const { toast } = useToast();
  const prefersReduced = useReducedMotion();

  const [tab, setTab] = useState<"all" | "searches" | "evidence">("all");
  const [filterText, setFilterText] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  const [remoteSearches, setRemoteSearches] = useState<SearchHistoryItem[]>([]);
  const [remoteRetrievals, setRemoteRetrievals] = useState<RetrievalHistoryItem[]>([]);
  const [remoteLoading, setRemoteLoading] = useState(false);
  const [remoteError, setRemoteError] = useState<ApiClientError | null>(null);

  const loadInFlightRef = useRef(false);

  const loadRemote = useCallback(async () => {
    if (!accessToken || loadInFlightRef.current) return;
    loadInFlightRef.current = true;
    setRemoteLoading(true);
    setRemoteError(null);
    try {
      const [sResp, rResp] = await Promise.all([
        listMySearches(accessToken, 50),
        listMyRetrievals(accessToken, 50),
      ]);
      setRemoteSearches(sResp.items);
      setRemoteRetrievals(rResp.items);
    } catch (err) {
      setRemoteError(
        err instanceof ApiClientError
          ? err
          : new ApiClientError({
              code: "HISTORY_ERROR",
              status: 0,
              message: err instanceof Error ? err.message : "Unable to load history.",
            }),
      );
    } finally {
      loadInFlightRef.current = false;
      setRemoteLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    if (user && accessToken) {
      void loadRemote();
    }
  }, [user, accessToken, loadRemote]);

  async function handleDeleteRemoteSearch(id: string) {
    if (!accessToken) return;
    try {
      await deleteMySearch(accessToken, id);
      setRemoteSearches((prev) => prev.filter((item) => item.id !== id));
      toast({ variant: "success", title: "Search deleted" });
    } catch (err) {
      toast({
        variant: "error",
        title: "Delete failed",
        description: err instanceof Error ? err.message : "Could not delete search.",
      });
    }
  }

  async function copyPayload(payload: unknown, label: string) {
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      toast({ variant: "success", title: "Copied JSON", description: label });
    } catch {
      toast({ variant: "error", title: "Clipboard unavailable" });
    }
  }

  const term = filterText.trim().toLowerCase();
  const useRemote = Boolean(user && accessToken);

  const searchesToRender = useRemote
    ? remoteSearches.filter(
        (s) =>
          !term ||
          s.query.toLowerCase().includes(term) ||
          s.role.toLowerCase().includes(term),
      )
    : localSearches
        .filter(
          (s) =>
            !term ||
            s.query.toLowerCase().includes(term) ||
            s.role.toLowerCase().includes(term),
        )
        .map((s) => ({
          id: s.id,
          query: s.query,
          role: s.role,
          freshness: s.freshness,
          status: s.degradedMode ? "degraded" : "completed",
          execution_time_ms: Math.round(s.executionTimeMs),
          created_at: s.timestamp,
        }));

  const retrievalsToRender = useRemote
    ? remoteRetrievals.filter(
        (r) =>
          !term ||
          (r.url ?? "").toLowerCase().includes(term) ||
          (r.slice_id ?? "").toLowerCase().includes(term),
      )
    : localEvidences
        .filter(
          (e) =>
            !term ||
            e.title.toLowerCase().includes(term) ||
            e.url.toLowerCase().includes(term) ||
            (e.sliceId ?? "").toLowerCase().includes(term),
        )
        .map((e) => ({
          id: e.id,
          operation: e.operation,
          url: e.url,
          slice_id: e.sliceId ?? null,
          status: e.dataStatus ?? "success",
          execution_time_ms: Math.round(e.executionTimeMs),
          created_at: e.timestamp,
          snapshot_valid: true,
          snapshot_id: e.snapshotId,
          content_hash: e.contentHash,
          snapshot_expires_at: null,
          localPayload: e.payload,
        }));

  return (
    <ProtectedRoute>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className={`text-xs font-medium ${useRemote ? "text-[var(--success)]" : "text-[var(--text-muted)]"}`}>
              {useRemote ? "Synced with Supabase (RLS)" : "Local session log"}
            </p>
            <h2 className="mt-1.5 font-[var(--font-display)] text-2xl font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
              Search &amp; Evidence History
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              {useRemote
                ? "Showing only your verified account history. Valid snapshots can be reopened directly."
                : "Sign in with Supabase Auth to sync private history across devices."}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {useRemote && (
              <Button variant="secondary" size="sm" onClick={() => void loadRemote()} loading={remoteLoading}>
                {!remoteLoading && <RefreshCw className="h-3.5 w-3.5" />}
                Refresh
              </Button>
            )}
            {!useRemote && (localSearches.length > 0 || localEvidences.length > 0) && (
              <Button variant="danger" size="sm" onClick={() => setConfirmClear(true)}>
                <Trash2 className="h-3.5 w-3.5" />
                Clear Local Log
              </Button>
            )}
          </div>
        </div>

        {remoteError && (
          <ErrorState
            title={`Failed to load account history (${remoteError.code})`}
            message={remoteError.message}
            requestId={remoteError.requestId}
            onRetry={() => void loadRemote()}
          />
        )}

        <FadeIn>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1">
              {([
                { id: "all", label: `All (${searchesToRender.length + retrievalsToRender.length})` },
                { id: "searches", label: `Searches (${searchesToRender.length})` },
                { id: "evidence", label: `Retrieved (${retrievalsToRender.length})` },
              ] as const).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`relative cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
                    tab === item.id
                      ? "text-[var(--text-primary)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {tab === item.id && (
                    <motion.span
                      layoutId="history-tab"
                      transition={prefersReduced ? { duration: 0 } : SPRING_SNAPPY}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-md bg-[var(--bg-surface)] shadow-[var(--shadow-card)]"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </button>
              ))}
            </div>

            <div className="w-full sm:w-72">
              <Input
                placeholder="Filter by query, URL, or slice_id..."
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                leftIcon={<Search className="h-3.5 w-3.5" />}
              />
            </div>
          </div>
        </FadeIn>

        {remoteLoading ? (
          <SkeletonTable rows={4} />
        ) : (
          <div className="space-y-8">
            {(tab === "all" || tab === "searches") && (
              <ScrollReveal>
                <section className="space-y-3">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                    Previous Searches ({searchesToRender.length})
                  </h3>

                {searchesToRender.length === 0 ? (
                  <EmptyState
                    icon={History}
                    title="No searches recorded"
                    description="Run a live query on the Search page to record it here."
                    action={
                      <Link href="/search">
                        <Button variant="secondary" size="sm">
                          Go to Search
                        </Button>
                      </Link>
                    }
                  />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Query</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Latency</TableHead>
                        <TableHead>Time</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {searchesToRender.map((entry) => (
                        <TableRow key={entry.id} className="content-auto-row">
                          <TableCell className="max-w-xs truncate font-medium text-[var(--text-primary)]">
                            {entry.query}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-[var(--text-secondary)]">
                            {entry.role}
                          </TableCell>
                          <TableCell>
                            <span
                              className={`text-xs font-medium capitalize ${
                                entry.status === "completed"
                                  ? "text-[var(--success)]"
                                  : "text-[var(--warning)]"
                              }`}
                            >
                              {entry.status}
                            </span>
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs tabular-nums">
                            {formatLatency(entry.execution_time_ms)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap font-mono text-xs tabular-nums">
                            {formatTimestamp(entry.created_at)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-right">
                            <div className="inline-flex items-center gap-1">
                              <Link
                                href={`/search?${new URLSearchParams({
                                  q: entry.query,
                                  role: entry.role === "researcher" ? "research_agent" : entry.role,
                                  freshness: entry.freshness === "any" ? "all" : entry.freshness,
                                }).toString()}`}
                              >
                                <Button variant="ghost" size="sm">
                                  Re-run
                                  <ArrowRight className="h-3.5 w-3.5" />
                                </Button>
                              </Link>
                              {useRemote && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  aria-label="Delete search"
                                  onClick={() => void handleDeleteRemoteSearch(entry.id)}
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-[var(--danger)]" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </section>
              </ScrollReveal>
            )}

            {(tab === "all" || tab === "evidence") && (
              <ScrollReveal delay={0.04}>
                <section className="space-y-3">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                    Inspected Sources &amp; Evidence ({retrievalsToRender.length})
                  </h3>

                {retrievalsToRender.length === 0 ? (
                  <EmptyState
                    icon={Layers}
                    title="No retrieved sources yet"
                    description="Inspect a webpage or open a slice to save it here for instant replay."
                    action={
                      <Link href="/inspect">
                        <Button variant="secondary" size="sm">
                          Go to Inspect
                        </Button>
                      </Link>
                    }
                  />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Operation</TableHead>
                        <TableHead>URL / Slice</TableHead>
                        <TableHead>Snapshot</TableHead>
                        <TableHead className="text-right">Latency</TableHead>
                        <TableHead>Time</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {retrievalsToRender.map((item) => {
                        const url = item.url ?? "";
                        const localPayload =
                          "localPayload" in item ? item.localPayload : undefined;
                        const targetHref =
                          item.operation === "open" && item.slice_id && item.snapshot_valid
                            ? `/open?${new URLSearchParams({
                                url,
                                slice_id: item.slice_id,
                                ...(item.snapshot_id ? { snapshot_id: item.snapshot_id } : {}),
                                ...(item.content_hash
                                  ? { expected_content_hash: item.content_hash }
                                  : {}),
                              }).toString()}`
                            : `/inspect?url=${encodeURIComponent(url)}`;

                        return (
                          <TableRow key={item.id} className="content-auto-row">
                            <TableCell>
                              <span
                                className={`font-mono text-xs font-medium ${
                                  item.operation === "open"
                                    ? "text-[var(--accent)]"
                                    : "text-[var(--text-secondary)]"
                                }`}
                              >
                                {item.operation}
                              </span>
                            </TableCell>
                            <TableCell className="max-w-xs">
                              <p className="truncate font-mono text-xs text-[var(--text-primary)]">
                                {item.slice_id ? `${item.slice_id} · ` : ""}
                                {url || "—"}
                              </p>
                            </TableCell>
                            <TableCell>
                              <span
                                className={`text-xs font-medium capitalize ${
                                  item.snapshot_valid
                                    ? "text-[var(--success)]"
                                    : "text-[var(--warning)]"
                                }`}
                              >
                                {item.snapshot_valid ? "Valid" : "Expired"}
                              </span>
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs tabular-nums">
                              {formatLatency(item.execution_time_ms)}
                            </TableCell>
                            <TableCell className="whitespace-nowrap font-mono text-xs tabular-nums">
                              {formatTimestamp(item.created_at)}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-right">
                              <div className="inline-flex items-center gap-1">
                                {Boolean(localPayload) && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() =>
                                      void copyPayload(
                                        localPayload,
                                        `${item.slice_id ?? "slice"} JSON copied`,
                                      )
                                    }
                                  >
                                    <Copy className="h-3.5 w-3.5" />
                                  </Button>
                                )}
                                {url && (
                                  <Link href={targetHref}>
                                    <Button variant="ghost" size="sm">
                                      {item.snapshot_valid ? "Reopen" : "Re-inspect"}
                                      <ArrowRight className="h-3.5 w-3.5" />
                                    </Button>
                                  </Link>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </section>
              </ScrollReveal>
            )}
          </div>
        )}

        <Modal
          open={confirmClear}
          onClose={() => setConfirmClear(false)}
          title="Clear local session history?"
          description="Removes unauthenticated local browser history only."
          footer={
            <>
              <Button variant="ghost" onClick={() => setConfirmClear(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  clearHistory();
                  setConfirmClear(false);
                  toast({ variant: "info", title: "Local history cleared" });
                }}
              >
                Clear All
              </Button>
            </>
          }
        >
          <p className="text-[13px] text-[var(--text-secondary)]">
            Authenticated Supabase records are unaffected.
          </p>
        </Modal>
      </div>
    </ProtectedRoute>
  );
}
