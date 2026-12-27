import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Swal from 'sweetalert2';
import {
  PhoneCall,
  Users,
  Clock,
  AlertTriangle,
  ExternalLink,
  X,
  Send,
  Calendar,
  Activity,
  RefreshCw,
} from 'lucide-react';
import { Card } from '../../../components/ui/Card.js';
import { Button } from '../../../components/ui/Button.js';
import { LoadingState } from '../../../components/ui/LoadingState.js';
import { enquiryService } from '../../../services/enquiry.service.js';
import {
  EmployeeWorkSummary,
  ReportPeriod,
  TeamActivityReportSummary,
} from '../../../types/enquiry.types.js';
import { getFollowUpOutcomeMeta } from '../../../utils/followUpOutcome.js';

export interface TeamActivityAccountabilityPanelProps {
  viewerRole: 'ADMIN' | 'MANAGER' | 'TEAM_LEADER';
  title?: string;
  subtitle?: string;
  externalPeriod?: ReportPeriod;
  refreshToken?: number;
  initialReportData?: {
    employees: EmployeeWorkSummary[];
    managers?: Array<{ id: string; name: string }>;
    summary?: TeamActivityReportSummary | null;
  };
}

const EMPLOYEES_PER_PAGE = 5;

const PERIOD_OPTIONS: Array<{ value: ReportPeriod; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'week', label: 'This Week' },
  { value: '7d', label: 'Last 7 Days' },
  { value: 'month', label: 'This Month' },
  { value: 'custom', label: 'Custom Range' },
];

type DrawerMetricFilter =
  | 'ALL'
  | 'CALLS'
  | 'CONNECTED'
  | 'NO_ANSWER'
  | 'SWITCHED_OFF'
  | 'CALL_BACK_REQUESTED'
  | 'MEETINGS'
  | 'SITE_VISITS';

const DRAWER_FILTER_LABELS: Record<DrawerMetricFilter, string> = {
  ALL: 'All Activities',
  CALLS: 'Calls Logged',
  CONNECTED: 'Connected Calls',
  NO_ANSWER: 'No Answer / Busy',
  SWITCHED_OFF: 'Switched Off',
  CALL_BACK_REQUESTED: 'Callbacks Requested',
  MEETINGS: 'Meetings',
  SITE_VISITS: 'Site Visits',
};

function matchesDrawerMetricFilter(act: any, filter: DrawerMetricFilter): boolean {
  if (filter === 'ALL') return true;
  const out = act?.outcome || act?.metadata?.outcome;
  const step = act?.metadata?.step;
  const isFollowUpAttempt =
    act?.type === 'CALL_ATTEMPT' ||
    (act?.type === 'REMARK_ADDED' && (Boolean(out) || step === 'FOLLOW_UP'));
  switch (filter) {
    case 'CALLS':
      return isFollowUpAttempt;
    case 'CONNECTED':
      return isFollowUpAttempt && (out === 'CONNECTED' || out === 'MEETING_SCHEDULED');
    case 'NO_ANSWER':
      return isFollowUpAttempt && out === 'NO_ANSWER';
    case 'SWITCHED_OFF':
      return isFollowUpAttempt && out === 'SWITCHED_OFF';
    case 'CALL_BACK_REQUESTED':
      return isFollowUpAttempt && out === 'CALL_BACK_REQUESTED';
    case 'MEETINGS':
      return (
        act?.type === 'MEETING_PLANNED' ||
        act?.type === 'MEETING_COMPLETED' ||
        act?.type === 'MEETING_CANCELLED' ||
        (isFollowUpAttempt && out === 'MEETING_SCHEDULED')
      );
    case 'SITE_VISITS':
      return act?.type === 'SITE_VISIT_COMPLETED' || out === 'SITE_VISIT_COMPLETED';
    default:
      return true;
  }
}

export const TeamActivityAccountabilityPanel: React.FC<TeamActivityAccountabilityPanelProps> = ({
  viewerRole,
  title = 'Team Work & Call Accountability',
  subtitle = 'Live per-employee call attempts, follow-up outcomes, pipeline conversions, and idle tracking',
  externalPeriod,
  refreshToken = 0,
  initialReportData,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [period, setPeriod] = useState<ReportPeriod>(externalPeriod || 'today');
  const [startDate, setStartDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [managerFilter, setManagerFilter] = useState<string>('ALL');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'SALES' | 'TEAM_LEADER' | 'MANAGER'>('ALL');
  const [currentPage, setCurrentPage] = useState<number>(1);

  const [employees, setEmployees] = useState<EmployeeWorkSummary[]>(
    () => initialReportData?.employees || []
  );
  const [managers, setManagers] = useState<Array<{ id: string; name: string }>>(
    () => initialReportData?.managers || []
  );
  const [summary, setSummary] = useState<TeamActivityReportSummary | null>(
    () => initialReportData?.summary ?? null
  );
  const [isLoading, setIsLoading] = useState<boolean>(() => !initialReportData);
  const [error, setError] = useState<string | null>(null);
  const [isSubmittingReport, setIsSubmittingReport] = useState<boolean>(false);

  // Drawer state for viewing full log of an employee
  const [drawerEmployee, setDrawerEmployee] = useState<EmployeeWorkSummary | null>(null);
  const [drawerFilter, setDrawerFilter] = useState<DrawerMetricFilter>('ALL');
  const [drawerActivities, setDrawerActivities] = useState<any[]>([]);
  const [isLoadingDrawer, setIsLoadingDrawer] = useState<boolean>(false);

  const reqSeqRef = useRef<number>(0);
  const drawerReqSeqRef = useRef<number>(0);

  const loadReport = useCallback(async () => {
    const reqSeq = ++reqSeqRef.current;
    setIsLoading(true);
    setError(null);
    try {
      const res = await enquiryService.getTeamActivityReport({
        period,
        startDate: period === 'custom' ? startDate : undefined,
        endDate: period === 'custom' ? endDate : undefined,
        managerId: viewerRole === 'ADMIN' && managerFilter !== 'ALL' ? managerFilter : undefined,
      });
      if (reqSeq !== reqSeqRef.current) return;
      if (res.success && res.data) {
        setEmployees(res.data.employees || []);
        setManagers(res.data.managers || []);
        setSummary(res.data.summary || null);
      } else {
        setEmployees([]);
        setManagers([]);
        setSummary(null);
        setError(res.message || 'Unable to load accountability report.');
      }
    } catch (err: unknown) {
      if (reqSeq !== reqSeqRef.current) return;
      setEmployees([]);
      setManagers([]);
      setSummary(null);
      setError(err instanceof Error ? err.message : 'Error loading accountability report.');
    } finally {
      if (reqSeq === reqSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [period, startDate, endDate, managerFilter, viewerRole]);

  useEffect(() => {
    if (externalPeriod) {
      setPeriod(externalPeriod);
      setCurrentPage(1);
    }
  }, [externalPeriod]);

  useEffect(() => {
    loadReport();
  }, [loadReport, refreshToken]);

  const handleOpenEmployeeLog = async (
    emp: EmployeeWorkSummary,
    metricFilter: DrawerMetricFilter = 'ALL'
  ) => {
    const reqSeq = ++drawerReqSeqRef.current;
    setDrawerEmployee(emp);
    setDrawerFilter(metricFilter);
    setDrawerActivities([]);
    setIsLoadingDrawer(true);
    try {
      const singleOutcomeParam =
        metricFilter === 'NO_ANSWER' ||
        metricFilter === 'SWITCHED_OFF' ||
        metricFilter === 'CALL_BACK_REQUESTED'
          ? metricFilter
          : undefined;
      const res = await enquiryService.getActivityFeed({
        employeeId: emp.employeeId,
        period,
        startDate: period === 'custom' ? startDate : undefined,
        endDate: period === 'custom' ? endDate : undefined,
        outcome: singleOutcomeParam,
        limit: metricFilter === 'ALL' ? 40 : 100,
      });
      if (reqSeq !== drawerReqSeqRef.current) return;
      if (res.success && res.data?.activities) {
        setDrawerActivities(
          res.data.activities.filter((act: any) => act?.isSystem !== true)
        );
      }
    } finally {
      if (reqSeq === drawerReqSeqRef.current) {
        setIsLoadingDrawer(false);
      }
    }
  };

  const navigateToEmployeeDetails = (
    emp: EmployeeWorkSummary,
    metricType?: string,
    metricLabel?: string
  ) => {
    const baseRoute =
      viewerRole === 'ADMIN'
        ? `/admin/team-performance/${emp.employeeId}`
        : viewerRole === 'MANAGER'
        ? `/manager/team-performance/${emp.employeeId}`
        : `/team-leader/team-performance/${emp.employeeId}`;
    const params = new URLSearchParams();
    params.set('period', period);
    if (period === 'custom') {
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
    }
    if (metricType) params.set('metricType', metricType);
    if (metricLabel) params.set('metricLabel', metricLabel);
    const returnTo = `${location.pathname}${location.search || ''}`;
    if (returnTo.startsWith('/') && !returnTo.startsWith('//')) {
      params.set('returnTo', returnTo);
    }
    navigate(`${baseRoute}?${params.toString()}`);
  };

  const handleSubmitManagerDailyReport = async () => {
    const promptRes = await Swal.fire({
      title: 'Submit Daily Work Report to Admin',
      input: 'textarea',
      inputLabel: 'Optional remarks / blockers / highlights for Admin',
      inputPlaceholder: 'Summarize team progress, key meetings held, or escalations...',
      showCancelButton: true,
      confirmButtonText: 'Submit Report',
      confirmButtonColor: '#2563eb',
    });
    if (!promptRes.isConfirmed) return;

    setIsSubmittingReport(true);
    try {
      const res = await enquiryService.submitWorkReport({
        period: 'today',
        summaryNotes: promptRes.value || '',
      });
      if (res.success) {
        Swal.fire({
          icon: 'success',
          title: 'Work Report Submitted',
          text: 'Your daily report has been sent to Admin and logged in timeline.',
          timer: 2200,
          showConfirmButton: false,
        });
        loadReport();
      } else {
        Swal.fire({ icon: 'error', title: 'Submission Failed', text: res.message || 'Error' });
      }
    } finally {
      setIsSubmittingReport(false);
    }
  };

  const filteredEmployees =
    viewerRole === 'ADMIN' && roleFilter !== 'ALL'
      ? employees.filter((e) => e.role === roleFilter)
      : employees;

  const totalEmployees = filteredEmployees.length;
  const totalPages = Math.max(1, Math.ceil(totalEmployees / EMPLOYEES_PER_PAGE));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * EMPLOYEES_PER_PAGE;
  const endIndex = Math.min(startIndex + EMPLOYEES_PER_PAGE, totalEmployees);
  const visibleEmployees = filteredEmployees.slice(startIndex, endIndex);

  const getActivityStatusBadge = (status: EmployeeWorkSummary['activityStatus']) => {
    if (status === 'ACTIVE_TODAY') {
      return {
        label: 'Active Today',
        cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        dotCls: 'bg-emerald-500',
      };
    }
    if (status === 'LOW_ACTIVITY') {
      return {
        label: 'Low Activity',
        cls: 'bg-amber-50 text-amber-800 border-amber-200',
        dotCls: 'bg-amber-500',
      };
    }
    return {
      label: 'Inactive / No Updates Today',
      cls: 'bg-rose-50 text-rose-800 border-rose-200',
      dotCls: 'bg-rose-500',
    };
  };

  const formatLastActive = (dt: string | null) => {
    if (!dt) return 'No recorded activity';
    const d = new Date(dt);
    if (isNaN(d.getTime())) return 'No recorded activity';
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const targetActivitiesRoute =
    viewerRole === 'TEAM_LEADER'
      ? '/team-leader/activities'
      : viewerRole === 'MANAGER'
      ? '/manager/activities'
      : '/admin/activities';

  const targetLeadRoutePrefix =
    viewerRole === 'TEAM_LEADER'
      ? '/team-leader/leads'
      : viewerRole === 'MANAGER'
      ? '/manager/leads'
      : '/admin/leads';

  const visibleDrawerActivities = drawerActivities.filter((act) =>
    matchesDrawerMetricFilter(act, drawerFilter)
  );

  return (
    <>
      <Card noPadding>
        {/* Header & Controls */}
        <div className="p-5 sm:px-6 border-b border-edge flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="p-1.5 rounded-lg bg-blue-50 text-brand-primary">
                <Activity className="w-4 h-4" />
              </div>
              <h2 className="text-base sm:text-lg font-bold text-content-primary">{title}</h2>
              {summary && (
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {summary.activeEmployeesCount} Active / {summary.inactiveEmployeesCount} Idle
                </span>
              )}
            </div>
            <p className="text-xs text-content-muted mt-0.5">{subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Period Tabs */}
            <div className="flex flex-wrap items-center gap-1 bg-surface-subtle p-1 rounded-lg border border-edge">
              {PERIOD_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setPeriod(opt.value);
                    setCurrentPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    period === opt.value
                      ? 'bg-brand-primary text-white shadow-xs'
                      : 'text-content-secondary hover:text-content-primary'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {(viewerRole === 'MANAGER' || viewerRole === 'TEAM_LEADER') && (
              <Button
                size="sm"
                variant="primary"
                icon={<Send className="w-3.5 h-3.5" />}
                onClick={handleSubmitManagerDailyReport}
                disabled={isSubmittingReport}
              >
                {isSubmittingReport ? 'Submitting...' : 'Submit Daily Report'}
              </Button>
            )}

            <Button
              size="sm"
              variant="outline"
              icon={<RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
              onClick={loadReport}
              disabled={isLoading}
              className="min-h-[40px] sm:min-h-[32px]"
            >
              Refresh
            </Button>
          </div>
        </div>

        {/* Sub-filters (Custom date + Admin Manager/Role filter) */}
        {(period === 'custom' || viewerRole === 'ADMIN') && (
          <div className="px-4 sm:px-6 py-3 bg-surface-subtle/60 border-b border-edge flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-3 text-xs">
            {period === 'custom' && (
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <Calendar className="w-3.5 h-3.5 text-content-muted shrink-0" />
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="min-h-[40px] sm:min-h-[32px] flex-1 sm:flex-initial px-2 py-1 bg-white border border-edge rounded text-xs"
                />
                <span className="text-content-muted">to</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="min-h-[40px] sm:min-h-[32px] flex-1 sm:flex-initial px-2 py-1 bg-white border border-edge rounded text-xs"
                />
              </div>
            )}

            {viewerRole === 'ADMIN' && (
              <>
                <div className="flex items-center gap-1.5 w-full sm:w-auto">
                  <span className="font-semibold text-content-secondary shrink-0">Role:</span>
                  <select
                    value={roleFilter}
                    onChange={(e) => {
                      setRoleFilter(e.target.value as any);
                      setCurrentPage(1);
                    }}
                    className="min-h-[40px] sm:min-h-[32px] flex-1 sm:flex-initial px-2.5 py-1 bg-white border border-edge rounded text-xs font-semibold"
                  >
                    <option value="ALL">All Roles</option>
                    <option value="SALES">Sales Agents Only</option>
                    <option value="TEAM_LEADER">Team Leaders Only</option>
                    <option value="MANAGER">Managers Only</option>
                  </select>
                </div>

                {managers.length > 0 && (
                  <div className="flex items-center gap-1.5 w-full sm:w-auto">
                    <span className="font-semibold text-content-secondary shrink-0">Team / Manager:</span>
                    <select
                      value={managerFilter}
                      onChange={(e) => {
                        setManagerFilter(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="min-h-[40px] sm:min-h-[32px] flex-1 sm:flex-initial px-2.5 py-1 bg-white border border-edge rounded text-xs font-semibold"
                    >
                      <option value="ALL">All Organization Teams</option>
                      {managers.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}'s Team
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Accountability Table */}
        {isLoading ? (
          <div className="p-6">
            <LoadingState message="Computing per-employee work & call metrics..." rows={3} />
          </div>
        ) : error ? (
          <div className="p-6 text-xs text-red-700 bg-red-50">{error}</div>
        ) : filteredEmployees.length === 0 ? (
          <div className="p-8 text-center text-xs text-content-muted">
            No matching employees found for the selected filter.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-left border-collapse text-xs" data-testid="team-accountability-table">
                <thead>
                  <tr className="bg-surface-table-header border-b border-edge text-[10px] font-bold text-content-muted uppercase tracking-wider">
                    <th className="py-2.5 pl-5 pr-3 min-w-[180px] sticky left-0 z-10 bg-surface-table-header">Employee</th>
                    <th className="py-2.5 px-2 text-center" title="Currently assigned active unique leads">Assigned</th>
                    <th className="py-2.5 px-2 text-center">Calls</th>
                    <th className="py-2.5 px-2 text-center">Connected</th>
                    <th className="py-2.5 px-2 text-center">No Ans / Busy</th>
                    <th className="py-2.5 px-2 text-center">Switched Off</th>
                    <th className="py-2.5 px-2 text-center">Callbacks</th>
                    <th className="py-2.5 px-2 text-center">Meetings</th>
                    <th className="py-2.5 px-2 text-center">Site Visits</th>
                    <th className="py-2.5 px-2 text-center">Deals</th>
                    <th className="py-2.5 px-2 text-center" title="Active unique leads with overdue follow-ups (all dates)">Overdue</th>
                    <th className="py-2.5 px-2.5 min-w-[165px]">Activity Status</th>
                    <th className="py-2.5 pl-2 pr-5 text-right">Audit Log</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-edge-subtle">
                  {visibleEmployees.map((emp) => {
                  const statusBadge = getActivityStatusBadge(emp.activityStatus);
                  const totalMeetings =
                    emp.meetingsCount ??
                    emp.meetingsScheduledCount + emp.meetingsCompletedCount + emp.meetingAgreedCount;
                  const renderActivityCountBtn = (
                    count: number,
                    filterKey: DrawerMetricFilter,
                    activeCls: string,
                    label: string
                  ) =>
                    count > 0 ? (
                      <button
                        type="button"
                        onClick={() => handleOpenEmployeeLog(emp, filterKey)}
                        aria-label={`View ${label} for ${emp.name} (${count})`}
                        title={`View ${count} ${label.toLowerCase()} record${count === 1 ? '' : 's'}`}
                        className={`min-w-[26px] px-1.5 py-0.5 rounded hover:bg-blue-50 hover:underline transition-colors cursor-pointer tabular-nums ${activeCls}`}
                      >
                        {count}
                      </button>
                    ) : (
                      <span className="text-slate-400 font-normal tabular-nums cursor-default">0</span>
                    );
                  return (
                    <tr key={emp.employeeId} className="group even:bg-slate-50/40 hover:bg-surface-table-hover transition-colors">
                      <td className="py-2 pl-5 pr-3 sticky left-0 z-10 bg-surface-card group-even:bg-slate-50/90 group-hover:bg-surface-table-hover">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            data-testid={`employee-name-link-${emp.employeeId}`}
                            onClick={() => navigateToEmployeeDetails(emp)}
                            title={`Open performance details for ${emp.name}`}
                            className="font-bold text-content-primary hover:text-brand-primary hover:underline text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/40 rounded"
                          >
                            {emp.name}
                          </button>
                          <span
                            className={`text-[9px] font-bold uppercase px-1.5 py-0.2 rounded border shrink-0 ${
                              emp.role === 'MANAGER'
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : emp.role === 'TEAM_LEADER'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-sky-50 text-sky-700 border-sky-200'
                            }`}
                          >
                            {emp.role === 'TEAM_LEADER' ? 'TEAM LEADER' : emp.role}
                          </span>
                        </div>
                        <div className="text-[11px] text-content-muted mt-0.5">
                          {emp.managerName
                            ? `Reports to ${emp.managerName}`
                            : emp.role === 'MANAGER'
                            ? 'Team Supervisor'
                            : emp.role === 'TEAM_LEADER'
                            ? 'Team Leader'
                            : 'Direct Admin'}
                        </div>
                      </td>
                      <td className="py-2 px-2 text-center">
                        {typeof emp.assignedLeadsCount === 'number' ? (
                          emp.assignedLeadsCount > 0 ? (
                            <button
                              type="button"
                              data-testid={`employee-assigned-leads-${emp.employeeId}`}
                              onClick={() =>
                                navigateToEmployeeDetails(
                                  emp,
                                  'ACTIVE_LEADS',
                                  'Currently Active Leads'
                                )
                              }
                              aria-label={`View assigned leads for ${emp.name} (${emp.assignedLeadsCount})`}
                              title={`View ${emp.assignedLeadsCount} currently assigned active leads`}
                              className="min-w-[26px] px-1.5 py-0.5 rounded font-semibold text-slate-800 hover:bg-blue-50 hover:text-brand-primary hover:underline transition-colors cursor-pointer tabular-nums"
                            >
                              {emp.assignedLeadsCount}
                            </button>
                          ) : (
                            <span className="text-slate-400 font-normal tabular-nums cursor-default">0</span>
                          )
                        ) : (
                          <span className="text-slate-400 font-normal">—</span>
                        )}
                      </td>
                      <td className="py-2 px-2 text-center">
                        {renderActivityCountBtn(emp.totalCallsLogged, 'CALLS', 'font-extrabold text-brand-primary', 'Calls logged')}
                      </td>
                      <td className="py-2 px-2 text-center">
                        {renderActivityCountBtn(emp.connectedCount, 'CONNECTED', 'font-semibold text-blue-700', 'Connected calls')}
                      </td>
                      <td className="py-2 px-2 text-center">
                        {renderActivityCountBtn(emp.noAnswerBusyCount, 'NO_ANSWER', 'font-semibold text-orange-700', 'No answer / busy calls')}
                      </td>
                      <td className="py-2 px-2 text-center">
                        {renderActivityCountBtn(emp.switchedOffCount, 'SWITCHED_OFF', 'font-semibold text-rose-700', 'Switched off calls')}
                      </td>
                      <td className="py-2 px-2 text-center">
                        {renderActivityCountBtn(emp.callbackRequestedCount, 'CALL_BACK_REQUESTED', 'font-semibold text-amber-700', 'Callbacks')}
                      </td>
                      <td className="py-2 px-2 text-center">
                        {renderActivityCountBtn(totalMeetings, 'MEETINGS', 'font-semibold text-purple-700', 'Meetings')}
                      </td>
                      <td className="py-2 px-2 text-center">
                        {renderActivityCountBtn(emp.siteVisitsCompletedCount, 'SITE_VISITS', 'font-semibold text-indigo-700', 'Site visits')}
                      </td>
                      <td className="py-2 px-2 text-center">
                        {emp.dealsClosedCount > 0 ? (
                          <button
                            type="button"
                            onClick={() =>
                              navigateToEmployeeDetails(emp, 'DEAL_DONE', 'Deal Done')
                            }
                            aria-label={`View completed deals for ${emp.name} (${emp.dealsClosedCount})`}
                            title={`View ${emp.dealsClosedCount} completed deal${emp.dealsClosedCount === 1 ? '' : 's'}`}
                            className="font-bold text-emerald-700 hover:underline px-1.5 py-0.5 rounded hover:bg-emerald-50 cursor-pointer tabular-nums"
                          >
                            {emp.dealsClosedCount}
                          </button>
                        ) : (
                          <span className="text-slate-400 font-normal tabular-nums cursor-default">0</span>
                        )}
                        {emp.totalDealValue > 0 && (
                          <div className="text-[10px] text-emerald-800 font-mono">
                            ₹{(emp.totalDealValue / 100000).toFixed(1)}L
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-2 text-center">
                        {emp.pendingOverdueCount > 0 ? (
                          <button
                            type="button"
                            onClick={() =>
                              navigateToEmployeeDetails(
                                emp,
                                'CURRENTLY_OVERDUE_FOLLOWUPS',
                                'Overdue Follow-ups'
                              )
                            }
                            aria-label={`View overdue follow-ups for ${emp.name} (${emp.pendingOverdueCount})`}
                            title={`View ${emp.pendingOverdueCount} active unique lead${emp.pendingOverdueCount === 1 ? '' : 's'} with overdue follow-ups`}
                            className="px-2 py-0.5 rounded font-bold text-[11px] bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 cursor-pointer tabular-nums"
                          >
                            {emp.pendingOverdueCount}
                          </button>
                        ) : (
                          <span className="text-slate-400 font-normal text-[11px] tabular-nums cursor-default">0</span>
                        )}
                      </td>
                      <td className="py-2 px-2.5">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusBadge.cls}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dotCls}`} />
                          <span>{statusBadge.label}</span>
                        </span>
                        <div className="text-[10px] text-content-muted mt-0.5 flex items-center gap-1">
                          <Clock className="w-2.5 h-2.5" />
                          <span>{formatLastActive(emp.lastActiveAt)}</span>
                        </div>
                      </td>
                      <td className="py-2 pl-2 pr-5 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleOpenEmployeeLog(emp, 'ALL')}
                          className="py-1 px-2.5 text-[11px]"
                        >
                          View Full Log
                        </Button>
                      </td>
                    </tr>
                  );
                })}
                </tbody>
              </table>
            </div>
            {totalPages > 1 && (
              <div
                data-testid="team-accountability-pagination"
                className="px-5 sm:px-6 py-3 border-t border-edge bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <span className="text-content-muted">
                  Showing <strong className="text-content-primary">{startIndex + 1}</strong>–
                  <strong className="text-content-primary">{endIndex}</strong> of{' '}
                  <strong className="text-content-primary">{totalEmployees}</strong> employees
                  {' · '}Page <strong className="text-content-primary">{safeCurrentPage}</strong> of{' '}
                  <strong className="text-content-primary">{totalPages}</strong>
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={safeCurrentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    data-testid="team-accountability-prev-btn"
                  >
                    Previous
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={safeCurrentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    data-testid="team-accountability-next-btn"
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      {/* Slide-over Audit Log Drawer */}
      {drawerEmployee && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={`Activity log for ${drawerEmployee.name}`}
        >
          <div className="bg-surface-card w-full max-w-xl h-full flex flex-col shadow-2xl border-l border-edge animate-in slide-in-from-right duration-200">
            <div className="p-4 px-4 sm:px-5 border-b border-edge flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold text-content-primary flex items-center gap-2">
                  <Users className="w-4 h-4 text-brand-primary shrink-0" />
                  <span className="truncate">{drawerEmployee.name}'s Activity Log</span>
                </h3>
                <p className="text-xs text-content-muted mt-0.5 break-words">
                  {drawerEmployee.role} • {drawerEmployee.totalCallsLogged} calls logged • {drawerEmployee.totalActivitiesCount} events
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  variant="outline"
                  icon={<ExternalLink className="w-3.5 h-3.5" />}
                  onClick={() => {
                    const targetId = drawerEmployee.employeeId;
                    setDrawerEmployee(null);
                    navigate(`${targetActivitiesRoute}?employeeId=${targetId}&period=${period}`);
                  }}
                  className="min-h-[40px] sm:min-h-[34px]"
                >
                  Open Full Page
                </Button>
                <button
                  type="button"
                  onClick={() => setDrawerEmployee(null)}
                  aria-label="Close activity log drawer"
                  className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-content-subtle hover:text-content-primary hover:bg-slate-200/70 rounded-md cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3 custom-scrollbar">
              {drawerFilter !== 'ALL' && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-blue-50 border border-blue-200 text-xs">
                  <span className="font-semibold text-blue-900">
                    Filtered: {DRAWER_FILTER_LABELS[drawerFilter]} ({visibleDrawerActivities.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => handleOpenEmployeeLog(drawerEmployee, 'ALL')}
                    className="text-brand-primary font-semibold hover:underline cursor-pointer"
                  >
                    Show All
                  </button>
                </div>
              )}
              {isLoadingDrawer ? (
                <LoadingState message="Fetching chronological activity records..." rows={4} />
              ) : visibleDrawerActivities.length === 0 ? (
                <div className="py-12 text-center text-xs text-content-muted space-y-2">
                  <AlertTriangle className="w-7 h-7 text-amber-400 mx-auto" />
                  <p>
                    No {drawerFilter === 'ALL' ? '' : `${DRAWER_FILTER_LABELS[drawerFilter].toLowerCase()} `}
                    activities recorded for {drawerEmployee.name} in this period.
                  </p>
                </div>
              ) : (
                visibleDrawerActivities.map((act, idx) => {
                  const outcomeMeta = getFollowUpOutcomeMeta(act.outcome);
                  return (
                    <div
                      key={act.id || act._id || idx}
                      className="p-3.5 rounded-xl border border-edge bg-surface-subtle/50 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-brand-primary border border-blue-200 text-[10px] font-bold uppercase">
                            {String(act.type || 'ACTIVITY').replace(/_/g, ' ')}
                          </span>
                          {outcomeMeta && (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${outcomeMeta.badgeCls}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${outcomeMeta.dotCls}`} />
                              {outcomeMeta.label}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-content-muted flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {act.createdAt ? new Date(act.createdAt).toLocaleString('en-IN') : 'N/A'}
                        </span>
                      </div>

                      <p className="text-content-primary leading-relaxed">{act.note}</p>

                      {act.enquiry && (
                        <div className="flex items-center justify-between pt-1.5 border-t border-edge/60 text-[11px]">
                          <span className="text-content-muted">
                            Lead: <strong className="text-content-secondary">{act.enquiry.name}</strong>
                            {act.enquiry.projectName ? ` (${act.enquiry.projectName})` : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setDrawerEmployee(null);
                              navigate(`${targetLeadRoutePrefix}/${act.enquiry.id}/workflow`);
                            }}
                            className="text-brand-primary font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <PhoneCall className="w-3 h-3" />
                            Open Lead
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
