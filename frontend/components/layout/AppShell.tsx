"use client";

import { useState } from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopNav } from "@/components/layout/TopNav";
import { useBackendHealth } from "@/hooks/useBackendHealth";

export function AppShell({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const backend = useBackendHealth();

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-[var(--accent)] focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-[var(--accent-fg)]"
      >
        Skip to main content
      </a>

      <Sidebar
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        backend={backend}
      />

      <div className="flex min-h-screen flex-col lg:pl-60">
        <TopNav onOpenMobile={() => setMobileOpen(true)} backend={backend} />

        <main
          id="main-content"
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8"
        >
          {children}
        </main>

        <footer className="border-t border-[var(--border-subtle)] px-4 py-4 sm:px-6">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[var(--text-muted)]">
            <span>TraceIQ · Progressive-Disclosure Agent Search Engine</span>
            <span>Hack the Flame 2.0 · API v1</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
