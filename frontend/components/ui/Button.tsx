"use client";

import { motion, useReducedMotion, type HTMLMotionProps } from "framer-motion";
import { Loader2 } from "lucide-react";
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { SPRING_SNAPPY } from "@/components/ui/motion";
import { cn } from "@/lib/utils";

export type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg" | "icon";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[image:var(--gradient-brand)] text-[var(--accent-fg)] border border-white/15 shadow-[var(--shadow-glow-accent)] hover:bg-[image:var(--gradient-brand-hover)] hover:brightness-110 font-semibold",
  secondary:
    "bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-default)] shadow-[var(--shadow-xs)] hover:bg-[var(--bg-surface-hover)] hover:border-[var(--accent-border)] font-medium",
  outline:
    "bg-transparent text-[var(--text-primary)] border border-[var(--border-default)] hover:bg-[var(--bg-surface-hover)]/70 hover:border-[var(--border-strong)] font-medium",
  ghost:
    "bg-transparent text-[var(--text-secondary)] border border-transparent hover:bg-[var(--bg-surface-hover)]/80 hover:text-[var(--text-primary)] font-medium",
  danger:
    "bg-[var(--danger-muted)] text-[var(--danger)] border border-[var(--danger)]/30 hover:bg-[var(--danger)]/20 hover:border-[var(--danger)]/45 font-medium",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs gap-1.5 rounded-lg",
  md: "h-10 px-4 text-sm gap-2 rounded-lg",
  lg: "h-11 px-5 text-sm gap-2 rounded-xl",
  icon: "h-9 w-9 p-0 rounded-lg justify-center",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    className,
    variant = "secondary",
    size = "md",
    loading = false,
    disabled,
    children,
    type = "button",
    ...props
  },
  ref,
) {
  const prefersReduced = useReducedMotion();
  const isDisabled = Boolean(disabled || loading);

  return (
    <motion.button
      ref={ref}
      type={type}
      disabled={isDisabled}
      whileTap={isDisabled || prefersReduced ? undefined : { scale: 0.97 }}
      whileHover={
        isDisabled || variant === "ghost" || prefersReduced ? undefined : { y: -1 }
      }
      transition={SPRING_SNAPPY}
      className={cn(
        "group relative inline-flex shrink-0 cursor-pointer items-center justify-center overflow-hidden whitespace-nowrap transition-[background-color,border-color,color,box-shadow,filter] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] disabled:pointer-events-none disabled:opacity-45",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...(props as HTMLMotionProps<"button">)}
    >
      {/* Subtle compositor sheen sweep across primary CTA on hover */}
      {variant === "primary" && !isDisabled && !prefersReduced && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 -left-full w-1/2 skew-x-[-20deg] bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.22),transparent)] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-[400%]"
        />
      )}
      {loading && <Loader2 className="relative z-10 h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
      <span className="relative z-10 inline-flex items-center gap-[inherit]">{children}</span>
    </motion.button>
  );
});
