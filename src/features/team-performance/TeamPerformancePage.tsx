import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Search,
  RefreshCw,
  ArrowUpDown,
  ArrowRight,
  Info,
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
      meetingPlan: row.meetingScheduled,
      siteVisitPlan: row.siteVisitScheduled,
    },
    pendingFollowUpsCount: row.pendingFollowUps,
    futureFollowUpsCount: 0,
    completedDealsCount: row.dealDone,
    rejectedCount: 0,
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
  const [error, setError] = useState<string | null>(null);
  const [isAssignAgentModalOpen, setIsAssignAgentModalOpen] = useState(false);
  const [targetAgentForRemoval, setTargetAgentForRemoval] = useState<TeamMemberPerformance | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const reqIdRef = useRef(0);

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

  const fetchList = useCallback(async () => {
    const reqId = ++reqIdRef.current;
    setIsLoading(true);
    setError(null);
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
        setData(res.data);
      } else {
        setError(res.message || 'Failed to load team performance metrics.');
      }
    } catch (err) {
      if (reqId !== reqIdRef.current) return;
      setError(
        err instanceof Error ? err.message : 'Unexpected error loading team performance.'
      );
    } finally {
      if (reqId === reqIdRef.current) setIsLoading(false);
    }
  }, [period, startDate, endDate, roleFilter, employeeFilter, search, sortBy, sortOrder, page, limit]);

  useEffect(() => {
    void fetchList();
  }, [fetchList]);

  useEffect(() => {
    return subscribeToFollowUpSyncEvents(() => {
      void fetchList();
    });
  }, [fetchList]);

  const handleSort = (column: keyof TeamPerformanceEmployeeRow) => {
    const nextOrder: 'asc' | 'desc' =
      sortBy === column && sortOrder === 'desc' ? 'asc' : 'desc';
    updateParams({ sortBy: column, sortOrder: nextOrder, page: '1' });
  };

  const openEmployeeDetails = (empId: string) => {
    const passthrough = new URLSearchParams();
    passthrough.set('period', period);
    if (startDate) passthrough.set('startDate', startDate);
    if (endDate) passthrough.set('endDate', endDate);
    const listQuery = searchParams.toString();
    if (listQuery) passthrough.set('listQuery', listQuery);
    navigate(`${basePath}/${empId}?${passthrough.toString()}`);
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
            onClick={() => void fetchList()}
            icon={<RefreshCw className="w-3.5 h-3.5" />}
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

      {/* Top Aggregate KPIs */}
      {data && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
            {[
              { label: 'Employees', value: data.summary.totalEmployees },
              { label: 'Currently Assigned', value: data.summary.totalCurrentlyAssignedLeads },
              { label: 'Self-Created', value: data.summary.totalSelfCreatedLeads },
              { label: 'Updated Leads', value: data.summary.totalUpdatedLeads },
              { label: 'Pending Follow-ups', value: data.summary.totalPendingFollowUps },
              { label: 'Deal Done', value: data.summary.totalDealDone },
              { label: 'Deal Lost', value: data.summary.totalDealLost },
              { label: 'Conversion Rate', value: `${data.summary.overallConversionRate}%` },
            ].map((item) => (
              <div
                key={item.label}
                className="p-3 rounded-xl border border-edge bg-surface-card shadow-xs"
              >
                <span className="block text-[10px] font-bold uppercase tracking-wide text-content-muted">
                  {item.label}
                </span>
                <span className="block text-lg font-extrabold text-content-primary mt-1">
                  {item.value}
                </span>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-1.5 text-[11px] text-content-muted px-1">
            <Info className="w-3.5 h-3.5 text-brand-primary shrink-0" />
            <span>
              Formula: <strong>{data.formula.formula}</strong> ({data.formula.denominatorLabel})
            </span>
          </div>
        </>
      )}

      {/* Main Content */}
      <Card className="overflow-hidden">
        {isLoading ? (
          <LoadingState message="Computing hierarchy performance metrics..." rows={6} />
        ) : error ? (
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
            {/* Desktop 19-Column Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs min-w-[1620px]">
                <thead>
                  <tr className="bg-surface-subtle border-b border-edge text-content-muted font-bold uppercase text-[10px] tracking-wider">
                    {(
                      [
                        ['name', 'Employee Name'],
                        ['employeeCode', 'Employee ID'],
                        ['role', 'Role'],
                        ['reportingManagerName', 'Reporting Manager'],
                        ['reportingTeamLeaderName', 'Reporting TL'],
                        ['totalCurrentlyAssignedLeads', 'Total Assigned'],
                        ['selfCreatedLeads', 'Self-Created'],
                        ['newLeads', 'New Leads'],
                        ['followUpLeads', 'Follow-up Leads'],
                        ['updatedLeads', 'Updated Leads'],
                        ['pendingFollowUps', 'Pending Follow-ups'],
                        ['meetingScheduled', 'Meeting Sched.'],
                        ['siteVisitScheduled', 'Site Visit Sched.'],
                        ['negotiation', 'Negotiation'],
                        ['dealDone', 'Deal Done'],
                        ['dealLost', 'Deal Lost'],
                        ['conversionRate', 'Conv. Rate'],
                        ['lastActivityAt', 'Last Activity'],
                      ] as Array<[keyof TeamPerformanceEmployeeRow, string]>
                    ).map(([colKey, label]) => (
                      <th key={colKey} className="py-3 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleSort(colKey)}
                          className="inline-flex items-center gap-1 hover:text-content-primary cursor-pointer"
                        >
                          <span>{label}</span>
                          <ArrowUpDown className="w-3 h-3 opacity-60" />
                        </button>
                      </th>
                    ))}
                    <th className="py-3 px-3 text-right whitespace-nowrap">View Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-edge-subtle">
                  {data.employees.map((row) => (
                    <tr
                      key={row.employeeId}
                      className="hover:bg-surface-table-hover transition-colors"
                    >
                      <td className="py-3 px-3 font-bold text-content-primary whitespace-nowrap">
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
                      <td className="py-3 px-3 font-mono text-[11px] text-content-secondary whitespace-nowrap">
                        {row.employeeCode}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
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
                      <td className="py-3 px-3 text-content-secondary whitespace-nowrap">
                        {row.reportingManagerName || '—'}
                      </td>
                      <td className="py-3 px-3 text-content-secondary whitespace-nowrap">
                        {row.reportingTeamLeaderName || '—'}
                      </td>
                      <td className="py-3 px-3 font-extrabold text-brand-primary">
                        {row.totalCurrentlyAssignedLeads}
                      </td>
                      <td className="py-3 px-3 font-semibold">{row.selfCreatedLeads}</td>
                      <td className="py-3 px-3">{row.newLeads}</td>
                      <td className="py-3 px-3">{row.followUpLeads}</td>
                      <td className="py-3 px-3 font-semibold">{row.updatedLeads}</td>
                      <td className="py-3 px-3 font-semibold text-amber-700">
                        {row.pendingFollowUps}
                      </td>
                      <td className="py-3 px-3">{row.meetingScheduled}</td>
                      <td className="py-3 px-3">{row.siteVisitScheduled}</td>
                      <td className="py-3 px-3">{row.negotiation}</td>
                      <td className="py-3 px-3 font-bold text-emerald-700">
                        {row.dealDone}
                      </td>
                      <td className="py-3 px-3 font-semibold text-rose-700">
                        {row.dealLost}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-bold text-content-primary block">
                          {row.conversionRate}%
                        </span>
                        <span className="text-[10px] text-content-muted">
                          {row.conversionNumerator}/{row.conversionDenominator}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-[11px] text-content-secondary whitespace-nowrap">
                        {row.lastActivityAt
                          ? new Date(row.lastActivityAt).toLocaleDateString('en-IN')
                          : 'No activity'}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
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
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet Cards */}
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
                      <span className="text-[10px] text-content-muted block">Assigned</span>
                      <span className="font-extrabold text-brand-primary">
                        {row.totalCurrentlyAssignedLeads}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-content-muted block">Self-Created</span>
                      <span className="font-bold">{row.selfCreatedLeads}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-content-muted block">Updated</span>
                      <span className="font-bold">{row.updatedLeads}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-content-muted block">Pending</span>
                      <span className="font-bold text-amber-700">{row.pendingFollowUps}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-content-muted block">Deal Done</span>
                      <span className="font-bold text-emerald-700">{row.dealDone}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-content-muted block">Conv. Rate</span>
                      <span className="font-bold">{row.conversionRate}%</span>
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
