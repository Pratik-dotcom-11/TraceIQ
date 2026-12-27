import type { InspectResponse, PageSliceSummary } from "@/types/api";

export type GraphNodeKind =
  | "source"
  | "query"
  | "heading"
  | "section"
  | "table"
  | "chart"
  | "warning";

export interface GraphNode {
  id: string;
  kind: GraphNodeKind;
  label: string;
  subtitle: string;
  position: [number, number, number];
  radius: number;
  color: string;
  meta: Record<string, string>;
  slice?: PageSliceSummary;
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  relation: string;
}

export interface InspectGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export const NODE_CATEGORY_META: Record<
  GraphNodeKind,
  { label: string; color: string }
> = {
  source: { label: "Source Page", color: "#F8FAFC" },
  query: { label: "Focus Query", color: "#A78BFA" },
  heading: { label: "Outline Heading", color: "#6366F1" },
  section: { label: "Section Slice", color: "#8B5CF6" },
  table: { label: "Table Slice", color: "#06B6D4" },
  chart: { label: "Chart Slice", color: "#10B981" },
  warning: { label: "Extraction Warning", color: "#F59E0B" },
};

/**
 * Builds a deterministic 3D relationship graph strictly from verified
 * InspectResponse backend fields (no fabricated relationships or nodes).
 */
export function buildInspectGraph(
  data: InspectResponse,
  focusQuery?: string | null,
): InspectGraph {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];

  // 1. Center Source Node
  nodes.push({
    id: "source-root",
    kind: "source",
    label: data.page_title || data.metadata.domain,
    subtitle: data.metadata.url,
    position: [0, 0, 0],
    radius: 0.34,
    color: NODE_CATEGORY_META.source.color,
    meta: {
      Domain: data.metadata.domain,
      Status: data.extraction_status,
      "Snapshot ID": data.snapshot_id,
      "Content Hash": `${data.metadata.content_hash.slice(0, 14)}…`,
    },
  });

  // 2. Optional Focus Query Node (real input parameter when provided)
  const trimmedQuery = focusQuery?.trim();
  if (trimmedQuery) {
    nodes.push({
      id: "focus-query",
      kind: "query",
      label: trimmedQuery,
      subtitle: "Investigation focus query",
      position: [0, 2.35, 0.45],
      radius: 0.24,
      color: NODE_CATEGORY_META.query.color,
      meta: {
        Role: "Relevance target",
        Query: trimmedQuery,
      },
    });
    edges.push({
      id: "e-query-source",
      from: "focus-query",
      to: "source-root",
      relation: "investigates",
    });
  }

  // 3. Heading Hierarchy Nodes (cap at 18 for crisp performance & readability)
  const headings = data.heading_hierarchy.slice(0, 18);
  const headingNodeByText = new Map<string, string>();
  const lastNodeAtLevel = new Map<number, string>();

  headings.forEach((h, idx) => {
    const id = `heading-${idx}`;
    const angle = (idx / Math.max(1, headings.length)) * Math.PI * 2 - Math.PI / 2;
    const radius = 1.9 + Math.min(h.level - 1, 3) * 0.25;
    const y = (h.level === 1 ? 0.65 : h.level === 2 ? 0.15 : -0.35) + Math.sin(idx * 1.3) * 0.22;

    nodes.push({
      id,
      kind: "heading",
      label: h.text,
      subtitle: `Heading H${h.level}`,
      position: [Math.cos(angle) * radius, y, Math.sin(angle) * radius],
      radius: Math.max(0.14, 0.22 - (h.level - 1) * 0.025),
      color: NODE_CATEGORY_META.heading.color,
      meta: {
        Level: `H${h.level}`,
        Heading: h.text,
      },
    });

    headingNodeByText.set(h.text.trim().toLowerCase(), id);

    // Connect to closest parent heading level if available, otherwise root source
    let parentId = "source-root";
    for (let lvl = h.level - 1; lvl >= 1; lvl--) {
      const candidate = lastNodeAtLevel.get(lvl);
      if (candidate) {
        parentId = candidate;
        break;
      }
    }
    lastNodeAtLevel.set(h.level, id);

    edges.push({
      id: `e-head-${id}`,
      from: parentId,
      to: id,
      relation: parentId === "source-root" ? "contains_heading" : "sub_section",
    });
  });

  // 4. Addressable Evidence Slices (cap at 24 for clear spatial readability)
  const slices = data.slices.slice(0, 24);
  slices.forEach((slice, idx) => {
    const id = `slice-${slice.slice_id}`;
    const angle = (idx / Math.max(1, slices.length)) * Math.PI * 2 + 0.22;
    const ringRadius = 3.25 + (idx % 2) * 0.55;
    const yOffset = ((idx % 5) - 2) * 0.42;

    const kind: GraphNodeKind =
      slice.type === "table" ? "table" : slice.type === "chart" ? "chart" : "section";

    nodes.push({
      id,
      kind,
      label: slice.heading || slice.slice_id,
      subtitle: `${slice.slice_id} · ${slice.type}`,
      position: [
        Math.cos(angle) * ringRadius,
        yOffset,
        Math.sin(angle) * ringRadius,
      ],
      radius: 0.17 + Math.min(0.11, slice.relevance_score * 0.12),
      color: NODE_CATEGORY_META[kind].color,
      meta: {
        "Slice ID": slice.slice_id,
        Type: slice.type,
        "Extraction Status": slice.extraction_status,
        Relevance: `${Math.round(slice.relevance_score * 100)}%`,
        Position: String(slice.position),
      },
      slice,
    });

    // Connect slice to matching heading if exact match exists, else source-root
    const matchedHeading = headingNodeByText.get(slice.heading.trim().toLowerCase());
    edges.push({
      id: `e-slice-${slice.slice_id}`,
      from: matchedHeading ?? "source-root",
      to: id,
      relation: matchedHeading ? "extracts_slice" : "contains_slice",
    });

    // If focus query was supplied and backend scored this slice >= 0.45 relevance, link query -> slice
    if (trimmedQuery && slice.relevance_score >= 0.45) {
      edges.push({
        id: `e-query-slice-${slice.slice_id}`,
        from: "focus-query",
        to: id,
        relation: `relevance_${Math.round(slice.relevance_score * 100)}pct`,
      });
    }
  });

  // 5. Extraction Warning Nodes (real backend warnings)
  data.warnings.slice(0, 8).forEach((warn, idx) => {
    const id = `warning-${idx}`;
    const angle = (idx / Math.max(1, data.warnings.length)) * Math.PI * 2 + Math.PI / 4;
    const radius = 1.65;
    nodes.push({
      id,
      kind: "warning",
      label: warn.code,
      subtitle: warn.message,
      position: [Math.cos(angle) * radius, -1.75, Math.sin(angle) * radius],
      radius: 0.19,
      color: NODE_CATEGORY_META.warning.color,
      meta: {
        Code: warn.code,
        Message: warn.message,
      },
    });
    edges.push({
      id: `e-warn-${idx}`,
      from: "source-root",
      to: id,
      relation: "flagged_warning",
    });
  });

  return { nodes, edges };
}
