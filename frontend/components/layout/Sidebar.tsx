"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { NAV_GROUPS } from "@/components/layout/nav";
import { Button } from "@/components/ui";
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
      className="h-[18px] w-[18px] text-[var(--accent)]"
    >
      <rect x="3" y="3" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.75" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.75" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.75" />
      <path d="M14 17.5h7M17.5 14v7" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  );
}

function SidebarContent({
  onNavigate,
  backend,
  showCloseButton,
  onCloseMobile,
}: {
  onNavigate?: () => void;
  backend: BackendState;
  showCloseButton?: boolean;
  onCloseMobile?: () => void;
}) {
  const pathname = usePathname();

  return (
    <div className="flex h-full flex-col bg-[var(--bg-sidebar)]">
      {/* Brand header */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-4">
        <Link
          href="/"
          onClick={onNavigate}
          className="group flex items-center gap-2.5 text-[var(--text-primary)] whitespace-nowrap shrink-0"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] transition-colors group-hover:border-[var(--accent-border)]">
            <TraceIQMark />
          </span>
          <span className="font-[var(--font-display)] text-[15px] font-semibold tracking-[-0.02em]">
            TraceIQ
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
            <p className="mb-2 px-2.5 text-[11px] font-medium text-[var(--text-muted)]">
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
                        "group flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-[13px] transition-[background-color,color,border-color] duration-150 whitespace-nowrap",
                        active
                          ? "bg-[var(--bg-surface-hover)] font-medium text-[var(--text-primary)]"
                          : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]/60 hover:text-[var(--text-primary)]",
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon
                          aria-hidden="true"
                          className={cn(
                            "h-4 w-4 shrink-0 transition-colors",
                            active
                              ? "text-[var(--accent)]"
                              : "text-[var(--text-muted)] group-hover:text-[var(--text-secondary)]",
                          )}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.badge && (
                        <span
                          className={cn(
                            "shrink-0 font-mono text-[10px] tracking-tight",
                            active ? "text-[var(--accent)]" : "text-[var(--text-muted)]",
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
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5">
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
          <p className="mt-1 truncate font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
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
        <SidebarContent backend={backend} />
      </aside>

      {/* Mobile / Tablet slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            aria-hidden="true"
            onClick={onCloseMobile}
            className="fixed inset-0 bg-black/65 backdrop-blur-sm"
          />
          <aside className="animate-drawer-in relative z-10 flex w-64 max-w-[82vw] flex-col border-r border-[var(--border-default)] shadow-[var(--shadow-popover)]">
            <SidebarContent
              backend={backend}
              showCloseButton
              onCloseMobile={onCloseMobile}
              onNavigate={onCloseMobile}
            />
          </aside>
        </div>
      )}
    </>
  );
}
