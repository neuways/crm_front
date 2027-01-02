import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import {
  useNavigate,
  useOutletContext,
  useSearchParams,
} from "react-router-dom";
import {
  BarChart3,
  Clock,
  XCircle,
  RefreshCw,
  Plus,
  ArrowRight,
  Layers,
  FileSpreadsheet,
  Handshake,
  AlertTriangle,
} from "lucide-react";
import { UserProfile } from "../../types/auth.types.js";
import { Button } from "../../components/ui/Button.js";
import { Card } from "../../components/ui/Card.js";
import { LoadingState } from "../../components/ui/LoadingState.js";
import { ErrorState } from "../../components/ui/ErrorState.js";
import { EmptyState } from "../../components/ui/EmptyState.js";
import { SalesFollowUpManager } from "../sales-dashboard/components/SalesFollowUpManager.js";
import { LeadQualificationMatrix } from "../sales-dashboard/components/LeadQualificationMatrix.js";
import {
  subscribeToFollowUpSyncEvents,
  useLeadQualificationOverview,
} from "../sales-dashboard/hooks/useLeadQualificationOverview.js";
import { useIstMidnightRefresh } from "../../hooks/useIstMidnightRefresh.js";
import { NewLeadTable } from "../sales-dashboard/components/NewLeadTable.js";
import { WorkloadRecordsDrilldown } from "./components/WorkloadRecordsDrilldown.js";
import { NewEnquiryModal } from "../sales-dashboard/components/NewEnquiryModal.js";
import { QuickCallLogModal } from "../sales-dashboard/components/QuickCallLogModal.js";
import { AssignLeadModal } from "../leads/components/AssignLeadModal.js";
import {
  HierarchyLeadFilter,
  type HierarchyFilterValue,
} from "../../components/ui/HierarchyLeadFilter.js";
import {
  loadPageViewState,
  savePageViewState,
} from "../../utils/navigationHistory.js";
import { mapEnquiryToNewLeadItem } from "../sales-dashboard/hooks/useSalesDashboard.js";
import { NewLeadItem, DashboardPeriod } from "../sales-dashboard/types/dashboard.types.js";
import { PeriodSelector } from "../../components/ui/PeriodSelector.js";
import { resolveEnquiryForAssignment } from "../../utils/resolveEnquiryForAssignment.js";
import {
  ASSIGNMENT_LOCKED_MESSAGE,
  isLeadAssignmentLockedForSupervisor,
} from "../../utils/leadAssignment.js";
import { enquiryService } from "../../services/enquiry.service.js";
import {
  ClientDashboardSummaryData,
  IEnquiry,
  SalesFollowUpScheduleData,
  TeamMemberPerformance,
  AgentWorkloadCategory,
  isValidCurrentPipelineSummary,
} from "../../types/enquiry.types.js";

const DEFAULT_MANAGER_SCHEDULE: SalesFollowUpScheduleData = {
  businessTimezone: "Asia/Kolkata",
  evaluatedAt: "",
  counts: { pending: 0, today: 0, future: 0 },
  stageCounts: {
    pending: { connected: 0, details: 0, meeting: 0, siteVisitPlanned: 0 },
    today: { connected: 0, details: 0, meeting: 0, siteVisitPlanned: 0 },
    future: { connected: 0, details: 0, meeting: 0, siteVisitPlanned: 0 },
  },
  sevenStageCounts: {
    pending: {
      connected: 0,
      detailsShared: 0,
      meetingPlanned: 0,
      meetingDone: 0,
      siteVisitPlanned: 0,
      siteVisitDone: 0,
      dealDone: 0,
    },
    today: {
      connected: 0,
      detailsShared: 0,
      meetingPlanned: 0,
      meetingDone: 0,
      siteVisitPlanned: 0,
      siteVisitDone: 0,
      dealDone: 0,
    },
    future: {
      connected: 0,
      detailsShared: 0,
      meetingPlanned: 0,
      meetingDone: 0,
      siteVisitPlanned: 0,
      siteVisitDone: 0,
      dealDone: 0,
    },
  },
  outcomeStageCounts: {
    pending: {
      noAnswer: 0,
      callBackRequested: 0,
      connected: 0,
      detailsShared: 0,
      meetingPlanned: 0,
      meetingDone: 0,
      siteVisitPlanned: 0,
      siteVisitDone: 0,
      negotiation: 0,
    },
    today: {
      noAnswer: 0,
      callBackRequested: 0,
      connected: 0,
      detailsShared: 0,
      meetingPlanned: 0,
      meetingDone: 0,
      siteVisitPlanned: 0,
      siteVisitDone: 0,
      negotiation: 0,
      dealDone: 0,
    },
    future: {
      noAnswer: 0,
      callBackRequested: 0,
      connected: 0,
      detailsShared: 0,
      meetingPlanned: 0,
      meetingDone: 0,
      siteVisitPlanned: 0,
      siteVisitDone: 0,
      negotiation: 0,
    },
    totals: { pending: 0, today: 0, future: 0 },
  },
  outcomesSummary: { negotiation: 0, dealLost: 0, bookedOuterSide: 0, junk: 0 },
  pending: [],
  today: [],
  future: [],
};

interface OutletContextType {
  currentUser: UserProfile;
  onShowPlaceholderNotice: (featureName: string) => void;
}

const hasAssignedAgent = (enquiry: IEnquiry): boolean => {
  if (!enquiry.assignedTo) return false;
  if (typeof enquiry.assignedTo === "string")
    return enquiry.assignedTo.trim().length > 0;
  return Boolean(
    enquiry.assignedTo._id || enquiry.assignedTo.id || enquiry.assignedTo.name,
  );
};

const parseManagerPeriodParam = (raw: string | null): DashboardPeriod => {
  if (raw === "today" || raw === "week" || raw === "month" || raw === "all") return raw;
  return "all";
};

export const ManagerDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedPeriod, setSelectedPeriod] = useState<DashboardPeriod>(() =>
    parseManagerPeriodParam(searchParams.get("period")),
  );
  const [workloadRefreshToken, setWorkloadRefreshToken] = useState<number>(0);
  const { currentUser, onShowPlaceholderNotice } =
    useOutletContext<OutletContextType>();
  const isTeamLeader = currentUser.role === "TEAM_LEADER";
  const [isNewEnquiryModalOpen, setIsNewEnquiryModalOpen] =
    useState<boolean>(false);

  // Manager metrics & team performance state
  const [summary, setSummary] = useState<ClientDashboardSummaryData | null>(
    null,
  );
  const [followUpSchedule, setFollowUpSchedule] =
    useState<SalesFollowUpScheduleData>(DEFAULT_MANAGER_SCHEDULE);
  const [team, setTeam] = useState<TeamMemberPerformance[]>([]);
  const [isLoadingSummary, setIsLoadingSummary] = useState<boolean>(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [reassignTargetLeads, setReassignTargetLeads] = useState<IEnquiry[]>(
    [],
  );
  const [isReassignModalOpen, setIsReassignModalOpen] =
    useState<boolean>(false);
  const [isReassignModalMode, setIsReassignModalMode] = useState<boolean>(true);
  const [quickFollowUpLead, setQuickFollowUpLead] =
    useState<NewLeadItem | null>(null);
  const fetchSeqRef = useRef<number>(0);
  const rawManagerEnquiriesMapRef = useRef<Map<string, IEnquiry>>(new Map());

  // Manager dedicated New Leads table state (team-assigned active leads)
  const [managerNewLeads, setManagerNewLeads] = useState<NewLeadItem[]>([]);
  const [isLoadingManagerLeads, setIsLoadingManagerLeads] =
    useState<boolean>(true);
  const [managerLeadsError, setManagerLeadsError] = useState<string | null>(
    null,
  );
  const [leadsPage, setLeadsPage] = useState<number>(1);
  const [leadsLimit, setLeadsLimit] = useState<number>(10);
  const [leadsTotal, setLeadsTotal] = useState<number>(0);
  const [leadsTotalPages, setLeadsTotalPages] = useState<number>(1);
  const [projectOptions, setProjectOptions] = useState<string[]>([]);
  const [tableStageFilter, setTableStageFilter] = useState<string>("ALL");
  const [tableProjectFilter, setTableProjectFilter] = useState<string>("ALL");
  const hierarchyStateKey = isTeamLeader
    ? "tl_dashboard_hierarchy_filter"
    : "manager_dashboard_hierarchy_filter";
  const [hierarchyFilter, setHierarchyFilter] = useState<HierarchyFilterValue>(
    () => {
      const saved = loadPageViewState<{
        hierarchyFilter?: Partial<HierarchyFilterValue>;
      }>(currentUser?.id ?? null, hierarchyStateKey);
      return {
        managerId: "ALL",
        teamLeaderId: isTeamLeader
          ? "ALL"
          : saved?.hierarchyFilter?.teamLeaderId || "ALL",
        salesAgentId: saved?.hierarchyFilter?.salesAgentId || "ALL",
      };
    },
  );
  const leadsFetchSeqRef = useRef<number>(0);
  const hasLoadedProjectsRef = useRef<boolean>(false);

  const {
    overview: qualificationOverview,
    isLoading: isLoadingQualification,
    error: qualificationError,
    refresh: refreshQualification,
  } = useLeadQualificationOverview({
    enabled: true,
    isDemoMode: false,
    newLeadsPeriod: selectedPeriod,
  });

  const resetPeriodScopedState = useCallback(() => {
    rawManagerEnquiriesMapRef.current.clear();
    setSummary(null);
    setFollowUpSchedule(DEFAULT_MANAGER_SCHEDULE);
    setTeam([]);
    setSummaryError(null);
    setIsLoadingSummary(true);
    setManagerNewLeads([]);
    setManagerLeadsError(null);
    setIsLoadingManagerLeads(true);
    setLeadsTotal(0);
    setLeadsTotalPages(1);
  }, []);

  const urlPeriod = parseManagerPeriodParam(searchParams.get("period"));
  useEffect(() => {
    if (urlPeriod !== selectedPeriod) {
      resetPeriodScopedState();
      setSelectedPeriod(urlPeriod);
      setLeadsPage(1);
    }
  }, [urlPeriod, selectedPeriod, resetPeriodScopedState]);

  const handlePeriodChange = useCallback(
    (nextPeriod: DashboardPeriod) => {
      if (nextPeriod !== selectedPeriod) {
        resetPeriodScopedState();
        setSelectedPeriod(nextPeriod);
        setLeadsPage(1);
      }
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (nextPeriod === "all") {
            next.delete("period");
          } else {
            next.set("period", nextPeriod);
          }
          return next;
        },
        { replace: true },
      );
    },
    [selectedPeriod, resetPeriodScopedState, setSearchParams],
  );

  const mergeProjectOptions = useCallback((incoming?: string[]) => {
    if (!Array.isArray(incoming) || incoming.length === 0) return;
    setProjectOptions((prev) => {
      const byLower = new Map<string, string>();
      const addOpt = (raw?: string) => {
        if (typeof raw !== "string") return;
        const trimmed = raw.trim();
        if (!trimmed || trimmed.toUpperCase() === "ALL") return;
        const lower = trimmed.toLowerCase();
        if (!byLower.has(lower)) {
          byLower.set(lower, trimmed);
        }
      };
      prev.forEach(addOpt);
      incoming.forEach(addOpt);
      return Array.from(byLower.values()).sort((a, b) =>
        a.localeCompare(b, undefined, { sensitivity: "base" }),
      );
    });
  }, []);

  const fetchManagerData = useCallback(
    async (fetchOpts?: { silent?: boolean }) => {
      const reqSeq = ++fetchSeqRef.current;
      if (!fetchOpts?.silent) {
        setIsLoadingSummary(true);
        setSummaryError(null);
      }
      try {
        const [sumRes, teamRes, scheduleRes] = await Promise.all([
          enquiryService.getDashboardSummary({ period: selectedPeriod }),
          enquiryService.getTeamPerformance({ period: selectedPeriod }),
          enquiryService
            .getFollowUpSchedule({
              countsOnly: true,
              includeQualification: false,
              classificationMode: "manager_activity",
              period: selectedPeriod,
            })
            .catch((err: unknown) => ({
              success: false as const,
              message:
                err instanceof Error
                  ? err.message
                  : "Failed to load follow-up schedule.",
              data: undefined,
            })),
        ]);

        if (reqSeq !== fetchSeqRef.current) return;

        const errors: string[] = [];

        if (sumRes.success && sumRes.data) {
          setSummary(sumRes.data);
        } else {
          errors.push(
            sumRes.message || "Failed to load manager dashboard summary.",
          );
        }

        if (scheduleRes?.success && scheduleRes.data) {
          setFollowUpSchedule(scheduleRes.data);
        } else if (scheduleRes) {
          errors.push(
            scheduleRes.message || "Failed to load follow-up schedule.",
          );
        }

        if (teamRes.success && teamRes.data?.team) {
          setTeam(teamRes.data.team);
        } else if (!teamRes.success) {
          errors.push(
            teamRes.message || "Failed to load team performance breakdown.",
          );
        }

        if (errors.length > 0) {
          if (!fetchOpts?.silent) {
            setSummary(null);
            setFollowUpSchedule(DEFAULT_MANAGER_SCHEDULE);
            setTeam([]);
          }
          setSummaryError(errors[0]);
        }
      } catch (err: unknown) {
        if (reqSeq !== fetchSeqRef.current) return;
        if (!fetchOpts?.silent) {
          setSummary(null);
          setFollowUpSchedule(DEFAULT_MANAGER_SCHEDULE);
          setTeam([]);
        }
        setSummaryError(
          err instanceof Error
            ? err.message
            : "An unexpected error occurred while loading manager dashboard.",
        );
      } finally {
        if (reqSeq === fetchSeqRef.current) {
          setIsLoadingSummary(false);
        }
      }
    },
    [selectedPeriod],
  );

  const fetchManagerNewLeads = useCallback(
    async (fetchOpts?: { silent?: boolean }) => {
      const reqSeq = ++leadsFetchSeqRef.current;
      if (!fetchOpts?.silent) {
        setIsLoadingManagerLeads(true);
        setManagerLeadsError(null);
      }
      try {
        const res = await enquiryService.getEnquiries({
          assignedOnly: true,
          unassigned: false,
          includeSelf: true,
          newLeadsOnly: true,
          status: "ACTIVE",
          excludeCompletedDeals: true,
          period: selectedPeriod,
          dateField: "createdAt",
          teamLeaderId:
            !isTeamLeader && hierarchyFilter.teamLeaderId !== "ALL"
              ? hierarchyFilter.teamLeaderId
              : undefined,
          assignedTo:
            hierarchyFilter.salesAgentId !== "ALL"
              ? hierarchyFilter.salesAgentId
              : undefined,
          currentStage:
            tableStageFilter !== "ALL" ? tableStageFilter : undefined,
          project:
            tableProjectFilter !== "ALL" ? tableProjectFilter : undefined,
          includeProjects: !hasLoadedProjectsRef.current ? true : undefined,
          page: leadsPage,
          limit: leadsLimit,
          sortBy: "createdAt",
          sortOrder: "desc",
        });

        if (reqSeq !== leadsFetchSeqRef.current) return;

        if (res.success && res.data) {
          if (Array.isArray((res.data as any).availableProjects)) {
            hasLoadedProjectsRef.current = true;
            mergeProjectOptions((res.data as any).availableProjects);
          }

          const rawRows = (res.data.enquiries || []).filter(hasAssignedAgent);
          const serverTotal =
            res.data.pagination?.total ??
            res.data.pagination?.totalCount ??
            rawRows.length;
          const effectiveTotal =
            (res.data.enquiries || []).length > 0 && rawRows.length === 0
              ? 0
              : serverTotal;
          const computedTotalPages =
            effectiveTotal === 0
              ? 1
              : (res.data.pagination?.totalPages ??
                Math.max(1, Math.ceil(effectiveTotal / leadsLimit)));

          if (
            rawRows.length === 0 &&
            effectiveTotal > 0 &&
            leadsPage > computedTotalPages &&
            computedTotalPages >= 1
          ) {
            setLeadsPage(computedTotalPages);
            return;
          }

          rawRows.forEach((e) => {
            const eid = e.id || (e as any)._id;
            if (eid) {
              rawManagerEnquiriesMapRef.current.set(eid.toString(), e);
            }
          });
          const srOffset = (leadsPage - 1) * leadsLimit;
          setManagerNewLeads(
            rawRows.map((e, idx) => mapEnquiryToNewLeadItem(e, idx, srOffset)),
          );
          setLeadsTotal(effectiveTotal);
          setLeadsTotalPages(Math.max(1, computedTotalPages));
        } else {
          if (!fetchOpts?.silent) {
            setManagerNewLeads([]);
            setLeadsTotal(0);
            setLeadsTotalPages(1);
          }
          setManagerLeadsError(res.message || "Failed to load team New Leads.");
        }
      } catch (err: unknown) {
        if (reqSeq !== leadsFetchSeqRef.current) return;
        if (!fetchOpts?.silent) {
          setManagerNewLeads([]);
          setLeadsTotal(0);
          setLeadsTotalPages(1);
        }
        setManagerLeadsError(
          err instanceof Error ? err.message : "Unable to load team New Leads.",
        );
      } finally {
        if (reqSeq === leadsFetchSeqRef.current) {
          setIsLoadingManagerLeads(false);
        }
      }
    },
    [
      leadsPage,
      leadsLimit,
      selectedPeriod,
      tableStageFilter,
      tableProjectFilter,
      isTeamLeader,
      hierarchyFilter.teamLeaderId,
      hierarchyFilter.salesAgentId,
      mergeProjectOptions,
    ],
  );

  useEffect(() => {
    savePageViewState(currentUser?.id ?? null, hierarchyStateKey, {
      hierarchyFilter,
    });
  }, [currentUser?.id, hierarchyStateKey, hierarchyFilter]);

  useEffect(() => {
    fetchManagerData();
  }, [fetchManagerData]);

  useEffect(() => {
    fetchManagerNewLeads();
  }, [fetchManagerNewLeads]);

  // Auto-refresh when network connectivity is restored, follow-up updates occur, focus returns, or cross-tab sync fires
  useEffect(() => {
    return subscribeToFollowUpSyncEvents(() => {
      void fetchManagerData({ silent: true });
      void fetchManagerNewLeads({ silent: true });
      setWorkloadRefreshToken((prev) => prev + 1);
    });
  }, [fetchManagerData, fetchManagerNewLeads]);

  useIstMidnightRefresh(
    () => {
      void fetchManagerData({ silent: true });
      void fetchManagerNewLeads({ silent: true });
      setWorkloadRefreshToken((prev) => prev + 1);
    },
    { nextTransitionAt: followUpSchedule.nextTransitionAt },
  );

  const handleRefreshAll = useCallback(() => {
    void fetchManagerData();
    void fetchManagerNewLeads();
    void refreshQualification();
    setWorkloadRefreshToken((prev) => prev + 1);
  }, [fetchManagerData, fetchManagerNewLeads, refreshQualification]);

  const workloadAgentParam = searchParams.get("workloadAgent") || "";
  const rawWorkloadCategoryParam = (
    searchParams.get("workloadCategory") || ""
  ).toUpperCase();
  const activeWorkloadSelection = useMemo(() => {
    const validCategories: AgentWorkloadCategory[] = [
      "ACTIVE_LEADS",
      "TODAY_LEADS",
      "PENDING_TASKS",
      "FUTURE_TASKS",
      "COMPLETED_DEALS",
    ];
    if (
      !workloadAgentParam ||
      !validCategories.includes(
        rawWorkloadCategoryParam as AgentWorkloadCategory,
      )
    ) {
      return null;
    }
    const matchedMember = team.find((m) => m.id === workloadAgentParam);
    return {
      agentId: workloadAgentParam,
      agentName:
        matchedMember?.name ||
        searchParams.get("workloadAgentName") ||
        "Sales Agent",
      category: rawWorkloadCategoryParam as AgentWorkloadCategory,
    };
  }, [workloadAgentParam, rawWorkloadCategoryParam, team, searchParams]);

  const handleSelectWorkloadCount = (
    member: TeamMemberPerformance,
    category: AgentWorkloadCategory,
  ) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("workloadAgent", member.id);
    nextParams.set("workloadCategory", category);
    nextParams.set("workloadAgentName", member.name);
    setSearchParams(nextParams);
  };

  const handleCloseWorkloadDrilldown = () => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("workloadAgent");
    nextParams.delete("workloadCategory");
    nextParams.delete("workloadAgentName");
    setSearchParams(nextParams);
  };

  const handleOpenLeadDetails = (lead: NewLeadItem) => {
    navigate(
      isTeamLeader
        ? `/team-leader/leads/${lead.id}/workflow`
        : `/manager/leads/${lead.id}/workflow`,
    );
  };

  const handleOpenAssignFromNewLead = async (lead: NewLeadItem) => {
    const rawCached = rawManagerEnquiriesMapRef.current.get(lead.id);
    if (
      isLeadAssignmentLockedForSupervisor(lead, currentUser) ||
      (rawCached && isLeadAssignmentLockedForSupervisor(rawCached, currentUser))
    ) {
      onShowPlaceholderNotice(ASSIGNMENT_LOCKED_MESSAGE);
      return;
    }
    setIsReassignModalMode(Boolean(lead.assignedTo));
    const resolved = await resolveEnquiryForAssignment(
      lead,
      rawManagerEnquiriesMapRef.current,
    );
    if (isLeadAssignmentLockedForSupervisor(resolved, currentUser)) {
      onShowPlaceholderNotice(ASSIGNMENT_LOCKED_MESSAGE);
      return;
    }
    setReassignTargetLeads([resolved]);
    setIsReassignModalOpen(true);
  };

  // Preserved Outcome & Overdue Metrics
  const dealLostCount =
    followUpSchedule.outcomesSummary?.dealLost ?? summary?.dealLostCount ?? 0;
  const negotiationCount =
    followUpSchedule.outcomesSummary?.negotiation ??
    summary?.negotiationCount ??
    0;
  const bookedOuterSideCount =
    followUpSchedule.outcomesSummary?.bookedOuterSide ??
    summary?.bookedOuterSideCount ??
    0;
  const overdueFollowUpCount =
    followUpSchedule.outcomeStageCounts?.totals?.pending ??
    followUpSchedule.counts?.pending ??
    0;

  // Authoritative 10-card Current Lead Pipeline Overview (backed by currentStageResolver;
  // excludes untouched New Leads and excludes Junk / Booked Other / Booked by Someone / legacy rejected)
  const rawCp = summary?.currentPipeline;
  const hasValidCurrentPipeline = isValidCurrentPipelineSummary(rawCp);
  const cp = hasValidCurrentPipeline ? rawCp : null;
  const stageConnected = cp?.connected ?? 0;
  const stageDetailsShared = cp?.detailsShared ?? 0;
  const stageMeetingPlanned = cp?.meetingPlanned ?? 0;
  const stageSiteVisitPlanned = cp?.siteVisitPlanned ?? 0;
  const stageMeetingDone = cp?.meetingDone ?? 0;
  const stageSiteVisitDone = cp?.siteVisitDone ?? 0;
  const stageNegotiation = cp?.negotiation ?? 0;
  const stageDealDone = cp?.dealDone ?? 0;
  const stageDealLost = cp?.dealLost ?? cp?.rejectionBreakdown?.dealLost ?? 0;
  const stageNotInterested =
    cp?.notInterested ?? cp?.rejectionBreakdown?.notInterested ?? 0;
  const currentPipelineTotal = cp
    ? stageConnected +
      stageDetailsShared +
      stageMeetingPlanned +
      stageSiteVisitPlanned +
      stageMeetingDone +
      stageSiteVisitDone +
      stageNegotiation +
      stageDealDone +
      stageDealLost +
      stageNotInterested
    : 0;
  const pipelineStageItems = [
    {
      key: "connected",
      testId: "pipeline-stage-connected",
      label: "Connected & Discussed",
      count: stageConnected,
      dotCls: "bg-sky-600",
      valueCls: "text-sky-700",
      cardCls: "border-edge bg-surface-page/70 hover:border-brand-primary/50 hover:bg-blue-50/40",
      title: "Unique leads currently at Connected & Discussed stage",
      onClick: () => navigate("/leads?tab=active&pipelineStage=CONNECTED"),
    },
    {
      key: "details-shared",
      testId: "pipeline-stage-details-shared",
      label: "Details Shared",
      count: stageDetailsShared,
      dotCls: "bg-indigo-600",
      valueCls: "text-indigo-700",
      cardCls: "border-edge bg-surface-page/70 hover:border-brand-primary/50 hover:bg-blue-50/40",
      title: "Unique leads currently at Details Shared stage",
      onClick: () => navigate("/leads?tab=active&pipelineStage=DETAILS_SHARED"),
    },
    {
      key: "meeting-planned",
      testId: "pipeline-stage-meeting-planned",
      label: "Meeting Planned",
      count: stageMeetingPlanned,
      dotCls: "bg-purple-600",
      valueCls: "text-content-primary",
      cardCls: "border-edge bg-surface-page/70 hover:border-brand-primary/50 hover:bg-blue-50/40",
      title: "Unique leads currently at Meeting Planned stage",
      onClick: () => navigate("/leads?tab=active&pipelineStage=MEETING_PLAN"),
    },
    {
      key: "site-visit-planned",
      testId: "pipeline-stage-site-visit-planned",
      label: "Site Visit Planned",
      count: stageSiteVisitPlanned,
      dotCls: "bg-amber-500",
      valueCls: "text-content-primary",
      cardCls: "border-edge bg-surface-page/70 hover:border-brand-primary/50 hover:bg-blue-50/40",
      title: "Unique leads currently at Site Visit Planned stage",
      onClick: () => navigate("/leads?tab=active&pipelineStage=SITE_VISIT_PLAN"),
    },
    {
      key: "meeting-done",
      testId: "pipeline-stage-meeting-done",
      label: "Meeting Done",
      count: stageMeetingDone,
      dotCls: "bg-fuchsia-600",
      valueCls: "text-fuchsia-700",
      cardCls: "border-edge bg-surface-page/70 hover:border-brand-primary/50 hover:bg-blue-50/40",
      title: "Unique leads currently at Meeting Done stage",
      onClick: () => navigate("/leads?tab=active&pipelineStage=MEETING_DONE"),
    },
    {
      key: "site-visit-done",
      testId: "pipeline-stage-site-visit-done",
      label: "Site Visit Done",
      count: stageSiteVisitDone,
      dotCls: "bg-teal-600",
      valueCls: "text-teal-700",
      cardCls: "border-edge bg-surface-page/70 hover:border-brand-primary/50 hover:bg-blue-50/40",
      title: "Unique leads currently at Site Visit Done stage",
      onClick: () => navigate("/leads?tab=active&pipelineStage=SITE_VISIT_COMPLETED"),
    },
    {
      key: "negotiation",
      testId: "pipeline-stage-negotiation",
      label: "Negotiation",
      count: stageNegotiation,
      dotCls: "bg-violet-600",
      valueCls: "text-content-primary",
      cardCls: "border-edge bg-surface-page/70 hover:border-brand-primary/50 hover:bg-blue-50/40",
      title: "Unique leads currently in Negotiation stage",
      onClick: () => navigate("/leads?tab=active&pipelineStage=NEGOTIATION"),
    },
    {
      key: "deal-done",
      testId: "pipeline-stage-deal-done",
      label: "Deal Done",
      count: stageDealDone,
      dotCls: "bg-emerald-600",
      valueCls: "text-emerald-700",
      cardCls: "border-edge bg-surface-page/70 hover:border-brand-primary/50 hover:bg-blue-50/40",
      title: "Completed & finalized Deal Done leads",
      onClick: () => navigate("/leads?tab=active&pipelineStage=DEAL_DONE"),
    },
    {
      key: "deal-lost",
      testId: "pipeline-stage-deal-lost",
      label: "Deal Lost",
      count: stageDealLost,
      dotCls: "bg-red-600",
      valueCls: "text-red-700",
      cardCls: "border-red-200 bg-red-50/40 hover:border-red-400 hover:bg-red-50/80",
      title: "Unique leads whose current terminal classification is Deal Lost",
      onClick: () =>
        navigate("/leads?tab=rejected&pipelineStage=DEAL_LOST&rejectionReason=DEAL_LOST"),
    },
    {
      key: "not-interested",
      testId: "pipeline-stage-not-interested",
      label: "Not Interested",
      count: stageNotInterested,
      dotCls: "bg-red-600",
      valueCls: "text-red-700",
      cardCls: "border-red-200 bg-red-50/40 hover:border-red-400 hover:bg-red-50/80",
      title: "Unique leads whose current terminal classification is Not Interested",
      onClick: () =>
        navigate("/leads?tab=rejected&pipelineStage=NOT_INTERESTED&rejectionReason=NOT_INTERESTED"),
    },
  ];
  return (
    <div className="w-full max-w-full min-w-0 overflow-x-hidden space-y-6">
      {/* -------------------------------------------------------------
       * Top Dashboard Header & Controls
       * ------------------------------------------------------------- */}
      <div className="flex flex-col xl:flex-row xl:flex-wrap xl:items-center justify-between gap-4 pb-2 min-w-0">
        <div className="min-w-0 xl:flex-1 xl:min-w-[400px]">
          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-brand-primary uppercase mb-1">
            <span>Neuways CRM</span>
            <span className="text-slate-300">/</span>
            <span className="truncate">
              {isTeamLeader ? "Team Leader Dashboard" : "Manager Dashboard"}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-content-primary tracking-tight">
            {isTeamLeader ? "Team Leader Dashboard" : "Manager Dashboard"}
          </h1>
          <p className="text-xs sm:text-sm text-content-muted mt-1 max-w-2xl leading-relaxed break-words">
            Welcome back,{" "}
            <span className="font-semibold text-content-secondary">
              {currentUser.name}
            </span>
            .{" "}
            {isTeamLeader
              ? "Real-time performance overview, lead pipeline, and workload tracking for your supervised sales team."
              : "Real-time performance overview, lead pipeline, and workload tracking for your sales team."}
          </p>
        </div>

        {/* Right: Period Filter, Controls & Actions */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center xl:flex-col xl:items-end 2xl:flex-row 2xl:items-center gap-2.5 w-full xl:w-auto max-w-full min-w-0">
          <PeriodSelector
            selectedPeriod={selectedPeriod}
            onPeriodChange={handlePeriodChange}
          />
          <div
            data-testid="manager-action-buttons"
            className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2 w-full sm:w-auto"
          >
            <Button
              size="sm"
              variant="outline"
              icon={
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isLoadingSummary || isLoadingManagerLeads ? "animate-spin" : ""}`}
                />
              }
              onClick={handleRefreshAll}
              disabled={isLoadingSummary || isLoadingManagerLeads}
              className="min-h-[40px] w-full sm:w-auto justify-center"
            >
              Refresh
            </Button>

            <Button
              size="sm"
              variant="outline"
              icon={<BarChart3 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />}
              onClick={() =>
                navigate(
                  isTeamLeader
                    ? "/team-leader/team-performance"
                    : "/manager/team-performance",
                )
              }
              className="min-h-[40px] w-full sm:w-auto justify-center"
            >
              Team Performance
            </Button>

            <Button
              size="sm"
              variant="outline"
              icon={
                <FileSpreadsheet className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-emerald-600 shrink-0" />
              }
              onClick={() => navigate("/bulk-upload")}
              title="Bulk Data Upload (Excel / CSV)"
              className="hover:border-emerald-500 hover:text-emerald-700 font-medium min-h-[40px] w-full sm:w-auto justify-center"
            >
              <span className="sm:hidden">Bulk Upload</span>
              <span className="hidden sm:inline">Bulk Data Upload</span>
              <span className="hidden sm:inline-block text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                Excel / CSV
              </span>
            </Button>

            <Button
              size="sm"
              variant="primary"
              icon={<Plus className="h-4 w-4" />}
              onClick={() => setIsNewEnquiryModalOpen(true)}
              className="w-full sm:w-auto min-h-[40px] shadow-sm shadow-blue-500/20 justify-center"
              data-testid="manager-new-lead-btn"
            >
              New Lead
            </Button>
          </div>
        </div>
      </div>

      {summaryError && summary && (
        <ErrorState
          message={summaryError}
          onRetry={() => void fetchManagerData()}
        />
      )}

      {isLoadingSummary && !summary ? (
        <LoadingState message="Loading manager overview metrics..." rows={2} />
      ) : summaryError && !summary ? (
        <ErrorState
          message={summaryError}
          onRetry={() => void fetchManagerData()}
        />
      ) : (
        <>
          {/* -------------------------------------------------------------
           * Authoritative 10-Stage Lead Pipeline Overview
           * ------------------------------------------------------------- */}
          <Card noPadding className="p-3.5 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2.5 mb-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Layers className="w-4 h-4 text-brand-primary shrink-0" />
                  <h2 className="text-sm sm:text-base font-bold text-content-primary">
                    Lead Pipeline Overview
                  </h2>
                  <span
                    data-testid="pipeline-records-badge"
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap tabular-nums ${
                      hasValidCurrentPipeline
                        ? "bg-blue-50 text-brand-primary border-blue-200"
                        : isLoadingSummary
                          ? "bg-surface-subtle text-content-muted border-edge"
                          : "bg-red-50 text-red-700 border-red-200"
                    }`}
                  >
                    {isLoadingSummary && !summary
                      ? "Loading…"
                      : hasValidCurrentPipeline
                        ? `${currentPipelineTotal} Pipeline Records`
                        : "Pipeline Unavailable"}
                  </span>
                </div>
                <p className="text-xs text-content-muted mt-0.5">
                  Click any stage to view matching leads in your team&apos;s current pipeline
                </p>
              </div>

              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  navigate(
                    isTeamLeader ? "/team-leader/leads" : "/manager/leads",
                  )
                }
                icon={<ArrowRight className="w-3.5 h-3.5" />}
                className="shrink-0 min-h-[40px] whitespace-nowrap"
              >
                Inspect Leads
              </Button>
            </div>

            {isLoadingSummary && !summary ? (
              <div
                data-testid="pipeline-loading-state"
                className="grid grid-cols-2 md:grid-cols-5 gap-2"
              >
                {Array.from({ length: 10 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-[50px] rounded-md border border-edge bg-surface-subtle animate-pulse"
                  />
                ))}
              </div>
            ) : !hasValidCurrentPipeline ? (
              <div
                data-testid="pipeline-error-state"
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-md border border-red-200 bg-red-50/60 text-xs text-red-800"
              >
                <span>
                  Lead Pipeline Overview data is missing or unavailable from the dashboard summary API.
                </span>
                <button
                  type="button"
                  onClick={() => void fetchManagerData()}
                  className="px-2.5 py-1 rounded border border-red-300 bg-white text-red-700 font-semibold hover:bg-red-50 cursor-pointer"
                >
                  Retry
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                {pipelineStageItems.map((stage) => {
                  const isInteractive = stage.count > 0;
                  return (
                    <button
                      key={stage.key}
                      type="button"
                      data-testid={stage.testId}
                      disabled={!isInteractive}
                      aria-label={`Filter leads by ${stage.label} (${stage.count})`}
                      title={stage.title}
                      onClick={stage.onClick}
                      className={`flex flex-col items-start gap-0.5 px-2.5 py-1.5 rounded-md border text-left transition-colors min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/40 ${
                        isInteractive
                          ? `cursor-pointer ${stage.cardCls}`
                          : `${stage.cardCls.split(" hover:")[0]} cursor-default`
                      }`}
                    >
                      <div className="flex items-center gap-1.5 w-full min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${stage.dotCls}`}
                          aria-hidden="true"
                        />
                        <span className="text-[11px] font-medium text-content-muted truncate">
                          {stage.label}
                        </span>
                      </div>
                      <span
                        className={`text-base font-bold leading-5 tabular-nums ${stage.valueCls}`}
                      >
                        {stage.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>
          {/* -------------------------------------------------------------
           * Simplified Team Follow-up & Outcome Visibility
           * ------------------------------------------------------------- */}
          <div className="space-y-4 min-w-0">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <button
                type="button"
                onClick={() =>
                  navigate("/leads?tab=active&outcome=NEGOTIATION")
                }
                className="min-w-0 min-h-[40px] p-3.5 rounded-xl bg-violet-50/70 border border-violet-200 hover:border-violet-400 text-left transition-all cursor-pointer flex flex-col justify-between"
              >
                <div className="flex items-center justify-between gap-1.5 text-xs font-bold text-violet-800">
                  <span className="leading-snug">In Negotiation</span>
                  <Handshake className="w-4 h-4 text-violet-600 shrink-0" />
                </div>
                <div className="text-2xl font-extrabold text-violet-950 mt-1">
                  {negotiationCount}
                </div>
                <p className="text-[11px] text-violet-700 mt-0.5 leading-snug">
                  Active commercial discussions
                </p>
              </button>

              <button
                type="button"
                onClick={() =>
                  navigate("/leads?tab=rejected&closureType=DEAL_LOST")
                }
                className="min-w-0 min-h-[40px] p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 hover:border-amber-400 text-left transition-all cursor-pointer flex flex-col justify-between"
              >
                <div className="flex items-center justify-between gap-1.5 text-xs font-bold text-amber-800">
                  <span className="leading-snug">Deal Lost</span>
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                </div>
                <div className="text-2xl font-extrabold text-amber-950 mt-1">
                  {dealLostCount}
                </div>
                <p className="text-[11px] text-amber-700 mt-0.5 leading-snug">
                  Late-stage lost opportunities
                </p>
              </button>

              <button
                type="button"
                onClick={() =>
                  navigate("/leads?tab=rejected&closureType=BOOKED_OUTER_SIDE")
                }
                className="min-w-0 min-h-[40px] p-3.5 rounded-xl bg-yellow-50/80 border border-yellow-300 hover:border-yellow-500 text-left transition-all cursor-pointer flex flex-col justify-between"
              >
                <div className="flex items-center justify-between gap-1.5 text-xs font-bold text-yellow-900">
                  <span className="leading-snug">Booked in Outer Side</span>
                  <XCircle className="w-4 h-4 text-yellow-700 shrink-0" />
                </div>
                <div className="text-2xl font-extrabold text-yellow-950 mt-1">
                  {bookedOuterSideCount}
                </div>
                <p className="text-[11px] text-yellow-800 mt-0.5 leading-snug">
                  Tracked separate from Deal Lost
                </p>
              </button>

              <button
                type="button"
                onClick={() => navigate("/follow-ups/pending")}
                className="min-w-0 min-h-[40px] p-3.5 rounded-xl bg-rose-50/70 border border-rose-200 hover:border-rose-400 text-left transition-all cursor-pointer flex flex-col justify-between"
              >
                <div className="flex items-center justify-between gap-1.5 text-xs font-bold text-rose-800">
                  <span className="leading-snug">Overdue Follow-ups</span>
                  <Clock className="w-4 h-4 text-rose-600 shrink-0" />
                </div>
                <div className="text-2xl font-extrabold text-rose-950 mt-1">
                  {overdueFollowUpCount}
                </div>
                <p className="text-[11px] text-rose-700 mt-0.5 leading-snug">
                  Missed team schedule backlog
                </p>
              </button>
            </div>

            {/* -------------------------------------------------------------
             * Dedicated Team New Leads Table (Above Pending Leads)
             * ------------------------------------------------------------- */}
            <HierarchyLeadFilter
              role={isTeamLeader ? "TEAM_LEADER" : "MANAGER"}
              value={hierarchyFilter}
              onChange={(next) => {
                setHierarchyFilter(next);
                setLeadsPage(1);
              }}
              testIdPrefix={
                isTeamLeader ? "tl-hierarchy-filter" : "manager-hierarchy-filter"
              }
            />

            <NewLeadTable
              title="New Leads"
              leads={managerNewLeads}
              isLoading={isLoadingManagerLeads}
              error={managerLeadsError}
              selectedPeriod={selectedPeriod}
              onPeriodChange={handlePeriodChange}
              onRetry={() => void fetchManagerNewLeads()}
              onLeadClick={handleOpenLeadDetails}
              onFollowUpClick={(lead) => setQuickFollowUpLead(lead)}
              onAssignLeadClick={handleOpenAssignFromNewLead}
              onShowNotice={onShowPlaceholderNotice}
              hideAgentFilter={false}
              showProjectFilter={true}
              projectOptions={projectOptions}
              initialStageFilter={tableStageFilter}
              onStageFilterChange={(nextStage) => {
                setTableStageFilter(nextStage);
                setLeadsPage(1);
              }}
              initialProjectFilter={tableProjectFilter}
              onProjectFilterChange={(nextProject) => {
                setTableProjectFilter(nextProject);
                setLeadsPage(1);
              }}
              onResetServerFilters={() => {
                setTableStageFilter("ALL");
                setTableProjectFilter("ALL");
                setHierarchyFilter({
                  managerId: "ALL",
                  teamLeaderId: "ALL",
                  salesAgentId: "ALL",
                });
                setLeadsPage(1);
              }}
              serverPagination={{
                page: leadsPage,
                limit: leadsLimit,
                total: leadsTotal,
                totalPages: leadsTotalPages,
                pageSizeOptions: [10, 25, 50],
                onPageChange: (nextPage) => setLeadsPage(nextPage),
                onPageSizeChange: (nextLimit) => {
                  setLeadsLimit(nextLimit);
                  setLeadsPage(1);
                },
              }}
            />

            {isTeamLeader ? (
              <SalesFollowUpManager
                schedule={followUpSchedule}
                isLoading={isLoadingSummary}
                selectedPeriod={selectedPeriod}
                viewerRole="TEAM_LEADER"
                classificationMode="manager_activity"
                mobileStagePills={true}
                onRefresh={handleRefreshAll}
              />
            ) : (
              <SalesFollowUpManager
                schedule={followUpSchedule}
                isLoading={isLoadingSummary}
                selectedPeriod={selectedPeriod}
                viewerRole="MANAGER"
                classificationMode="manager_activity"
                mobileStagePills={true}
                onRefresh={handleRefreshAll}
              />
            )}
          </div>
          {/* -------------------------------------------------------------
           * Team Workload Quick Overview Table
           * ------------------------------------------------------------- */}
          <Card noPadding>
            {activeWorkloadSelection ? (
              <WorkloadRecordsDrilldown
                agentId={activeWorkloadSelection.agentId}
                agentName={activeWorkloadSelection.agentName}
                category={activeWorkloadSelection.category}
                period={selectedPeriod}
                refreshToken={workloadRefreshToken}
                onBack={handleCloseWorkloadDrilldown}
                onNavigate={(path) => navigate(path)}
                onParentRefresh={handleRefreshAll}
              />
            ) : (
              <>
                <div className="p-4 sm:p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-edge">
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-content-primary">
                      Sales Team Workload Snapshot
                    </h3>
                    <p className="text-xs text-content-muted mt-0.5">
                      {isTeamLeader
                        ? "Sales agents reporting under your Team Leader supervision · Click any count to view records"
                        : "Team Leaders & Sales Agents across your managerial hierarchy · Click any count to view records"}
                    </p>
                  </div>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      navigate(
                        isTeamLeader
                          ? "/team-leader/team-performance"
                          : "/manager/team-performance",
                      )
                    }
                    icon={<ArrowRight className="w-3.5 h-3.5" />}
                    className="shrink-0 w-full sm:w-auto min-h-[40px]"
                  >
                    Team Performance
                  </Button>
                </div>

                {team.length === 0 ? (
                  <div className="p-6">
                    <EmptyState
                      title="No Team Members"
                      description="No sales agents are currently linked to your management account."
                    />
                  </div>
                ) : (
                  <>
                    {/* Mobile Agent Workload Cards (< md) */}
                    <div
                      data-testid="team-workload-mobile-cards"
                      className="md:hidden divide-y divide-edge-subtle"
                    >
                      {team.map((member) => (
                        <div
                          key={`mobile-workload-${member.id}`}
                          data-testid={`team-workload-card-${member.id}`}
                          className="p-3.5 space-y-3 bg-surface-card"
                        >
                          {/* Card Header */}
                          <div className="flex items-start justify-between gap-2.5">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-semibold text-sm text-content-primary truncate max-w-full">
                                  {member.name}
                                </span>
                                {member.role === "TEAM_LEADER" && (
                                  <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
                                    Team Leader
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-content-muted font-mono truncate mt-0.5">
                                {member.email}
                              </div>
                              {!isTeamLeader &&
                                member.managerName &&
                                member.role !== "TEAM_LEADER" && (
                                  <div className="text-[10px] text-content-muted truncate mt-0.5">
                                    Reports to {member.managerName}
                                  </div>
                                )}
                            </div>

                            <span
                              className={`px-2 py-0.5 text-[10px] font-bold rounded-full shrink-0 ${
                                member.isActive
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : "bg-slate-100 text-slate-500"
                              }`}
                            >
                              {member.isActive ? "Active" : "Inactive"}
                            </span>
                          </div>

                          {/* Card Body: 5 Clickable Stats */}
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                handleSelectWorkloadCount(
                                  member,
                                  "ACTIVE_LEADS",
                                )
                              }
                              aria-label={`View Active Leads for ${member.name}: ${member.activeLeadsCount}`}
                              className="min-h-[40px] w-full min-w-0 px-2.5 py-2 rounded-lg border border-blue-200/80 bg-blue-50/50 hover:bg-blue-100/70 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
                            >
                              <span className="text-[11px] font-semibold text-content-secondary truncate">
                                Active Leads
                              </span>
                              <span className="text-sm font-extrabold text-brand-primary tabular-nums shrink-0">
                                {member.activeLeadsCount}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                handleSelectWorkloadCount(member, "TODAY_LEADS")
                              }
                              aria-label={`View Today's Leads for ${member.name}: ${member.todayLeadsCount ?? 0}`}
                              className={`min-h-[40px] w-full min-w-0 px-2.5 py-2 rounded-lg border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                (member.todayLeadsCount ?? 0) > 0
                                  ? "border-indigo-200 bg-indigo-50/80 hover:bg-indigo-100"
                                  : "border-edge bg-surface-subtle/60 hover:bg-slate-100"
                              }`}
                            >
                              <span className="text-[11px] font-semibold text-content-secondary truncate">
                                Today&apos;s Leads
                              </span>
                              <span
                                className={`text-sm font-extrabold tabular-nums shrink-0 ${
                                  (member.todayLeadsCount ?? 0) > 0
                                    ? "text-indigo-700"
                                    : "text-slate-600"
                                }`}
                              >
                                {member.todayLeadsCount ?? 0}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                handleSelectWorkloadCount(
                                  member,
                                  "PENDING_TASKS",
                                )
                              }
                              aria-label={`View Pending Tasks for ${member.name}: ${member.pendingFollowUpsCount}`}
                              className={`min-h-[40px] w-full min-w-0 px-2.5 py-2 rounded-lg border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                member.pendingFollowUpsCount > 0
                                  ? "border-amber-200 bg-amber-50/80 hover:bg-amber-100"
                                  : "border-edge bg-surface-subtle/60 hover:bg-slate-100"
                              }`}
                            >
                              <span className="text-[11px] font-semibold text-content-secondary truncate">
                                Pending Tasks
                              </span>
                              <span
                                className={`text-sm font-extrabold tabular-nums shrink-0 ${
                                  member.pendingFollowUpsCount > 0
                                    ? "text-amber-800"
                                    : "text-slate-600"
                                }`}
                              >
                                {member.pendingFollowUpsCount}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                handleSelectWorkloadCount(
                                  member,
                                  "FUTURE_TASKS",
                                )
                              }
                              aria-label={`View Future Tasks for ${member.name}: ${member.futureFollowUpsCount}`}
                              className="min-h-[40px] w-full min-w-0 px-2.5 py-2 rounded-lg border border-edge bg-surface-subtle/60 hover:bg-slate-100 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
                            >
                              <span className="text-[11px] font-semibold text-content-secondary truncate">
                                Future Tasks
                              </span>
                              <span className="text-sm font-extrabold text-slate-700 tabular-nums shrink-0">
                                {member.futureFollowUpsCount}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                handleSelectWorkloadCount(
                                  member,
                                  "COMPLETED_DEALS",
                                )
                              }
                              aria-label={`View Completed Deals for ${member.name}: ${member.completedDealsCount}`}
                              className="col-span-2 sm:col-span-1 min-h-[40px] w-full min-w-0 px-2.5 py-2 rounded-lg border border-emerald-200/80 bg-emerald-50/60 hover:bg-emerald-100/70 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
                            >
                              <span className="text-[11px] font-semibold text-content-secondary truncate">
                                Completed Deals
                              </span>
                              <span className="text-sm font-extrabold text-emerald-700 tabular-nums shrink-0">
                                {member.completedDealsCount}
                              </span>
                            </button>
                          </div>

                          {/* Card Footer */}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              navigate(
                                isTeamLeader
                                  ? `/team-leader/team-performance/${member.id}`
                                  : `/manager/team-performance/${member.id}`,
                              )
                            }
                            className="w-full min-h-[40px] text-xs justify-center"
                          >
                            Manage
                          </Button>
                        </div>
                      ))}
                    </div>

                    {/* Desktop Table (>= md) */}
                    <div className="hidden md:block overflow-x-auto custom-scrollbar">
                      <table className="hidden md:table w-full text-left border-collapse text-xs sm:text-sm">
                        <thead>
                          <tr className="bg-surface-table-header border-b border-edge text-[11px] font-bold text-content-muted uppercase tracking-wider">
                            <th className="py-3 px-6">Agent Name</th>
                            <th className="py-3 px-3">Status</th>
                            <th className="py-3 px-3 text-center">
                              Active Leads
                            </th>
                            <th className="py-3 px-3 text-center">
                              Today&apos;s Leads
                            </th>
                            <th className="py-3 px-3 text-center">
                              Pending Tasks
                            </th>
                            <th className="py-3 px-3 text-center">
                              Future Tasks
                            </th>
                            <th className="py-3 px-3 text-center">
                              Completed Deals
                            </th>
                            <th className="py-3 px-6 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-edge-subtle">
                          {team.map((member) => (
                            <tr
                              key={member.id}
                              className="hover:bg-surface-table-hover transition-colors"
                            >
                              <td className="py-3 px-6">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-semibold text-content-primary">
                                    {member.name}
                                  </span>
                                  {member.role === "TEAM_LEADER" && (
                                    <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider rounded bg-amber-50 text-amber-800 border border-amber-200">
                                      Team Leader
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-content-muted font-mono">
                                  {member.email}
                                </div>
                                {!isTeamLeader &&
                                  member.managerName &&
                                  member.role !== "TEAM_LEADER" && (
                                    <div className="text-[10px] text-content-muted">
                                      Reports to {member.managerName}
                                    </div>
                                  )}
                              </td>
                              <td className="py-3 px-3">
                                <span
                                  className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                                    member.isActive
                                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                      : "bg-slate-100 text-slate-500"
                                  }`}
                                >
                                  {member.isActive ? "Active" : "Inactive"}
                                </span>
                              </td>
                              <td className="py-3 px-3 text-center">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSelectWorkloadCount(
                                      member,
                                      "ACTIVE_LEADS",
                                    )
                                  }
                                  title={`View ${member.name}'s Active Leads (${member.activeLeadsCount})`}
                                  aria-label={`View Active Leads for ${member.name}: ${member.activeLeadsCount}`}
                                  className="inline-flex items-center justify-center min-w-[2.25rem] px-2.5 py-1 rounded-md font-bold text-brand-primary cursor-pointer hover:bg-blue-50 hover:underline decoration-brand-primary/60 underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary transition-colors"
                                >
                                  {member.activeLeadsCount}
                                </button>
                              </td>
                              <td className="py-3 px-3 text-center">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSelectWorkloadCount(
                                      member,
                                      "TODAY_LEADS",
                                    )
                                  }
                                  title={`View ${member.name}'s Today's Leads (${member.todayLeadsCount ?? 0})`}
                                  aria-label={`View Today's Leads for ${member.name}: ${member.todayLeadsCount ?? 0}`}
                                  className={`inline-flex items-center justify-center min-w-[2.25rem] px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 transition-colors ${
                                    (member.todayLeadsCount ?? 0) > 0
                                      ? "bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100"
                                      : "text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                                  }`}
                                >
                                  {member.todayLeadsCount ?? 0}
                                </button>
                              </td>
                              <td className="py-3 px-3 text-center">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSelectWorkloadCount(
                                      member,
                                      "PENDING_TASKS",
                                    )
                                  }
                                  title={`View ${member.name}'s Pending Tasks (${member.pendingFollowUpsCount})`}
                                  aria-label={`View Pending Tasks for ${member.name}: ${member.pendingFollowUpsCount}`}
                                  className={`inline-flex items-center justify-center min-w-[2.25rem] px-2.5 py-1 rounded-md font-semibold text-xs cursor-pointer underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 transition-colors ${
                                    member.pendingFollowUpsCount > 0
                                      ? "bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100"
                                      : "text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                                  }`}
                                >
                                  {member.pendingFollowUpsCount}
                                </button>
                              </td>
                              <td className="py-3 px-3 text-center">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSelectWorkloadCount(
                                      member,
                                      "FUTURE_TASKS",
                                    )
                                  }
                                  title={`View ${member.name}'s Future Tasks (${member.futureFollowUpsCount})`}
                                  aria-label={`View Future Tasks for ${member.name}: ${member.futureFollowUpsCount}`}
                                  className="inline-flex items-center justify-center min-w-[2.25rem] px-2.5 py-1 rounded-md text-slate-600 font-medium cursor-pointer hover:bg-slate-100 hover:text-slate-900 hover:underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 transition-colors"
                                >
                                  {member.futureFollowUpsCount}
                                </button>
                              </td>
                              <td className="py-3 px-3 text-center">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSelectWorkloadCount(
                                      member,
                                      "COMPLETED_DEALS",
                                    )
                                  }
                                  title={`View ${member.name}'s Completed Deals (${member.completedDealsCount})`}
                                  aria-label={`View Completed Deals for ${member.name}: ${member.completedDealsCount}`}
                                  className="inline-flex items-center justify-center min-w-[2.25rem] px-2.5 py-1 rounded-md font-bold text-emerald-700 cursor-pointer hover:bg-emerald-50 hover:underline decoration-emerald-600/60 underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 transition-colors"
                                >
                                  {member.completedDealsCount}
                                </button>
                              </td>
                              <td className="py-3 px-6 text-right">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() =>
                                    navigate(
                                      isTeamLeader
                                        ? `/team-leader/team-performance/${member.id}`
                                        : `/manager/team-performance/${member.id}`,
                                    )
                                  }
                                  className="py-1 px-2 text-xs"
                                >
                                  Manage
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </>
            )}
          </Card>
        </>
      )}

      {/* -------------------------------------------------------------
       * Focused Lead Qualification Matrix (Live Full Current Inventory: 0%–100%)
       * ------------------------------------------------------------- */}
      <LeadQualificationMatrix
        overview={qualificationOverview}
        newLeadsPeriod={selectedPeriod}
        isLoading={isLoadingQualification}
        error={qualificationError}
        onRetry={() => void refreshQualification()}
        onLeadClick={(id) =>
          navigate(
            isTeamLeader
              ? `/team-leader/leads/${id}/workflow`
              : `/manager/leads/${id}/workflow`,
          )
        }
        className="mb-0"
      />

      {/* Quick Follow-up Update Modal */}
      <QuickCallLogModal
        lead={quickFollowUpLead}
        isOpen={Boolean(quickFollowUpLead)}
        onClose={() => setQuickFollowUpLead(null)}
        onLogged={handleRefreshAll}
      />

      {/* Reassign / Assign Lead Modal Dialog */}
      <AssignLeadModal
        isOpen={isReassignModalOpen}
        onClose={() => {
          setIsReassignModalOpen(false);
          setReassignTargetLeads([]);
        }}
        selectedLeads={reassignTargetLeads}
        currentUser={currentUser}
        isReassignment={isReassignModalMode}
        onSuccess={handleRefreshAll}
      />

      {/* -------------------------------------------------------------
       * New Lead Enquiry Modal Dialog
       * ------------------------------------------------------------- */}
      <NewEnquiryModal
        isOpen={isNewEnquiryModalOpen}
        onClose={() => setIsNewEnquiryModalOpen(false)}
        isDemoMode={false}
        onEnquiryCreated={(lead) => {
          hasLoadedProjectsRef.current = false;
          handleRefreshAll();
          onShowPlaceholderNotice(
            `Lead "${lead.name}" created and assigned to ${lead.assignedTo?.name || "team agent"} cleanly.`,
          );
        }}
      />
    </div>
  );
};
