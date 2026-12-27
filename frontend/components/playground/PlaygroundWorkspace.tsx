"use client";

import { FileCode2, Layers, Search, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { EndpointDocsPanel } from "@/components/playground/EndpointDocsPanel";
import { FindTab } from "@/components/playground/FindTab";
import { InspectTab } from "@/components/playground/InspectTab";
import { OpenTab } from "@/components/playground/OpenTab";
import { useAuth } from "@/components/providers/AuthProvider";
import { useBackendHealth } from "@/hooks/useBackendHealth";
import { DISPLAY_API_BASE_URL } from "@/lib/api";
import type { PlaygroundTab } from "@/lib/playground";
import { cn } from "@/lib/utils";

const TABS: Array<{
  id: PlaygroundTab;
  step: string;
  label: string;
  endpoint: string;
  icon: typeof Search;
  description: string;
}> = [
  {
    id: "find",
    step: "01",
    label: "Find",
    endpoint: "POST /api/v1/find",
    icon: Search,
    description: "Discover & rank trustworthy sources",
  },
  {
    id: "inspect",
    step: "02",
    label: "Inspect",
    endpoint: "POST /api/v1/inspect",
    icon: Layers,
    description: "Map page outline & slice IDs",
  },
  {
    id: "open",
    step: "03",
    label: "Open",
    endpoint: "POST /api/v1/open",
    icon: FileCode2,
    description: "Retrieve exact slice & provenance",
  },
];

export function PlaygroundWorkspace() {
  const { accessToken } = useAuth();
  const backend = useBackendHealth();
  const [activeTab, setActiveTab] = useState<PlaygroundTab>("find");

  // Chaining state: FIND -> INSPECT -> OPEN
  const [inspectIncoming, setInspectIncoming] = useState<{
    url: string;
    query: string;
  } | null>(null);
  const [openIncoming, setOpenIncoming] = useState<{
    url: string;
    sliceId: string;
    snapshotId?: string;
    contentHash?: string;
  } | null>(null);

  function handleSendToInspect(url: string, query: string) {
    setInspectIncoming({ url, query });
    setActiveTab("inspect");
  }

  function handleSendToOpen(params: {
    url: string;
    sliceId: string;
    snapshotId?: string;
    contentHash?: string;
  }) {
    setOpenIncoming(params);
    setActiveTab("open");
  }

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <section className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-7 sm:px-8">
        <div
          aria-hidden="true"
          className="bg-dev-grid pointer-events-none absolute inset-0 opacity-35 [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_75%)]"
        />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
              <span className="font-medium text-[var(--accent)]">Interactive API playground</span>
              <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
              <span
                className={
                  backend.status === "online"
                    ? "text-[var(--success)]"
                    : backend.status === "loading"
                      ? "text-[var(--text-muted)]"
                      : "text-[var(--warning)]"
                }
              >
                {backend.status === "online"
                  ? "Backend online"
                  : backend.status === "loading"
                    ? "Checking backend"
                    : "Backend offline"}
              </span>
              <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
              <code className="font-mono text-[11px] text-[var(--text-muted)]">
                {DISPLAY_API_BASE_URL}
              </code>
            </div>

            <h1 className="font-[var(--font-display)] text-2xl font-semibold tracking-[-0.025em] text-[var(--text-primary)] sm:text-3xl">
              Test the TraceIQ Pipeline
            </h1>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              Run <code className="font-mono text-xs text-[var(--text-primary)]">FIND</code>,{" "}
              <code className="font-mono text-xs text-[var(--text-primary)]">INSPECT</code>, and{" "}
              <code className="font-mono text-xs text-[var(--text-primary)]">OPEN</code> directly
              against FastAPI with syntax-highlighted JSON, error guides, and one-click stage
              chaining.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2 text-xs text-[var(--text-muted)]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" />
            <span>No API secrets stored in browser</span>
          </div>
        </div>
      </section>

      {/* Three-stage interactive tab strip */}
      <div
        role="tablist"
        aria-label="TraceIQ API stages"
        className="grid overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)] sm:grid-cols-3 sm:divide-x sm:divide-y-0"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              id={`tab-${tab.id}`}
              aria-selected={isActive}
              aria-controls={`panel-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "flex cursor-pointer items-start gap-3 p-4 text-left transition-colors duration-150",
                isActive
                  ? "bg-[var(--accent-muted)]"
                  : "hover:bg-[var(--bg-surface-hover)]/60",
              )}
            >
              <Icon
                className={cn(
                  "mt-0.5 h-4 w-4 shrink-0 transition-colors",
                  isActive ? "text-[var(--accent)]" : "text-[var(--text-muted)]",
                )}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      "font-[var(--font-display)] text-sm font-semibold",
                      isActive ? "text-[var(--text-primary)]" : "text-[var(--text-secondary)]",
                    )}
                  >
                    {tab.step}. {tab.label}
                  </span>
                  {isActive && (
                    <span className="font-mono text-[10px] font-medium text-[var(--accent)]">
                      Active
                    </span>
                  )}
                </div>
                <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--accent)]">
                  {tab.endpoint}
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">{tab.description}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Tab Panels (kept mounted to preserve state when switching tabs) */}
      <div
        role="tabpanel"
        id="panel-find"
        aria-labelledby="tab-find"
        hidden={activeTab !== "find"}
      >
        <FindTab accessToken={accessToken} onSendToInspect={handleSendToInspect} />
      </div>

      <div
        role="tabpanel"
        id="panel-inspect"
        aria-labelledby="tab-inspect"
        hidden={activeTab !== "inspect"}
      >
        <InspectTab
          accessToken={accessToken}
          incomingUrl={inspectIncoming?.url}
          incomingQuery={inspectIncoming?.query}
          onSendToOpen={handleSendToOpen}
        />
      </div>

      <div
        role="tabpanel"
        id="panel-open"
        aria-labelledby="tab-open"
        hidden={activeTab !== "open"}
      >
        <OpenTab accessToken={accessToken} incomingParams={openIncoming} />
      </div>

      {/* Endpoint Documentation for active tab */}
      <EndpointDocsPanel activeTab={activeTab} />
    </div>
  );
}
