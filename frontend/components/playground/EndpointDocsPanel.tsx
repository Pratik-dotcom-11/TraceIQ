"use client";

import { BookOpen, CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui";
import { DISPLAY_API_BASE_URL } from "@/lib/api";
import { ENDPOINT_DOCS, type PlaygroundTab } from "@/lib/playground";

interface EndpointDocsPanelProps {
  activeTab: PlaygroundTab;
}

export function EndpointDocsPanel({ activeTab }: EndpointDocsPanelProps) {
  const doc = ENDPOINT_DOCS[activeTab];

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-muted)] text-[var(--accent)]">
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <div>
              <CardTitle className="font-[var(--font-display)] text-base">
                Endpoint Documentation
              </CardTitle>
              <CardDescription>{doc.title}</CardDescription>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--accent)]">
              {doc.stage}
            </span>
            <code className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1 font-mono text-xs text-[var(--text-primary)]">
              <span className="font-semibold text-[var(--accent)]">{doc.method}</span>{" "}
              {DISPLAY_API_BASE_URL === "Same-origin (/api)" ? "" : DISPLAY_API_BASE_URL}
              {doc.path}
            </code>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{doc.summary}</p>

        {/* Request schema table */}
        <div className="space-y-2">
          <h4 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Request Body Schema (application/json)
          </h4>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Field</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Required</TableHead>
                <TableHead>Default / Constraints</TableHead>
                <TableHead>Description</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {doc.requestFields.map((field) => (
                <TableRow key={field.name}>
                  <TableCell className="font-mono text-xs font-semibold text-[var(--accent)]">
                    {field.name}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-[var(--text-secondary)]">
                    {field.type}
                  </TableCell>
                  <TableCell>
                    <Badge variant={field.required ? "accent" : "outline"}>
                      {field.required ? "Required" : "Optional"}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-[11px] text-[var(--text-muted)]">
                    <div>default: {field.defaultValue}</div>
                    <div className="mt-0.5 text-[10px]">{field.constraints}</div>
                  </TableCell>
                  <TableCell className="text-xs text-[var(--text-secondary)]">
                    {field.description}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        {/* Response highlights + Error codes + Security guarantees */}
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-4 space-y-2.5">
            <h4 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Response Fields
            </h4>
            <ul className="space-y-2">
              {doc.responseHighlights.map((item) => (
                <li key={item.field} className="text-xs">
                  <code className="font-mono font-semibold text-[var(--accent)]">
                    {item.field}
                  </code>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                    {item.description}
                  </p>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-4 space-y-2.5">
            <h4 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Common Error Codes
            </h4>
            <ul className="space-y-2">
              {doc.errorCodes.map((err) => (
                <li key={err.code} className="text-xs">
                  <div className="flex items-center gap-2">
                    <code className="font-mono font-semibold text-[var(--danger)]">
                      {err.code}
                    </code>
                    <Badge variant="outline">HTTP {err.status}</Badge>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                    {err.meaning}
                  </p>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-4 space-y-2.5">
            <h4 className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--success)]" aria-hidden="true" />
              Engine Guarantees
            </h4>
            <ul className="space-y-2">
              {doc.guarantees.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 text-[11px] leading-relaxed text-[var(--text-secondary)]"
                >
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--success)]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <div className="flex items-start gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-[11px] text-[var(--text-muted)]">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
              <span>
                API keys (Gemini, Tavily, Supabase service keys) stay strictly server-side
                and are never displayed in this playground.
              </span>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
