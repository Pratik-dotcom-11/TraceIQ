"use client";

import { AlertTriangle, HelpCircle, RotateCw, ShieldAlert } from "lucide-react";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from "@/components/ui";
import type { ApiClientError } from "@/lib/api";
import { explainApiError } from "@/lib/playground";

interface ErrorExplanationCardProps {
  error: ApiClientError;
  onRetry?: () => void;
}

export function ErrorExplanationCard({ error, onRetry }: ErrorExplanationCardProps) {
  const explanation = explainApiError(error);
  const issues = Array.isArray(error.details?.issues)
    ? (error.details.issues as Array<{ loc?: unknown[]; msg?: string; type?: string }>)
    : [];

  return (
    <Card
      role="alert"
      className="border-[var(--danger)]/35 bg-[var(--danger-muted)]/45"
    >
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] tabular-nums">
              <Badge variant="danger">
                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                {error.code}
              </Badge>
              <span className="text-[var(--text-secondary)]">
                HTTP {error.status === 0 ? "Network Error" : error.status}
              </span>
              {error.requestId && (
                <>
                  <span aria-hidden="true" className="text-[var(--border-strong)]">·</span>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    request_id: {error.requestId}
                  </span>
                </>
              )}
            </div>
            <CardTitle className="text-base text-[var(--text-primary)]">
              {explanation.title}
            </CardTitle>
          </div>

          {onRetry && (
            <Button variant="secondary" size="sm" onClick={onRetry}>
              <RotateCw className="h-3.5 w-3.5" />
              Retry
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-3.5 pt-0">
        {/* Raw backend message */}
        <div className="rounded-lg border border-[var(--danger)]/25 bg-[var(--bg-canvas)]/75 px-3.5 py-2.5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
            API Error Message
          </p>
          <p className="mt-1 font-mono text-xs text-[var(--danger)]">{error.message}</p>
        </div>

        {/* Validation field issues when HTTP 422 */}
        {issues.length > 0 && (
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Validation Issues
            </p>
            <ul className="mt-1.5 space-y-1 font-mono text-xs text-[var(--text-secondary)]">
              {issues.map((issue, idx) => (
                <li key={idx}>
                  <span className="text-[var(--accent)]">
                    {Array.isArray(issue.loc) ? issue.loc.join(".") : "field"}
                  </span>
                  : {issue.msg ?? "Invalid value"}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Developer-friendly explanation */}
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
            <HelpCircle className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
            <span>Why this happened &amp; how to fix it</span>
          </div>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            {explanation.summary}
          </p>
          <ul className="list-disc space-y-1 pl-4 text-xs text-[var(--text-secondary)]">
            {explanation.causes.map((cause, idx) => (
              <li key={idx}>{cause}</li>
            ))}
          </ul>
          <div className="flex items-start gap-2 rounded-md border border-[var(--accent-border)] bg-[var(--accent-muted)] px-3 py-2 text-xs text-[var(--text-primary)]">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
            <span>
              <strong className="font-medium">Resolution:</strong> {explanation.resolution}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
