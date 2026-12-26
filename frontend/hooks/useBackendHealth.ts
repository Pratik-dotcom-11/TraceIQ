"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchBackendHealth, fetchBackendStatus } from "@/lib/api";
import type { HealthResponse, StatusResponse } from "@/types/api";

export interface BackendState {
  status: "loading" | "online" | "offline";
  health: HealthResponse | null;
  systemStatus: StatusResponse | null;
  error: string | null;
  lastChecked: string | null;
  refresh: () => void;
}

export function useBackendHealth(): BackendState {
  const [tick, setTick] = useState(0);
  const [state, setState] = useState<Omit<BackendState, "refresh">>({
    status: "loading",
    health: null,
    systemStatus: null,
    error: null,
    lastChecked: null,
  });

  const refresh = useCallback(() => {
    setState((prev) => ({ ...prev, status: "loading", error: null }));
    setTick((n) => n + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    Promise.all([
      fetchBackendHealth(controller.signal),
      fetchBackendStatus(controller.signal).catch(() => null),
    ])
      .then(([health, systemStatus]) => {
        setState({
          status: "online",
          health,
          systemStatus,
          error: null,
          lastChecked: new Date().toISOString(),
        });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const message =
          err instanceof Error ? err.message : "Unable to reach backend API.";
        setState({
          status: "offline",
          health: null,
          systemStatus: null,
          error: message,
          lastChecked: new Date().toISOString(),
        });
      });

    return () => {
      controller.abort();
    };
  }, [tick]);

  return { ...state, refresh };
}
