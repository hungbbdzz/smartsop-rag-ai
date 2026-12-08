import { apiClient } from './client';
import type { DashboardCharts, DashboardKpi } from '../types/dashboard';

export async function getDashboardKpiApi(): Promise<DashboardKpi> {
  const response = await apiClient.get<DashboardKpi>('/dashboard/kpi');
  return response.data;
}

export async function getDashboardChartsApi(): Promise<DashboardCharts> {
  const response = await apiClient.get<DashboardCharts>('/dashboard/charts');
  return response.data;
}
