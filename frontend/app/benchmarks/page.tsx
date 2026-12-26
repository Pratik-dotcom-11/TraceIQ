import { Activity } from "lucide-react";
import { ModulePlaceholder } from "@/components/shared/ModulePlaceholder";

export default function BenchmarksPage() {
  return (
    <ModulePlaceholder
      title="Benchmarks & Performance Metrics"
      endpoint="public.benchmark_runs"
      endpointStatus="Schema Ready"
      description="Evaluate real TraceIQ retrieval accuracy, latency, and token savings against full-page HTML baselines. Zero synthetic chart values are displayed."
      emptyTitle="No benchmark runs recorded"
      emptyDescription="Once evaluation runs are saved to benchmark_runs, comparative charts and accuracy tables will render here using the shared ChartCard and Table primitives."
      icon={Activity}
      capabilities={[
        "Token reduction comparison (full HTML vs. exact slice)",
        "Table cell & chart dataset fidelity scoring",
        "p50 / p95 latency across find, inspect, and open",
        "Side-by-side comparison across benchmark runs",
      ]}
    />
  );
}
