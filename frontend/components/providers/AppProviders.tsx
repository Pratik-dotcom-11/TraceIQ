"use client";

import { AuthProvider } from "@/components/providers/AuthProvider";
import { HistoryProvider } from "@/components/providers/HistoryProvider";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { ToastProvider } from "@/components/providers/ToastProvider";

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <HistoryProvider>{children}</HistoryProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
