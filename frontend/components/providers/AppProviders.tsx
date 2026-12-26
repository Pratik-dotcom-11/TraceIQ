"use client";

import { HistoryProvider } from "@/components/providers/HistoryProvider";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { ToastProvider } from "@/components/providers/ToastProvider";

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <ToastProvider>
        <HistoryProvider>{children}</HistoryProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
