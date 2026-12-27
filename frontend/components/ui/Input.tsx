"use client";

import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  leftIcon?: ReactNode;
  rightSlot?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, label, hint, error, leftIcon, rightSlot, id, ...props },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const helperId = `${inputId}-helper`;

  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-xs font-medium tracking-tight text-[var(--text-secondary)]"
        >
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3 text-[var(--text-muted)] transition-colors"
          >
            {leftIcon}
          </span>
        )}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={hint || error ? helperId : undefined}
          className={cn(
            "h-10 w-full rounded-lg border bg-[var(--bg-secondary)]/85 px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] shadow-[var(--shadow-xs)] transition-[border-color,background-color,box-shadow] duration-150 focus:outline-none",
            error
              ? "border-[var(--danger)]/65 focus:border-[var(--danger)] focus:shadow-[var(--shadow-focus-danger)]"
              : "border-[var(--border-default)] hover:border-[var(--border-strong)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] focus:shadow-[var(--shadow-focus-accent)]",
            Boolean(leftIcon) && "pl-9",
            Boolean(rightSlot) && "pr-10",
            className,
          )}
          {...props}
        />
        {rightSlot && <span className="absolute right-2 flex items-center">{rightSlot}</span>}
      </div>
      {(error || hint) && (
        <p
          id={helperId}
          className={cn(
            "text-xs",
            error ? "text-[var(--danger)]" : "text-[var(--text-muted)]",
          )}
        >
          {error ?? hint}
        </p>
      )}
    </div>
  );
});
