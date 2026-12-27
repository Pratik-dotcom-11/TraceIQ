import type {
  ApiErrorEnvelope,
  BenchmarkDatasetResponse,
  BenchmarkRunListResponse,
  BenchmarkRunResponse,
  FindRequest,
  FindResponse,
  HealthResponse,
  InspectRequest,
  InspectResponse,
  JudgmentLabel,
  OpenRequest,
  OpenResponse,
  ProfileResponse,
  RetrievalHistoryListResponse,
  SearchHistoryListResponse,
  StatusResponse,
} from "@/types/api";

/**
 * Explicit API origin override (e.g. `http://localhost:8000` for standalone
 * two-port dev). Empty string means same-origin relative routing (`/api/*`),
 * which works automatically on Vercel Services production and preview URLs.
 */
export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "";

/** Human-readable label for UI display when using same-origin `/api/*` routing. */
export const DISPLAY_API_BASE_URL = API_BASE_URL || "Same-origin (/api)";

/**
 * Resolve the target URL for a backend path:
 * - In server runtime functions (Node.js), prefers the Vercel Service binding
 *   `process.env.BACKEND_URL` injected by `vercel.json` (never set manually).
 * - In the browser, uses `NEXT_PUBLIC_API_BASE_URL` when set or relative same-origin path.
 */
export function resolveApiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;

  if (typeof window === "undefined") {
    const boundBackendUrl = process.env.BACKEND_URL;
    if (boundBackendUrl) {
      return new URL(normalizedPath, boundBackendUrl).toString();
    }
    if (API_BASE_URL) {
      return `${API_BASE_URL}${normalizedPath}`;
    }
    return `http://127.0.0.1:8000${normalizedPath}`;
  }

  return API_BASE_URL ? `${API_BASE_URL}${normalizedPath}` : normalizedPath;
}

/** Resolve an absolute URL suitable for copy-pasteable curl snippets in the browser. */
export function getAbsoluteApiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  if (API_BASE_URL) return `${API_BASE_URL}${normalizedPath}`;
  if (typeof window !== "undefined") return `${window.location.origin}${normalizedPath}`;
  return normalizedPath;
}

export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number;
  readonly requestId?: string;
  readonly details?: Record<string, unknown>;

  constructor(options: {
    message: string;
    code: string;
    status: number;
    requestId?: string;
    details?: Record<string, unknown>;
  }) {
    super(options.message);
    this.name = "ApiClientError";
    this.code = options.code;
    this.status = options.status;
    this.requestId = options.requestId;
    this.details = options.details;
  }
}

async function requestJson<T>(
  path: string,
  init: RequestInit,
): Promise<T> {
  const targetUrl = resolveApiUrl(path);
  let response: Response;
  try {
    response = await fetch(targetUrl, {
      ...init,
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
      },
      cache: "no-store",
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new ApiClientError({
      code: "NETWORK_ERROR",
      status: 0,
      message: `Unable to reach backend at ${DISPLAY_API_BASE_URL}. Ensure FastAPI is running.`,
    });
  }

  if (!response.ok) {
    let parsed: ApiErrorEnvelope | null = null;
    try {
      parsed = (await response.json()) as ApiErrorEnvelope;
    } catch {
      parsed = null;
    }

    if (parsed?.error?.message) {
      throw new ApiClientError({
        code: parsed.error.code || `HTTP_${response.status}`,
        message: parsed.error.message,
        status: response.status,
        requestId: parsed.error.request_id || response.headers.get("X-Request-Id") || undefined,
        details: parsed.error.details,
      });
    }

    throw new ApiClientError({
      code: `HTTP_${response.status}`,
      message: `Backend returned HTTP ${response.status} for ${path}.`,
      status: response.status,
      requestId: response.headers.get("X-Request-Id") || undefined,
    });
  }

  return (await response.json()) as T;
}

export function fetchBackendHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/api/v1/health", { method: "GET", signal });
}

export function fetchBackendStatus(signal?: AbortSignal): Promise<StatusResponse> {
  return requestJson<StatusResponse>("/api/v1/status", { method: "GET", signal });
}

function authHeaders(accessToken?: string | null): HeadersInit | undefined {
  if (!accessToken) return undefined;
  return { Authorization: `Bearer ${accessToken}` };
}

export function findSources(
  payload: FindRequest,
  signal?: AbortSignal,
  accessToken?: string | null,
): Promise<FindResponse> {
  return requestJson<FindResponse>("/api/v1/find", {
    method: "POST",
    body: JSON.stringify(payload),
    headers: authHeaders(accessToken),
    signal,
  });
}

export function inspectPage(
  payload: InspectRequest,
  signal?: AbortSignal,
  accessToken?: string | null,
): Promise<InspectResponse> {
  return requestJson<InspectResponse>("/api/v1/inspect", {
    method: "POST",
    body: JSON.stringify(payload),
    headers: authHeaders(accessToken),
    signal,
  });
}

export function openSlice(
  payload: OpenRequest,
  signal?: AbortSignal,
  accessToken?: string | null,
): Promise<OpenResponse> {
  return requestJson<OpenResponse>("/api/v1/open", {
    method: "POST",
    body: JSON.stringify(payload),
    headers: authHeaders(accessToken),
    signal,
  });
}

export function getMyProfile(
  accessToken: string,
  signal?: AbortSignal,
): Promise<ProfileResponse> {
  return requestJson<ProfileResponse>("/api/v1/me", {
    method: "GET",
    headers: authHeaders(accessToken),
    signal,
  });
}

export function updateMyProfile(
  accessToken: string,
  fullName: string | null,
): Promise<ProfileResponse> {
  return requestJson<ProfileResponse>("/api/v1/me", {
    method: "PATCH",
    body: JSON.stringify({ full_name: fullName }),
    headers: authHeaders(accessToken),
  });
}

export function listMySearches(
  accessToken: string,
  limit = 25,
): Promise<SearchHistoryListResponse> {
  return requestJson<SearchHistoryListResponse>(
    `/api/v1/history/searches?limit=${encodeURIComponent(String(limit))}`,
    {
      method: "GET",
      headers: authHeaders(accessToken),
    },
  );
}

export async function deleteMySearch(
  accessToken: string,
  searchId: string,
): Promise<void> {
  const response = await fetch(
    resolveApiUrl(`/api/v1/history/searches/${encodeURIComponent(searchId)}`),
    {
      method: "DELETE",
      headers: {
        Accept: "application/json",
        ...authHeaders(accessToken),
      },
      cache: "no-store",
    },
  );
  if (!response.ok && response.status !== 204) {
    throw new ApiClientError({
      code: `HTTP_${response.status}`,
      status: response.status,
      message: "Unable to delete search record.",
    });
  }
}

export function listMyRetrievals(
  accessToken: string,
  limit = 30,
): Promise<RetrievalHistoryListResponse> {
  return requestJson<RetrievalHistoryListResponse>(
    `/api/v1/history/retrievals?limit=${encodeURIComponent(String(limit))}`,
    {
      method: "GET",
      headers: authHeaders(accessToken),
    },
  );
}

export function getBenchmarkDataset(
  signal?: AbortSignal,
): Promise<BenchmarkDatasetResponse> {
  return requestJson<BenchmarkDatasetResponse>("/api/v1/benchmarks/dataset", {
    method: "GET",
    signal,
  });
}

export function runBenchmark(
  accessToken: string,
  payload: { benchmark_name: string; limit: number; query_ids?: string[] },
): Promise<BenchmarkRunResponse> {
  return requestJson<BenchmarkRunResponse>("/api/v1/benchmarks/run", {
    method: "POST",
    body: JSON.stringify(payload),
    headers: authHeaders(accessToken),
  });
}

export function listBenchmarkRuns(
  accessToken: string,
  limit = 20,
): Promise<BenchmarkRunListResponse> {
  return requestJson<BenchmarkRunListResponse>(
    `/api/v1/benchmarks/runs?limit=${encodeURIComponent(String(limit))}`,
    {
      method: "GET",
      headers: authHeaders(accessToken),
    },
  );
}

export function getBenchmarkRun(
  accessToken: string,
  runId: string,
): Promise<BenchmarkRunResponse> {
  return requestJson<BenchmarkRunResponse>(
    `/api/v1/benchmarks/runs/${encodeURIComponent(runId)}`,
    {
      method: "GET",
      headers: authHeaders(accessToken),
    },
  );
}

export function saveHumanJudgment(
  accessToken: string,
  runId: string,
  payload: {
    query_id: string;
    relevance_label: JudgmentLabel;
    evidence_accurate: boolean;
    notes?: string | null;
  },
): Promise<BenchmarkRunResponse> {
  return requestJson<BenchmarkRunResponse>(
    `/api/v1/benchmarks/runs/${encodeURIComponent(runId)}/judgments`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
      headers: authHeaders(accessToken),
    },
  );
}
