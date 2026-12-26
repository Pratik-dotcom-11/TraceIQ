"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type {
  FindFreshness,
  FindResponse,
  FindRole,
  InspectResponse,
  OpenResponse,
} from "@/types/api";

export interface SearchHistoryEntry {
  id: string;
  query: string;
  role: FindRole;
  freshness: FindFreshness;
  resultCount: number;
  executionTimeMs: number;
  cacheHit: boolean;
  degradedMode: boolean;
  timestamp: string;
}

export interface EvidenceHistoryEntry {
  id: string;
  operation: "inspect" | "open";
  url: string;
  title: string;
  sliceId?: string;
  sliceType?: "section" | "table" | "chart";
  dataStatus?: string;
  snapshotId: string;
  contentHash: string;
  executionTimeMs: number;
  cacheHit: boolean;
  timestamp: string;
  payload?: OpenResponse;
}

interface LatencySample {
  id: string;
  operation: "find" | "inspect" | "open";
  ms: number;
  timestamp: string;
}

interface HistoryState {
  searches: SearchHistoryEntry[];
  evidences: EvidenceHistoryEntry[];
  latencySamples: LatencySample[];
}

interface HistoryContextValue extends HistoryState {
  totalSearches: number;
  successfulRetrievals: number;
  avgLatencyMs: number | null;
  lastLatencyMs: number | null;
  recordSearch: (response: FindResponse) => void;
  recordInspect: (response: InspectResponse) => void;
  recordOpen: (response: OpenResponse) => void;
  clearHistory: () => void;
}

const STORAGE_KEY = "traceiq-session-history-v1";
const MAX_ITEMS = 80;

const EMPTY_STATE: HistoryState = {
  searches: [],
  evidences: [],
  latencySamples: [],
};

const HistoryContext = createContext<HistoryContextValue | null>(null);

export function HistoryProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<HistoryState>(EMPTY_STATE);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<HistoryState>;
        setState({
          searches: Array.isArray(parsed.searches) ? parsed.searches : [],
          evidences: Array.isArray(parsed.evidences) ? parsed.evidences : [],
          latencySamples: Array.isArray(parsed.latencySamples) ? parsed.latencySamples : [],
        });
      }
    } catch {
      // Ignore corrupt localStorage payloads cleanly.
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage quota full — silently keep in-memory state.
    }
  }, [state, hydrated]);

  const recordSearch = useCallback((response: FindResponse) => {
    const entry: SearchHistoryEntry = {
      id: response.request_id || `srch_${Date.now()}`,
      query: response.query,
      role: response.role,
      freshness: response.freshness,
      resultCount: response.pagination.total_results,
      executionTimeMs: response.meta.execution_time_ms,
      cacheHit: response.meta.cache_hit,
      degradedMode: response.meta.degraded_mode,
      timestamp: new Date().toISOString(),
    };
    const sample: LatencySample = {
      id: entry.id,
      operation: "find",
      ms: entry.executionTimeMs,
      timestamp: entry.timestamp,
    };
    setState((prev) => ({
      ...prev,
      searches: [entry, ...prev.searches].slice(0, MAX_ITEMS),
      latencySamples: [sample, ...prev.latencySamples].slice(0, MAX_ITEMS),
    }));
  }, []);

  const recordInspect = useCallback((response: InspectResponse) => {
    const entry: EvidenceHistoryEntry = {
      id: response.request_id || `insp_${Date.now()}`,
      operation: "inspect",
      url: response.metadata.url,
      title: response.page_title || response.metadata.domain,
      snapshotId: response.snapshot_id,
      contentHash: response.metadata.content_hash,
      executionTimeMs: response.execution_time_ms,
      cacheHit: response.cache_hit,
      timestamp: response.metadata.extracted_at || new Date().toISOString(),
    };
    const sample: LatencySample = {
      id: entry.id,
      operation: "inspect",
      ms: entry.executionTimeMs,
      timestamp: entry.timestamp,
    };
    setState((prev) => ({
      ...prev,
      evidences: [entry, ...prev.evidences].slice(0, MAX_ITEMS),
      latencySamples: [sample, ...prev.latencySamples].slice(0, MAX_ITEMS),
    }));
  }, []);

  const recordOpen = useCallback((response: OpenResponse) => {
    const entry: EvidenceHistoryEntry = {
      id: response.request_id || `open_${Date.now()}`,
      operation: "open",
      url: response.source_url,
      title: response.heading,
      sliceId: response.slice_id,
      sliceType: response.type,
      dataStatus: response.data_status,
      snapshotId: response.snapshot_id,
      contentHash: response.content_hash,
      executionTimeMs: response.execution_time_ms,
      cacheHit: response.cache_hit,
      timestamp: response.retrieval_timestamp,
      payload: response,
    };
    const sample: LatencySample = {
      id: entry.id,
      operation: "open",
      ms: entry.executionTimeMs,
      timestamp: entry.timestamp,
    };
    setState((prev) => ({
      ...prev,
      evidences: [entry, ...prev.evidences].slice(0, MAX_ITEMS),
      latencySamples: [sample, ...prev.latencySamples].slice(0, MAX_ITEMS),
    }));
  }, []);

  const clearHistory = useCallback(() => {
    setState(EMPTY_STATE);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore.
    }
  }, []);

  const value = useMemo<HistoryContextValue>(() => {
    const totalSearches = state.searches.length;
    const successfulRetrievals = state.evidences.filter((e) => e.operation === "open").length;
    const avgLatencyMs =
      state.latencySamples.length > 0
        ? state.latencySamples.reduce((acc, s) => acc + s.ms, 0) / state.latencySamples.length
        : null;
    const lastLatencyMs = state.latencySamples[0]?.ms ?? null;

    return {
      ...state,
      totalSearches,
      successfulRetrievals,
      avgLatencyMs,
      lastLatencyMs,
      recordSearch,
      recordInspect,
      recordOpen,
      clearHistory,
    };
  }, [state, recordSearch, recordInspect, recordOpen, clearHistory]);

  return <HistoryContext.Provider value={value}>{children}</HistoryContext.Provider>;
}

export function useHistory(): HistoryContextValue {
  const ctx = useContext(HistoryContext);
  if (!ctx) {
    throw new Error("useHistory must be used within a HistoryProvider");
  }
  return ctx;
}
