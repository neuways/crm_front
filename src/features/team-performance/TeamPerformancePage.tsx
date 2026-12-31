import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Search,
  RefreshCw,
  ArrowUpDown,
  ArrowRight,
  UserPlus,
  UserCheck,
  Filter,
  UserX,
  CheckCircle2,
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.js';
import { Card } from '../../components/ui/Card.js';
import { Button } from '../../components/ui/Button.js';
import { BackButton } from '../../components/ui/BackButton.js';
import { StatusBadge } from '../../components/ui/StatusBadge.js';
import { LoadingState } from '../../components/ui/LoadingState.js';
import { ErrorState } from '../../components/ui/ErrorState.js';
import { EmptyState } from '../../components/ui/EmptyState.js';
import { teamPerformanceService } from '../../services/team-performance.service.js';
import { AssignAgentModal } from '../manager/components/AssignAgentModal.js';
import { RemoveTeamAgentModal } from '../manager/components/RemoveTeamAgentModal.js';
import type { TeamMemberPerformance } from '../../types/enquiry.types.js';
import type {
  PerformancePeriodPreset,
  TeamPerformanceEmployeeRow,
  TeamPerformanceListResponse,
} from '../../types/team-performance.types.js';
import { PerformancePeriodBar } from './components/PerformancePeriodBar.js';
import { subscribeToFollowUpSyncEvents } from '../sales-dashboard/hooks/useLeadQualificationOverview.js';

const REQUIRED_NUMERIC_API_FIELDS: ReadonlyArray<{
  key: keyof TeamPerformanceEmployeeRow;
  label: string;
}> = [
  { key: 'totalCurrentlyAssignedLeads', label: 'Total Assigned' },
  { key: 'newLeads', label: 'New Leads' },
  { key: 'pendingFollowUps', label: 'Pending' },
  { key: 'todaysFollowUps', label: "Today's" },
  { key: 'futureFollowUps', label: 'Future' },
  { key: 'connected', label: 'Connected & Discussed' },
  { key: 'detailsShared', label: 'Details Shared' },
  { key: 'meetingPlanned', label: 'Meeting Planned' },
  { key: 'siteVisitPlanned', label: 'Site Visit Planned' },
  { key: 'meetingDone', label: 'Meeting Done' },
  { key: 'siteVisitDone', label: 'Site Visit Done' },
  { key: 'negotiation', label: 'Negotiation' },
  { key: 'dealDoneCurrent', label: 'Deal Done' },
  { key: 'rejected', label: 'Rejected' },
];

function readFiniteCount(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function toTeamMemberPerformance(row: TeamPerformanceEmployeeRow): TeamMemberPerformance {
  return {
    id: row.employeeId,
    name: row.name,
    email: row.email,
    role: row.role,
    isActive: row.isActive,
    isTeamActive: row.isActive,
    managerId: row.reportingTeamLeaderId || row.reportingManagerId || null,
    managerName: row.reportingTeamLeaderName || row.reportingManagerName || null,
    activeLeadsCount: row.totalCurrentlyAssignedLeads,
    stageWorkload: {
      followUp: row.followUpLeads,
      meetingPlan: readFiniteCount(row.meetingPlanned) ?? row.meetingScheduled,
      siteVisitPlan: readFiniteCount(row.siteVisitPlanned) ?? row.siteVisitScheduled,
    },
    pendingFollowUpsCount: row.pendingFollowUps,
    futureFollowUpsCount: readFiniteCount(row.futureFollowUps) ?? 0,
    completedDealsCount: readFiniteCount(row.dealDoneCurrent) ?? row.dealDone,
    rejectedCount: readFiniteCount(row.rejected) ?? 0,
    dealLostCount: row.dealLost,
  };
}

function resolveRoleBasePath(role?: string): string {
  if (role === 'ADMIN') return '/admin/team-performance';
  if (role === 'MANAGER') return '/manager/team-performance';
  if (role === 'TEAM_LEADER') return '/team-leader/team-performance';
  return '/sales/my-performance';
}

export const TeamPerformancePage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const basePath = resolveRoleBasePath(user?.role);
  const isAdminManualRefreshOnly = user?.role === 'ADMIN';
  const supervisorRole: 'MANAGER' | 'TEAM_LEADER' | null =
    user?.role === 'MANAGER' || user?.role === 'TEAM_LEADER' ? user.role : null;
  const isTeamLeader = supervisorRole === 'TEAM_LEADER';

  const period = (searchParams.get('period') as PerformancePeriodPreset) || 'month';
  const startDate = searchParams.get('startDate') || '';
  const endDate = searchParams.get('endDate') || '';
  const roleFilter = searchParams.get('role') || 'ALL';
  const employeeFilter = searchParams.get('employeeId') || 'ALL';
  const search = searchParams.get('search') || '';
  const sortBy = searchParams.get('sortBy') || 'totalCurrentlyAssignedLeads';
  const sortOrder = (searchParams.get('sortOrder') as 'asc' | 'desc') || 'desc';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const limit = Math.max(10, Number(searchParams.get('limit')) || 20);

  const [searchInput, setSearchInput] = useState(search);
  const [data, setData] = useState<TeamPerformanceListResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [isAssignAgentModalOpen, setIsAssignAgentModalOpen] = useState(false);
  const [targetAgentForRemoval, setTargetAgentForRemoval] = useState<TeamMemberPerformance | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const reqIdRef = useRef(0);
  const dataRef = useRef<TeamPerformanceListResponse | null>(null);
  const manualRefreshInFlightRef = useRef(false);
  const tableScrollRef = useRef<HTMLDivElement | null>(null);

  const teamMemberOptions = useMemo(
    () => (data?.employees || []).map(toTeamMemberPerformance),
    [data]
  );

  const canRemoveMemberRow = (row: TeamPerformanceEmployeeRow): boolean => {
    if (!supervisorRole || !row.isActive) return false;
    if (supervisorRole === 'TEAM_LEADER') return row.role === 'SALES';
    return row.role === 'SALES' || row.role === 'TEAM_LEADER';
  };

  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  useEffect(() => {
    if (searchInput === search) return;
    const timer = window.setTimeout(() => {
      updateParams({ search: searchInput, page: '1' });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput, search]);

  const updateParams = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams);
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === '' || v === 'ALL') next.delete(k);
        else next.set(k, v);
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const fetchList = useCallback(async (options?: { manual?: boolean; background?: boolean }) => {
    const isManual = Boolean(options?.manual);
    if (isManual && manualRefreshInFlightRef.current) {
      return;
    }

    const hasExistingData = dataRef.current !== null;
    const savedScroll =
      hasExistingData && isManual
        ? {
            left: tableScrollRef.current?.scrollLeft ?? 0,
            top: tableScrollRef.current?.scrollTop ?? 0,
            winX: typeof window !== 'undefined' ? window.scrollX : 0,
            winY: typeof window !== 'undefined' ? window.scrollY : 0,
          }
        : null;

    if (isManual) {
      manualRefreshInFlightRef.current = true;
    }

    const reqId = ++reqIdRef.current;
    if (hasExistingData) {
      setIsRefreshing(true);
      setRefreshError(null);
    } else {
      setIsLoading(true);
      setError(null);
    }

    try {
      const res = await teamPerformanceService.listEmployees({
        period,
        startDate: period === 'custom' ? startDate : undefined,
        endDate: period === 'custom' ? endDate : undefined,
        role: roleFilter !== 'ALL' ? roleFilter : undefined,
        employeeId: employeeFilter !== 'ALL' ? employeeFilter : undefined,
        search: search.trim() || undefined,
        sortBy,
        sortOrder,
        page,
        limit,
      });
      if (reqId !== reqIdRef.current) return;
      if (res.success && res.data) {
        dataRef.current = res.data;
        setData(res.data);
        setError(null);
        setRefreshError(null);
        if (savedScroll && typeof window !== 'undefined') {
          window.requestAnimationFrame(() => {
            if (tableScrollRef.current) {
              tableScrollRef.current.scrollLeft = savedScroll.left;
              tableScrollRef.current.scrollTop = savedScroll.top;
            }
            window.scrollTo(savedScroll.winX, savedScroll.winY);
          });
        }
      } else {
        const msg = res.message || 'Failed to load team performance metrics.';
        if (hasExistingData) {
          setRefreshError(msg);
        } else {
          setError(msg);
        }
      }
    } catch (err) {
      if (reqId !== reqIdRef.current) return;
      const msg =
        err instanceof Error ? err.message : 'Unexpected error loading team performance.';
      if (hasExistingData) {
        setRefreshError(msg);
      } else {
        setError(msg);
      }
    } finally {
      if (isManual) {
        manualRefreshInFlightRef.current = false;
      }
      if (reqId === reqIdRef.current) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [period, startDate, endDate, roleFilter, employeeFilter, search, sortBy, sortOrder, page, limit]);

  useEffect(() => {
    void fetchList();
  }, [fetchList]);

  // Admin Team Performance is strictly MANUAL REFRESH ONLY:
  // No 30s polling, focus, visibilitychange, reconnect, or follow-up sync auto-refetches.
  // Manager & Team Leader keep existing live sync behavior untouched.
  useEffect(() => {
    if (isAdminManualRefreshOnly) return;
    return subscribeToFollowUpSyncEvents(() => {
      void fetchList({ background: true });
    });
  }, [fetchList, isAdminManualRefreshOnly]);

  const handleSort = (column: keyof TeamPerformanceEmployeeRow) => {
    const nextOrder: 'asc' | 'desc' =
      sortBy === column && sortOrder === 'desc' ? 'asc' : 'desc';
    updateParams({ sortBy: column, sortOrder: nextOrder, page: '1' });
  };

  const openEmployeeDetails = (
    empId: string,
    drilldown?: { metricType: string; metricLabel: string }
  ) => {
    const passthrough = new URLSearchParams();
    passthrough.set('period', period);
    if (startDate) passthrough.set('startDate', startDate);
    if (endDate) passthrough.set('endDate', endDate);
    if (drilldown) {
      passthrough.set('metricType', drilldown.metricType);
      passthrough.set('metricLabel', drilldown.metricLabel);
      passthrough.set('drillPage', '1');
    }
    const listQuery = searchParams.toString();
    if (listQuery) passthrough.set('listQuery', listQuery);
    navigate(`${basePath}/${empId}?${passthrough.toString()}`);
  };

  const formatLastActivityIst = (iso: string | null): string => {
    if (!iso) return 'No activity';
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return '—';
    try {
      return dt.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
    } catch {
      return dt.toLocaleDateString('en-IN');
    }
  };

  const missingBackendColumns = useMemo(() => {
    const employees = data?.employees || [];
    if (employees.length === 0) return [] as string[];
    const missing = new Set<string>();
    for (const row of employees) {
      for (const field of REQUIRED_NUMERIC_API_FIELDS) {
        if (readFiniteCount(row[field.key]) === null) {
          missing.add(field.label);
        }
      }
    }
    return Array.from(missing);
  }, [data]);

  const renderClickableCount = (
    empId: string,
    empName: string,
    count: number | null,
    metricType: string,
    label: string,
    colorCls: string,
    hoverBgCls: string
  ) => {
    if (count === null) {
      return (
        <span
          title={`${label} unavailable — backend response is missing this metric`}
          aria-label={`${label} unavailable for ${empName}`}
          data-testid={`tp-missing-${empId}-${metricType.toLowerCase()}`}
          className="inline-flex items-center justify-center min-w-[2rem] px-1.5 py-0.5 rounded text-amber-700 bg-amber-50/70 font-semibold cursor-help"
        >
          —
        </span>
      );
    }
    return (
      <button
        type="button"
        onClick={() => openEmployeeDetails(empId, { metricType, metricLabel: label })}
        title={`View ${empName}'s ${label} (${count})`}
        aria-label={`View ${label} for ${empName}: ${count}`}
        data-testid={`tp-cell-${empId}-${metricType.toLowerCase()}`}
        className={`inline-flex items-center justify-center min-w-[2rem] px-1.5 py-0.5 rounded tabular-nums transition-colors cursor-pointer hover:underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/40 ${colorCls} ${hoverBgCls}`}
      >
        {count}
      </button>
    );
  };

  return (
    <div className="p-3 sm:p-6 max-w-[1440px] mx-auto space-y-5 w-full min-w-0 overflow-x-hidden">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <BackButton className="mb-1" />
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-brand-primary/10 text-brand-primary shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <h1 className="text-lg sm:text-xl font-extrabold text-content-primary truncate">
              Team Performance & Assignment Attribution
            </h1>
          </div>
          <p className="text-xs text-content-muted">
            Hierarchy-scoped ownership, assigner breakdown, activity updates, and stage conversions.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
          <Button
            size="sm"
            variant="outline"
            data-testid="tp-refresh-btn"
            disabled={isRefreshing || (isLoading && !data)}
            onClick={() => void fetchList({ manual: true })}
            icon={<RefreshCw className={`w-3.5 h-3.5 ${isRefreshing || isLoading ? 'animate-spin' : ''}`} />}
            className="min-h-[38px] justify-center"
          >
            Refresh
          </Button>
          {supervisorRole && (
            <>
              <Button
                size="sm"
                variant="outline"
                icon={<UserPlus className="w-3.5 h-3.5 text-brand-primary" />}
                onClick={() => setIsAssignAgentModalOpen(true)}
                className="min-h-[38px] justify-center border-blue-200 text-brand-primary hover:bg-blue-50"
              >
                Assign Sales Agent
              </Button>
              <Button
                size="sm"
                variant="outline"
                icon={<UserCheck className="w-3.5 h-3.5 text-emerald-600" />}
                onClick={() =>
                  navigate(isTeamLeader ? '/team-leader/leads?tab=unassigned' : '/manager/leads?tab=unassigned')
                }
                className="min-h-[38px] justify-center border-emerald-200 text-emerald-700 hover:bg-emerald-50"
              >
                Assign Leads
              </Button>
              <Button
                size="sm"
                variant="primary"
                icon={<Filter className="w-3.5 h-3.5" />}
                onClick={() =>
                  navigate(isTeamLeader ? '/team-leader/leads' : '/manager/leads')
                }
                className="min-h-[38px] justify-center"
              >
                View Team Leads
              </Button>
            </>
          )}
        </div>
      </div>

      {actionNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{actionNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Filters & Date Range Bar */}
      <Card className="p-4 space-y-3.5">
        <PerformancePeriodBar
          period={period}
          startDate={startDate}
          endDate={endDate}
          metadata={data?.period}
          onChangePeriod={(preset) => updateParams({ period: preset, page: '1' })}
          onChangeCustomDates={(s, e) =>
            updateParams({ period: 'custom', startDate: s, endDate: e, page: '1' })
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-edge-subtle">
          <div className="relative min-w-0">
            <Search className="w-3.5 h-3.5 text-content-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name, email, EMP ID..."
              className="w-full min-h-[38px] pl-8 pr-3 py-1.5 text-xs rounded-lg border border-edge bg-surface-card text-content-primary placeholder:text-content-subtle focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
            />
          </div>

          <select
            value={roleFilter}
            onChange={(e) => updateParams({ role: e.target.value, page: '1' })}
            aria-label="Filter by employee role"
            className="min-h-[38px] px-2.5 py-1.5 text-xs rounded-lg border border-edge bg-surface-card text-content-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
          >
            <option value="ALL">All Authorized Roles</option>
            {(data?.filterOptions.roles || []).map((r) => (
              <option key={r} value={r}>
                {r.replace(/_/g, ' ')}
              </option>
            ))}
          </select>

          <select
            value={employeeFilter}
            onChange={(e) => updateParams({ employeeId: e.target.value, page: '1' })}
            aria-label="Filter by specific employee"
            className="min-h-[38px] px-2.5 py-1.5 text-xs rounded-lg border border-edge bg-surface-card text-content-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
          >
            <option value="ALL">All Authorized Employees</option>
            {(data?.filterOptions.employees || []).map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.name} ({emp.role.replace(/_/g, ' ')})
              </option>
            ))}
          </select>

          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setSearchInput('');
              setSearchParams(new URLSearchParams({ period: 'month' }), { replace: true });
            }}
            className="min-h-[38px]"
          >
            Reset Filters
          </Button>
        </div>
      </Card>

      {missingBackendColumns.length > 0 && (
        <div
          data-testid="tp-missing-fields-warning"
          role="alert"
          className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-bold">
              Incomplete backend metrics detected (missing values are shown as &ldquo;&mdash;&rdquo;, not zero)
            </p>
            <p className="text-amber-900/90">
              Missing API columns: <span className="font-semibold">{missingBackendColumns.join(', ')}</span>.
              Rebuild and restart the backend server so all live employee counts are returned.
            </p>
          </div>
        </div>
      )}

      {refreshError && data && (
        <div
          data-testid="tp-refresh-error-banner"
          role="alert"
          className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 font-medium min-w-0">
            <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
            <span>Refresh failed (showing last loaded data): {refreshError}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              size="sm"
              variant="outline"
              disabled={isRefreshing}
              onClick={() => void fetchList({ manual: true })}
              className="min-h-[32px]"
            >
              Retry
            </Button>
            <button
              type="button"
              onClick={() => setRefreshError(null)}
              className="text-xs font-semibold text-red-800 hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Content (appears immediately below filters — 8 summary cards & formula line removed) */}
      <Card className="overflow-hidden">
        {isLoading && !data ? (
          <LoadingState message="Computing hierarchy performance metrics..." rows={6} />
        ) : error && !data ? (
          <div className="p-4">
            <ErrorState message={error} onRetry={() => void fetchList()} />
          </div>
        ) : !data || data.employees.length === 0 ? (
          <EmptyState
            title="No team performance records found"
            description="No authorized employees match the active search or role filter."
          />
        ) : (
          <>
            {/* Desktop 22-Column Grouped Table with Sticky Headers & Sticky Employee Name */}
            <div
              ref={tableScrollRef}
              className="hidden lg:block overflow-x-auto max-h-[72vh] overflow-y-auto custom-scrollbar"
            >
              <table
                data-testid="team-performance-table"
                className="w-full text-left border-collapse text-xs min-w-[2180px]"
              >
                <thead className="sticky top-0 z-20 bg-surface-subtle shadow-[0_1px_0_rgba(15,23,42,0.08)]">
                  {/* Grouped Section Headers */}
                  <tr className="border-b border-edge text-[10px] font-extrabold uppercase tracking-wider text-content-primary">
                    <th
                      colSpan={5}
                      className="sticky left-0 z-30 bg-slate-100 py-2 px-3 text-left border-r border-edge"
                    >
                      Employee Information
                    </th>
                    <th
                      colSpan={5}
                      className="bg-blue-50/80 py-2 px-3 text-center text-blue-900 border-r border-edge"
                    >
                      Lead &amp; Workload
                    </th>
                    <th
                      colSpan={9}
                      className="bg-slate-50 py-2 px-3 text-center text-content-primary border-r border-edge"
                    >
                      Current Sales Pipeline
                    </th>
                    <th
                      colSpan={3}
                      className="bg-emerald-50/60 py-2 px-3 text-center text-emerald-950"
                    >
                      Performance
                    </th>
                  </tr>

                  {/* Exact 22 Individual Column Headers */}
                  <tr className="bg-surface-subtle border-b border-edge text-content-muted font-bold uppercase text-[10px] tracking-wider">
                    {(
                      [
                        { key: 'name', label: 'Employee Name', sticky: true, align: 'text-left' },
                        { key: 'employeeCode', label: 'Employee ID', align: 'text-left' },
                        { key: 'role', label: 'Role', align: 'text-left' },
                        { key: 'reportingManagerName', label: 'Reporting Manager', align: 'text-left' },
                        { key: 'reportingTeamLeaderName', label: 'Reporting TL', align: 'text-left', sep: true },
                        { key: 'totalCurrentlyAssignedLeads', label: 'Total Assigned', align: 'text-center' },
                        { key: 'newLeads', label: 'New Leads', align: 'text-center' },
                        { key: 'pendingFollowUps', label: 'Pending', align: 'text-center' },
                        { key: 'todaysFollowUps', label: "Today's", align: 'text-center' },
                        { key: 'futureFollowUps', label: 'Future', align: 'text-center', sep: true },
                        { key: 'connected', label: 'Connected & Discussed', align: 'text-center' },
                        { key: 'detailsShared', label: 'Details Shared', align: 'text-center' },
                        { key: 'meetingPlanned', label: 'Meeting Planned', align: 'text-center' },
                        { key: 'siteVisitPlanned', label: 'Site Visit Planned', align: 'text-center' },
                        { key: 'meetingDone', label: 'Meeting Done', align: 'text-center' },
                        { key: 'siteVisitDone', label: 'Site Visit Done', align: 'text-center' },
                        { key: 'negotiation', label: 'Negotiation', align: 'text-center' },
                        { key: 'dealDoneCurrent', label: 'Deal Done', align: 'text-center' },
                        { key: 'rejected', label: 'Rejected', align: 'text-center', sep: true },
                        { key: 'conversionRate', label: 'Conversion Rate', align: 'text-center' },
                        { key: 'lastActivityAt', label: 'Last Activity', align: 'text-left' },
                      ] as Array<{
                        key: keyof TeamPerformanceEmployeeRow;
                        label: string;
                        sticky?: boolean;
                        align: string;
                        sep?: boolean;
                      }>
                    ).map((col) => (
                      <th
                        key={col.key}
                        className={`py-2.5 px-2.5 whitespace-nowrap ${col.align} ${
                          col.sticky
                            ? 'sticky left-0 z-30 bg-surface-subtle shadow-[4px_0_8px_-4px_rgba(15,23,42,0.08)] min-w-[180px]'
                            : ''
                        } ${col.sep ? 'border-r border-edge' : ''}`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSort(col.key)}
                          className="inline-flex items-center gap-1 hover:text-content-primary cursor-pointer"
                        >
                          <span>{col.label}</span>
                          <ArrowUpDown className="w-3 h-3 opacity-60 shrink-0" />
                        </button>
                      </th>
                    ))}
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">View Details</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-edge-subtle">
                  {data.employees.map((row) => {
                    const totalAssignedCount = readFiniteCount(row.totalCurrentlyAssignedLeads);
                    const newLeadsCount = readFiniteCount(row.newLeads);
                    const pendingCount = readFiniteCount(row.pendingFollowUps);
                    const todaysCount = readFiniteCount(row.todaysFollowUps);
                    const futureCount = readFiniteCount(row.futureFollowUps);
                    const connectedCount = readFiniteCount(row.connected);
                    const detailsSharedCount = readFiniteCount(row.detailsShared);
                    const meetingPlannedCount = readFiniteCount(row.meetingPlanned);
                    const siteVisitPlannedCount = readFiniteCount(row.siteVisitPlanned);
                    const meetingDoneCount = readFiniteCount(row.meetingDone);
                    const siteVisitDoneCount = readFiniteCount(row.siteVisitDone);
                    const negotiationCount = readFiniteCount(row.negotiation);
                    const dealDoneCount = readFiniteCount(row.dealDoneCurrent);
                    const rejectedCount = readFiniteCount(row.rejected);

                    return (
                      <tr
                        key={row.employeeId}
                        data-testid={`tp-row-${row.employeeId}`}
                        className="group hover:bg-surface-table-hover transition-colors"
                      >
                        {/* 01. Sticky Employee Name */}
                        <td className="sticky left-0 z-10 bg-surface-card group-hover:bg-surface-table-hover py-2.5 px-3 font-bold text-content-primary whitespace-nowrap shadow-[4px_0_8px_-4px_rgba(15,23,42,0.08)]">
                          <button
                            type="button"
                            onClick={() => openEmployeeDetails(row.employeeId)}
                            className="text-brand-primary hover:underline text-left cursor-pointer"
                          >
                            {row.name}
                          </button>
                          <span className="block text-[10px] font-normal text-content-muted font-mono">
                            {row.email}
                          </span>
                        </td>
                        {/* 02. Employee ID */}
                        <td className="py-2.5 px-2.5 font-mono text-[11px] text-content-secondary whitespace-nowrap">
                          {row.employeeCode}
                        </td>
                        {/* 03. Role */}
                        <td className="py-2.5 px-2.5 whitespace-nowrap">
                          <StatusBadge
                            label={row.role.replace(/_/g, ' ')}
                            variant={
                              row.role === 'MANAGER'
                                ? 'info'
                                : row.role === 'TEAM_LEADER'
                                ? 'warning'
                                : 'primary'
                            }
                          />
                        </td>
                        {/* 04. Reporting Manager */}
                        <td className="py-2.5 px-2.5 text-content-secondary whitespace-nowrap">
                          {row.reportingManagerName || '—'}
                        </td>
                        {/* 05. Reporting TL */}
                        <td className="py-2.5 px-2.5 text-content-secondary whitespace-nowrap border-r border-edge">
                          {row.reportingTeamLeaderName || '—'}
                        </td>

                        {/* 06. Total Assigned */}
                        <td className="py-2.5 px-2 text-center">
                          {renderClickableCount(
                            row.employeeId, row.name, totalAssignedCount,
                            'TOTAL_CURRENTLY_ASSIGNED', 'Total Assigned',
                            'font-extrabold text-brand-primary', 'hover:bg-blue-50'
                          )}
                        </td>
                        {/* 07. New Leads */}
                        <td className="py-2.5 px-2 text-center">
                          {renderClickableCount(
                            row.employeeId, row.name, newLeadsCount,
                            'STAGE_NEW_LEAD', 'New Leads',
                            'font-bold text-blue-700', 'hover:bg-blue-50'
                          )}
                        </td>
                        {/* 08. Pending */}
                        <td className="py-2.5 px-2 text-center">
                          {renderClickableCount(
                            row.employeeId, row.name, pendingCount,
                            'CURRENTLY_PENDING_FOLLOWUPS', 'Pending Follow-ups',
                            'font-bold text-red-700', 'hover:bg-red-50'
                          )}
                        </td>
                        {/* 09. Today's */}
                        <td className="py-2.5 px-2 text-center">
                          {renderClickableCount(
                            row.employeeId, row.name, todaysCount,
                            'CURRENTLY_TODAYS_FOLLOWUPS', "Today's Follow-ups",
                            'font-bold text-blue-700', 'hover:bg-blue-50'
                          )}
                        </td>
                        {/* 10. Future */}
                        <td className="py-2.5 px-2 text-center border-r border-edge">
                          {renderClickableCount(
                            row.employeeId, row.name, futureCount,
                            'CURRENTLY_FUTURE_FOLLOWUPS', 'Future Follow-ups',
                            'font-bold text-purple-700', 'hover:bg-purple-50'
                          )}
                        </td>

                        {/* 11. Connected & Discussed */}
                        <td className="py-2.5 px-2 text-center">
                          {renderClickableCount(
                            row.employeeId, row.name, connectedCount,
                            'STAGE_CONNECTED', 'Connected & Discussed',
                            'font-semibold text-content-primary', 'hover:bg-slate-100'
                          )}
                        </td>
                        {/* 12. Details Shared */}
                        <td className="py-2.5 px-2 text-center">
                          {renderClickableCount(
                            row.employeeId, row.name, detailsSharedCount,
                            'STAGE_DETAILS_SHARED', 'Details Shared',
                            'font-semibold text-content-primary', 'hover:bg-slate-100'
                          )}
                        </td>
                        {/* 13. Meeting Planned */}
                        <td className="py-2.5 px-2 text-center">
                          {renderClickableCount(
                            row.employeeId, row.name, meetingPlannedCount,
                            'STAGE_MEETING_PLAN', 'Meeting Planned',
                            'font-semibold text-blue-700', 'hover:bg-blue-50'
                          )}
                        </td>
                        {/* 14. Site Visit Planned */}
                        <td className="py-2.5 px-2 text-center">
                          {renderClickableCount(
                            row.employeeId, row.name, siteVisitPlannedCount,
                            'STAGE_SITE_VISIT_PLAN', 'Site Visit Planned',
                            'font-semibold text-blue-700', 'hover:bg-blue-50'
                          )}
                        </td>
                        {/* 15. Meeting Done */}
                        <td className="py-2.5 px-2 text-center">
                          {renderClickableCount(
                            row.employeeId, row.name, meetingDoneCount,
                            'STAGE_MEETING_DONE', 'Meeting Done',
                            'font-semibold text-content-primary', 'hover:bg-slate-100'
                          )}
                        </td>
                        {/* 16. Site Visit Done */}
                        <td className="py-2.5 px-2 text-center">
                          {renderClickableCount(
                            row.employeeId, row.name, siteVisitDoneCount,
                            'STAGE_SITE_VISIT_COMPLETED', 'Site Visit Done',
                            'font-semibold text-content-primary', 'hover:bg-slate-100'
                          )}
                        </td>
                        {/* 17. Negotiation */}
                        <td className="py-2.5 px-2 text-center">
                          {renderClickableCount(
                            row.employeeId, row.name, negotiationCount,
                            'STAGE_NEGOTIATION', 'Negotiation',
                            'font-semibold text-content-primary', 'hover:bg-slate-100'
                          )}
                        </td>
                        {/* 18. Deal Done */}
                        <td className="py-2.5 px-2 text-center">
                          {renderClickableCount(
                            row.employeeId, row.name, dealDoneCount,
                            'STAGE_DEAL_DONE', 'Deal Done',
                            'font-bold text-emerald-700', 'hover:bg-emerald-50'
                          )}
                        </td>
                        {/* 19. Rejected (Parent Category — all 5 reasons + legacy in RED) */}
                        <td className="py-2.5 px-2 text-center border-r border-edge">
                          {renderClickableCount(
                            row.employeeId, row.name, rejectedCount,
                            'STAGE_REJECTED', 'Rejected (All Reasons)',
                            'font-bold text-red-700', 'hover:bg-red-50'
                          )}
                        </td>

                        {/* 20. Conversion Rate */}
                        <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                          <span className="font-bold text-content-primary block tabular-nums">
                            {row.conversionRate}%
                          </span>
                          <span className="text-[10px] text-content-muted tabular-nums">
                            {row.conversionNumerator}/{row.conversionDenominator}
                          </span>
                        </td>
                        {/* 21. Last Activity */}
                        <td className="py-2.5 px-2.5 text-[11px] text-content-secondary whitespace-nowrap">
                          {formatLastActivityIst(row.lastActivityAt)}
                        </td>
                        {/* 22. View Details */}
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {canRemoveMemberRow(row) && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setTargetAgentForRemoval(toTeamMemberPerformance(row))}
                                className="text-xs text-red-700 hover:bg-red-50 border-red-200"
                                title={`Remove ${row.name} from team`}
                              >
                                <UserX className="w-3 h-3 mr-1" />
                                Remove
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openEmployeeDetails(row.employeeId)}
                              className="text-xs"
                            >
                              View Details
                              <ArrowRight className="w-3 h-3 ml-1" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet Cards (aligned to new Lead & Workload + Current Sales Pipeline metrics) */}
            <div className="lg:hidden divide-y divide-edge-subtle">
              {data.employees.map((row) => (
                <div key={`mob-${row.employeeId}`} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => openEmployeeDetails(row.employeeId)}
                        className="font-bold text-sm text-brand-primary hover:underline text-left block truncate cursor-pointer"
                      >
                        {row.name}
                      </button>
                      <span className="text-[11px] text-content-muted font-mono block truncate">
                        {row.employeeCode} • {row.email}
                      </span>
                      {(row.reportingManagerName || row.reportingTeamLeaderName) && (
                        <span className="text-[11px] text-content-secondary block mt-0.5">
                          {row.reportingManagerName ? `Mgr: ${row.reportingManagerName}` : ''}
                          {row.reportingManagerName && row.reportingTeamLeaderName ? ' • ' : ''}
                          {row.reportingTeamLeaderName ? `TL: ${row.reportingTeamLeaderName}` : ''}
                        </span>
                      )}
                    </div>
                    <StatusBadge
                      label={row.role.replace(/_/g, ' ')}
                      variant={
                        row.role === 'MANAGER'
                          ? 'info'
                          : row.role === 'TEAM_LEADER'
                          ? 'warning'
                          : 'primary'
                      }
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs bg-surface-subtle/40 p-2.5 rounded-xl border border-edge-subtle">
                    <div>
                      <span className="text-[10px] text-content-muted block">Total Assigned</span>
                      {renderClickableCount(row.employeeId, row.name, readFiniteCount(row.totalCurrentlyAssignedLeads), 'TOTAL_CURRENTLY_ASSIGNED', 'Total Assigned', 'font-extrabold text-brand-primary', 'hover:bg-blue-50')}
                    </div>
                    <div>
                      <span className="text-[10px] text-content-muted block">New Leads</span>
                      {renderClickableCount(row.employeeId, row.name, readFiniteCount(row.newLeads), 'STAGE_NEW_LEAD', 'New Leads', 'font-bold text-blue-700', 'hover:bg-blue-50')}
                    </div>
                    <div>
                      <span className="text-[10px] text-content-muted block">Pending</span>
                      {renderClickableCount(row.employeeId, row.name, readFiniteCount(row.pendingFollowUps), 'CURRENTLY_PENDING_FOLLOWUPS', 'Pending Follow-ups', 'font-bold text-red-700', 'hover:bg-red-50')}
                    </div>
                    <div>
                      <span className="text-[10px] text-content-muted block">Today's</span>
                      {renderClickableCount(row.employeeId, row.name, readFiniteCount(row.todaysFollowUps), 'CURRENTLY_TODAYS_FOLLOWUPS', "Today's Follow-ups", 'font-bold text-blue-700', 'hover:bg-blue-50')}
                    </div>
                    <div>
                      <span className="text-[10px] text-content-muted block">Future</span>
                      {renderClickableCount(row.employeeId, row.name, readFiniteCount(row.futureFollowUps), 'CURRENTLY_FUTURE_FOLLOWUPS', 'Future Follow-ups', 'font-bold text-purple-700', 'hover:bg-purple-50')}
                    </div>
                    <div>
                      <span className="text-[10px] text-content-muted block">Deal Done</span>
                      {renderClickableCount(row.employeeId, row.name, readFiniteCount(row.dealDoneCurrent), 'STAGE_DEAL_DONE', 'Deal Done', 'font-bold text-emerald-700', 'hover:bg-emerald-50')}
                    </div>
                    <div>
                      <span className="text-[10px] text-content-muted block">Rejected</span>
                      {renderClickableCount(row.employeeId, row.name, readFiniteCount(row.rejected), 'STAGE_REJECTED', 'Rejected (All Reasons)', 'font-bold text-red-700', 'hover:bg-red-50')}
                    </div>
                    <div>
                      <span className="text-[10px] text-content-muted block">Conversion</span>
                      <span className="font-bold tabular-nums">{row.conversionRate}%</span>
                    </div>
                    <div className="col-span-1">
                      <span className="text-[10px] text-content-muted block">Last Activity</span>
                      <span className="text-[10px] font-medium text-content-secondary block truncate">
                        {formatLastActivityIst(row.lastActivityAt)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openEmployeeDetails(row.employeeId)}
                      className="w-full min-h-[40px] justify-center"
                    >
                      View Performance & Breakdown
                      <ArrowRight className="w-3.5 h-3.5 ml-1" />
                    </Button>
                    {canRemoveMemberRow(row) && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setTargetAgentForRemoval(toTeamMemberPerformance(row))}
                        className="w-full sm:w-auto min-h-[40px] justify-center text-red-700 border-red-200 hover:bg-red-50"
                      >
                        <UserX className="w-3.5 h-3.5 mr-1" />
                        Remove
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-4 border-t border-edge bg-surface-subtle/40">
              <span className="text-xs text-content-muted">
                Showing page {data.pagination.page} of {data.pagination.totalPages} (
                {data.pagination.total} employees)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={data.pagination.page <= 1}
                  onClick={() => updateParams({ page: String(page - 1) })}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={data.pagination.page >= data.pagination.totalPages}
                  onClick={() => updateParams({ page: String(page + 1) })}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      {supervisorRole && (
        <>
          <AssignAgentModal
            isOpen={isAssignAgentModalOpen}
            onClose={() => setIsAssignAgentModalOpen(false)}
            currentManagerId={user?.id}
            viewerRole={supervisorRole}
            onSuccess={() => {
              void fetchList();
            }}
          />
          <RemoveTeamAgentModal
            isOpen={Boolean(targetAgentForRemoval)}
            onClose={() => setTargetAgentForRemoval(null)}
            targetAgent={targetAgentForRemoval}
            teamMembers={teamMemberOptions}
            viewerRole={supervisorRole}
            onRemoved={(_, msg) => {
              setTargetAgentForRemoval(null);
              setActionNotice(msg);
              void fetchList();
            }}
          />
        </>
      )}
    </div>
  );
};
