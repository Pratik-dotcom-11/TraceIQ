"use client";

import { motion } from "framer-motion";
import {
  Bell,
  ChevronRight,
  LogIn,
  LogOut,
  Menu,
  PanelLeftOpen,
  Search,
  User,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { findNavItem, NAV_GROUPS } from "@/components/layout/nav";
import { useAuth } from "@/components/providers/AuthProvider";
import {
  Button,
  Dropdown,
  DropdownItem,
  EASE_OUT_EXPO,
  Input,
  Modal,
  ThemeToggle,
  Tooltip,
} from "@/components/ui";
import type { BackendState } from "@/hooks/useBackendHealth";

interface TopNavProps {
  onOpenMobile: () => void;
  mobileOpen?: boolean;
  sidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
  backend: BackendState;
}

function findGroupTitle(pathname: string): string | null {
  for (const group of NAV_GROUPS) {
    if (group.items.some((item) => item.href === pathname)) {
      return group.title;
    }
  }
  return null;
}

export function TopNav({
  onOpenMobile,
  mobileOpen = false,
  sidebarCollapsed = false,
  onToggleSidebar,
  backend,
}: TopNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { configured: supabaseReady, user, profile, signOut } = useAuth();
  const current = findNavItem(pathname);
  const groupTitle = findGroupTitle(pathname);
  const [commandOpen, setCommandOpen] = useState(false);
  const [filter, setFilter] = useState("");

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((open) => !open);
      }
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  const allItems = NAV_GROUPS.flatMap((group) => group.items);
  const filteredItems = allItems.filter(
    (item) =>
      item.label.toLowerCase().includes(filter.toLowerCase()) ||
      item.description.toLowerCase().includes(filter.toLowerCase()),
  );

  // Build real, honest notifications strictly from live backend readiness.
  const notifications: Array<{
    id: string;
    title: string;
    detail: string;
    variant: "info" | "warning" | "success";
  }> = [];

  if (backend.status === "offline") {
    notifications.push({
      id: "backend-offline",
      title: "Backend API unreachable",
      detail: backend.error ?? "Start FastAPI with npm run dev:backend.",
      variant: "warning",
    });
  } else if (backend.health) {
    const missing: string[] = [];
    if (!backend.health.dependencies.supabase_configured) missing.push("Supabase");
    if (!backend.health.dependencies.gemini_configured) missing.push("Gemini");
    if (!backend.health.dependencies.tavily_configured) missing.push("Tavily");
    if (missing.length > 0) {
      notifications.push({
        id: "missing-keys",
        title: "Integrations awaiting credentials",
        detail: `${missing.join(", ")} not configured in backend/.env.`,
        variant: "info",
      });
    } else {
      notifications.push({
        id: "all-configured",
        title: "All integrations configured",
        detail: "Supabase, Gemini, and Tavily credentials are detected.",
        variant: "success",
      });
    }
  }

  return (
    <>
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/82 px-3 backdrop-blur-xl sm:gap-4 sm:px-6 lg:px-8">
        {/* Left: Drawer / Expand trigger + Breadcrumbs + Page Title */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
          <Button
            variant="ghost"
            size="icon"
            onClick={onOpenMobile}
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation-drawer"
            className="lg:hidden"
          >
            <Menu className="h-4 w-4" />
          </Button>

          {sidebarCollapsed && onToggleSidebar && (
            <Tooltip content="Expand sidebar" side="bottom">
              <Button
                variant="ghost"
                size="icon"
                onClick={onToggleSidebar}
                aria-label="Expand sidebar"
                className="hidden text-[var(--text-muted)] hover:text-[var(--text-primary)] lg:inline-flex"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </Button>
            </Tooltip>
          )}

          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px]">
            <Link
              href="/dashboard"
              className="hidden whitespace-nowrap text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] sm:inline"
            >
              Workspace
            </Link>
            {groupTitle && (
              <>
                <ChevronRight
                  className="hidden h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]/60 sm:inline"
                  aria-hidden="true"
                />
                <span className="hidden whitespace-nowrap text-[var(--text-muted)] md:inline">
                  {groupTitle}
                </span>
              </>
            )}
            <ChevronRight
              className="hidden h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]/60 sm:inline"
              aria-hidden="true"
            />
            <motion.h1
              key={pathname}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
              className="truncate font-[var(--font-display)] text-sm font-semibold tracking-[-0.015em] text-[var(--text-primary)]"
            >
              {current?.label ?? "TraceIQ"}
            </motion.h1>
            {current?.description && (
              <span className="hidden truncate border-l border-[var(--border-subtle)] pl-2.5 text-xs text-[var(--text-muted)] xl:inline">
                {current.description}
              </span>
            )}
          </nav>
        </div>

        {/* Right: Quick Search + Theme Toggle + Notifications + Account */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="hidden h-8 cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)]/85 px-3 text-xs text-[var(--text-muted)] transition-[border-color,color,box-shadow] duration-150 hover:border-[var(--accent-border)] hover:text-[var(--text-primary)] hover:shadow-[var(--shadow-focus-accent)] md:inline-flex"
          >
            <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Jump to page...</span>
            <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
              ⌘K
            </kbd>
          </button>

          <Button
            variant="ghost"
            size="icon"
            onClick={() => setCommandOpen(true)}
            aria-label="Quick navigate"
            className="md:hidden"
          >
            <Search className="h-4 w-4" />
          </Button>

          <Tooltip content="Toggle theme" side="bottom">
            <ThemeToggle />
          </Tooltip>

          {/* Notifications dropdown (strictly real runtime notices) */}
          <Dropdown
            trigger={
              <Tooltip content="System notices" side="bottom">
                <Button variant="ghost" size="icon" aria-label="Notifications" className="relative">
                  <Bell className="h-4 w-4" />
                  {notifications.length > 0 && backend.status !== "loading" && (
                    <motion.span
                      aria-hidden="true"
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ type: "spring", stiffness: 450, damping: 24 }}
                      className={`absolute right-2 top-2 h-1.5 w-1.5 rounded-full ${
                        backend.status === "offline"
                          ? "bg-[var(--warning)]"
                          : "bg-[var(--accent-secondary)]"
                      }`}
                    />
                  )}
                </Button>
              </Tooltip>
            }
            className="w-72 p-2"
          >
            <div className="flex items-center justify-between px-2 py-1.5">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                System Notices
              </span>
              <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                {notifications.length}
              </span>
            </div>
            <div className="mt-1 space-y-1 border-t border-[var(--border-subtle)] pt-1.5">
              {notifications.length === 0 ? (
                <p className="px-2 py-3 text-center text-xs text-[var(--text-muted)]">
                  Checking system status...
                </p>
              ) : (
                notifications.map((notice, idx) => (
                  <motion.div
                    key={notice.id}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16, delay: idx * 0.04, ease: EASE_OUT_EXPO }}
                    className="rounded-lg bg-[var(--bg-subtle)] px-2.5 py-2"
                  >
                    <p className="text-xs font-medium text-[var(--text-primary)]">
                      {notice.title}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      {notice.detail}
                    </p>
                  </motion.div>
                ))
              )}
            </div>
          </Dropdown>

          {/* User profile dropdown */}
          <Dropdown
            trigger={
              <button
                type="button"
                aria-label="Account menu"
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-[border-color,color,box-shadow] duration-150 hover:border-[var(--accent-border)] hover:text-[var(--text-primary)] hover:shadow-[var(--shadow-focus-accent)]"
              >
                <User className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            }
            className="w-56"
          >
            <div className="border-b border-[var(--border-subtle)] px-2.5 py-2">
              <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                {user
                  ? profile?.full_name || user.email || "Authenticated User"
                  : supabaseReady
                    ? "Not signed in"
                    : "Local Developer"}
              </p>
              <p className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                {user
                  ? user.email
                  : supabaseReady
                    ? "Sign in to sync history"
                    : "Auth env pending"}
              </p>
            </div>
            <div className="pt-1">
              <DropdownItem onClick={() => router.push("/settings")}>
                Account Settings
              </DropdownItem>
              <DropdownItem onClick={() => router.push("/history")}>
                My History
              </DropdownItem>
              {user ? (
                <DropdownItem
                  destructive
                  onClick={async () => {
                    await signOut();
                    router.push("/login");
                  }}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </DropdownItem>
              ) : (
                <DropdownItem onClick={() => router.push("/login")}>
                  <LogIn className="h-3.5 w-3.5" />
                  Sign in
                </DropdownItem>
              )}
            </div>
          </Dropdown>
        </div>
      </header>

      <Modal
        open={commandOpen}
        onClose={() => {
          setCommandOpen(false);
          setFilter("");
        }}
        title="Quick Navigate"
        description="Jump across TraceIQ workspace views."
      >
        <Input
          autoFocus
          placeholder="Search pages..."
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          leftIcon={<Search className="h-3.5 w-3.5" />}
        />
        <ul className="mt-3 space-y-0.5">
          {filteredItems.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => {
                    setCommandOpen(false);
                    setFilter("");
                  }}
                  className="group flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-[13px] transition-colors hover:bg-[var(--accent-muted)]"
                >
                  <span className="flex items-center gap-2.5 whitespace-nowrap text-[var(--text-primary)]">
                    <Icon
                      className="h-4 w-4 shrink-0 text-[var(--accent-hover)] transition-transform group-hover:scale-105"
                      aria-hidden="true"
                    />
                    <span className="font-medium">{item.label}</span>
                  </span>
                  <span className="hidden truncate text-xs text-[var(--text-muted)] sm:inline">
                    {item.description}
                  </span>
                </Link>
              </li>
            );
          })}
          {filteredItems.length === 0 && (
            <li className="px-3 py-6 text-center text-xs text-[var(--text-muted)]">
              No matching pages found.
            </li>
          )}
        </ul>
      </Modal>
    </>
  );
}
