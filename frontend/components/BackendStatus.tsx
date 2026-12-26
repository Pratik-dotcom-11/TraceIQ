"use client";

import { Activity, AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { useBackendHealth } from "@/hooks/useBackendHealth";
import { API_BASE_URL } from "@/lib/api";

function ServiceFlag({ label, configured }: { label: string; configured: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-xs ${
        configured
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
          : "border-zinc-700 bg-zinc-900 text-zinc-400"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          configured ? "bg-emerald-400" : "bg-zinc-500"
        }`}
      />
      {label}: {configured ? "configured" : "pending key"}
    </span>
  );
}

export function BackendStatus() {
  const health = useBackendHealth();

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 backdrop-blur">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {health.status === "loading" && (
            <Loader2 className="h-4 w-4 animate-spin text-zinc-400" />
          )}
          {health.status === "online" && (
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          )}
          {health.status === "offline" && (
            <AlertCircle className="h-4 w-4 text-amber-400" />
          )}
          <span className="text-sm font-medium text-zinc-100">
            Backend API Status
          </span>
          <span className="font-mono text-xs text-zinc-500">
            {API_BASE_URL}/api/v1/health
          </span>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
            health.status === "online"
              ? "bg-emerald-500/15 text-emerald-300"
              : health.status === "loading"
                ? "bg-zinc-800 text-zinc-300"
                : "bg-amber-500/15 text-amber-300"
          }`}
        >
          <Activity className="h-3 w-3" />
          {health.status === "online"
            ? `Online · v${health.data.version}`
            : health.status === "loading"
              ? "Checking..."
              : "Offline"}
        </span>
      </div>

      {health.status === "online" && (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-zinc-800/80 pt-3">
          <ServiceFlag
            label="Supabase"
            configured={health.data.dependencies.supabase_configured}
          />
          <ServiceFlag
            label="Gemini"
            configured={health.data.dependencies.gemini_configured}
          />
          <ServiceFlag
            label="Tavily"
            configured={health.data.dependencies.tavily_configured}
          />
        </div>
      )}

      {health.status === "offline" && (
        <p className="mt-2 font-mono text-xs text-zinc-400">
          Could not connect ({health.error}). Start FastAPI with{" "}
          <code className="text-zinc-200">npm run dev:backend</code>.
        </p>
      )}
    </div>
  );
}
