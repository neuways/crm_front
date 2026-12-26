import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  FileSpreadsheet,
  Filter,
  Flame,
  Plus,
  RefreshCw,
  RotateCcw,
  Snowflake,
  Sun,
} from 'lucide-react';
import { Card } from '../../components/ui/Card.js';
import { Button } from '../../components/ui/Button.js';
import { LoadingState } from '../../components/ui/LoadingState.js';
import { ErrorState } from '../../components/ui/ErrorState.js';
import { NewEnquiryModal } from '../sales-dashboard/components/NewEnquiryModal.js';
import { useAuth } from '../../context/AuthContext.js';
import { useSmartNavigation } from '../../context/NavigationHistoryContext.js';
import {
  marketingManagerService,
  MM_DASHBOARD_STAGE_ROWS,
  MmDashboardMetric,
  MmDashboardNewLeadsResponse,
  MmDashboardSectionsResponse,
  MmDatePreset,
  MmHierarchyOptionsResponse,
  MmQualCategory,
  MmStageTile,
} from '../../services/marketing-manager.service.js';

const VIEW_STATE_KEY = 'mm-admin-style-dashboard-v1';

const PRESET_OPTIONS: Array<{ key: MmDatePreset; label: string }> = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'week', label: 'This Week' },
  { key: 'month', label: 'This Month' },
  { key: 'custom', label: 'Custom Date Range' },
];

const QUAL_PERCENTAGES = [0, 5, 10, 20, 30, 40, 50, 60, 80] as const;

interface SavedDashboardState {
  period?: MmDatePreset;
  dateFrom?: string;
  dateTo?: string;
  managerId?: string;
  teamLeaderId?: string;
  assignedTo?: string;
  newLeadsPage?: number;
  newLeadsLimit?: 10 | 25 | 50;
  scrollY?: number;
}

const makeIdempotencyKey = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

const formatIstShort = (iso: string | null) => {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

export const MarketingManagerDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { getViewState, saveViewState } = useSmartNavigation();
  const restored = useMemo(
    () => getViewState<SavedDashboardState>(VIEW_STATE_KEY) || {},
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user?.id]
  );

  // Filters
  const [period, setPeriod] = useState<MmDatePreset>(restored.period || 'month');
  const [dateFrom, setDateFrom] = useState(restored.dateFrom || '');
  const [dateTo, setDateTo] = useState(restored.dateTo || '');
  const [managerId, setManagerId] = useState(restored.managerId || '');
  const [teamLeaderId, setTeamLeaderId] = useState(restored.teamLeaderId || '');
  const [assignedTo, setAssignedTo] = useState(restored.assignedTo || '');

  // New Leads Table state
  const [newLeadsPage, setNewLeadsPage] = useState<number>(restored.newLeadsPage || 1);
  const [newLeadsLimit, setNewLeadsLimit] = useState<10 | 25 | 50>(restored.newLeadsLimit || 10);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [tableSearch, setTableSearch] = useState('');
  const [tableOutcome, setTableOutcome] = useState('ALL');
  const [tableStatus, setTableStatus] = useState('ALL');

  // Data state
  const [hierarchy, setHierarchy] = useState<MmHierarchyOptionsResponse>({
    managers: [],
    teamLeaders: [],
    salesAgents: [],
  });
  const [sections, setSections] = useState<MmDashboardSectionsResponse | null>(null);
  const [newLeads, setNewLeads] = useState<MmDashboardNewLeadsResponse | null>(null);
  const [isLoadingSections, setIsLoadingSections] = useState(true);
  const [isLoadingNewLeads, setIsLoadingNewLeads] = useState(true);
  const [sectionsError, setSectionsError] = useState<string | null>(null);
  const [newLeadsError, setNewLeadsError] = useState<string | null>(null);

  // Modals / Inline assignment
  const [isNewLeadModalOpen, setIsNewLeadModalOpen] = useState(false);
  const [assigningLeadId, setAssigningLeadId] = useState<string | null>(null);
  const [assignRecipientId, setAssignRecipientId] = useState('');
  const [isAssigning, setIsAssigning] = useState(false);
  const [assignNotice, setAssignNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const sectionsReqRef = useRef(0);
  const newLeadsReqRef = useRef(0);
  const restoredScrollRef = useRef(false);

  useEffect(() => {
    void marketingManagerService.getHierarchyOptions().then((res) => {
      if (res.success && res.data) setHierarchy(res.data);
    });
  }, []);

  const filteredTeamLeaders = useMemo(() => {
    if (!managerId) return hierarchy.teamLeaders;
    return hierarchy.teamLeaders.filter((tl) => tl.managerId === managerId);
  }, [hierarchy.teamLeaders, managerId]);

  const filteredSalesAgents = useMemo(() => {
    let list = hierarchy.salesAgents;
    if (managerId) list = list.filter((sa) => sa.managerId === managerId);
    if (teamLeaderId) list = list.filter((sa) => sa.teamLeaderId === teamLeaderId);
    return list;
  }, [hierarchy.salesAgents, managerId, teamLeaderId]);

  const persistState = useCallback(() => {
    saveViewState(VIEW_STATE_KEY, {
      period,
      dateFrom,
      dateTo,
      managerId,
      teamLeaderId,
      assignedTo,
      newLeadsPage,
      newLeadsLimit,
      scrollY: typeof window !== 'undefined' ? window.scrollY : 0,
    } satisfies SavedDashboardState);
  }, [saveViewState, period, dateFrom, dateTo, managerId, teamLeaderId, assignedTo, newLeadsPage, newLeadsLimit]);

  useEffect(() => {
    saveViewState(VIEW_STATE_KEY, {
      period,
      dateFrom,
      dateTo,
      managerId,
      teamLeaderId,
      assignedTo,
      newLeadsPage,
      newLeadsLimit,
      scrollY: restored.scrollY || 0,
    } satisfies SavedDashboardState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, dateFrom, dateTo, managerId, teamLeaderId, assignedTo, newLeadsPage, newLeadsLimit]);

  const fetchSections = useCallback(async () => {
    if (period === 'custom' && (!dateFrom || !dateTo)) return;
    const reqId = ++sectionsReqRef.current;
    setIsLoadingSections(true);
    setSectionsError(null);
    try {
      const res = await marketingManagerService.getDashboardSections({
        period,
        dateFrom: period === 'custom' ? dateFrom : undefined,
        dateTo: period === 'custom' ? dateTo : undefined,
        managerId: managerId || undefined,
        teamLeaderId: teamLeaderId || undefined,
        assignedTo: assignedTo || undefined,
      });
      if (reqId !== sectionsReqRef.current) return;
      if (!res.success || !res.data) {
        setSections(null);
        setSectionsError(res.message || 'Failed to load dashboard metrics.');
        return;
      }
      setSections(res.data);
    } catch (err: unknown) {
      if (reqId !== sectionsReqRef.current) return;
      setSections(null);
      setSectionsError(err instanceof Error ? err.message : 'Unable to fetch dashboard metrics.');
    } finally {
      if (reqId === sectionsReqRef.current) setIsLoadingSections(false);
    }
  }, [period, dateFrom, dateTo, managerId, teamLeaderId, assignedTo]);

  const fetchNewLeads = useCallback(async () => {
    if (period === 'custom' && (!dateFrom || !dateTo)) return;
    const reqId = ++newLeadsReqRef.current;
    setIsLoadingNewLeads(true);
    setNewLeadsError(null);
    try {
      const res = await marketingManagerService.getDashboardNewLeads({
        period,
        dateFrom: period === 'custom' ? dateFrom : undefined,
        dateTo: period === 'custom' ? dateTo : undefined,
        managerId: managerId || undefined,
        teamLeaderId: teamLeaderId || undefined,
        assignedTo: assignedTo || undefined,
        search: tableSearch.trim() || undefined,
        outcome: tableOutcome !== 'ALL' ? tableOutcome : undefined,
        status: tableStatus !== 'ALL' ? tableStatus : undefined,
        page: newLeadsPage,
        limit: newLeadsLimit,
      });
      if (reqId !== newLeadsReqRef.current) return;
      if (!res.success || !res.data) {
        setNewLeads(null);
        setNewLeadsError(res.message || 'Failed to load New Leads.');
        return;
      }
      setNewLeads(res.data);
    } catch (err: unknown) {
      if (reqId !== newLeadsReqRef.current) return;
      setNewLeads(null);
      setNewLeadsError(err instanceof Error ? err.message : 'Unable to fetch New Leads.');
    } finally {
      if (reqId === newLeadsReqRef.current) setIsLoadingNewLeads(false);
    }
  }, [period, dateFrom, dateTo, managerId, teamLeaderId, assignedTo, tableSearch, tableOutcome, tableStatus, newLeadsPage, newLeadsLimit]);

  useEffect(() => {
    void fetchSections();
  }, [fetchSections]);

  useEffect(() => {
    void fetchNewLeads();
  }, [fetchNewLeads]);

  useEffect(() => {
    if (!sections || restoredScrollRef.current) return;
    restoredScrollRef.current = true;
    if (typeof restored.scrollY === 'number' && restored.scrollY > 0 && typeof window !== 'undefined') {
      requestAnimationFrame(() => window.scrollTo(0, restored.scrollY!));
    }
  }, [sections, restored.scrollY]);

  const handleRefreshAll = () => {
    if (isLoadingSections && isLoadingNewLeads) return;
    void fetchSections();
    void fetchNewLeads();
  };

  const handleResetFilters = () => {
    setPeriod('month');
    setDateFrom('');
    setDateTo('');
    setManagerId('');
    setTeamLeaderId('');
    setAssignedTo('');
    setTableSearch('');
    setTableOutcome('ALL');
    setTableStatus('ALL');
    setNewLeadsPage(1);
  };

  // First click: ALWAYS open Employee-Wise Breakdown preserving active filters
  const openBreakdown = (params: {
    metric: MmDashboardMetric;
    outcome?: string;
    qualCategory?: MmQualCategory;
    qualPct?: number;
    count: number;
  }) => {
    if (params.count <= 0) return;
    persistState();
    const sp = new URLSearchParams({
      metric: params.metric,
      ...(params.outcome ? { outcome: params.outcome } : {}),
      ...(params.qualCategory ? { qualCategory: params.qualCategory } : {}),
      ...(typeof params.qualPct === 'number' ? { qualPct: String(params.qualPct) } : {}),
      period,
      ...(period === 'custom' && dateFrom && dateTo ? { dateFrom, dateTo } : {}),
      ...(managerId ? { managerId } : {}),
      ...(teamLeaderId ? { teamLeaderId } : {}),
      ...(assignedTo ? { assignedTo } : {}),
    });
    navigate(`/marketing-manager/dashboard/breakdown?${sp.toString()}`);
  };

  const handleInlineAssign = async () => {
    if (!assigningLeadId || !assignRecipientId) return;
    setIsAssigning(true);
    setAssignNotice(null);
    try {
      const res = await marketingManagerService.assignSingle({
        leadId: assigningLeadId,
        recipientId: assignRecipientId,
        idempotencyKey: makeIdempotencyKey('dash-assign'),
      });
      if (!res.success) {
        setAssignNotice({ type: 'error', text: res.message || 'Assignment failed.' });
        return;
      }
      setAssignNotice({ type: 'success', text: res.message || 'Lead assigned successfully.' });
      setAssigningLeadId(null);
      setAssignRecipientId('');
      void fetchNewLeads();
      void fetchSections();
    } catch (err: unknown) {
      setAssignNotice({ type: 'error', text: err instanceof Error ? err.message : 'Assignment error.' });
    } finally {
      setIsAssigning(false);
    }
  };

  const renderStageSection = (cfg: {
    metric: 'PENDING_LEADS' | 'TODAYS_LEADS' | 'FUTURE_LEADS';
    title: string;
    badge: string;
    borderCls: string;
    iconBgCls: string;
    badgeCls: string;
    totalBtnCls: string;
    tileBtnCls: string;
    icon: React.ReactNode;
    total: number;
    stages: MmStageTile[];
    timeZoneBadge?: string;
    emptyText?: string;
  }) => (
    <Card className={`p-0 overflow-hidden border-l-4 ${cfg.borderCls}`}>
      <div className="px-4 py-3 border-b border-edge bg-white flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <div className={`p-2 rounded-lg shrink-0 ${cfg.iconBgCls}`}>{cfg.icon}</div>
          <h2 className="text-sm sm:text-base font-bold text-content-primary">{cfg.title}</h2>
          <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${cfg.badgeCls}`}>
            {cfg.badge}
          </span>
          {cfg.timeZoneBadge && (
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-content-muted border border-edge">
              {cfg.timeZoneBadge}
            </span>
          )}
          {cfg.total > 0 ? (
            <button
              type="button"
              onClick={() => openBreakdown({ metric: cfg.metric, outcome: 'ALL', count: cfg.total })}
              className={`px-2.5 py-0.5 rounded-full text-xs font-bold tabular-nums border cursor-pointer transition-colors ${cfg.totalBtnCls}`}
              aria-label={`View employee breakdown for ${cfg.title} (${cfg.total})`}
            >
              {cfg.total.toLocaleString('en-IN')}
            </button>
          ) : (
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold tabular-nums bg-slate-100 text-content-subtle border border-edge">
              0
            </span>
          )}
        </div>

        <Button
          variant="outline"
          size="sm"
          icon={<RefreshCw className={`h-3.5 w-3.5 ${isLoadingSections ? 'animate-spin' : ''}`} />}
          onClick={() => void fetchSections()}
          disabled={isLoadingSections}
        >
          Sync
        </Button>
      </div>

      <div className="p-3.5 bg-white">
        {cfg.total === 0 && cfg.emptyText ? (
          <div className="py-4 text-center text-xs text-content-muted">{cfg.emptyText}</div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-2">
            {cfg.stages.map((st) => (
              <div
                key={`${cfg.metric}-${st.key}`}
                className="flex flex-col justify-between p-2.5 rounded-lg border border-edge-subtle bg-slate-50/40 min-h-[64px]"
              >
                <span className="text-[11px] font-medium text-content-secondary leading-tight line-clamp-2">
                  {st.label}
                </span>
                <div className="mt-1.5 flex items-center justify-end">
                  {st.count > 0 ? (
                    <button
                      type="button"
                      onClick={() => openBreakdown({ metric: cfg.metric, outcome: st.key, count: st.count })}
                      className={`min-w-[28px] px-2 py-0.5 rounded text-xs font-bold tabular-nums border cursor-pointer transition-colors ${cfg.tileBtnCls}`}
                      aria-label={`${cfg.title} ${st.label} (${st.count})`}
                    >
                      {st.count.toLocaleString('en-IN')}
                    </button>
                  ) : (
                    <span className="text-xs font-semibold tabular-nums text-content-subtle">0</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  );

  const qual = sections?.qualification;

  const renderQualCell = (category: MmQualCategory, pct: number, value: number, activeCls: string) => {
    if (value <= 0) {
      return (
        <span className="inline-flex items-center justify-center min-w-[34px] h-7 px-2 rounded border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-400 tabular-nums">
          0
        </span>
      );
    }
    return (
      <button
        type="button"
        onClick={() =>
          openBreakdown({
            metric: 'QUALIFICATION',
            qualCategory: category,
            qualPct: pct,
            count: value,
          })
        }
        className={`inline-flex items-center justify-center min-w-[34px] h-7 px-2 rounded border text-xs font-bold tabular-nums cursor-pointer transition-colors ${activeCls}`}
        aria-label={`${category} ${pct}% (${value})`}
      >
        {value.toLocaleString('en-IN')}
      </button>
    );
  };

  return (
    <div className="space-y-4 w-full max-w-full min-w-0">
      {/* SECTION A: Header and Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-edge">
        <h1 className="text-xl sm:text-2xl font-black text-content-primary tracking-tight">
          Marketing Manager Dashboard
        </h1>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            icon={<RefreshCw className={`h-3.5 w-3.5 ${isLoadingSections || isLoadingNewLeads ? 'animate-spin' : ''}`} />}
            onClick={handleRefreshAll}
            disabled={isLoadingSections && isLoadingNewLeads}
          >
            Refresh
          </Button>
          <Button
            variant="outline"
            size="sm"
            icon={<FileSpreadsheet className="h-3.5 w-3.5" />}
            onClick={() => navigate('/marketing-manager/bulk-upload')}
          >
            Bulk Data Upload
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => setIsNewLeadModalOpen(true)}
          >
            New Lead Enquiry
          </Button>
        </div>
      </div>

      {/* SECTION B: Date and Employee Hierarchy Filters */}
      <Card className="p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {PRESET_OPTIONS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => {
                  setPeriod(p.key);
                  setNewLeadsPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  period === p.key
                    ? 'bg-brand-primary text-white border-brand-primary'
                    : 'bg-white text-content-secondary border-edge hover:bg-surface-subtle'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <Button
            variant="ghost"
            size="sm"
            icon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={handleResetFilters}
          >
            Reset Filters
          </Button>
        </div>

        {period === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-md">
            <input
              type="date"
              aria-label="Start Date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setNewLeadsPage(1);
              }}
              className="px-3 py-1.5 border border-edge rounded-lg text-xs bg-white"
            />
            <input
              type="date"
              aria-label="End Date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setNewLeadsPage(1);
              }}
              className="px-3 py-1.5 border border-edge rounded-lg text-xs bg-white"
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <select
            aria-label="All Managers"
            value={managerId}
            onChange={(e) => {
              setManagerId(e.target.value);
              setTeamLeaderId('');
              setAssignedTo('');
              setNewLeadsPage(1);
            }}
            className="px-3 py-1.5 border border-edge rounded-lg text-xs bg-white text-content-primary"
          >
            <option value="">All Managers</option>
            {hierarchy.managers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>

          <select
            aria-label="All Team Leaders"
            value={teamLeaderId}
            onChange={(e) => {
              setTeamLeaderId(e.target.value);
              setAssignedTo('');
              setNewLeadsPage(1);
            }}
            className="px-3 py-1.5 border border-edge rounded-lg text-xs bg-white text-content-primary"
          >
            <option value="">All Team Leaders</option>
            {filteredTeamLeaders.map((tl) => (
              <option key={tl.id} value={tl.id}>
                {tl.name}
              </option>
            ))}
          </select>

          <select
            aria-label="All Sales Agents"
            value={assignedTo}
            onChange={(e) => {
              setAssignedTo(e.target.value);
              setNewLeadsPage(1);
            }}
            className="px-3 py-1.5 border border-edge rounded-lg text-xs bg-white text-content-primary"
          >
            <option value="">All Sales Agents</option>
            {filteredSalesAgents.map((sa) => (
              <option key={sa.id} value={sa.id}>
                {sa.name}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {assignNotice && (
        <div
          className={`p-3 rounded-lg border text-xs flex items-center justify-between gap-2 ${
            assignNotice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <span>{assignNotice.text}</span>
          <button
            type="button"
            className="text-[11px] font-bold underline cursor-pointer"
            onClick={() => setAssignNotice(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* SECTION C: New Leads Table */}
      <Card className="p-0 overflow-hidden">
        <div className="px-4 py-3 border-b border-edge bg-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-brand-primary shrink-0" />
            <h2 className="text-sm sm:text-base font-bold text-content-primary">New Leads</h2>
            {(newLeads?.total ?? sections?.newLeadsTotal ?? 0) > 0 ? (
              <button
                type="button"
                onClick={() =>
                  openBreakdown({
                    metric: 'NEW_LEADS',
                    outcome: 'ALL',
                    count: sections?.newLeadsTotal ?? newLeads?.total ?? 0,
                  })
                }
                className="px-2.5 py-0.5 rounded-full text-xs font-bold tabular-nums bg-blue-50 text-brand-primary border border-blue-200 hover:bg-blue-100 cursor-pointer"
                aria-label="View employee breakdown for New Leads"
              >
                {(sections?.newLeadsTotal ?? newLeads?.total ?? 0).toLocaleString('en-IN')} Enquiries
              </button>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-content-subtle border border-edge">
                0 Enquiries
              </span>
            )}
          </div>

          <Button
            variant="outline"
            size="sm"
            icon={<Filter className="h-3.5 w-3.5" />}
            onClick={() => setIsFilterOpen((v) => !v)}
          >
            Filter
          </Button>
        </div>

        {isFilterOpen && (
          <div className="px-4 py-3 border-b border-edge bg-slate-50/70 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              value={tableSearch}
              onChange={(e) => {
                setTableSearch(e.target.value);
                setNewLeadsPage(1);
              }}
              placeholder="Search customer name or Lead ID..."
              className="px-3 py-1.5 border border-edge rounded-lg text-xs bg-white"
            />
            <select
              value={tableOutcome}
              onChange={(e) => {
                setTableOutcome(e.target.value);
                setNewLeadsPage(1);
              }}
              className="px-3 py-1.5 border border-edge rounded-lg text-xs bg-white"
            >
              <option value="ALL">All Outcomes</option>
              {MM_DASHBOARD_STAGE_ROWS.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.label}
                </option>
              ))}
            </select>
            <select
              value={tableStatus}
              onChange={(e) => {
                setTableStatus(e.target.value);
                setNewLeadsPage(1);
              }}
              className="px-3 py-1.5 border border-edge rounded-lg text-xs bg-white"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="CLOSED">Closed</option>
            </select>
          </div>
        )}

        {isLoadingNewLeads ? (
          <div className="p-6">
            <LoadingState message="Loading New Leads..." />
          </div>
        ) : newLeadsError ? (
          <div className="p-6">
            <ErrorState title="Unable to Load New Leads" message={newLeadsError} onRetry={() => void fetchNewLeads()} />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1040px] border-collapse text-left text-xs">
                <thead className="bg-slate-50 border-b border-edge text-[11px] font-bold uppercase text-content-primary">
                  <tr>
                    <th className="px-3 py-2.5 text-center w-[56px]">Sr. No.</th>
                    <th className="px-3 py-2.5 w-[170px]">Actions</th>
                    <th className="px-3 py-2.5 min-w-[230px]">Lead Details</th>
                    <th className="px-3 py-2.5">Mobile Number</th>
                    <th className="px-3 py-2.5">Email</th>
                    <th className="px-3 py-2.5">Current Stage</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Follow-up Outcome</th>
                    <th className="px-3 py-2.5">Next Follow-up Date &amp; Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-edge-subtle bg-white">
                  {!newLeads?.rows.length ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-content-muted">
                        No eligible leads found for the selected filters.
                      </td>
                    </tr>
                  ) : (
                    newLeads.rows.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5 text-center tabular-nums text-content-muted">{r.srNo}</td>
                        <td className="px-3 py-2.5">
                          {r.canAssign ? (
                            assigningLeadId === r.id ? (
                              <div className="flex flex-col gap-1">
                                <select
                                  value={assignRecipientId}
                                  onChange={(e) => setAssignRecipientId(e.target.value)}
                                  className="px-2 py-1 border border-edge rounded text-[11px] bg-white max-w-[155px]"
                                >
                                  <option value="">Select staff...</option>
                                  {hierarchy.managers.map((m) => (
                                    <option key={m.id} value={m.id}>
                                      {m.name} (Mgr)
                                    </option>
                                  ))}
                                  {hierarchy.teamLeaders.map((tl) => (
                                    <option key={tl.id} value={tl.id}>
                                      {tl.name} (TL)
                                    </option>
                                  ))}
                                  {hierarchy.salesAgents.map((sa) => (
                                    <option key={sa.id} value={sa.id}>
                                      {sa.name} (Sales)
                                    </option>
                                  ))}
                                </select>
                                <div className="flex items-center gap-1">
                                  <Button
                                    variant="primary"
                                    size="sm"
                                    isLoading={isAssigning}
                                    disabled={!assignRecipientId}
                                    onClick={() => void handleInlineAssign()}
                                  >
                                    Save
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => {
                                      setAssigningLeadId(null);
                                      setAssignRecipientId('');
                                    }}
                                  >
                                    Cancel
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setAssigningLeadId(r.id);
                                  setAssignRecipientId('');
                                }}
                              >
                                Assign
                              </Button>
                            )
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-content-muted border border-edge">
                              {r.assignmentStatus === 'ASSIGNED' ? 'Assigned' : 'Unassignable'}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-content-primary">{r.customerName}</div>
                          <div className="text-[11px] text-content-muted font-mono">{r.leadId}</div>
                          <div className="text-[11px] text-content-secondary mt-0.5">
                            {r.assignedToName ? `Owner: ${r.assignedToName}` : 'Unassigned'}
                            {r.teamLeaderName ? ` · TL: ${r.teamLeaderName}` : ''}
                            {r.managerName ? ` · Mgr: ${r.managerName}` : ''}
                          </div>
                          <div className="text-[10px] text-content-subtle mt-0.5">
                            Source: {r.source} · {r.assignmentStatus}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-content-muted">**********</td>
                        <td className="px-3 py-2.5 font-mono text-content-muted">****</td>
                        <td className="px-3 py-2.5 font-medium">{r.currentStageLabel}</td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                              r.status === 'CLOSED'
                                ? 'bg-slate-100 text-slate-700 border-slate-300'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {r.status}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">{r.lastFollowUpOutcomeLabel || 'New / No Interaction'}</td>
                        <td className="px-3 py-2.5 whitespace-nowrap">{formatIstShort(r.nextFollowUpDateTime)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {newLeads && newLeads.total > 0 && (
              <div className="px-4 py-3 border-t border-edge flex flex-wrap items-center justify-between gap-2 text-xs bg-white">
                <div className="flex items-center gap-2 text-content-muted">
                  <span>
                    Page {newLeads.page} of {newLeads.totalPages} ({newLeads.total} total)
                  </span>
                  <select
                    aria-label="New Leads rows per page"
                    value={newLeadsLimit}
                    onChange={(e) => {
                      setNewLeadsLimit(Number(e.target.value) as 10 | 25 | 50);
                      setNewLeadsPage(1);
                    }}
                    className="px-2 py-1 border border-edge rounded bg-white"
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={newLeadsPage <= 1}
                    onClick={() => setNewLeadsPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={newLeadsPage >= newLeads.totalPages}
                    onClick={() => setNewLeadsPage((p) => Math.min(newLeads.totalPages, p + 1))}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      {/* Sections D, E, F, G */}
      {isLoadingSections && !sections ? (
        <LoadingState message="Loading stage-wise summaries and qualification matrix..." />
      ) : sectionsError ? (
        <ErrorState title="Unable to Load Dashboard Sections" message={sectionsError} onRetry={() => void fetchSections()} />
      ) : (
        <>
          {/* SECTION D: Pending Leads */}
          {renderStageSection({
            metric: 'PENDING_LEADS',
            title: 'Pending Leads',
            badge: 'Pending Follow-ups',
            borderCls: 'border-l-rose-500',
            iconBgCls: 'bg-rose-50 text-rose-700',
            badgeCls: 'bg-rose-50 text-rose-700 border-rose-200',
            totalBtnCls: 'bg-rose-100 text-rose-800 border-rose-200 hover:bg-rose-200',
            tileBtnCls: 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100',
            icon: <AlertCircle className="h-4 w-4" />,
            total: sections?.pending.total || 0,
            stages: sections?.pending.stages || [],
          })}

          {/* SECTION E: Today's Leads */}
          {renderStageSection({
            metric: 'TODAYS_LEADS',
            title: "Today's Leads",
            badge: "Today's Follow-ups",
            borderCls: 'border-l-brand-primary',
            iconBgCls: 'bg-blue-50 text-brand-primary',
            badgeCls: 'bg-blue-50 text-brand-primary border-blue-200',
            totalBtnCls: 'bg-blue-100 text-brand-primary border-blue-200 hover:bg-blue-200',
            tileBtnCls: 'bg-blue-50 text-brand-primary border-blue-200 hover:bg-blue-100',
            icon: <CalendarClock className="h-4 w-4" />,
            total: sections?.today.total || 0,
            stages: sections?.today.stages || [],
            timeZoneBadge: sections?.today.timeZone || 'Asia/Kolkata',
          })}

          {/* SECTION F: Future Leads */}
          {renderStageSection({
            metric: 'FUTURE_LEADS',
            title: 'Future Leads',
            badge: 'Future Follow-ups',
            borderCls: 'border-l-emerald-600',
            iconBgCls: 'bg-emerald-50 text-emerald-700',
            badgeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
            totalBtnCls: 'bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-200',
            tileBtnCls: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100',
            icon: <CalendarDays className="h-4 w-4" />,
            total: sections?.future.total || 0,
            stages: sections?.future.stages || [],
            emptyText: 'No Future Follow-ups Scheduled',
          })}

          {/* SECTION G: Lead Qualification Matrix */}
          <Card className="p-0 overflow-hidden">
            <div className="px-4 py-3 border-b border-edge bg-white flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-bold text-content-primary">
                Lead Qualification Matrix
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {[
                  { key: 'HOT' as const, label: 'Total Hot Leads', val: qual?.totalHot || 0, cls: 'bg-orange-50 text-red-900 border-orange-200 hover:bg-orange-100', icon: <Flame className="h-3.5 w-3.5 text-orange-600" /> },
                  { key: 'WARM' as const, label: 'Total Warm Leads', val: qual?.totalWarm || 0, cls: 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100', icon: <Sun className="h-3.5 w-3.5 text-amber-600" /> },
                  { key: 'COLD' as const, label: 'Total Cold Leads', val: qual?.totalCold || 0, cls: 'bg-sky-50 text-sky-900 border-sky-200 hover:bg-sky-100', icon: <Snowflake className="h-3.5 w-3.5 text-sky-600" /> },
                  { key: 'COMPLETED' as const, label: 'Total Completed Deals', val: qual?.totalCompletedDeals || 0, cls: 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100', icon: <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> },
                ].map((pill) =>
                  pill.val > 0 ? (
                    <button
                      key={pill.key}
                      type="button"
                      onClick={() => openBreakdown({ metric: 'QUALIFICATION', qualCategory: pill.key, count: pill.val })}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-semibold cursor-pointer ${pill.cls}`}
                    >
                      {pill.icon}
                      <span>{pill.label}:</span>
                      <span className="font-black tabular-nums">{pill.val}</span>
                    </button>
                  ) : (
                    <span
                      key={pill.key}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-edge bg-slate-50 text-content-muted font-semibold"
                    >
                      {pill.icon}
                      <span>{pill.label}:</span>
                      <span className="font-bold tabular-nums">0</span>
                    </span>
                  )
                )}
              </div>
            </div>

            <div className="overflow-x-auto bg-white">
              <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                <thead className="bg-slate-50 border-b border-edge text-[11px] font-bold uppercase text-content-primary">
                  <tr>
                    <th className="sticky left-0 z-10 bg-slate-50 px-4 py-3 border-r border-edge min-w-[230px]">
                      Category / Outcomes
                    </th>
                    {QUAL_PERCENTAGES.map((pct) => (
                      <th key={pct} className="px-2.5 py-3 text-center border-r border-edge-subtle">
                        {pct}%
                      </th>
                    ))}
                    <th className="px-2.5 py-3 text-center bg-emerald-50/70 text-emerald-800">100%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-edge-subtle">
                  <tr>
                    <td className="sticky left-0 z-10 bg-[#fff7f5] border-l-4 border-l-orange-500 px-4 py-3 border-r border-edge">
                      <div className="font-bold text-red-950">Hot Leads</div>
                      <div className="text-[10px] text-orange-800">Meeting Done · Site Visit Done · Negotiation</div>
                    </td>
                    {QUAL_PERCENTAGES.map((pct) => (
                      <td key={`hot-${pct}`} className="px-2 py-3 text-center border-r border-edge-subtle">
                        {renderQualCell('HOT', pct, qual?.matrix.HOT[pct] || 0, 'bg-orange-50 border-orange-300 text-red-900 hover:bg-orange-100')}
                      </td>
                    ))}
                    <td className="px-2 py-3 text-center text-slate-300">—</td>
                  </tr>

                  <tr>
                    <td className="sticky left-0 z-10 bg-[#fffbeb] border-l-4 border-l-amber-500 px-4 py-3 border-r border-edge">
                      <div className="font-bold text-amber-950">Warm Leads</div>
                      <div className="text-[10px] text-amber-800">Details Shared · Meeting Planned · Site Visit Planned</div>
                    </td>
                    {QUAL_PERCENTAGES.map((pct) => (
                      <td key={`warm-${pct}`} className="px-2 py-3 text-center border-r border-edge-subtle">
                        {renderQualCell('WARM', pct, qual?.matrix.WARM[pct] || 0, 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100')}
                      </td>
                    ))}
                    <td className="px-2 py-3 text-center text-slate-300">—</td>
                  </tr>

                  <tr>
                    <td className="sticky left-0 z-10 bg-[#f4f9ff] border-l-4 border-l-sky-500 px-4 py-3 border-r border-edge">
                      <div className="font-bold text-sky-950">Cold Leads</div>
                      <div className="text-[10px] text-sky-800">No Answer · Call Back Requested · Connected &amp; Discussed</div>
                    </td>
                    {QUAL_PERCENTAGES.map((pct) => (
                      <td key={`cold-${pct}`} className="px-2 py-3 text-center border-r border-edge-subtle">
                        {renderQualCell('COLD', pct, qual?.matrix.COLD[pct] || 0, 'bg-sky-50 border-sky-300 text-sky-900 hover:bg-sky-100')}
                      </td>
                    ))}
                    <td className="px-2 py-3 text-center text-slate-300">—</td>
                  </tr>

                  <tr>
                    <td className="sticky left-0 z-10 bg-[#f2fdf7] border-l-4 border-l-emerald-500 px-4 py-3 border-r border-edge">
                      <div className="font-bold text-emerald-950">Completed Deals</div>
                      <div className="text-[10px] text-emerald-800">Deal Done at 100%</div>
                    </td>
                    {QUAL_PERCENTAGES.map((pct) => (
                      <td key={`done-${pct}`} className="px-2 py-3 text-center text-slate-300 border-r border-edge-subtle">
                        —
                      </td>
                    ))}
                    <td className="px-2 py-3 text-center bg-emerald-50/40">
                      {renderQualCell('COMPLETED', 100, qual?.matrix.COMPLETED[100] || 0, 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100')}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {/* Existing complete New Lead Enquiry modal */}
      <NewEnquiryModal
        isOpen={isNewLeadModalOpen}
        onClose={() => setIsNewLeadModalOpen(false)}
        onEnquiryCreated={() => {
          void fetchSections();
          void fetchNewLeads();
        }}
      />
    </div>
  );
};
