import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Search,
  Download,
  RefreshCw,
  RotateCcw,
  Calendar,
  Eye,
  Users,
  CheckCircle2,
  AlertCircle,
  PhoneCall,
  MapPin,
  Briefcase,
  Award,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { Card } from '../../../components/ui/Card.js';
import { Button } from '../../../components/ui/Button.js';
import { LoadingState } from '../../../components/ui/LoadingState.js';
import { ErrorState } from '../../../components/ui/ErrorState.js';
import { EmptyState } from '../../../components/ui/EmptyState.js';
import { dailyWorkReportService } from '../../../services/daily-work-report.service.js';
import { useSmartNavigation } from '../../../context/NavigationHistoryContext.js';
import type {
  DailyWorkReportPreset,
  DailyWorkReportView,
  TeamReportsListResponse,
} from '../../../types/daily-work-report.types.js';
import { ReportStatusBadge } from './ReportStatusBadge.js';
import { EmployeeReportDetailsModal } from './EmployeeReportDetailsModal.js';
import {
  formatIstDateLabel,
  formatIstDateTimeLabel,
  formatRoleLabel,
  getTodayIstDateKey,
  subscribeToDailyWorkReportSync,
} from '../utils/reportFormatters.js';

export interface TeamReportsTabProps {
  initialEmployeeId?: string | null;
  initialDate?: string | null;
  refreshToken?: number;
}

const DATE_PRESETS: Array<{ value: DailyWorkReportPreset; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'week', label: 'This Week' },
  { value: 'last_week', label: 'Last Week' },
  { value: 'month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'custom', label: 'Custom Range' },
];

function buildPageNumbers(
  current: number,
  totalPages: number,
): Array<number | 'ellipsis-left' | 'ellipsis-right'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  const pages: Array<number | 'ellipsis-left' | 'ellipsis-right'> = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(totalPages - 1, current + 1);
  if (left > 2) pages.push('ellipsis-left');
  for (let p = left; p <= right; p += 1) pages.push(p);
  if (right < totalPages - 1) pages.push('ellipsis-right');
  pages.push(totalPages);
  return pages;
}

export const TeamReportsTab: React.FC<TeamReportsTabProps> = ({
  initialEmployeeId,
  initialDate,
  refreshToken = 0,
}) => {
  const todayIst = getTodayIstDateKey();
  const { getViewState, saveViewState } = useSmartNavigation();
  const dwrTeamStateKey = 'dwr-team-reports';
  const restored = getViewState<{
    preset?: DailyWorkReportPreset;
    startDate?: string;
    endDate?: string;
    searchInput?: string;
    roleFilter?: string;
    managerFilter?: string;
    teamLeaderFilter?: string;
    statusFilter?: string;
    page?: number;
  }>(dwrTeamStateKey);

  const [preset, setPreset] = useState<DailyWorkReportPreset>(() =>
    initialDate && initialDate !== todayIst ? 'custom' : restored?.preset || 'today',
  );
  const [startDate, setStartDate] = useState<string>(initialDate || restored?.startDate || todayIst);
  const [endDate, setEndDate] = useState<string>(initialDate || restored?.endDate || todayIst);
  const [searchInput, setSearchInput] = useState<string>(restored?.searchInput || '');
  const [debouncedSearch, setDebouncedSearch] = useState<string>((restored?.searchInput || '').trim());
  const [roleFilter, setRoleFilter] = useState<string>(restored?.roleFilter || 'ALL');
  const [managerFilter, setManagerFilter] = useState<string>(restored?.managerFilter || 'ALL');
  const [teamLeaderFilter, setTeamLeaderFilter] = useState<string>(restored?.teamLeaderFilter || 'ALL');
  const [statusFilter, setStatusFilter] = useState<string>(restored?.statusFilter || 'ALL');
  const [page, setPage] = useState<number>(() => Math.max(1, Number(restored?.page) || 1));

  useEffect(() => {
    saveViewState(dwrTeamStateKey, {
      preset,
      startDate,
      endDate,
      searchInput,
      roleFilter,
      managerFilter,
      teamLeaderFilter,
      statusFilter,
      page,
    });
  }, [
    saveViewState,
    dwrTeamStateKey,
    preset,
    startDate,
    endDate,
    searchInput,
    roleFilter,
    managerFilter,
    teamLeaderFilter,
    statusFilter,
    page,
  ]);

  const [data, setData] = useState<TeamReportsListResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const [modalTarget, setModalTarget] = useState<{
    employeeId: string;
    reportDate: string;
  } | null>(() =>
    initialEmployeeId
      ? { employeeId: initialEmployeeId, reportDate: initialDate || todayIst }
      : null,
  );

  const reqIdRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Sync deep-link notification params if they change
  useEffect(() => {
    if (initialEmployeeId) {
      setModalTarget({
        employeeId: initialEmployeeId,
        reportDate: initialDate || todayIst,
      });
    }
  }, [initialEmployeeId, initialDate, todayIst]);

  // Debounce search & reset page
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch((prev) => {
        if (prev !== searchInput.trim()) {
          setPage(1);
        }
        return searchInput.trim();
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadTeamReports = useCallback(async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const reqId = ++reqIdRef.current;

    setIsLoading(true);
    setError(null);

    try {
      const res = await dailyWorkReportService.getTeamReports(
        {
          preset,
          startDate: preset === 'custom' ? startDate : undefined,
          endDate: preset === 'custom' ? endDate : undefined,
          search: debouncedSearch || undefined,
          role: roleFilter !== 'ALL' ? roleFilter : undefined,
          managerId: managerFilter !== 'ALL' ? managerFilter : undefined,
          teamLeaderId: teamLeaderFilter !== 'ALL' ? teamLeaderFilter : undefined,
          status: statusFilter !== 'ALL' ? statusFilter : undefined,
          page,
          limit: 10,
        },
        controller.signal,
      );
      if (reqId !== reqIdRef.current) return;
      if (res.success && res.data) {
        setData(res.data);
      } else {
        setError(res.message || 'Unable to load Team Daily Work Reports.');
      }
    } catch (err) {
      if (reqId !== reqIdRef.current) return;
      if ((err as { name?: string })?.name === 'AbortError') return;
      setError(
        err instanceof Error ? err.message : 'Unable to load Team Daily Work Reports.',
      );
    } finally {
      if (reqId === reqIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [
    preset,
    startDate,
    endDate,
    debouncedSearch,
    roleFilter,
    managerFilter,
    teamLeaderFilter,
    statusFilter,
    page,
    refreshToken,
  ]);

  useEffect(() => {
    void loadTeamReports();
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [loadTeamReports]);

  useEffect(() => {
    return subscribeToDailyWorkReportSync(() => {
      void loadTeamReports();
    });
  }, [loadTeamReports]);

  const handleResetFilters = () => {
    setPreset('today');
    setStartDate(todayIst);
    setEndDate(todayIst);
    setSearchInput('');
    setDebouncedSearch('');
    setRoleFilter('ALL');
    setManagerFilter('ALL');
    setTeamLeaderFilter('ALL');
    setStatusFilter('ALL');
    setPage(1);
  };

  const handleExportExcel = async () => {
    setExportError(null);
    setIsExporting(true);
    try {
      await dailyWorkReportService.exportTeamExcel({
        preset,
        startDate: preset === 'custom' ? startDate : undefined,
        endDate: preset === 'custom' ? endDate : undefined,
        search: debouncedSearch || undefined,
        role: roleFilter !== 'ALL' ? roleFilter : undefined,
        managerId: managerFilter !== 'ALL' ? managerFilter : undefined,
        teamLeaderId: teamLeaderFilter !== 'ALL' ? teamLeaderFilter : undefined,
        status: statusFilter !== 'ALL' ? statusFilter : undefined,
      });
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Failed to export Excel report.');
    } finally {
      setIsExporting(false);
    }
  };

  const openRowDetails = (row: DailyWorkReportView) => {
    setModalTarget({ employeeId: row.employeeId, reportDate: row.reportDate });
  };

  const summary = data?.summary;
  const pagination = data?.pagination;
  const filterOptions = data?.filterOptions;
  const visiblePageNumbers =
    pagination && pagination.totalPages > 1
      ? buildPageNumbers(pagination.page, pagination.totalPages)
      : [];

  return (
    <div className="space-y-5">
      {/* Top Summary Cards (Complete Filtered Dataset) */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="p-4 rounded-xl bg-white border border-edge shadow-xs">
            <div className="flex items-center justify-between text-xs text-content-muted font-semibold">
              <span>Total Employees</span>
              <Users className="w-4 h-4 text-brand-primary" />
            </div>
            <div className="text-2xl font-extrabold text-content-primary mt-1.5" data-testid="summary-total-employees">
              {summary.totalEmployees}
            </div>
            {summary.isMultiDayRange && (
              <div className="text-[11px] text-content-muted mt-0.5">
                {summary.totalReportSlots} employee-day reports
              </div>
            )}
          </div>

          <div className="p-4 rounded-xl bg-white border border-edge shadow-xs">
            <div className="flex items-center justify-between text-xs text-content-muted font-semibold">
              <span>Reports Submitted</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-extrabold text-emerald-700 mt-1.5" data-testid="summary-reports-submitted">
              {summary.reportsSubmitted}
            </div>
            {summary.reportsDraft > 0 && (
              <div className="text-[11px] text-amber-700 mt-0.5">
                +{summary.reportsDraft} in draft
              </div>
            )}
          </div>

          <div className="p-4 rounded-xl bg-white border border-edge shadow-xs">
            <div className="flex items-center justify-between text-xs text-content-muted font-semibold">
              <span>Reports Pending</span>
              <AlertCircle className="w-4 h-4 text-red-600" />
            </div>
            <div className="text-2xl font-extrabold text-red-600 mt-1.5" data-testid="summary-reports-pending">
              {summary.reportsPending}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white border border-edge shadow-xs">
            <div className="flex items-center justify-between text-xs text-content-muted font-semibold">
              <span>Total Calls</span>
              <PhoneCall className="w-4 h-4 text-blue-600" />
            </div>
            <div className="text-2xl font-extrabold text-content-primary mt-1.5" data-testid="summary-total-calls">
              {summary.totalCalls}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white border border-edge shadow-xs">
            <div className="flex items-center justify-between text-xs text-content-muted font-semibold">
              <span>Calls Connected</span>
              <PhoneCall className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-extrabold text-emerald-700 mt-1.5" data-testid="summary-calls-connected">
              {summary.callsConnected}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white border border-edge shadow-xs">
            <div className="flex items-center justify-between text-xs text-content-muted font-semibold">
              <span>Fresh Leads</span>
              <Users className="w-4 h-4 text-sky-600" />
            </div>
            <div className="text-2xl font-extrabold text-sky-700 mt-1.5" data-testid="summary-fresh-leads">
              {summary.freshLeads}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white border border-edge shadow-xs">
            <div className="flex items-center justify-between text-xs text-content-muted font-semibold">
              <span>Site Visits Done</span>
              <MapPin className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-2xl font-extrabold text-amber-700 mt-1.5" data-testid="summary-site-visits">
              {summary.siteVisitsDone}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white border border-edge shadow-xs">
            <div className="flex items-center justify-between text-xs text-content-muted font-semibold">
              <span>Meetings Done</span>
              <Briefcase className="w-4 h-4 text-purple-600" />
            </div>
            <div className="text-2xl font-extrabold text-purple-700 mt-1.5" data-testid="summary-meetings-done">
              {summary.meetingsDone}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white border border-edge shadow-xs">
            <div className="flex items-center justify-between text-xs text-content-muted font-semibold">
              <span>Closures Done</span>
              <Award className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-extrabold text-emerald-700 mt-1.5" data-testid="summary-closures-done">
              {summary.closuresDone}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white border border-edge shadow-xs">
            <div className="flex items-center justify-between text-xs text-content-muted font-semibold">
              <span>Overall Connection Rate</span>
              <TrendingUp className="w-4 h-4 text-brand-primary" />
            </div>
            <div className="text-2xl font-extrabold text-brand-primary mt-1.5" data-testid="summary-connection-rate">
              {summary.overallConnectionRate}%
            </div>
          </div>
        </div>
      )}

      {/* Filter & Export Card */}
      <Card noPadding>
        <div className="p-4 sm:px-6 border-b border-edge space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 bg-surface-subtle p-1 rounded-lg border border-edge">
              {DATE_PRESETS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setPreset(opt.value);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    preset === opt.value
                      ? 'bg-brand-primary text-white shadow-xs'
                      : 'text-content-secondary hover:text-content-primary'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                icon={<RotateCcw className="w-3.5 h-3.5" />}
                onClick={handleResetFilters}
              >
                Reset Filters
              </Button>
              <Button
                size="sm"
                variant="outline"
                icon={<RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
                onClick={() => void loadTeamReports()}
              >
                Refresh
              </Button>
              <Button
                size="sm"
                variant="primary"
                icon={<Download className="w-3.5 h-3.5" />}
                isLoading={isExporting}
                onClick={() => void handleExportExcel()}
                data-testid="export-excel-btn"
              >
                Export Excel
              </Button>
            </div>
          </div>

          {preset === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 text-xs pt-1">
              <Calendar className="w-3.5 h-3.5 text-content-muted" />
              <input
                type="date"
                value={startDate}
                max={todayIst}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPage(1);
                }}
                aria-label="Start date"
                className="min-h-[38px] px-2.5 py-1 bg-white border border-edge rounded-lg text-xs"
              />
              <span className="text-content-muted">to</span>
              <input
                type="date"
                value={endDate}
                max={todayIst}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPage(1);
                }}
                aria-label="End date"
                className="min-h-[38px] px-2.5 py-1 bg-white border border-edge rounded-lg text-xs"
              />
            </div>
          )}

          {/* Search & Dropdown Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-1">
            <div className="relative lg:col-span-2">
              <Search className="w-4 h-4 text-content-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search employee name, email or ID..."
                className="w-full min-h-[38px] pl-9 pr-3 py-1.5 bg-white border border-edge rounded-lg text-xs text-content-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
                data-testid="team-search-input"
              />
            </div>

            {filterOptions && filterOptions.roles.length > 1 && (
              <select
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by employee role"
                className="min-h-[38px] px-2.5 py-1.5 bg-white border border-edge rounded-lg text-xs font-medium"
              >
                <option value="ALL">All Roles</option>
                {filterOptions.roles.map((r) => (
                  <option key={r} value={r}>
                    {formatRoleLabel(r)}
                  </option>
                ))}
              </select>
            )}

            {filterOptions && filterOptions.managers.length > 0 && (
              <select
                value={managerFilter}
                onChange={(e) => {
                  setManagerFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by reporting manager"
                className="min-h-[38px] px-2.5 py-1.5 bg-white border border-edge rounded-lg text-xs font-medium"
              >
                <option value="ALL">All Reporting Managers</option>
                {filterOptions.managers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            )}

            {filterOptions && filterOptions.teamLeaders.length > 0 && (
              <select
                value={teamLeaderFilter}
                onChange={(e) => {
                  setTeamLeaderFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by team leader"
                className="min-h-[38px] px-2.5 py-1.5 bg-white border border-edge rounded-lg text-xs font-medium"
              >
                <option value="ALL">All Team Leaders</option>
                {filterOptions.teamLeaders.map((tl) => (
                  <option key={tl.id} value={tl.id}>
                    {tl.name}
                  </option>
                ))}
              </select>
            )}

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by submission status"
              className="min-h-[38px] px-2.5 py-1.5 bg-white border border-edge rounded-lg text-xs font-medium"
              data-testid="status-filter-select"
            >
              <option value="ALL">All Statuses</option>
              <option value="SUBMITTED">Submitted</option>
              <option value="DRAFT">Draft</option>
              <option value="PENDING">Pending</option>
            </select>
          </div>

          {exportError && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {exportError}
            </div>
          )}

          {data?.metricsUnavailable && (
            <ErrorState
              title="Automatic CRM metrics temporarily unavailable"
              message={
                data.metricsErrorMessage ||
                'Unable to compute live CRM counts right now.'
              }
              onRetry={() => void loadTeamReports()}
            />
          )}
        </div>

        {/* Table / Cards Content */}
        {isLoading ? (
          <div className="p-6">
            <LoadingState message="Loading team work reports..." rows={5} />
          </div>
        ) : error ? (
          <div className="p-6">
            <ErrorState message={error} onRetry={() => void loadTeamReports()} />
          </div>
        ) : !data || data.reports.length === 0 ? (
          <div className="p-8">
            <EmptyState
              title="No matching employee reports"
              description="Try adjusting your date range, role, or status filters."
              actionLabel="Reset Filters"
              onAction={handleResetFilters}
            />
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto custom-scrollbar">
              <table className="w-full text-left border-collapse text-xs" data-testid="team-reports-table">
                <thead>
                  <tr className="bg-surface-table-header border-b border-edge text-[10px] font-bold text-content-muted uppercase tracking-wider">
                    <th className="py-3 pl-5 pr-2 min-w-[160px]">Employee Name</th>
                    <th className="py-3 px-2">Employee ID</th>
                    <th className="py-3 px-2">Role</th>
                    <th className="py-3 px-2">Report Date</th>
                    <th className="py-3 px-2 text-center">Total Calls</th>
                    <th className="py-3 px-2 text-center">Connected</th>
                    <th className="py-3 px-2 text-center">Rate</th>
                    <th className="py-3 px-2 text-center">Fresh Leads</th>
                    <th className="py-3 px-2 text-center">Site Visits</th>
                    <th className="py-3 px-2 text-center">Meetings</th>
                    <th className="py-3 px-2 text-center">Closures</th>
                    <th className="py-3 px-2">Status</th>
                    <th className="py-3 px-2 min-w-[130px]">Submitted Time</th>
                    <th className="py-3 px-2 min-w-[130px]">Last Updated</th>
                    <th className="py-3 pl-2 pr-5 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-edge-subtle">
                  {data.reports.map((row) => (
                    <tr
                      key={`${row.employeeId}-${row.reportDate}`}
                      className="hover:bg-surface-table-hover transition-colors"
                    >
                      <td className="py-3 pl-5 pr-2">
                        <button
                          type="button"
                          onClick={() => openRowDetails(row)}
                          className="font-bold text-brand-primary hover:underline text-left cursor-pointer"
                        >
                          {row.employeeName}
                        </button>
                      </td>
                      <td className="py-3 px-2 font-mono text-[11px] text-content-secondary">
                        {row.employeeCode}
                      </td>
                      <td className="py-3 px-2 text-content-secondary">
                        {formatRoleLabel(row.employeeRole)}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap text-content-secondary">
                        {formatIstDateLabel(row.reportDate)}
                      </td>
                      <td className="py-3 px-2 text-center font-semibold">
                        {row.totalCallsDone !== null ? row.totalCallsDone : '--'}
                      </td>
                      <td className="py-3 px-2 text-center font-semibold text-emerald-700">
                        {row.callsConnected !== null ? row.callsConnected : '--'}
                      </td>
                      <td className="py-3 px-2 text-center font-semibold text-brand-primary">
                        {row.totalCallsDone !== null ? `${row.connectionRate}%` : '--'}
                      </td>
                      <td className="py-3 px-2 text-center font-semibold">
                        {row.metricsUnavailable ? '--' : row.freshLeads}
                      </td>
                      <td className="py-3 px-2 text-center font-semibold">
                        {row.metricsUnavailable ? '--' : row.siteVisitsDone}
                      </td>
                      <td className="py-3 px-2 text-center font-semibold">
                        {row.metricsUnavailable ? '--' : row.meetingsDone}
                      </td>
                      <td className="py-3 px-2 text-center font-semibold text-emerald-700">
                        {row.metricsUnavailable ? '--' : row.closuresDone}
                      </td>
                      <td className="py-3 px-2">
                        <ReportStatusBadge status={row.status} />
                      </td>
                      <td className="py-3 px-2 text-[11px] text-content-muted whitespace-nowrap">
                        {formatIstDateTimeLabel(row.submittedAt)}
                      </td>
                      <td className="py-3 px-2 text-[11px] text-content-muted whitespace-nowrap">
                        {formatIstDateTimeLabel(row.lastUpdatedAt)}
                      </td>
                      <td className="py-3 pl-2 pr-5 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          icon={<Eye className="w-3.5 h-3.5" />}
                          onClick={() => openRowDetails(row)}
                        >
                          View Details
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-edge">
              {data.reports.map((row) => (
                <div
                  key={`${row.employeeId}-${row.reportDate}`}
                  className="p-4 space-y-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => openRowDetails(row)}
                        className="font-bold text-sm text-brand-primary hover:underline text-left cursor-pointer"
                      >
                        {row.employeeName}
                      </button>
                      <div className="text-[11px] text-content-muted">
                        {row.employeeCode} • {formatRoleLabel(row.employeeRole)} •{' '}
                        {formatIstDateLabel(row.reportDate)}
                      </div>
                    </div>
                    <ReportStatusBadge status={row.status} />
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center bg-surface-subtle p-2.5 rounded-lg">
                    <div>
                      <div className="text-[10px] text-content-muted">Calls</div>
                      <div className="font-bold">{row.totalCallsDone ?? '--'}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-content-muted">Connected</div>
                      <div className="font-bold text-emerald-700">
                        {row.callsConnected ?? '--'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-content-muted">Rate</div>
                      <div className="font-bold text-brand-primary">
                        {row.totalCallsDone !== null ? `${row.connectionRate}%` : '--'}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-2 text-center bg-slate-50 p-2 rounded-lg">
                    <div>
                      <div className="text-[10px] text-content-muted">Leads</div>
                      <div className="font-bold">{row.freshLeads}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-content-muted">Visits</div>
                      <div className="font-bold">{row.siteVisitsDone}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-content-muted">Meetings</div>
                      <div className="font-bold">{row.meetingsDone}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-content-muted">Closures</div>
                      <div className="font-bold text-emerald-700">{row.closuresDone}</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-content-muted">
                    <span>Submitted: {formatIstDateTimeLabel(row.submittedAt)}</span>
                    <Button
                      size="sm"
                      variant="outline"
                      icon={<Eye className="w-3.5 h-3.5" />}
                      onClick={() => openRowDetails(row)}
                    >
                      View Details
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination Footer */}
            {pagination && pagination.total > 0 && (
              <div
                className="px-4 sm:px-6 py-3 border-t border-edge bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                data-testid="team-reports-pagination"
              >
                <span className="text-content-muted">
                  Showing{' '}
                  <strong className="text-content-primary">
                    {(pagination.page - 1) * pagination.limit + 1}
                  </strong>
                  –
                  <strong className="text-content-primary">
                    {Math.min(pagination.page * pagination.limit, pagination.total)}
                  </strong>{' '}
                  of <strong className="text-content-primary">{pagination.total}</strong>{' '}
                  records
                </span>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={pagination.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    icon={<ChevronLeft className="w-3.5 h-3.5" />}
                  >
                    Previous
                  </Button>

                  {visiblePageNumbers.map((item) =>
                    typeof item === 'number' ? (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setPage(item)}
                        className={`min-w-[32px] h-8 px-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                          item === pagination.page
                            ? 'bg-brand-primary text-white border-brand-primary'
                            : 'bg-white text-content-secondary border-edge hover:bg-surface-subtle'
                        }`}
                      >
                        {item}
                      </button>
                    ) : (
                      <span key={item} className="px-1.5 text-content-muted">
                        ...
                      </span>
                    ),
                  )}

                  <Button
                    size="sm"
                    variant="outline"
                    disabled={pagination.page >= pagination.totalPages}
                    onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                  >
                    Next <ChevronRight className="w-3.5 h-3.5 ml-1" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      {modalTarget && (
        <EmployeeReportDetailsModal
          employeeId={modalTarget.employeeId}
          reportDate={modalTarget.reportDate}
          onClose={() => setModalTarget(null)}
        />
      )}
    </div>
  );
};
