import React, { useState, useMemo, useEffect, useContext } from "react";
import Swal from "sweetalert2";
import {
  SlidersHorizontal,
  Download,
  ChevronLeft,
  ChevronRight,
  Calendar,
  CalendarCheck,
  UserCheck,
  RotateCcw,
} from "lucide-react";
import { Card } from "../../../components/ui/Card.js";
import { Button } from "../../../components/ui/Button.js";
import { StatusBadge } from "../../../components/ui/StatusBadge.js";
import { LoadingState } from "../../../components/ui/LoadingState.js";
import { EmptyState } from "../../../components/ui/EmptyState.js";
import { ErrorState } from "../../../components/ui/ErrorState.js";
import { NewLeadItem, DashboardPeriod } from "../types/dashboard.types.js";
import {
  LEAD_SOURCE_OPTIONS,
  formatLeadSourceLabel,
} from "../../../types/enquiry.types.js";
import {
  matchesTableFilters,
  TableFilterState,
} from "../utils/dashboardFilters.js";
import { AuthContext } from "../../../context/AuthContext.js";
import { loadPageViewState, savePageViewState } from "../../../utils/navigationHistory.js";
import { enquiryService } from "../../../services/enquiry.service.js";
import { isLeadAssignmentLockedForSupervisor } from "../../../utils/leadAssignment.js";
import { LeadHierarchyDisplay } from "../../../components/ui/LeadHierarchyDisplay.js";
import { LeadMobileContactActions } from "../../../components/ui/LeadMobileContactActions.js";
import { AutomationSourceBadge } from "../../../components/ui/AutomationSourceBadge.js";
import {
  FOLLOW_UP_OUTCOME_META,
  JOURNEY_STAGE_FILTER_OPTIONS,
  formatCrmCreatedDisplay,
  formatCrmLastActivityLabel,
  formatCrmNextFollowUpLabel,
  getFollowUpOutcomeMeta,
  resolveLeadDisplayStageMeta,
} from "../../../utils/followUpOutcome.js";

export interface NewLeadServerPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  pageSizeOptions?: number[];
  onPageChange: (page: number) => void;
  onPageSizeChange?: (limit: number) => void;
}

export interface NewLeadTableProps {
  leads: NewLeadItem[];
  title?: string;
  isLoading?: boolean;
  error?: string | null;
  isDemoMode?: boolean;
  selectedPeriod?: DashboardPeriod;
  onPeriodChange?: (period: DashboardPeriod) => void;
  onRetry?: () => void;
  onLeadClick?: (lead: NewLeadItem) => void;
  onFollowUpClick?: (lead: NewLeadItem) => void;
  onAssignLeadClick?: (lead: NewLeadItem) => void;
  onShowNotice: (action: string) => void;
  hideAgentFilter?: boolean;
  initialStageFilter?: string;
  onStageFilterChange?: (stage: string) => void;
  showProjectFilter?: boolean;
  projectOptions?: string[];
  initialProjectFilter?: string;
  onProjectFilterChange?: (project: string) => void;
  onResetServerFilters?: () => void;
  onExport?: (filters: TableFilterState) => void | Promise<void>;
  isExporting?: boolean;
  serverPagination?: NewLeadServerPagination;
  statePersistenceKey?: string;
}

export const NewLeadTable: React.FC<NewLeadTableProps> = ({
  leads,
  title = "Leads",
  isLoading = false,
  error = null,
  selectedPeriod,
  onPeriodChange,
  onRetry,
  onLeadClick,
  onFollowUpClick,
  onAssignLeadClick,
  hideAgentFilter,
  initialStageFilter,
  onStageFilterChange,
  showProjectFilter = false,
  projectOptions,
  initialProjectFilter,
  onProjectFilterChange,
  onResetServerFilters,
  onExport,
  isExporting = false,
  serverPagination,
  statePersistenceKey,
}) => {
  const auth = useContext(AuthContext);
  const currentUserId = auth?.user?.id ?? null;
  const restoredTableState = statePersistenceKey
    ? loadPageViewState<{
        currentPage?: number;
        isFilterPanelOpen?: boolean;
        stageFilter?: string;
        statusFilter?: string;
        agentFilter?: string;
        projectFilter?: string;
        sourceFilter?: string;
        followUpFilter?: string;
        outcomeFilter?: string;
      }>(currentUserId, statePersistenceKey)
    : null;
  const isSalesUser = hideAgentFilter ?? auth?.user?.role === "SALES";
  const isAdmin = auth?.user?.role === "ADMIN";
  const isTeamLeader = auth?.user?.role === "TEAM_LEADER";
  const isSupervisor = auth?.user?.role === "MANAGER" || isTeamLeader;
  const canAssignLeads =
    auth?.user?.role !== "SALES" &&
    auth?.user?.role !== "MARKETING_MANAGER" &&
    !isSalesUser &&
    Boolean(onAssignLeadClick);
  const isLeadAssignableForViewer = (item: NewLeadItem): boolean => {
    if (!canAssignLeads) return false;
    if (!isSupervisor) return true;
    return !isLeadAssignmentLockedForSupervisor(item, auth?.user);
  };
  const hasRowActions = Boolean(onFollowUpClick || canAssignLeads);
  const handleLeadOpen = onLeadClick || onFollowUpClick;

  const [currentPage, setCurrentPage] = useState<number>(() =>
    Math.max(1, Number(restoredTableState?.currentPage) || 1),
  );
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState<boolean>(
    Boolean(
      restoredTableState?.isFilterPanelOpen ||
        (initialStageFilter && initialStageFilter !== "ALL") ||
        (showProjectFilter &&
          initialProjectFilter &&
          initialProjectFilter !== "ALL"),
    ),
  );

  // Table filter criteria state
  const [stageFilter, setStageFilter] = useState<string>(
    initialStageFilter && initialStageFilter !== "ALL"
      ? initialStageFilter
      : restoredTableState?.stageFilter || initialStageFilter || "ALL",
  );
  const [statusFilter, setStatusFilter] = useState<string>(
    restoredTableState?.statusFilter || "ALL",
  );
  const [agentFilter, setAgentFilter] = useState<string>(
    restoredTableState?.agentFilter || "ALL",
  );
  const [projectFilter, setProjectFilter] = useState<string>(
    initialProjectFilter && initialProjectFilter !== "ALL"
      ? initialProjectFilter
      : restoredTableState?.projectFilter || initialProjectFilter || "ALL",
  );
  const [sourceFilter, setSourceFilter] = useState<string>(
    restoredTableState?.sourceFilter || "ALL",
  );
  const [followUpFilter, setFollowUpFilter] = useState<string>(
    restoredTableState?.followUpFilter || "ALL",
  );
  const [outcomeFilter, setOutcomeFilter] = useState<string>(
    restoredTableState?.outcomeFilter || "ALL",
  );
  const prevInitialStageRef = React.useRef<string | undefined>(initialStageFilter);
  const prevInitialProjectRef = React.useRef<string | undefined>(initialProjectFilter);
  const [isExportingInternal, setIsExportingInternal] = useState<boolean>(false);
  const exportInFlightRef = React.useRef<boolean>(false);
  const isExportBusy = Boolean(isExporting || isExportingInternal);

  const handleExportAllClick = async () => {
    if (!isAdmin || isExportBusy || exportInFlightRef.current) return;
    if (onExport) {
      await onExport({
        stage: stageFilter,
        status: statusFilter,
        agent: isSalesUser ? "ALL" : agentFilter,
        project: showProjectFilter ? projectFilter : "ALL",
        source: sourceFilter,
        followUp: followUpFilter,
        outcome: outcomeFilter,
      });
      return;
    }

    exportInFlightRef.current = true;
    setIsExportingInternal(true);
    try {
      const result = await enquiryService.exportAllLeadsExcel();
      const count = result.exportedCount;
      await Swal.fire({
        icon: "success",
        title: "Export Successful",
        text: `${count} lead${count === 1 ? "" : "s"} exported successfully.`,
        confirmButtonColor: "#2563eb",
      });
    } catch (err: unknown) {
      await Swal.fire({
        icon: "error",
        title: "Export Failed",
        text:
          err instanceof Error
            ? err.message
            : "Unable to export leads right now. Please try again.",
        confirmButtonColor: "#2563eb",
      });
    } finally {
      exportInFlightRef.current = false;
      setIsExportingInternal(false);
    }
  };

  useEffect(() => {
    if (prevInitialStageRef.current === initialStageFilter) return;
    prevInitialStageRef.current = initialStageFilter;
    if (initialStageFilter) {
      setStageFilter(initialStageFilter);
      setCurrentPage(1);
      if (initialStageFilter !== "ALL") {
        setIsFilterPanelOpen(true);
      }
    }
  }, [initialStageFilter]);

  useEffect(() => {
    if (prevInitialProjectRef.current === initialProjectFilter) return;
    prevInitialProjectRef.current = initialProjectFilter;
    if (initialProjectFilter) {
      setProjectFilter(initialProjectFilter);
      setCurrentPage(1);
      if (showProjectFilter && initialProjectFilter !== "ALL") {
        setIsFilterPanelOpen(true);
      }
    }
  }, [initialProjectFilter, showProjectFilter]);

  const resolveLeadOutcomeCellState = (lead: NewLeadItem) => {
    const stageBadge = resolveLeadDisplayStageMeta(lead);
    const outcomeMeta = getFollowUpOutcomeMeta(lead.lastFollowUpOutcome);
    const isNewLead =
      typeof lead.isUntouchedNewLead === "boolean"
        ? lead.isUntouchedNewLead
        : !outcomeMeta && !lead.lastFollowUpAt;
    const createdDisplay = isNewLead
      ? formatCrmCreatedDisplay(lead.createdAt)
      : null;
    const nextFollowUpFormatted = !isNewLead
      ? formatCrmNextFollowUpLabel(lead.nextFollowUpDate, lead.nextFollowUpTime)
      : null;
    const lastActivityFormatted = !isNewLead
      ? formatCrmLastActivityLabel(lead.lastFollowUpAt)
      : null;

    return {
      stageBadge,
      outcomeMeta,
      isNewLead,
      createdDisplay,
      nextFollowUpFormatted,
      lastActivityFormatted,
    };
  };

  // Compute distinct assigned agents present in the current leads dataset
  const distinctAgents = useMemo(() => {
    const agents = new Set<string>();
    leads.forEach((l) => {
      if (l.assignedTo?.name) {
        agents.add(l.assignedTo.name);
      }
    });
    return Array.from(agents).sort();
  }, [leads]);

  // Merge DB-fetched project options with any distinct projects present in loaded rows
  const distinctProjects = useMemo(() => {
    const byLower = new Map<string, string>();
    const addProject = (raw?: string | null) => {
      if (typeof raw !== "string") return;
      const trimmed = raw.trim();
      if (!trimmed || trimmed.toUpperCase() === "ALL") return;
      const lower = trimmed.toLowerCase();
      if (!byLower.has(lower)) {
        byLower.set(lower, trimmed);
      }
    };
    (projectOptions || []).forEach(addProject);
    leads.forEach((l) => addProject(l.projectName));
    if (projectFilter !== "ALL") addProject(projectFilter);
    return Array.from(byLower.values()).sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: "base" }),
    );
  }, [projectOptions, leads, projectFilter]);

  const hasUnassignedLeads = useMemo(() => {
    return leads.some((l) => !l.assignedTo);
  }, [leads]);

  const distinctLeadSources = useMemo(() => {
    const byValue = new Map<string, string>();
    for (const opt of LEAD_SOURCE_OPTIONS) {
      byValue.set(opt.value, opt.label);
    }
    for (const l of leads) {
      const raw = typeof l.source === "string" ? l.source.trim() : "";
      if (raw && !byValue.has(raw)) {
        byValue.set(raw, formatLeadSourceLabel(raw));
      }
    }
    return Array.from(byValue.entries()).map(([value, label]) => ({
      value,
      label,
    }));
  }, [leads]);

  // Active filters count
  const activeFiltersCount =
    (stageFilter !== "ALL" ? 1 : 0) +
    (statusFilter !== "ALL" ? 1 : 0) +
    (!isSalesUser && agentFilter !== "ALL" ? 1 : 0) +
    (showProjectFilter && projectFilter !== "ALL" ? 1 : 0) +
    (sourceFilter !== "ALL" ? 1 : 0) +
    (followUpFilter !== "ALL" ? 1 : 0) +
    (outcomeFilter !== "ALL" ? 1 : 0);
  const hasActiveTableFilters = activeFiltersCount > 0;

  // Reset table filters to initial default state
  const handleResetFilters = () => {
    setStageFilter("ALL");
    setStatusFilter("ALL");
    setAgentFilter("ALL");
    setProjectFilter("ALL");
    setSourceFilter("ALL");
    setFollowUpFilter("ALL");
    setOutcomeFilter("ALL");
    setCurrentPage(1);
    onStageFilterChange?.("ALL");
    onProjectFilterChange?.("ALL");
    onResetServerFilters?.();
  };

  // Filter leads based on table filter state
  const displayedLeads = useMemo(() => {
    return leads.filter((lead) =>
      matchesTableFilters(lead, {
        stage: stageFilter,
        status: statusFilter,
        agent: isSalesUser ? "ALL" : agentFilter,
        project: showProjectFilter ? projectFilter : "ALL",
        source: sourceFilter,
        followUp: followUpFilter,
        outcome: outcomeFilter,
      }),
    );
  }, [
    leads,
    stageFilter,
    statusFilter,
    agentFilter,
    projectFilter,
    showProjectFilter,
    sourceFilter,
    followUpFilter,
    outcomeFilter,
    isSalesUser,
  ]);

  const prevFilterSnapshotRef = React.useRef<string>(
    JSON.stringify({
      stageFilter,
      statusFilter,
      agentFilter,
      projectFilter,
      sourceFilter,
      followUpFilter,
      outcomeFilter,
    }),
  );

  // Reset page to 1 only when active filter criteria actually change (preserves page on restore & refresh)
  useEffect(() => {
    const nextSnapshot = JSON.stringify({
      stageFilter,
      statusFilter,
      agentFilter,
      projectFilter,
      sourceFilter,
      followUpFilter,
      outcomeFilter,
    });
    if (prevFilterSnapshotRef.current !== nextSnapshot) {
      prevFilterSnapshotRef.current = nextSnapshot;
      setCurrentPage(1);
    }
  }, [
    stageFilter,
    statusFilter,
    agentFilter,
    projectFilter,
    sourceFilter,
    followUpFilter,
    outcomeFilter,
  ]);

  // Persist table filter and pagination state when enabled
  useEffect(() => {
    if (!statePersistenceKey || !currentUserId) return;
    savePageViewState(currentUserId, statePersistenceKey, {
      currentPage,
      isFilterPanelOpen,
      stageFilter,
      statusFilter,
      agentFilter,
      projectFilter,
      sourceFilter,
      followUpFilter,
      outcomeFilter,
    });
  }, [
    statePersistenceKey,
    currentUserId,
    currentPage,
    isFilterPanelOpen,
    stageFilter,
    statusFilter,
    agentFilter,
    projectFilter,
    sourceFilter,
    followUpFilter,
    outcomeFilter,
  ]);

  // Pagination parameters (server-driven when serverPagination is provided, else local displayedLeads)
  const pageSize = serverPagination ? serverPagination.limit : 10;
  const totalRowsCount = serverPagination
    ? serverPagination.total
    : displayedLeads.length;
  const totalPages = serverPagination
    ? Math.max(1, serverPagination.totalPages)
    : Math.max(1, Math.ceil(displayedLeads.length / pageSize));
  const safeCurrentPage = serverPagination
    ? Math.min(Math.max(1, serverPagination.page), totalPages)
    : Math.min(currentPage, totalPages);
  const startIdx =
    totalRowsCount === 0 ? 0 : (safeCurrentPage - 1) * pageSize + 1;
  const endIdx = serverPagination
    ? Math.min(safeCurrentPage * pageSize, totalRowsCount)
    : Math.min(safeCurrentPage * pageSize, displayedLeads.length);
  const windowStart = Math.max(1, safeCurrentPage - 2);
  const windowEnd = Math.min(totalPages, windowStart + 4);
  const adjustedStart = Math.max(1, windowEnd - 4);
  const pageNumbers = Array.from(
    { length: windowEnd - adjustedStart + 1 },
    (_, i) => adjustedStart + i,
  );
  const paginatedRows = useMemo(
    () =>
      serverPagination
        ? displayedLeads
        : displayedLeads.slice(
            (safeCurrentPage - 1) * pageSize,
            safeCurrentPage * pageSize,
          ),
    [serverPagination, displayedLeads, safeCurrentPage, pageSize],
  );

  const handlePageSelect = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    if (serverPagination) {
      serverPagination.onPageChange(clamped);
    } else {
      setCurrentPage(clamped);
    }
  };

  return (
    <Card className="mb-6" noPadding>
      {/* Card Header matching Stitch design */}
      <div className="p-4 sm:p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 border-b border-edge">
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap min-w-0">
          <span
            className="h-2.5 w-2.5 rounded-full bg-brand-primary shrink-0"
            aria-hidden="true"
          />
          <h2 className="text-base sm:text-lg font-bold text-content-primary">
            {title}
          </h2>
          <StatusBadge
            label={`${serverPagination ? serverPagination.total : displayedLeads.length} Enquiries`}
            variant="primary"
          />
          {isLoading && leads.length > 0 && (
            <span className="text-[11px] font-medium text-content-muted">
              Updating...
            </span>
          )}
          {hasActiveTableFilters && (
            <span className="text-[11px] font-medium text-brand-primary bg-blue-50 px-2 py-0.5 rounded-md border border-blue-100 hidden sm:inline-block">
              Filtered ({displayedLeads.length} of {leads.length})
            </span>
          )}
        </div>

        {/* Card Actions */}
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <Button
            size="sm"
            variant={
              isFilterPanelOpen || hasActiveTableFilters ? "primary" : "outline"
            }
            icon={<SlidersHorizontal className="h-3.5 w-3.5" />}
            onClick={() => setIsFilterPanelOpen((prev) => !prev)}
            aria-expanded={isFilterPanelOpen}
            aria-label="Filter lead table"
            className="min-h-[40px]"
          >
            Filter
            {activeFiltersCount > 0 && (
              <span className="ml-1.5 px-1.5 py-0.2 bg-white text-brand-primary text-[10px] font-extrabold rounded-full shadow-xs">
                {activeFiltersCount}
              </span>
            )}
          </Button>
          {isAdmin && (
            <Button
              size="sm"
              variant="outline"
              icon={<Download className="h-3.5 w-3.5" />}
              disabled={isExportBusy}
              className="min-h-[40px]"
              data-testid="export-all-leads-btn"
              onClick={() => void handleExportAllClick()}
            >
              {isExportBusy ? "Preparing Excel..." : "Export All Leads"}
            </Button>
          )}
        </div>
      </div>

      {/* Expandable Table Filter Panel */}
      {isFilterPanelOpen && (
        <div className="p-3.5 sm:px-6 bg-surface-subtle border-b border-edge grid grid-cols-1 sm:flex sm:flex-wrap sm:items-end gap-3 text-xs animate-in fade-in duration-150">
          {/* Current Stage */}
          <div className="flex flex-col gap-1 sm:min-w-[140px] min-w-0">
            <label
              htmlFor="filter-lead-stage"
              className="text-[10px] font-bold uppercase tracking-wider text-content-muted"
            >
              Current Stage
            </label>
            <select
              id="filter-lead-stage"
              value={stageFilter}
              onChange={(e) => {
                const nextStage = e.target.value;
                setStageFilter(nextStage);
                onStageFilterChange?.(nextStage);
              }}
              className="w-full sm:w-auto min-h-[40px] sm:min-h-0 px-2.5 py-1.5 bg-surface-card border border-edge rounded-lg text-content-primary text-xs focus:outline-hidden focus:ring-1 focus:ring-brand-primary"
            >
              <option value="ALL">All Stages</option>
              {JOURNEY_STAGE_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Status */}
          <div className="flex flex-col gap-1 min-w-[110px]">
            <label
              htmlFor="filter-lead-status"
              className="text-[10px] font-bold uppercase tracking-wider text-content-muted"
            >
              Status
            </label>
            <select
              id="filter-lead-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full sm:w-auto min-h-[40px] sm:min-h-0 px-2.5 py-1.5 bg-surface-card border border-edge rounded-lg text-content-primary text-xs focus:outline-hidden focus:ring-1 focus:ring-brand-primary"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active</option>
            </select>
          </div>

          {/* Assigned Agent (Visible to Admin and Manager; hidden for Sales Agent) */}
          {!isSalesUser && (
            <div className="flex flex-col gap-1 min-w-[140px]">
              <label
                htmlFor="filter-lead-agent"
                className="text-[10px] font-bold uppercase tracking-wider text-content-muted"
              >
                Assigned Agent
              </label>
              <select
                id="filter-lead-agent"
                value={agentFilter}
                onChange={(e) => setAgentFilter(e.target.value)}
                className="w-full sm:w-auto min-h-[40px] sm:min-h-0 px-2.5 py-1.5 bg-surface-card border border-edge rounded-lg text-content-primary text-xs focus:outline-hidden focus:ring-1 focus:ring-brand-primary"
              >
                <option value="ALL">All Agents</option>
                {hasUnassignedLeads && (
                  <option value="__UNASSIGNED__">Unassigned Queue</option>
                )}
                {distinctAgents.map((agent) => (
                  <option key={agent} value={agent}>
                    {agent}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Project */}
          {showProjectFilter && (
            <div className="flex flex-col gap-1 min-w-[140px]">
              <label
                htmlFor="filter-lead-project"
                className="text-[10px] font-bold uppercase tracking-wider text-content-muted"
              >
                Project
              </label>
              <select
                id="filter-lead-project"
                value={projectFilter}
                onChange={(e) => {
                  const nextProject = e.target.value;
                  setProjectFilter(nextProject);
                  onProjectFilterChange?.(nextProject);
                }}
                className="w-full sm:w-auto min-h-[40px] sm:min-h-0 px-2.5 py-1.5 bg-surface-card border border-edge rounded-lg text-content-primary text-xs focus:outline-hidden focus:ring-1 focus:ring-brand-primary"
              >
                <option value="ALL">All Projects</option>
                {distinctProjects.map((proj) => (
                  <option key={proj} value={proj}>
                    {proj}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Lead Source */}
          <div className="flex flex-col gap-1 min-w-[145px]">
            <label
              htmlFor="filter-lead-source"
              className="text-[10px] font-bold uppercase tracking-wider text-content-muted"
            >
              Lead Source
            </label>
            <select
              id="filter-lead-source"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="w-full sm:w-auto min-h-[40px] sm:min-h-0 px-2.5 py-1.5 bg-surface-card border border-edge rounded-lg text-content-primary text-xs focus:outline-hidden focus:ring-1 focus:ring-brand-primary"
            >
              <option value="ALL">All Sources</option>
              {distinctLeadSources.map((src) => (
                <option key={src.value} value={src.value}>
                  {src.label}
                </option>
              ))}
            </select>
          </div>

          {/* Follow-up Date */}
          <div className="flex flex-col gap-1 min-w-[140px]">
            <label
              htmlFor="filter-lead-followup"
              className="text-[10px] font-bold uppercase tracking-wider text-content-muted"
            >
              Follow-up Date
            </label>
            <select
              id="filter-lead-followup"
              value={followUpFilter}
              onChange={(e) => setFollowUpFilter(e.target.value)}
              className="w-full sm:w-auto min-h-[40px] sm:min-h-0 px-2.5 py-1.5 bg-surface-card border border-edge rounded-lg text-content-primary text-xs focus:outline-hidden focus:ring-1 focus:ring-brand-primary"
            >
              <option value="ALL">All Follow-ups</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="NONE">None Scheduled</option>
              <option value="TODAY">Scheduled Today</option>
              <option value="WEEK">Scheduled This Week</option>
              <option value="OVERDUE">Overdue</option>
            </select>
          </div>

          {/* Follow-up Outcome */}
          <div className="flex flex-col gap-1 min-w-[165px]">
            <label
              htmlFor="filter-lead-outcome"
              className="text-[10px] font-bold uppercase tracking-wider text-content-muted"
            >
              Follow-up Outcome
            </label>
            <select
              id="filter-lead-outcome"
              value={outcomeFilter}
              onChange={(e) => setOutcomeFilter(e.target.value)}
              className="w-full sm:w-auto min-h-[40px] sm:min-h-0 px-2.5 py-1.5 bg-surface-card border border-edge rounded-lg text-content-primary text-xs focus:outline-hidden focus:ring-1 focus:ring-brand-primary"
            >
              <option value="ALL">All Outcomes</option>
              <option value="__NONE__">First Call</option>
              {Object.values(FOLLOW_UP_OUTCOME_META).map((meta) => (
                <option key={meta.value} value={meta.value}>
                  {meta.label}
                </option>
              ))}
            </select>
          </div>

          {/* Clear / Reset Filters Action */}
          {hasActiveTableFilters && (
            <div className="pb-0.5">
              <Button
                size="sm"
                variant="outline"
                icon={<RotateCcw className="h-3 w-3" />}
                onClick={handleResetFilters}
                className="text-xs text-content-secondary hover:text-content-primary"
              >
                Reset Filters
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Body States */}
      {isLoading && leads.length === 0 ? (
        <LoadingState message="Fetching latest new leads..." rows={5} />
      ) : error && leads.length === 0 ? (
        <div className="p-6">
          <ErrorState message={error} onRetry={onRetry} />
        </div>
      ) : leads.length === 0 ? (
        selectedPeriod === "today" ? (
          <EmptyState
            title="No Enquiries for Today"
            description="There are currently no new leads or follow-ups scheduled for today in your queue."
            actionLabel={onPeriodChange ? "View This Week's Leads" : undefined}
            onAction={onPeriodChange ? () => onPeriodChange("week") : undefined}
          />
        ) : (
          <EmptyState
            title="No New Leads"
            description={
              serverPagination
                ? "There are currently no active assigned leads matching the selected filters."
                : "There are currently no new enquiries in your operational queue."
            }
          />
        )
      ) : displayedLeads.length === 0 ? (
        <EmptyState
          title="No Matching Leads"
          description="No leads match the selected filter criteria. Clear or adjust your filters to view leads."
          actionLabel="Reset Table Filters"
          onAction={handleResetFilters}
        />
      ) : (
        <div
          className={
            isLoading ? "opacity-60 pointer-events-none transition-opacity" : ""
          }
        >
          {error && (
            <div className="p-4 border-b border-edge">
              <ErrorState message={error} onRetry={onRetry} />
            </div>
          )}
          {/* Mobile Card View (< md) for easy Follow-up & Assign Lead access */}
          <div className="md:hidden divide-y divide-edge-subtle">
            {paginatedRows.map((lead) => {
              const {
                stageBadge,
                outcomeMeta,
                isNewLead,
                createdDisplay,
                nextFollowUpFormatted,
                lastActivityFormatted,
              } = resolveLeadOutcomeCellState(lead);

              return (
                <div
                  key={`mobile-${lead.id}`}
                  className="p-4 space-y-3 bg-surface-card"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`h-8 w-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${lead.avatarColor}`}
                      >
                        {lead.initials}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {handleLeadOpen ? (
                            <button
                              type="button"
                              onClick={() => handleLeadOpen(lead)}
                              className="font-semibold text-sm text-content-primary hover:text-brand-primary hover:underline text-left cursor-pointer truncate"
                            >
                              {lead.name}
                            </button>
                          ) : (
                            <span className="font-semibold text-sm text-content-primary truncate">
                              {lead.name}
                            </span>
                          )}
                          {lead.isDoNotContact && (
                            <span className="inline-flex items-center text-[9px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-700 border border-red-200">
                              DNC
                            </span>
                          )}
                          <AutomationSourceBadge lead={lead} />
                        </div>
                        <LeadMobileContactActions
                          displayMobile={lead.mobile}
                          rawMobile={lead.rawMobile}
                          normalizedMobile={lead.normalizedMobile}
                          leadName={lead.name}
                          className="mt-0.5"
                        />
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${
                        lead.status === "ACTIVE"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-100"
                          : "bg-slate-100 text-slate-600 border border-slate-200"
                      }`}
                    >
                      {lead.status || "ACTIVE"}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    {lead.projectName && (
                      <span className="font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                        {lead.projectName}
                      </span>
                    )}
                    {lead.assignedTo ? (
                      <span className="bg-blue-50 text-brand-primary px-2 py-0.5 rounded border border-blue-100 font-medium">
                        {lead.assignedTo.name}
                      </span>
                    ) : (
                      <span className="bg-amber-50 text-amber-700 px-2 py-0.5 rounded border border-amber-200 font-medium">
                        Unassigned
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${stageBadge.cls}`}
                    >
                      {stageBadge.label}
                    </span>
                    {outcomeMeta ? (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${outcomeMeta.badgeCls}`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${outcomeMeta.dotCls}`}
                        />
                        <span>{outcomeMeta.label}</span>
                      </span>
                    ) : isNewLead ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Awaiting First Call
                      </span>
                    ) : null}
                    {typeof lead.journeyProgress === "number" && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-semibold">
                        Journey {lead.journeyProgress}%
                        {lead.journeyProgressStage
                          ? ` · ${lead.journeyProgressStage}`
                          : ""}
                      </span>
                    )}
                  </div>

                  {isNewLead ? (
                    createdDisplay && (
                      <div className="text-[11px] text-content-muted flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-content-secondary">
                          {createdDisplay.statusLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{createdDisplay.dateTimeLabel}</span>
                      </div>
                    )
                  ) : (
                    (nextFollowUpFormatted || lastActivityFormatted) && (
                      <div className="text-[11px] text-content-muted flex flex-col gap-0.5">
                        {nextFollowUpFormatted && (
                          <span className="inline-flex items-center gap-1 text-blue-900 font-medium">
                            <Calendar className="h-3 w-3 text-brand-primary shrink-0" />
                            <span>Next: {nextFollowUpFormatted}</span>
                          </span>
                        )}
                        {lastActivityFormatted && (
                          <span>Last activity: {lastActivityFormatted}</span>
                        )}
                      </div>
                    )
                  )}

                  {hasRowActions && lead.status !== "CLOSED" && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {onFollowUpClick && (
                        <Button
                          type="button"
                          size="sm"
                          variant="success"
                          onClick={() => onFollowUpClick(lead)}
                          icon={
                            <CalendarCheck className="h-3.5 w-3.5 text-white" />
                          }
                          className="flex-1 min-w-[120px] min-h-[40px]"
                        >
                          Follow-up
                        </Button>
                      )}
                      {isLeadAssignableForViewer(lead) && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => onAssignLeadClick?.(lead)}
                          icon={
                            <UserCheck className="h-3.5 w-3.5 text-indigo-600" />
                          }
                          className="flex-1 min-w-[120px] min-h-[40px] border-indigo-200 bg-indigo-50/70 text-indigo-700 hover:bg-indigo-100"
                        >
                          Assign Lead
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Responsive Desktop Data Table */}
          <div className="hidden md:block overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-surface-table-header border-b border-edge text-[11px] font-bold text-content-muted uppercase tracking-wider">
                  <th scope="col" className="py-3.5 pl-6 pr-3 w-14">
                    Sr. No.
                  </th>
                  {hasRowActions && (
                    <th
                      scope="col"
                      className="py-3.5 px-3 text-left min-w-[195px]"
                    >
                      Actions
                    </th>
                  )}
                  <th scope="col" className="py-3.5 px-3 min-w-[200px]">
                    Lead Details
                  </th>
                  <th scope="col" className="py-3.5 px-3 min-w-[130px]">
                    Mobile
                  </th>
                  <th scope="col" className="py-3.5 px-3 min-w-[140px]">
                    Current Stage
                  </th>
                  <th scope="col" className="py-3.5 px-3 min-w-[90px]">
                    Status
                  </th>
                  <th scope="col" className="py-3.5 pl-3 pr-6 min-w-[190px]">
                    Follow-up Outcome &amp; Next Follow-up
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-edge-subtle">
                {paginatedRows.map((lead, idx) => {
                  const rowSrNo = String(
                    (safeCurrentPage - 1) * pageSize + idx + 1,
                  ).padStart(2, "0");
                  const {
                    stageBadge,
                    outcomeMeta,
                    isNewLead,
                    createdDisplay,
                    nextFollowUpFormatted,
                    lastActivityFormatted,
                  } = resolveLeadOutcomeCellState(lead);

                  return (
                    <tr
                      key={lead.id}
                      className="hover:bg-surface-table-hover transition-colors duration-100 group"
                    >
                      {/* 1. Sr. No. */}
                      <td className="py-3.5 pl-6 pr-3 font-semibold text-content-subtle text-xs">
                        {rowSrNo}
                      </td>

                      {/* 2. Actions */}
                      {hasRowActions && (
                        <td className="py-3.5 px-3 text-left align-middle whitespace-nowrap">
                          {lead.status === "CLOSED" ? (
                            <span className="text-[11px] text-content-subtle italic">
                              Closed
                            </span>
                          ) : (
                            <div className="inline-flex flex-wrap items-center justify-start gap-1.5">
                              {onFollowUpClick && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="success"
                                  onClick={() => onFollowUpClick(lead)}
                                  icon={
                                    <CalendarCheck className="h-3.5 w-3.5 text-white" />
                                  }
                                  data-testid={`lead-followup-btn-${lead.id}`}
                                  className="whitespace-nowrap"
                                  title="Update follow-up outcome and schedule next follow-up"
                                >
                                  Follow-up
                                </Button>
                              )}
                              {isLeadAssignableForViewer(lead) && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => onAssignLeadClick?.(lead)}
                                  icon={
                                    <UserCheck className="h-3.5 w-3.5 text-indigo-600" />
                                  }
                                  data-testid={`lead-assign-btn-${lead.id}`}
                                  className="whitespace-nowrap border-indigo-200 bg-indigo-50/70 text-indigo-700 hover:bg-indigo-100"
                                  title="Assign or reassign this lead to an eligible Sales Agent"
                                >
                                  Assign Lead
                                </Button>
                              )}
                            </div>
                          )}
                        </td>
                      )}

                      {/* 3. Name & Info (Customer Name opens Lead Details inline workflow) */}
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`h-7 w-7 rounded-full flex items-center justify-center font-bold text-[11px] shrink-0 ${lead.avatarColor}`}
                          >
                            {lead.initials}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              {handleLeadOpen ? (
                                <button
                                  type="button"
                                  onClick={() => handleLeadOpen(lead)}
                                  data-testid={`lead-name-link-${lead.id}`}
                                  className="font-semibold text-content-primary hover:text-brand-primary hover:underline text-left cursor-pointer transition-colors"
                                  title="Open full Lead Details & Follow-up Management"
                                >
                                  {lead.name}
                                </button>
                              ) : (
                                <span className="font-semibold text-content-primary block">
                                  {lead.name}
                                </span>
                              )}
                              {lead.isDoNotContact && (
                                <span
                                  data-testid="lead-dnc-badge"
                                  className="inline-flex items-center text-[9px] font-bold px-1.5 py-0.2 rounded bg-red-100 text-red-700 border border-red-200"
                                  title="Do Not Contact Restricted"
                                >
                                  DNC
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-content-muted flex-wrap">
                              {lead.projectName && (
                                <span className="font-medium text-slate-600">
                                  {lead.projectName}
                                </span>
                              )}
                              <AutomationSourceBadge lead={lead} />
                              {lead.assignedTo ? (
                                <LeadHierarchyDisplay
                                  lead={lead}
                                  variant="badges"
                                  hideSupervisors={isSalesUser}
                                />
                              ) : (
                                <span className="inline-flex items-center bg-amber-50 text-amber-700 px-1.5 py-0.2 rounded border border-amber-200 font-medium">
                                  Unassigned
                                </span>
                              )}
                            </div>
                            {((lead as any).latestRemark || lead.remark) && (
                              <p
                                className="mt-1 text-[11px] text-content-muted truncate max-w-[260px]"
                                title={
                                  (lead as any).latestRemark || lead.remark
                                }
                              >
                                {(lead as any).latestRemark || lead.remark}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* 3. Mobile (Authorized Full Mobile Number with Call / WhatsApp Contact Actions) */}
                      <td className="py-3.5 px-3 text-content-secondary font-mono text-xs">
                        <LeadMobileContactActions
                          displayMobile={lead.mobile}
                          rawMobile={lead.rawMobile}
                          normalizedMobile={lead.normalizedMobile}
                          leadName={lead.name}
                        />
                      </td>

                      {/* 4. Current Stage */}
                      <td className="py-3.5 px-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border ${stageBadge.cls}`}
                        >
                          {stageBadge.label}
                        </span>
                      </td>

                      {/* 5. Status */}
                      <td className="py-3.5 px-3">
                        <span
                          className={`inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded ${
                            lead.status === "ACTIVE"
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-100"
                              : "bg-slate-100 text-slate-600 border border-slate-200"
                          }`}
                        >
                          {lead.status || "ACTIVE"}
                        </span>
                      </td>

                      {/* 6. Follow-up Outcome & Next Follow-up */}
                      <td className="py-3.5 pl-3 pr-6 text-xs">
                        <div className="flex flex-col items-start gap-1">
                          {outcomeMeta ? (
                            <span
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold border ${outcomeMeta.badgeCls}`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${outcomeMeta.dotCls}`}
                              />
                              <span>{outcomeMeta.label}</span>
                            </span>
                          ) : isNewLead ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Awaiting First Call
                            </span>
                          ) : null}

                          {typeof lead.journeyProgress === "number" && (
                            <span
                              data-testid={`lead-journey-progress-${lead.id}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-semibold"
                              title="Customer Journey Progress (separate from BANT qualification)"
                            >
                              Journey {lead.journeyProgress}%
                              {lead.journeyProgressStage
                                ? ` · ${lead.journeyProgressStage}`
                                : ""}
                            </span>
                          )}

                          {lead.negotiation &&
                            (lead.negotiation.finalNegotiatedAmount !==
                              undefined ||
                              lead.negotiation.customerOfferedPrice !==
                                undefined ||
                              lead.negotiation.quotedPrice !== undefined) && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-violet-50 text-violet-800 border border-violet-200 text-[10px] font-semibold">
                                Negotiation:{" "}
                                {lead.negotiation.finalNegotiatedAmount !==
                                undefined
                                  ? `₹${Number(lead.negotiation.finalNegotiatedAmount).toLocaleString("en-IN")}`
                                  : lead.negotiation.customerOfferedPrice !==
                                      undefined
                                    ? `Offer ₹${Number(lead.negotiation.customerOfferedPrice).toLocaleString("en-IN")}`
                                    : `Quoted ₹${Number(lead.negotiation.quotedPrice).toLocaleString("en-IN")}`}
                              </span>
                            )}

                          {isNewLead ? (
                            createdDisplay && (
                              <div
                                data-testid={`lead-created-display-${lead.id}`}
                                className="flex flex-col gap-0.5 text-[11px]"
                              >
                                <span className="font-medium text-content-secondary">
                                  {createdDisplay.statusLabel}
                                </span>
                                <span className="text-content-muted">
                                  {createdDisplay.dateTimeLabel}
                                </span>
                              </div>
                            )
                          ) : nextFollowUpFormatted || lastActivityFormatted ? (
                            <div className="flex flex-col gap-0.5">
                              {nextFollowUpFormatted && (
                                <div
                                  data-testid={`lead-next-followup-${lead.id}`}
                                  className="flex items-center gap-1 text-[11px] text-blue-900 font-semibold"
                                >
                                  <Calendar className="h-3 w-3 text-brand-primary shrink-0" />
                                  <span>Next: {nextFollowUpFormatted}</span>
                                </div>
                              )}
                              {lastActivityFormatted && (
                                <span
                                  data-testid={`lead-last-activity-${lead.id}`}
                                  className="text-[11px] text-content-muted"
                                >
                                  Last activity: {lastActivityFormatted}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-content-muted italic text-[11px]">
                              No callback scheduled
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Table Footer: Pagination & Counts */}
          <div className="p-3.5 sm:px-6 border-t border-edge flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-content-muted">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                Showing{" "}
                <span className="font-semibold text-content-primary">
                  {startIdx}
                </span>{" "}
                to{" "}
                <span className="font-semibold text-content-primary">
                  {endIdx}
                </span>{" "}
                of{" "}
                <span className="font-semibold text-content-primary">
                  {serverPagination
                    ? serverPagination.total
                    : displayedLeads.length}
                </span>{" "}
                {serverPagination ? "assigned leads" : "new leads"}
              </div>
              {serverPagination?.onPageSizeChange && (
                <div className="inline-flex items-center gap-1.5">
                  <span>Show:</span>
                  {(serverPagination.pageSizeOptions || [10, 25, 50]).map(
                    (opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => serverPagination.onPageSizeChange?.(opt)}
                        className={`px-2 py-0.5 rounded border text-[11px] font-semibold transition-colors ${
                          pageSize === opt
                            ? "bg-brand-primary text-white border-brand-primary"
                            : "bg-surface-subtle text-content-secondary border-edge hover:bg-surface-table-hover"
                        }`}
                      >
                        {opt}
                      </button>
                    ),
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                disabled={safeCurrentPage <= 1}
                onClick={() => handlePageSelect(safeCurrentPage - 1)}
                className="p-1 rounded border border-edge hover:bg-surface-subtle disabled:opacity-40 disabled:cursor-not-allowed"
                aria-label="Previous page"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>

              {pageNumbers.map((pageNum) => (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => handlePageSelect(pageNum)}
                  className={`h-7 min-w-7 px-1.5 rounded border text-xs font-medium transition-colors ${
                    safeCurrentPage === pageNum
                      ? "bg-brand-primary text-white border-brand-primary font-bold"
                      : "border-edge hover:bg-surface-subtle text-content-secondary"
                  }`}
                  aria-label={`Page ${pageNum}`}
                  aria-current={
                    safeCurrentPage === pageNum ? "page" : undefined
                  }
                >
                  {pageNum}
                </button>
              ))}

              <button
                type="button"
                disabled={safeCurrentPage >= totalPages}
                onClick={() => handlePageSelect(safeCurrentPage + 1)}
                className="p-1 rounded border border-edge hover:bg-surface-subtle disabled:opacity-40 disabled:cursor-not-allowed"
                aria-label="Next page"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
};
