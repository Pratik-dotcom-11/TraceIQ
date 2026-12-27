import { ApiClientError, DISPLAY_API_BASE_URL, getAbsoluteApiUrl } from "@/lib/api";
import type {
  FindFreshness,
  FindRequest,
  FindRole,
  InspectRequest,
  OpenRequest,
} from "@/types/api";

export type PlaygroundTab = "find" | "inspect" | "open";

export const ROLE_OPTIONS: Array<{ value: FindRole; label: string }> = [
  { value: "research_agent", label: "Research Agent (research_agent)" },
  { value: "coding_agent", label: "Coding Agent (coding_agent)" },
  { value: "business_agent", label: "Business Agent (business_agent)" },
  { value: "news_agent", label: "News Agent (news_agent)" },
  { value: "academic_agent", label: "Academic Agent (academic_agent)" },
  { value: "general_agent", label: "General Agent (general_agent)" },
];

export const FRESHNESS_OPTIONS: Array<{ value: FindFreshness; label: string }> = [
  { value: "all", label: "Any time (all)" },
  { value: "24h", label: "Past 24 hours (24h)" },
  { value: "7d", label: "Past 7 days (7d)" },
  { value: "30d", label: "Past 30 days (30d)" },
  { value: "90d", label: "Past 90 days (90d)" },
  { value: "1y", label: "Past year (1y)" },
];

export interface ExamplePreset<T> {
  id: string;
  label: string;
  badge: string;
  description: string;
  payload: T;
}

export const FIND_EXAMPLES: ExamplePreset<FindRequest>[] = [
  {
    id: "find-mcp",
    label: "MCP Architecture Docs",
    badge: "coding_agent",
    description: "Discover official documentation and engineering references.",
    payload: {
      query: "Model Context Protocol specification and tool schema",
      role: "coding_agent",
      freshness: "1y",
    },
  },
  {
    id: "find-ai-safety",
    label: "AI Benchmark Research",
    badge: "research_agent",
    description: "Prioritizes authoritative research and primary benchmarks.",
    payload: {
      query: "LLM retrieval augmented generation evaluation benchmarks",
      role: "research_agent",
      freshness: "90d",
    },
  },
  {
    id: "find-news",
    label: "Recent AI Policy Updates",
    badge: "news_agent",
    description: "Focuses on recent news with stricter freshness weighting.",
    payload: {
      query: "AI inference chip export regulations update",
      role: "news_agent",
      freshness: "30d",
    },
  },
];

export const INSPECT_EXAMPLES: ExamplePreset<InspectRequest>[] = [
  {
    id: "inspect-python-json",
    label: "Python json Docs",
    badge: "Docs + Tables",
    description: "Inspects structured documentation headings and conversion tables.",
    payload: {
      url: "https://docs.python.org/3/library/json.html",
      query: "JSONDecoder and Python type conversion table",
    },
  },
  {
    id: "inspect-wiki-http",
    label: "Wikipedia HTTP Status Codes",
    badge: "Headings + Tables",
    description: "Rich heading hierarchy and multiple structured HTML tables.",
    payload: {
      url: "https://en.wikipedia.org/wiki/List_of_HTTP_status_codes",
      query: "4xx client error status codes",
    },
  },
  {
    id: "inspect-fastapi",
    label: "FastAPI Official Docs",
    badge: "Sections",
    description: "Clean technical page outline with addressable section slices.",
    payload: {
      url: "https://fastapi.tiangolo.com/",
      query: "FastAPI performance and features",
    },
  },
];

export const OPEN_EXAMPLES: ExamplePreset<OpenRequest>[] = [
  {
    id: "open-section",
    label: "First Content Section",
    badge: "section_001",
    description: "Retrieves the first extracted prose section from an inspected URL.",
    payload: {
      url: "https://docs.python.org/3/library/json.html",
      slice_id: "section_001",
    },
  },
  {
    id: "open-table",
    label: "First Structured Table",
    badge: "table_001",
    description: "Retrieves headers and rows for the first extracted table slice.",
    payload: {
      url: "https://docs.python.org/3/library/json.html",
      slice_id: "table_001",
    },
  },
  {
    id: "open-wiki-table",
    label: "HTTP Status Table",
    badge: "table_001",
    description: "Retrieves a structured table slice from Wikipedia HTTP status codes.",
    payload: {
      url: "https://en.wikipedia.org/wiki/List_of_HTTP_status_codes",
      slice_id: "table_001",
    },
  },
];

export interface ErrorExplanation {
  title: string;
  summary: string;
  causes: string[];
  resolution: string;
  severity: "warning" | "danger";
}

const ERROR_EXPLANATIONS: Record<string, ErrorExplanation> = {
  NETWORK_ERROR: {
    title: "Backend API Unreachable",
    summary: `The browser could not connect to ${DISPLAY_API_BASE_URL}.`,
    causes: [
      "The FastAPI backend server is not running locally.",
      "NEXT_PUBLIC_API_BASE_URL points to an unreachable host or wrong port.",
      "CORS policy blocked the browser request from this origin.",
    ],
    resolution:
      "Start FastAPI (e.g. uvicorn app.main:app --reload --port 8000) and confirm /api/v1/health responds.",
    severity: "warning",
  },
  VALIDATION_ERROR: {
    title: "Request Schema Validation Failed (HTTP 422)",
    summary: "One or more input fields violated the FastAPI Pydantic request contract.",
    causes: [
      "FIND query is shorter than 2 non-whitespace characters or exceeds 1000 characters.",
      "INSPECT or OPEN URL is missing http:// or https:// scheme or host.",
      "OPEN slice_id does not match lowercase alphanumeric + underscore format (e.g. section_001).",
    ],
    resolution:
      "Check the highlighted field constraints in Endpoint Documentation and adjust your request payload.",
    severity: "warning",
  },
  UNAUTHORIZED: {
    title: "Authentication Failed (HTTP 401)",
    summary: "An invalid or expired credential header was supplied with the request.",
    causes: [
      "Your browser Supabase session JWT expired.",
      "A malformed Authorization header was sent.",
    ],
    resolution: "Sign out and sign back in, or clear your session to test unauthenticated.",
    severity: "warning",
  },
  API_KEY_NOT_SUPPORTED: {
    title: "API Key Auth Not Enabled (HTTP 401)",
    summary: "X-API-Key authentication is reserved and not yet enabled on this endpoint.",
    causes: ["An X-API-Key header was included in the request."],
    resolution: "Omit X-API-Key and call the endpoint directly or with a valid user session.",
    severity: "warning",
  },
  RATE_LIMITED: {
    title: "Rate Limit Exceeded (HTTP 429)",
    summary: "Too many requests were sent within the server rate-limit window.",
    causes: ["Repeated rapid clicks or automated polling exceeded the configured RPM limit."],
    resolution: "Wait for the Retry-After window (usually a few seconds) before executing again.",
    severity: "warning",
  },
  REQUEST_TIMEOUT: {
    title: "Server Request Timeout (HTTP 504)",
    summary: "The backend exceeded its configured request execution timeout budget.",
    causes: [
      "Upstream search or target webpage took too long to respond.",
      "Large multi-query discovery exceeded the timeout window.",
    ],
    resolution: "Retry with a narrower query or test a faster target URL.",
    severity: "warning",
  },
  GEMINI_NOT_CONFIGURED: {
    title: "Gemini Integration Not Configured (HTTP 500)",
    summary: "The backend server does not have GEMINI_API_KEY configured.",
    causes: ["Missing GEMINI_API_KEY in backend/.env."],
    resolution:
      "Add GEMINI_API_KEY to backend/.env (server-side only; never enter secrets in the browser).",
    severity: "danger",
  },
  TAVILY_NOT_CONFIGURED: {
    title: "Tavily Integration Not Configured (HTTP 500)",
    summary: "The backend server does not have TAVILY_API_KEY configured.",
    causes: ["Missing TAVILY_API_KEY in backend/.env."],
    resolution:
      "Add TAVILY_API_KEY to backend/.env (server-side only; never enter secrets in the browser).",
    severity: "danger",
  },
  TAVILY_RATE_LIMITED: {
    title: "Upstream Tavily Rate Limit (HTTP 429)",
    summary: "Tavily web discovery rejected the request due to quota or rate limits.",
    causes: ["Tavily API free-tier or burst rate limit reached."],
    resolution: "Wait briefly and retry, or check your Tavily project quota server-side.",
    severity: "warning",
  },
  TAVILY_UPSTREAM_ERROR: {
    title: "Upstream Tavily Error (HTTP 502)",
    summary: "Tavily search discovery returned an upstream error.",
    causes: ["Transient Tavily API outage or invalid server-side API key."],
    resolution: "Retry the request or verify backend Tavily configuration.",
    severity: "danger",
  },
  GEMINI_UPSTREAM_ERROR: {
    title: "Upstream Gemini Error (HTTP 502)",
    summary: "Gemini intent analysis returned an upstream failure.",
    causes: ["Transient Gemini API issue or server-side key/model configuration error."],
    resolution: "Retry the FIND request; TraceIQ may also fall back to degraded mode.",
    severity: "warning",
  },
  FIND_DISCOVERY_FAILED: {
    title: "Source Discovery Failed",
    summary: "The FIND pipeline could not retrieve candidate sources for this query.",
    causes: ["Upstream search provider error or network interruption."],
    resolution: "Try rephrasing the query or checking backend dependency status.",
    severity: "danger",
  },
  INVALID_URL_BLOCKED: {
    title: "URL Blocked by SSRF Guard",
    summary: "TraceIQ blocked this URL before making any outbound HTTP request.",
    causes: [
      "Target points to localhost, loopback (127.0.0.1), private LAN, or cloud metadata IP (169.254.169.254).",
      "URL uses a non-HTTP/HTTPS scheme (such as file://, ftp://, or javascript:).",
    ],
    resolution: "Provide a publicly routable http:// or https:// URL.",
    severity: "danger",
  },
  DNS_RESOLUTION_FAILED: {
    title: "DNS Resolution Failed",
    summary: "The target hostname could not be resolved to a public IP address.",
    causes: ["Typo in the domain name or offline DNS environment."],
    resolution: "Verify the domain spelling and confirm the site is publicly reachable.",
    severity: "warning",
  },
  ROBOTS_DISALLOWED: {
    title: "Blocked by robots.txt",
    summary: "The target site's robots.txt policy disallows automated fetching for this path.",
    causes: ["Respectful crawler enforcement detected a Disallow rule for TraceIQ."],
    resolution: "Choose a publicly crawlable page or URL path permitted by robots.txt.",
    severity: "warning",
  },
  BLOCKED_ACCESS: {
    title: "Target Site Denied Access (HTTP 401/403)",
    summary: "The remote webpage rejected TraceIQ's HTTP fetch with an authorization or bot block.",
    causes: [
      "Site requires login, paywall subscription, or strict anti-bot challenge.",
    ],
    resolution: "Test with an open, publicly readable documentation or knowledge page.",
    severity: "warning",
  },
  UNSUPPORTED_CONTENT_TYPE: {
    title: "Unsupported Content-Type",
    summary: "The URL did not return HTML or XHTML text suitable for structural slicing.",
    causes: ["Target points to a PDF, binary download, image, or raw JSON endpoint."],
    resolution: "Provide a standard HTML webpage URL for INSPECT.",
    severity: "warning",
  },
  RESPONSE_TOO_LARGE: {
    title: "Webpage Exceeds Size Limit",
    summary: "The target HTML payload exceeded TraceIQ's safe maximum byte limit.",
    causes: ["Very large multi-megabyte HTML document or embedded assets."],
    resolution: "Test a more focused page or sub-path.",
    severity: "warning",
  },
  FETCH_TIMEOUT: {
    title: "Target Webpage Timed Out",
    summary: "The remote server did not finish responding within the fetch timeout.",
    causes: ["Slow origin server or network latency."],
    resolution: "Retry once or try a faster target webpage.",
    severity: "warning",
  },
  FETCH_FAILED: {
    title: "Failed to Fetch Webpage",
    summary: "TraceIQ encountered a network or HTTP error while fetching the target URL.",
    causes: ["Remote server returned 404/5xx or reset the TLS connection."],
    resolution: "Verify the URL opens in a browser and returns HTTP 200.",
    severity: "danger",
  },
  SNAPSHOT_NOT_FOUND: {
    title: "No INSPECT Snapshot Found for This URL",
    summary: "OPEN only retrieves slices from pages that have been inspected first.",
    causes: [
      "POST /api/v1/inspect has not been run for this exact URL yet.",
      "The server cache was restarted and no persisted snapshot exists.",
    ],
    resolution:
      "Run Tab 2 (INSPECT) on this URL first to generate a snapshot and valid slice_id values, then run OPEN.",
    severity: "warning",
  },
  SNAPSHOT_EXPIRED: {
    title: "INSPECT Snapshot Expired",
    summary: "The cached page snapshot exceeded its TTL and is no longer considered fresh.",
    causes: ["More time elapsed than the snapshot TTL since the last INSPECT call."],
    resolution:
      "Re-run Tab 2 (INSPECT) with force_refresh enabled to capture a fresh snapshot.",
    severity: "warning",
  },
  SNAPSHOT_MISMATCH: {
    title: "Snapshot ID Mismatch",
    summary: "The supplied snapshot_id does not match the latest snapshot for this URL.",
    causes: ["The page was re-inspected after you copied the snapshot_id."],
    resolution: "Re-run INSPECT or clear the optional snapshot_id field in OPEN.",
    severity: "warning",
  },
  CONTENT_CHANGED: {
    title: "Page Content Hash Changed",
    summary: "The live page or latest snapshot hash differs from expected_content_hash.",
    causes: [
      "The webpage updated since inspection, invalidating old slice offsets.",
    ],
    resolution:
      "Re-run INSPECT to obtain updated slice IDs and a fresh content_hash.",
    severity: "warning",
  },
  SLICE_NOT_FOUND: {
    title: "Slice ID Not Found in Snapshot",
    summary: "The requested slice_id does not exist in the inspected page snapshot.",
    causes: [
      "Typo in slice_id (for example, requesting table_001 on a page with no tables).",
      "The page structure changed after a newer inspection.",
    ],
    resolution:
      "Inspect the URL in Tab 2 to see the exact available slice_id list and click 'Open in TAB 3'.",
    severity: "warning",
  },
};

export function explainApiError(error: ApiClientError): ErrorExplanation {
  const exact = ERROR_EXPLANATIONS[error.code];
  if (exact) return exact;

  if (error.status === 422) return ERROR_EXPLANATIONS.VALIDATION_ERROR;
  if (error.status === 401) return ERROR_EXPLANATIONS.UNAUTHORIZED;
  if (error.status === 429) return ERROR_EXPLANATIONS.RATE_LIMITED;
  if (error.status === 504) return ERROR_EXPLANATIONS.REQUEST_TIMEOUT;
  if (error.status === 0) return ERROR_EXPLANATIONS.NETWORK_ERROR;

  return {
    title: `API Returned ${error.code} (HTTP ${error.status || "?"})`,
    summary: error.message || "The backend rejected or failed to complete this request.",
    causes: [
      "Check the request parameters and server logs using the request_id below.",
    ],
    resolution:
      "Verify backend configuration, adjust input parameters, and retry.",
    severity: error.status >= 500 ? "danger" : "warning",
  };
}

export interface EndpointFieldDoc {
  name: string;
  type: string;
  required: boolean;
  defaultValue: string;
  constraints: string;
  description: string;
}

export interface EndpointDoc {
  tab: PlaygroundTab;
  stage: string;
  method: "POST";
  path: string;
  title: string;
  summary: string;
  requestFields: EndpointFieldDoc[];
  responseHighlights: Array<{ field: string; description: string }>;
  guarantees: string[];
  errorCodes: Array<{ code: string; status: number; meaning: string }>;
}

export const ENDPOINT_DOCS: Record<PlaygroundTab, EndpointDoc> = {
  find: {
    tab: "find",
    stage: "Stage 01 · FIND",
    method: "POST",
    path: "/api/v1/find",
    title: "Discover & Rank Trustworthy Sources",
    summary:
      "Analyzes agent intent via Gemini, discovers candidate URLs via Tavily, deduplicates canonical URLs, and returns ranked sources with transparent score breakdowns.",
    requestFields: [
      {
        name: "query",
        type: "string",
        required: true,
        defaultValue: "—",
        constraints: "2–1000 chars",
        description: "Natural-language search query for the agent.",
      },
      {
        name: "role",
        type: "FindRole",
        required: false,
        defaultValue: '"general_agent"',
        constraints: "research_agent | coding_agent | business_agent | news_agent | academic_agent | general_agent",
        description: "Tailors ranking weights (relevance, source quality, freshness) to the agent persona.",
      },
      {
        name: "freshness",
        type: "FindFreshness",
        required: false,
        defaultValue: '"all"',
        constraints: "24h | 7d | 30d | 90d | 1y | all",
        description: "Preferred recency window used to filter and score discovered sources.",
      },
      {
        name: "max_results",
        type: "integer",
        required: false,
        defaultValue: "10",
        constraints: "1–20",
        description: "Maximum candidate sources to retrieve from discovery.",
      },
      {
        name: "page / page_size",
        type: "integer",
        required: false,
        defaultValue: "1 / 10",
        constraints: "page >= 1, page_size 1–20",
        description: "Pagination controls over the ranked source list.",
      },
    ],
    responseHighlights: [
      { field: "results[]", description: "Ranked URLs with trust_score, relevance_score, why_it_fits, date_status, and 5-part score_breakdown." },
      { field: "intent_summary", description: "Server-inferred search intent and normalized_query." },
      { field: "meta.execution_time_ms", description: "End-to-end backend execution time in milliseconds." },
      { field: "meta.degraded_mode", description: "Explicit flag if an upstream planner failed and fallback scoring ran." },
    ],
    guarantees: [
      "All trust and relevance scores are computed server-side; never fabricated on the client.",
      "Canonical URL deduplication prevents duplicate mirror links from crowding results.",
      "Server-side Gemini and Tavily keys remain strictly on the backend.",
    ],
    errorCodes: [
      { code: "VALIDATION_ERROR", status: 422, meaning: "Query too short or invalid enum value." },
      { code: "TAVILY_NOT_CONFIGURED", status: 500, meaning: "Backend TAVILY_API_KEY missing." },
      { code: "RATE_LIMITED", status: 429, meaning: "Client exceeded per-minute rate limit." },
    ],
  },
  inspect: {
    tab: "inspect",
    stage: "Stage 02 · INSPECT",
    method: "POST",
    path: "/api/v1/inspect",
    title: "Inspect Webpage Structure & Slice Index",
    summary:
      "Safely fetches an HTML page (SSRF-guarded, robots.txt-respecting, size/time capped), builds a heading outline, and indexes sections, tables, and charts as addressable slice_id handles.",
    requestFields: [
      {
        name: "url",
        type: "string",
        required: true,
        defaultValue: "—",
        constraints: "8–2048 chars, http/https",
        description: "Publicly reachable webpage URL to inspect.",
      },
      {
        name: "query",
        type: "string | null",
        required: false,
        defaultValue: "null",
        constraints: "0–1000 chars",
        description: "Optional focus query used to compute per-slice relevance_score.",
      },
      {
        name: "force_refresh",
        type: "boolean",
        required: false,
        defaultValue: "false",
        constraints: "true | false",
        description: "Bypasses cached snapshots to re-fetch and re-index the live page.",
      },
    ],
    responseHighlights: [
      { field: "heading_hierarchy[]", description: "Ordered H1–H6 outline nodes representing the page structure." },
      { field: "slices[]", description: "Addressable section_*, table_*, and chart_* handles with short descriptions and relevance scores." },
      { field: "warnings[]", description: "Honest extraction warnings (paywall_detected, chart_data_unavailable, incomplete_extraction, etc.)." },
      { field: "metadata.content_hash", description: "SHA-256 hash and snapshot_id used by OPEN for integrity verification." },
    ],
    guarantees: [
      "SSRF protection blocks localhost, private LAN IPs, metadata endpoints, and non-HTTP schemes.",
      "Respects robots.txt and caps response size and redirects before parsing.",
      "Returns compact slice summaries instead of dumping full webpage HTML.",
    ],
    errorCodes: [
      { code: "INVALID_URL_BLOCKED", status: 400, meaning: "URL failed SSRF or scheme safety checks." },
      { code: "ROBOTS_DISALLOWED", status: 403, meaning: "Target site robots.txt blocks crawling." },
      { code: "UNSUPPORTED_CONTENT_TYPE", status: 415, meaning: "Target returned non-HTML content." },
    ],
  },
  open: {
    tab: "open",
    stage: "Stage 03 · OPEN",
    method: "POST",
    path: "/api/v1/open",
    title: "Retrieve Exact Addressable Slice",
    summary:
      "Retrieves only the requested section, table, or chart from an inspected snapshot after validating snapshot expiration, content-hash integrity, and slice_id existence.",
    requestFields: [
      {
        name: "url",
        type: "string",
        required: true,
        defaultValue: "—",
        constraints: "8–2048 chars, valid http/https",
        description: "URL matching a previously inspected snapshot.",
      },
      {
        name: "slice_id",
        type: "string",
        required: true,
        defaultValue: "—",
        constraints: "^[a-z][a-z0-9_]{1,63}$",
        description: "Addressable slice handle from INSPECT (e.g. section_001, table_001, chart_001).",
      },
      {
        name: "expected_content_hash",
        type: "string | null",
        required: false,
        defaultValue: "null",
        constraints: "16–128 chars",
        description: "Optional SHA-256 hash from INSPECT; rejects stale snapshots if content changed.",
      },
      {
        name: "snapshot_id",
        type: "string | null",
        required: false,
        defaultValue: "null",
        constraints: "1–128 chars",
        description: "Optional snapshot ID from INSPECT; rejects if a newer snapshot replaced it.",
      },
      {
        name: "verify_live",
        type: "boolean",
        required: false,
        defaultValue: "false",
        constraints: "true | false",
        description: "Re-fetches the live URL to verify the content hash has not drifted.",
      },
    ],
    responseHighlights: [
      { field: "type + payload", description: "Discriminated union: section (text), table (columns, rows, caption), or chart (chart_type, labels, datasets, unit)." },
      { field: "data_status", description: "Explicitly distinguishes available, empty, partial, or unavailable without fabricating data." },
      { field: "source_url + content_hash", description: "Full provenance linking the extracted slice to snapshot_id and retrieval_timestamp." },
      { field: "execution_time_ms", description: "Exact server slice retrieval duration in milliseconds." },
    ],
    guarantees: [
      "Never returns the full webpage or fabricates missing chart/table values.",
      "Explicitly rejects expired snapshots or content-hash mismatches instead of serving stale slices.",
      "Every retrieved slice carries source_url, snapshot_id, content_hash, and retrieval_timestamp.",
    ],
    errorCodes: [
      { code: "SNAPSHOT_NOT_FOUND", status: 404, meaning: "URL must be inspected via /api/v1/inspect first." },
      { code: "SLICE_NOT_FOUND", status: 404, meaning: "Requested slice_id does not exist in snapshot." },
      { code: "CONTENT_CHANGED", status: 409, meaning: "Page hash changed since inspection." },
    ],
  },
};

export function buildCurlSnippet(path: string, payload: unknown): string {
  const compactJson = JSON.stringify(payload);
  const escaped = compactJson.replace(/'/g, "'\\''");
  return `curl -X POST "${getAbsoluteApiUrl(path)}" \\\n  -H "Content-Type: application/json" \\\n  -d '${escaped}'`;
}
