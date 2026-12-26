import { Search } from "lucide-react";
import { ModulePlaceholder } from "@/components/shared/ModulePlaceholder";

export default function SearchPage() {
  return (
    <ModulePlaceholder
      title="Find — Intelligent Source Discovery"
      endpoint="POST /api/v1/find"
      endpointStatus="Ready"
      description="The backend FIND engine is live and tested. This interactive UI will connect query understanding, role targeting, freshness filtering, and transparent credibility scoring in the next frontend phase."
      emptyTitle="No live search executed yet"
      emptyDescription="TraceIQ never displays fake search results. Once wired to the interactive form and your API keys, live ranked URLs will render here."
      icon={Search}
      capabilities={[
        "Role-aware query planning (research, coding, business, news, academic)",
        "Freshness filters (24h, 7d, 30d, 90d, 1y, all)",
        "Transparent trust, relevance, and date-status badges",
        "One-click handoff to Inspect for any returned URL",
      ]}
    />
  );
}
