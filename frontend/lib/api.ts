import type {
  ApiErrorEnvelope,
  FindRequest,
  FindResponse,
  HealthResponse,
  InspectRequest,
  InspectResponse,
  OpenRequest,
  OpenResponse,
  StatusResponse,
} from "@/types/api";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") || "http://localhost:8000";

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
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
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
      message: `Unable to reach backend at ${API_BASE_URL}. Ensure FastAPI is running.`,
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

export function findSources(
  payload: FindRequest,
  signal?: AbortSignal,
): Promise<FindResponse> {
  return requestJson<FindResponse>("/api/v1/find", {
    method: "POST",
    body: JSON.stringify(payload),
    signal,
  });
}

export function inspectPage(
  payload: InspectRequest,
  signal?: AbortSignal,
): Promise<InspectResponse> {
  return requestJson<InspectResponse>("/api/v1/inspect", {
    method: "POST",
    body: JSON.stringify(payload),
    signal,
  });
}

export function openSlice(
  payload: OpenRequest,
  signal?: AbortSignal,
): Promise<OpenResponse> {
  return requestJson<OpenResponse>("/api/v1/open", {
    method: "POST",
    body: JSON.stringify(payload),
    signal,
  });
}
