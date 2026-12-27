"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { DURATION, EASE_OUT_EXPO, SPRING_GENTLE } from "@/components/ui/motion";
import { cn } from "@/lib/utils";

export interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: 10, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: prefersReduced ? 0 : DURATION.base, ease: EASE_OUT_EXPO }}
      className={cn(
        "relative flex flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-[var(--border-default)] bg-[var(--bg-subtle)]/25 px-6 py-12 text-center",
        className,
      )}
    >
      <div className="relative flex h-12 w-12 items-center justify-center">
        {!prefersReduced && (
          <motion.span
            aria-hidden="true"
            animate={{ scale: [1, 1.32, 1], opacity: [0.32, 0.06, 0.32] }}
            transition={{ duration: 4.2, repeat: Infinity, ease: "easeInOut" }}
            className="absolute inset-0 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-muted)]"
          />
        )}
        <motion.div
          whileHover={prefersReduced ? undefined : { y: -2, scale: 1.05 }}
          transition={SPRING_GENTLE}
          className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--accent-hover)] shadow-[var(--shadow-xs)]"
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </motion.div>
      </div>
      <h3 className="mt-4 text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
      <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-[var(--text-secondary)]">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </motion.div>
  );
}
