"use client";

import { Suspense } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { EvidenceViewerWorkspace } from "@/components/open/EvidenceViewerWorkspace";
import { SkeletonCard } from "@/components/ui";

export default function OpenPage() {
  return (
    <ProtectedRoute>
      <Suspense fallback={<SkeletonCard />}>
        <EvidenceViewerWorkspace />
      </Suspense>
    </ProtectedRoute>
  );
}
