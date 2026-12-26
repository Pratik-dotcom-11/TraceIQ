import { Layers } from "lucide-react";
import { ModulePlaceholder } from "@/components/shared/ModulePlaceholder";

export default function InspectPage() {
  return (
    <ModulePlaceholder
      title="Inspect — Webpage Structure Mapper"
      endpoint="POST /api/v1/inspect"
      endpointStatus="Ready"
      description="The backend SSRF-hardened INSPECT engine is live and tested. This page will visualize heading outlines, slice types, extraction warnings, and relevance scores."
      emptyTitle="No webpage inspected yet"
      emptyDescription="Submit a target URL once the interactive inspector form is connected to view addressable sections, tables, and chart candidates."
      icon={Layers}
      capabilities={[
        "Heading hierarchy tree and metadata provenance",
        "Typed slice badges (section, table, chart)",
        "Honest warnings for paywalls, JS-only SPAs, and unavailable charts",
        "Direct Open trigger for any valid slice_id",
      ]}
    />
  );
}
