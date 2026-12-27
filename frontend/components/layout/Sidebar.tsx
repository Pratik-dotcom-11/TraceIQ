"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  LogIn,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  User,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { NAV_GROUPS } from "@/components/layout/nav";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button, Tooltip } from "@/components/ui";
import { EASE_OUT_EXPO, SPRING_SNAPPY } from "@/components/ui/motion";
import type { BackendState } from "@/hooks/useBackendHealth";
import { cn } from "@/lib/utils";

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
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
      className="h-[18px] w-[18px] shrink-0"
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
  collapsed = false,
  onToggleCollapse,
  onNavigate,
  backend,
  showCloseButton,
  onCloseMobile,
  layoutPrefix = "desktop",
}: {
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
  backend: BackendState;
  showCloseButton?: boolean;
  onCloseMobile?: () => void;
  layoutPrefix?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { configured: supabaseReady, user, profile, signOut } = useAuth();

  const displayName = user
    ? profile?.full_name || user.email?.split("@")[0] || "Authenticated"
    : supabaseReady
      ? "Guest Session"
      : "Local Developer";

  const displaySub = user
    ? user.email || "Signed in"
    : supabaseReady
      ? "Sign in to sync"
      : "Local dev mode";

  const initials = (displayName[0] || "T").toUpperCase();

  return (
    <div className="flex h-full flex-col bg-[var(--bg-sidebar)] select-none">
      {/* Brand header + collapse control */}
      <div
        className={cn(
          "flex h-14 shrink-0 items-center border-b border-[var(--border-subtle)]",
          collapsed ? "justify-center px-2" : "justify-between px-4",
        )}
      >
        <Link
          href="/"
          onClick={onNavigate}
          aria-label="TraceIQ Home"
          className="group flex shrink-0 items-center gap-2.5 whitespace-nowrap text-[var(--text-primary)]"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--bg-surface)] shadow-[0_0_20px_-8px_rgba(139,92,246,0.65)] transition-shadow group-hover:shadow-[0_0_24px_-4px_rgba(6,182,212,0.55)]">
            <TraceIQMark />
          </span>
          {!collapsed && (
            <motion.span
              initial={{ opacity: 0, x: -4 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -4 }}
              transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
              className="font-[var(--font-display)] text-[15px] font-semibold tracking-[-0.02em]"
            >
              Trace<span className="text-gradient-brand">IQ</span>
            </motion.span>
          )}
        </Link>

        {showCloseButton ? (
          <Button
            variant="ghost"
            size="icon"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </Button>
        ) : (
          onToggleCollapse &&
          !collapsed && (
            <Tooltip content="Collapse sidebar" side="right">
              <Button
                variant="ghost"
                size="icon"
                onClick={onToggleCollapse}
                aria-label="Collapse sidebar"
                className="h-7 w-7 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <PanelLeftClose className="h-3.5 w-3.5" />
              </Button>
            </Tooltip>
          )
        )}
      </div>

      {/* Expand button when collapsed */}
      {collapsed && onToggleCollapse && (
        <div className="flex justify-center border-b border-[var(--border-subtle)] py-2">
          <Tooltip content="Expand sidebar" side="right">
            <Button
              variant="ghost"
              size="icon"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              className="h-8 w-8 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </Button>
          </Tooltip>
        </div>
      )}

      {/* Navigation groups */}
      <nav
        aria-label="Primary navigation"
        className={cn(
          "flex-1 overflow-y-auto overflow-x-hidden py-4",
          collapsed ? "space-y-4 px-2" : "space-y-5 px-3",
        )}
      >
        {NAV_GROUPS.map((group, groupIdx) => (
          <div key={group.title}>
            {!collapsed ? (
              <p className="mb-1.5 px-2.5 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
                {group.title}
              </p>
            ) : (
              groupIdx > 0 && (
                <div
                  aria-hidden="true"
                  className="mx-auto mb-2.5 h-px w-6 bg-[var(--border-subtle)]"
                />
              )
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = pathname === item.href;
                const Icon = item.icon;
                const linkNode = (
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group relative flex items-center rounded-lg py-2 text-[13px] transition-all duration-150 whitespace-nowrap",
                      collapsed ? "justify-center px-0" : "justify-between gap-2 px-2.5",
                      active
                        ? "font-medium text-[var(--text-primary)]"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                    )}
                  >
                    {/* Subtle hover glow backdrop */}
                    {!active && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 rounded-lg bg-[radial-gradient(circle_at_left,rgba(139,92,246,0.14),rgba(6,182,212,0.06)_70%,transparent)] opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                      />
                    )}

                    {/* Spring-animated active background pill & left accent rail */}
                    {active && (
                      <motion.span
                        layoutId={`${layoutPrefix}-sidebar-active`}
                        transition={SPRING_SNAPPY}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-lg border border-[var(--accent-border)] bg-[image:var(--gradient-card-hover)] shadow-[0_0_20px_-8px_rgba(139,92,246,0.45)]"
                      >
                        <span className="absolute inset-y-1.5 left-0 w-[2.5px] rounded-full bg-[image:var(--gradient-brand)]" />
                      </motion.span>
                    )}

                    <span
                      className={cn(
                        "relative z-10 flex min-w-0 items-center",
                        collapsed ? "justify-center" : "gap-2.5",
                      )}
                    >
                      <Icon
                        aria-hidden="true"
                        className={cn(
                          "h-4 w-4 shrink-0 transition-all duration-150",
                          active
                            ? "text-[var(--accent-hover)] drop-shadow-[0_0_8px_rgba(139,92,246,0.55)]"
                            : "text-[var(--text-muted)] group-hover:scale-105 group-hover:text-[var(--accent-secondary)]",
                        )}
                      />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </span>

                    {!collapsed && item.badge && (
                      <span
                        className={cn(
                          "relative z-10 shrink-0 rounded px-1.5 py-0.5 font-mono text-[9.5px] font-medium tracking-tight",
                          active
                            ? "bg-[var(--accent-secondary-muted)] text-[var(--accent-secondary)]"
                            : "text-[var(--text-muted)]",
                        )}
                      >
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );

                return (
                  <li key={item.href}>
                    {collapsed ? (
                      <Tooltip content={item.label} side="right">
                        {linkNode}
                      </Tooltip>
                    ) : (
                      linkNode
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Bottom stack: Live API telemetry + User profile section */}
      <div
        className={cn(
          "shrink-0 space-y-2 border-t border-[var(--border-subtle)]",
          collapsed ? "p-2" : "p-3",
        )}
      >
        {/* API Connection readout */}
        {collapsed ? (
          <Tooltip
            content={
              backend.status === "online"
                ? `API Online (${backend.health?.environment ?? "ready"})`
                : backend.status === "loading"
                  ? "Checking API..."
                  : "API Offline (same-origin /api)"
            }
            side="right"
          >
            <div className="flex h-9 w-full items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80">
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  backend.status === "online"
                    ? "bg-[var(--success)]"
                    : backend.status === "loading"
                      ? "bg-[var(--text-muted)]"
                      : "bg-[var(--warning)]",
                )}
              />
            </div>
          </Tooltip>
        ) : (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 px-3 py-2 shadow-[var(--shadow-xs)]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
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
            <p className="mt-0.5 truncate font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
              {backend.health
                ? `v${backend.health.version} · ${backend.health.environment}`
                : "same-origin /api"}
            </p>
          </div>
        )}

        {/* User Profile Card */}
        {collapsed ? (
          <Tooltip content={`${displayName} · Settings`} side="right">
            <Link
              href="/settings"
              onClick={onNavigate}
              aria-label="Account Settings"
              className="flex h-9 w-full items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-elevated)] font-[var(--font-display)] text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent-border)]"
            >
              {user ? initials : <User className="h-3.5 w-3.5 text-[var(--text-secondary)]" />}
            </Link>
          </Tooltip>
        ) : (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)]/85 px-2.5 py-2">
            <Link
              href="/settings"
              onClick={onNavigate}
              className="group flex min-w-0 flex-1 items-center gap-2.5"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[image:var(--gradient-card-hover)] font-[var(--font-display)] text-xs font-semibold text-[var(--text-primary)]">
                {user ? initials : <User className="h-3.5 w-3.5 text-[var(--accent-hover)]" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-hover)]">
                  {displayName}
                </p>
                <p className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                  {displaySub}
                </p>
              </div>
            </Link>

            {user ? (
              <Tooltip content="Sign out" side="top">
                <button
                  type="button"
                  aria-label="Sign out"
                  onClick={async () => {
                    await signOut();
                    router.push("/login");
                  }}
                  className="cursor-pointer rounded-md p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--danger-muted)] hover:text-[var(--danger)]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </Tooltip>
            ) : (
              <Tooltip content={supabaseReady ? "Sign in" : "Account settings"} side="top">
                <Link
                  href={supabaseReady ? "/login" : "/settings"}
                  onClick={onNavigate}
                  aria-label={supabaseReady ? "Sign in" : "Account settings"}
                  className="rounded-md p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                >
                  {supabaseReady ? (
                    <LogIn className="h-3.5 w-3.5" />
                  ) : (
                    <Settings className="h-3.5 w-3.5" />
                  )}
                </Link>
              </Tooltip>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  backend,
}: SidebarProps) {
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (!mobileOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseMobile();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileOpen, onCloseMobile]);

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 72 : 252 }}
        transition={prefersReduced ? { duration: 0 } : SPRING_SNAPPY}
        className="hidden shrink-0 border-r border-[var(--border-subtle)] lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:flex-col"
      >
        <SidebarContent
          collapsed={collapsed}
          onToggleCollapse={onToggleCollapse}
          backend={backend}
          layoutPrefix="desktop"
        />
      </motion.aside>

      {/* Mobile / Tablet slide-over drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div
            id="mobile-navigation-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Workspace navigation"
            className="fixed inset-0 z-50 flex lg:hidden"
          >
            <motion.div
              aria-hidden="true"
              initial={prefersReduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={prefersReduced ? undefined : { opacity: 0 }}
              transition={{ duration: prefersReduced ? 0 : 0.18, ease: EASE_OUT_EXPO }}
              onClick={onCloseMobile}
              className="fixed inset-0 bg-[#04060c]/72 backdrop-blur-sm"
            />
            <motion.aside
              initial={prefersReduced ? false : { x: -28, opacity: 0.6 }}
              animate={{ x: 0, opacity: 1 }}
              exit={prefersReduced ? undefined : { x: -28, opacity: 0 }}
              transition={prefersReduced ? { duration: 0 } : SPRING_SNAPPY}
              className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-[var(--border-default)] shadow-[var(--shadow-popover)]"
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
