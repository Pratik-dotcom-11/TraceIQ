"use client";

import { MotionConfig } from "framer-motion";
import { AuthProvider } from "@/components/providers/AuthProvider";
import { HistoryProvider } from "@/components/providers/HistoryProvider";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { ToastProvider } from "@/components/providers/ToastProvider";
import { BackendHealthProvider } from "@/hooks/useBackendHealth";

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <BackendHealthProvider>
              <HistoryProvider>{children}</HistoryProvider>
            </BackendHealthProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
