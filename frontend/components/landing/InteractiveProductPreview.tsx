"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, FileCode2, Layers, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AnimatedGradientBorder, Badge, Button, DepthSurface, EASE_OUT_EXPO, SPRING_SNAPPY } from "@/components/ui";
import { useBackendHealth } from "@/hooks/useBackendHealth";
import { cn } from "@/lib/utils";

type StageKey = "find" | "inspect" | "open";

interface StagePreview {
  key: StageKey;
  index: string;
  label: string;
  endpoint: string;
  href: string;
  cta: string;
  icon: typeof Search;
  summary: string;
  contractNotes: string[];
  requestSample: string;
  responseShape: string;
}

const STAGES: StagePreview[] = [
  {
    key: "find",
    index: "01",
    label: "FIND",
    endpoint: "POST /api/v1/find",
    href: "/search",
    cta: "Run Live Search",
    icon: Search,
    summary:
      "Plans query intent with Gemini, discovers web candidates via Tavily, and returns ranked URLs with transparent server-side trust, relevance, and freshness breakdowns.",
    contractNotes: [
      "Supports 6 specialized agent roles",
      "Computes date_status (verified vs unknown) server-side",
      "Flags degraded_mode honestly if any provider falls back",
    ],
    requestSample: `{
  "query": "Model Context Protocol tool schema",
  "role": "coding_agent",
  "freshness": "recent"
}`,
    responseShape: `{
  "results": [
    {
      "url": "https://...",
      "trust_score": "<server 0..1>",
      "relevance_score": "<server 0..1>",
      "date_status": "verified | unknown",
      "why_it_fits": "<ranked rationale>",
      "score_breakdown": { ... }
    }
  ],
  "meta": { "degraded_mode": false }
}`,
  },
  {
    key: "inspect",
    index: "02",
    label: "INSPECT",
    endpoint: "POST /api/v1/inspect",
    href: "/inspect",
    cta: "Inspect a Webpage",
    icon: Layers,
    summary:
      "Fetches target HTML behind strict SSRF guards and builds a lightweight outline of headings, sections, tables, and chart indicators — assigning stable addressable slice IDs.",
    contractNotes: [
      "Blocks private IPs, loopback & metadata endpoints",
      "Returns H1–H6 hierarchy & estimated token count",
      "Binds snapshot_id + SHA-256 content_hash",
    ],
    requestSample: `{
  "url": "https://docs.python.org/3/library/json.html",
  "query": "JSONDecoder type conversion table"
}`,
    responseShape: `{
  "snapshot_id": "<uuid>",
  "heading_hierarchy": [ ... ],
  "slices": [
    {
      "slice_id": "table_001",
      "type": "table | section | chart",
      "extraction_status": "extracted | partial"
    }
  ],
  "metadata": { "content_hash": "<sha256>" }
}`,
  },
  {
    key: "open",
    index: "03",
    label: "OPEN",
    endpoint: "POST /api/v1/open",
    href: "/open",
    cta: "Open Evidence Viewer",
    icon: FileCode2,
    summary:
      "Validates snapshot TTL and content-hash integrity before returning only the exact requested section, header-preserving table, or chart dataset with provenance.",
    contractNotes: [
      "Rejects stale or drifted snapshots with HTTP 409",
      "Preserves exact HTML table headers and captions",
      "Marks canvas/raster charts without data unavailable",
    ],
    requestSample: `{
  "url": "https://docs.python.org/3/library/json.html",
  "slice_id": "table_001",
  "snapshot_id": "<uuid>",
  "expected_content_hash": "<sha256>"
}`,
    responseShape: `{
  "slice_id": "table_001",
  "type": "table",
  "data_status": "available | empty | unavailable",
  "columns": [ ... ],
  "rows": [ ... ],
  "source_url": "https://...",
  "content_hash": "<sha256>"
}`,
  },
];

export function InteractiveProductPreview() {
  const [active, setActive] = useState<StageKey>("find");
  const backend = useBackendHealth();
  const stage = STAGES.find((s) => s.key === active) ?? STAGES[0];

  return (
    <DepthSurface maxTilt={1.1} className="rounded-2xl">
      <AnimatedGradientBorder innerClassName="overflow-hidden bg-[var(--bg-surface)]/95 shadow-[var(--shadow-popover)]">
      {/* Window chrome bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)]/90 px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--border-strong)]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--border-strong)]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--border-strong)]" />
          </div>
          <span className="ml-2 font-mono text-[11px] text-[var(--text-muted)]">
            traceiq · api-v1 schema preview
          </span>
        </div>

        <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
          {backend.status === "online" ? (
            <Badge variant="success" dot>
              Backend Online
            </Badge>
          ) : (
            <Badge variant="outline">Schema Preview</Badge>
          )}
        </div>
      </div>

      {/* Interactive stage selector tabs */}
      <div className="grid grid-cols-3 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 p-1.5">
        {STAGES.map((item) => {
          const Icon = item.icon;
          const isSelected = item.key === active;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setActive(item.key)}
              className={cn(
                "relative flex cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs font-medium transition-colors sm:text-[13px]",
                isSelected
                  ? "text-[var(--text-primary)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]",
              )}
            >
              {isSelected && (
                <motion.span
                  layoutId="preview-stage-tab"
                  transition={SPRING_SNAPPY}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-lg border border-[var(--accent-border)] bg-[image:var(--gradient-card-hover)]"
                />
              )}
              <span className="relative z-10 flex items-center gap-2">
                <span className="font-mono text-[10px] text-[var(--accent-secondary)] tabular-nums">
                  {item.index}
                </span>
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Stage body */}
      <AnimatePresence mode="wait">
        <motion.div
          key={stage.key}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
          className="grid gap-6 p-5 sm:p-7 lg:grid-cols-12"
        >
          {/* Left explanation */}
          <div className="flex flex-col justify-between gap-6 lg:col-span-5">
            <div className="space-y-4">
              <div>
                <code className="font-mono text-xs font-semibold text-[var(--accent-secondary)]">
                  {stage.endpoint}
                </code>
                <h3 className="mt-2 font-[var(--font-display)] text-xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                  Stage {stage.index} · {stage.label}
                </h3>
              </div>

              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                {stage.summary}
              </p>

              <ul className="space-y-2 border-t border-[var(--border-subtle)] pt-4 text-[13px] text-[var(--text-secondary)]">
                {stage.contractNotes.map((note) => (
                  <li key={note} className="flex items-start gap-2">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]"
                    />
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link href={stage.href}>
                <Button variant="primary" size="sm">
                  {stage.cta}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
              <Link href="/playground">
                <Button variant="ghost" size="sm">
                  Open Playground
                </Button>
              </Link>
            </div>
          </div>

          {/* Right contract JSON blocks */}
          <div className="space-y-3 lg:col-span-7">
            <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3.5 py-2 font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                <span>Request Payload</span>
                <span className="text-[var(--accent-hover)]">application/json</span>
              </div>
              <pre className="overflow-x-auto p-4 font-mono text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
                {stage.requestSample}
              </pre>
            </div>

            <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3.5 py-2 font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                <span>Typed Response Shape</span>
                <span className="text-[var(--accent-secondary)]">illustrative schema</span>
              </div>
              <pre className="overflow-x-auto p-4 font-mono text-[11.5px] leading-relaxed text-[var(--text-primary)]">
                {stage.responseShape}
              </pre>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
      </AnimatedGradientBorder>
    </DepthSurface>
  );
}
