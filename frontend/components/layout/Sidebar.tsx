"use client";

import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { NAV_GROUPS } from "@/components/layout/nav";
import { Button } from "@/components/ui";
import { EASE_OUT_EXPO, SPRING_SNAPPY } from "@/components/ui/motion";
import type { BackendState } from "@/hooks/useBackendHealth";
import { cn } from "@/lib/utils";

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
  backend: BackendState;
}

function TraceIQMark() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="h-[18px] w-[18px]"
    >
      <defs>
        <linearGradient id="traceiqLogoGrad" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#8B5CF6" />
          <stop offset="100%" stopColor="#06B6D4" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="7" height="7" rx="1.5" stroke="url(#traceiqLogoGrad)" strokeWidth="1.85" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" stroke="url(#traceiqLogoGrad)" strokeOpacity="0.55" strokeWidth="1.75" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" stroke="url(#traceiqLogoGrad)" strokeOpacity="0.55" strokeWidth="1.75" />
      <path d="M14 17.5h7M17.5 14v7" stroke="url(#traceiqLogoGrad)" strokeWidth="1.85" strokeLinecap="round" />
    </svg>
  );
}

function SidebarContent({
  onNavigate,
  backend,
  showCloseButton,
  onCloseMobile,
  layoutPrefix = "desktop",
}: {
  onNavigate?: () => void;
  backend: BackendState;
  showCloseButton?: boolean;
  onCloseMobile?: () => void;
  layoutPrefix?: string;
}) {
  const pathname = usePathname();

  return (
    <div className="flex h-full flex-col bg-[var(--bg-sidebar)]">
      {/* Brand header */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-4">
        <Link
          href="/"
          onClick={onNavigate}
          className="group flex shrink-0 items-center gap-2.5 whitespace-nowrap text-[var(--text-primary)]"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--bg-surface)] shadow-[0_0_20px_-8px_rgba(139,92,246,0.65)] transition-shadow group-hover:shadow-[0_0_24px_-4px_rgba(6,182,212,0.55)]">
            <TraceIQMark />
          </span>
          <span className="font-[var(--font-display)] text-[15px] font-semibold tracking-[-0.02em]">
            Trace<span className="text-gradient-brand">IQ</span>
          </span>
        </Link>

        {showCloseButton && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>

      {/* Navigation groups */}
      <nav aria-label="Primary navigation" className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.title}>
            <p className="mb-2 px-2.5 text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
              {group.title}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = pathname === item.href;
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group relative flex items-center justify-between gap-2 whitespace-nowrap rounded-lg px-2.5 py-2 text-[13px] transition-colors duration-150",
                        active
                          ? "font-medium text-[var(--text-primary)]"
                          : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]/55 hover:text-[var(--text-primary)]",
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId={`${layoutPrefix}-sidebar-active`}
                          transition={SPRING_SNAPPY}
                          aria-hidden="true"
                          className="absolute inset-0 -z-0 rounded-lg border border-[var(--accent-border)] bg-[image:var(--gradient-card-hover)]"
                        />
                      )}
                      <span className="relative z-10 flex min-w-0 items-center gap-2.5">
                        <Icon
                          aria-hidden="true"
                          className={cn(
                            "h-4 w-4 shrink-0 transition-colors",
                            active
                              ? "text-[var(--accent-hover)]"
                              : "text-[var(--text-muted)] group-hover:text-[var(--text-secondary)]",
                          )}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.badge && (
                        <span
                          className={cn(
                            "relative z-10 shrink-0 font-mono text-[10px] tracking-tight",
                            active ? "text-[var(--accent-secondary)]" : "text-[var(--text-muted)]",
                          )}
                        >
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Bottom live backend telemetry */}
      <div className="shrink-0 border-t border-[var(--border-subtle)] p-3">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 px-3 py-2.5 shadow-[var(--shadow-xs)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              API Connection
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
              {backend.status === "online" ? (
                <>
                  <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--success)] opacity-75" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[var(--success)]" />
                  </span>
                  <span className="text-[var(--success)]">Online</span>
                </>
              ) : backend.status === "loading" ? (
                <span className="text-[var(--text-muted)]">Checking</span>
              ) : (
                <span className="text-[var(--warning)]">Offline</span>
              )}
            </span>
          </div>
          <p className="mt-1 truncate font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
            {backend.health
              ? `v${backend.health.version} · ${backend.health.environment}`
              : "same-origin /api"}
          </p>
        </div>
      </div>
    </div>
  );
}

export function Sidebar({ mobileOpen, onCloseMobile, backend }: SidebarProps) {
  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden w-60 shrink-0 border-r border-[var(--border-subtle)] lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:flex-col">
        <SidebarContent backend={backend} layoutPrefix="desktop" />
      </aside>

      {/* Mobile / Tablet slide-over drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
              onClick={onCloseMobile}
              className="fixed inset-0 bg-[#04060c]/70 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: -24, opacity: 0.6 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -24, opacity: 0 }}
              transition={SPRING_SNAPPY}
              className="relative z-10 flex w-64 max-w-[82vw] flex-col border-r border-[var(--border-default)] shadow-[var(--shadow-popover)]"
            >
              <SidebarContent
                backend={backend}
                showCloseButton
                onCloseMobile={onCloseMobile}
                onNavigate={onCloseMobile}
                layoutPrefix="mobile"
              />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
