import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { CommandCenterDashboard } from "@/components/dashboard/CommandCenterDashboard";

export default function DashboardPage() {
  return (
    <ProtectedRoute>
      <CommandCenterDashboard />
    </ProtectedRoute>
  );
}
