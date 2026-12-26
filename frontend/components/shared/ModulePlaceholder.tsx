import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowRight } from "lucide-react";
import { Badge, Button, Card, CardContent, EmptyState } from "@/components/ui";

interface ModulePlaceholderProps {
  title: string;
  endpoint: string;
  endpointStatus: "Ready" | "Schema Ready" | "Planned";
  description: string;
  emptyTitle: string;
  emptyDescription: string;
  icon: LucideIcon;
  capabilities: string[];
}

export function ModulePlaceholder({
  title,
  endpoint,
  endpointStatus,
  description,
  emptyTitle,
  emptyDescription,
  icon,
  capabilities,
}: ModulePlaceholderProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={endpointStatus === "Ready" ? "success" : "accent"} dot>
              {endpointStatus}
            </Badge>
            <code className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
              {endpoint}
            </code>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            {title}
          </h2>
          <p className="max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
            {description}
          </p>
        </div>

        <Link href="/design-system">
          <Button variant="secondary" size="sm">
            Design System
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </Link>
      </div>

      <EmptyState
        icon={icon}
        title={emptyTitle}
        description={emptyDescription}
      />

      <Card>
        <CardContent className="p-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Planned Surface Capabilities
          </h3>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {capabilities.map((cap) => (
              <li
                key={cap}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 px-3 py-2 text-xs text-[var(--text-secondary)]"
              >
                {cap}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
