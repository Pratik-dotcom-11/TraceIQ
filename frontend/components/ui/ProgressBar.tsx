"use client";

import { motion, useReducedMotion } from "framer-motion";
import { EASE_OUT_EXPO } from "@/components/ui/motion";
import { cn } from "@/lib/utils";

export interface ProgressBarProps {
  value?: number;
  indeterminate?: boolean;
  label?: string;
  statusText?: string;
  size?: "xs" | "sm" | "md";
  className?: string;
}

const HEIGHT_CLASS: Record<NonNullable<ProgressBarProps["size"]>, string> = {
  xs: "h-1",
  sm: "h-1.5",
  md: "h-2",
};

export function ProgressBar({
  value = 0,
  indeterminate = false,
  label,
  statusText,
  size = "sm",
  className,
}: ProgressBarProps) {
  const prefersReduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, value));

  return (
    <div className={cn("w-full space-y-1.5", className)}>
      {(label || statusText) && (
        <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
          {label && <span className="text-[var(--text-secondary)]">{label}</span>}
          {statusText && (
            <span className="font-mono text-[11px] font-medium text-[var(--text-primary)]">
              {statusText}
            </span>
          )}
        </div>
      )}

      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={indeterminate ? undefined : Math.round(clamped)}
        className={cn(
          "relative w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]",
          HEIGHT_CLASS[size],
        )}
      >
        {indeterminate ? (
          <div
            className={cn(
              "h-full w-2/5 rounded-full bg-[image:var(--gradient-brand)]",
              prefersReduced ? "w-full opacity-55" : "animate-progress-indeterminate",
            )}
          />
        ) : (
          <motion.div
            initial={prefersReduced ? false : { scaleX: 0 }}
            animate={{ scaleX: clamped / 100 }}
            transition={{
              duration: prefersReduced ? 0 : 0.45,
              ease: EASE_OUT_EXPO,
            }}
            className="h-full w-full origin-left rounded-full bg-[image:var(--gradient-brand)]"
          />
        )}
      </div>
    </div>
  );
}
