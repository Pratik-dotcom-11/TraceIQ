"use client";

import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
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

const BackendHealthContext = createContext<BackendState | null>(null);

function useBackendHealthSource(): BackendState {
  const [state, setState] = useState<Omit<BackendState, "refresh">>({
    status: "loading",
    health: null,
    systemStatus: null,
    error: null,
    lastChecked: null,
  });

  const controllerRef = useRef<AbortController | null>(null);
  const lastFetchedAtRef = useRef<number>(0);
  const inFlightRef = useRef<boolean>(false);

  const runCheck = useCallback((force = false) => {
    const now = Date.now();
    if (!force && inFlightRef.current) return;
    if (!force && lastFetchedAtRef.current > 0 && now - lastFetchedAtRef.current < 15_000) {
      return;
    }

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    inFlightRef.current = true;

    setState((prev) => ({
      ...prev,
      status: prev.health ? prev.status : "loading",
      error: null,
    }));

    Promise.all([
      fetchBackendHealth(controller.signal),
      fetchBackendStatus(controller.signal).catch(() => null),
    ])
      .then(([health, systemStatus]) => {
        if (controller.signal.aborted) return;
        lastFetchedAtRef.current = Date.now();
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
        lastFetchedAtRef.current = Date.now();
        const message =
          err instanceof Error ? err.message : "Unable to reach backend API.";
        setState({
          status: "offline",
          health: null,
          systemStatus: null,
          error: message,
          lastChecked: new Date().toISOString(),
        });
      })
      .finally(() => {
        if (controllerRef.current === controller) {
          inFlightRef.current = false;
        }
      });
  }, []);

  useEffect(() => {
    runCheck(false);
    return () => {
      controllerRef.current?.abort();
      inFlightRef.current = false;
    };
  }, [runCheck]);

  const refresh = useCallback(() => {
    setState((prev) => ({ ...prev, status: "loading", error: null }));
    runCheck(true);
  }, [runCheck]);

  return useMemo(() => ({ ...state, refresh }), [state, refresh]);
}

export function BackendHealthProvider({ children }: { children: ReactNode }) {
  const value = useBackendHealthSource();
  return createElement(BackendHealthContext.Provider, { value }, children);
}

export function useBackendHealth(): BackendState {
  const ctx = useContext(BackendHealthContext);
  if (!ctx) {
    throw new Error("useBackendHealth must be used within a BackendHealthProvider");
  }
  return ctx;
}
