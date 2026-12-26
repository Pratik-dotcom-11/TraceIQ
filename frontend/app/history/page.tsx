import { History } from "lucide-react";
import { ModulePlaceholder } from "@/components/shared/ModulePlaceholder";

export default function HistoryPage() {
  return (
    <ModulePlaceholder
      title="Search & Retrieval History"
      endpoint="public.search_queries · public.retrieval_logs"
      endpointStatus="Schema Ready"
      description="Supabase PostgreSQL tables with owner-only Row-Level Security are deployed and verified. History replay UI will connect after user sign-in is enabled."
      emptyTitle="No persisted history available"
      emptyDescription="Sign in once Supabase Auth is configured in frontend/.env.local to view your private search history and retrieval logs."
      icon={History}
      capabilities={[
        "Paginated search_queries timeline with role & freshness filters",
        "Drill-down into ranked search_results per session",
        "Per-operation retrieval_logs latency audit trail",
        "Owner-only isolation enforced by Supabase RLS",
      ]}
    />
  );
}
