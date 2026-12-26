"use client";

import { useEffect, useState } from "react";
import { fetchBackendHealth } from "@/lib/api";
import type { HealthResponse } from "@/types/api";

export type HealthState =
  | { status: "loading"; data: null; error: null }
  | { status: "online"; data: HealthResponse; error: null }
  | { status: "offline"; data: null; error: string };

export function useBackendHealth(): HealthState {
  const [state, setState] = useState<HealthState>({
    status: "loading",
    data: null,
    error: null,
  });

  useEffect(() => {
    const controller = new AbortController();

    fetchBackendHealth(controller.signal)
      .then((data) => {
        setState({ status: "online", data, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const message =
          err instanceof Error ? err.message : "Unable to reach backend API.";
        setState({ status: "offline", data: null, error: message });
      });

    return () => {
      controller.abort();
    };
  }, []);

  return state;
}
