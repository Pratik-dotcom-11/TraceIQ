"use client";

import { KeyRound, Palette, ShieldCheck } from "lucide-react";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ThemeToggle,
} from "@/components/ui";
import { useTheme } from "@/components/providers/ThemeProvider";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { API_BASE_URL } from "@/lib/api";

export default function SettingsPage() {
  const { theme } = useTheme();
  const supabaseReady = isSupabaseConfigured();

  return (
    <div className="space-y-6">
      <div>
        <Badge variant="outline">Workspace Configuration</Badge>
        <h2 className="mt-3 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          Settings
        </h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Client-safe preferences and environment readiness. API keys and secrets are never
          stored in the browser or database tables.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Palette className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              <CardTitle>Appearance</CardTitle>
            </div>
            <CardDescription>
              Dark theme is default. Choice persists locally in your browser.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between pt-4">
            <span className="text-xs text-[var(--text-secondary)]">
              Active theme:{" "}
              <code className="font-mono font-medium text-[var(--text-primary)]">{theme}</code>
            </span>
            <ThemeToggle />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[var(--success)]" aria-hidden="true" />
              <CardTitle>Environment Readiness</CardTitle>
            </div>
            <CardDescription>
              Public frontend connection status (no credentials displayed).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 pt-4 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--text-secondary)]">Backend API URL</span>
              <code className="truncate font-mono text-[11px] text-[var(--text-primary)]">
                {API_BASE_URL}
              </code>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--text-secondary)]">Supabase Client</span>
              <Badge variant={supabaseReady ? "success" : "default"} dot>
                {supabaseReady ? "configured" : "pending env"}
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            <CardTitle>Credential Security Notice</CardTitle>
          </div>
          <CardDescription>
            Gemini, Tavily, and Supabase service-role secrets belong strictly inside{" "}
            <code className="font-mono">backend/.env</code> and are never exposed to client
            code.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
