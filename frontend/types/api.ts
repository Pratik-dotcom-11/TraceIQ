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
