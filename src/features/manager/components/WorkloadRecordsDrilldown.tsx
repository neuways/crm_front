import React, { useEffect, useState, useCallback, useRef, useContext } from 'react';
import { AuthContext } from '../../../context/AuthContext.js';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Inbox,
  Phone,
  RefreshCw,
  RotateCcw,
  Search,
  X
} from 'lucide-react';
import { Button } from '../../../components/ui/Button.js';
import { enquiryService } from '../../../services/enquiry.service.js';
import { LeadHierarchyDisplay } from '../../../components/ui/LeadHierarchyDisplay.js';
import { LeadMobileContactActions } from '../../../components/ui/LeadMobileContactActions.js';
import type { DashboardPeriod } from '../../sales-dashboard/types/dashboard.types.js';
import type {
  AgentWorkloadCategory,
  AgentWorkloadRecordItem,
  AgentWorkloadRecordsData
} from '../../../types/enquiry.types.js';

export interface WorkloadCategoryMeta {
  category: AgentWorkloadCategory;
  label: string;
  description: string;
  badgeClass: string;
}

export const WORKLOAD_CATEGORY_META: Record<AgentWorkloadCategory, WorkloadCategoryMeta> = {
  ACTIVE_LEADS: {
    category: 'ACTIVE_LEADS',
    label: 'Active Leads',
    description: 'Currently active pipeline leads in progress',
    badgeClass: 'bg-blue-50 text-brand-primary border border-blue-200'
  },
  TODAY_LEADS: {
    category: 'TODAY_LEADS',
    label: "Today's Leads",
    description: "Today's logged interactions and deal confirmations using CRM Today's Leads logic",
    badgeClass: 'bg-indigo-50 text-indigo-700 border border-indigo-200'
  },
  FOLLOW_UP_STAGE: {
    category: 'FOLLOW_UP_STAGE',
    label: 'Follow-up Stage Leads',
    description: 'Active leads currently in Stage 01 · Follow-up',
    badgeClass: 'bg-blue-50 text-blue-700 border border-blue-200'
  },
  MEETING_STAGE: {
    category: 'MEETING_STAGE',
    label: 'Meeting Stage Leads',
    description: 'Active leads currently in Stage 02 · Meeting Plan',
    badgeClass: 'bg-purple-50 text-purple-700 border border-purple-200'
  },
  SITE_VISIT_STAGE: {
    category: 'SITE_VISIT_STAGE',
    label: 'Site Visit Stage Leads',
    description: 'Active leads currently in Stage 03 · Site Visit Plan',
    badgeClass: 'bg-amber-50 text-amber-700 border border-amber-200'
  },
  PENDING_TASKS: {
    category: 'PENDING_TASKS',
    label: 'Pending Tasks',
    description: 'Due/overdue active follow-up tasks and pending untracked milestones',
    badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200'
  },
  FUTURE_TASKS: {
    category: 'FUTURE_TASKS',
    label: 'Future Tasks',
    description: 'Upcoming scheduled tasks and planned future milestones',
    badgeClass: 'bg-slate-100 text-slate-700 border border-slate-200'
  },
  COMPLETED_DEALS: {
    category: 'COMPLETED_DEALS',
    label: 'Completed Deals',
    description: 'Confirmed won deals closed successfully',
    badgeClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200'
  },
  REJECTED_LOST: {
    category: 'REJECTED_LOST',
    label: 'Rejected / Lost Deals',
    description: 'Closed enquiries marked as Rejected or Deal Lost with full closure history',
    badgeClass: 'bg-red-50 text-red-700 border border-red-200'
  }
};

const CLOSURE_TYPE_FILTER_OPTIONS = [
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'DEAL_LOST', label: 'Deal Lost' },
  { value: 'BOOKED_OUTER_SIDE', label: 'Booked Outer Side' },
  { value: 'JUNK', label: 'Junk' }
];

const WORKFLOW_STAGE_FILTER_OPTIONS = [
  { value: 'FOLLOW_UP', label: 'Follow-up' },
  { value: 'MEETING_PLAN', label: 'Meeting Plan' },
  { value: 'SITE_VISIT_PLAN', label: 'Site Visit Plan' }
];

const TODAY_STAGE_KEY_OPTIONS = [
  { value: 'NO_ANSWER', label: 'No Answer' },
  { value: 'CALL_BACK_REQUESTED', label: 'Call Back Requested' },
  { value: 'CONNECTED', label: 'Connected & Discussed' },
  { value: 'DETAILS_SHARED', label: 'Details Shared' },
  { value: 'MEETING_SCHEDULED', label: 'Meeting Planned' },
  { value: 'MEETING_DONE', label: 'Meeting Done' },
  { value: 'SITE_VISIT_PLANNED', label: 'Site Visit Planned' },
  { value: 'SITE_VISIT_COMPLETED', label: 'Site Visit Done' },
  { value: 'NEGOTIATION', label: 'Negotiation' },
  { value: 'DEAL_DONE', label: 'Deal Done' }
];

const TASK_PURPOSE_OPTIONS = [
  { value: 'CALL', label: 'Call' },
  { value: 'WHATSAPP', label: 'WhatsApp' },
  { value: 'EMAIL', label: 'Email' },
  { value: 'MEETING', label: 'Meeting' },
  { value: 'SITE_VISIT', label: 'Site Visit' },
  { value: 'OTHER', label: 'Other' }
];

const TASK_STATUS_OPTIONS = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'RESCHEDULED', label: 'Rescheduled' }
];

const OUTCOME_FILTER_OPTIONS = [
  { value: 'CONNECTED', label: 'Connected' },
  { value: 'DETAILS_SHARED', label: 'Details Shared' },
  { value: 'NO_ANSWER', label: 'No Answer' },
  { value: 'SWITCHED_OFF', label: 'Switched Off' },
  { value: 'CALL_BACK_REQUESTED', label: 'Call Back Requested' },
  { value: 'MEETING_SCHEDULED', label: 'Meeting Scheduled' },
  { value: 'MEETING_DONE', label: 'Meeting Done' },
  { value: 'SITE_VISIT_PLANNED', label: 'Site Visit Planned' },
  { value: 'SITE_VISIT_COMPLETED', label: 'Site Visit Completed' },
  { value: 'NEGOTIATION', label: 'Negotiation' },
  { value: 'OTHER', label: 'Other' }
];

const formatCurrencyINR = (amount?: number): string => {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(amount);
};

const formatDateTimeDisplay = (iso?: string, timeZone = 'Asia/Kolkata'): string => {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString('en-IN', {
    timeZone,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
};

const formatDateOnlyDisplay = (dateStr?: string): string => {
  if (!dateStr) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return dateStr;
  const dateObj = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return dateObj.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

export interface WorkloadRecordsDrilldownProps {
  agentId: string;
  agentName: string;
  category: AgentWorkloadCategory;
  scope?: 'AGENT' | 'TEAM';
  backButtonLabel?: string;
  showFullTeamManagementButton?: boolean;
  period?: DashboardPeriod;
  refreshToken?: number;
  onBack: () => void;
  onNavigate: (path: string) => void;
  onParentRefresh?: () => void;
}

export const WorkloadRecordsDrilldown: React.FC<WorkloadRecordsDrilldownProps> = ({
  agentId,
  agentName,
  category,
  scope = 'AGENT',
  backButtonLabel = 'Back to Sales Team Workload Snapshot',
  showFullTeamManagementButton = true,
  period,
  refreshToken = 0,
  onBack,
  onNavigate,
  onParentRefresh
}) => {
  const auth = useContext(AuthContext);
  const isTeamLeader = auth?.user?.role === 'TEAM_LEADER';
  const meta = WORKLOAD_CATEGORY_META[category];

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [teamAgentFilter, setTeamAgentFilter] = useState('');
  const [stageFilter, setStageFilter] = useState('');
  const [stageKeyFilter, setStageKeyFilter] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [purposeFilter, setPurposeFilter] = useState('');
  const [taskStatusFilter, setTaskStatusFilter] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState('');
  const [closureTypeFilter, setClosureTypeFilter] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [data, setData] = useState<AgentWorkloadRecordsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const requestSeqRef = useRef(0);

  // Reset filters and page when switching agent, scope, category, or period
  useEffect(() => {
    setData(null);
    setError(null);
    setSearchInput('');
    setDebouncedSearch('');
    setTeamAgentFilter('');
    setStageFilter('');
    setStageKeyFilter('');
    setProjectFilter('');
    setPurposeFilter('');
    setTaskStatusFilter('');
    setOutcomeFilter('');
    setClosureTypeFilter('');
    setPage(1);
  }, [agentId, category, scope, period]);

  // Debounce search text
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const fetchRecords = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const commonParams = {
        category,
        search: debouncedSearch || undefined,
        stage: stageFilter || undefined,
        stageKey: stageKeyFilter || undefined,
        project: projectFilter || undefined,
        purpose: purposeFilter || undefined,
        taskStatus: taskStatusFilter || undefined,
        outcome: outcomeFilter || undefined,
        closureType: closureTypeFilter || undefined,
        ...(period ? { period } : {}),
        page,
        limit
      };
      const response =
        scope === 'TEAM'
          ? await enquiryService.getTeamWorkloadRecords({
              ...commonParams,
              agentId: teamAgentFilter || undefined
            })
          : await enquiryService.getTeamMemberWorkloadRecords(agentId, commonParams);
      if (seq !== requestSeqRef.current) return;
      if (response.success && response.data) {
        setData(response.data);
      } else {
        setData(null);
        setError(response.message || 'Unable to load agent workload records.');
      }
    } catch (err: unknown) {
      if (seq !== requestSeqRef.current) return;
      setData(null);
      const msg = err instanceof Error ? err.message : 'Unable to load agent workload records.';
      setError(msg);
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [
    agentId,
    scope,
    category,
    teamAgentFilter,
    debouncedSearch,
    stageFilter,
    stageKeyFilter,
    projectFilter,
    purposeFilter,
    taskStatusFilter,
    outcomeFilter,
    closureTypeFilter,
    period,
    page,
    limit
  ]);

  useEffect(() => {
    void fetchRecords();
  }, [fetchRecords, refreshToken]);

  const hasActiveFilters = Boolean(
    debouncedSearch ||
      searchInput.trim() ||
      teamAgentFilter ||
      stageFilter ||
      stageKeyFilter ||
      projectFilter ||
      purposeFilter ||
      taskStatusFilter ||
      outcomeFilter ||
      closureTypeFilter
  );

  const handleResetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setTeamAgentFilter('');
    setStageFilter('');
    setStageKeyFilter('');
    setProjectFilter('');
    setPurposeFilter('');
    setTaskStatusFilter('');
    setOutcomeFilter('');
    setClosureTypeFilter('');
    setPage(1);
  };

  const handleOpenRecord = (item: AgentWorkloadRecordItem) => {
    if (category === 'COMPLETED_DEALS') {
      if (isTeamLeader) {
        onNavigate(`/team-leader/completed-deals/${item.enquiryId}`);
      } else {
        onNavigate(`/manager/completed-deals/${item.enquiryId}`);
      }
      return;
    }
    if (isTeamLeader) {
      onNavigate(`/team-leader/leads/${item.enquiryId}/workflow`);
    } else {
      onNavigate(`/manager/leads/${item.enquiryId}/workflow`);
    }
  };

  const resolvedAgentName = scope === 'TEAM' ? agentName || 'Sales Team' : data?.agent?.name || agentName;
  const businessTz = data?.businessTimezone || 'Asia/Kolkata';
  const items = data?.items || [];
  const unfilteredTotal = data?.unfilteredTotal ?? 0;
  const pagination = data?.pagination || { page: 1, limit, total: 0, totalPages: 1 };
  const availableProjects = data?.availableProjects || [];
  const availableAgents = data?.availableAgents || [];

  const showStageFilter =
    category === 'ACTIVE_LEADS' || category === 'PENDING_TASKS' || category === 'FUTURE_TASKS';
  const showTodayStageFilter = category === 'TODAY_LEADS';
  const showTaskFilters = category === 'PENDING_TASKS' || category === 'FUTURE_TASKS';
  const showOutcomeFilter =
    category === 'ACTIVE_LEADS' ||
    category === 'FOLLOW_UP_STAGE' ||
    category === 'MEETING_STAGE' ||
    category === 'SITE_VISIT_STAGE';
  const showClosureFilter = category === 'REJECTED_LOST';

  const startItem = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endItem = Math.min(pagination.total, pagination.page * pagination.limit);

  const renderDetailColumns = (item: AgentWorkloadRecordItem) => {
    if (category === 'TODAY_LEADS') {
      return (
        <>
          <td className="py-3 px-3">
            <div className="flex flex-col gap-1">
              <span className="inline-flex items-center self-start px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                {item.todayStageLabel || item.lastFollowUpOutcomeLabel || item.currentStageLabel}
              </span>
              {item.todayActivityAt && (
                <span className="text-[11px] text-content-muted flex items-center gap-1">
                  <Clock className="w-3 h-3 shrink-0" />
                  {formatDateTimeDisplay(item.todayActivityAt, businessTz)}
                </span>
              )}
            </div>
          </td>
          <td className="py-3 px-3 max-w-xs">
            <p className="text-xs text-content-secondary line-clamp-2">
              {item.todayActivityNote || item.remark || '—'}
            </p>
          </td>
        </>
      );
    }

    if (category === 'PENDING_TASKS' || category === 'FUTURE_TASKS') {
      return (
        <>
          <td className="py-3 px-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-surface-subtle text-content-primary border border-edge">
                {item.taskPurpose ? item.taskPurpose.replace('_', ' ') : 'Task'}
              </span>
              {item.taskStatus && (
                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                  {item.taskStatus.replace('_', ' ')}
                </span>
              )}
              {item.isUntrackedMilestone && (
                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                  Milestone
                </span>
              )}
            </div>
            {item.remark && (
              <p className="text-[11px] text-content-muted mt-1 line-clamp-1 max-w-xs">
                {item.remark}
              </p>
            )}
          </td>
          <td className="py-3 px-3">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-semibold text-content-primary flex items-center gap-1">
                <Calendar className="w-3 h-3 text-content-muted shrink-0" />
                {formatDateOnlyDisplay(item.scheduledDate)}
                {item.scheduledTime ? ` · ${item.scheduledTime}` : ''}
              </span>
              {item.isOverdue && category === 'PENDING_TASKS' && (
                <span className="inline-flex self-start px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                  Overdue
                </span>
              )}
            </div>
          </td>
        </>
      );
    }

    if (category === 'COMPLETED_DEALS') {
      return (
        <>
          <td className="py-3 px-3">
            <div className="font-bold text-emerald-700 text-xs sm:text-sm">
              {formatCurrencyINR(item.dealPrice)}
            </div>
            <div className="text-[11px] text-content-muted">
              {[item.propertyType, item.unitSize].filter(Boolean).join(' · ') || 'Confirmed Deal'}
            </div>
          </td>
          <td className="py-3 px-3 max-w-xs">
            <div className="text-xs font-medium text-content-primary flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              {formatDateTimeDisplay(item.confirmedAt, businessTz)}
            </div>
            {item.dealRemarks && (
              <p className="text-[11px] text-content-muted mt-0.5 line-clamp-1">
                {item.dealRemarks}
              </p>
            )}
          </td>
        </>
      );
    }

    if (category === 'REJECTED_LOST') {
      const closureLabel =
        item.closureType === 'DEAL_LOST'
          ? 'Deal Lost'
          : item.closureType === 'BOOKED_OUTER_SIDE'
            ? 'Booked Outer Side'
            : item.closureType === 'JUNK'
              ? 'Junk'
              : 'Rejected';
      const closureBadge =
        item.closureType === 'DEAL_LOST'
          ? 'bg-orange-50 text-orange-700 border border-orange-200'
          : 'bg-red-50 text-red-700 border border-red-200';
      return (
        <>
          <td className="py-3 px-3 max-w-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${closureBadge}`}>
                {closureLabel}
              </span>
              {item.closureReason && (
                <span className="text-xs font-medium text-content-primary">
                  {item.closureReason}
                </span>
              )}
            </div>
            {(item.closedRemarks || item.remark) && (
              <p className="text-[11px] text-content-muted mt-1 line-clamp-1">
                {item.closedRemarks || item.remark}
              </p>
            )}
          </td>
          <td className="py-3 px-3 text-xs text-content-muted whitespace-nowrap">
            <div className="font-medium text-content-primary">
              {formatDateTimeDisplay(item.closedAt || item.updatedAt, businessTz)}
            </div>
            {item.previousStage && (
              <div className="text-[11px] text-content-muted">From: {item.previousStage}</div>
            )}
          </td>
        </>
      );
    }

    // ACTIVE_LEADS & stage categories default
    return (
      <>
        <td className="py-3 px-3 max-w-xs">
          {item.lastFollowUpOutcomeLabel ? (
            <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-surface-subtle text-content-primary border border-edge">
              {item.lastFollowUpOutcomeLabel}
            </span>
          ) : (
            <span className="text-xs text-content-muted">No outcome logged</span>
          )}
          {item.remark && (
            <p className="text-[11px] text-content-muted mt-1 line-clamp-1">{item.remark}</p>
          )}
        </td>
        <td className="py-3 px-3 text-xs text-content-muted whitespace-nowrap">
          {item.nextFollowUpDate ? (
            <div>
              <span className="font-medium text-content-primary">
                {formatDateOnlyDisplay(item.nextFollowUpDate)}
              </span>
              {item.nextFollowUpTime && (
                <div className="text-[11px] text-content-muted">{item.nextFollowUpTime}</div>
              )}
            </div>
          ) : (
            <span>Updated {formatDateTimeDisplay(item.updatedAt || item.createdAt, businessTz)}</span>
          )}
        </td>
      </>
    );
  };

  return (
    <div data-testid="workload-records-drilldown">
      {/* Drilldown Header */}
      <div className="p-4 sm:px-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 border-b border-edge bg-surface-card">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={onBack}
              icon={<ArrowLeft className="w-3.5 h-3.5" />}
            >
              {backButtonLabel}
            </Button>
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${meta.badgeClass}`}>
              {meta.label}
            </span>
            {data && !error && (
              <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-surface-subtle text-content-primary border border-edge">
                {hasActiveFilters
                  ? `${pagination.total} of ${unfilteredTotal}`
                  : `${unfilteredTotal} ${unfilteredTotal === 1 ? 'record' : 'records'}`}
              </span>
            )}
          </div>
          <div>
            <h3 className="text-base font-bold text-content-primary">
              {resolvedAgentName} — {meta.label}
            </h3>
            <p className="text-xs text-content-muted mt-0.5">
              {meta.description} ·{' '}
              {scope === 'TEAM'
                ? 'Scoped strictly to active Sales Agents on your team'
                : `Filtered exclusively to ${resolvedAgentName}`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-center">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              void fetchRecords();
              if (onParentRefresh) onParentRefresh();
            }}
            disabled={loading}
            icon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
          >
            Refresh
          </Button>
          {showFullTeamManagementButton && (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                onNavigate(isTeamLeader ? '/team-leader/team-performance' : '/manager/team-performance')
              }
              icon={<ArrowRight className="w-3.5 h-3.5" />}
            >
              Team Performance
            </Button>
          )}
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="px-4 sm:px-6 py-3 bg-surface-subtle/50 border-b border-edge flex flex-col gap-2.5">
        <div className="flex flex-col md:flex-row gap-2.5 md:items-center">
          <div className="relative flex-1 w-full md:min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-content-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={`Search ${meta.label.toLowerCase()} for ${resolvedAgentName}...`}
              aria-label="Search workload records"
              className="min-h-[40px] w-full pl-8 pr-8 py-2 text-xs sm:text-sm bg-surface-card border border-edge rounded-lg text-content-primary placeholder:text-content-muted focus:outline-none focus:ring-2 focus:ring-brand-primary/30 focus:border-brand-primary"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setDebouncedSearch('');
                  setPage(1);
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-content-muted hover:text-content-primary cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full md:w-auto">
            {scope === 'TEAM' && availableAgents.length > 0 && (
              <select
                value={teamAgentFilter}
                onChange={(e) => {
                  setTeamAgentFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by sales agent"
                className="min-h-[40px] w-full sm:w-auto px-2.5 py-2 text-xs bg-surface-card border border-edge rounded-lg text-content-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
              >
                <option value="">All Team Agents</option>
                {availableAgents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            )}

            {showStageFilter && (
              <select
                value={stageFilter}
                onChange={(e) => {
                  setStageFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by workflow stage"
                className="min-h-[40px] w-full sm:w-auto px-2.5 py-2 text-xs bg-surface-card border border-edge rounded-lg text-content-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
              >
                <option value="">All Workflow Stages</option>
                {WORKFLOW_STAGE_FILTER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}

            {showTodayStageFilter && (
              <select
                value={stageKeyFilter}
                onChange={(e) => {
                  setStageKeyFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by today's stage"
                className="px-2.5 py-1.5 text-xs bg-surface-card border border-edge rounded-lg text-content-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
              >
                <option value="">All Interaction Stages</option>
                {TODAY_STAGE_KEY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}

            {showTaskFilters && (
              <>
                <select
                  value={purposeFilter}
                  onChange={(e) => {
                    setPurposeFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter by task purpose"
                  className="px-2.5 py-1.5 text-xs bg-surface-card border border-edge rounded-lg text-content-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
                >
                  <option value="">All Task Types</option>
                  {TASK_PURPOSE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                <select
                  value={taskStatusFilter}
                  onChange={(e) => {
                    setTaskStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter by task status"
                  className="px-2.5 py-1.5 text-xs bg-surface-card border border-edge rounded-lg text-content-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
                >
                  <option value="">All Task Statuses</option>
                  {TASK_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </>
            )}

            {showOutcomeFilter && (
              <select
                value={outcomeFilter}
                onChange={(e) => {
                  setOutcomeFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by last outcome"
                className="px-2.5 py-1.5 text-xs bg-surface-card border border-edge rounded-lg text-content-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
              >
                <option value="">All Outcomes</option>
                {OUTCOME_FILTER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}

            {showClosureFilter && (
              <select
                value={closureTypeFilter}
                onChange={(e) => {
                  setClosureTypeFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by closure type"
                className="px-2.5 py-1.5 text-xs bg-surface-card border border-edge rounded-lg text-content-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
              >
                <option value="">All Closure Types</option>
                {CLOSURE_TYPE_FILTER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}

            <select
              value={projectFilter}
              onChange={(e) => {
                setProjectFilter(e.target.value);
                setPage(1);
              }}
              disabled={availableProjects.length === 0}
              aria-label="Filter by project"
              className="px-2.5 py-1.5 text-xs bg-surface-card border border-edge rounded-lg text-content-primary disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
            >
              <option value="">All Projects</option>
              {availableProjects.map((proj) => (
                <option key={proj} value={proj}>
                  {proj}
                </option>
              ))}
            </select>

            <select
              value={limit}
              onChange={(e) => {
                setLimit(Number(e.target.value) || 10);
                setPage(1);
              }}
              aria-label="Rows per page"
              className="px-2.5 py-1.5 text-xs bg-surface-card border border-edge rounded-lg text-content-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
            >
              <option value={10}>10 / page</option>
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
            </select>

            {hasActiveFilters && (
              <Button
                size="sm"
                variant="ghost"
                onClick={handleResetFilters}
                icon={<RotateCcw className="w-3.5 h-3.5" />}
              >
                Reset Filters
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Body States */}
      {loading && !data ? (
        <div className="p-8 text-center text-xs text-content-muted">
          Loading {meta.label.toLowerCase()} for {resolvedAgentName}...
        </div>
      ) : error ? (
        <div className="p-8 text-center flex flex-col items-center gap-3">
          <p className="text-sm font-medium text-red-700">{error}</p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="primary" onClick={() => void fetchRecords()}>
              Retry
            </Button>
            <Button size="sm" variant="outline" onClick={onBack}>
              {backButtonLabel}
            </Button>
          </div>
        </div>
      ) : unfilteredTotal === 0 ? (
        <div className="p-10 text-center flex flex-col items-center gap-3" data-testid="workload-empty-state">
          <div className="w-11 h-11 rounded-full bg-surface-subtle border border-edge flex items-center justify-center text-content-muted">
            <Inbox className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-content-primary">
              No {meta.label} for {resolvedAgentName}
            </h4>
            <p className="text-xs text-content-muted mt-1 max-w-md mx-auto">
              There are currently 0 {meta.label.toLowerCase()} records matching CRM rules for{' '}
              {resolvedAgentName}.
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={onBack}
            icon={<ArrowLeft className="w-3.5 h-3.5" />}
          >
            {backButtonLabel}
          </Button>
        </div>
      ) : items.length === 0 ? (
        <div className="p-10 text-center flex flex-col items-center gap-3" data-testid="workload-filtered-empty-state">
          <div className="w-11 h-11 rounded-full bg-surface-subtle border border-edge flex items-center justify-center text-content-muted">
            <Search className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-content-primary">
              No matching {meta.label.toLowerCase()} found
            </h4>
            <p className="text-xs text-content-muted mt-1">
              {resolvedAgentName} has {unfilteredTotal} total {meta.label.toLowerCase()}, but none match your active search or filters.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button
              size="sm"
              variant="primary"
              onClick={handleResetFilters}
              icon={<RotateCcw className="w-3.5 h-3.5" />}
            >
              Reset Filters
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={onBack}
              icon={<ArrowLeft className="w-3.5 h-3.5" />}
            >
              {backButtonLabel}
            </Button>
          </div>
        </div>
      ) : (
        <>
          {/* Desktop & Tablet Table */}
          <div className="hidden md:block overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-surface-table-header border-b border-edge text-[11px] font-bold text-content-muted uppercase tracking-wider">
                  <th className="py-3 px-6">Lead &amp; Project</th>
                  {scope === 'TEAM' && <th className="py-3 px-3">Sales Agent</th>}
                  <th className="py-3 px-3">Stage</th>
                  <th className="py-3 px-3">
                    {category === 'TODAY_LEADS'
                      ? "Today's Interaction"
                      : category === 'PENDING_TASKS' || category === 'FUTURE_TASKS'
                        ? 'Task Details'
                        : category === 'COMPLETED_DEALS'
                          ? 'Deal Value'
                          : category === 'REJECTED_LOST'
                            ? 'Closure & Reason'
                            : 'Last Outcome'}
                  </th>
                  <th className="py-3 px-3">
                    {category === 'TODAY_LEADS'
                      ? 'Activity Note'
                      : category === 'PENDING_TASKS' || category === 'FUTURE_TASKS'
                        ? 'Scheduled Date'
                        : category === 'COMPLETED_DEALS'
                          ? 'Confirmed At'
                          : category === 'REJECTED_LOST'
                            ? 'Closed Date'
                            : 'Next Follow-up / Updated'}
                  </th>
                  <th className="py-3 px-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-edge-subtle">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-surface-table-hover transition-colors">
                    <td className="py-3 px-6">
                      <div className="font-semibold text-content-primary">{item.customerName}</div>
                      <div className="text-[11px] text-content-muted font-mono flex items-center gap-1 mt-0.5">
                        <Phone className="w-3 h-3 shrink-0" />
                        {item.mobile ? (
                          <LeadMobileContactActions
                            displayMobile={item.mobile}
                            rawMobile={item.mobile}
                            normalizedMobile={item.normalizedMobile}
                            leadName={item.customerName}
                            triggerClassName="text-[11px] font-mono text-content-secondary font-semibold"
                          />
                        ) : (
                          <span>—</span>
                        )}
                      </div>
                      {item.projectName && (
                        <div className="text-[11px] text-content-secondary flex items-center gap-1 mt-0.5">
                          <Building2 className="w-3 h-3 shrink-0 text-content-muted" />
                          <span>{item.projectName}</span>
                        </div>
                      )}
                    </td>
                    {scope === 'TEAM' && (
                      <td className="py-3 px-3">
                        <LeadHierarchyDisplay lead={item} variant="stacked" unassignedText="Unassigned" />
                      </td>
                    )}
                    <td className="py-3 px-3">
                      <div className="flex flex-col gap-1 items-start">
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-surface-subtle text-content-primary border border-edge">
                          {item.currentStageLabel}
                        </span>
                        {typeof item.journeyProgress === 'number' && item.journeyProgress > 0 && (
                          <span className="text-[10px] font-medium text-content-muted">
                            {item.journeyProgress}% {item.journeyProgressStage || ''}
                          </span>
                        )}
                        {item.isDoNotContact && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                            DNC
                          </span>
                        )}
                      </div>
                    </td>
                    {renderDetailColumns(item)}
                    <td className="py-3 px-6 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleOpenRecord(item)}
                        icon={<ExternalLink className="w-3.5 h-3.5" />}
                        className="py-1 px-2 text-xs"
                      >
                        {category === 'COMPLETED_DEALS' ? 'View Deal' : 'Open Lead'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Responsive Cards */}
          <div className="md:hidden divide-y divide-edge-subtle">
            {items.map((item) => (
              <div key={item.id} className="p-4 flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm text-content-primary">
                      {item.customerName}
                    </div>
                    <div className="text-xs text-content-muted font-mono mt-0.5">
                      {item.mobile ? (
                        <LeadMobileContactActions
                          displayMobile={item.mobile}
                          rawMobile={item.mobile}
                          normalizedMobile={item.normalizedMobile}
                          leadName={item.customerName}
                          triggerClassName="text-xs font-mono text-brand-primary font-semibold min-h-[32px] inline-flex items-center"
                        />
                      ) : (
                        '—'
                      )}
                    </div>
                    {item.projectName && (
                      <div className="text-xs text-content-secondary mt-0.5">{item.projectName}</div>
                    )}
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-surface-subtle text-content-primary border border-edge shrink-0">
                    {item.currentStageLabel}
                  </span>
                </div>

                {category === 'TODAY_LEADS' && (
                  <div className="text-xs text-content-secondary space-y-1">
                    <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                      {item.todayStageLabel || item.currentStageLabel}
                    </span>
                    {item.todayActivityAt && (
                      <div className="text-[11px] text-content-muted">
                        {formatDateTimeDisplay(item.todayActivityAt, businessTz)}
                      </div>
                    )}
                    {item.todayActivityNote && <p className="text-xs">{item.todayActivityNote}</p>}
                  </div>
                )}

                {(category === 'PENDING_TASKS' || category === 'FUTURE_TASKS') && (
                  <div className="text-xs text-content-secondary space-y-1">
                    <div className="flex flex-wrap gap-1.5">
                      <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-surface-subtle border border-edge">
                        {item.taskPurpose ? item.taskPurpose.replace('_', ' ') : 'Task'}
                      </span>
                      {item.taskStatus && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                          {item.taskStatus.replace('_', ' ')}
                        </span>
                      )}
                      {item.isOverdue && category === 'PENDING_TASKS' && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                          Overdue
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-medium text-content-primary">
                      {formatDateOnlyDisplay(item.scheduledDate)}
                      {item.scheduledTime ? ` · ${item.scheduledTime}` : ''}
                    </div>
                  </div>
                )}

                {category === 'COMPLETED_DEALS' && (
                  <div className="text-xs space-y-0.5">
                    <div className="font-bold text-emerald-700">
                      {formatCurrencyINR(item.dealPrice)}
                    </div>
                    <div className="text-content-muted">
                      Confirmed: {formatDateTimeDisplay(item.confirmedAt, businessTz)}
                    </div>
                  </div>
                )}

                    {scope === 'TEAM' && (
                      <div className="text-xs text-content-secondary">
                        <LeadHierarchyDisplay lead={item} variant="inline" unassignedText="Unassigned" />
                      </div>
                    )}

                    {(category === 'ACTIVE_LEADS' ||
                      category === 'FOLLOW_UP_STAGE' ||
                      category === 'MEETING_STAGE' ||
                      category === 'SITE_VISIT_STAGE') && (
                      <div className="text-xs text-content-secondary space-y-0.5">
                        {item.lastFollowUpOutcomeLabel && (
                          <div className="font-medium">{item.lastFollowUpOutcomeLabel}</div>
                        )}
                        {item.remark && <p className="text-content-muted">{item.remark}</p>}
                      </div>
                    )}

                    {category === 'REJECTED_LOST' && (
                      <div className="text-xs text-content-secondary space-y-0.5">
                        <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200">
                          {item.closureType === 'DEAL_LOST' ? 'Deal Lost' : item.closureType || 'Rejected'}
                        </span>
                        {item.closureReason && (
                          <div className="font-medium text-content-primary">{item.closureReason}</div>
                        )}
                        {item.closedAt && (
                          <div className="text-[11px] text-content-muted">
                            {formatDateTimeDisplay(item.closedAt, businessTz)}
                          </div>
                        )}
                      </div>
                    )}

                <div className="pt-1 flex justify-end">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleOpenRecord(item)}
                    icon={<ExternalLink className="w-3.5 h-3.5" />}
                  >
                    {category === 'COMPLETED_DEALS' ? 'View Deal' : 'Open Lead'}
                  </Button>
                </div>
              </div>
            ))}
          </div>

          {/* Pagination Footer */}
          <div className="px-4 sm:px-6 py-3 border-t border-edge bg-surface-subtle/30 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-content-muted">
            <div>
              Showing <span className="font-semibold text-content-primary">{startItem}</span>–
              <span className="font-semibold text-content-primary">{endItem}</span> of{' '}
              <span className="font-semibold text-content-primary">{pagination.total}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                disabled={pagination.page <= 1 || loading}
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                icon={<ChevronLeft className="w-3.5 h-3.5" />}
              >
                Prev
              </Button>
              <span className="px-2 font-medium text-content-primary">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={pagination.page >= pagination.totalPages || loading}
                onClick={() => setPage((prev) => Math.min(pagination.totalPages, prev + 1))}
                icon={<ChevronRight className="w-3.5 h-3.5" />}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
