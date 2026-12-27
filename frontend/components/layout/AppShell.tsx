"use client";

import { motion } from "framer-motion";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopNav } from "@/components/layout/TopNav";
import { DURATION, EASE_OUT_EXPO } from "@/components/ui/motion";
import { useBackendHealth } from "@/hooks/useBackendHealth";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const backend = useBackendHealth();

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
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-[var(--accent)] focus:px-3 py-2 text-xs font-semibold text-[var(--accent-fg)]"
      >
        Skip to main content
      </a>

      <Sidebar
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        backend={backend}
      />

      <div className="surface-ambient flex min-h-screen flex-col lg:pl-60">
        <TopNav onOpenMobile={() => setMobileOpen(true)} backend={backend} />

        <motion.main
          id="main-content"
          key={pathname}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: DURATION.base, ease: EASE_OUT_EXPO }}
          className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-7 sm:px-6 sm:py-9 lg:px-8"
        >
          {children}
        </motion.main>

        <footer className="border-t border-[var(--border-subtle)] px-4 py-4 sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
            <span>TraceIQ · Precision Agent Search Engine</span>
            <span className="font-mono text-[11px] tabular-nums">API v1</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
