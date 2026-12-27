"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { createContext, useCallback, useContext, useState } from "react";
import { SPRING_SNAPPY } from "@/components/ui/motion";
import { cn } from "@/lib/utils";

export type ToastVariant = "info" | "success" | "warning" | "error";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
  durationMs: number;
}

interface ToastContextValue {
  toast: (item: Omit<ToastItem, "id" | "durationMs"> & { durationMs?: number }) => void;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const VARIANT_STYLES: Record<
  ToastVariant,
  { icon: typeof Info; accent: string; bar: string; iconColor: string }
> = {
  info: {
    icon: Info,
    accent: "border-[var(--info)]/35",
    bar: "bg-[var(--info)]",
    iconColor: "text-[var(--info)]",
  },
  success: {
    icon: CheckCircle2,
    accent: "border-[var(--success)]/35",
    bar: "bg-[var(--success)]",
    iconColor: "text-[var(--success)]",
  },
  warning: {
    icon: AlertTriangle,
    accent: "border-[var(--warning)]/35",
    bar: "bg-[var(--warning)]",
    iconColor: "text-[var(--warning)]",
  },
  error: {
    icon: XCircle,
    accent: "border-[var(--danger)]/35",
    bar: "bg-[var(--danger)]",
    iconColor: "text-[var(--danger)]",
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const prefersReduced = useReducedMotion();
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    ({
      durationMs = 4500,
      ...item
    }: Omit<ToastItem, "id" | "durationMs"> & { durationMs?: number }) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setItems((prev) => [...prev.slice(-3), { ...item, id, durationMs }]);
      if (durationMs > 0) {
        window.setTimeout(() => dismiss(id), durationMs);
      }
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ toast, dismiss }}>
      {children}
      <div
        aria-live="polite"
        aria-label="Notifications"
        className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5"
      >
        <AnimatePresence mode="popLayout">
          {items.map((item) => {
            const style = VARIANT_STYLES[item.variant];
            const Icon = style.icon;
            return (
              <motion.div
                key={item.id}
                layout={!prefersReduced}
                role="status"
                initial={prefersReduced ? false : { opacity: 0, y: 18, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={prefersReduced ? undefined : { opacity: 0, x: 24, scale: 0.96 }}
                transition={prefersReduced ? { duration: 0 } : SPRING_SNAPPY}
                className={cn(
                  "glass-elevated pointer-events-auto relative flex items-start gap-3 overflow-hidden rounded-xl border p-3.5",
                  style.accent,
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn("absolute inset-y-0 left-0 w-[3px]", style.bar)}
                />
                <Icon className={cn("mt-0.5 ml-1 h-4 w-4 shrink-0", style.iconColor)} />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-[var(--text-primary)]">
                    {item.title}
                  </p>
                  {item.description && (
                    <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {item.description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(item.id)}
                  aria-label="Dismiss notification"
                  className="cursor-pointer rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>

                {/* Auto-dismiss countdown hairline */}
                {item.durationMs > 0 && !prefersReduced && (
                  <motion.span
                    aria-hidden="true"
                    initial={{ scaleX: 1 }}
                    animate={{ scaleX: 0 }}
                    transition={{ duration: item.durationMs / 1000, ease: "linear" }}
                    className={cn(
                      "pointer-events-none absolute inset-x-0 bottom-0 h-[2px] origin-left opacity-55",
                      style.bar,
                    )}
                  />
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}
