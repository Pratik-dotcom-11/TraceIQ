import { Suspense } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { DiscoveryWorkspace } from "@/components/search/DiscoveryWorkspace";
import { SkeletonCard } from "@/components/ui";

export default function SearchPage() {
  return (
    <ProtectedRoute>
      <Suspense fallback={<SkeletonCard />}>
        <DiscoveryWorkspace />
      </Suspense>
    </ProtectedRoute>
  );
}
