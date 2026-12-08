export interface ChatQueryRequest {
  question: string;
  doc_id?: string | null;
  top_k?: number;
  temperature?: number;
}

export interface ChatCitation {
  doc_id: string;
  doc_code: string;
  file: string;
  page: number;
  section_title: string;
  score: number;
  snippet: string;
}

export interface ChatStreamMetrics {
  audit_log_id?: string | null;
  is_refused: boolean;
  ttft_ms?: number | null;
  latency_ms?: number | null;
  total_chars: number;
  top_score: number;
  detected_error_codes: string[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  citations: ChatCitation[];
  metrics?: ChatStreamMetrics;
  error?: string | null;
  isStreaming?: boolean;
}

export type IngestionStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export interface SopDocumentOption {
  id: string;
  document_code: string;
  title: string;
  file_name: string;
  page_count: number;
  ingestion_status: IngestionStatus;
}
