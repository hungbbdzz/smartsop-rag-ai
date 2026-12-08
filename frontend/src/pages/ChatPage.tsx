import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Filter,
  Loader2,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { listSopOptionsApi } from '../api/chat';
import { MarkdownMessage } from '../components/chat/MarkdownMessage';
import { PdfViewerModal, type PdfViewerTarget } from '../components/pdf/PdfViewerModal';
import { useChatStream } from '../hooks/useChatStream';
import type { ChatCitation, SopDocumentOption } from '../types/chat';

interface SamplePrompt {
  code: string;
  label: string;
  question: string;
}

const SAMPLE_PROMPTS: SamplePrompt[] = [
  {
    code: 'E-204',
    label: 'Lỗi kẹt Feeder E-204',
    question: 'Máy báo lỗi E-204 Feeder Jam / Pickup Reject, quy trình xử lý từng bước là gì?',
  },
  {
    code: 'REFLOW',
    label: 'Khuyết tật Tombstoning & Voiding',
    question: 'Nguyên nhân và cách khắc phục lỗi Tombstoning và BGA/QFN Voiding khi hàn Reflow?',
  },
  {
    code: 'ESD-01',
    label: 'Cảnh báo vòng đeo tay ESD-01',
    question: 'Khi cảnh báo ESD-01 Wrist Strap High-Z kêu đỏ thì cần cô lập và khắc phục thế nào?',
  },
  {
    code: 'SP-203',
    label: 'Lỗi in kem hàn SP-203',
    question: 'Cách xử lý lỗi SP-203 Solder Paste Bridging / Slump trên máy in stencil?',
  },
];

function getCitationKey(messageId: string, citation: ChatCitation, idx: number): string {
  return `${messageId}:${citation.doc_id}:${citation.page}:${idx}`;
}

export function ChatPage() {
  const {
    messages,
    isStreaming,
    selectedDocId,
    setSelectedDocId,
    sendMessage,
    stopStreaming,
    clearMessages,
  } = useChatStream();

  const [input, setInput] = useState('');
  const [sopOptions, setSopOptions] = useState<SopDocumentOption[]>([]);
  const [expandedCitationKey, setExpandedCitationKey] = useState<string | null>(null);
  const [pdfTarget, setPdfTarget] = useState<PdfViewerTarget | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const openCitationPdf = (cit: ChatCitation, citKey: string) => {
    if (!cit.doc_id) {
      setExpandedCitationKey((prev) => (prev === citKey ? null : citKey));
      return;
    }
    const matchedDoc = sopOptions.find((doc) => doc.id === cit.doc_id);
    setPdfTarget({
      docId: cit.doc_id,
      docCode: cit.doc_code || matchedDoc?.document_code,
      title: matchedDoc?.title,
      fileName: cit.file || matchedDoc?.file_name || 'sop_document.pdf',
      initialPage: cit.page,
      sectionTitle: cit.section_title,
      score: cit.score,
      snippet: cit.snippet,
    });
  };

  useEffect(() => {
    let mounted = true;
    listSopOptionsApi()
      .then((docs) => {
        if (mounted) {
          setSopOptions(docs);
        }
      })
      .catch(() => {
        // Keep selector functional with "All SOPs" fallback
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSubmit = async () => {
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;
    setInput('');
    await sendMessage(trimmed);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  return (
    <div className="max-w-5xl mx-auto h-[calc(100vh-7rem)] flex flex-col gap-3">
      {/* Top RAG Scope & Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-factory-panel/90 border border-slate-800 flex-shrink-0">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-xs font-mono text-brand-400 font-semibold">
            <Filter className="w-3.5 h-3.5" />
            <span>Phạm vi SOP:</span>
          </div>

          <select
            aria-label="Chọn tài liệu SOP giới hạn truy hồi"
            value={selectedDocId}
            onChange={(e) => setSelectedDocId(e.target.value)}
            disabled={isStreaming}
            className="bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-lg px-2.5 py-1.5 font-mono max-w-xs sm:max-w-md truncate focus:outline-none focus:border-brand-400 disabled:opacity-60"
          >
            <option value="">Tất cả tài liệu SOP đã nạp ({sopOptions.length} tài liệu)</option>
            {sopOptions.map((doc) => (
              <option key={doc.id} value={doc.id}>
                [{doc.document_code}] {doc.title} ({doc.page_count}p)
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setExpandedCitationKey(null);
                clearMessages();
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-rose-950/60 border border-slate-700 hover:border-rose-500/40 text-slate-300 hover:text-rose-300 text-xs font-medium transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Làm mới hội thoại</span>
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Chat Conversation Area */}
      <div className="flex-1 overflow-y-auto rounded-2xl bg-factory-panel/60 border border-slate-800 p-4 sm:p-5 space-y-5">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-2xl mx-auto py-6 space-y-6">
            <div className="space-y-3">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-sky-950/80 border border-brand-400/40 shadow-glow-cyan flex items-center justify-center text-brand-400">
                <Bot className="w-7 h-7" />
              </div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyan-950/70 border border-cyan-500/30 text-cyan-300 text-[11px] font-mono font-semibold">
                <Sparkles className="w-3 h-3" />
                <span>Dual-Retrieval (Vector + Error Code Boost) • Anti-Hallucination</span>
              </div>
              <h2 className="text-xl font-bold text-white">
                Tra cứu SOP &amp; Xử lý Sự cố SMT Theo Thời Gian Thực
              </h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                Nhập mã lỗi thiết bị (VD: <code className="text-cyan-300 font-mono">E-204</code>,{' '}
                <code className="text-cyan-300 font-mono">SP-203</code>,{' '}
                <code className="text-cyan-300 font-mono">ESD-01</code>) hoặc câu hỏi kỹ thuật.
                Mọi câu trả lời đều kèm trích dẫn đối soát từ tài liệu SOP gốc.
              </p>
            </div>

            <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
              {SAMPLE_PROMPTS.map((sample) => (
                <button
                  key={sample.code}
                  type="button"
                  onClick={() => void sendMessage(sample.question)}
                  className="group p-3.5 rounded-xl bg-factory-card/90 hover:bg-sky-950/40 border border-slate-800 hover:border-brand-400/50 transition-all text-left space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 rounded bg-sky-950/90 border border-sky-500/30 text-brand-400 font-mono text-[10px] font-bold">
                      {sample.code}
                    </span>
                    <span className="text-[11px] text-slate-500 group-hover:text-brand-400 font-mono">
                      Hỏi ngay →
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-white">{sample.label}</div>
                  <p className="text-xs text-slate-400 line-clamp-2">{sample.question}</p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="flex justify-end gap-3">
                  <div className="max-w-[85%] sm:max-w-[75%] rounded-2xl rounded-tr-sm bg-brand-600/25 border border-brand-400/40 px-4 py-3 text-sm text-white shadow-sm">
                    <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                  </div>
                  <div className="w-8 h-8 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-sky-300 flex-shrink-0">
                    <UserIcon className="w-4 h-4" />
                  </div>
                </div>
              );
            }

            const isRefused = Boolean(msg.metrics?.is_refused);
            return (
              <div key={msg.id} className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-sky-950 border border-brand-400/40 flex items-center justify-center text-brand-400 flex-shrink-0 mt-0.5">
                  <Bot className="w-4 h-4" />
                </div>

                <div className="flex-1 min-w-0 max-w-[92%] space-y-2.5">
                  <div
                    className={`rounded-2xl rounded-tl-sm px-4 py-3.5 border ${
                      isRefused
                        ? 'bg-amber-950/20 border-amber-500/40'
                        : 'bg-factory-card/95 border-slate-800'
                    }`}
                  >
                    {/* Header status badge while streaming or refused */}
                    {(msg.isStreaming || isRefused) && (
                      <div className="flex items-center gap-2 mb-2 pb-2 border-b border-slate-800/80">
                        {msg.isStreaming && (
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-brand-400">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Đang truy hồi &amp; sinh phản hồi SSE...</span>
                          </span>
                        )}
                        {!msg.isStreaming && isRefused && (
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-amber-300 font-semibold">
                            <ShieldAlert className="w-3.5 h-3.5" />
                            <span>Ngoài phạm vi tài liệu SOP (Chống bịa đặt kích hoạt)</span>
                          </span>
                        )}
                      </div>
                    )}

                    {/* Main answer body */}
                    {msg.content ? (
                      <MarkdownMessage content={msg.content} isRefused={isRefused} />
                    ) : msg.isStreaming ? (
                      <div className="flex items-center gap-2 text-xs font-mono text-slate-400 py-1">
                        <span className="w-2 h-2 rounded-full bg-brand-400 animate-ping" />
                        <span>Đang tìm kiếm trong kho vector SOP...</span>
                      </div>
                    ) : null}

                    {/* Error banner */}
                    {msg.error && (
                      <div className="mt-3 flex items-start gap-2 p-2.5 rounded-lg bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs">
                        <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
                        <span>{msg.error}</span>
                      </div>
                    )}

                    {/* Verified Citations */}
                    {msg.citations.length > 0 && (
                      <div className="mt-4 pt-3 border-t border-slate-800 space-y-2.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-emerald-400 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Nguồn trích dẫn đã đối soát ({msg.citations.length}):</span>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {msg.citations.map((cit, idx) => {
                            const citKey = getCitationKey(msg.id, cit, idx);
                            const isOpen = expandedCitationKey === citKey;
                            const label = cit.doc_code || cit.file;
                            return (
                              <div key={citKey} className="inline-flex items-stretch">
                                <button
                                  type="button"
                                  onClick={() => openCitationPdf(cit, citKey)}
                                  title={
                                    cit.doc_id
                                      ? `Mở PDF tại trang ${cit.page}`
                                      : 'Xem trích đoạn đối soát'
                                  }
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 ${
                                    cit.doc_id && cit.snippet ? 'rounded-l-lg' : 'rounded-lg'
                                  } border text-xs font-mono transition-all bg-slate-900/90 border-slate-700 hover:border-brand-400/70 hover:bg-brand-600/15 text-sky-300`}
                                >
                                  <FileText className="w-3.5 h-3.5 text-brand-400" />
                                  <span className="font-semibold">{label}</span>
                                  <span className="text-slate-400">|</span>
                                  <span>Trang {cit.page}</span>
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-700/50 text-[10px]">
                                    {Math.round(cit.score * 100)}%
                                  </span>
                                </button>
                                {cit.doc_id && cit.snippet && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedCitationKey(isOpen ? null : citKey)
                                    }
                                    title="Xem nhanh trích đoạn"
                                    aria-label="Xem nhanh trích đoạn"
                                    className={`px-2 py-1.5 rounded-r-lg border-y border-r text-xs transition-colors ${
                                      isOpen
                                        ? 'bg-brand-600/25 border-brand-400 text-white'
                                        : 'bg-slate-900/90 border-slate-700 hover:border-brand-400/70 text-slate-400 hover:text-white'
                                    }`}
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {/* Inline verified excerpt preview for clicked citation */}
                        {msg.citations.map((cit, idx) => {
                          const citKey = getCitationKey(msg.id, cit, idx);
                          if (expandedCitationKey !== citKey) return null;
                          return (
                            <div
                              key={`${citKey}:preview`}
                              className="p-3 rounded-xl bg-factory-darkest border border-brand-400/30 text-xs space-y-1.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                                <span className="text-brand-400 font-semibold">
                                  {cit.file} — Trang {cit.page}
                                </span>
                                {cit.section_title && (
                                  <span className="text-slate-400">Mục: {cit.section_title}</span>
                                )}
                              </div>
                              {cit.snippet && (
                                <p className="text-slate-300 leading-relaxed font-mono text-[11px] bg-slate-900/80 p-2.5 rounded-lg border border-slate-800">
                                  {cit.snippet}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Telemetry footer */}
                    {msg.metrics && (
                      <div className="mt-3 pt-2.5 border-t border-slate-800/70 flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-400">
                        {msg.metrics.ttft_ms !== null && msg.metrics.ttft_ms !== undefined && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3 text-brand-400" />
                            TTFT: <strong className="text-slate-200">{msg.metrics.ttft_ms} ms</strong>
                          </span>
                        )}
                        {msg.metrics.latency_ms !== null && msg.metrics.latency_ms !== undefined && (
                          <span>
                            Tổng: <strong className="text-slate-200">{msg.metrics.latency_ms} ms</strong>
                          </span>
                        )}
                        <span>
                          Top Match:{' '}
                          <strong className="text-emerald-400">
                            {Math.round(msg.metrics.top_score * 100)}%
                          </strong>
                        </span>
                        {msg.metrics.detected_error_codes.map((code) => (
                          <span
                            key={code}
                            className="px-1.5 py-0.5 rounded bg-amber-950/70 border border-amber-500/30 text-amber-300"
                          >
                            Mã lỗi: {code}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Bottom Question Composer */}
      <div className="rounded-2xl bg-factory-panel/95 border border-slate-800 p-3 flex-shrink-0 shadow-lg">
        <div className="flex items-end gap-2.5">
          <textarea
            rows={2}
            maxLength={1000}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isStreaming}
            placeholder="Nhập mã lỗi (VD: E-204, SP-203, ESD-01) hoặc câu hỏi quy trình SOP... (Enter gửi, Shift+Enter xuống dòng)"
            className="flex-1 resize-none bg-slate-900/90 border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 disabled:opacity-60"
          />

          {isStreaming ? (
            <button
              type="button"
              onClick={stopStreaming}
              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold flex items-center gap-2 transition-colors flex-shrink-0"
            >
              <Square className="w-4 h-4 fill-current" />
              <span>Dừng</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={!input.trim()}
              className="px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold flex items-center gap-2 transition-colors shadow-glow-blue flex-shrink-0"
            >
              <Send className="w-4 h-4" />
              <span>Gửi</span>
            </button>
          )}
        </div>

        <div className="mt-1.5 px-1 flex items-center justify-between text-[11px] font-mono text-slate-500">
          <span>Chỉ trả lời dựa trên tài liệu SOP đã nạp vào ChromaDB</span>
          <span>{input.length}/1000</span>
        </div>
      </div>

      <PdfViewerModal target={pdfTarget} onClose={() => setPdfTarget(null)} />
    </div>
  );
}
