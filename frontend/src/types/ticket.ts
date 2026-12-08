export type TicketStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
export type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface IncidentTicket {
  id: string;
  ticket_code: string;
  machine_id: string;
  reported_by?: string | null;
  error_code: string;
  description: string;
  priority: TicketPriority;
  status: TicketStatus;
  suggested_sop_id?: string | null;
  suggested_page?: number | null;
  suggested_snippet?: string | null;
  started_at?: string | null;
  resolved_at?: string | null;
  resolution_notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface TicketCreatePayload {
  machine_id: string;
  error_code: string;
  description: string;
  priority: TicketPriority;
  ticket_code?: string;
  suggested_sop_id?: string | null;
  suggested_page?: number | null;
  suggested_snippet?: string | null;
}

export interface TicketUpdatePayload {
  status?: TicketStatus;
  priority?: TicketPriority;
  description?: string;
  resolution_notes?: string | null;
}

export interface SopSuggestion {
  suggested_sop_id: string;
  document_code: string;
  title: string;
  file_name: string;
  suggested_page: number;
  suggested_snippet: string;
  score: number;
}

export interface SuggestSopResponse {
  found: boolean;
  suggestion: SopSuggestion | null;
}

/** Strict state-machine transitions mirroring backend incident_tickets.py */
export const NEXT_ALLOWED_STATUSES: Record<TicketStatus, TicketStatus[]> = {
  OPEN: ['IN_PROGRESS', 'CLOSED'],
  IN_PROGRESS: ['RESOLVED', 'OPEN'],
  RESOLVED: ['CLOSED', 'IN_PROGRESS'],
  CLOSED: ['IN_PROGRESS'],
};

export const TICKET_STATUS_META: Record<
  TicketStatus,
  { label: string; badgeClass: string }
> = {
  OPEN: {
    label: 'Đang mở (OPEN)',
    badgeClass: 'bg-rose-950/80 text-rose-300 border-rose-500/40',
  },
  IN_PROGRESS: {
    label: 'Đang xử lý (IN PROGRESS)',
    badgeClass: 'bg-amber-950/80 text-amber-300 border-amber-500/40',
  },
  RESOLVED: {
    label: 'Đã khắc phục (RESOLVED)',
    badgeClass: 'bg-emerald-950/80 text-emerald-300 border-emerald-500/40',
  },
  CLOSED: {
    label: 'Đã đóng (CLOSED)',
    badgeClass: 'bg-slate-800 text-slate-300 border-slate-600',
  },
};

export const TICKET_PRIORITY_META: Record<
  TicketPriority,
  { label: string; badgeClass: string }
> = {
  LOW: {
    label: 'Thấp',
    badgeClass: 'bg-slate-900 text-slate-300 border-slate-700',
  },
  MEDIUM: {
    label: 'Trung bình',
    badgeClass: 'bg-sky-950/80 text-sky-300 border-sky-500/40',
  },
  HIGH: {
    label: 'Cao',
    badgeClass: 'bg-amber-950/80 text-amber-300 border-amber-500/40',
  },
  CRITICAL: {
    label: 'Khẩn cấp',
    badgeClass: 'bg-rose-950/90 text-rose-300 border-rose-500/50',
  },
};
