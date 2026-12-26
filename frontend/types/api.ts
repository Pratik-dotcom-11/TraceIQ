/* -------------------------------------------------------------------------- */
/* Health & Status                                                             */
/* -------------------------------------------------------------------------- */
export interface DependencyReadiness {
  supabase_configured: boolean;
  gemini_configured: boolean;
  tavily_configured: boolean;
}

export interface HealthResponse {
  status: "ok";
  service: string;
  version: string;
  environment: string;
  timestamp: string;
  dependencies: DependencyReadiness;
  request_id: string;
}

export interface ComponentStatus {
  configured: boolean;
  status: "ok" | "degraded" | "unconfigured" | "error";
  reachable: boolean | null;
  latency_ms: number | null;
  message: string | null;
}

export interface StatusResponse {
  status: "ok" | "degraded";
  service: string;
  version: string;
  environment: string;
  uptime_seconds: number;
  timestamp: string;
  components: Record<string, ComponentStatus>;
  config: Record<string, unknown>;
  request_id: string;
}

/* -------------------------------------------------------------------------- */
/* Error Envelope                                                              */
/* -------------------------------------------------------------------------- */
export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
    request_id?: string;
  };
}

/* -------------------------------------------------------------------------- */
/* FIND (POST /api/v1/find)                                                    */
/* -------------------------------------------------------------------------- */
export type FindRole =
  | "research_agent"
  | "coding_agent"
  | "business_agent"
  | "news_agent"
  | "academic_agent"
  | "general_agent";

export type FindFreshness = "24h" | "7d" | "30d" | "90d" | "1y" | "all";
export type DateStatus = "verified" | "estimated" | "missing" | "unknown";
export type SourceType =
  | "web"
  | "docs"
  | "research"
  | "news"
  | "gov"
  | "edu"
  | "blog"
  | "forum"
  | "unknown";

export interface FindRequest {
  query: string;
  role: FindRole;
  freshness: FindFreshness;
  max_results?: number;
  page?: number;
  page_size?: number;
  include_domains?: string[];
  exclude_domains?: string[];
}

export interface FindScoreBreakdown {
  semantic_relevance: number;
  query_coverage: number;
  source_quality: number;
  freshness: number;
  date_verification: number;
  composite_score: number;
}

export interface FindResultItem {
  title: string;
  url: string;
  publication_date: string | null;
  date_status: DateStatus;
  trust_score: number;
  relevance_score: number;
  why_it_fits: string;
  source_type: SourceType;
  score_breakdown: FindScoreBreakdown;
}

export interface FindPagination {
  page: number;
  page_size: number;
  total_results: number;
  total_pages: number;
  has_next: boolean;
  has_prev: boolean;
}

export interface FindMeta {
  execution_time_ms: number;
  cache_hit: boolean;
  degraded_mode: boolean;
  degraded_reasons: string[];
  search_id: string | null;
  persisted: boolean;
  queries_executed: string[];
  raw_candidates_count: number;
  deduplicated_count: number;
  role_weights: Record<string, number>;
}

export interface FindResponse {
  request_id: string;
  query: string;
  normalized_query: string;
  role: FindRole;
  freshness: FindFreshness;
  intent_summary: string;
  results: FindResultItem[];
  pagination: FindPagination;
  meta: FindMeta;
}

/* -------------------------------------------------------------------------- */
/* INSPECT (POST /api/v1/inspect)                                              */
/* -------------------------------------------------------------------------- */
export type SliceType = "section" | "table" | "chart";
export type PageExtractionStatus =
  | "pending"
  | "extracted"
  | "partial"
  | "failed"
  | "js_required";
export type SliceExtractionStatus = "extracted" | "partial" | "unavailable";

export interface InspectRequest {
  url: string;
  query?: string | null;
  force_refresh?: boolean;
}

export interface HeadingNode {
  level: number;
  text: string;
}

export interface InspectWarning {
  code: string;
  message: string;
}

export interface PageSliceSummary {
  slice_id: string;
  heading: string;
  type: SliceType;
  position: number;
  short_description: string;
  relevance_score: number;
  extraction_status: SliceExtractionStatus;
}

export interface InspectSourceMetadata {
  url: string;
  canonical_url: string;
  domain: string;
  description: string | null;
  author: string | null;
  publication_date: string | null;
  date_status: DateStatus;
  language: string | null;
  http_status: number | null;
  content_type: string | null;
  raw_bytes: number;
  estimated_full_page_tokens: number;
  content_hash: string;
  extracted_at: string;
  expires_at: string;
}

export interface InspectResponse {
  request_id: string;
  snapshot_id: string;
  page_title: string | null;
  extraction_status: PageExtractionStatus;
  metadata: InspectSourceMetadata;
  heading_hierarchy: HeadingNode[];
  slices: PageSliceSummary[];
  warnings: InspectWarning[];
  cache_hit: boolean;
  execution_time_ms: number;
}

/* -------------------------------------------------------------------------- */
/* OPEN (POST /api/v1/open)                                                    */
/* -------------------------------------------------------------------------- */
export type DataStatus = "available" | "empty" | "partial" | "unavailable";

export interface OpenRequest {
  url: string;
  slice_id: string;
  expected_content_hash?: string | null;
  snapshot_id?: string | null;
  verify_live?: boolean;
}

export interface ChartDataset {
  label: string | null;
  data: Array<number | string | null>;
  unit: string | null;
  metadata: Record<string, unknown>;
}

export interface OpenBaseResponse {
  request_id: string;
  slice_id: string;
  heading: string;
  source_url: string;
  retrieval_timestamp: string;
  snapshot_id: string;
  content_hash: string;
  data_status: DataStatus;
  extraction_status: SliceExtractionStatus;
  unavailable_reason: string | null;
  cache_hit: boolean;
  execution_time_ms: number;
}

export interface SectionSliceResponse extends OpenBaseResponse {
  type: "section";
  text: string | null;
}

export interface TableSliceResponse extends OpenBaseResponse {
  type: "table";
  columns: string[] | null;
  rows: string[][] | null;
  caption: string | null;
}

export interface ChartSliceResponse extends OpenBaseResponse {
  type: "chart";
  chart_type: string | null;
  labels: string[] | null;
  datasets: ChartDataset[] | null;
  unit: string | null;
}

export type OpenResponse =
  | SectionSliceResponse
  | TableSliceResponse
  | ChartSliceResponse;

/* -------------------------------------------------------------------------- */
/* Account & Owned History (/api/v1/me, /api/v1/history/*)                     */
/* -------------------------------------------------------------------------- */
export interface ProfileResponse {
  id: string;
  email: string;
  full_name: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface SearchHistoryItem {
  id: string;
  query: string;
  role: string;
  freshness: string;
  status: string;
  execution_time_ms: number | null;
  created_at: string;
}

export interface SearchHistoryListResponse {
  items: SearchHistoryItem[];
  total: number;
  request_id: string;
}

export interface RetrievalHistoryItem {
  id: string;
  operation: string;
  url: string | null;
  slice_id: string | null;
  status: string;
  execution_time_ms: number | null;
  created_at: string;
  snapshot_valid: boolean;
  snapshot_id: string | null;
  content_hash: string | null;
  snapshot_expires_at: string | null;
}

export interface RetrievalHistoryListResponse {
  items: RetrievalHistoryItem[];
  total: number;
  request_id: string;
}

/* -------------------------------------------------------------------------- */
/* Benchmarks (/api/v1/benchmarks/*)                                           */
/* -------------------------------------------------------------------------- */
export type JudgmentLabel = "relevant" | "partially_relevant" | "not_relevant";

export interface BenchmarkTestCase {
  id: string;
  query: string;
  role: FindRole;
  freshness: FindFreshness;
  expected_relevant_sources: string[];
  expected_relevant_section: string | null;
  expected_slice_type: SliceType | null;
  expected_evidence: string;
  evaluation_criteria: string[];
  human_relevance_label: JudgmentLabel | null;
}

export interface BenchmarkDatasetResponse {
  dataset_version: string;
  name: string;
  description: string;
  dataset_sha256: string;
  total_queries: number;
  role_counts: Record<string, number>;
  slice_type_counts: Record<string, number>;
  queries: BenchmarkTestCase[];
}

export interface AutomaticQueryMetrics {
  precision_at_5: number | null;
  recall_at_5: number | null;
  ndcg_at_5: number | null;
  slice_retrieval_accuracy: number | null;
  freshness_compliance: number | null;
  source_metadata_coverage: number | null;
  find_latency_ms: number | null;
  inspect_latency_ms: number | null;
  open_latency_ms: number | null;
  total_retrieval_latency_ms: number | null;
  baseline_latency_ms: number | null;
  tokens_returned: number | null;
  baseline_tokens_returned: number | null;
  content_reduction_pct: number | null;
}

export interface HumanJudgment {
  status: "pending_review" | "reviewed";
  relevance_label: JudgmentLabel | null;
  evidence_accurate: boolean | null;
  notes: string | null;
  reviewed_at: string | null;
}

export interface BenchmarkFailureRecord {
  stage: string;
  error_code: string;
  error_message: string;
}

export interface BenchmarkCaseResult {
  query_id: string;
  query: string;
  role: FindRole;
  freshness: FindFreshness;
  expected_slice_type: SliceType | null;
  expected_relevant_section: string | null;
  has_ground_truth: boolean;
  status: "completed" | "partial" | "failed";
  selected_url: string | null;
  selected_slice_id: string | null;
  selected_slice_type: SliceType | null;
  selected_slice_data_status: string | null;
  automatic_metrics: AutomaticQueryMetrics;
  human_judgment: HumanJudgment;
  failures: BenchmarkFailureRecord[];
}

export interface BenchmarkAggregateMetrics {
  total_cases: number;
  completed_cases: number;
  partial_cases: number;
  failed_cases: number;
  unlabeled_ground_truth_cases: number;
  automatic: Record<string, number | null>;
  baseline: Record<string, number | null>;
  human_judgments: Record<string, number | null>;
  environment: Record<string, unknown>;
}

export interface BenchmarkRunResponse {
  id: string;
  benchmark_name: string;
  dataset_version: string;
  dataset_sha256: string;
  created_at: string;
  persisted: boolean;
  metrics: BenchmarkAggregateMetrics;
  results: BenchmarkCaseResult[];
  request_id: string;
}

export interface BenchmarkRunSummary {
  id: string;
  benchmark_name: string;
  created_at: string;
  metrics: Partial<BenchmarkAggregateMetrics>;
  total_results: number;
}

export interface BenchmarkRunListResponse {
  items: BenchmarkRunSummary[];
  total: number;
  request_id: string;
}
