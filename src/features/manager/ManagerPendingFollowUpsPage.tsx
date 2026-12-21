import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  RefreshCw,
  ArrowRight,
  Clock,
  AlertCircle,
  PhoneCall,
  Search,
  User,
  Building,
  Calendar,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext.js";
import { useSmartNavigation } from "../../context/NavigationHistoryContext.js";
import { Button } from "../../components/ui/Button.js";
import { BackButton } from "../../components/ui/BackButton.js";
import { enquiryService } from "../../services/enquiry.service.js";
import {
  ManagerPendingFollowUpsData,
  ManagerPendingOverdueLeadItem,
  ManagerPendingStageKey,
} from "../../types/enquiry.types.js";
import { QuickCallLogModal } from "../sales-dashboard/components/QuickCallLogModal.js";
import { NewLeadItem } from "../sales-dashboard/types/dashboard.types.js";
import { LeadMobileContactActions } from "../../components/ui/LeadMobileContactActions.js";
import {
  PendingStageAgentBreakdown,
  PendingStageFilterSelection,
} from "./components/PendingStageAgentBreakdown.js";
import { FilteredPendingLeadsModal } from "./components/FilteredPendingLeadsModal.js";

function mapOverdueItemToQuickLogLead(
  item: ManagerPendingOverdueLeadItem,
): NewLeadItem {
  const parts = (item.customerName || "CU").trim().split(/\s+/);
  const initials =
    parts.length >= 2
      ? `${parts[0][0] || ""}${parts[1][0] || ""}`
      : (item.customerName || "CU").slice(0, 2);

  return {
    id: item.enquiryId,
    srNo: "01",
    name: item.customerName,
    initials: initials.toUpperCase(),
    avatarColor: "bg-blue-100 text-brand-primary",
    mobile: item.mobile,
    rawMobile: item.mobile,
    normalizedMobile: item.normalizedMobile,
    price: item.price || "Budget TBD",
    remark: item.previousRemark || "Overdue follow-up pending",
    isMockData: false,
    createdAt: item.scheduledAt,
    updatedAt: item.scheduledAt,
    status: "ACTIVE",
    currentStage: item.currentStage,
    nextFollowUpDate: item.scheduledDate,
    nextFollowUpTime: item.scheduledTime,
    lastFollowUpOutcome: item.lastFollowUpOutcome,
    journeyProgress: item.journeyProgress,
    journeyProgressStage: item.journeyProgressStage,
    journeyMilestones: item.journeyMilestones,
    negotiation: item.negotiation,
    dealDone: item.dealDone,
    meetingPlan: item.meetingPlan,
    siteVisitPlan: item.siteVisitPlan,
    projectName: item.projectName,
    preferredContactMethod: item.preferredContactMethod,
    isDoNotContact: item.isDoNotContact,
  };
}

export const ManagerPendingFollowUpsPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { getViewState, saveViewState } = useSmartNavigation();
  const isTeamLeader = user?.role === "TEAM_LEADER";
  const viewStateKey = `manager-pending-followups:${isTeamLeader ? "tl" : "mgr"}`;
  const restored = getViewState<{
    page?: number;
    selectedStageKey?: ManagerPendingStageKey | "";
    searchInput?: string;
    appliedSearch?: string;
  }>(viewStateKey);

  const [data, setData] = useState<ManagerPendingFollowUpsData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [page, setPage] = useState<number>(() => Math.max(1, Number(restored?.page) || 1));
  const [selectedStageKey, setSelectedStageKey] = useState<
    ManagerPendingStageKey | ""
  >(() => restored?.selectedStageKey || "");
  const [searchInput, setSearchInput] = useState<string>(() => restored?.searchInput || "");
  const [appliedSearch, setAppliedSearch] = useState<string>(() => restored?.appliedSearch || "");
  const prevMgrPendingFiltersRef = React.useRef({ selectedStageKey, appliedSearch });

  useEffect(() => {
    saveViewState(viewStateKey, { page, selectedStageKey, searchInput, appliedSearch });
  }, [saveViewState, viewStateKey, page, selectedStageKey, searchInput, appliedSearch]);

  const [selectedFilter, setSelectedFilter] =
    useState<PendingStageFilterSelection | null>(null);
  const [modalRefreshToken, setModalRefreshToken] = useState<number>(0);

  const [quickFollowUpLead, setQuickFollowUpLead] =
    useState<NewLeadItem | null>(null);
  const [quickFollowUpTaskId, setQuickFollowUpTaskId] = useState<
    string | undefined
  >(undefined);

  const loadPendingData = useCallback(
    async (
      targetPage: number = page,
      stageKeyFilter: ManagerPendingStageKey | "" = selectedStageKey,
      searchTerm: string = appliedSearch,
    ) => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await enquiryService.getManagerPendingFollowUps({
          ...(stageKeyFilter ? { stageKey: stageKeyFilter } : {}),
          ...(searchTerm.trim() ? { search: searchTerm.trim() } : {}),
          page: targetPage,
          limit: 20,
        });
        if (!res.success || !res.data) {
          setError(res.message || "Failed to load pending follow-ups.");
          return;
        }
        setData(res.data);
        setPage(res.data.pagination.page);
      } catch (err: unknown) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to fetch manager pending follow-ups.",
        );
      } finally {
        setIsLoading(false);
      }
    },
    [page, selectedStageKey, appliedSearch],
  );

  useEffect(() => {
    const filtersChanged =
      prevMgrPendingFiltersRef.current.selectedStageKey !== selectedStageKey ||
      prevMgrPendingFiltersRef.current.appliedSearch !== appliedSearch;
    prevMgrPendingFiltersRef.current = { selectedStageKey, appliedSearch };
    void loadPendingData(filtersChanged ? 1 : page, selectedStageKey, appliedSearch);
  }, [selectedStageKey, appliedSearch]);

  const handleOpenUpdateFollowUp = (item: ManagerPendingOverdueLeadItem) => {
    setQuickFollowUpLead(mapOverdueItemToQuickLogLead(item));
    setQuickFollowUpTaskId(item.taskId);
  };

  const handleAfterFollowUpLogged = () => {
    void loadPendingData(page, selectedStageKey, appliedSearch);
    setModalRefreshToken((t) => t + 1);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
    setPage(1);
  };

  const totalOverdueCount = data?.totalOverdueCount ?? 0;
  const items = data?.items ?? [];
  const pagination = data?.pagination ?? {
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  };

  return (
    <div
      className="space-y-6 w-full max-w-full min-w-0 overflow-x-hidden"
      data-testid="manager-pending-followups-page"
    >
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
        <div>
          <BackButton className="mb-2" />
          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-brand-primary uppercase mb-1">
            <span>Neuways CRM</span>
            <span className="text-slate-300">/</span>
            <span>{isTeamLeader ? "Team Leader" : "Manager"}</span>
            <span className="text-slate-300">/</span>
            <span>Pending Follow-ups</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-content-primary tracking-tight">
            Pending Follow-ups
          </h1>
          <p className="text-xs sm:text-sm text-content-muted mt-1 max-w-2xl leading-relaxed">
            Team overdue leads and stage-wise Sales Agent workload for missed
            scheduled follow-ups remaining incomplete.
          </p>
        </div>

        <Button
          size="sm"
          variant="outline"
          icon={<RefreshCw className="h-3.5 w-3.5" />}
          onClick={() =>
            void loadPendingData(page, selectedStageKey, appliedSearch)
          }
          disabled={isLoading}
          className="min-h-[40px] w-full sm:w-auto justify-center"
        >
          Refresh
        </Button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 font-medium">
          {error}
        </div>
      )}

      {/* Main Section 1: Pending Follow-up — Stage-wise Sales Agent Breakdown */}
      <PendingStageAgentBreakdown
        totalOverdueCount={totalOverdueCount}
        stages={data?.stages ?? []}
        agentBreakdown={data?.agentBreakdown ?? []}
        isLoading={isLoading}
        onSelectFilter={(filter) => setSelectedFilter(filter)}
      />

      {/* Main Section 2: Active Pipeline Leads Requiring Action (Strictly Overdue Incomplete Leads) */}
      <div
        data-testid="active-overdue-leads-section"
        className="bg-surface-card border border-edge rounded-xl shadow-xs overflow-hidden"
      >
        <div className="px-4 sm:px-5 py-4 border-b border-edge flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-surface-subtle/30">
          <div className="flex items-center gap-2.5 flex-wrap min-w-0">
            <Clock className="w-4 h-4 text-status-danger shrink-0" />
            <div>
              <h2 className="text-sm sm:text-base font-bold text-content-primary">
                Active Pipeline Leads Requiring Action
              </h2>
              <p className="text-[11px] text-content-muted">
                Sorted oldest missed follow-up first (
                {data?.businessTimezone || "Asia/Kolkata"})
              </p>
            </div>
            <span
              data-testid="active-overdue-count-badge"
              className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200"
            >
              {pagination.total} Overdue
            </span>
          </div>

          {/* Search & Stage Filter Controls */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 w-full lg:w-auto">
            <select
              value={selectedStageKey}
              onChange={(e) => {
                setSelectedStageKey(
                  e.target.value as ManagerPendingStageKey | "",
                );
                setPage(1);
              }}
              aria-label="Filter overdue leads by stage"
              className="min-h-[40px] w-full sm:w-auto px-2.5 py-2 bg-white border border-edge rounded-lg text-xs text-content-primary font-medium"
              data-testid="overdue-stage-filter-select"
            >
              <option value="">All 9 Stages</option>
              <option value="NO_ANSWER">No Answer</option>
              <option value="CALL_BACK_REQUESTED">Call Back Requested</option>
              <option value="CONNECTED">Connected &amp; Discussed</option>
              <option value="DETAILS_SHARED">Details Shared</option>
              <option value="MEETING_SCHEDULED">Meeting Planned</option>
              <option value="MEETING_DONE">Meeting Done</option>
              <option value="SITE_VISIT_PLANNED">Site Visit Planned</option>
              <option value="SITE_VISIT_COMPLETED">Site Visit Done</option>
              <option value="NEGOTIATION">Negotiation</option>
            </select>

            <form
              onSubmit={handleSearchSubmit}
              className="flex items-center gap-1.5 w-full sm:w-auto"
            >
              <div className="relative flex-1 sm:flex-initial">
                <Search className="w-3.5 h-3.5 text-content-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Customer, agent, project..."
                  className="min-h-[40px] pl-8 pr-2.5 py-2 bg-white border border-edge rounded-lg text-xs text-content-primary w-full sm:w-52"
                />
              </div>
              <Button
                type="submit"
                size="sm"
                variant="outline"
                className="min-h-[40px] shrink-0"
              >
                Filter
              </Button>
            </form>
          </div>
        </div>

        {isLoading && items.length === 0 ? (
          <div className="py-12 text-center text-xs text-content-muted">
            Loading overdue incomplete follow-ups...
          </div>
        ) : items.length === 0 ? (
          <div className="py-12 text-center text-content-muted text-xs flex flex-col items-center gap-2">
            <AlertCircle className="w-8 h-8 text-slate-300" />
            <span>No overdue incomplete follow-ups found for your team.</span>
          </div>
        ) : (
          <div className="divide-y divide-edge">
            {items.map((item) => (
              <div
                key={item.enquiryId}
                data-testid={`overdue-lead-row-${item.enquiryId}`}
                className="px-4 sm:px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4 hover:bg-surface-subtle/40 transition-colors"
              >
                <div className="flex flex-col min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-content-primary">
                      {item.customerName}
                    </span>
                    <LeadMobileContactActions
                      displayMobile={item.mobile}
                      rawMobile={item.mobile}
                      normalizedMobile={item.normalizedMobile}
                      leadName={item.customerName}
                      triggerClassName="text-xs font-mono text-brand-primary font-semibold min-h-[32px] inline-flex items-center"
                    />
                    {item.isDoNotContact && (
                      <span
                        data-testid="lead-dnc-badge"
                        className="inline-flex items-center text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-700 border border-red-200"
                        title="Do Not Contact Restricted"
                      >
                        DNC
                      </span>
                    )}
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200">
                      {item.stageLabel}
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-content-secondary border border-slate-200">
                      {item.currentStageLabel} · {item.lastFollowUpOutcomeLabel}
                    </span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                      {item.overdueDurationLabel}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-content-muted">
                    <span className="inline-flex items-center gap-1">
                      <User className="w-3.5 h-3.5 text-slate-400" />
                      Sales Agent:{" "}
                      <strong className="text-content-primary">
                        {item.assignedAgentName}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Building className="w-3.5 h-3.5 text-slate-400" />
                      Project:{" "}
                      <strong className="text-content-secondary">
                        {item.projectName || "General"}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      Scheduled:{" "}
                      <strong className="text-content-secondary">
                        {item.scheduledDate} at {item.scheduledTime}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1 text-red-700 font-semibold">
                      <Clock className="w-3.5 h-3.5" />
                      Overdue Since: {item.overdueSinceLabel}
                    </span>
                  </div>
                  {item.previousRemark && (
                    <p className="text-xs text-content-secondary line-clamp-2">
                      <span className="font-semibold text-content-muted">
                        Last Remark:{" "}
                      </span>
                      {item.previousRemark}
                    </p>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto self-start lg:self-auto shrink-0">
                  <Button
                    size="sm"
                    variant="primary"
                    icon={<PhoneCall className="h-3.5 w-3.5" />}
                    onClick={() => handleOpenUpdateFollowUp(item)}
                    disabled={Boolean(item.isDoNotContact)}
                    data-testid={`overdue-update-btn-${item.enquiryId}`}
                    className="min-h-[40px] w-full sm:w-auto justify-center"
                  >
                    Update Follow-up
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    icon={<ArrowRight className="h-3.5 w-3.5" />}
                    onClick={() =>
                      navigate(
                        isTeamLeader
                          ? `/team-leader/leads/${item.enquiryId}/workflow`
                          : `/manager/leads/${item.enquiryId}/workflow`,
                      )
                    }
                    data-testid={`overdue-open-lead-btn-${item.enquiryId}`}
                    className="min-h-[40px] w-full sm:w-auto justify-center"
                  >
                    Open Lead
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Efficient Server-Side Pagination Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-edge bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
          <span className="text-content-muted">
            Page <strong>{pagination.page}</strong> of{" "}
            <strong>{pagination.totalPages}</strong> ({pagination.total} overdue
            lead{pagination.total === 1 ? "" : "s"})
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={isLoading || pagination.page <= 1}
              onClick={() =>
                void loadPendingData(
                  pagination.page - 1,
                  selectedStageKey,
                  appliedSearch,
                )
              }
              className="min-h-[40px]"
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={isLoading || pagination.page >= pagination.totalPages}
              onClick={() =>
                void loadPendingData(
                  pagination.page + 1,
                  selectedStageKey,
                  appliedSearch,
                )
              }
              className="min-h-[40px]"
            >
              Next
            </Button>
          </div>
        </div>
      </div>

      {/* Filtered Stage / Agent Modal */}
      <FilteredPendingLeadsModal
        filter={selectedFilter}
        refreshToken={modalRefreshToken}
        onClose={() => setSelectedFilter(null)}
        onUpdateFollowUp={handleOpenUpdateFollowUp}
        onOpenLead={(eid) => {
          setSelectedFilter(null);
          navigate(
            isTeamLeader
              ? `/team-leader/leads/${eid}/workflow`
              : `/manager/leads/${eid}/workflow`,
          );
        }}
      />

      {/* Existing Approved Follow-up Update Modal (Design Unchanged) */}
      <QuickCallLogModal
        lead={quickFollowUpLead}
        taskId={quickFollowUpTaskId}
        isOpen={Boolean(quickFollowUpLead)}
        onClose={() => {
          setQuickFollowUpLead(null);
          setQuickFollowUpTaskId(undefined);
        }}
        onLogged={handleAfterFollowUpLogged}
      />
    </div>
  );
};
