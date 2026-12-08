import { apiClient } from './client';
import type {
  Machine,
  MachineCreatePayload,
  MachineStatus,
  MachineUpdatePayload,
  ProductionLine,
  ProductionLineCreatePayload,
} from '../types/factory';

export async function listProductionLinesApi(): Promise<ProductionLine[]> {
  const response = await apiClient.get<ProductionLine[]>('/production-lines');
  return response.data;
}

export async function createProductionLineApi(
  payload: ProductionLineCreatePayload,
): Promise<ProductionLine> {
  const response = await apiClient.post<ProductionLine>('/production-lines', payload);
  return response.data;
}

export async function deleteProductionLineApi(lineId: string): Promise<void> {
  await apiClient.delete(`/production-lines/${lineId}`);
}

export async function listMachinesApi(params?: {
  line_id?: string;
  status?: MachineStatus;
}): Promise<Machine[]> {
  const response = await apiClient.get<Machine[]>('/machines', { params });
  return response.data;
}

export async function createMachineApi(payload: MachineCreatePayload): Promise<Machine> {
  const response = await apiClient.post<Machine>('/machines', payload);
  return response.data;
}

export async function updateMachineApi(
  machineId: string,
  payload: MachineUpdatePayload,
): Promise<Machine> {
  const response = await apiClient.patch<Machine>(`/machines/${machineId}`, payload);
  return response.data;
}

export async function deleteMachineApi(machineId: string): Promise<void> {
  await apiClient.delete(`/machines/${machineId}`);
}
