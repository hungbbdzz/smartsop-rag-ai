import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  Cpu,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { extractApiErrorMessage } from '../api/errors';
import { listMachinesApi } from '../api/factory';
import { listSopDocumentsApi } from '../api/sops';
import {
  createTicketApi,
  deleteTicketApi,
  listTicketsApi,
  suggestSopForIncidentApi,
  updateTicketApi,
} from '../api/tickets';
import { PdfViewerModal, type PdfViewerTarget } from '../components/pdf/PdfViewerModal';
import { useAuthStore } from '../store/authStore';
import { hasRole } from '../types/auth';
import type { Machine, SopDocument } from '../types/factory';
import {
  NEXT_ALLOWED_STATUSES,
  TICKET_PRIORITY_META,
  TICKET_STATUS_META,
  type IncidentTicket,
  type SopSuggestion,
  type TicketPriority,
  type TicketStatus,
} from '../types/ticket';

function computeMttrLabel(startedAt?: string | null, resolvedAt?: string | null): string | null {
  if (!startedAt || !resolvedAt) return null;
  const diffMs = new Date(resolvedAt).getTime() - new Date(startedAt).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return null;
  const mins = diffMs / 60000;
  return `${mins.toFixed(1)} phút`;
}

export function TicketsPage() {
  const user = useAuthStore((s) => s.user);
  const canEdit = hasRole(user?.role, ['SHIFT_ENGINEER', 'FACTORY_MANAGER', 'ADMIN']);
  const isAdmin = hasRole(user?.role, ['ADMIN']);

  const [tickets, setTickets] = useState<IncidentTicket[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [sops, setSops] = useState<SopDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [searchErrorCode, setSearchErrorCode] = useState('');
  const [filterStatus, setFilterStatus] = useState<TicketStatus | ''>('');
  const [filterPriority, setFilterPriority] = useState<TicketPriority | ''>('');
  const [filterMachineId, setFilterMachineId] = useState('');

  // PDF modal
  const [pdfTarget, setPdfTarget] = useState<PdfViewerTarget | null>(null);

  // Create Ticket modal + AI Auto-Suggest state
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [machineId, setMachineId] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TicketPriority>('HIGH');
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [suggestion, setSuggestion] = useState<SopSuggestion | null>(null);
  const [suggestChecked, setSuggestChecked] = useState(false);

  // Update Status / Notes modal
  const [editingTicket, setEditingTicket] = useState<IncidentTicket | null>(null);
  const [targetStatus, setTargetStatus] = useState<TicketStatus>('IN_PROGRESS');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ticketList, machineList, sopList] = await Promise.all([
        listTicketsApi(),
        listMachinesApi(),
        listSopDocumentsApi(),
      ]);
      setTickets(ticketList);
      setMachines(machineList);
      setSops(sopList);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Không thể tải danh sách phiếu báo sự cố.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const machineMap = useMemo(
    () => new Map(machines.map((m) => [m.id, m])),
    [machines],
  );
  const sopMap = useMemo(() => new Map(sops.map((s) => [s.id, s])), [sops]);

  // Debounced live AI SOP suggestion when typing errorCode / description in Create Modal
  useEffect(() => {
    if (!createOpen) return;
    const trimmedCode = errorCode.trim();
    const trimmedDesc = description.trim();
    if (!trimmedCode && trimmedDesc.length < 4) {
      setSuggestion(null);
      setSuggestChecked(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSuggestLoading(true);
      try {
        const res = await suggestSopForIncidentApi(
          trimmedCode,
          trimmedDesc,
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setSuggestion(res.found ? res.suggestion : null);
          setSuggestChecked(true);
        }
      } catch {
        if (!controller.signal.aborted) {
          setSuggestion(null);
        }
      } finally {
        if (!controller.signal.aborted) {
          setSuggestLoading(false);
        }
      }
    }, 500);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [createOpen, errorCode, description]);

  const filteredTickets = useMemo(() => {
    const q = searchErrorCode.trim().toLowerCase();
    return tickets.filter((t) => {
      if (filterStatus && t.status !== filterStatus) return false;
      if (filterPriority && t.priority !== filterPriority) return false;
      if (filterMachineId && t.machine_id !== filterMachineId) return false;
      if (q) {
        const hay = `${t.ticket_code} ${t.error_code} ${t.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tickets, searchErrorCode, filterStatus, filterPriority, filterMachineId]);

  const stats = useMemo(() => {
    const open = tickets.filter((t) => t.status === 'OPEN').length;
    const inProgress = tickets.filter((t) => t.status === 'IN_PROGRESS').length;
    const resolved = tickets.filter(
      (t) => t.status === 'RESOLVED' || t.status === 'CLOSED',
    ).length;
    return { total: tickets.length, open, inProgress, resolved };
  }, [tickets]);

  const openCreateModal = () => {
    setMachineId(machines[0]?.id ?? '');
    setErrorCode('');
    setDescription('');
    setPriority('HIGH');
    setSuggestion(null);
    setSuggestChecked(false);
    setCreateError(null);
    setCreateOpen(true);
  };

  const handleManualSuggest = async () => {
    if (!errorCode.trim() && !description.trim()) return;
    setSuggestLoading(true);
    try {
      const res = await suggestSopForIncidentApi(errorCode.trim(), description.trim());
      setSuggestion(res.found ? res.suggestion : null);
      setSuggestChecked(true);
    } catch {
      setSuggestion(null);
    } finally {
      setSuggestLoading(false);
    }
  };

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!machineId || !errorCode.trim() || !description.trim()) {
      setCreateError('Vui lòng chọn máy trạm, nhập mã lỗi và mô tả hiện tượng.');
      return;
    }

    setCreating(true);
    setCreateError(null);
    setNotice(null);

    try {
      const created = await createTicketApi({
        machine_id: machineId,
        error_code: errorCode.trim(),
        description: description.trim(),
        priority,
        ...(suggestion
          ? {
              suggested_sop_id: suggestion.suggested_sop_id,
              suggested_page: suggestion.suggested_page,
              suggested_snippet: suggestion.suggested_snippet,
            }
          : {}),
      });
      setCreateOpen(false);
      setNotice(`Đã tạo phiếu sự cố '${created.ticket_code}' thành công.`);
      await loadData();
    } catch (err) {
      setCreateError(extractApiErrorMessage(err, 'Không thể tạo phiếu sự cố.'));
    } finally {
      setCreating(false);
    }
  };

  const openUpdateModal = (ticket: IncidentTicket) => {
    const allowed = NEXT_ALLOWED_STATUSES[ticket.status];
    setEditingTicket(ticket);
    setTargetStatus(allowed[0] ?? ticket.status);
    setResolutionNotes(ticket.resolution_notes ?? '');
    setUpdateError(null);
  };

  const handleUpdateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingTicket) return;
    setUpdating(true);
    setUpdateError(null);
    setNotice(null);

    try {
      const updated = await updateTicketApi(editingTicket.id, {
        status: targetStatus,
        resolution_notes: resolutionNotes.trim() || undefined,
      });
      setEditingTicket(null);
      setNotice(
        `Đã cập nhật phiếu '${updated.ticket_code}' sang trạng thái ${updated.status}.`,
      );
      await loadData();
    } catch (err) {
      setUpdateError(extractApiErrorMessage(err, 'Không thể cập nhật phiếu sự cố.'));
    } finally {
      setUpdating(false);
    }
  };

  const handleDeleteTicket = async (ticket: IncidentTicket) => {
    if (!window.confirm(`Xác nhận xóa phiếu sự cố '${ticket.ticket_code}'?`)) return;
    setDeletingId(ticket.id);
    setError(null);
    setNotice(null);
    try {
      const res = await deleteTicketApi(ticket.id);
      setNotice(res.message);
      setTickets((prev) => prev.filter((item) => item.id !== ticket.id));
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Không thể xóa phiếu sự cố.'));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl bg-factory-card/90 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs font-mono text-slate-400">
            <span>TỔNG PHIẾU SỰ CỐ</span>
            <AlertTriangle className="w-4 h-4 text-brand-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold font-mono text-white">{stats.total}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Toàn bộ lịch sử vận hành</div>
        </div>

        <div className="rounded-xl bg-factory-card/90 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs font-mono text-slate-400">
            <span>ĐANG MỞ (OPEN)</span>
            <AlertCircle className="w-4 h-4 text-rose-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold font-mono text-rose-400">
            {stats.open}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Chờ tiếp nhận xử lý</div>
        </div>

        <div className="rounded-xl bg-factory-card/90 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs font-mono text-slate-400">
            <span>ĐANG XỬ LÝ</span>
            <Wrench className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold font-mono text-amber-300">
            {stats.inProgress}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Kỹ sư đang can thiệp</div>
        </div>

        <div className="rounded-xl bg-factory-card/90 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs font-mono text-slate-400">
            <span>ĐÃ KHẮC PHỤC</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold font-mono text-emerald-400">
            {stats.resolved}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">RESOLVED / CLOSED</div>
        </div>
      </div>

      {/* Feedback Banners */}
      {notice && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            <span>{notice}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filters & Create Ticket Bar */}
      <div className="rounded-2xl bg-factory-panel/90 border border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchErrorCode}
              onChange={(e) => setSearchErrorCode(e.target.value)}
              placeholder="Tìm mã phiếu, mã lỗi (E-204)..."
              className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-brand-400"
            />
          </div>

          <select
            aria-label="Lọc theo máy trạm"
            value={filterMachineId}
            onChange={(e) => setFilterMachineId(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-brand-400"
          >
            <option value="">Tất cả thiết bị</option>
            {machines.map((mac) => (
              <option key={mac.id} value={mac.id}>
                {mac.machine_code} — {mac.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Lọc theo trạng thái phiếu"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as TicketStatus | '')}
            className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-brand-400"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="OPEN">OPEN</option>
            <option value="IN_PROGRESS">IN_PROGRESS</option>
            <option value="RESOLVED">RESOLVED</option>
            <option value="CLOSED">CLOSED</option>
          </select>

          <select
            aria-label="Lọc theo mức ưu tiên"
            value={filterPriority}
            onChange={(e) => setFilterPriority(e.target.value as TicketPriority | '')}
            className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-brand-400"
          >
            <option value="">Tất cả mức ưu tiên</option>
            <option value="CRITICAL">CRITICAL</option>
            <option value="HIGH">HIGH</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="LOW">LOW</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold shadow-glow-blue"
            >
              <Plus className="w-4 h-4" />
              <span>Tạo Phiếu Sự cố</span>
            </button>
          )}
        </div>
      </div>

      {/* Ticket List */}
      <div className="space-y-3">
        {loading && tickets.length === 0 ? (
          <div className="rounded-2xl bg-factory-card/90 border border-slate-800 p-12 text-center text-slate-400 font-mono text-xs">
            <Loader2 className="w-6 h-6 text-brand-400 animate-spin mx-auto mb-2" />
            Đang tải danh sách phiếu báo sự cố...
          </div>
        ) : filteredTickets.length === 0 ? (
          <div className="rounded-2xl bg-factory-card/90 border border-slate-800 p-12 text-center text-slate-400 text-sm">
            Chưa có phiếu sự cố nào khớp bộ lọc hiện tại.
          </div>
        ) : (
          filteredTickets.map((ticket) => {
            const machine = machineMap.get(ticket.machine_id);
            const linkedSop = ticket.suggested_sop_id
              ? sopMap.get(ticket.suggested_sop_id)
              : null;
            const statusMeta = TICKET_STATUS_META[ticket.status];
            const prioMeta = TICKET_PRIORITY_META[ticket.priority];
            const mttrLabel = computeMttrLabel(ticket.started_at, ticket.resolved_at);

            return (
              <div
                key={ticket.id}
                className="rounded-2xl bg-factory-card/90 border border-slate-800 hover:border-slate-700 p-4 sm:p-5 space-y-3 shadow-md transition-colors"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-white">
                        {ticket.ticket_code}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-950/80 border border-amber-500/40 text-amber-300 font-mono text-xs font-bold">
                        {ticket.error_code}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-lg border text-[10px] font-mono font-semibold whitespace-nowrap ${prioMeta.badgeClass}`}
                      >
                        {prioMeta.label}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-lg border text-[11px] font-mono font-semibold whitespace-nowrap ${statusMeta.badgeClass}`}
                      >
                        {statusMeta.label}
                      </span>
                      {mttrLabel && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-950/70 border border-emerald-500/30 text-emerald-300 text-[11px] font-mono">
                          <Clock className="w-3 h-3" />
                          MTTR: {mttrLabel}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-cyan-300 font-mono">
                      <Cpu className="w-3.5 h-3.5" />
                      <span>
                        {machine
                          ? `${machine.machine_code} — ${machine.name}`
                          : ticket.machine_id}
                      </span>
                    </div>

                    <p className="text-sm text-slate-200 leading-relaxed">{ticket.description}</p>

                    {ticket.resolution_notes && (
                      <div className="p-2.5 rounded-lg bg-emerald-950/30 border border-emerald-500/20 text-xs text-emerald-200">
                        <span className="font-mono font-semibold text-emerald-300">
                          Ghi chú xử lý:{' '}
                        </span>
                        {ticket.resolution_notes}
                      </div>
                    )}
                  </div>

                  {/* Row Actions */}
                  <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                    {linkedSop && (
                      <button
                        type="button"
                        onClick={() =>
                          setPdfTarget({
                            docId: linkedSop.id,
                            docCode: linkedSop.document_code,
                            title: linkedSop.title,
                            fileName: linkedSop.file_name,
                            initialPage: ticket.suggested_page ?? 1,
                            snippet: ticket.suggested_snippet ?? undefined,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-950/70 hover:bg-sky-900/70 border border-brand-400/40 text-brand-400 text-xs font-mono font-semibold transition-colors"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>
                          {linkedSop.document_code} | Trang {ticket.suggested_page ?? 1}
                        </span>
                      </button>
                    )}

                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => openUpdateModal(ticket)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold transition-colors"
                      >
                        <Wrench className="w-3.5 h-3.5 text-amber-400" />
                        <span>Cập nhật tiến độ</span>
                      </button>
                    )}

                    {isAdmin && (
                      <button
                        type="button"
                        disabled={deletingId === ticket.id}
                        onClick={() => void handleDeleteTicket(ticket)}
                        className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-950/70 border border-slate-700 hover:border-rose-500/40 text-slate-400 hover:text-rose-300"
                        title="Xóa phiếu sự cố"
                      >
                        {deletingId === ticket.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {ticket.suggested_snippet && (
                  <div className="p-3 rounded-xl bg-factory-darkest/90 border border-slate-800 text-[11px] font-mono text-slate-300 leading-relaxed">
                    <span className="text-brand-400 font-semibold">AI Gợi ý SOP: </span>
                    {ticket.suggested_snippet}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Create Ticket Modal with Live AI SOP Auto-Suggest */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tạo phiếu sự cố mới"
          onClick={(e) => {
            if (e.target === e.currentTarget && !creating) setCreateOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-factory-panel border border-brand-400/30 shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-400" />
                <div>
                  <h3 className="text-sm font-bold text-white">Tạo Phiếu Báo Sự cố Mới</h3>
                  <p className="text-[11px] font-mono text-slate-400">
                    Tự động đối soát &amp; gợi ý SOP khắc phục ngay khi nhập mã lỗi
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !creating && setCreateOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-5 space-y-4 text-xs">
              {createError && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-200">
                  <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
                  <span>{createError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono uppercase tracking-wider text-slate-300 mb-1.5">
                    Thiết bị / Máy trạm *
                  </label>
                  <select
                    required
                    value={machineId}
                    onChange={(e) => setMachineId(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-white focus:outline-none focus:border-brand-400"
                  >
                    {machines.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.machine_code} — {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-mono uppercase tracking-wider text-slate-300 mb-1.5">
                    Mức độ ưu tiên
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TicketPriority)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-white focus:outline-none focus:border-brand-400"
                  >
                    <option value="LOW">LOW — Thấp</option>
                    <option value="MEDIUM">MEDIUM — Trung bình</option>
                    <option value="HIGH">HIGH — Cao</option>
                    <option value="CRITICAL">CRITICAL — Khẩn cấp</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-mono uppercase tracking-wider text-slate-300">
                    Mã lỗi / Cảnh báo trên máy *
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleManualSuggest()}
                    className="inline-flex items-center gap-1 text-[11px] font-mono text-brand-400 hover:text-cyan-300"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Tìm gợi ý SOP</span>
                  </button>
                </div>
                <input
                  type="text"
                  required
                  maxLength={50}
                  value={errorCode}
                  onChange={(e) => setErrorCode(e.target.value)}
                  placeholder="VD: E-204, SP-203, ESD-01"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-brand-400"
                />
              </div>

              <div>
                <label className="block font-mono uppercase tracking-wider text-slate-300 mb-1.5">
                  Mô tả hiện tượng sự cố *
                </label>
                <textarea
                  rows={3}
                  required
                  maxLength={1000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Mô tả chi tiết lỗi phát hiện trên dây chuyền SMT..."
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-brand-400"
                />
              </div>

              {/* Live AI Auto-Suggest Card */}
              {(suggestLoading || suggestion || suggestChecked) && (
                <div
                  className={`rounded-xl border p-3.5 space-y-2 ${
                    suggestion
                      ? 'bg-sky-950/35 border-brand-400/50'
                      : 'bg-slate-900/70 border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-mono font-semibold text-brand-400">
                      <Bot className="w-4 h-4" />
                      <span>AI Auto-Suggest Quy trình SOP</span>
                    </div>
                    {suggestLoading && (
                      <Loader2 className="w-3.5 h-3.5 text-brand-400 animate-spin" />
                    )}
                  </div>

                  {suggestion ? (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-sky-950 border border-sky-500/40 text-sky-300 font-mono font-bold">
                            {suggestion.document_code}
                          </span>
                          <span className="text-white font-semibold">
                            {suggestion.title}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-700/50 font-mono text-[10px]">
                            Khớp {Math.round(suggestion.score * 100)}% • Trang{' '}
                            {suggestion.suggested_page}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setPdfTarget({
                              docId: suggestion.suggested_sop_id,
                              docCode: suggestion.document_code,
                              title: suggestion.title,
                              fileName: suggestion.file_name,
                              initialPage: suggestion.suggested_page,
                              score: suggestion.score,
                              snippet: suggestion.suggested_snippet,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-600/25 hover:bg-brand-600/40 border border-brand-400/50 text-sky-200 font-mono text-[11px] font-semibold"
                        >
                          <FileText className="w-3 h-3" />
                          <span>Xem PDF trang {suggestion.suggested_page}</span>
                        </button>
                      </div>

                      <p className="p-2.5 rounded-lg bg-factory-darkest border border-slate-800 font-mono text-[11px] text-slate-300 leading-relaxed">
                        {suggestion.suggested_snippet}
                      </p>
                    </div>
                  ) : !suggestLoading ? (
                    <p className="text-[11px] text-slate-400 font-mono">
                      Chưa tìm thấy quy trình SOP khớp cao trong ChromaDB (vẫn có thể tạo phiếu và kỹ sư trưởng xử lý trực tiếp).
                    </p>
                  ) : null}
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-800">
                <button
                  type="button"
                  disabled={creating}
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 font-medium"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-500 text-white font-semibold inline-flex items-center gap-2 shadow-glow-blue disabled:opacity-60"
                >
                  {creating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang lưu phiếu...</span>
                    </>
                  ) : (
                    <span>Tạo Phiếu Sự cố</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Status Modal (Strict State Machine) */}
      {editingTicket && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cập nhật tiến độ phiếu sự cố"
          onClick={(e) => {
            if (e.target === e.currentTarget && !updating) setEditingTicket(null);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-factory-panel border border-brand-400/30 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">
                  Cập nhật Phiếu {editingTicket.ticket_code}
                </h3>
                <p className="text-[11px] font-mono text-slate-400">
                  Trạng thái hiện tại: {editingTicket.status}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !updating && setEditingTicket(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateSubmit} className="p-5 space-y-4 text-xs">
              {updateError && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-200">
                  <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
                  <span>{updateError}</span>
                </div>
              )}

              <div>
                <label className="block font-mono uppercase tracking-wider text-slate-300 mb-1.5">
                  Chuyển sang trạng thái hợp lệ (State Machine)
                </label>
                <select
                  value={targetStatus}
                  onChange={(e) => setTargetStatus(e.target.value as TicketStatus)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-white font-mono focus:outline-none focus:border-brand-400"
                >
                  {[editingTicket.status, ...NEXT_ALLOWED_STATUSES[editingTicket.status]].map(
                    (st) => (
                      <option key={st} value={st}>
                        {TICKET_STATUS_META[st].label}
                      </option>
                    ),
                  )}
                </select>
                {editingTicket.status === 'OPEN' && (
                  <p className="mt-1 text-[11px] text-amber-300/90 font-mono">
                    Quy tắc xưởng: Không cho phép nhảy cóc từ OPEN sang RESOLVED; phải qua IN_PROGRESS.
                  </p>
                )}
              </div>

              <div>
                <label className="block font-mono uppercase tracking-wider text-slate-300 mb-1.5">
                  Ghi chú khắc phục (Resolution Notes)
                </label>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder="Ghi nhận bước đã thao tác hoặc linh kiện đã thay thế..."
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-brand-400"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-800">
                <button
                  type="button"
                  disabled={updating}
                  onClick={() => setEditingTicket(null)}
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 font-medium"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={updating}
                  className="px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-500 text-white font-semibold inline-flex items-center gap-2 shadow-glow-blue disabled:opacity-60"
                >
                  {updating && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Lưu cập nhật</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <PdfViewerModal target={pdfTarget} onClose={() => setPdfTarget(null)} />
    </div>
  );
}
