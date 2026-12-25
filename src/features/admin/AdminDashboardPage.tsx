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
  CheckCircle2,
  RefreshCw,
  Plus,
  ArrowRight,
  ArrowUpRight,
  Filter,
  PhoneCall,
  MapPin,
  ChevronRight,
  Layers,
  XCircle,
  Building,
  FileSpreadsheet,
  Handshake,
  AlertTriangle,
} from "lucide-react";
import { Button } from "../../components/ui/Button.js";
import { Card } from "../../components/ui/Card.js";
import { MetricCard } from "../../components/ui/MetricCard.js";
import { LoadingState } from "../../components/ui/LoadingState.js";
import { ErrorState } from "../../components/ui/ErrorState.js";
import { SalesFollowUpManager } from "../sales-dashboard/components/SalesFollowUpManager.js";
import { LeadQualificationMatrix } from "../sales-dashboard/components/LeadQualificationMatrix.js";
import { useLeadQualificationOverview } from "../sales-dashboard/hooks/useLeadQualificationOverview.js";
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
  if (raw === "week" || raw === "month") return raw;
  return "today";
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
    period: selectedPeriod,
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
          if (nextPeriod === "today") {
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
    async (opts?: { forceEmployees?: boolean }) => {
      const reqSeq = ++fetchSeqRef.current;
      setIsLoading(true);
      setError(null);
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

        if (errors.length > 0) {
          setSummary(null);
          setFollowUpSchedule(DEFAULT_ADMIN_SCHEDULE);
          setError(errors[0]);
        }
      } catch (err: unknown) {
        if (reqSeq !== fetchSeqRef.current) return;
        setSummary(null);
        setFollowUpSchedule(DEFAULT_ADMIN_SCHEDULE);
        setError(
          err instanceof Error
            ? err.message
            : "An unexpected error occurred while loading dashboard data.",
        );
      } finally {
        if (reqSeq === fetchSeqRef.current) {
          setIsLoading(false);
        }
      }
    },
    [selectedPeriod],
  );

  const fetchAdminNewLeads = useCallback(async () => {
    const reqSeq = ++leadsFetchSeqRef.current;
    setIsLoadingAdminLeads(true);
    setAdminLeadsError(null);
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
      } else {
        setAdminNewLeads([]);
        setLeadsTotal(0);
        setLeadsTotalPages(1);
        setAdminLeadsError(res.message || "Failed to load New Leads.");
      }
    } catch (err: unknown) {
      if (reqSeq !== leadsFetchSeqRef.current) return;
      setAdminNewLeads([]);
      setLeadsTotal(0);
      setLeadsTotalPages(1);
      setAdminLeadsError(
        err instanceof Error
          ? err.message
          : "Unable to load New Leads right now.",
      );
    } finally {
      if (reqSeq === leadsFetchSeqRef.current) {
        setIsLoadingAdminLeads(false);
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

  // Auto-refresh on network reconnect or successful follow-up updates
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleSync = () => {
      handleRefreshAll();
    };

    window.addEventListener("nueways:reconnected", handleSync);
    window.addEventListener("nueways:followup-updated", handleSync);
    return () => {
      window.removeEventListener("nueways:reconnected", handleSync);
      window.removeEventListener("nueways:followup-updated", handleSync);
    };
  }, [handleRefreshAll]);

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

  // Pipeline & Deal Execution Metrics
  const activeLeadCount = summary?.activePipelineCount ?? 0;
  const pendingFollowUpCount = summary?.pendingFollowUpsCount ?? 0;
  const futureFollowUpCount = summary?.futureFollowUpsCount ?? 0;
  const completedDealCount =
    summary?.completedDealsCount ?? summary?.stageBreakdown?.dealDone ?? 0;
  const rejectedLeadCount = summary?.rejectedCount ?? 0;
  const dealLostCount =
    summary?.dealLostCount ?? followUpSchedule.outcomesSummary?.dealLost ?? 0;
  const negotiationCount =
    summary?.negotiationCount ??
    followUpSchedule.outcomesSummary?.negotiation ??
    0;
  const bookedOuterSideCount =
    summary?.bookedOuterSideCount ??
    followUpSchedule.outcomesSummary?.bookedOuterSide ??
    0;
  const overdueFollowUpCount =
    followUpSchedule.counts?.pending ?? pendingFollowUpCount;
  const explicitRejectedCount =
    summary?.explicitRejectedCount ??
    Math.max(0, rejectedLeadCount - dealLostCount);

  // Leads Grouped by Stage
  const stageFollowUp = summary?.stageBreakdown?.followUp ?? 0;
  const stageMeetingPlan = summary?.stageBreakdown?.meetingPlan ?? 0;
  const stageSiteVisitPlan = summary?.stageBreakdown?.siteVisitPlan ?? 0;
  const stageDealDone = summary?.stageBreakdown?.dealDone ?? completedDealCount;

  return (
    <div className="space-y-6 w-full max-w-full min-w-0 overflow-x-hidden">
      {/* Top Banner & Header */}

      <div className="flex flex-col gap-4 pb-2 w-full min-w-0">
        {/* Top Row: Title & Period Selector */}
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          {/* Breadcrumb, Title & Description */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-brand-primary uppercase mb-1">
              <span>Neuways CRM</span>
              <span className="text-slate-300">/</span>
              <span className="truncate">Admin Dashboard</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-content-primary tracking-tight">
              Admin Dashboard
            </h1>

            <p className="text-xs sm:text-sm text-content-muted mt-1 max-w-2xl leading-relaxed">
              Welcome back,{" "}
              <span className="font-semibold text-content-secondary">
                {currentUser?.name || "Admin"}
              </span>
              . Organization-wide operational intelligence, staff headcount,
              active lead pipeline, and workflow stage breakdown.
            </p>
          </div>

          {/* Period Selector */}
          <div className="flex shrink-0 self-start lg:self-auto">
            <PeriodSelector
              selectedPeriod={selectedPeriod}
              onPeriodChange={handlePeriodChange}
            />
          </div>
        </div>

        {/* Bottom Row: Action Buttons */}
        <div className="grid grid-cols-1 min-[480px]:grid-cols-2 md:flex md:flex-wrap md:items-center md:justify-end gap-2 w-full">
          {/* Refresh */}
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
            className="min-h-[40px] w-full md:w-auto justify-center whitespace-nowrap"
          >
            Refresh
          </Button>

          {/* Property Mappings */}
          <Button
            variant="outline"
            size="sm"
            icon={
              <Building className="h-3.5 w-3.5 text-brand-primary shrink-0" />
            }
            onClick={() => setIsPropertyMappingModalOpen(true)}
            className="min-h-[40px] w-full md:w-auto justify-center whitespace-nowrap"
          >
            Property Mappings
          </Button>

          {/* Bulk Data Upload */}
          <Button
            variant="outline"
            size="sm"
            icon={
              <FileSpreadsheet className="h-4 w-4 text-emerald-600 shrink-0" />
            }
            onClick={() => navigate("/bulk-upload")}
            title="Bulk Data Upload (Excel / CSV)"
            className="min-h-[40px] w-full md:w-auto justify-center whitespace-nowrap hover:border-emerald-500 hover:text-emerald-700 font-medium"
          >
            <span className="sm:hidden">Bulk Upload</span>

            <span className="hidden sm:inline">Bulk Data Upload</span>

            <span className="hidden lg:inline-block text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
              Excel / CSV
            </span>
          </Button>

          {/* New Lead Enquiry */}
          <Button
            variant="primary"
            size="sm"
            icon={<Plus className="h-4 w-4 shrink-0" />}
            onClick={() => setIsNewEnquiryModalOpen(true)}
            className="min-h-[40px] w-full md:w-auto justify-center whitespace-nowrap shadow-sm shadow-blue-500/20"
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
          {/* Section 1: Staffing & Organization Headcount */}
          <div>
            <div className="flex items-center justify-between mb-3 px-1">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-brand-primary" />
                <h2 className="text-xs font-bold text-content-subtle uppercase tracking-wider">
                  Organization Headcount & Staffing
                </h2>
              </div>
              <button
                type="button"
                onClick={() => navigate("/admin/employees")}
                className="text-xs font-semibold text-brand-primary hover:underline flex items-center gap-1"
              >
                <span>Manage Staff</span>
                <ChevronRight className="h-3 w-3" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
              <MetricCard
                title="Active Employees"
                subtitle="Authorized Staff"
                value={activeEmployeeCount}
                badgeText={`${activeEmployeeCount} of ${totalEmployeesCount} Active`}
                badgeType="positive"
                icon={<UserCheck className="h-5 w-5 text-status-success" />}
                isMockData={false}
                ariaLabel="View active employees in directory"
                onClick={() => navigate("/admin/employees?status=active")}
              />
              <MetricCard
                title="Managers"
                subtitle="Team Supervisors"
                value={managerCount}
                badgeText="Leadership Role"
                badgeType="info"
                icon={<Shield className="h-5 w-5 text-indigo-600" />}
                isMockData={false}
                ariaLabel="View managers in employee directory"
                onClick={() => navigate("/admin/employees?role=MANAGER")}
              />
              <MetricCard
                title="Team Leaders"
                subtitle="Sales Squad Leads"
                value={teamLeaderCount}
                badgeText="Team Lead Role"
                badgeType="info"
                icon={<Users className="h-5 w-5 text-amber-600" />}
                isMockData={false}
                ariaLabel="View team leaders in employee directory"
                onClick={() => navigate("/admin/employees?role=TEAM_LEADER")}
              />
              <MetricCard
                title="Active Sales Agents"
                subtitle="Round Robin Pool"
                value={activeSalesCount}
                badgeText="Eligible for Leads"
                badgeType="info"
                icon={<Briefcase className="h-5 w-5 text-sky-600" />}
                isMockData={false}
                ariaLabel="View active sales agents in directory"
                onClick={() =>
                  navigate("/admin/employees?role=SALES&status=active")
                }
              />
              <MetricCard
                title="Total Directory"
                subtitle="All Registered Accounts"
                value={totalEmployeesCount}
                badgeText="Headcount"
                badgeType="neutral"
                icon={<Users className="h-5 w-5 text-brand-primary" />}
                isMockData={false}
                ariaLabel="View all employees in directory"
                onClick={() => navigate("/admin/employees")}
              />
            </div>
          </div>

          {/* Section 2: Active Pipeline & Follow-up Execution */}
          <div>
            <div className="flex items-center justify-between mb-3 px-1">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-brand-primary" />
                <h2 className="text-xs font-bold text-content-subtle uppercase tracking-wider">
                  Pipeline & Action Summary
                </h2>
              </div>
              <button
                type="button"
                onClick={() => navigate("/leads")}
                className="text-xs font-semibold text-brand-primary hover:underline flex items-center gap-1"
              >
                <span>View All Leads</span>
                <ChevronRight className="h-3 w-3" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
              <MetricCard
                title="Active Lead Pipeline"
                subtitle="Enquiries in Progress"
                value={activeLeadCount}
                badgeText={`${activeLeadCount} Active`}
                badgeType="neutral"
                icon={<Filter className="h-5 w-5 text-brand-primary" />}
                isMockData={false}
                ariaLabel="View active lead pipeline"
                onClick={() => navigate("/leads?tab=active")}
              />
              <MetricCard
                title="Pending Follow-ups"
                subtitle="Due Today or Overdue"
                value={pendingFollowUpCount}
                badgeText={
                  pendingFollowUpCount === 0 ? "Caught Up" : "Requires Action"
                }
                badgeType={pendingFollowUpCount === 0 ? "positive" : "warning"}
                icon={<Clock className="h-5 w-5 text-amber-500" />}
                isMockData={false}
                ariaLabel="View pending follow-ups"
                onClick={() => navigate("/follow-ups/pending")}
              />
              <MetricCard
                title="Future Follow-ups"
                subtitle="Scheduled Tomorrow Onward"
                value={futureFollowUpCount}
                badgeText="Upcoming"
                badgeType="info"
                icon={<Calendar className="h-5 w-5 text-sky-500" />}
                isMockData={false}
                ariaLabel="View future follow-ups"
                onClick={() => navigate("/follow-ups/future")}
              />
              <MetricCard
                title="Completed Deals"
                subtitle="Closed & Finalized"
                value={completedDealCount}
                badgeText="Deal Done"
                badgeType="positive"
                icon={<CheckCircle2 className="h-5 w-5 text-emerald-500" />}
                isMockData={false}
                ariaLabel="View completed deals"
                onClick={() => navigate("/completed-deals")}
              />
              <MetricCard
                title="Rejected / Lost"
                subtitle={
                  dealLostCount > 0
                    ? `Rejected: ${explicitRejectedCount} • Lost: ${dealLostCount}`
                    : "Disqualified & Closed"
                }
                value={rejectedLeadCount}
                badgeText={`${rejectedLeadCount} Lost`}
                badgeType="neutral"
                icon={<XCircle className="h-5 w-5 text-red-500" />}
                isMockData={false}
                ariaLabel="View rejected and lost leads"
                onClick={() => navigate("/admin/leads?tab=rejected")}
              />
            </div>
          </div>

          {/* Section 3: Leads Grouped by Current Workflow Stage */}
          <div className="bg-surface-card border border-edge rounded-card shadow-card p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4 pb-3 border-b border-edge">
              <div className="flex items-center gap-2.5">
                <Layers className="h-4 w-4 text-brand-primary" />
                <div>
                  <h3 className="text-sm font-bold text-content-primary">
                    Leads Grouped by Current Workflow Stage
                  </h3>
                  <p className="text-xs text-content-muted">
                    Distribution of active enquiries and finalized deals across
                    the 4 sequential milestones.
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-50 text-brand-primary border border-blue-200 self-start sm:self-auto">
                {activeLeadCount + completedDealCount} Total Pipeline Records
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <label className="col-span-full flex flex-wrap items-center gap-3 text-sm font-semibold">
                Leads created by
                <select
                  className="max-w-full rounded-lg border border-edge bg-surface-card p-2"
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
                <output aria-live="polite">{creator && createdCount}</output>
                <span className="text-xs text-content-muted">
                  All statuses in selected period, including reassigned leads
                </span>
              </label>
              {/* Stage 1: Follow-up */}
              <div
                role="button"
                tabIndex={0}
                aria-label="Filter leads by Stage 1 Follow-up"
                onClick={() => navigate("/leads?tab=active&stage=FOLLOW_UP")}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    navigate("/leads?tab=active&stage=FOLLOW_UP");
                  }
                }}
                className="p-4 rounded-xl border border-blue-100 bg-blue-50/40 hover:bg-blue-50 hover:border-blue-300 hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/50 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-brand-primary">
                    Stage 1
                  </span>
                  <div className="flex items-center gap-1">
                    <ArrowUpRight className="h-3.5 w-3.5 text-brand-primary opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
                    <PhoneCall className="h-4 w-4 text-brand-primary group-hover:scale-110 transition-transform" />
                  </div>
                </div>
                <h4 className="text-xs font-bold text-content-primary mb-1">
                  Follow-up
                </h4>
                <div className="text-2xl font-black text-brand-primary mb-1">
                  {stageFollowUp}
                </div>
                <p className="text-[11px] text-content-muted">
                  Initial customer outreach, discussion & requirement gathering.
                </p>
              </div>

              {/* Stage 2: Meeting Plan */}
              <div
                role="button"
                tabIndex={0}
                aria-label="Filter leads by Stage 2 Meeting Plan"
                onClick={() => navigate("/leads?tab=active&stage=MEETING_PLAN")}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    navigate("/leads?tab=active&stage=MEETING_PLAN");
                  }
                }}
                className="p-4 rounded-xl border border-purple-100 bg-purple-50/40 hover:bg-purple-50 hover:border-purple-300 hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/50 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-purple-700">
                    Stage 2
                  </span>
                  <div className="flex items-center gap-1">
                    <ArrowUpRight className="h-3.5 w-3.5 text-purple-700 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
                    <Users className="h-4 w-4 text-purple-700 group-hover:scale-110 transition-transform" />
                  </div>
                </div>
                <h4 className="text-xs font-bold text-content-primary mb-1">
                  Meeting Plan
                </h4>
                <div className="text-2xl font-black text-purple-700 mb-1">
                  {stageMeetingPlan}
                </div>
                <p className="text-[11px] text-content-muted">
                  In-person or virtual consultation with manager oversight.
                </p>
              </div>

              {/* Stage 3: Site Visit Plan */}
              <div
                role="button"
                tabIndex={0}
                aria-label="Filter leads by Stage 3 Site Visit Plan"
                onClick={() =>
                  navigate("/leads?tab=active&stage=SITE_VISIT_PLAN")
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    navigate("/leads?tab=active&stage=SITE_VISIT_PLAN");
                  }
                }}
                className="p-4 rounded-xl border border-amber-100 bg-amber-50/40 hover:bg-amber-50 hover:border-amber-300 hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/50 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                    Stage 3
                  </span>
                  <div className="flex items-center gap-1">
                    <ArrowUpRight className="h-3.5 w-3.5 text-amber-700 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
                    <MapPin className="h-4 w-4 text-amber-700 group-hover:scale-110 transition-transform" />
                  </div>
                </div>
                <h4 className="text-xs font-bold text-content-primary mb-1">
                  Site Visit Plan
                </h4>
                <div className="text-2xl font-black text-amber-700 mb-1">
                  {stageSiteVisitPlan}
                </div>
                <p className="text-[11px] text-content-muted">
                  Property visit planning, project inspection & client
                  verification.
                </p>
              </div>

              {/* Stage 4: Deal Done */}
              <div
                role="button"
                tabIndex={0}
                aria-label="View Stage 4 Completed Deals"
                onClick={() => navigate("/completed-deals")}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    navigate("/completed-deals");
                  }
                }}
                className="p-4 rounded-xl border border-emerald-100 bg-emerald-50/40 hover:bg-emerald-50 hover:border-emerald-300 hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/50 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                    Stage 4
                  </span>
                  <div className="flex items-center gap-1">
                    <ArrowUpRight className="h-3.5 w-3.5 text-emerald-700 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
                    <CheckCircle2 className="h-4 w-4 text-emerald-700 group-hover:scale-110 transition-transform" />
                  </div>
                </div>
                <h4 className="text-xs font-bold text-content-primary mb-1">
                  Deal Done
                </h4>
                <div className="text-2xl font-black text-emerald-700 mb-1">
                  {stageDealDone}
                </div>
                <p className="text-[11px] text-content-muted">
                  Finalized sales transactions with confirmed terms & pricing.
                </p>
              </div>
            </div>
          </div>

          {/* Section 4A: Organization Simplified Follow-up & Outcome Visibility */}
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <button
                type="button"
                onClick={() =>
                  navigate("/leads?tab=active&outcome=NEGOTIATION")
                }
                className="p-3.5 rounded-xl bg-violet-50/70 border border-violet-200 hover:border-violet-400 text-left transition-all cursor-pointer min-w-0 min-h-[40px]"
              >
                <div className="flex items-center justify-between gap-1.5 text-xs font-bold text-violet-800">
                  <span>In Negotiation</span>
                  <Handshake className="w-4 h-4 text-violet-600 shrink-0" />
                </div>
                <div className="text-2xl font-extrabold text-violet-950 mt-1">
                  {negotiationCount}
                </div>
                <p className="text-[11px] text-violet-700 mt-0.5">
                  Org-wide active commercial negotiations
                </p>
              </button>

              <button
                type="button"
                onClick={() =>
                  navigate("/leads?tab=rejected&closureType=DEAL_LOST")
                }
                className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 hover:border-amber-400 text-left transition-all cursor-pointer min-w-0 min-h-[40px]"
              >
                <div className="flex items-center justify-between gap-1.5 text-xs font-bold text-amber-800">
                  <span>Deal Lost</span>
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                </div>
                <div className="text-2xl font-extrabold text-amber-950 mt-1">
                  {dealLostCount}
                </div>
                <p className="text-[11px] text-amber-700 mt-0.5">
                  Lost late-stage opportunities
                </p>
              </button>

              <button
                type="button"
                onClick={() =>
                  navigate("/leads?tab=rejected&closureType=BOOKED_OUTER_SIDE")
                }
                className="p-3.5 rounded-xl bg-yellow-50/80 border border-yellow-300 hover:border-yellow-500 text-left transition-all cursor-pointer min-w-0 min-h-[40px]"
              >
                <div className="flex items-center justify-between gap-1.5 text-xs font-bold text-yellow-900">
                  <span>Booked in Outer Side</span>
                  <XCircle className="w-4 h-4 text-yellow-700 shrink-0" />
                </div>
                <div className="text-2xl font-extrabold text-yellow-950 mt-1">
                  {bookedOuterSideCount}
                </div>
                <p className="text-[11px] text-yellow-800 mt-0.5">
                  Booked outside company inventory
                </p>
              </button>

              <button
                type="button"
                onClick={() => navigate("/follow-ups/pending")}
                className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200 hover:border-rose-400 text-left transition-all cursor-pointer min-w-0 min-h-[40px]"
              >
                <div className="flex items-center justify-between gap-1.5 text-xs font-bold text-rose-800">
                  <span>Overdue Follow-ups</span>
                  <Clock className="w-4 h-4 text-rose-600 shrink-0" />
                </div>
                <div className="text-2xl font-extrabold text-rose-950 mt-1">
                  {overdueFollowUpCount}
                </div>
                <p className="text-[11px] text-rose-700 mt-0.5">
                  Overdue scheduled follow-ups
                </p>
              </button>
            </div>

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

      {/* Section 4A2: Focused Lead Qualification Matrix (0%–80% | Hot, Warm, Cold & Completed Deals) */}
      <LeadQualificationMatrix
        overview={qualificationOverview}
        period={selectedPeriod}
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
