import React, { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Users,
  UserCheck,
  Shield,
  Briefcase,
  TrendingUp,
  Clock,
  Calendar,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  RefreshCw,
  Plus,
  ArrowRight,
  Filter,
  ChevronRight,
  Layers,
  Building,
  FileSpreadsheet,
  Sparkles,
} from "lucide-react";
import { Button } from "../../components/ui/Button.js";
import { Card } from "../../components/ui/Card.js";
import { LoadingState } from "../../components/ui/LoadingState.js";
import { ErrorState } from "../../components/ui/ErrorState.js";
import { SalesFollowUpManager } from "../sales-dashboard/components/SalesFollowUpManager.js";
import { LeadQualificationMatrix } from "../sales-dashboard/components/LeadQualificationMatrix.js";
import { useLeadQualificationOverview } from "../sales-dashboard/hooks/useLeadQualificationOverview.js";
import { useIstMidnightRefresh } from "../../hooks/useIstMidnightRefresh.js";
import { NewLeadTable } from "../sales-dashboard/components/NewLeadTable.js";
import { QuickCallLogModal } from "../sales-dashboard/components/QuickCallLogModal.js";
import { NewEnquiryModal } from "../sales-dashboard/components/NewEnquiryModal.js";
import { AssignLeadModal } from "../leads/components/AssignLeadModal.js";
import {
  HierarchyLeadFilter,
  type HierarchyFilterValue,
} from "../../components/ui/HierarchyLeadFilter.js";
import {
  loadPageViewState,
  savePageViewState,
} from "../../utils/navigationHistory.js";
import { PropertyMappingModal } from "./components/PropertyMappingModal.js";
import { TeamActivityAccountabilityPanel } from "../reporting/components/TeamActivityAccountabilityPanel.js";
import { PeriodSelector } from "../../components/ui/PeriodSelector.js";
import { mapEnquiryToNewLeadItem } from "../sales-dashboard/hooks/useSalesDashboard.js";
import {
  matchesTableFilters,
  TableFilterState,
} from "../sales-dashboard/utils/dashboardFilters.js";
import {
  DashboardPeriod,
  NewLeadItem,
} from "../sales-dashboard/types/dashboard.types.js";
import { downloadNewLeadsCsv } from "../../utils/leadCsvExport.js";
import { resolveEnquiryForAssignment } from "../../utils/resolveEnquiryForAssignment.js";
import { userService } from "../../services/user.service.js";
import { enquiryService } from "../../services/enquiry.service.js";
import { useAuth } from "../../context/AuthContext.js";
import { EmployeeProfile } from "../../types/user.types.js";
import {
  ClientDashboardSummaryData,
  IEnquiry,
  SalesFollowUpItem,
  SalesFollowUpScheduleData,
  isValidCurrentPipelineSummary,
} from "../../types/enquiry.types.js";

const DEFAULT_ADMIN_SCHEDULE: SalesFollowUpScheduleData = {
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
  outcomesSummary: { negotiation: 0, dealLost: 0, bookedOuterSide: 0, junk: 0 },
  pending: [],
  today: [],
  future: [],
};

const parseDashboardPeriodParam = (raw: string | null): DashboardPeriod => {
  if (raw === "today" || raw === "week" || raw === "month" || raw === "all") return raw;
  return "all";
};

export const AdminDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedPeriod, setSelectedPeriod] = useState<DashboardPeriod>(() =>
    parseDashboardPeriodParam(searchParams.get("period")),
  );
  const { user: currentUser } = useAuth();
  const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
  const employeesLoadedRef = useRef<boolean>(false);
  const [summary, setSummary] = useState<ClientDashboardSummaryData | null>(
    null,
  );
  const [followUpSchedule, setFollowUpSchedule] =
    useState<SalesFollowUpScheduleData>(DEFAULT_ADMIN_SCHEDULE);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isNewEnquiryModalOpen, setIsNewEnquiryModalOpen] = useState(false);
  const [isPropertyMappingModalOpen, setIsPropertyMappingModalOpen] =
    useState(false);
  const [reassignTargetLeads, setReassignTargetLeads] = useState<IEnquiry[]>(
    [],
  );
  const [isReassignModalOpen, setIsReassignModalOpen] = useState(false);
  const [isReassignModalMode, setIsReassignModalMode] = useState(true);
  const [quickFollowUpLead, setQuickFollowUpLead] =
    useState<NewLeadItem | null>(null);
  const [accountabilityRefreshToken, setAccountabilityRefreshToken] =
    useState<number>(0);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [creator, setCreator] = useState("");
  const [createdCount, setCreatedCount] = useState("");
  useEffect(() => {
    if (!creator) return;
    let current = true;
    setCreatedCount("Loading…");
    enquiryService
      .countCreatedLeads(creator, selectedPeriod)
      .then((res) => {
        if (current)
          setCreatedCount(
            res.success && typeof res.data?.total === "number"
              ? String(res.data.total)
              : "Unavailable",
          );
      })
      .catch(() => {
        if (current) setCreatedCount("Unavailable");
      });
    return () => {
      current = false;
    };
  }, [creator, selectedPeriod, accountabilityRefreshToken]);

  const fetchSeqRef = useRef<number>(0);
  const activeFgFetchCountRef = useRef<number>(0);
  const rawAdminEnquiriesMapRef = useRef<Map<string, IEnquiry>>(new Map());
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Admin New Leads table state (organization-wide period-filtered unprocessed leads)
  const [adminNewLeads, setAdminNewLeads] = useState<NewLeadItem[]>([]);
  const [isLoadingAdminLeads, setIsLoadingAdminLeads] = useState<boolean>(true);
  const [adminLeadsError, setAdminLeadsError] = useState<string | null>(null);
  const [leadsPage, setLeadsPage] = useState<number>(1);
  const [leadsLimit, setLeadsLimit] = useState<number>(10);
  const [leadsTotal, setLeadsTotal] = useState<number>(0);
  const [leadsTotalPages, setLeadsTotalPages] = useState<number>(1);
  const [projectOptions, setProjectOptions] = useState<string[]>([]);
  const [tableStageFilter, setTableStageFilter] = useState<string>("ALL");
  const [tableProjectFilter, setTableProjectFilter] = useState<string>("ALL");
  const [hierarchyFilter, setHierarchyFilter] = useState<HierarchyFilterValue>(
    () => {
      const saved = loadPageViewState<{
        hierarchyFilter?: Partial<HierarchyFilterValue>;
      }>(currentUser?.id ?? null, "admin_dashboard_hierarchy_filter");
      return {
        managerId: saved?.hierarchyFilter?.managerId || "ALL",
        teamLeaderId: saved?.hierarchyFilter?.teamLeaderId || "ALL",
        salesAgentId: saved?.hierarchyFilter?.salesAgentId || "ALL",
      };
    },
  );
  const [isExportingAdminLeads, setIsExportingAdminLeads] =
    useState<boolean>(false);
  const leadsFetchSeqRef = useRef<number>(0);
  const activeFgLeadsCountRef = useRef<number>(0);
  const hasLoadedProjectsRef = useRef<boolean>(false);

  const showNotice = useCallback((message: string) => {
    setActionNotice(message);
    if (noticeTimerRef.current) {
      clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = setTimeout(() => {
      setActionNotice(null);
      noticeTimerRef.current = null;
    }, 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) {
        clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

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
    rawAdminEnquiriesMapRef.current.clear();
    setSummary(null);
    setFollowUpSchedule(DEFAULT_ADMIN_SCHEDULE);
    setError(null);
    setIsLoading(true);
    setAdminNewLeads([]);
    setAdminLeadsError(null);
    setIsLoadingAdminLeads(true);
    setLeadsTotal(0);
    setLeadsTotalPages(1);
  }, []);

  const urlPeriod = parseDashboardPeriodParam(searchParams.get("period"));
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

  const fetchDashboardData = useCallback(
    async (opts?: { forceEmployees?: boolean; silent?: boolean }) => {
      const reqSeq = ++fetchSeqRef.current;
      const isForeground = !opts?.silent;
      if (isForeground) {
        activeFgFetchCountRef.current += 1;
        setIsLoading(true);
        setError(null);
      }
      const shouldFetchEmployees =
        Boolean(opts?.forceEmployees) || !employeesLoadedRef.current;
      try {
        const [empRes, summaryRes, scheduleRes] = await Promise.all([
          shouldFetchEmployees
            ? userService.listEmployees()
            : Promise.resolve(null),
          enquiryService.getDashboardSummary({ period: selectedPeriod }),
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
                  : "Failed to load follow-up schedule",
              data: undefined,
            })),
        ]);

        if (reqSeq !== fetchSeqRef.current) return;

        const errors: string[] = [];

        if (empRes) {
          if (empRes.success && empRes.data) {
            employeesLoadedRef.current = true;
            setEmployees(empRes.data);
          } else {
            errors.push(empRes.message || "Failed to load employee roster");
          }
        }

        if (scheduleRes?.success && scheduleRes.data) {
          setFollowUpSchedule(scheduleRes.data);
        } else if (scheduleRes) {
          errors.push(
            scheduleRes.message || "Failed to load follow-up schedule",
          );
        }

        if (summaryRes.success && summaryRes.data) {
          setSummary(summaryRes.data);
        } else {
          errors.push(
            summaryRes.message || "Failed to compute dashboard metrics",
          );
        }

        if (errors.length > 0 && !opts?.silent) {
          setSummary(null);
          setFollowUpSchedule(DEFAULT_ADMIN_SCHEDULE);
          setError(errors[0]);
        }
      } catch (err: unknown) {
        if (reqSeq !== fetchSeqRef.current) return;
        if (!opts?.silent) {
          setSummary(null);
          setFollowUpSchedule(DEFAULT_ADMIN_SCHEDULE);
          setError(
            err instanceof Error
              ? err.message
              : "An unexpected error occurred while loading dashboard data.",
          );
        }
      } finally {
        if (isForeground) {
          activeFgFetchCountRef.current = Math.max(0, activeFgFetchCountRef.current - 1);
          if (activeFgFetchCountRef.current === 0) {
            setIsLoading(false);
          }
        }
      }
    },
    [selectedPeriod],
  );

  const fetchAdminNewLeads = useCallback(async (opts?: { silent?: boolean }) => {
    const reqSeq = ++leadsFetchSeqRef.current;
    const isForeground = !opts?.silent;
    if (isForeground) {
      activeFgLeadsCountRef.current += 1;
      setIsLoadingAdminLeads(true);
      setAdminLeadsError(null);
    }
    try {
      const res = await enquiryService.getEnquiries({
        newLeadsOnly: true,
        status: "ACTIVE",
        excludeCompletedDeals: true,
        period: selectedPeriod,
        dateField: "createdAt",
        managerId:
          hierarchyFilter.managerId !== "ALL"
            ? hierarchyFilter.managerId
            : undefined,
        teamLeaderId:
          hierarchyFilter.teamLeaderId !== "ALL"
            ? hierarchyFilter.teamLeaderId
            : undefined,
        assignedTo:
          hierarchyFilter.salesAgentId !== "ALL"
            ? hierarchyFilter.salesAgentId
            : undefined,
        currentStage: tableStageFilter !== "ALL" ? tableStageFilter : undefined,
        project: tableProjectFilter !== "ALL" ? tableProjectFilter : undefined,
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

        const rawRows = res.data.enquiries || [];
        const serverTotal =
          res.data.pagination?.total ??
          res.data.pagination?.totalCount ??
          rawRows.length;
        const computedTotalPages =
          serverTotal === 0
            ? 1
            : (res.data.pagination?.totalPages ??
              Math.max(1, Math.ceil(serverTotal / leadsLimit)));

        if (
          rawRows.length === 0 &&
          serverTotal > 0 &&
          leadsPage > computedTotalPages &&
          computedTotalPages >= 1
        ) {
          setLeadsPage(computedTotalPages);
          return;
        }

        rawRows.forEach((e) => {
          const eid = e.id || (e as any)._id;
          if (eid) {
            rawAdminEnquiriesMapRef.current.set(eid.toString(), e);
          }
        });
        const srOffset = (leadsPage - 1) * leadsLimit;
        setAdminNewLeads(
          rawRows.map((e, idx) => mapEnquiryToNewLeadItem(e, idx, srOffset)),
        );
        setLeadsTotal(serverTotal);
        setLeadsTotalPages(Math.max(1, computedTotalPages));
      } else if (!opts?.silent) {
        setAdminNewLeads([]);
        setLeadsTotal(0);
        setLeadsTotalPages(1);
        setAdminLeadsError(res.message || "Failed to load New Leads.");
      }
    } catch (err: unknown) {
      if (reqSeq !== leadsFetchSeqRef.current) return;
      if (!opts?.silent) {
        setAdminNewLeads([]);
        setLeadsTotal(0);
        setLeadsTotalPages(1);
          setAdminLeadsError(
          err instanceof Error
            ? err.message
            : "Unable to load New Leads right now.",
        );
      }
    } finally {
      if (isForeground) {
        activeFgLeadsCountRef.current = Math.max(0, activeFgLeadsCountRef.current - 1);
        if (activeFgLeadsCountRef.current === 0) {
          setIsLoadingAdminLeads(false);
        }
      }
    }
  }, [
    leadsPage,
    leadsLimit,
    selectedPeriod,
    tableStageFilter,
    tableProjectFilter,
    hierarchyFilter.managerId,
    hierarchyFilter.teamLeaderId,
    hierarchyFilter.salesAgentId,
    mergeProjectOptions,
  ]);

  useEffect(() => {
    savePageViewState(currentUser?.id ?? null, "admin_dashboard_hierarchy_filter", {
      hierarchyFilter,
    });
  }, [currentUser?.id, hierarchyFilter]);

  useEffect(() => {
    void fetchDashboardData();
  }, [fetchDashboardData]);

  useEffect(() => {
    void fetchAdminNewLeads();
  }, [fetchAdminNewLeads]);

  const handleRefreshAll = useCallback(() => {
    hasLoadedProjectsRef.current = false;
    void fetchDashboardData({ forceEmployees: true });
    void fetchAdminNewLeads();
    void refreshQualification();
    setAccountabilityRefreshToken((prev) => prev + 1);
  }, [fetchDashboardData, fetchAdminNewLeads, refreshQualification]);

  // Silent event-driven sync on network reconnect or follow-up updates.
  // Note: useLeadQualificationOverview already subscribes to both events, so do NOT
  // call refreshQualification() again here (prevents duplicate journey-overview requests).
  useEffect(() => {
    if (typeof window === "undefined") return;
    let coalesceTimer: number | null = null;

    const handleSync = () => {
      if (coalesceTimer !== null) return;
      coalesceTimer = window.setTimeout(() => {
        coalesceTimer = null;
        void fetchDashboardData({ silent: true });
        void fetchAdminNewLeads({ silent: true });
        setAccountabilityRefreshToken((prev) => prev + 1);
      }, 350);
    };

    window.addEventListener("nueways:reconnected", handleSync);
    window.addEventListener("nueways:followup-updated", handleSync);
    return () => {
      if (coalesceTimer !== null) window.clearTimeout(coalesceTimer);
      window.removeEventListener("nueways:reconnected", handleSync);
      window.removeEventListener("nueways:followup-updated", handleSync);
    };
  }, [fetchDashboardData, fetchAdminNewLeads]);

  useIstMidnightRefresh(
    () => {
      void fetchDashboardData({ silent: true });
      void fetchAdminNewLeads({ silent: true });
      void refreshQualification({ silent: true });
    },
    { nextTransitionAt: followUpSchedule.nextTransitionAt },
  );

  const handleOpenQuickReassign = async (item: SalesFollowUpItem) => {
    setIsReassignModalMode(true);
    try {
      const res = await enquiryService.getEnquiryById(item.enquiryId);
      if (res.success && res.data?.enquiry) {
        setReassignTargetLeads([res.data.enquiry]);
        setIsReassignModalOpen(true);
        return;
      }
    } catch {
      // Fallback minimal object for reassignment modal
    }
    setReassignTargetLeads([
      {
        id: item.enquiryId,
        _id: item.enquiryId,
        name: item.customerName,
        mobile: item.mobile,
        normalizedMobile: item.mobile,
        projectName: item.projectName,
        status: "ACTIVE",
        isActive: true,
        currentStage: item.currentStage,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ]);
    setIsReassignModalOpen(true);
  };

  const handleOpenAssignFromNewLead = async (lead: NewLeadItem) => {
    setIsReassignModalMode(Boolean(lead.assignedTo));
    const resolved = await resolveEnquiryForAssignment(
      lead,
      rawAdminEnquiriesMapRef.current,
    );
    setReassignTargetLeads([resolved]);
    setIsReassignModalOpen(true);
  };

  const handleExportAdminNewLeads = async (filters: TableFilterState) => {
    if (isExportingAdminLeads) return;
    setIsExportingAdminLeads(true);
    try {
      const effectiveStage = filters.stage || tableStageFilter || "ALL";
      const effectiveProject = filters.project || tableProjectFilter || "ALL";
      const exportPageSize = 100;
      let currentPage = 1;
      let totalPagesToFetch = 1;
      const candidateRows: NewLeadItem[] = [];

      do {
        const res = await enquiryService.getEnquiries({
          newLeadsOnly: true,
          status: "ACTIVE",
          excludeCompletedDeals: true,
          period: selectedPeriod,
          dateField: "createdAt",
          managerId:
            hierarchyFilter.managerId !== "ALL"
              ? hierarchyFilter.managerId
              : undefined,
          teamLeaderId:
            hierarchyFilter.teamLeaderId !== "ALL"
              ? hierarchyFilter.teamLeaderId
              : undefined,
          assignedTo:
            hierarchyFilter.salesAgentId !== "ALL"
              ? hierarchyFilter.salesAgentId
              : undefined,
          currentStage: effectiveStage !== "ALL" ? effectiveStage : undefined,
          project: effectiveProject !== "ALL" ? effectiveProject : undefined,
          page: currentPage,
          limit: exportPageSize,
          sortBy: "createdAt",
          sortOrder: "desc",
        });

        if (!res.success || !res.data) {
          throw new Error(
            res.message || "Failed to fetch New Leads for export.",
          );
        }

        const rows = res.data.enquiries || [];
        const srOffset = (currentPage - 1) * exportPageSize;
        candidateRows.push(
          ...rows.map((e, idx) => mapEnquiryToNewLeadItem(e, idx, srOffset)),
        );

        const total =
          res.data.pagination?.total ??
          res.data.pagination?.totalCount ??
          candidateRows.length;
        totalPagesToFetch = Math.max(
          1,
          res.data.pagination?.totalPages ?? Math.ceil(total / exportPageSize),
        );
        if (rows.length === 0) break;
        currentPage += 1;
      } while (currentPage <= totalPagesToFetch);

      const filteredRows = candidateRows.filter((lead) =>
        matchesTableFilters(lead, filters),
      );

      if (filteredRows.length === 0) {
        showNotice("No leads match the selected filters to export.");
        return;
      }

      downloadNewLeadsCsv(
        filteredRows,
        "admin-new-leads",
        effectiveProject !== "ALL" ? effectiveProject : undefined,
      );
      showNotice(
        `Exported ${filteredRows.length} lead${filteredRows.length === 1 ? "" : "s"} to CSV.`,
      );
    } catch (err: unknown) {
      showNotice(
        err instanceof Error
          ? err.message
          : "Unable to export New Leads right now.",
      );
    } finally {
      setIsExportingAdminLeads(false);
    }
  };

  // Organization-wide Headcount Metrics
  const activeEmployeeCount = employees.filter((e) => e.isActive).length;
  const managerCount = employees.filter(
    (e) => e.role === "MANAGER" && e.isActive,
  ).length;
  const teamLeaderCount = employees.filter(
    (e) => e.role === "TEAM_LEADER" && e.isActive,
  ).length;
  const activeSalesCount = employees.filter(
    (e) => e.role === "SALES" && e.isActive,
  ).length;
  const totalEmployeesCount = employees.length;

  // Pipeline & Deal Execution Metrics (Top KPI Cards — untouched)
  const totalLeadsCount =
    summary?.totalLeadsCount ?? summary?.activePipelineCount ?? 0;
  const todaysLeadCount = followUpSchedule.counts?.today ?? 0;
  const pendingFollowUpCount = summary?.pendingFollowUpsCount ?? 0;
  const futureFollowUpCount = summary?.futureFollowUpsCount ?? 0;
  const completedDealCount =
    summary?.completedDealsCount ?? summary?.stageBreakdown?.dealDone ?? 0;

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

  const formattedTodayLabel = (() => {
    try {
      return new Intl.DateTimeFormat("en-IN", {
        timeZone: followUpSchedule.businessTimezone || "Asia/Kolkata",
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(new Date());
    } catch {
      return new Date().toDateString();
    }
  })();

  const handleOpenTodaysLeads = () => {
    if (todaysLeadCount <= 0 || typeof document === "undefined") return;
    const todayBtn = document.querySelector<HTMLButtonElement>(
      '[data-testid="followup-bucket-today"]',
    );
    if (todayBtn) {
      todayBtn.scrollIntoView({ behavior: "smooth", block: "center" });
      if (!todayBtn.disabled) {
        todayBtn.click();
      }
    }
  };

  const handleOpenNewLeadsSection = () => {
    if (typeof document === "undefined") return;
    const section =
      document.querySelector<HTMLElement>(
        '[data-testid="admin-hierarchy-filter"]',
      ) ||
      document.querySelector<HTMLElement>('[data-testid="new-lead-table"]');
    if (section) {
      section.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      navigate("/leads?tab=active");
    }
  };

  const upperKpiCards = [
    {
      key: "total-leads",
      testId: "admin-kpi-total-leads",
      label: "Total Leads",
      value: totalLeadsCount,
      isLoading: isLoading && !summary,
      valueCls: "text-content-primary",
      iconWrapCls: "bg-blue-50 text-blue-600",
      icon: Layers,
      ariaLabel: `View all unique CRM enquiries (${totalLeadsCount})`,
      title:
        "All-time unique eligible CRM enquiries across organization (independent of date filter)",
      onClick: () => navigate("/leads?tab=active&scope=all"),
    },
    {
      key: "new-leads",
      testId: "admin-kpi-new-leads",
      label: "New Leads",
      value: leadsTotal,
      isLoading: isLoadingAdminLeads && adminNewLeads.length === 0,
      valueCls: "text-sky-700",
      iconWrapCls: "bg-sky-50 text-sky-600",
      icon: Sparkles,
      ariaLabel: `Jump to new leads table (${leadsTotal})`,
      title:
        "Untouched new leads matching the selected period and active filters",
      onClick: handleOpenNewLeadsSection,
    },
    {
      key: "todays-leads",
      testId: "admin-kpi-todays-leads",
      label: "Today's Follow-ups",
      value: todaysLeadCount,
      isLoading: isLoading && !summary,
      valueCls: "text-content-primary",
      iconWrapCls: "bg-indigo-50 text-indigo-600",
      icon: CalendarClock,
      ariaLabel: `View today's follow-ups (${todaysLeadCount})`,
      title: "Follow-ups scheduled for today and awaiting completion",
      onClick: handleOpenTodaysLeads,
    },
    {
      key: "pending-followups",
      testId: "admin-kpi-pending-followups",
      label: "Pending Follow-ups",
      value: pendingFollowUpCount,
      isLoading: isLoading && !summary,
      valueCls: pendingFollowUpCount > 0 ? "text-rose-600" : "text-content-primary",
      iconWrapCls: "bg-rose-50 text-rose-600",
      icon: Clock,
      ariaLabel: `View pending follow-ups (${pendingFollowUpCount})`,
      title: "All unresolved overdue follow-ups requiring action",
      onClick: () => navigate("/follow-ups/pending"),
    },
    {
      key: "future-followups",
      testId: "admin-kpi-future-followups",
      label: "Future Follow-ups",
      value: futureFollowUpCount,
      isLoading: isLoading && !summary,
      valueCls: "text-content-primary",
      iconWrapCls: "bg-purple-50 text-purple-600",
      icon: CalendarDays,
      ariaLabel: `View future follow-ups (${futureFollowUpCount})`,
      title: "All upcoming follow-ups scheduled from tomorrow onward",
      onClick: () => navigate("/follow-ups/future"),
    },
    {
      key: "deals-done",
      testId: "admin-kpi-deals-done",
      label: "Deals Done",
      value: completedDealCount,
      isLoading: isLoading && !summary,
      valueCls: "text-emerald-700",
      iconWrapCls: "bg-emerald-50 text-emerald-600",
      icon: CheckCircle2,
      ariaLabel: `View completed deals (${completedDealCount})`,
      title: "Completed & finalized deals",
      onClick: () => navigate("/completed-deals"),
    },
  ];

  const orgSummaryItems = [
    {
      key: "total-employees",
      label: "Total Employees",
      value: totalEmployeesCount,
      valueCls: "text-content-primary",
      icon: Users,
      iconCls: "text-blue-600",
      ariaLabel: `View all employees in directory (${totalEmployeesCount})`,
      onClick: () => navigate("/admin/employees"),
    },
    {
      key: "active-employees",
      label: "Active Employees",
      value: activeEmployeeCount,
      valueCls: "text-emerald-700",
      icon: UserCheck,
      iconCls: "text-emerald-600",
      ariaLabel: `View active employees in directory (${activeEmployeeCount})`,
      onClick: () => navigate("/admin/employees?status=active"),
    },
    {
      key: "managers",
      label: "Managers",
      value: managerCount,
      valueCls: "text-content-primary",
      icon: Shield,
      iconCls: "text-indigo-600",
      ariaLabel: `View managers in employee directory (${managerCount})`,
      onClick: () => navigate("/admin/employees?role=MANAGER"),
    },
    {
      key: "team-leaders",
      label: "Team Leaders",
      value: teamLeaderCount,
      valueCls: "text-content-primary",
      icon: Users,
      iconCls: "text-amber-600",
      ariaLabel: `View team leaders in employee directory (${teamLeaderCount})`,
      onClick: () => navigate("/admin/employees?role=TEAM_LEADER"),
    },
    {
      key: "sales-agents",
      label: "Sales Agents",
      value: activeSalesCount,
      valueCls: "text-content-primary",
      icon: Briefcase,
      iconCls: "text-sky-600",
      ariaLabel: `View active sales agents in directory (${activeSalesCount})`,
      onClick: () => navigate("/admin/employees?role=SALES&status=active"),
    },
  ];

  const pipelineStageItems = [
    {
      key: "connected",
      testId: "pipeline-stage-connected",
      label: "Connected & Discussed",
      count: stageConnected,
      dotCls: "bg-sky-600",
      valueCls: "text-sky-700",
      cardCls: "border-edge bg-surface-page/70 hover:border-brand-primary/50 hover:bg-blue-50/40",
      ariaLabel: `Filter leads by Connected & Discussed (${stageConnected})`,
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
      ariaLabel: `Filter leads by Details Shared (${stageDetailsShared})`,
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
      ariaLabel: `Filter leads by Meeting Planned (${stageMeetingPlanned})`,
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
      ariaLabel: `Filter leads by Site Visit Planned (${stageSiteVisitPlanned})`,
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
      ariaLabel: `Filter leads by Meeting Done (${stageMeetingDone})`,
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
      ariaLabel: `Filter leads by Site Visit Done (${stageSiteVisitDone})`,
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
      ariaLabel: `Filter leads by Negotiation (${stageNegotiation})`,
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
      ariaLabel: `View Deal Done leads (${stageDealDone})`,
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
      ariaLabel: `View Deal Lost leads (${stageDealLost})`,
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
      ariaLabel: `View Not Interested leads (${stageNotInterested})`,
      title: "Unique leads whose current terminal classification is Not Interested",
      onClick: () =>
        navigate("/leads?tab=rejected&pipelineStage=NOT_INTERESTED&rejectionReason=NOT_INTERESTED"),
    },
  ];

  return (
    <div className="space-y-6 w-full max-w-full min-w-0 overflow-x-hidden">
      {/* Section A: Compact Dashboard Header & Quick Actions */}
      <div className="bg-surface-card border border-edge rounded-lg px-3.5 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col gap-2 w-full min-w-0">
        {/* Top Row: Title + Date & Period Selector */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
            <h1 className="text-lg sm:text-xl font-bold text-content-primary tracking-tight whitespace-nowrap">
              Admin Dashboard
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-surface-subtle border border-edge text-[11px] font-medium text-content-muted whitespace-nowrap">
              <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{formattedTodayLabel}</span>
            </span>
          </div>

          <div className="flex shrink-0 self-start lg:self-auto w-full lg:w-auto">
            <PeriodSelector
              selectedPeriod={selectedPeriod}
              onPeriodChange={handlePeriodChange}
            />
          </div>
        </div>

        {/* Bottom Row: Compact Quick Actions */}
        <div className="pt-2 border-t border-edge-subtle grid grid-cols-1 min-[420px]:grid-cols-2 md:flex md:flex-wrap md:items-center md:justify-end gap-2 w-full">
          <Button
            variant="outline"
            size="sm"
            icon={
              <RefreshCw
                className={`h-3.5 w-3.5 shrink-0 ${
                  isLoading || isLoadingAdminLeads ? "animate-spin" : ""
                }`}
              />
            }
            onClick={handleRefreshAll}
            disabled={isLoading || isLoadingAdminLeads}
            className="min-h-[34px] w-full md:w-auto justify-center whitespace-nowrap"
          >
            Refresh
          </Button>

          <Button
            variant="outline"
            size="sm"
            icon={
              <Building className="h-3.5 w-3.5 text-brand-primary shrink-0" />
            }
            onClick={() => setIsPropertyMappingModalOpen(true)}
            className="min-h-[34px] w-full md:w-auto justify-center whitespace-nowrap"
          >
            Property Mappings
          </Button>

          <Button
            variant="outline"
            size="sm"
            icon={
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
            }
            onClick={() => navigate("/bulk-upload")}
            title="Bulk Data Upload (Excel / CSV)"
            className="min-h-[34px] w-full md:w-auto justify-center whitespace-nowrap hover:border-emerald-500 hover:text-emerald-700 font-medium"
          >
            <span className="sm:hidden">Bulk Upload</span>
            <span className="hidden sm:inline">Bulk Data Upload</span>
            <span className="hidden lg:inline-block text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
              Excel / CSV
            </span>
          </Button>

          <Button
            variant="primary"
            size="sm"
            icon={<Plus className="h-3.5 w-3.5 shrink-0" />}
            onClick={() => setIsNewEnquiryModalOpen(true)}
            className="min-h-[34px] w-full md:w-auto justify-center whitespace-nowrap shadow-sm shadow-blue-500/20"
          >
            New Lead Enquiry
          </Button>
        </div>
      </div>

      {actionNotice && (
        <div
          role="status"
          className="px-4 py-2.5 rounded-lg bg-blue-50 border border-blue-200 text-xs font-medium text-blue-900 flex items-center justify-between gap-2"
        >
          <span>{actionNotice}</span>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="text-blue-700 hover:text-blue-950 font-semibold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && summary && (
        <ErrorState
          title="Failed to Refresh Overview Data"
          message={error}
          onRetry={handleRefreshAll}
        />
      )}

      {isLoading && !summary ? (
        <LoadingState message="Aggregating live organization-wide intelligence..." />
      ) : error && !summary ? (
        <ErrorState
          title="Failed to Load Overview Data"
          message={error}
          onRetry={handleRefreshAll}
        />
      ) : (
        <>
          <div className="space-y-2.5">
            {/* Section B: Compact KPI Summary (6 Cards) */}
            <section
              aria-label="Key performance metrics"
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2"
            >
              {upperKpiCards.map((card) => {
                const Icon = card.icon;
                const isInteractive = !card.isLoading && card.value > 0;
                return (
                  <button
                    key={card.key}
                    type="button"
                    data-testid={card.testId}
                    disabled={!isInteractive}
                    aria-label={card.ariaLabel}
                    title={card.title}
                    onClick={card.onClick}
                    className={`group flex items-center justify-between gap-2 bg-surface-card border border-edge rounded-lg px-3 py-2 min-h-[70px] max-h-[80px] text-left shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/40 min-w-0 ${
                      isInteractive
                        ? "cursor-pointer hover:border-brand-primary/50 hover:bg-blue-50/30"
                        : "cursor-default"
                    }`}
                  >
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="text-[11px] font-medium text-content-muted truncate">
                        {card.label}
                      </span>
                      <span
                        className={`text-xl font-bold leading-6 tracking-tight tabular-nums ${card.valueCls}`}
                      >
                        {card.isLoading ? "…" : card.value}
                      </span>
                    </div>
                    <div
                      className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 ${card.iconWrapCls}`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                  </button>
                );
              })}
            </section>

            {/* Section C: Organization Summary Strip */}
            <section
              aria-label="Organization summary"
              className="bg-surface-card border border-edge rounded-lg px-3.5 py-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)] lg:max-h-[54px] flex flex-wrap items-center justify-between gap-x-4 gap-y-2"
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 min-w-0">
                {orgSummaryItems.map((item, idx) => {
                  const Icon = item.icon;
                  const isInteractive = item.value > 0;
                  return (
                    <React.Fragment key={item.key}>
                      {idx > 0 && (
                        <span
                          aria-hidden="true"
                          className="hidden sm:block h-4 w-px bg-edge shrink-0"
                        />
                      )}
                      <button
                        type="button"
                        disabled={!isInteractive}
                        aria-label={item.ariaLabel}
                        onClick={item.onClick}
                        className={`inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/40 ${
                          isInteractive
                            ? "cursor-pointer hover:bg-surface-subtle"
                            : "cursor-default"
                        }`}
                      >
                        <Icon
                          className={`h-3.5 w-3.5 shrink-0 ${item.iconCls}`}
                          aria-hidden="true"
                        />
                        <span className="font-medium text-content-muted whitespace-nowrap">
                          {item.label}:
                        </span>
                        <span
                          className={`font-bold tabular-nums ${item.valueCls}`}
                        >
                          {item.value}
                        </span>
                      </button>
                    </React.Fragment>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => navigate("/admin/employees")}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-edge bg-surface-card text-xs font-semibold text-brand-primary hover:bg-blue-50 hover:border-brand-primary/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Manage Staff</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </section>

            {/* Section D: Compact Lead Pipeline Overview */}
            <section
              aria-label="Lead pipeline overview"
              className="bg-surface-card border border-edge rounded-lg px-3.5 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <TrendingUp
                    className="h-3.5 w-3.5 text-brand-primary shrink-0"
                    aria-hidden="true"
                  />
                  <h2 className="text-xs font-bold text-content-primary uppercase tracking-wider">
                    Lead Pipeline Overview
                  </h2>
                  <span
                    data-testid="pipeline-records-badge"
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap tabular-nums ${
                      hasValidCurrentPipeline
                        ? "bg-blue-50 text-brand-primary border-blue-200"
                        : isLoading
                          ? "bg-surface-subtle text-content-muted border-edge"
                          : "bg-red-50 text-red-700 border-red-200"
                    }`}
                  >
                    {isLoading && !summary
                      ? "Loading…"
                      : hasValidCurrentPipeline
                        ? `${currentPipelineTotal} Pipeline Records`
                        : "Pipeline Unavailable"}
                  </span>
                </div>
                <span className="hidden sm:inline text-[11px] font-medium text-content-muted">
                  Click any stage to filter leads
                </span>
              </div>

              {isLoading && !summary ? (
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
                    onClick={() => void fetchDashboardData()}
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
                        aria-label={stage.ariaLabel}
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

              <label className="mt-2.5 pt-2 border-t border-edge-subtle flex flex-wrap items-center gap-2 text-xs font-medium text-content-secondary">
                <span className="font-semibold text-content-primary">
                  Leads created by
                </span>
                <select
                  className="max-w-full rounded-md border border-edge bg-surface-card px-2 py-1 text-xs text-content-primary"
                  value={creator}
                  onChange={(e) => setCreator(e.target.value)}
                >
                  <option value="">Select sales agent</option>
                  {employees
                    .filter((e) => e.role === "SALES")
                    .map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name} ({e.email})
                      </option>
                    ))}
                </select>
                <output
                  aria-live="polite"
                  className="font-bold text-brand-primary tabular-nums"
                >
                  {creator && createdCount}
                </output>
                <span className="text-[11px] text-content-muted">
                  All statuses in selected period, including reassigned leads
                </span>
              </label>
            </section>
          </div>

          {/* Section 4A: Organization Simplified Follow-up & Outcome Visibility */}
          <div className="space-y-4">

            <HierarchyLeadFilter
              role="ADMIN"
              value={hierarchyFilter}
              onChange={(next) => {
                setHierarchyFilter(next);
                setLeadsPage(1);
              }}
              testIdPrefix="admin-hierarchy-filter"
            />

            <NewLeadTable
              title="New Leads"
              leads={adminNewLeads}
              isLoading={isLoadingAdminLeads}
              error={adminLeadsError}
              selectedPeriod={selectedPeriod}
              onPeriodChange={handlePeriodChange}
              onRetry={() => void fetchAdminNewLeads()}
              onLeadClick={(lead) =>
                navigate(`/admin/leads/${lead.id}/workflow`)
              }
              onFollowUpClick={(lead) => setQuickFollowUpLead(lead)}
              onAssignLeadClick={handleOpenAssignFromNewLead}
              onShowNotice={showNotice}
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
              onExport={handleExportAdminNewLeads}
              isExporting={isExportingAdminLeads}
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

            <SalesFollowUpManager
              schedule={followUpSchedule}
              isLoading={isLoading}
              selectedPeriod={selectedPeriod}
              viewerRole="ADMIN"
              classificationMode="manager_activity"
              onReassignClick={handleOpenQuickReassign}
              onRefresh={handleRefreshAll}
            />
          </div>
        </>
      )}

      {/* Section 4A2: Focused Lead Qualification Matrix (Live Full Current Inventory: 0%–100%) */}
      <LeadQualificationMatrix
        overview={qualificationOverview}
        newLeadsPeriod={selectedPeriod}
        isLoading={isLoadingQualification}
        error={qualificationError}
        onRetry={() => void refreshQualification()}
        onLeadClick={(id) => navigate(`/admin/leads/${id}/workflow`)}
        className="mb-0"
      />

      {/* Section 4B: Daily Work & Call Accountability (loads independently in parallel) */}
      <TeamActivityAccountabilityPanel
        viewerRole="ADMIN"
        externalPeriod={selectedPeriod}
        refreshToken={accountabilityRefreshToken}
      />

      {/* Section 5: Quick Administration Navigation */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
        <Card
          className="p-4 hover:border-brand-primary transition-colors cursor-pointer group"
          onClick={() => navigate("/admin/employees")}
        >
          <div className="flex items-center justify-between mb-2">
            <div className="p-2 rounded-lg bg-blue-50 text-brand-primary">
              <Users className="h-5 w-5" />
            </div>
            <ArrowRight className="h-4 w-4 text-content-subtle group-hover:text-brand-primary group-hover:translate-x-1 transition-all" />
          </div>
          <h4 className="text-sm font-bold text-content-primary mb-1">
            Employee Management
          </h4>
          <p className="text-xs text-content-muted">
            Provision Managers, Team Leaders, and Sales Agents, edit details,
            assign supervisors, and manage access.
          </p>
        </Card>

        <Card
          className="p-4 hover:border-brand-primary transition-colors cursor-pointer group"
          onClick={() => navigate("/leads")}
        >
          <div className="flex items-center justify-between mb-2">
            <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
              <Filter className="h-5 w-5" />
            </div>
            <ArrowRight className="h-4 w-4 text-content-subtle group-hover:text-indigo-600 group-hover:translate-x-1 transition-all" />
          </div>
          <h4 className="text-sm font-bold text-content-primary mb-1">
            Leads & Enquiries
          </h4>
          <p className="text-xs text-content-muted">
            Inspect organization-wide active leads, follow-up outcomes, assigned
            agents, and scheduled callbacks.
          </p>
        </Card>

        <Card
          className="p-4 hover:border-brand-primary transition-colors cursor-pointer group"
          onClick={() => navigate("/sales/completed-deals")}
        >
          <div className="flex items-center justify-between mb-2">
            <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <ArrowRight className="h-4 w-4 text-content-subtle group-hover:text-emerald-600 group-hover:translate-x-1 transition-all" />
          </div>
          <h4 className="text-sm font-bold text-content-primary mb-1">
            Completed Deals
          </h4>
          <p className="text-xs text-content-muted">
            Review all confirmed transactions across the organization with unit
            sizes and final deal pricing.
          </p>
        </Card>
      </div>

      {/* New Enquiry Modal */}
      <NewEnquiryModal
        isOpen={isNewEnquiryModalOpen}
        onClose={() => setIsNewEnquiryModalOpen(false)}
        isDemoMode={false}
        onEnquiryCreated={() => {
          handleRefreshAll();
        }}
      />

      {/* Quick Follow-up Update Modal */}
      <QuickCallLogModal
        lead={quickFollowUpLead}
        isOpen={Boolean(quickFollowUpLead)}
        onClose={() => setQuickFollowUpLead(null)}
        onLogged={handleRefreshAll}
      />

      {/* Property-Wise Round Robin Mapping Modal */}
      <PropertyMappingModal
        isOpen={isPropertyMappingModalOpen}
        onClose={() => setIsPropertyMappingModalOpen(false)}
      />

      {/* Reassign Lead Modal */}
      {currentUser && (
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
      )}
    </div>
  );
};
