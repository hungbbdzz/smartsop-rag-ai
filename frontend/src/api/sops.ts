import { apiClient } from './client';
import type { IngestionStatus } from '../types/chat';
import type { SopDocument } from '../types/factory';

export async function listSopDocumentsApi(params?: {
  line_id?: string;
  machine_id?: string;
  status?: IngestionStatus;
}): Promise<SopDocument[]> {
  const response = await apiClient.get<SopDocument[]>('/sop_documents', { params });
  return response.data;
}

export async function uploadSopDocumentApi(formData: FormData): Promise<SopDocument> {
  const response = await apiClient.post<SopDocument>('/sop_documents/upload', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
    timeout: 60000,
  });
  return response.data;
}

export async function triggerSopIngestionApi(
  documentId: string,
): Promise<{ message: string; document_id: string; status: string }> {
  const response = await apiClient.post<{
    message: string;
    document_id: string;
    status: string;
  }>(`/sop_documents/${documentId}/ingest`);
  return response.data;
}

export async function deleteSopDocumentApi(
  documentId: string,
): Promise<{ message: string }> {
  const response = await apiClient.delete<{ message: string }>(
    `/sop_documents/${documentId}`,
  );
  return response.data;
}
