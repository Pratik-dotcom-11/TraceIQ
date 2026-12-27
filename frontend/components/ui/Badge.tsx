import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export type BadgeVariant = "default" | "accent" | "success" | "warning" | "danger" | "outline";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  dot?: boolean;
  pulse?: boolean;
}

const VARIANT_CLASSES: Record<BadgeVariant, { container: string; dot: string }> = {
  default: {
    container: "bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-subtle)]",
    dot: "bg-[var(--text-muted)]",
  },
  accent: {
    container: "bg-[var(--accent-muted)] text-[var(--accent)] border-[var(--accent-border)]",
    dot: "bg-[var(--accent)]",
  },
  success: {
    container: "bg-[var(--success-muted)] text-[var(--success)] border-[var(--success)]/25",
    dot: "bg-[var(--success)]",
  },
  warning: {
    container: "bg-[var(--warning-muted)] text-[var(--warning)] border-[var(--warning)]/25",
    dot: "bg-[var(--warning)]",
  },
  danger: {
    container: "bg-[var(--danger-muted)] text-[var(--danger)] border-[var(--danger)]/25",
    dot: "bg-[var(--danger)]",
  },
  outline: {
    container: "bg-transparent text-[var(--text-secondary)] border-[var(--border-default)]",
    dot: "bg-[var(--text-muted)]",
  },
};

export function Badge({
  className,
  variant = "default",
  dot = false,
  pulse = false,
  children,
  ...props
}: BadgeProps) {
  const styles = VARIANT_CLASSES[variant];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium leading-4 whitespace-nowrap tabular-nums",
        styles.container,
        className,
      )}
      {...props}
    >
      {dot && (
        <span className="relative flex h-1.5 w-1.5 shrink-0" aria-hidden="true">
          {pulse && (
            <span
              className={cn(
                "absolute inline-flex h-full w-full animate-ping rounded-full opacity-75",
                styles.dot,
              )}
            />
          )}
          <span className={cn("relative inline-flex h-1.5 w-1.5 rounded-full", styles.dot)} />
        </span>
      )}
      {children}
    </span>
  );
}
