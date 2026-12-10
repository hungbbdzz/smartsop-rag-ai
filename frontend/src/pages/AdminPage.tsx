import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertCircle,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Cpu,
  Database,
  Factory,
  Loader2,
  Plus,
  RefreshCw,
  ScrollText,
  Server,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  createUserApi,
  deleteUserApi,
  getSystemStatusApi,
  listAuditLogsApi,
  listUsersApi,
  updateUserApi,
} from '../api/admin';
import { extractApiErrorMessage } from '../api/errors';
import {
  createMachineApi,
  createProductionLineApi,
  deleteMachineApi,
  deleteProductionLineApi,
  listMachinesApi,
  listProductionLinesApi,
  updateMachineApi,
} from '../api/factory';
import { useAuthStore } from '../store/authStore';
import type {
  AuditLogsResponse,
  SystemStatusResponse,
} from '../types/admin';
import { ROLE_META, type User, type UserRole } from '../types/auth';
import {
  MACHINE_STATUS_META,
  type Machine,
  type MachineStatus,
  type ProductionLine,
} from '../types/factory';

type AdminTab = 'status' | 'users' | 'master' | 'audit';

const COUNT_LABELS: Record<string, string> = {
  users: 'Nhân sự',
  production_lines: 'Dây chuyền',
  machines: 'Máy trạm',
  sop_documents: 'Tài liệu SOP',
  sop_chunks: 'SOP Chunks',
  incident_tickets: 'Phiếu sự cố',
  chat_audit_logs: 'Nhật ký Chat AI',
};

const AUDIT_PAGE_SIZE = 20;

export function AdminPage() {
  const currentUser = useAuthStore((s) => s.user);
  const [activeTab, setActiveTab] = useState<AdminTab>('status');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Tab 1: System Status
  const [systemStatus, setSystemStatus] = useState<SystemStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);

  // Tab 2: Users
  const [users, setUsers] = useState<User[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userRoleFilter, setUserRoleFilter] = useState<UserRole | ''>('');
  const [userActiveFilter, setUserActiveFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);
  const [userModalError, setUserModalError] = useState<string | null>(null);
  const [newUsername, setNewUsername] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('OPERATOR');
  const [newPassword, setNewPassword] = useState('');

  // Tab 3: Lines & Machines
  const [lines, setLines] = useState<ProductionLine[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [masterLoading, setMasterLoading] = useState(false);
  const [lineModalOpen, setLineModalOpen] = useState(false);
  const [lineName, setLineName] = useState('');
  const [lineZone, setLineZone] = useState('');
  const [lineDesc, setLineDesc] = useState('');
  const [savingLine, setSavingLine] = useState(false);
  const [machineModalOpen, setMachineModalOpen] = useState(false);
  const [macCode, setMacCode] = useState('');
  const [macName, setMacName] = useState('');
  const [macModel, setMacModel] = useState('');
  const [macMfg, setMacMfg] = useState('');
  const [macLineId, setMacLineId] = useState('');
  const [savingMachine, setSavingMachine] = useState(false);

  // Tab 4: Audit logs
  const [auditData, setAuditData] = useState<AuditLogsResponse | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditRefusedFilter, setAuditRefusedFilter] = useState<'ALL' | 'ANSWERED' | 'REFUSED'>('ALL');
  const [auditOffset, setAuditOffset] = useState(0);
  const [expandedAuditId, setExpandedAuditId] = useState<string | null>(null);

  const loadSystemStatus = useCallback(async () => {
    setStatusLoading(true);
    setError(null);
    try {
      const data = await getSystemStatusApi();
      setSystemStatus(data);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Không thể kiểm tra trạng thái hệ thống.'));
    } finally {
      setStatusLoading(false);
    }
  }, []);

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    setError(null);
    try {
      const data = await listUsersApi();
      setUsers(data);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Không thể tải danh sách nhân sự.'));
    } finally {
      setUsersLoading(false);
    }
  }, []);

  const loadMasterData = useCallback(async () => {
    setMasterLoading(true);
    setError(null);
    try {
      const [lineList, macList] = await Promise.all([
        listProductionLinesApi(),
        listMachinesApi(),
      ]);
      setLines(lineList);
      setMachines(macList);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Không thể tải danh mục dây chuyền & máy trạm.'));
    } finally {
      setMasterLoading(false);
    }
  }, []);

  const loadAuditLogs = useCallback(async () => {
    setAuditLoading(true);
    setError(null);
    try {
      const isRefusedParam =
        auditRefusedFilter === 'ALL'
          ? undefined
          : auditRefusedFilter === 'REFUSED';
      const data = await listAuditLogsApi({
        is_refused: isRefusedParam,
        limit: AUDIT_PAGE_SIZE,
        offset: auditOffset,
      });
      setAuditData(data);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Không thể tải nhật ký kiểm toán AI.'));
    } finally {
      setAuditLoading(false);
    }
  }, [auditRefusedFilter, auditOffset]);

  useEffect(() => {
    if (activeTab === 'status') {
      void loadSystemStatus();
    } else if (activeTab === 'users') {
      void loadUsers();
    } else if (activeTab === 'master') {
      void loadMasterData();
    } else if (activeTab === 'audit') {
      void loadAuditLogs();
    }
  }, [activeTab, loadSystemStatus, loadUsers, loadMasterData, loadAuditLogs]);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (userRoleFilter && u.role !== userRoleFilter) return false;
      if (userActiveFilter === 'ACTIVE' && !u.is_active) return false;
      if (userActiveFilter === 'INACTIVE' && u.is_active) return false;
      return true;
    });
  }, [users, userRoleFilter, userActiveFilter]);

  const lineMap = useMemo(() => new Map(lines.map((l) => [l.id, l])), [lines]);

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    setCreatingUser(true);
    setUserModalError(null);
    setNotice(null);
    try {
      const created = await createUserApi({
        username: newUsername.trim(),
        email: newEmail.trim(),
        full_name: newFullName.trim(),
        role: newRole,
        is_active: true,
        password: newPassword,
      });
      setUserModalOpen(false);
      setNewUsername('');
      setNewEmail('');
      setNewFullName('');
      setNewPassword('');
      setNotice(`Đã tạo tài khoản '${created.username}' (${created.role}).`);
      await loadUsers();
    } catch (err) {
      setUserModalError(extractApiErrorMessage(err, 'Không thể tạo tài khoản nhân sự.'));
    } finally {
      setCreatingUser(false);
    }
  };

  const handleToggleUserActive = async (target: User) => {
    if (currentUser?.id === target.id) return;
    const actionLabel = target.is_active ? 'khóa' : 'mở khóa';
    if (!window.confirm(`Xác nhận ${actionLabel} tài khoản '@${target.username}'?`)) {
      return;
    }
    setError(null);
    setNotice(null);
    try {
      const updated = await updateUserApi(target.id, { is_active: !target.is_active });
      setUsers((prev) => prev.map((u) => (u.id === target.id ? updated : u)));
      setNotice(
        `Đã ${updated.is_active ? 'kích hoạt' : 'khóa'} tài khoản '${updated.username}'.`,
      );
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Không thể cập nhật trạng thái tài khoản.'));
    }
  };

  const handleRoleChange = async (target: User, role: UserRole) => {
    setError(null);
    setNotice(null);
    try {
      const updated = await updateUserApi(target.id, { role });
      setUsers((prev) => prev.map((u) => (u.id === target.id ? updated : u)));
      setNotice(`Đã đổi vai trò '${updated.username}' thành ${updated.role}.`);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Không thể đổi vai trò tài khoản.'));
    }
  };

  const handleDeleteUser = async (target: User) => {
    if (!window.confirm(`Xác nhận xóa tài khoản '${target.username}'?`)) return;
    setError(null);
    setNotice(null);
    try {
      const res = await deleteUserApi(target.id);
      setUsers((prev) => prev.filter((u) => u.id !== target.id));
      setNotice(res.message);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Không thể xóa tài khoản.'));
    }
  };

  const handleCreateLine = async (e: FormEvent) => {
    e.preventDefault();
    setSavingLine(true);
    setError(null);
    try {
      const created = await createProductionLineApi({
        name: lineName.trim(),
        factory_zone: lineZone.trim() || undefined,
        description: lineDesc.trim() || undefined,
      });
      setLineModalOpen(false);
      setLineName('');
      setLineZone('');
      setLineDesc('');
      setNotice(`Đã tạo dây chuyền '${created.name}'.`);
      await loadMasterData();
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Không thể tạo dây chuyền mới.'));
    } finally {
      setSavingLine(false);
    }
  };

  const handleCreateMachine = async (e: FormEvent) => {
    e.preventDefault();
    setSavingMachine(true);
    setError(null);
    try {
      const created = await createMachineApi({
        machine_code: macCode.trim(),
        name: macName.trim(),
        model: macModel.trim() || undefined,
        manufacturer: macMfg.trim() || undefined,
        line_id: macLineId,
      });
      setMachineModalOpen(false);
      setMacCode('');
      setMacName('');
      setMacModel('');
      setMacMfg('');
      setNotice(`Đã thêm thiết bị '${created.machine_code}'.`);
      await loadMasterData();
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Không thể thêm thiết bị máy trạm.'));
    } finally {
      setSavingMachine(false);
    }
  };

  const handleMachineStatusChange = async (machine: Machine, status: MachineStatus) => {
    setError(null);
    try {
      const updated = await updateMachineApi(machine.id, { status });
      setMachines((prev) => prev.map((m) => (m.id === machine.id ? updated : m)));
      setNotice(`Đã cập nhật trạng thái '${updated.machine_code}' sang ${updated.status}.`);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Không thể cập nhật trạng thái thiết bị.'));
    }
  };

  const handleDeleteLine = async (line: ProductionLine) => {
    if (!window.confirm(`Xác nhận xóa dây chuyền '${line.name}'?`)) return;
    setError(null);
    try {
      await deleteProductionLineApi(line.id);
      setNotice(`Đã xóa dây chuyền '${line.name}'.`);
      await loadMasterData();
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Không thể xóa dây chuyền.'));
    }
  };

  const handleDeleteMachine = async (machine: Machine) => {
    if (!window.confirm(`Xác nhận xóa máy '${machine.machine_code}'?`)) return;
    setError(null);
    try {
      await deleteMachineApi(machine.id);
      setNotice(`Đã xóa máy '${machine.machine_code}'.`);
      await loadMasterData();
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Không thể xóa thiết bị.'));
    }
  };

  const tabs: { key: AdminTab; label: string; icon: typeof Server }[] = [
    { key: 'status', label: 'Trạng thái Hệ thống', icon: Server },
    { key: 'users', label: 'Nhân sự & RBAC', icon: Users },
    { key: 'master', label: 'Dây chuyền & Thiết bị', icon: Factory },
    { key: 'audit', label: 'Nhật ký RAG AI', icon: ScrollText },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      {/* Admin Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl bg-factory-panel/90 border border-slate-800">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setError(null);
                setActiveTab(tab.key);
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all border ${
                active
                  ? 'bg-brand-600/25 border-brand-400/50 text-brand-400 shadow-glow-cyan'
                  : 'border-transparent text-slate-300 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Notices & Errors */}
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

      {/* TAB 1: SYSTEM STATUS */}
      {activeTab === 'status' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-brand-400" />
              Giám sát Sức khỏe Dịch vụ CSDL, VectorDB &amp; LLM
            </h2>
            <button
              type="button"
              onClick={() => void loadSystemStatus()}
              disabled={statusLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-slate-200"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${statusLoading ? 'animate-spin' : ''}`} />
              <span>Kiểm tra lại</span>
            </button>
          </div>

          {statusLoading && !systemStatus ? (
            <div className="p-12 text-center text-xs font-mono text-slate-400">
              <Loader2 className="w-6 h-6 text-brand-400 animate-spin mx-auto mb-2" />
              Đang kiểm tra kết nối hệ thống...
            </div>
          ) : systemStatus ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-2xl bg-factory-card/90 border border-slate-800 p-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono text-slate-400">DATABASE (SQL)</span>
                    <Database className="w-4 h-4 text-brand-400" />
                  </div>
                  <div className="text-lg font-bold font-mono text-white uppercase">
                    {systemStatus.database.status}
                  </div>
                  <p className="text-xs text-slate-400 font-mono">
                    {systemStatus.database.detail || 'SQLAlchemy Async Engine sẵn sàng'}
                  </p>
                </div>

                <div className="rounded-2xl bg-factory-card/90 border border-slate-800 p-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono text-slate-400">CHROMADB VECTOR STORE</span>
                    <Server className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="text-lg font-bold font-mono text-emerald-400 uppercase">
                    {systemStatus.vector_store.status} •{' '}
                    {systemStatus.vector_store.vector_count ?? 0} vectors
                  </div>
                  <p className="text-xs text-slate-400 font-mono">
                    Collection: {systemStatus.vector_store.collection || '—'}
                  </p>
                </div>

                <div className="rounded-2xl bg-factory-card/90 border border-slate-800 p-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono text-slate-400">LLM PROVIDER</span>
                    <Bot className="w-4 h-4 text-purple-400" />
                  </div>
                  <div className="text-lg font-bold font-mono text-purple-300 uppercase">
                    {systemStatus.llm.status}
                  </div>
                  <p className="text-xs text-slate-400 font-mono truncate">
                    {String(systemStatus.llm.provider || systemStatus.llm.model || systemStatus.llm.detail || 'Configured')}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-factory-card/90 border border-slate-800 p-5">
                <h3 className="text-xs font-mono uppercase tracking-wider text-slate-400 mb-3">
                  Thống kê số lượng bản ghi 7 bảng dữ liệu
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                  {Object.entries(systemStatus.counts).map(([key, val]) => (
                    <div
                      key={key}
                      className="p-3 rounded-xl bg-slate-900/80 border border-slate-800"
                    >
                      <div className="text-[11px] font-mono text-slate-400">
                        {COUNT_LABELS[key] || key}
                      </div>
                      <div className="mt-1 text-xl font-extrabold font-mono text-white">
                        {val}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* TAB 2: USERS & RBAC */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Lọc theo vai trò"
                value={userRoleFilter}
                onChange={(e) => setUserRoleFilter(e.target.value as UserRole | '')}
                className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-200"
              >
                <option value="">Tất cả vai trò</option>
                <option value="ADMIN">ADMIN</option>
                <option value="FACTORY_MANAGER">FACTORY_MANAGER</option>
                <option value="SHIFT_ENGINEER">SHIFT_ENGINEER</option>
                <option value="OPERATOR">OPERATOR</option>
              </select>

              <select
                aria-label="Lọc theo trạng thái kích hoạt"
                value={userActiveFilter}
                onChange={(e) =>
                  setUserActiveFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')
                }
                className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-200"
              >
                <option value="ALL">Mọi trạng thái</option>
                <option value="ACTIVE">Đang hoạt động</option>
                <option value="INACTIVE">Đã khóa</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                setUserModalError(null);
                setUserModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold shadow-glow-blue"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm Nhân sự</span>
            </button>
          </div>

          <div className="rounded-2xl bg-factory-card/90 border border-slate-800 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900/95 border-b border-slate-800 text-[11px] font-mono uppercase tracking-wider text-slate-400">
                    <th className="px-4 py-3">Tài khoản</th>
                    <th className="px-4 py-3">Họ tên &amp; Email</th>
                    <th className="px-4 py-3">Vai trò RBAC</th>
                    <th className="px-4 py-3">Trạng thái</th>
                    <th className="px-4 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {usersLoading && users.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-slate-400 font-mono">
                        Đang tải danh sách nhân sự...
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => {
                      const isSelf = currentUser?.id === u.id;
                      const roleMeta = ROLE_META[u.role];
                      return (
                        <tr key={u.id} className="hover:bg-slate-900/50">
                          <td className="px-4 py-3 font-mono font-semibold text-white">
                            @{u.username}
                            {isSelf && (
                              <span className="ml-2 px-1.5 py-0.5 rounded bg-sky-950 text-brand-400 text-[10px] border border-sky-500/30">
                                Bạn
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-100">{u.full_name}</div>
                            <div className="text-[11px] font-mono text-slate-400">{u.email}</div>
                          </td>
                          <td className="px-4 py-3">
                            <select
                              aria-label={`Đổi vai trò của ${u.username}`}
                              disabled={isSelf}
                              value={u.role}
                              onChange={(e) =>
                                void handleRoleChange(u, e.target.value as UserRole)
                              }
                              title={
                                isSelf
                                  ? 'Không thể tự hạ quyền tài khoản Admin hiện tại'
                                  : undefined
                              }
                              className={`bg-slate-900 border rounded-lg px-2 py-1 text-[11px] font-mono font-semibold disabled:opacity-60 disabled:cursor-not-allowed ${roleMeta.badgeClass}`}
                            >
                              <option value="ADMIN">ADMIN</option>
                              <option value="FACTORY_MANAGER">FACTORY_MANAGER</option>
                              <option value="SHIFT_ENGINEER">SHIFT_ENGINEER</option>
                              <option value="OPERATOR">OPERATOR</option>
                            </select>
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => void handleToggleUserActive(u)}
                              title={
                                isSelf
                                  ? 'Không thể tự khóa tài khoản Admin hiện tại'
                                  : `Bấm để ${u.is_active ? 'khóa' : 'mở khóa'} tài khoản ${u.username}`
                              }
                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-semibold whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed ${
                                u.is_active
                                  ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-300'
                                  : 'bg-rose-950/80 border-rose-500/40 text-rose-300'
                              }`}
                            >
                              {u.is_active ? 'Đang hoạt động' : 'Đã khóa'}
                            </button>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => void handleDeleteUser(u)}
                              title={
                                isSelf
                                  ? 'Không thể tự xóa tài khoản Admin hiện tại'
                                  : `Xóa tài khoản ${u.username}`
                              }
                              className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-950/70 border border-slate-700 hover:border-rose-500/40 text-slate-400 hover:text-rose-300 disabled:opacity-30 disabled:cursor-not-allowed"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PRODUCTION LINES & MACHINES */}
      {activeTab === 'master' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Production Lines */}
          <div className="rounded-2xl bg-factory-card/90 border border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Factory className="w-4 h-4 text-brand-400" />
                <h3 className="text-sm font-bold text-white">
                  Dây chuyền Sản xuất ({lines.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLineModalOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm Dây chuyền</span>
              </button>
            </div>

            {masterLoading && lines.length === 0 ? (
              <p className="text-xs font-mono text-slate-400">Đang tải...</p>
            ) : (
              <div className="space-y-2.5">
                {lines.map((line) => (
                  <div
                    key={line.id}
                    className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="text-sm font-semibold text-white">{line.name}</div>
                      {line.factory_zone && (
                        <div className="text-[11px] font-mono text-cyan-300">
                          Khu vực: {line.factory_zone}
                        </div>
                      )}
                      {line.description && (
                        <p className="text-xs text-slate-400">{line.description}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteLine(line)}
                      className="p-1.5 rounded-lg bg-slate-950 hover:bg-rose-950/70 border border-slate-800 text-slate-400 hover:text-rose-300"
                      title="Xóa dây chuyền"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Machines */}
          <div className="rounded-2xl bg-factory-card/90 border border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-bold text-white">
                  Thiết bị Máy trạm ({machines.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMacLineId(lines[0]?.id ?? '');
                  setMachineModalOpen(true);
                }}
                disabled={lines.length === 0}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm Thiết bị</span>
              </button>
            </div>

            {masterLoading && machines.length === 0 ? (
              <p className="text-xs font-mono text-slate-400">Đang tải...</p>
            ) : (
              <div className="space-y-2.5">
                {machines.map((mac) => {
                  const line = lineMap.get(mac.line_id);
                  const statusMeta = MACHINE_STATUS_META[mac.status];
                  return (
                    <div
                      key={mac.id}
                      className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-sky-950 text-brand-400 border border-sky-500/30 font-mono text-[11px] font-bold">
                            {mac.machine_code}
                          </span>
                          <span className="text-xs font-semibold text-white truncate">
                            {mac.name}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {line?.name || mac.line_id}
                          {mac.model ? ` • ${mac.model}` : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Trạng thái ${mac.machine_code}`}
                          value={mac.status}
                          onChange={(e) =>
                            void handleMachineStatusChange(mac, e.target.value as MachineStatus)
                          }
                          className={`bg-slate-950 border rounded-lg px-2 py-1 text-[11px] font-mono font-semibold ${statusMeta.badgeClass}`}
                        >
                          <option value="OPERATIONAL">OPERATIONAL</option>
                          <option value="MAINTENANCE">MAINTENANCE</option>
                          <option value="ERROR">ERROR</option>
                        </select>

                        <button
                          type="button"
                          onClick={() => void handleDeleteMachine(mac)}
                          className="p-1.5 rounded-lg bg-slate-950 hover:bg-rose-950/70 border border-slate-800 text-slate-400 hover:text-rose-300"
                          title="Xóa máy trạm"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: CHAT AUDIT LOGS */}
      {activeTab === 'audit' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <select
                aria-label="Lọc trạng thái câu hỏi"
                value={auditRefusedFilter}
                onChange={(e) => {
                  setAuditOffset(0);
                  setAuditRefusedFilter(e.target.value as 'ALL' | 'ANSWERED' | 'REFUSED');
                }}
                className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200"
              >
                <option value="ALL">Tất cả truy vấn RAG</option>
                <option value="ANSWERED">Đã trả lời (Hợp lệ)</option>
                <option value="REFUSED">Đã từ chối (Ngoài phạm vi)</option>
              </select>
              {auditData && (
                <span className="text-xs font-mono text-slate-400">
                  Tổng: <strong className="text-white">{auditData.total}</strong> bản ghi
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => void loadAuditLogs()}
              disabled={auditLoading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-slate-200"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${auditLoading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          </div>

          <div className="rounded-2xl bg-factory-card/90 border border-slate-800 overflow-hidden">
            {auditLoading && !auditData ? (
              <div className="p-10 text-center text-xs font-mono text-slate-400">
                Đang tải nhật ký kiểm toán AI...
              </div>
            ) : !auditData || auditData.items.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-400">
                Chưa có lịch sử truy vấn nào phù hợp bộ lọc.
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {auditData.items.map((log) => {
                  const isExpanded = expandedAuditId === log.id;
                  return (
                    <div key={log.id} className="p-4 space-y-2 hover:bg-slate-900/40">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1 flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                            <span
                              className={`px-2 py-0.5 rounded-lg border font-semibold whitespace-nowrap ${
                                log.is_refused
                                  ? 'bg-amber-950/80 border-amber-500/40 text-amber-300'
                                  : 'bg-emerald-950/80 border-emerald-500/40 text-emerald-300'
                              }`}
                            >
                              {log.is_refused ? 'REFUSED (Out-of-domain)' : 'ANSWERED'}
                            </span>
                            <span className="text-slate-400">
                              Score: <strong className="text-white">{Math.round(log.top_score * 100)}%</strong>
                            </span>
                            {log.ttft_ms !== null && log.ttft_ms !== undefined && (
                              <span className="text-slate-400">TTFT: {log.ttft_ms}ms</span>
                            )}
                            {log.latency_ms !== null && log.latency_ms !== undefined && (
                              <span className="text-slate-400">Total: {log.latency_ms}ms</span>
                            )}
                            {log.cited_pages.length > 0 && (
                              <span className="text-sky-300">
                                Pages: {log.cited_pages.join(', ')}
                              </span>
                            )}
                          </div>
                          <p className="text-sm font-medium text-white">{log.question}</p>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedAuditId(isExpanded ? null : log.id)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-slate-300 hover:text-white"
                        >
                          <span>{isExpanded ? 'Thu gọn' : 'Xem trả lời'}</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>

                      {isExpanded && (
                        <div className="p-3 rounded-xl bg-factory-darkest border border-slate-800 text-xs text-slate-300 whitespace-pre-wrap leading-relaxed">
                          {log.answer}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {auditData && auditData.total > AUDIT_PAGE_SIZE && (
            <div className="flex items-center justify-between text-xs font-mono text-slate-400">
              <span>
                Hiển thị {auditOffset + 1} -{' '}
                {Math.min(auditOffset + AUDIT_PAGE_SIZE, auditData.total)} / {auditData.total}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={auditOffset === 0}
                  onClick={() =>
                    setAuditOffset((prev) => Math.max(0, prev - AUDIT_PAGE_SIZE))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Trước</span>
                </button>
                <button
                  type="button"
                  disabled={auditOffset + AUDIT_PAGE_SIZE >= auditData.total}
                  onClick={() => setAuditOffset((prev) => prev + AUDIT_PAGE_SIZE)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 disabled:opacity-40"
                >
                  <span>Sau</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal: Create User */}
      {userModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !creatingUser) setUserModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-factory-panel border border-brand-400/30 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-brand-400" />
                <h3 className="text-sm font-bold text-white">Tạo Tài Khoản Nhân Sự</h3>
              </div>
              <button
                type="button"
                onClick={() => !creatingUser && setUserModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="p-5 space-y-3.5 text-xs">
              {userModalError && (
                <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-200">
                  {userModalError}
                </div>
              )}

              <div>
                <label className="block font-mono text-slate-300 mb-1">Username *</label>
                <input
                  required
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono"
                />
              </div>

              <div>
                <label className="block font-mono text-slate-300 mb-1">Họ và tên *</label>
                <input
                  required
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white"
                />
              </div>

              <div>
                <label className="block font-mono text-slate-300 mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="user@smartsop.com"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-slate-300 mb-1">Vai trò RBAC</label>
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as UserRole)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-2 text-white font-mono"
                  >
                    <option value="OPERATOR">OPERATOR</option>
                    <option value="SHIFT_ENGINEER">SHIFT_ENGINEER</option>
                    <option value="FACTORY_MANAGER">FACTORY_MANAGER</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </div>
                <div>
                  <label className="block font-mono text-slate-300 mb-1">Mật khẩu *</label>
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setUserModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-300"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={creatingUser}
                  className="px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-500 text-white font-semibold shadow-glow-blue"
                >
                  {creatingUser ? 'Đang tạo...' : 'Lưu tài khoản'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create Line */}
      {lineModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingLine) setLineModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-factory-panel border border-brand-400/30 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Thêm Dây chuyền Sản xuất</h3>
              <button type="button" onClick={() => setLineModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreateLine} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-mono text-slate-300 mb-1">Tên dây chuyền *</label>
                <input
                  required
                  value={lineName}
                  onChange={(e) => setLineName(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block font-mono text-slate-300 mb-1">Khu vực nhà xưởng</label>
                <input
                  value={lineZone}
                  onChange={(e) => setLineZone(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block font-mono text-slate-300 mb-1">Mô tả</label>
                <textarea
                  rows={2}
                  value={lineDesc}
                  onChange={(e) => setLineDesc(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setLineModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-300"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingLine}
                  className="px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-500 text-white font-semibold"
                >
                  {savingLine ? 'Đang lưu...' : 'Tạo Dây chuyền'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create Machine */}
      {machineModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingMachine) setMachineModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-factory-panel border border-brand-400/30 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Thêm Thiết bị Máy trạm</h3>
              <button type="button" onClick={() => setMachineModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreateMachine} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-mono text-slate-300 mb-1">Dây chuyền *</label>
                <select
                  required
                  value={macLineId}
                  onChange={(e) => setMacLineId(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-white"
                >
                  {lines.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-slate-300 mb-1">Mã máy *</label>
                  <input
                    required
                    value={macCode}
                    onChange={(e) => setMacCode(e.target.value)}
                    placeholder="SMT-PRT-01"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-mono text-slate-300 mb-1">Model</label>
                  <input
                    value={macModel}
                    onChange={(e) => setMacModel(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block font-mono text-slate-300 mb-1">Tên thiết bị *</label>
                <input
                  required
                  value={macName}
                  onChange={(e) => setMacName(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block font-mono text-slate-300 mb-1">Hãng sản xuất</label>
                <input
                  value={macMfg}
                  onChange={(e) => setMacMfg(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setMachineModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-300"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingMachine}
                  className="px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-500 text-white font-semibold"
                >
                  {savingMachine ? 'Đang lưu...' : 'Thêm Thiết bị'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
