"use client";

import { motion, useReducedMotion } from "framer-motion";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopNav } from "@/components/layout/TopNav";
import { DURATION, EASE_OUT_EXPO } from "@/components/ui/motion";
import { useBackendHealth } from "@/hooks/useBackendHealth";
import { cn } from "@/lib/utils";

const SIDEBAR_STORAGE_KEY = "traceiq-sidebar-collapsed";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const prefersReduced = useReducedMotion();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const backend = useBackendHealth();

  useEffect(() => {
    try {
      const saved = localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === "true") setCollapsed(true);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage access errors
      }
      return next;
    });
  }

  // Render the cinematic landing page full-screen without the workspace sidebar chrome.
  if (pathname === "/") {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-[var(--accent)] focus:px-3 focus:py-2 text-xs font-semibold text-[var(--accent-fg)]"
        >
          Skip to main content
        </a>
        {children}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Subtle route transition progress shimmer */}
      {!prefersReduced && (
        <motion.div
          key={`route-beam-${pathname}`}
          aria-hidden="true"
          initial={{ scaleX: 0, opacity: 0.9 }}
          animate={{ scaleX: 1, opacity: 0 }}
          transition={{ duration: 0.52, ease: EASE_OUT_EXPO }}
          className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2px] origin-left bg-[image:var(--gradient-brand)]"
        />
      )}

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-[var(--accent)] focus:px-3 focus:py-2 text-xs font-semibold text-[var(--accent-fg)]"
      >
        Skip to main content
      </a>

      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={toggleCollapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        backend={backend}
      />

      <div
        className={cn(
          "surface-ambient flex min-h-screen flex-col transition-[padding-left] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]",
          collapsed ? "lg:pl-[72px]" : "lg:pl-[252px]",
        )}
      >
        <TopNav
          onOpenMobile={() => setMobileOpen(true)}
          mobileOpen={mobileOpen}
          sidebarCollapsed={collapsed}
          onToggleSidebar={toggleCollapsed}
          backend={backend}
        />

        <div className="flex-1">
          <motion.main
            id="main-content"
            key={pathname}
            initial={prefersReduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: prefersReduced ? 0 : DURATION.base, ease: EASE_OUT_EXPO }}
            className="mx-auto w-full max-w-[1280px] px-4 py-7 sm:px-6 sm:py-9 lg:px-10"
          >
            {children}
          </motion.main>
        </div>

        <footer className="border-t border-[var(--border-subtle)] px-4 py-4 sm:px-6 lg:px-10">
          <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
            <span>TraceIQ · Precision Agent Search Engine</span>
            <span className="font-mono text-[11px] tabular-nums">API v1</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
