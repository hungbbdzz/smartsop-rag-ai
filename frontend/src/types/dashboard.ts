export interface DashboardKpi {
  total_sops: number;
  indexed_sops: number;
  total_tickets: number;
  open_tickets: number;
  resolved_tickets: number;
  mttr_minutes: number;
  total_chat_queries: number;
  avg_ttft_ms: number;
  refusal_rate_pct: number;
}

export interface IncidentsByMonthPoint {
  month: string;
  count: number;
}

export interface TopErrorCodePoint {
  error_code: string;
  count: number;
}

export interface TopCitedSopPoint {
  doc_id: string;
  document_code: string;
  title: string;
  citations: number;
}

export interface DashboardCharts {
  incidents_by_month: IncidentsByMonthPoint[];
  top_error_codes: TopErrorCodePoint[];
  incidents_by_status: Record<string, number>;
  incidents_by_priority: Record<string, number>;
  top_cited_sops: TopCitedSopPoint[];
}
