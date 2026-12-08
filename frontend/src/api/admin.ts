import { apiClient } from './client';
import type { User, UserRole } from '../types/auth';
import type {
  AuditLogsResponse,
  SystemStatusResponse,
  UserCreatePayload,
  UserUpdatePayload,
} from '../types/admin';

export async function listUsersApi(params?: {
  role?: UserRole;
  is_active?: boolean;
}): Promise<User[]> {
  const response = await apiClient.get<User[]>('/users', { params });
  return response.data;
}

export async function createUserApi(payload: UserCreatePayload): Promise<User> {
  const response = await apiClient.post<User>('/users', payload);
  return response.data;
}

export async function updateUserApi(
  userId: string,
  payload: UserUpdatePayload,
): Promise<User> {
  const response = await apiClient.patch<User>(`/users/${userId}`, payload);
  return response.data;
}

export async function deleteUserApi(userId: string): Promise<{ message: string }> {
  const response = await apiClient.delete<{ message: string }>(`/users/${userId}`);
  return response.data;
}

export async function getSystemStatusApi(): Promise<SystemStatusResponse> {
  const response = await apiClient.get<SystemStatusResponse>('/admin/system_status');
  return response.data;
}

export async function listAuditLogsApi(params?: {
  is_refused?: boolean;
  user_id?: string;
  limit?: number;
  offset?: number;
}): Promise<AuditLogsResponse> {
  const response = await apiClient.get<AuditLogsResponse>('/admin/audit_logs', {
    params,
  });
  return response.data;
}
