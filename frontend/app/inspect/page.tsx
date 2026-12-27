"use client";

import { Suspense } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { InspectWorkspace } from "@/components/inspect/InspectWorkspace";
import { SkeletonCard } from "@/components/ui";

export default function InspectPage() {
  return (
    <ProtectedRoute>
      <Suspense fallback={<SkeletonCard />}>
        <InspectWorkspace />
      </Suspense>
    </ProtectedRoute>
  );
}
