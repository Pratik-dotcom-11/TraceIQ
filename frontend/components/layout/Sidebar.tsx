"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search, X } from "lucide-react";
import { NAV_GROUPS } from "@/components/layout/nav";
import { Badge, Button } from "@/components/ui";
import type { BackendState } from "@/hooks/useBackendHealth";
import { cn } from "@/lib/utils";

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
  backend: BackendState;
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
      <div className="flex h-14 items-center justify-between border-b border-[var(--border-subtle)] px-4">
        <Link
          href="/"
          onClick={onNavigate}
          className="flex items-center gap-2.5 text-[var(--text-primary)]"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-muted)] text-[var(--accent)]">
            <Search className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="leading-tight">
            <p className="text-sm font-semibold tracking-tight">TraceIQ</p>
            <p className="font-mono text-[10px] text-[var(--text-muted)]">Agent Search Engine</p>
          </div>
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
      <nav aria-label="Primary navigation" className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.title}>
            <p className="mb-1.5 px-2.5 font-mono text-[10px] font-medium uppercase tracking-widest text-[var(--text-muted)]">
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
                        "group flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors duration-150",
                        active
                          ? "bg-[var(--accent-muted)] text-[var(--text-primary)]"
                          : "text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]",
                      )}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon
                          aria-hidden="true"
                          className={cn(
                            "h-4 w-4 transition-colors",
                            active
                              ? "text-[var(--accent)]"
                              : "text-[var(--text-muted)] group-hover:text-[var(--text-secondary)]",
                          )}
                        />
                        {item.label}
                      </span>
                      {item.badge && (
                        <span
                          className={cn(
                            "rounded px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wide",
                            active
                              ? "bg-[var(--accent)]/20 text-[var(--accent)]"
                              : "bg-[var(--bg-subtle)] text-[var(--text-muted)]",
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

      {/* Bottom API status indicator */}
      <div className="border-t border-[var(--border-subtle)] p-3">
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              Backend API
            </span>
            {backend.status === "online" ? (
              <Badge variant="success" dot pulse>
                Online
              </Badge>
            ) : backend.status === "loading" ? (
              <Badge variant="default" dot>
                Checking
              </Badge>
            ) : (
              <Badge variant="warning" dot>
                Offline
              </Badge>
            )}
          </div>
          <p className="mt-1 truncate font-mono text-[10px] text-[var(--text-muted)]">
            {backend.health ? `v${backend.health.version} · ${backend.health.environment}` : "localhost:8000"}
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
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
          />
          <aside className="relative z-10 flex w-64 max-w-[82vw] flex-col border-r border-[var(--border-default)] shadow-[var(--shadow-popover)]">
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
