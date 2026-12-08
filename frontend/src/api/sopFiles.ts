import { apiClient } from './client';

export async function fetchSopPdfBlobApi(
  documentId: string,
  signal?: AbortSignal,
): Promise<Blob> {
  const response = await apiClient.get<Blob>(`/sop_documents/${documentId}/file`, {
    responseType: 'blob',
    signal,
    timeout: 60000,
  });
  return response.data;
}
