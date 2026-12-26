import { FileCode2 } from "lucide-react";
import { ModulePlaceholder } from "@/components/shared/ModulePlaceholder";

export default function OpenPage() {
  return (
    <ModulePlaceholder
      title="Open — Exact Slice Viewer"
      endpoint="POST /api/v1/open"
      endpointStatus="Ready"
      description="The backend OPEN engine is live and connected directly to INSPECT snapshots. This view will render structured sections, header-preserving tables, and verified chart datasets."
      emptyTitle="No slice opened yet"
      emptyDescription="Select a slice_id from Inspect to retrieve only the requested content with hash verification, empty-vs-unavailable clarity, and source attribution."
      icon={FileCode2}
      capabilities={[
        "Structured section, table, and chart rendering (XSS-safe)",
        "Explicit empty vs. unavailable status distinction",
        "Snapshot expiry and content-hash mismatch warnings",
        "Source URL, snapshot ID, and retrieval latency readouts",
      ]}
    />
  );
}
