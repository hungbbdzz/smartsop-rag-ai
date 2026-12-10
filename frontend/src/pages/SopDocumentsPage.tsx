import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Database,
  Eye,
  FileText,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { extractApiErrorMessage } from '../api/errors';
import { listMachinesApi, listProductionLinesApi } from '../api/factory';
import {
  deleteSopDocumentApi,
  listSopDocumentsApi,
  triggerSopIngestionApi,
  uploadSopDocumentApi,
} from '../api/sops';
import { PdfViewerModal, type PdfViewerTarget } from '../components/pdf/PdfViewerModal';
import { useAuthStore } from '../store/authStore';
import { hasRole } from '../types/auth';
import type { IngestionStatus } from '../types/chat';
import {
  INGESTION_STATUS_META,
  type Machine,
  type ProductionLine,
  type SopDocument,
} from '../types/factory';

function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function SopDocumentsPage() {
  const user = useAuthStore((s) => s.user);
  const canManage = hasRole(user?.role, ['FACTORY_MANAGER', 'ADMIN']);
  const isAdmin = hasRole(user?.role, ['ADMIN']);

  const [sops, setSops] = useState<SopDocument[]>([]);
  const [lines, setLines] = useState<ProductionLine[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterLineId, setFilterLineId] = useState('');
  const [filterMachineId, setFilterMachineId] = useState('');
  const [filterStatus, setFilterStatus] = useState<IngestionStatus | ''>('');

  // Row action loading states
  const [ingestingId, setIngestingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pdfTarget, setPdfTarget] = useState<PdfViewerTarget | null>(null);

  // Upload modal state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [documentCode, setDocumentCode] = useState('');
  const [title, setTitle] = useState('');
  const [version, setVersion] = useState('1.0');
  const [uploadLineId, setUploadLineId] = useState('');
  const [uploadMachineId, setUploadMachineId] = useState('');
  const [autoIngest, setAutoIngest] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sopList, lineList, machineList] = await Promise.all([
        listSopDocumentsApi(),
        listProductionLinesApi(),
        listMachinesApi(),
      ]);
      setSops(sopList);
      setLines(lineList);
      setMachines(machineList);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Không thể tải danh sách tài liệu SOP.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const lineMap = useMemo(
    () => new Map(lines.map((line) => [line.id, line])),
    [lines],
  );
  const machineMap = useMemo(
    () => new Map(machines.map((mac) => [mac.id, mac])),
    [machines],
  );

  const filteredSops = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sops.filter((doc) => {
      if (filterLineId && doc.line_id !== filterLineId) return false;
      if (filterMachineId && doc.machine_id !== filterMachineId) return false;
      if (filterStatus && doc.ingestion_status !== filterStatus) return false;
      if (q) {
        const haystack =
          `${doc.document_code} ${doc.title} ${doc.file_name}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [sops, searchQuery, filterLineId, filterMachineId, filterStatus]);

  const stats = useMemo(() => {
    const completed = sops.filter((d) => d.ingestion_status === 'COMPLETED').length;
    const active = sops.filter(
      (d) => d.ingestion_status === 'PENDING' || d.ingestion_status === 'PROCESSING',
    ).length;
    const totalChunks = sops.reduce((sum, d) => sum + (d.chunk_count || 0), 0);
    return { total: sops.length, completed, active, totalChunks };
  }, [sops]);

  const uploadMachinesFiltered = useMemo(() => {
    if (!uploadLineId) return machines;
    return machines.filter((m) => m.line_id === uploadLineId);
  }, [machines, uploadLineId]);

  const handleTriggerIngest = async (doc: SopDocument) => {
    setIngestingId(doc.id);
    setError(null);
    setNotice(null);
    try {
      const res = await triggerSopIngestionApi(doc.id);
      setNotice(res.message);
      await loadData();
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Không thể kích hoạt nạp vector cho tài liệu.'));
    } finally {
      setIngestingId(null);
    }
  };

  const handleDeleteSop = async (doc: SopDocument) => {
    if (
      !window.confirm(
        `Xác nhận xóa tài liệu '${doc.document_code} — ${doc.title}' và toàn bộ vector ChromaDB liên kết?`,
      )
    ) {
      return;
    }
    setDeletingId(doc.id);
    setError(null);
    setNotice(null);
    try {
      const res = await deleteSopDocumentApi(doc.id);
      setNotice(res.message);
      setSops((prev) => prev.filter((item) => item.id !== doc.id));
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Không thể xóa tài liệu SOP.'));
    } finally {
      setDeletingId(null);
    }
  };

  const resetUploadModal = () => {
    setSelectedFile(null);
    setDocumentCode('');
    setTitle('');
    setVersion('1.0');
    setUploadLineId('');
    setUploadMachineId('');
    setAutoIngest(true);
    setUploadError(null);
  };

  const handleUploadSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setUploadError('Vui lòng chọn file PDF quy trình chuẩn.');
      return;
    }
    if (!documentCode.trim() || !title.trim()) {
      setUploadError('Vui lòng nhập đầy đủ mã hiệu tài liệu và tiêu đề.');
      return;
    }

    setUploading(true);
    setUploadError(null);
    setNotice(null);

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('document_code', documentCode.trim());
    formData.append('title', title.trim());
    formData.append('version', version.trim() || '1.0');
    if (uploadLineId) formData.append('line_id', uploadLineId);
    if (uploadMachineId) formData.append('machine_id', uploadMachineId);
    formData.append('auto_ingest', String(autoIngest));

    try {
      const created = await uploadSopDocumentApi(formData);
      setUploadOpen(false);
      resetUploadModal();
      setNotice(
        `Đã tải lên thành công '${created.document_code}' (${created.page_count} trang).`,
      );
      await loadData();
    } catch (err) {
      setUploadError(
        extractApiErrorMessage(err, 'Tải lên PDF thất bại. Vui lòng kiểm tra dữ liệu.'),
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      {/* Top KPI Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl bg-factory-card/90 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs font-mono text-slate-400">
            <span>TỔNG TÀI LIỆU SOP</span>
            <FileText className="w-4 h-4 text-brand-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold font-mono text-white">{stats.total}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Quy trình &amp; tài liệu hãng</div>
        </div>

        <div className="rounded-xl bg-factory-card/90 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs font-mono text-slate-400">
            <span>ĐÃ NẠP VECTOR</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold font-mono text-emerald-400">
            {stats.completed}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Sẵn sàng cho RAG AI</div>
        </div>

        <div className="rounded-xl bg-factory-card/90 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs font-mono text-slate-400">
            <span>ĐANG CHỜ / NẠP</span>
            <Layers className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold font-mono text-amber-300">
            {stats.active}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Trạng thái PENDING / PROCESSING</div>
        </div>

        <div className="rounded-xl bg-factory-card/90 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs font-mono text-slate-400">
            <span>CHUNKS VECTOR</span>
            <Database className="w-4 h-4 text-purple-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold font-mono text-purple-300">
            {stats.totalChunks}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Phân đoạn Table-Aware</div>
        </div>
      </div>

      {/* Feedback Banners */}
      {notice && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-emerald-300 hover:text-white"
          >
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
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-rose-300 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter & Actions Toolbar */}
      <div className="rounded-2xl bg-factory-panel/90 border border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm mã SOP, tiêu đề, tên file..."
              className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-brand-400"
            />
          </div>

          <select
            aria-label="Lọc theo dây chuyền"
            value={filterLineId}
            onChange={(e) => setFilterLineId(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-brand-400"
          >
            <option value="">Tất cả dây chuyền</option>
            {lines.map((line) => (
              <option key={line.id} value={line.id}>
                {line.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Lọc theo thiết bị"
            value={filterMachineId}
            onChange={(e) => setFilterMachineId(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-brand-400"
          >
            <option value="">Tất cả máy trạm</option>
            {machines.map((mac) => (
              <option key={mac.id} value={mac.id}>
                {mac.machine_code} — {mac.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Lọc theo trạng thái nạp vector"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as IngestionStatus | '')}
            className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-brand-400"
          >
            <option value="">Mọi trạng thái Vector</option>
            <option value="COMPLETED">COMPLETED (Sẵn sàng)</option>
            <option value="PROCESSING">PROCESSING (Đang xử lý)</option>
            <option value="PENDING">PENDING (Chờ nạp)</option>
            <option value="FAILED">FAILED (Lỗi)</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>

          {canManage && (
            <button
              type="button"
              onClick={() => {
                resetUploadModal();
                setUploadOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold transition-colors shadow-glow-blue"
            >
              <Plus className="w-4 h-4" />
              <span>Tải lên SOP (PDF)</span>
            </button>
          )}
        </div>
      </div>

      {/* SOP Documents Table */}
      <div className="rounded-2xl bg-factory-card/90 border border-slate-800 overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-900/95 border-b border-slate-800 text-[11px] font-mono uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3">Mã &amp; Tên quy trình</th>
                <th className="px-4 py-3">Dây chuyền / Thiết bị</th>
                <th className="px-4 py-3">Trang / Chunks</th>
                <th className="px-4 py-3">Trạng thái Vector</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {loading && sops.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-slate-400 font-mono">
                    <Loader2 className="w-6 h-6 text-brand-400 animate-spin mx-auto mb-2" />
                    Đang tải danh mục tài liệu SOP...
                  </td>
                </tr>
              ) : filteredSops.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-slate-400">
                    Không có tài liệu SOP nào phù hợp với bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                filteredSops.map((doc) => {
                  const statusMeta = INGESTION_STATUS_META[doc.ingestion_status];
                  const line = doc.line_id ? lineMap.get(doc.line_id) : null;
                  const machine = doc.machine_id ? machineMap.get(doc.machine_id) : null;

                  return (
                    <tr
                      key={doc.id}
                      className="hover:bg-slate-900/50 transition-colors"
                    >
                      <td className="px-4 py-3.5 align-top max-w-md">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-sky-950/90 border border-sky-500/40 text-brand-400 font-mono text-[11px] font-bold">
                            {doc.document_code}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[10px]">
                            v{doc.version}
                          </span>
                        </div>
                        <div className="mt-1.5 font-semibold text-white text-sm leading-snug">
                          {doc.title}
                        </div>
                        <div className="mt-1 font-mono text-[11px] text-slate-400 truncate">
                          {doc.file_name} • {formatBytes(doc.file_size)}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 align-top space-y-1">
                        {line ? (
                          <div className="text-slate-200 font-medium">{line.name}</div>
                        ) : (
                          <div className="text-slate-500 italic">Dùng chung toàn xưởng</div>
                        )}
                        {machine && (
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-700 font-mono text-[11px] text-cyan-300 whitespace-nowrap">
                            <Cpu className="w-3 h-3 flex-shrink-0" />
                            <span>{machine.machine_code}</span>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 align-top font-mono whitespace-nowrap">
                        <div className="text-white font-semibold">{doc.page_count} trang</div>
                        <div className="text-slate-400 text-[11px] mt-0.5">
                          {doc.chunk_count} chunks
                        </div>
                      </td>

                      <td className="px-4 py-3.5 align-top whitespace-nowrap">
                        <span
                          title={doc.ingestion_error || undefined}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-mono font-semibold whitespace-nowrap ${statusMeta.badgeClass}`}
                        >
                          {doc.ingestion_status === 'PROCESSING' && (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          )}
                          <span>{statusMeta.label}</span>
                        </span>
                        {doc.ingestion_error && (
                          <p className="mt-1 text-[11px] text-rose-400 max-w-[200px] line-clamp-2">
                            {doc.ingestion_error}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5 align-top text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setPdfTarget({
                                docId: doc.id,
                                docCode: doc.document_code,
                                title: doc.title,
                                fileName: doc.file_name,
                                initialPage: 1,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-brand-600/20 border border-slate-700 hover:border-brand-400/60 text-sky-300 font-medium transition-colors whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Xem PDF</span>
                          </button>

                          {canManage && (
                            <button
                              type="button"
                              disabled={ingestingId === doc.id}
                              onClick={() => void handleTriggerIngest(doc)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-emerald-950/60 border border-slate-700 hover:border-emerald-500/40 text-emerald-300 font-medium transition-colors disabled:opacity-50 whitespace-nowrap"
                              title="Kích hoạt bóc tách PDF và nạp lại vector ChromaDB"
                            >
                              {ingestingId === doc.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <RefreshCw className="w-3.5 h-3.5" />
                              )}
                              <span>Nạp Vector</span>
                            </button>
                          )}

                          {isAdmin && (
                            <button
                              type="button"
                              disabled={deletingId === doc.id}
                              onClick={() => void handleDeleteSop(doc)}
                              className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-950/70 border border-slate-700 hover:border-rose-500/40 text-slate-400 hover:text-rose-300 transition-colors disabled:opacity-50"
                              title="Xóa tài liệu SOP"
                              aria-label={`Xóa ${doc.document_code}`}
                            >
                              {deletingId === doc.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Upload SOP PDF Modal (Manager / Admin) */}
      {uploadOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tải lên tài liệu SOP mới"
          onClick={(e) => {
            if (e.target === e.currentTarget && !uploading) {
              setUploadOpen(false);
            }
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg rounded-2xl bg-factory-panel border border-brand-400/30 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Upload className="w-5 h-5 text-brand-400" />
                <div>
                  <h3 className="text-sm font-bold text-white">Tải lên Tài liệu SOP Mới</h3>
                  <p className="text-[11px] font-mono text-slate-400">
                    Tự động kiểm tra trùng lặp SHA-256 trước khi lưu
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !uploading && setUploadOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="p-5 space-y-4 text-xs">
              {uploadError && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-200">
                  <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
                  <span>{uploadError}</span>
                </div>
              )}

              <div>
                <label className="block font-mono uppercase tracking-wider text-slate-300 mb-1.5">
                  Tệp tài liệu PDF *
                </label>
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  required
                  onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-slate-200 file:mr-3 file:py-1 file:px-3 file:rounded-md file:border-0 file:bg-brand-600/30 file:text-sky-300 file:font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono uppercase tracking-wider text-slate-300 mb-1.5">
                    Mã hiệu SOP *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={50}
                    value={documentCode}
                    onChange={(e) => setDocumentCode(e.target.value)}
                    placeholder="VD: SOP-PRINTER-006"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-brand-400"
                  />
                </div>

                <div>
                  <label className="block font-mono uppercase tracking-wider text-slate-300 mb-1.5">
                    Phiên bản
                  </label>
                  <input
                    type="text"
                    maxLength={20}
                    value={version}
                    onChange={(e) => setVersion(e.target.value)}
                    placeholder="1.0"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-brand-400"
                  />
                </div>
              </div>

              <div>
                <label className="block font-mono uppercase tracking-wider text-slate-300 mb-1.5">
                  Tiêu đề tài liệu *
                </label>
                <input
                  type="text"
                  required
                  maxLength={255}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Quy trình vận hành & xử lý lỗi máy..."
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-brand-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono uppercase tracking-wider text-slate-300 mb-1.5">
                    Dây chuyền (Tùy chọn)
                  </label>
                  <select
                    value={uploadLineId}
                    onChange={(e) => {
                      setUploadLineId(e.target.value);
                      setUploadMachineId('');
                    }}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-200 focus:outline-none focus:border-brand-400"
                  >
                    <option value="">Dùng chung toàn xưởng</option>
                    {lines.map((line) => (
                      <option key={line.id} value={line.id}>
                        {line.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-mono uppercase tracking-wider text-slate-300 mb-1.5">
                    Máy trạm (Tùy chọn)
                  </label>
                  <select
                    value={uploadMachineId}
                    onChange={(e) => setUploadMachineId(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-slate-200 focus:outline-none focus:border-brand-400"
                  >
                    <option value="">Không gắn máy cụ thể</option>
                    {uploadMachinesFiltered.map((mac) => (
                      <option key={mac.id} value={mac.id}>
                        {mac.machine_code} — {mac.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer text-slate-300">
                <input
                  type="checkbox"
                  checked={autoIngest}
                  onChange={(e) => setAutoIngest(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-900 text-brand-500 focus:ring-brand-500"
                />
                <span>Tự động bóc tách PDF &amp; nạp vector vào ChromaDB ngay sau khi tải lên</span>
              </label>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-800">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => setUploadOpen(false)}
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 font-medium"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-500 text-white font-semibold inline-flex items-center gap-2 shadow-glow-blue disabled:opacity-60"
                >
                  {uploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang tải lên...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4" />
                      <span>Tải lên &amp; Lưu SOP</span>
                    </>
                  )}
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
