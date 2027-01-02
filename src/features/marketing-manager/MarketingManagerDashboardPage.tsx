import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  FileSpreadsheet,
  Flame,
  Info,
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
import { subscribeToFollowUpSyncEvents } from '../sales-dashboard/hooks/useLeadQualificationOverview.js';
import { useIstMidnightRefresh } from '../../hooks/useIstMidnightRefresh.js';
import { useAuth } from '../../context/AuthContext.js';
import { useSmartNavigation } from '../../context/NavigationHistoryContext.js';
import {
  marketingManagerService,
  MmCombinedWorkloadSummaryResponse,
  MmDashboardMetric,
  MmDashboardSectionsResponse,
  MmDatePreset,
  MmHierarchyOptionsResponse,
  MmQualCategory,
  MmWorkloadCategory,
} from '../../services/marketing-manager.service.js';

const VIEW_STATE_KEY = 'mm-admin-style-dashboard-v2';

const PRESET_OPTIONS: Array<{ key: MmDatePreset; label: string }> = [
  { key: 'all', label: 'All Time' },
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'week', label: 'This Week' },
  { key: 'month', label: 'This Month' },
  { key: 'custom', label: 'Custom Date Range' },
];

const QUAL_PERCENTAGES = [0, 10, 20, 30, 40, 50, 60, 80] as const;

const PRIMARY_QUAL_PCTS: Record<'HOT' | 'WARM' | 'COLD', Set<number>> = {
  HOT: new Set([40, 60, 80]),
  WARM: new Set([20, 30, 50]),
  COLD: new Set([0, 10]),
};

interface SavedDashboardState {
  period?: MmDatePreset;
  dateFrom?: string;
  dateTo?: string;
  managerId?: string;
  teamLeaderId?: string;
  assignedTo?: string;
  scrollY?: number;
}

const formatRoleShort = (role: string) =>
  role === 'TEAM_LEADER'
    ? 'Team Leader'
    : role === 'SALES'
      ? 'Sales Agent'
      : role === 'MANAGER'
        ? 'Manager'
        : 'Unassigned Pool';

const formatIstTimeLabel = (iso: string | null | undefined): string => {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(dt);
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
  const [period, setPeriod] = useState<MmDatePreset>(restored.period || 'all');
  const [dateFrom, setDateFrom] = useState(restored.dateFrom || '');
  const [dateTo, setDateTo] = useState(restored.dateTo || '');
  const [managerId, setManagerId] = useState(restored.managerId || '');
  const [teamLeaderId, setTeamLeaderId] = useState(restored.teamLeaderId || '');
  const [assignedTo, setAssignedTo] = useState(restored.assignedTo || '');

  // Data state
  const [hierarchy, setHierarchy] = useState<MmHierarchyOptionsResponse>({
    managers: [],
    teamLeaders: [],
    salesAgents: [],
  });
  const [sections, setSections] = useState<MmDashboardSectionsResponse | null>(null);
  const [workloadSummary, setWorkloadSummary] = useState<MmCombinedWorkloadSummaryResponse | null>(null);
  const [isLoadingSections, setIsLoadingSections] = useState(true);
  const [isLoadingWorkload, setIsLoadingWorkload] = useState(true);
  const [sectionsError, setSectionsError] = useState<string | null>(null);
  const [workloadError, setWorkloadError] = useState<string | null>(null);

  // Modals
  const [isNewLeadModalOpen, setIsNewLeadModalOpen] = useState(false);

  const sectionsReqRef = useRef(0);
  const workloadReqRef = useRef(0);
  const sectionsFgCountRef = useRef(0);
  const workloadFgCountRef = useRef(0);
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
      scrollY: typeof window !== 'undefined' ? window.scrollY : 0,
    } satisfies SavedDashboardState);
  }, [saveViewState, period, dateFrom, dateTo, managerId, teamLeaderId, assignedTo]);

  useEffect(() => {
    saveViewState(VIEW_STATE_KEY, {
      period,
      dateFrom,
      dateTo,
      managerId,
      teamLeaderId,
      assignedTo,
      scrollY: restored.scrollY || 0,
    } satisfies SavedDashboardState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, dateFrom, dateTo, managerId, teamLeaderId, assignedTo]);

  const fetchSections = useCallback(async (opts?: { silent?: boolean }) => {
    if (period === 'custom' && (!dateFrom || !dateTo)) return;
    const reqId = ++sectionsReqRef.current;
    const isForeground = !opts?.silent;
    if (isForeground) {
      sectionsFgCountRef.current += 1;
      setIsLoadingSections(true);
      setSectionsError(null);
    }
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
        if (!opts?.silent) {
          setSections(null);
          setSectionsError(res.message || 'Failed to load dashboard metrics.');
        }
        return;
      }
      setSections(res.data);
      setSectionsError(null);
    } catch (err: unknown) {
      if (reqId !== sectionsReqRef.current) return;
      if (!opts?.silent) {
        setSections(null);
        setSectionsError(err instanceof Error ? err.message : 'Unable to fetch dashboard metrics.');
      }
    } finally {
      if (isForeground) {
        sectionsFgCountRef.current = Math.max(0, sectionsFgCountRef.current - 1);
        if (sectionsFgCountRef.current === 0) setIsLoadingSections(false);
      }
    }
  }, [period, dateFrom, dateTo, managerId, teamLeaderId, assignedTo]);

  const fetchWorkloadSummary = useCallback(async (opts?: { silent?: boolean }) => {
    if (period === 'custom' && (!dateFrom || !dateTo)) return;
    const reqId = ++workloadReqRef.current;
    const isForeground = !opts?.silent;
    if (isForeground) {
      workloadFgCountRef.current += 1;
      setIsLoadingWorkload(true);
      setWorkloadError(null);
    }
    try {
      const res = await marketingManagerService.getDashboardWorkloadSummary({
        period,
        dateFrom: period === 'custom' ? dateFrom : undefined,
        dateTo: period === 'custom' ? dateTo : undefined,
        managerId: managerId || undefined,
        teamLeaderId: teamLeaderId || undefined,
        assignedTo: assignedTo || undefined,
      });
      if (reqId !== workloadReqRef.current) return;
      if (!res.success || !res.data) {
        if (!opts?.silent) {
          setWorkloadSummary(null);
          setWorkloadError(res.message || 'Failed to load Team Follow-up Summary.');
        }
        return;
      }
      setWorkloadSummary(res.data);
      setWorkloadError(null);
    } catch (err: unknown) {
      if (reqId !== workloadReqRef.current) return;
      if (!opts?.silent) {
        setWorkloadSummary(null);
        setWorkloadError(
          err instanceof Error ? err.message : 'Unable to fetch Team Follow-up Summary.',
        );
      }
    } finally {
      if (isForeground) {
        workloadFgCountRef.current = Math.max(0, workloadFgCountRef.current - 1);
        if (workloadFgCountRef.current === 0) setIsLoadingWorkload(false);
      }
    }
  }, [period, dateFrom, dateTo, managerId, teamLeaderId, assignedTo]);

  useEffect(() => {
    void fetchSections();
  }, [fetchSections]);

  useEffect(() => {
    void fetchWorkloadSummary();
  }, [fetchWorkloadSummary]);

  useEffect(() => {
    return subscribeToFollowUpSyncEvents(() => {
      void fetchSections({ silent: true });
      void fetchWorkloadSummary({ silent: true });
    });
  }, [fetchSections, fetchWorkloadSummary]);

  useIstMidnightRefresh(
    () => {
      void fetchSections({ silent: true });
      void fetchWorkloadSummary({ silent: true });
    },
    { nextTransitionAt: workloadSummary?.nextTransitionAt },
  );

  useEffect(() => {
    if (!sections || restoredScrollRef.current) return;
    restoredScrollRef.current = true;
    if (typeof restored.scrollY === 'number' && restored.scrollY > 0 && typeof window !== 'undefined') {
      requestAnimationFrame(() => window.scrollTo(0, restored.scrollY!));
    }
  }, [sections, restored.scrollY]);

  const handleRefreshAll = () => {
    if (isLoadingSections && isLoadingWorkload) return;
    void fetchSections();
    void fetchWorkloadSummary();
  };

  const handleResetFilters = () => {
    setPeriod('all');
    setDateFrom('');
    setDateTo('');
    setManagerId('');
    setTeamLeaderId('');
    setAssignedTo('');
  };

  // Navigate to dedicated Combined Workload details page preserving active filters & scroll position
  const openWorkloadDetails = (params: {
    type: MmWorkloadCategory;
    employeeId?: string;
  }) => {
    persistState();
    const sp = new URLSearchParams({
      type: params.type,
      period,
      ...(params.employeeId ? { employeeId: params.employeeId } : {}),
      ...(period === 'custom' && dateFrom && dateTo ? { dateFrom, dateTo } : {}),
      ...(managerId ? { managerId } : {}),
      ...(teamLeaderId ? { teamLeaderId } : {}),
      ...(assignedTo ? { assignedTo } : {}),
    });
    navigate(`/marketing-manager/workload?${sp.toString()}`);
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
            icon={<RefreshCw className={`h-3.5 w-3.5 ${isLoadingSections || isLoadingWorkload ? 'animate-spin' : ''}`} />}
            onClick={handleRefreshAll}
            disabled={isLoadingSections && isLoadingWorkload}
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
              }}
              className="px-3 py-1.5 border border-edge rounded-lg text-xs bg-white"
            />
            <input
              type="date"
              aria-label="End Date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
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

      {/* SECTION C: Combined Employee-Wise Team Follow-up Summary (Marketing Manager ONLY) */}
      <Card className="p-0 overflow-hidden" data-testid="mm-team-followup-summary-section">
        <div className="px-4 py-3 border-b border-edge bg-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <div className="p-2 rounded-lg shrink-0 bg-blue-50 text-brand-primary">
              <CalendarClock className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-content-primary">
                  Team Follow-up Summary
                </h2>
                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-content-muted border border-edge">
                  {workloadSummary?.period.timeZone || 'Asia/Kolkata'}
                </span>
                <span
                  className="inline-flex items-center gap-1 text-[11px] text-content-muted"
                  title="New Leads respects the selected reporting period. Pending, Today's, and Future reflect live outstanding scheduled workload."
                >
                  <Info className="h-3.5 w-3.5 shrink-0 text-content-subtle" />
                  <span className="hidden md:inline">
                    New Leads: selected period · Pending / Today&apos;s / Future: live workload
                  </span>
                </span>
              </div>
              {workloadSummary?.evaluatedAt && (
                <p className="text-[11px] text-content-muted mt-0.5">
                  Last updated: {formatIstTimeLabel(workloadSummary.evaluatedAt)} IST
                </p>
              )}
            </div>
          </div>

          <Button
            variant="outline"
            size="sm"
            icon={<RefreshCw className={`h-3.5 w-3.5 ${isLoadingWorkload ? 'animate-spin' : ''}`} />}
            onClick={() => void fetchWorkloadSummary()}
            disabled={isLoadingWorkload}
          >
            Sync
          </Button>
        </div>

        {isLoadingWorkload && !workloadSummary ? (
          <div className="p-5">
            <LoadingState message="Loading Team Follow-up Summary..." />
          </div>
        ) : workloadError ? (
          <div className="p-5">
            <ErrorState
              title="Unable to Load Team Follow-up Summary"
              message={workloadError}
              onRetry={() => void fetchWorkloadSummary()}
            />
          </div>
        ) : (
          <div className="overflow-x-auto bg-white">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead className="bg-slate-50 border-b border-edge text-[11px] font-bold uppercase text-content-primary">
                <tr>
                  <th className="sticky left-0 z-10 bg-slate-50 px-4 py-2.5 border-r border-edge min-w-[200px]">
                    Employee Name
                  </th>
                  <th className="px-3 py-2.5 text-center text-brand-primary whitespace-nowrap">
                    New Leads
                  </th>
                  <th className="px-3 py-2.5 text-center text-rose-700 whitespace-nowrap">
                    Pending
                  </th>
                  <th className="px-3 py-2.5 text-center text-amber-700 whitespace-nowrap">
                    Today&apos;s
                  </th>
                  <th className="px-3 py-2.5 text-center text-emerald-700 whitespace-nowrap">
                    Future
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-edge-subtle">
                {!workloadSummary?.rows.length ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-content-muted">
                      No eligible sales employees found for the selected filters.
                    </td>
                  </tr>
                ) : (
                  workloadSummary.rows.map((row) => (
                    <tr
                      key={row.employeeId}
                      data-testid={`mm-workload-row-${row.employeeId}`}
                      className={
                        row.isUnassigned
                          ? 'bg-amber-50/40 hover:bg-amber-50/80 transition-colors'
                          : 'bg-white hover:bg-slate-50/70 transition-colors'
                      }
                    >
                      <td
                        className={`sticky left-0 z-10 px-4 py-2 border-r border-edge ${
                          row.isUnassigned ? 'bg-[#fffbeb]' : 'bg-white'
                        }`}
                      >
                        <button
                          type="button"
                          data-testid={`mm-workload-emp-${row.employeeId}`}
                          onClick={() =>
                            openWorkloadDetails({
                              employeeId: row.employeeId,
                              type: row.isUnassigned ? 'NEW' : 'TODAY',
                            })
                          }
                          className="text-left group cursor-pointer max-w-full"
                        >
                          <div className="text-xs font-semibold text-brand-primary group-hover:underline truncate">
                            {row.employeeName}
                          </div>
                          <div className="text-[10px] text-content-muted truncate">
                            {formatRoleShort(row.employeeRole)}
                          </div>
                        </button>
                      </td>

                      {/* New Leads */}
                      <td className="px-3 py-2 text-center">
                        <button
                          type="button"
                          data-testid={`mm-workload-${row.employeeId}-NEW`}
                          onClick={() => openWorkloadDetails({ employeeId: row.employeeId, type: 'NEW' })}
                          className={`inline-flex items-center justify-center min-w-[34px] h-7 px-2 rounded-md border text-xs font-bold tabular-nums cursor-pointer transition-colors ${
                            row.newLeadsCount > 0
                              ? 'bg-blue-50 text-brand-primary border-blue-200 hover:bg-blue-100'
                              : 'bg-slate-50 text-content-muted border-edge hover:bg-slate-100'
                          }`}
                        >
                          {row.newLeadsCount.toLocaleString('en-IN')}
                        </button>
                      </td>

                      {/* Pending */}
                      <td className="px-3 py-2 text-center">
                        {row.isUnassigned ? (
                          <span className="text-xs text-slate-300">—</span>
                        ) : (
                          <button
                            type="button"
                            data-testid={`mm-workload-${row.employeeId}-PENDING`}
                            onClick={() => openWorkloadDetails({ employeeId: row.employeeId, type: 'PENDING' })}
                            className={`inline-flex items-center justify-center min-w-[34px] h-7 px-2 rounded-md border text-xs font-bold tabular-nums cursor-pointer transition-colors ${
                              row.pendingCount > 0
                                ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                                : 'bg-slate-50 text-content-muted border-edge hover:bg-slate-100'
                            }`}
                          >
                            {row.pendingCount.toLocaleString('en-IN')}
                          </button>
                        )}
                      </td>

                      {/* Today's */}
                      <td className="px-3 py-2 text-center">
                        {row.isUnassigned ? (
                          <span className="text-xs text-slate-300">—</span>
                        ) : (
                          <button
                            type="button"
                            data-testid={`mm-workload-${row.employeeId}-TODAY`}
                            onClick={() => openWorkloadDetails({ employeeId: row.employeeId, type: 'TODAY' })}
                            className={`inline-flex items-center justify-center min-w-[34px] h-7 px-2 rounded-md border text-xs font-bold tabular-nums cursor-pointer transition-colors ${
                              row.todayCount > 0
                                ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                                : 'bg-slate-50 text-content-muted border-edge hover:bg-slate-100'
                            }`}
                          >
                            {row.todayCount.toLocaleString('en-IN')}
                          </button>
                        )}
                      </td>

                      {/* Future */}
                      <td className="px-3 py-2 text-center">
                        {row.isUnassigned ? (
                          <span className="text-xs text-slate-300">—</span>
                        ) : (
                          <button
                            type="button"
                            data-testid={`mm-workload-${row.employeeId}-FUTURE`}
                            onClick={() => openWorkloadDetails({ employeeId: row.employeeId, type: 'FUTURE' })}
                            className={`inline-flex items-center justify-center min-w-[34px] h-7 px-2 rounded-md border text-xs font-bold tabular-nums cursor-pointer transition-colors ${
                              row.futureCount > 0
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                : 'bg-slate-50 text-content-muted border-edge hover:bg-slate-100'
                            }`}
                          >
                            {row.futureCount.toLocaleString('en-IN')}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot className="bg-slate-100 border-t-2 border-edge">
                <tr data-testid="mm-workload-totals-row">
                  <td className="sticky left-0 z-10 bg-slate-100 px-4 py-2.5 border-r border-edge font-extrabold text-content-primary uppercase tracking-wide text-[11px]">
                    Total
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <button
                      type="button"
                      data-testid="mm-workload-total-NEW"
                      onClick={() => openWorkloadDetails({ type: 'NEW' })}
                      className="inline-flex items-center gap-0.5 justify-center min-w-[38px] h-7 px-2.5 rounded-md text-xs font-extrabold tabular-nums bg-brand-primary text-white hover:opacity-95 cursor-pointer transition-opacity"
                    >
                      <span>{(workloadSummary?.totals.newLeads ?? 0).toLocaleString('en-IN')}</span>
                      <ChevronRight className="h-3 w-3" />
                    </button>
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <button
                      type="button"
                      data-testid="mm-workload-total-PENDING"
                      onClick={() => openWorkloadDetails({ type: 'PENDING' })}
                      className="inline-flex items-center gap-0.5 justify-center min-w-[38px] h-7 px-2.5 rounded-md text-xs font-extrabold tabular-nums bg-rose-600 text-white hover:opacity-95 cursor-pointer transition-opacity"
                    >
                      <span>{(workloadSummary?.totals.pending ?? 0).toLocaleString('en-IN')}</span>
                      <ChevronRight className="h-3 w-3" />
                    </button>
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <button
                      type="button"
                      data-testid="mm-workload-total-TODAY"
                      onClick={() => openWorkloadDetails({ type: 'TODAY' })}
                      className="inline-flex items-center gap-0.5 justify-center min-w-[38px] h-7 px-2.5 rounded-md text-xs font-extrabold tabular-nums bg-amber-600 text-white hover:opacity-95 cursor-pointer transition-opacity"
                    >
                      <span>{(workloadSummary?.totals.today ?? 0).toLocaleString('en-IN')}</span>
                      <ChevronRight className="h-3 w-3" />
                    </button>
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <button
                      type="button"
                      data-testid="mm-workload-total-FUTURE"
                      onClick={() => openWorkloadDetails({ type: 'FUTURE' })}
                      className="inline-flex items-center gap-0.5 justify-center min-w-[38px] h-7 px-2.5 rounded-md text-xs font-extrabold tabular-nums bg-emerald-600 text-white hover:opacity-95 cursor-pointer transition-opacity"
                    >
                      <span>{(workloadSummary?.totals.future ?? 0).toLocaleString('en-IN')}</span>
                      <ChevronRight className="h-3 w-3" />
                    </button>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>

      {/* Section G: Lead Qualification Matrix */}
      {isLoadingSections && !sections ? (
        <LoadingState message="Loading qualification matrix..." />
      ) : sectionsError ? (
        <ErrorState title="Unable to Load Qualification Matrix" message={sectionsError} onRetry={() => void fetchSections()} />
      ) : (
        <>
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
                        {PRIMARY_QUAL_PCTS.HOT.has(pct) ? (
                          renderQualCell('HOT', pct, qual?.matrix.HOT[pct] || 0, 'bg-orange-50 border-orange-300 text-red-900 hover:bg-orange-100')
                        ) : (
                          <span className="text-slate-300 select-none">—</span>
                        )}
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
                        {PRIMARY_QUAL_PCTS.WARM.has(pct) ? (
                          renderQualCell('WARM', pct, qual?.matrix.WARM[pct] || 0, 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100')
                        ) : (
                          <span className="text-slate-300 select-none">—</span>
                        )}
                      </td>
                    ))}
                    <td className="px-2 py-3 text-center text-slate-300">—</td>
                  </tr>

                  <tr>
                    <td className="sticky left-0 z-10 bg-[#f4f9ff] border-l-4 border-l-sky-500 px-4 py-3 border-r border-edge">
                      <div className="font-bold text-sky-950">Cold Leads</div>
                      <div className="text-[10px] text-sky-800">New Lead · Connected &amp; Discussed</div>
                    </td>
                    {QUAL_PERCENTAGES.map((pct) => (
                      <td key={`cold-${pct}`} className="px-2 py-3 text-center border-r border-edge-subtle">
                        {PRIMARY_QUAL_PCTS.COLD.has(pct) ? (
                          renderQualCell('COLD', pct, qual?.matrix.COLD[pct] || 0, 'bg-sky-50 border-sky-300 text-sky-900 hover:bg-sky-100')
                        ) : (
                          <span className="text-slate-300 select-none">—</span>
                        )}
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
          void fetchWorkloadSummary();
        }}
      />
    </div>
  );
};
