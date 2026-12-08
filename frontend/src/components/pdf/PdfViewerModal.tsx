import { useEffect, useState } from 'react';
import axios from 'axios';
import {
  AlertCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import { fetchSopPdfBlobApi } from '../../api/sopFiles';

export interface PdfViewerTarget {
  docId: string;
  docCode?: string;
  title?: string;
  fileName: string;
  initialPage?: number;
  sectionTitle?: string;
  score?: number;
  snippet?: string;
}

interface PdfViewerModalProps {
  target: PdfViewerTarget | null;
  onClose: () => void;
}

async function resolveBlobErrorDetail(err: unknown): Promise<string> {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data;
    if (data instanceof Blob) {
      try {
        const rawText = await data.text();
        const parsed = JSON.parse(rawText) as { detail?: unknown };
        if (typeof parsed.detail === 'string' && parsed.detail.trim()) {
          return parsed.detail;
        }
      } catch {
        // Fallback to HTTP status below
      }
    } else if (
      data &&
      typeof data === 'object' &&
      'detail' in data &&
      typeof (data as { detail?: unknown }).detail === 'string'
    ) {
      return (data as { detail: string }).detail;
    }

    if (err.response?.status === 404) {
      return 'Không tìm thấy tệp PDF vật lý trên máy chủ.';
    }
    if (!err.response) {
      return 'Không thể kết nối tới máy chủ tải tài liệu PDF.';
    }
  }
  return 'Không thể tải tệp PDF. Vui lòng thử lại.';
}

export function PdfViewerModal({ target, onClose }: PdfViewerModalProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState<number>(1);
  const [pageInput, setPageInput] = useState<string>('1');
  const [showExcerpt, setShowExcerpt] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (!target) return;
    const nextPage = Math.max(1, target.initialPage ?? 1);
    setPage(nextPage);
    setPageInput(String(nextPage));
    setShowExcerpt(Boolean(target.snippet || target.sectionTitle));
  }, [target]);

  useEffect(() => {
    if (!target) {
      setBlobUrl(null);
      setError(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    let objectUrl: string | null = null;
    let active = true;

    setLoading(true);
    setError(null);
    setBlobUrl(null);

    fetchSopPdfBlobApi(target.docId, controller.signal)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setBlobUrl(objectUrl);
        setLoading(false);
      })
      .catch(async (err) => {
        if (!active || controller.signal.aborted || axios.isCancel(err)) {
          return;
        }
        const detail = await resolveBlobErrorDetail(err);
        if (active) {
          setError(detail);
          setLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [target?.docId, reloadTick]);

  useEffect(() => {
    if (!target) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [target, onClose]);

  if (!target) return null;

  const commitPageNumber = (next: number) => {
    const clamped = Math.max(1, Math.floor(next));
    setPage(clamped);
    setPageInput(String(clamped));
  };

  const iframeSrc = blobUrl ? `${blobUrl}#page=${page}&view=FitH` : '';
  const hasExcerptContext = Boolean(target.snippet || target.sectionTitle);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Xem tài liệu ${target.fileName}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-5"
    >
      <div className="w-full max-w-6xl h-[92vh] rounded-2xl bg-factory-panel border border-brand-400/30 shadow-2xl flex flex-col overflow-hidden">
        {/* Top Modal Toolbar */}
        <div className="px-4 py-3 bg-factory-darkest/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-sky-950/90 border border-brand-400/40 flex items-center justify-center text-brand-400 flex-shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                {target.docCode && (
                  <span className="px-2 py-0.5 rounded bg-sky-950 border border-sky-500/40 text-brand-400 font-mono text-[11px] font-bold">
                    {target.docCode}
                  </span>
                )}
                <h2 className="text-sm font-bold text-white truncate max-w-md">
                  {target.title || target.fileName}
                </h2>
              </div>
              <p className="text-[11px] font-mono text-slate-400 truncate">{target.fileName}</p>
            </div>
          </div>

          {/* Page Navigation & File Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-900 border border-slate-700 rounded-lg px-1.5 py-1">
              <button
                type="button"
                onClick={() => commitPageNumber(page - 1)}
                disabled={page <= 1 || !blobUrl}
                className="p-1 rounded hover:bg-slate-800 text-slate-300 disabled:opacity-40"
                title="Trang trước"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <span className="text-xs font-mono text-slate-400 px-1">Trang</span>
              <input
                type="number"
                min={1}
                aria-label="Số trang PDF"
                value={pageInput}
                disabled={!blobUrl}
                onChange={(e) => setPageInput(e.target.value)}
                onBlur={() => {
                  const parsed = Number.parseInt(pageInput, 10);
                  commitPageNumber(Number.isNaN(parsed) ? page : parsed);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const parsed = Number.parseInt(pageInput, 10);
                    commitPageNumber(Number.isNaN(parsed) ? page : parsed);
                  }
                }}
                className="w-12 bg-factory-darkest border border-slate-700 rounded px-1.5 py-0.5 text-center text-xs font-mono text-white focus:outline-none focus:border-brand-400"
              />

              <button
                type="button"
                onClick={() => commitPageNumber(page + 1)}
                disabled={!blobUrl}
                className="p-1 rounded hover:bg-slate-800 text-slate-300 disabled:opacity-40"
                title="Trang sau"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {blobUrl && (
              <>
                <button
                  type="button"
                  onClick={() => window.open(`${blobUrl}#page=${page}`, '_blank')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium transition-colors"
                  title="Mở PDF trong tab mới"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-brand-400" />
                  <span className="hidden sm:inline">Mở tab mới</span>
                </button>

                <a
                  href={blobUrl}
                  download={target.fileName}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium transition-colors"
                  title="Tải xuống PDF"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="hidden sm:inline">Tải về</span>
                </a>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-950/70 border border-slate-700 hover:border-rose-500/40 text-slate-300 hover:text-rose-300 transition-colors"
              aria-label="Đóng cửa sổ PDF"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Optional Verified Excerpt Context Strip */}
        {hasExcerptContext && (
          <div className="bg-slate-900/90 border-b border-slate-800 px-4 py-2 flex-shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                <span className="px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-700/50 text-[11px] font-semibold">
                  Đoạn trích dẫn đối soát — Trang {page}
                </span>
                {target.sectionTitle && (
                  <span className="text-sky-300 truncate max-w-xl">
                    Mục: {target.sectionTitle}
                  </span>
                )}
                {typeof target.score === 'number' && target.score > 0 && (
                  <span className="text-slate-400">
                    ({Math.round(target.score * 100)}% khớp)
                  </span>
                )}
              </div>

              {target.snippet && (
                <button
                  type="button"
                  onClick={() => setShowExcerpt((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400 hover:text-white"
                >
                  <span>{showExcerpt ? 'Thu gọn' : 'Xem trích đoạn'}</span>
                  {showExcerpt ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>

            {showExcerpt && target.snippet && (
              <p className="mt-2 p-2.5 rounded-lg bg-factory-darkest border border-slate-800 text-[11px] font-mono text-slate-300 leading-relaxed max-h-24 overflow-y-auto">
                {target.snippet}
              </p>
            )}
          </div>
        )}

        {/* PDF Canvas Area */}
        <div className="flex-1 bg-slate-950 relative overflow-hidden">
          {loading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-slate-300">
              <Loader2 className="w-8 h-8 text-brand-400 animate-spin" />
              <p className="text-xs font-mono text-slate-400">
                Đang tải tài liệu PDF bảo mật từ máy chủ...
              </p>
            </div>
          )}

          {!loading && error && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-rose-950/70 border border-rose-500/40 flex items-center justify-center text-rose-400">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div className="max-w-md space-y-1">
                <h3 className="text-sm font-bold text-white">Không mở được tài liệu PDF</h3>
                <p className="text-xs text-rose-300">{error}</p>
              </div>
              <button
                type="button"
                onClick={() => setReloadTick((prev) => prev + 1)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Thử lại</span>
              </button>
            </div>
          )}

          {!loading && !error && blobUrl && (
            <iframe
              key={iframeSrc}
              src={iframeSrc}
              title={target.fileName}
              className="w-full h-full border-0 bg-slate-950"
            />
          )}
        </div>
      </div>
    </div>
  );
}
