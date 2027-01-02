import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  User,
  Users,
  Shield,
  Mail,
  Phone,
  RefreshCw,
  ArrowRight,
} from 'lucide-react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.js';
import { useSmartNavigation } from '../../context/NavigationHistoryContext.js';
import { Card } from '../../components/ui/Card.js';
import { Button } from '../../components/ui/Button.js';
import { BackButton } from '../../components/ui/BackButton.js';
import { StatusBadge } from '../../components/ui/StatusBadge.js';
import { LoadingState } from '../../components/ui/LoadingState.js';
import { ErrorState } from '../../components/ui/ErrorState.js';
import { teamPerformanceService } from '../../services/team-performance.service.js';
import type {
  EmployeeDetailsResponse,
  EmployeeDrilldownResponse,
  EmployeeHistoryResponse,
  PerformancePeriodPreset,
  PerformanceViewMode,
} from '../../types/team-performance.types.js';
import { PerformancePeriodBar } from './components/PerformancePeriodBar.js';
import { AssignmentBreakdownSection } from './components/AssignmentBreakdownSection.js';
import { PerformanceSummarySection } from './components/PerformanceSummarySection.js';
import { FollowUpActivitySection } from './components/FollowUpActivitySection.js';
import { StageBreakdownSection } from './components/StageBreakdownSection.js';
import { EmployeeLeadDrilldownSection } from './components/EmployeeLeadDrilldownSection.js';
import { EmployeeHistoryTimelineSection } from './components/EmployeeHistoryTimelineSection.js';
import { subscribeToFollowUpSyncEvents } from '../sales-dashboard/hooks/useLeadQualificationOverview.js';

export interface EmployeePerformanceDetailsPageProps {
  isSelfView?: boolean;
}

function resolveRolePrefix(role?: string): string {
  if (role === 'ADMIN') return 'admin';
  if (role === 'MANAGER') return 'manager';
  if (role === 'TEAM_LEADER') return 'team-leader';
  return 'sales';
}

export const EmployeePerformanceDetailsPage: React.FC<
  EmployeePerformanceDetailsPageProps
> = ({ isSelfView = false }) => {
  const { user } = useAuth();
  const { getViewState, saveViewState } = useSmartNavigation();
  const { employeeId: routeEmployeeId } = useParams<{ employeeId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const targetEmployeeId = isSelfView ? user?.id || '' : routeEmployeeId || '';
  const rolePrefix = resolveRolePrefix(user?.role);

  const period = (searchParams.get('period') as PerformancePeriodPreset) || 'all';
  const startDate = searchParams.get('startDate') || '';
  const endDate = searchParams.get('endDate') || '';
  const viewMode = (searchParams.get('viewMode') as PerformanceViewMode) || 'personal';
  const metricType = searchParams.get('metricType') || 'TOTAL_CURRENTLY_ASSIGNED';
  const filterValue = searchParams.get('filterValue') || null;
  const activeMetricLabel =
    searchParams.get('metricLabel') || 'Total Currently Assigned Leads';
  const drillPage = Math.max(1, Number(searchParams.get('drillPage')) || 1);
  const historyPage = Math.max(1, Number(searchParams.get('histPage')) || 1);
  const historyType =
    (searchParams.get('histType') as 'ALL' | 'ASSIGNMENT' | 'ACTIVITY') || 'ALL';
  const listQuery = searchParams.get('listQuery') || '';
  const rawReturnTo = searchParams.get('returnTo') || '';
  const safeReturnTo =
    rawReturnTo.startsWith('/') &&
    !rawReturnTo.startsWith('//') &&
    !rawReturnTo.includes(':')
      ? rawReturnTo
      : '';
  const backToTeamListPath = safeReturnTo
    ? safeReturnTo
    : listQuery
    ? `/${rolePrefix}/team-performance?${listQuery}`
    : `/${rolePrefix}/team-performance`;

  const drillStateKey = `emp-perf-details:${targetEmployeeId || 'self'}`;
  const restoredDrillState = getViewState<{ search?: string; stage?: string }>(drillStateKey);

  const [drillSearchInput, setDrillSearchInput] = useState(restoredDrillState?.search || '');
  const [drillSearch, setDrillSearch] = useState(restoredDrillState?.search || '');
  const [drillStage, setDrillStage] = useState(restoredDrillState?.stage || 'ALL');
  const prevTargetEmpRef = useRef<string>(targetEmployeeId);

  const [details, setDetails] = useState<EmployeeDetailsResponse | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(true);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  const [drilldown, setDrilldown] = useState<EmployeeDrilldownResponse | null>(null);
  const [drillLoading, setDrillLoading] = useState(false);
  const [drillError, setDrillError] = useState<string | null>(null);

  const [history, setHistory] = useState<EmployeeHistoryResponse | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const drilldownRef = useRef<HTMLDivElement | null>(null);
  const detailsReqIdRef = useRef(0);
  const drillReqIdRef = useRef(0);
  const historyReqIdRef = useRef(0);
  const detailsFgCountRef = useRef(0);
  const drillFgCountRef = useRef(0);
  const historyFgCountRef = useRef(0);

  const updateParams = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams);
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === '') next.delete(k);
        else next.set(k, v);
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  // Reset Section F local search/stage filters only when switching to a different employee
  useEffect(() => {
    if (prevTargetEmpRef.current === targetEmployeeId) return;
    prevTargetEmpRef.current = targetEmployeeId;
    const saved = getViewState<{ search?: string; stage?: string }>(`emp-perf-details:${targetEmployeeId || 'self'}`);
    setDrillSearchInput(saved?.search || '');
    setDrillSearch(saved?.search || '');
    setDrillStage(saved?.stage || 'ALL');
  }, [targetEmployeeId, getViewState]);

  useEffect(() => {
    saveViewState(drillStateKey, { search: drillSearch, stage: drillStage });
  }, [drillStateKey, drillSearch, drillStage, saveViewState]);

  // Debounce drilldown search & reset to page 1 whenever query changes
  useEffect(() => {
    if (drillSearchInput === drillSearch) return;
    const timer = window.setTimeout(() => {
      setDrillSearch(drillSearchInput);
      updateParams({ drillPage: '1' });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [drillSearchInput, drillSearch, updateParams]);

  const fetchDetails = useCallback(async (opts?: { silent?: boolean }) => {
    if (!targetEmployeeId) return;
    const reqId = ++detailsReqIdRef.current;
    const isForeground = !opts?.silent;
    if (isForeground) {
      detailsFgCountRef.current += 1;
      setDetailsLoading(true);
      setDetailsError(null);
    }
    try {
      const res = await teamPerformanceService.getEmployeeDetails(targetEmployeeId, {
        period,
        startDate: period === 'custom' ? startDate : undefined,
        endDate: period === 'custom' ? endDate : undefined,
        viewMode,
      });
      if (reqId !== detailsReqIdRef.current) return;
      if (res.success && res.data) {
        setDetails(res.data);
        setDetailsError(null);
      } else if (!opts?.silent) {
        setDetailsError(res.message || 'Unable to load employee performance.');
      }
    } catch (err) {
      if (reqId !== detailsReqIdRef.current) return;
      if (!opts?.silent) {
        setDetailsError(err instanceof Error ? err.message : 'Network error loading performance.');
      }
    } finally {
      if (isForeground) {
        detailsFgCountRef.current = Math.max(0, detailsFgCountRef.current - 1);
        if (detailsFgCountRef.current === 0) setDetailsLoading(false);
      }
    }
  }, [targetEmployeeId, period, startDate, endDate, viewMode]);

  const loadedEmployeeId = details?.employee.id ?? null;

  const fetchDrilldown = useCallback(async (opts?: { silent?: boolean }) => {
    if (!targetEmployeeId || !metricType || loadedEmployeeId !== targetEmployeeId) {
      return;
    }
    const reqId = ++drillReqIdRef.current;
    const isForeground = !opts?.silent;
    if (isForeground) {
      drillFgCountRef.current += 1;
      setDrillLoading(true);
      setDrillError(null);
    }
    try {
      const res = await teamPerformanceService.getEmployeeDrilldown(targetEmployeeId, {
        period,
        startDate: period === 'custom' ? startDate : undefined,
        endDate: period === 'custom' ? endDate : undefined,
        viewMode,
        metricType,
        filterValue,
        search: drillSearch.trim() || undefined,
        stage: drillStage !== 'ALL' ? drillStage : undefined,
        page: drillPage,
        limit: 10,
      });
      if (reqId !== drillReqIdRef.current) return;
      if (res.success && res.data) {
        setDrilldown(res.data);
        setDrillError(null);
      } else if (!opts?.silent) {
        setDrillError(res.message || 'Unable to load drill-down leads.');
      }
    } catch (err) {
      if (reqId !== drillReqIdRef.current) return;
      if (!opts?.silent) {
        setDrillError(err instanceof Error ? err.message : 'Network error loading drill-down leads.');
      }
    } finally {
      if (isForeground) {
        drillFgCountRef.current = Math.max(0, drillFgCountRef.current - 1);
        if (drillFgCountRef.current === 0) setDrillLoading(false);
      }
    }
  }, [
    targetEmployeeId,
    period,
    startDate,
    endDate,
    viewMode,
    metricType,
    filterValue,
    drillSearch,
    drillStage,
    drillPage,
    loadedEmployeeId,
  ]);

  const fetchHistory = useCallback(async (opts?: { silent?: boolean }) => {
    if (!targetEmployeeId || loadedEmployeeId !== targetEmployeeId) return;
    const reqId = ++historyReqIdRef.current;
    const isForeground = !opts?.silent;
    if (isForeground) {
      historyFgCountRef.current += 1;
      setHistoryLoading(true);
      setHistoryError(null);
    }
    try {
      const res = await teamPerformanceService.getEmployeeHistory(targetEmployeeId, {
        period,
        startDate: period === 'custom' ? startDate : undefined,
        endDate: period === 'custom' ? endDate : undefined,
        viewMode,
        type: historyType,
        page: historyPage,
        limit: 15,
      });
      if (reqId !== historyReqIdRef.current) return;
      if (res.success && res.data) {
        setHistory(res.data);
        setHistoryError(null);
      } else if (!opts?.silent) {
        setHistoryError(res.message || 'Unable to load employee history.');
      }
    } catch (err) {
      if (reqId !== historyReqIdRef.current) return;
      if (!opts?.silent) {
        setHistoryError(err instanceof Error ? err.message : 'Network error loading history.');
      }
    } finally {
      if (isForeground) {
        historyFgCountRef.current = Math.max(0, historyFgCountRef.current - 1);
        if (historyFgCountRef.current === 0) setHistoryLoading(false);
      }
    }
  }, [targetEmployeeId, period, startDate, endDate, viewMode, historyType, historyPage, loadedEmployeeId]);

  useEffect(() => {
    void fetchDetails();
  }, [fetchDetails]);

  useEffect(() => {
    void fetchDrilldown();
  }, [fetchDrilldown]);

  useEffect(() => {
    void fetchHistory();
  }, [fetchHistory]);

  // Match Admin Team Performance manual-refresh-only policy; run silent updates for other roles.
  const isAdminManualRefreshOnly = user?.role === 'ADMIN';
  useEffect(() => {
    if (isAdminManualRefreshOnly) return;
    return subscribeToFollowUpSyncEvents(() => {
      void fetchDetails({ silent: true });
      void fetchDrilldown({ silent: true });
      void fetchHistory({ silent: true });
    });
  }, [fetchDetails, fetchDrilldown, fetchHistory, isAdminManualRefreshOnly]);

  const openSubordinateDetails = (subId: string) => {
    const next = new URLSearchParams();
    next.set('period', period);
    if (startDate) next.set('startDate', startDate);
    if (endDate) next.set('endDate', endDate);
    if (listQuery) next.set('listQuery', listQuery);
    if (safeReturnTo) next.set('returnTo', safeReturnTo);
    navigate(`/${rolePrefix}/team-performance/${subId}?${next.toString()}`);
  };

  const handleDrilldownClick = (
    nextMetricType: string,
    label: string,
    nextFilterValue?: string | null
  ) => {
    updateParams({
      metricType: nextMetricType,
      metricLabel: label,
      filterValue: nextFilterValue || null,
      drillPage: '1',
    });
    window.setTimeout(() => {
      drilldownRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  if (detailsLoading && !details) {
    return (
      <div className="p-4 sm:p-6 max-w-7xl mx-auto">
        <LoadingState message="Loading employee attribution & performance details..." rows={6} />
      </div>
    );
  }

  if (detailsError && !details) {
    return (
      <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-4">
        <BackButton fallbackPath={isSelfView ? `/${rolePrefix}/dashboard` : backToTeamListPath} />
        <ErrorState
          title="Unable to access employee performance"
          message={detailsError}
          onRetry={() => void fetchDetails()}
        />
      </div>
    );
  }

  if (!details) return null;

  const isTeamScope =
    details.canToggleTeamView && viewMode === 'team' && Boolean(details.team);
  const activeSnapshot =
    isTeamScope && details.team ? details.team : details.personal;

  return (
    <div className="p-3 sm:p-6 max-w-7xl mx-auto space-y-5 w-full min-w-0 overflow-x-hidden">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <BackButton
            fallbackPath={isSelfView ? `/${rolePrefix}/dashboard` : backToTeamListPath}
          />
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold text-content-primary truncate">
              {isSelfView ? 'My Performance & Lead Attribution' : `${details.employee.name} — Performance Details`}
            </h1>
            <p className="text-xs text-content-muted truncate">
              Strict hierarchy-verified assignment sources, follow-ups & conversion analytics
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {details.canToggleTeamView && (
            <div className="inline-flex rounded-lg border border-edge bg-surface-subtle p-0.5">
              <button
                type="button"
                onClick={() => updateParams({ viewMode: 'personal', drillPage: '1' })}
                className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'personal'
                    ? 'bg-surface-card text-brand-primary shadow-xs'
                    : 'text-content-secondary hover:text-content-primary'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                Personal Performance
              </button>
              <button
                type="button"
                onClick={() => updateParams({ viewMode: 'team', drillPage: '1' })}
                className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'team'
                    ? 'bg-surface-card text-brand-primary shadow-xs'
                    : 'text-content-secondary hover:text-content-primary'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Team Performance ({details.employee.totalSubordinateCount})
              </button>
            </div>
          )}

          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              void fetchDetails();
              void fetchDrilldown();
              void fetchHistory();
            }}
            icon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Date Filter Bar */}
      <Card className="p-3.5 sm:p-4">
        <PerformancePeriodBar
          period={period}
          startDate={startDate}
          endDate={endDate}
          metadata={details.period}
          onChangePeriod={(nextPreset) =>
            updateParams({
              period: nextPreset,
              drillPage: '1',
              histPage: '1',
            })
          }
          onChangeCustomDates={(nextStart, nextEnd) =>
            updateParams({
              period: 'custom',
              startDate: nextStart,
              endDate: nextEnd,
              drillPage: '1',
              histPage: '1',
            })
          }
        />
      </Card>

      {/* SECTION A: Employee Information */}
      <Card className="p-4 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="h-12 w-12 rounded-full bg-brand-primary/10 text-brand-primary font-extrabold text-sm flex items-center justify-center shrink-0 border border-brand-primary/20">
              {details.employee.name
                .split(' ')
                .map((p) => p[0])
                .join('')
                .slice(0, 2)
                .toUpperCase()}
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-brand-primary/10 text-brand-primary text-[11px] font-extrabold">
                  A
                </span>
                <h2 className="text-base sm:text-lg font-bold text-content-primary">
                  {details.employee.name}
                </h2>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-surface-subtle border border-edge text-content-secondary">
                  {details.employee.employeeCode}
                </span>
                <StatusBadge label={details.employee.role.replace(/_/g, ' ')} variant="primary" />
                <StatusBadge
                  label={details.employee.isActive ? 'Active' : 'Inactive'}
                  variant={details.employee.isActive ? 'success' : 'danger'}
                  showDot
                />
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-content-secondary">
                <span className="inline-flex items-center gap-1 break-all">
                  <Mail className="w-3.5 h-3.5 text-content-muted shrink-0" />
                  {details.employee.email}
                </span>
                {details.employee.phone && (
                  <a
                    href={`tel:${details.employee.phone}`}
                    className="inline-flex items-center gap-1 text-brand-primary hover:underline"
                  >
                    <Phone className="w-3.5 h-3.5 shrink-0" />
                    {details.employee.phone}
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 text-xs shrink-0">
            <div className="px-3 py-2 rounded-lg bg-surface-subtle border border-edge">
              <span className="block text-[10px] font-semibold uppercase text-content-muted">
                Reporting Manager
              </span>
              <span className="font-bold text-content-primary inline-flex items-center gap-1 mt-0.5">
                <Shield className="w-3 h-3 text-indigo-500" />
                {details.employee.reportingManager?.name || 'Admin / Top Level'}
              </span>
            </div>

            <div className="px-3 py-2 rounded-lg bg-surface-subtle border border-edge">
              <span className="block text-[10px] font-semibold uppercase text-content-muted">
                Team Leader
              </span>
              <span className="font-bold text-content-primary mt-0.5 block">
                {details.employee.reportingTeamLeader?.name || 'Direct'}
              </span>
            </div>
          </div>
        </div>
      </Card>

      {/* SECTION B: Lead Assignment Breakdown (Shown FIRST right after Employee Info) */}
      <AssignmentBreakdownSection
        employeeName={details.employee.name}
        isTeamScope={isTeamScope}
        breakdownRows={activeSnapshot.assignmentBreakdown}
        metrics={activeSnapshot.attributionMetrics}
        activeMetricType={metricType}
        activeFilterValue={filterValue}
        onDrilldown={handleDrilldownClick}
      />

      {/* SECTION C: Lead Performance Summary */}
      <PerformanceSummarySection
        summary={activeSnapshot.performanceSummary}
        activeMetricType={metricType}
        onDrilldown={(m, l) => handleDrilldownClick(m, l)}
      />

      {/* SECTION D: Follow-up & Activity Tracking */}
      <FollowUpActivitySection
        metrics={activeSnapshot.followUpAndActivity}
        activeMetricType={metricType}
        onDrilldown={(m, l) => handleDrilldownClick(m, l)}
      />

      {/* SECTION E: Stage-Wise Lead Breakdown */}
      <StageBreakdownSection
        stages={activeSnapshot.stageBreakdown}
        activeMetricType={metricType}
        onDrilldown={(m, l) => handleDrilldownClick(m, l)}
      />

      {/* Subordinate Breakdown Table when Manager / Team Leader is viewing Team Performance */}
      {isTeamScope && details.team && details.team.subordinates.length > 0 && (
        <Card className="p-4 sm:p-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-content-primary">
              Subordinate Team Members ({details.team.subordinates.length})
            </h2>
            <span className="text-xs text-content-muted">
              Click any member to inspect their personal breakdown
            </span>
          </div>

          <div className="hidden md:block overflow-x-auto border border-edge rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-surface-subtle border-b border-edge text-content-muted font-bold uppercase text-[10px]">
                  <th className="py-2.5 px-3">Employee</th>
                  <th className="py-2.5 px-3">Role</th>
                  <th className="py-2.5 px-3 text-right">Assigned</th>
                  <th className="py-2.5 px-3 text-right">Self-Created</th>
                  <th className="py-2.5 px-3 text-right">Updated</th>
                  <th className="py-2.5 px-3 text-right">Pending</th>
                  <th className="py-2.5 px-3 text-right">Deal Done</th>
                  <th className="py-2.5 px-3 text-right">Conv. Rate</th>
                  <th className="py-2.5 px-3 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-edge-subtle">
                {details.team.subordinates.map((sub) => (
                  <tr key={sub.employeeId} className="hover:bg-surface-table-hover">
                    <td className="py-2.5 px-3 font-bold text-content-primary">
                      <button
                        type="button"
                        onClick={() => openSubordinateDetails(sub.employeeId)}
                        className="text-brand-primary hover:underline cursor-pointer"
                      >
                        {sub.name}
                      </button>
                    </td>
                    <td className="py-2.5 px-3">{sub.role}</td>
                    <td className="py-2.5 px-3 text-right font-bold">{sub.totalCurrentlyAssignedLeads}</td>
                    <td className="py-2.5 px-3 text-right">{sub.selfCreatedLeads}</td>
                    <td className="py-2.5 px-3 text-right">{sub.updatedLeads}</td>
                    <td className="py-2.5 px-3 text-right">{sub.pendingFollowUps}</td>
                    <td className="py-2.5 px-3 text-right font-bold text-emerald-700">{sub.dealDone}</td>
                    <td className="py-2.5 px-3 text-right font-bold">{sub.conversionRate}%</td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => openSubordinateDetails(sub.employeeId)}
                        className="inline-flex items-center gap-1 text-brand-primary font-semibold hover:underline cursor-pointer"
                      >
                        Open <ArrowRight className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="md:hidden space-y-2">
            {details.team.subordinates.map((sub) => (
              <button
                key={`mob-sub-${sub.employeeId}`}
                type="button"
                onClick={() => openSubordinateDetails(sub.employeeId)}
                className="w-full p-3 rounded-xl border border-edge bg-surface-subtle/30 text-left space-y-1.5 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-xs text-brand-primary">{sub.name}</span>
                  <span className="text-[10px] font-bold text-content-secondary">{sub.role}</span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-content-secondary">
                  <span>Assigned: {sub.totalCurrentlyAssignedLeads}</span>
                  <span>Updated: {sub.updatedLeads}</span>
                  <span>Deals: {sub.dealDone} ({sub.conversionRate}%)</span>
                </div>
              </button>
            ))}
          </div>
        </Card>
      )}

      {/* SECTION F: Detailed Lead List (Drill-Down) */}
      <EmployeeLeadDrilldownSection
        sectionRef={drilldownRef}
        activeLabel={activeMetricLabel}
        metricType={metricType}
        leads={drilldown?.leads || []}
        total={drilldown?.pagination.totalRecords ?? drilldown?.pagination.total ?? 0}
        page={drilldown?.pagination.currentPage ?? drillPage}
        limit={drilldown?.pagination.limit ?? 10}
        totalPages={drilldown?.pagination.totalPages || 1}
        search={drillSearchInput}
        stageFilter={drillStage}
        isLoading={drillLoading}
        error={drillError}
        rolePrefix={rolePrefix}
        onSearchChange={(val) => setDrillSearchInput(val)}
        onStageFilterChange={(val) => {
          setDrillStage(val);
          updateParams({ drillPage: '1' });
        }}
        onPageChange={(nextPage) => updateParams({ drillPage: String(nextPage) })}
        onClearDrilldown={() => {
          setDrillSearchInput('');
          setDrillSearch('');
          setDrillStage('ALL');
          updateParams({
            metricType: 'TOTAL_CURRENTLY_ASSIGNED',
            metricLabel: 'Total Currently Assigned Leads',
            filterValue: null,
            drillPage: '1',
          });
        }}
        onRetry={() => void fetchDrilldown()}
      />

      {/* SECTION G: Assignment & Activity History */}
      <EmployeeHistoryTimelineSection
        events={history?.events || []}
        total={history?.pagination.total || 0}
        page={historyPage}
        totalPages={history?.pagination.totalPages || 1}
        filterType={historyType}
        isLoading={historyLoading}
        error={historyError}
        rolePrefix={rolePrefix}
        onChangeFilterType={(t) => updateParams({ histType: t, histPage: '1' })}
        onChangePage={(nextPage) => updateParams({ histPage: String(nextPage) })}
        onRetry={() => void fetchHistory()}
      />
    </div>
  );
};
