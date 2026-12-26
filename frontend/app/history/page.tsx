"use client";

import Link from "next/link";
import {
  ArrowRight,
  Copy,
  FileCode2,
  History,
  Layers,
  Search,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { useHistory } from "@/components/providers/HistoryProvider";
import { useToast } from "@/components/providers/ToastProvider";
import {
  Badge,
  Button,
  EmptyState,
  Input,
  Modal,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui";
import { formatLatency, formatTimestamp } from "@/lib/utils";

export default function HistoryPage() {
  const { searches, evidences, clearHistory } = useHistory();
  const { toast } = useToast();
  const [tab, setTab] = useState<"all" | "searches" | "evidence">("all");
  const [filterText, setFilterText] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  const term = filterText.trim().toLowerCase();
  const filteredSearches = term
    ? searches.filter(
        (s) =>
          s.query.toLowerCase().includes(term) || s.role.toLowerCase().includes(term),
      )
    : searches;

  const filteredEvidences = term
    ? evidences.filter(
        (e) =>
          e.title.toLowerCase().includes(term) ||
          e.url.toLowerCase().includes(term) ||
          (e.sliceId ?? "").toLowerCase().includes(term),
      )
    : evidences;

  async function copyPayload(payload: unknown, label: string) {
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      toast({ variant: "success", title: "Copied JSON", description: label });
    } catch {
      toast({ variant: "error", title: "Clipboard unavailable" });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Badge variant="outline">Session Audit Log</Badge>
          <h2 className="mt-2.5 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Search &amp; Evidence History
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Actual searches, inspections, and opened slices recorded during your browser
            session (persisted locally; Supabase RLS tables ready for signed-in sync).
          </p>
        </div>

        {(searches.length > 0 || evidences.length > 0) && (
          <Button variant="danger" size="sm" onClick={() => setConfirmClear(true)}>
            <Trash2 className="h-3.5 w-3.5" />
            Clear History
          </Button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            variant={tab === "all" ? "primary" : "outline"}
            onClick={() => setTab("all")}
          >
            All ({searches.length + evidences.length})
          </Button>
          <Button
            size="sm"
            variant={tab === "searches" ? "primary" : "outline"}
            onClick={() => setTab("searches")}
          >
            Searches ({searches.length})
          </Button>
          <Button
            size="sm"
            variant={tab === "evidence" ? "primary" : "outline"}
            onClick={() => setTab("evidence")}
          >
            Retrieved Evidence ({evidences.length})
          </Button>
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

      {/* Previous Searches */}
      {(tab === "all" || tab === "searches") && (
        <section className="space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <Search className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            Previous Searches ({filteredSearches.length})
          </h3>

          {filteredSearches.length === 0 ? (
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
                  <TableHead>Results</TableHead>
                  <TableHead>Latency</TableHead>
                  <TableHead>Time</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSearches.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell className="max-w-xs truncate font-medium text-[var(--text-primary)]">
                      {entry.query}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{entry.role}</Badge>
                    </TableCell>
                    <TableCell className="font-mono">{entry.resultCount}</TableCell>
                    <TableCell className="font-mono">
                      {formatLatency(entry.executionTimeMs)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono">
                      {formatTimestamp(entry.timestamp)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Link
                        href={`/search?${new URLSearchParams({
                          q: entry.query,
                          role: entry.role,
                          freshness: entry.freshness,
                        }).toString()}`}
                      >
                        <Button variant="ghost" size="sm">
                          Re-run
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </section>
      )}

      {/* Retrieved Evidence & Inspections */}
      {(tab === "all" || tab === "evidence") && (
        <section className="space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <FileCode2 className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            Retrieved Evidence &amp; Inspections ({filteredEvidences.length})
          </h3>

          {filteredEvidences.length === 0 ? (
            <EmptyState
              icon={Layers}
              title="No evidence retrieved yet"
              description="Inspect a URL or open a slice to save it here for quick replay."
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
                  <TableHead>Title / Slice</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Latency</TableHead>
                  <TableHead>Time</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredEvidences.map((item) => {
                  const targetHref =
                    item.operation === "open" && item.sliceId
                      ? `/open?${new URLSearchParams({
                          url: item.url,
                          slice_id: item.sliceId,
                          snapshot_id: item.snapshotId,
                          expected_content_hash: item.contentHash,
                        }).toString()}`
                      : `/inspect?url=${encodeURIComponent(item.url)}`;

                  return (
                    <TableRow key={item.id}>
                      <TableCell>
                        <Badge variant={item.operation === "open" ? "accent" : "outline"}>
                          {item.operation}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-xs">
                        <p className="truncate font-medium text-[var(--text-primary)]">
                          {item.title}
                        </p>
                        <p className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                          {item.sliceId ? `${item.sliceId} · ` : ""}
                          {item.url}
                        </p>
                      </TableCell>
                      <TableCell>
                        <Badge variant={item.dataStatus === "unavailable" ? "warning" : "success"}>
                          {item.dataStatus ?? "inspected"}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono">
                        {formatLatency(item.executionTimeMs)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-mono">
                        {formatTimestamp(item.timestamp)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1">
                          {item.payload && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                void copyPayload(
                                  item.payload,
                                  `${item.sliceId ?? "slice"} JSON copied`,
                                )
                              }
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          <Link href={targetHref}>
                            <Button variant="ghost" size="sm">
                              Open
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </section>
      )}

      <Modal
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="Clear local session history?"
        description="This removes recorded searches and retrieved evidence from your browser storage."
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
                toast({ variant: "info", title: "History cleared" });
              }}
            >
              Clear All
            </Button>
          </>
        }
      >
        <p className="text-xs text-[var(--text-secondary)]">
          This action only clears your local browser log; server-side Supabase tables are
          unaffected.
        </p>
      </Modal>
    </div>
  );
}
