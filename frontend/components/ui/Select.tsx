"use client";

import { ChevronDown } from "lucide-react";
import { forwardRef, useId, type SelectHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  error?: string;
  options: SelectOption[];
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { className, label, hint, error, options, id, ...props },
  ref,
) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const helperId = `${selectId}-helper`;

  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label
          htmlFor={selectId}
          className="block text-xs font-medium tracking-tight text-[var(--text-secondary)]"
        >
          {label}
        </label>
      )}
      <div className="relative">
        <select
          ref={ref}
          id={selectId}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={hint || error ? helperId : undefined}
          className={cn(
            "h-10 w-full cursor-pointer appearance-none rounded-lg border bg-[var(--bg-secondary)]/85 pl-3.5 pr-9 text-sm text-[var(--text-primary)] shadow-[var(--shadow-xs)] transition-[border-color,background-color,box-shadow] duration-150 focus:outline-none",
            error
              ? "border-[var(--danger)]/65 focus:border-[var(--danger)] focus:shadow-[var(--shadow-focus-danger)]"
              : "border-[var(--border-default)] hover:border-[var(--border-strong)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] focus:shadow-[var(--shadow-focus-accent)]",
            className,
          )}
          {...props}
        >
          {options.map((option) => (
            <option
              key={option.value}
              value={option.value}
              disabled={option.disabled}
              className="bg-[var(--bg-surface)] text-[var(--text-primary)]"
            >
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
        />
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
