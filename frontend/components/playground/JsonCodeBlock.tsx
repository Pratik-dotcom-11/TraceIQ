"use client";

import { Check, Copy, Terminal, WrapText } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { useToast } from "@/components/providers/ToastProvider";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";

interface JsonCodeBlockProps {
  title: string;
  data: unknown;
  badge?: string;
  copyLabel?: string;
  curlSnippet?: string;
  emptyText?: string;
  maxHeightClass?: string;
  className?: string;
}

const TOKEN_REGEX =
  /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?|[{}\[\],:])/g;

function highlightJsonLines(formatted: string): ReactNode[] {
  return formatted.split("\n").map((line, lineIdx) => {
    const parts: ReactNode[] = [];
    let lastIndex = 0;
    TOKEN_REGEX.lastIndex = 0;

    let match: RegExpExecArray | null;
    let tokenIdx = 0;
    while ((match = TOKEN_REGEX.exec(line)) !== null) {
      if (match.index > lastIndex) {
        parts.push(line.slice(lastIndex, match.index));
      }

      const raw = match[0];
      const isKey = Boolean(match[2]);
      let colorClass = "text-[var(--text-muted)]";

      if (isKey) {
        const colonIdx = raw.lastIndexOf(":");
        const keyPart = raw.slice(0, colonIdx);
        const restPart = raw.slice(colonIdx);
        parts.push(
          <span key={`${lineIdx}-${tokenIdx++}`}>
            <span className="text-[var(--accent)]">{keyPart}</span>
            <span className="text-[var(--text-muted)]">{restPart}</span>
          </span>,
        );
        lastIndex = TOKEN_REGEX.lastIndex;
        continue;
      }

      if (raw.startsWith('"')) {
        colorClass = "text-[var(--success)]";
      } else if (raw === "true" || raw === "false") {
        colorClass = "text-[var(--info)]";
      } else if (raw === "null") {
        colorClass = "text-[var(--danger)]";
      } else if (/^-?\d/.test(raw)) {
        colorClass = "text-[var(--warning)]";
      }

      parts.push(
        <span key={`${lineIdx}-${tokenIdx++}`} className={colorClass}>
          {raw}
        </span>,
      );
      lastIndex = TOKEN_REGEX.lastIndex;
    }

    if (lastIndex < line.length) {
      parts.push(line.slice(lastIndex));
    }

    return (
      <div key={lineIdx} className="table-row">
        <span className="table-cell select-none pr-4 text-right text-[10px] tabular-nums text-[var(--text-muted)]/60">
          {lineIdx + 1}
        </span>
        <span className="table-cell">{parts.length > 0 ? parts : " "}</span>
      </div>
    );
  });
}

export function JsonCodeBlock({
  title,
  data,
  badge,
  copyLabel = "Copy JSON",
  curlSnippet,
  emptyText = "Execute the request to inspect the JSON payload.",
  maxHeightClass = "max-h-[420px]",
  className,
}: JsonCodeBlockProps) {
  const { toast } = useToast();
  const [copiedJson, setCopiedJson] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);
  const [wrapLines, setWrapLines] = useState(true);

  const formatted = useMemo(() => {
    if (data === null || data === undefined) return null;
    try {
      return JSON.stringify(data, null, 2);
    } catch {
      return String(data);
    }
  }, [data]);

  const highlighted = useMemo(() => {
    if (!formatted) return null;
    return highlightJsonLines(formatted);
  }, [formatted]);

  const lineCount = formatted ? formatted.split("\n").length : 0;

  async function handleCopy(text: string, type: "json" | "curl") {
    try {
      await navigator.clipboard.writeText(text);
      if (type === "json") {
        setCopiedJson(true);
        window.setTimeout(() => setCopiedJson(false), 1800);
      } else {
        setCopiedCurl(true);
        window.setTimeout(() => setCopiedCurl(false), 1800);
      }
      toast({
        variant: "success",
        title: type === "json" ? `${title} copied` : "cURL command copied",
        description: "Copied to clipboard (no API secrets included).",
      });
    } catch {
      toast({
        variant: "error",
        title: "Clipboard unavailable",
        description: "Browser denied clipboard write permission.",
      });
    }
  }

  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 px-3.5 py-2">
        <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
          <span className="font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            {title}
          </span>
          {badge && (
            <>
              <span aria-hidden="true" className="text-[var(--border-strong)]">·</span>
              <span className="text-[10px] text-[var(--accent)]">{badge}</span>
            </>
          )}
          {formatted && (
            <>
              <span aria-hidden="true" className="text-[var(--border-strong)]">·</span>
              <span className="text-[10px] text-[var(--text-muted)]">
                {lineCount} {lineCount === 1 ? "line" : "lines"}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setWrapLines((prev) => !prev)}
            title={wrapLines ? "Disable line wrapping" : "Enable line wrapping"}
            className="h-7 px-2 font-mono text-[11px]"
          >
            <WrapText className="h-3 w-3" />
            <span className="hidden sm:inline">{wrapLines ? "Wrap" : "No wrap"}</span>
          </Button>

          {curlSnippet && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void handleCopy(curlSnippet, "curl")}
              className="h-7 px-2 font-mono text-[11px]"
            >
              {copiedCurl ? (
                <Check className="h-3 w-3 text-[var(--success)]" />
              ) : (
                <Terminal className="h-3 w-3" />
              )}
              <span>{copiedCurl ? "Copied cURL" : "Copy cURL"}</span>
            </Button>
          )}

          {formatted && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleCopy(formatted, "json")}
              className="h-7 px-2.5 font-mono text-[11px]"
            >
              {copiedJson ? (
                <Check className="h-3 w-3 text-[var(--success)]" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              <span>{copiedJson ? "Copied" : copyLabel}</span>
            </Button>
          )}
        </div>
      </div>

      {highlighted ? (
        <div
          className={cn(
            "overflow-auto p-3.5 font-mono text-xs leading-relaxed",
            maxHeightClass,
          )}
        >
          <pre
            className={cn(
              "table w-full",
              wrapLines ? "whitespace-pre-wrap break-words" : "whitespace-pre",
            )}
          >
            {highlighted}
          </pre>
        </div>
      ) : (
        <div className="px-4 py-8 text-center font-mono text-xs text-[var(--text-muted)]">
          {emptyText}
        </div>
      )}
    </div>
  );
}
