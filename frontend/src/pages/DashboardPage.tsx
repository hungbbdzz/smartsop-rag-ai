import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Bot,
  Clock,
  FileCheck2,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getDashboardChartsApi, getDashboardKpiApi } from '../api/dashboard';
import { extractApiErrorMessage } from '../api/errors';
import type { DashboardCharts, DashboardKpi } from '../types/dashboard';

const STATUS_COLORS: Record<string, string> = {
  OPEN: '#ef4444',
  IN_PROGRESS: '#f59e0b',
  RESOLVED: '#10b981',
  CLOSED: '#38bdf8',
};

const TOOLTIP_STYLE = {
  backgroundColor: '#0b1329',
  borderColor: '#334155',
  borderRadius: '0.75rem',
  color: '#f8fafc',
  fontSize: '12px',
};

export function DashboardPage() {
  const [kpi, setKpi] = useState<DashboardKpi | null>(null);
  const [charts, setCharts] = useState<DashboardCharts | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [kpiRes, chartsRes] = await Promise.all([
        getDashboardKpiApi(),
        getDashboardChartsApi(),
      ]);
      setKpi(kpiRes);
      setCharts(chartsRes);
    } catch (err) {
      setError(
        extractApiErrorMessage(err, 'Không thể tải dữ liệu thống kê KPI vận hành.'),
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const statusPieData = useMemo(() => {
    if (!charts) return [];
    return Object.entries(charts.incidents_by_status)
      .map(([name, value]) => ({
        name,
        value,
        color: STATUS_COLORS[name] ?? '#a855f7',
      }))
      .filter((item) => item.value > 0);
  }, [charts]);

  const priorityEntries = useMemo(() => {
    if (!charts) return [];
    return Object.entries(charts.incidents_by_priority);
  }, [charts]);

  if (loading && !kpi) {
    return (
      <div className="max-w-7xl mx-auto py-20 text-center text-slate-400 font-mono text-xs">
        <Loader2 className="w-7 h-7 text-brand-400 animate-spin mx-auto mb-3" />
        Đang tổng hợp chỉ số KPI &amp; biểu đồ vận hành nhà máy...
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-white">
            Tổng quan Hiệu suất Vận hành &amp; RAG AI
          </h2>
          <p className="text-xs text-slate-400 font-mono">
            Số liệu thời gian thực tổng hợp từ SOP ChromaDB, Phiếu sự cố &amp; Nhật ký AI
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadDashboard()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Cập nhật số liệu</span>
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs">
          <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 4 KPI Cards */}
      {kpi && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-factory-card/90 border border-slate-800 p-5 shadow-lg">
            <div className="flex items-center justify-between text-xs font-mono text-slate-400">
              <span>TÀI LIỆU SOP ĐÃ NẠP</span>
              <FileCheck2 className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="mt-2.5 text-3xl font-extrabold font-mono text-white">
              {kpi.indexed_sops}
              <span className="text-base font-normal text-slate-400">
                /{kpi.total_sops}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-emerald-400 font-mono">
              {kpi.total_sops > 0
                ? `${Math.round((kpi.indexed_sops / kpi.total_sops) * 100)}% sẵn sàng RAG`
                : 'Chưa có tài liệu'}
            </p>
          </div>

          <div className="rounded-2xl bg-factory-card/90 border border-slate-800 p-5 shadow-lg">
            <div className="flex items-center justify-between text-xs font-mono text-slate-400">
              <span>PHIẾU SỰ CỐ</span>
              <AlertTriangle className="w-4 h-4 text-amber-400" />
            </div>
            <div className="mt-2.5 text-3xl font-extrabold font-mono text-white">
              {kpi.total_tickets}
            </div>
            <p className="mt-1.5 text-xs text-slate-300 font-mono">
              Đang xử lý:{' '}
              <span className="text-amber-300 font-semibold">{kpi.open_tickets}</span> • Đã xong:{' '}
              <span className="text-emerald-400 font-semibold">{kpi.resolved_tickets}</span>
            </p>
          </div>

          <div className="rounded-2xl bg-factory-card/90 border border-slate-800 p-5 shadow-lg">
            <div className="flex items-center justify-between text-xs font-mono text-slate-400">
              <span>THỜI GIAN SỬA TRUNG BÌNH</span>
              <Clock className="w-4 h-4 text-brand-400" />
            </div>
            <div className="mt-2.5 text-3xl font-extrabold font-mono text-brand-400">
              {kpi.mttr_minutes.toFixed(1)}
              <span className="text-base font-normal text-slate-400 ml-1">phút</span>
            </div>
            <p className="mt-1.5 text-xs text-slate-400 font-mono">
              Mean Time To Repair (MTTR)
            </p>
          </div>

          <div className="rounded-2xl bg-factory-card/90 border border-slate-800 p-5 shadow-lg">
            <div className="flex items-center justify-between text-xs font-mono text-slate-400">
              <span>TRUY VẤN TRỢ LÝ AI</span>
              <Bot className="w-4 h-4 text-purple-400" />
            </div>
            <div className="mt-2.5 text-3xl font-extrabold font-mono text-purple-300">
              {kpi.total_chat_queries}
            </div>
            <p className="mt-1.5 text-xs text-slate-300 font-mono">
              TTFT TB: <span className="text-cyan-300">{kpi.avg_ttft_ms} ms</span> • Từ chối:{' '}
              <span className="text-amber-300">{kpi.refusal_rate_pct}%</span>
            </p>
          </div>
        </div>
      )}

      {/* 4 Recharts Panels */}
      {charts && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Chart 1: Incidents by Month */}
          <div className="rounded-2xl bg-factory-card/90 border border-slate-800 p-5 shadow-lg space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">Xu hướng Sự cố Theo Tháng</h3>
                <p className="text-[11px] font-mono text-slate-400">
                  Tổng hợp số lượng phiếu báo sự cố phát sinh
                </p>
              </div>
              <Activity className="w-4 h-4 text-brand-400" />
            </div>

            <div className="h-64 w-full">
              {charts.incidents_by_month.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs font-mono text-slate-500 border border-dashed border-slate-800 rounded-xl">
                  Chưa có dữ liệu phiếu sự cố theo tháng
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts.incidents_by_month}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="month" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="count" name="Số phiếu" fill="#38bdf8" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Chart 2: Incidents by Status + Priority Pills */}
          <div className="rounded-2xl bg-factory-card/90 border border-slate-800 p-5 shadow-lg space-y-3">
            <div>
              <h3 className="text-sm font-bold text-white">Phân bố Trạng thái Phiếu Sự cố</h3>
              <p className="text-[11px] font-mono text-slate-400">
                Tỷ trọng vòng đời xử lý &amp; phân cấp mức độ ưu tiên
              </p>
            </div>

            <div className="h-52 w-full">
              {statusPieData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs font-mono text-slate-500 border border-dashed border-slate-800 rounded-xl">
                  Chưa có phiếu sự cố nào trong hệ thống
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusPieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={78}
                      paddingAngle={3}
                    >
                      {statusPieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-[11px] font-mono">
              <div className="flex flex-wrap gap-2">
                {Object.entries(charts.incidents_by_status).map(([st, cnt]) => (
                  <span
                    key={st}
                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300"
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: STATUS_COLORS[st] ?? '#a855f7' }}
                    />
                    {st}: <strong className="text-white">{cnt}</strong>
                  </span>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5 text-slate-400">
                {priorityEntries.map(([prio, cnt]) => (
                  <span key={prio}>
                    {prio}:{cnt}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Chart 3: Top Error Codes */}
          <div className="rounded-2xl bg-factory-card/90 border border-slate-800 p-5 shadow-lg space-y-3">
            <div>
              <h3 className="text-sm font-bold text-white">Top 5 Mã Lỗi Xuất Hiện Nhiều Nhất</h3>
              <p className="text-[11px] font-mono text-slate-400">
                Nhóm mã lỗi ưu tiên cần rà soát bảo trì phòng ngừa
              </p>
            </div>

            <div className="h-64 w-full">
              {charts.top_error_codes.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs font-mono text-slate-500 border border-dashed border-slate-800 rounded-xl">
                  Chưa có dữ liệu thống kê mã lỗi
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts.top_error_codes} layout="vertical" margin={{ left: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis type="number" stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                    <YAxis
                      type="category"
                      dataKey="error_code"
                      stroke="#e2e8f0"
                      fontSize={11}
                      width={80}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="count" name="Số lần" fill="#f59e0b" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Chart 4: Top Cited SOPs */}
          <div className="rounded-2xl bg-factory-card/90 border border-slate-800 p-5 shadow-lg space-y-3">
            <div>
              <h3 className="text-sm font-bold text-white">Top 5 Quy trình SOP AI Trích dẫn Nhiều</h3>
              <p className="text-[11px] font-mono text-slate-400">
                Thống kê từ nhật ký đối soát câu trả lời ChatAuditLog
              </p>
            </div>

            <div className="h-64 w-full">
              {charts.top_cited_sops.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs font-mono text-slate-500 border border-dashed border-slate-800 rounded-xl">
                  Chưa có lượt trích dẫn SOP nào từ Chat AI
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts.top_cited_sops} layout="vertical" margin={{ left: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis type="number" stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                    <YAxis
                      type="category"
                      dataKey="document_code"
                      stroke="#e2e8f0"
                      fontSize={11}
                      width={120}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar
                      dataKey="citations"
                      name="Lượt trích dẫn"
                      fill="#10b981"
                      radius={[0, 6, 6, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
