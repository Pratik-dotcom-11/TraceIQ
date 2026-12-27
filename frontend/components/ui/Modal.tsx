"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { DURATION, EASE_OUT_EXPO, SPRING_SNAPPY } from "@/components/ui/motion";
import { cn } from "@/lib/utils";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  className,
}: ModalProps) {
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            aria-hidden="true"
            initial={prefersReduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReduced ? undefined : { opacity: 0 }}
            transition={{ duration: prefersReduced ? 0 : DURATION.fast, ease: EASE_OUT_EXPO }}
            onClick={onClose}
            className="absolute inset-0 bg-[#04060c]/72 backdrop-blur-md"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
            initial={prefersReduced ? false : { opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? undefined : { opacity: 0, scale: 0.96, y: 6 }}
            transition={prefersReduced ? { duration: 0 } : SPRING_SNAPPY}
            className={cn(
              "glass-elevated relative z-10 w-full max-w-lg overflow-hidden rounded-2xl",
              className,
            )}
          >
            {/* Subtle top specular accent hairline */}
            <div
              aria-hidden="true"
              className="h-[1px] w-full bg-[image:var(--gradient-brand)] opacity-65"
            />
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] px-5 py-4">
              <div className="min-w-0">
                <h2
                  id="modal-title"
                  className="font-[var(--font-display)] text-base font-semibold tracking-tight text-[var(--text-primary)]"
                >
                  {title}
                </h2>
                {description && (
                  <p className="mt-1 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                    {description}
                  </p>
                )}
              </div>
              <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close modal">
                <X className="h-4 w-4" />
              </Button>
            </div>

            <motion.div
              initial={prefersReduced ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: prefersReduced ? 0 : 0.2, delay: prefersReduced ? 0 : 0.04, ease: EASE_OUT_EXPO }}
              className="max-h-[68vh] overflow-y-auto px-5 py-4"
            >
              {children}
            </motion.div>

            {footer && (
              <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)]/55 px-5 py-3.5">
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
