import { apiClient, TOKEN_STORAGE_KEY } from './client';
import { useAuthStore } from '../store/authStore';
import type {
  ChatCitation,
  ChatQueryRequest,
  ChatStreamMetrics,
  SopDocumentOption,
} from '../types/chat';

export interface StreamCallbacks {
  onToken: (token: string) => void;
  onCitation: (citation: ChatCitation) => void;
  onDone: (metrics: ChatStreamMetrics) => void;
  onError: (detail: string) => void;
}

export async function listSopOptionsApi(): Promise<SopDocumentOption[]> {
  const response = await apiClient.get<SopDocumentOption[]>('/sop_documents');
  return response.data;
}

function dispatchSseBlock(rawBlock: string, callbacks: StreamCallbacks): void {
  const dataLines = rawBlock
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trim())
    .filter(Boolean);

  if (dataLines.length === 0) return;

  for (const rawJson of dataLines) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawJson) as Record<string, unknown>;
    } catch {
      continue;
    }

    const eventType = parsed.type;
    if (eventType === 'token' && typeof parsed.content === 'string') {
      callbacks.onToken(parsed.content);
    } else if (eventType === 'citation') {
      callbacks.onCitation({
        doc_id: String(parsed.doc_id ?? ''),
        doc_code: String(parsed.doc_code ?? ''),
        file: String(parsed.file ?? ''),
        page: Number(parsed.page ?? 1),
        section_title: String(parsed.section_title ?? ''),
        score: Number(parsed.score ?? 0),
        snippet: String(parsed.snippet ?? ''),
      });
    } else if (eventType === 'done') {
      callbacks.onDone({
        audit_log_id: (parsed.audit_log_id as string | null | undefined) ?? null,
        is_refused: Boolean(parsed.is_refused),
        ttft_ms: (parsed.ttft_ms as number | null | undefined) ?? null,
        latency_ms: (parsed.latency_ms as number | null | undefined) ?? null,
        total_chars: Number(parsed.total_chars ?? 0),
        top_score: Number(parsed.top_score ?? 0),
        detected_error_codes: Array.isArray(parsed.detected_error_codes)
          ? parsed.detected_error_codes.map(String)
          : [],
      });
    } else if (eventType === 'error') {
      callbacks.onError(String(parsed.detail || 'Lỗi xử lý luồng RAG từ máy chủ.'));
    }
  }
}

export async function streamChatQuery(
  payload: ChatQueryRequest,
  callbacks: StreamCallbacks,
  signal?: AbortSignal,
): Promise<void> {
  const baseUrl = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);

  const response = await fetch(`${baseUrl}/chat/query`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
    signal,
  });

  if (response.status === 401) {
    useAuthStore.getState().logout();
    callbacks.onError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
    return;
  }

  if (!response.ok) {
    let detail = `Lỗi máy chủ HTTP ${response.status}`;
    try {
      const errJson = (await response.json()) as { detail?: unknown };
      if (typeof errJson.detail === 'string' && errJson.detail.trim()) {
        detail = errJson.detail;
      }
    } catch {
      // Ignore non-JSON error body
    }
    callbacks.onError(detail);
    return;
  }

  if (!response.body) {
    callbacks.onError('Trình duyệt không hỗ trợ đọc luồng SSE từ máy chủ.');
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split(/\r?\n\r?\n/);
    buffer = parts.pop() ?? '';

    for (const block of parts) {
      if (block.trim()) {
        dispatchSseBlock(block, callbacks);
      }
    }
  }

  buffer += decoder.decode();
  if (buffer.trim()) {
    dispatchSseBlock(buffer, callbacks);
  }
}
