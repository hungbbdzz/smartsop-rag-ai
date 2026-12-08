import type { UserRole } from './auth';

export interface UserCreatePayload {
  username: string;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  password: string;
}

export interface UserUpdatePayload {
  email?: string;
  full_name?: string;
  role?: UserRole;
  is_active?: boolean;
  password?: string;
}

export interface ServiceHealth {
  status: string;
  detail?: string;
  collection?: string;
  vector_count?: number;
  provider?: string;
  model?: string;
  [key: string]: unknown;
}

export interface SystemStatusResponse {
  status: 'ok' | 'degraded' | string;
  database: ServiceHealth;
  vector_store: ServiceHealth;
  llm: ServiceHealth;
  counts: Record<string, number>;
}

export interface ChatAuditLogItem {
  id: string;
  user_id?: string | null;
  question: string;
  answer: string;
  cited_doc_ids: string[];
  cited_pages: number[];
  top_score: number;
  is_refused: boolean;
  ttft_ms?: number | null;
  latency_ms?: number | null;
  is_partial: boolean;
  feedback_rating?: number | null;
  created_at: string;
}

export interface AuditLogsResponse {
  total: number;
  limit: number;
  offset: number;
  items: ChatAuditLogItem[];
}
