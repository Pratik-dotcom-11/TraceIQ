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
