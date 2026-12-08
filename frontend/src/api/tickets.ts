import { apiClient } from './client';
import type {
  IncidentTicket,
  SuggestSopResponse,
  TicketCreatePayload,
  TicketPriority,
  TicketStatus,
  TicketUpdatePayload,
} from '../types/ticket';

export async function listTicketsApi(params?: {
  machine_id?: string;
  status?: TicketStatus;
  priority?: TicketPriority;
  error_code?: string;
}): Promise<IncidentTicket[]> {
  const response = await apiClient.get<IncidentTicket[]>('/incident_tickets', { params });
  return response.data;
}

export async function suggestSopForIncidentApi(
  errorCode: string,
  description: string,
  signal?: AbortSignal,
): Promise<SuggestSopResponse> {
  const response = await apiClient.get<SuggestSopResponse>(
    '/incident_tickets/suggest-sop',
    {
      params: { error_code: errorCode, description },
      signal,
    },
  );
  return response.data;
}

export async function createTicketApi(
  payload: TicketCreatePayload,
): Promise<IncidentTicket> {
  const response = await apiClient.post<IncidentTicket>('/incident_tickets', payload);
  return response.data;
}

export async function updateTicketApi(
  ticketId: string,
  payload: TicketUpdatePayload,
): Promise<IncidentTicket> {
  const response = await apiClient.patch<IncidentTicket>(
    `/incident_tickets/${ticketId}`,
    payload,
  );
  return response.data;
}

export async function deleteTicketApi(
  ticketId: string,
): Promise<{ message: string }> {
  const response = await apiClient.delete<{ message: string }>(
    `/incident_tickets/${ticketId}`,
  );
  return response.data;
}
