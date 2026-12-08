import type { IngestionStatus } from './chat';

export interface ProductionLine {
  id: string;
  name: string;
  factory_zone?: string | null;
  description?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProductionLineCreatePayload {
  name: string;
  factory_zone?: string | null;
  description?: string | null;
}

export type MachineStatus = 'OPERATIONAL' | 'MAINTENANCE' | 'ERROR';

export interface Machine {
  id: string;
  machine_code: string;
  name: string;
  model?: string | null;
  manufacturer?: string | null;
  status: MachineStatus;
  line_id: string;
  created_at: string;
  updated_at: string;
}

export interface MachineCreatePayload {
  machine_code: string;
  name: string;
  model?: string | null;
  manufacturer?: string | null;
  status?: MachineStatus;
  line_id: string;
}

export interface MachineUpdatePayload {
  name?: string;
  model?: string | null;
  manufacturer?: string | null;
  status?: MachineStatus;
  line_id?: string;
}

export interface SopDocument {
  id: string;
  document_code: string;
  title: string;
  version: string;
  line_id?: string | null;
  machine_id?: string | null;
  file_name: string;
  file_path: string;
  file_hash: string;
  file_size?: number | null;
  page_count: number;
  chunk_count: number;
  ingestion_status: IngestionStatus;
  ingestion_error?: string | null;
  uploaded_by?: string | null;
  created_at: string;
  updated_at: string;
}

export const INGESTION_STATUS_META: Record<
  IngestionStatus,
  { label: string; badgeClass: string }
> = {
  COMPLETED: {
    label: 'Sẵn sàng Vector',
    badgeClass: 'bg-emerald-950/80 text-emerald-300 border-emerald-500/40',
  },
  PROCESSING: {
    label: 'Đang nạp Vector',
    badgeClass: 'bg-sky-950/80 text-sky-300 border-sky-500/40',
  },
  PENDING: {
    label: 'Chờ xử lý',
    badgeClass: 'bg-amber-950/80 text-amber-300 border-amber-500/40',
  },
  FAILED: {
    label: 'Lỗi bóc tách',
    badgeClass: 'bg-rose-950/80 text-rose-300 border-rose-500/40',
  },
};

export const MACHINE_STATUS_META: Record<
  MachineStatus,
  { label: string; badgeClass: string }
> = {
  OPERATIONAL: {
    label: 'Hoạt động',
    badgeClass: 'bg-emerald-950/80 text-emerald-300 border-emerald-500/40',
  },
  MAINTENANCE: {
    label: 'Đang bảo trì',
    badgeClass: 'bg-amber-950/80 text-amber-300 border-amber-500/40',
  },
  ERROR: {
    label: 'Đang báo lỗi',
    badgeClass: 'bg-rose-950/80 text-rose-300 border-rose-500/40',
  },
};
