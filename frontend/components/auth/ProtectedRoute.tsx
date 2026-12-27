"use client";

import { usePathname, useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { useEffect } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { SkeletonCard } from "@/components/ui";

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { configured, loading, user } = useAuth();

  useEffect(() => {
    if (!configured || loading || user) return;
    const next = encodeURIComponent(pathname || "/dashboard");
    router.replace(`/login?next=${next}`);
  }, [configured, loading, user, pathname, router]);

  if (loading) {
    return (
      <div className="space-y-4">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  // When Supabase Auth isn't configured locally, show a clear, honest banner
  // (never silently fabricate a logged-in user).
  if (!configured) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-[var(--warning)]/25 bg-[var(--warning-muted)] px-4 py-2.5 text-xs text-[var(--text-secondary)]">
          <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--warning)]" aria-hidden="true" />
          <span className="font-medium text-[var(--warning)]">Local Dev Mode</span>
          <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
          <span>
            Supabase Auth env vars are not set in{" "}
            <code className="font-mono text-[var(--text-primary)]">frontend/.env.local</code>.
            Route protection activates automatically once configured.
          </span>
        </div>
        {children}
      </div>
    );
  }

  if (!user) {
    return <SkeletonCard />;
  }

  return <>{children}</>;
}
