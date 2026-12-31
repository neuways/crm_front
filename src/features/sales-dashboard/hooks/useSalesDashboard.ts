import { useState, useEffect, useCallback, useRef } from "react";
import {
  DashboardPeriod,
  NewLeadItem,
  PendingFollowUpData,
  FutureFollowUpData,
  LeadQualificationMatrix,
} from "../types/dashboard.types.js";
import {
  mockNewLeads,
  mockPendingFollowUps,
  mockFutureFollowUps,
  mockLeadQualification,
} from "../data/mockDashboardData.js";
import { enquiryService } from "../../../services/enquiry.service.js";
import { formatBudgetRangeINR } from "../../../utils/budgetFormatter.js";
import { subscribeToFollowUpSyncEvents } from "./useLeadQualificationOverview.js";
import { useAuth } from "../../../context/AuthContext.js";
import {
  IEnquiry,
  SalesFollowUpScheduleData,
  TaskStatusCounts,
} from "../../../types/enquiry.types.js";

const AVATAR_COLORS = [
  "bg-purple-100 text-purple-700",
  "bg-emerald-100 text-emerald-700",
  "bg-blue-100 text-blue-700",
  "bg-indigo-100 text-indigo-700",
  "bg-slate-200 text-slate-700",
];

const normalizeWorkflowStage = (
  rawStage: unknown,
): NewLeadItem["currentStage"] => {
  if (typeof rawStage !== "string") return "FOLLOW_UP";
  const trimmed = rawStage.trim();
  if (!trimmed) return "FOLLOW_UP";
  const upper = trimmed.toUpperCase();
  if (upper === "FOLLOW_UP" || upper === "Follow-up") return "FOLLOW_UP";
  if (upper === "MEETING_PLAN" || upper === "02. MEETING PLAN")
    return "MEETING_PLAN";
  if (upper === "SITE_VISIT_PLAN" || upper === "03. SITE VISIT PLAN")
    return "SITE_VISIT_PLAN";
  if (upper === "DEAL_DONE" || upper === "04. DEAL DONE") return "DEAL_DONE";
  return trimmed;
};

/** Map a backend enquiry record into a UI `NewLeadItem` row model. */
export const mapEnquiryToNewLeadItem = (
  e: IEnquiry,
  index: number,
  srOffset = 0,
): NewLeadItem => {
  const names = (e.name || "Anonymous Prospect").split(" ");
  const initials = (names[0]?.[0] || "N") + (names[1]?.[0] || "");

  const priceStr = formatBudgetRangeINR(
    e.budgetMin,
    e.budgetMax,
    "Price on Request",
  );

  const rawMobile =
    typeof e.mobile === "string" && e.mobile.trim()
      ? e.mobile.trim()
      : undefined;
  const normalizedMobile =
    typeof (e as any).normalizedMobile === "string" &&
    (e as any).normalizedMobile.trim()
      ? (e as any).normalizedMobile.trim()
      : undefined;
  // Preserve backend-authorized mobile number verbatim (including country codes and formatting).
  // Never reconstruct masked strings if the server returned a masked value.
  const displayMobile = rawMobile || normalizedMobile || "";

  const latestRemark =
    typeof (e as any).latestRemark === "string"
      ? (e as any).latestRemark.trim()
      : "";
  const enquiryRemark =
    typeof e.remark === "string" && e.remark.trim()
      ? e.remark.trim()
      : undefined;

  return {
    id: e.id || (e as any)._id,
    srNo: String(srOffset + index + 1).padStart(2, "0"),
    name: e.name,
    initials: initials.toUpperCase(),
    avatarColor: AVATAR_COLORS[index % AVATAR_COLORS.length],
    mobile: displayMobile,
    rawMobile,
    normalizedMobile,
    price: priceStr,
    remark:
      latestRemark ||
      enquiryRemark ||
      e.requirement ||
      e.projectName ||
      "Active prospective enquiry",
    enquiryRemark,
    isMockData: false,
    createdAt: e.createdAt,
    updatedAt: e.updatedAt,
    assignedTo: (e as any).assignedTo,
    reportingHierarchy: (e as any).reportingHierarchy,
    isAssignmentLocked: Boolean((e as any).isAssignmentLocked),
    assignedBy:
      typeof (e as any).assignedBy === "string"
        ? (e as any).assignedBy
        : (e as any).assignedBy?.id || (e as any).assignedBy?._id || null,
    assignedAt: (e as any).assignedAt || null,
    createdById:
      typeof (e as any).createdById === "string"
        ? (e as any).createdById
        : (e as any).createdById?.id || (e as any).createdById?._id || null,
    status: e.status,
    currentStage: normalizeWorkflowStage((e as any).currentStage),
    currentStageCode:
      typeof (e as any).currentStageCode === "string"
        ? (e as any).currentStageCode
        : undefined,
    currentStageLabel:
      typeof (e as any).currentStageLabel === "string"
        ? (e as any).currentStageLabel
        : undefined,
    stageParentCategory: (e as any).stageParentCategory,
    isRejectedStage:
      typeof (e as any).isRejectedStage === "boolean"
        ? (e as any).isRejectedStage
        : undefined,
    rejectionReasonCode:
      (e as any).rejectionReasonCode !== undefined
        ? (e as any).rejectionReasonCode
        : undefined,
    stageStatusLabel: (e as any).stageStatusLabel,
    isUntouchedNewLead:
      typeof (e as any).isUntouchedNewLead === "boolean"
        ? (e as any).isUntouchedNewLead
        : undefined,
    rejection: (e as any).rejection,
    nextFollowUpDate: (e as any).nextFollowUpDate,
    nextFollowUpTime: (e as any).nextFollowUpTime,
    lastFollowUpOutcome: (e as any).lastFollowUpOutcome,
    lastFollowUpAt: (e as any).lastFollowUpAt,
    journeyProgress:
      typeof (e as any).journeyProgress === "number"
        ? (e as any).journeyProgress
        : undefined,
    journeyProgressStage: (e as any).journeyProgressStage,
    journeyMilestones: Array.isArray((e as any).journeyMilestones)
      ? (e as any).journeyMilestones
      : undefined,
    meetingPlan: (e as any).meetingPlan,
    siteVisitPlan: (e as any).siteVisitPlan,
    negotiation: (e as any).negotiation,
    dealDone: (e as any).dealDone,
    projectName:
      e.projectName?.trim() ||
      (e as any).siteVisitPlan?.projectName?.trim() ||
      (e as any).dealDone?.project?.trim() ||
      undefined,
    source:
      typeof e.source === "string" && e.source.trim()
        ? e.source.trim()
        : undefined,
    leadOrigin: (e as any).leadOrigin,
    automationMetadata: (e as any).automationMetadata,
    isDoNotContact: e.isDoNotContact,
  };
};

export interface UseSalesDashboardReturn {
  selectedPeriod: DashboardPeriod;
  setSelectedPeriod: (period: DashboardPeriod) => void;
  newLeads: NewLeadItem[];
  pendingFollowUps: PendingFollowUpData;
  futureFollowUps: FutureFollowUpData;
  followUpSchedule: SalesFollowUpScheduleData;
  leadQualification: LeadQualificationMatrix;
  taskStatusCounts: TaskStatusCounts | null;
  isLoadingLeads: boolean;
  leadsError: string | null;
  isBackendConnected: boolean;
  isDemoMode: boolean;
  setIsDemoMode: (demo: boolean) => void;
  activeFollowUpLead: NewLeadItem | null;
  setActiveFollowUpLead: (lead: NewLeadItem | null) => void;
  addNewLead: (lead: NewLeadItem) => void;
  refreshLeads: () => void;
}

const defaultFollowUpSchedule: SalesFollowUpScheduleData = {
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
  pending: [],
  today: [],
  future: [],
};

const defaultPendingFollowUps: PendingFollowUpData = {
  title: "Pending Follow-up",
  badgeText: "Zero Backlog",
  subtitle: "Immediate pending follow-up backlog categorized by stage",
  stages: [
    {
      stage: "Stage 1",
      contacted: 0,
      detailShared: 0,
      meeting: "N/A",
      siteVisit: "N/A",
    },
    {
      stage: "Stage 2",
      contacted: "N/A",
      detailShared: "N/A",
      meeting: 0,
      siteVisit: "N/A",
    },
    {
      stage: "Stage 3",
      contacted: "N/A",
      detailShared: "N/A",
      meeting: "N/A",
      siteVisit: 0,
    },
  ],
};

const defaultFutureFollowUps: FutureFollowUpData = {
  title: "Future Follow-up",
  badgeText: "Scheduled",
  subtitle: "Scheduled upcoming pipeline activities for future dates",
  stages: [
    {
      stage: "Stage 1",
      contacted: 0,
      detailShared: 0,
      meeting: "N/A",
      siteVisit: "N/A",
    },
    {
      stage: "Stage 2",
      contacted: "N/A",
      detailShared: "N/A",
      meeting: 0,
      siteVisit: "N/A",
    },
    {
      stage: "Stage 3",
      contacted: "N/A",
      detailShared: "N/A",
      meeting: "N/A",
      siteVisit: 0,
    },
  ],
};

const defaultLeadQualification: LeadQualificationMatrix = {
  title: "Lead Qualification",
  subtitle: "Matrix distribution across company milestones and buyer readiness",
  percentages: ["10%", "20%", "50%", "70%", "80%", "100%"],
  hotRow: { values: [0, 0, 0, 0, 0, 0] },
  possRow: { values: [0, 0, 0, 0, 0, 0] },
  isPopulated: false,
};

export const useSalesDashboard = (options?: {
  enabled?: boolean;
  includeSummary?: boolean;
  includeFollowUpSchedule?: boolean;
  scheduleCountsOnly?: boolean;
  includeQualification?: boolean;
  includeProjects?: boolean;
  newLeadsOnly?: boolean;
  classificationMode?: "default" | "manager_activity" | "activity";
  onProjectsLoaded?: (projects: string[]) => void;
}): UseSalesDashboardReturn => {
  const isEnabled = options?.enabled ?? true;
  const includeSummary = options?.includeSummary ?? true;
  const includeFollowUpSchedule = options?.includeFollowUpSchedule ?? false;
  const scheduleCountsOnly = options?.scheduleCountsOnly ?? false;
  const includeQualification = options?.includeQualification ?? true;
  const includeProjects = options?.includeProjects ?? false;
  const newLeadsOnly = options?.newLeadsOnly ?? false;
  const classificationMode = options?.classificationMode ?? "activity";
  const onProjectsLoadedRef = useRef(options?.onProjectsLoaded);
  onProjectsLoadedRef.current = options?.onProjectsLoaded;
  const { isDemoMode: authDemoMode, enterDemoMode, exitDemoMode } = useAuth();

  const [selectedPeriod, setSelectedPeriod] =
    useState<DashboardPeriod>("today");

  const [localDemoOverride, setLocalDemoOverride] = useState<boolean | null>(
    null,
  );

  // In normal operation, always query live backend. Explicit demo mode only when toggled.
  const isDemoMode =
    localDemoOverride !== null ? localDemoOverride : Boolean(authDemoMode);

  const setIsDemoMode = (demo: boolean) => {
    setLocalDemoOverride(demo);
    if (demo) {
      enterDemoMode();
    } else {
      exitDemoMode();
    }
  };

  const [newLeads, setNewLeads] = useState<NewLeadItem[]>([]);
  const [pendingFollowUps, setPendingFollowUps] = useState<PendingFollowUpData>(
    defaultPendingFollowUps,
  );
  const [futureFollowUps, setFutureFollowUps] = useState<FutureFollowUpData>(
    defaultFutureFollowUps,
  );
  const [followUpSchedule, setFollowUpSchedule] =
    useState<SalesFollowUpScheduleData>(defaultFollowUpSchedule);
  const [leadQualification, setLeadQualification] =
    useState<LeadQualificationMatrix>(defaultLeadQualification);
  const [isLoadingLeads, setIsLoadingLeads] = useState<boolean>(false);
  const [leadsError, setLeadsError] = useState<string | null>(null);
  const [isBackendConnected, setIsBackendConnected] = useState<boolean>(false);
  const [taskStatusCounts, setTaskStatusCounts] =
    useState<TaskStatusCounts | null>(null);
  const [activeFollowUpLead, setActiveFollowUpLead] =
    useState<NewLeadItem | null>(null);
  const fetchSeqRef = useRef<number>(0);

  const fetchLiveEnquiries = useCallback(
    async (fetchOpts?: { silent?: boolean }) => {
      const reqSeq = ++fetchSeqRef.current;
      if (!fetchOpts?.silent) {
        setIsLoadingLeads(true);
        setLeadsError(null);
      }

      try {
        // Fetch live enquiries and optional summary / simplified follow-up schedule in parallel
        const [res, summaryRes, scheduleRes] = await Promise.all([
          enquiryService.getEnquiries({
            page: 1,
            limit: 100,
            status: "ACTIVE",
            rejected: false,
            excludeCompletedDeals: true,
            assignedOnly: true,
            unassigned: false,
            ...(newLeadsOnly ? { newLeadsOnly: true } : {}),
            ...(includeProjects ? { includeProjects: true } : {}),
          }),
          includeSummary
            ? enquiryService.getDashboardSummary()
            : Promise.resolve(null),
          includeFollowUpSchedule
            ? enquiryService.getFollowUpSchedule({
                includeQualification,
                ...(scheduleCountsOnly ? { countsOnly: true } : {}),
                ...(classificationMode !== "default"
                  ? { classificationMode }
                  : {}),
              })
            : Promise.resolve(null),
        ]);

        if (reqSeq !== fetchSeqRef.current) return;

        const reachable =
          (res.statusCode !== 0 && res.statusCode !== 503) ||
          Boolean(
            summaryRes &&
            summaryRes.statusCode !== 0 &&
            summaryRes.statusCode !== 503,
          ) ||
          Boolean(
            scheduleRes &&
            scheduleRes.statusCode !== 0 &&
            scheduleRes.statusCode !== 503,
          );
        setIsBackendConnected(reachable);

        // Process Summary Metrics independently for shared pages (Pending/Future follow-ups pages)
        if (summaryRes && summaryRes.success && summaryRes.data) {
          const s = summaryRes.data;

          setPendingFollowUps({
            title: "Pending Follow-up",
            badgeText:
              s.pendingFollowUpsCount > 0
                ? "• Requires Attention"
                : "Zero Backlog",
            subtitle:
              "Immediate pending follow-up backlog categorized by stage",
            stages: s.pendingStages,
          });

          setFutureFollowUps({
            title: "Future Follow-up",
            badgeText: "Scheduled",
            subtitle: "Scheduled upcoming pipeline activities for future dates",
            stages: s.futureStages,
          });

          setLeadQualification({
            title: "Lead Qualification",
            subtitle:
              "Matrix distribution across company milestones and buyer readiness",
            percentages: s.qualificationMatrix.percentages,
            hotRow: s.qualificationMatrix.hotRow,
            possRow: s.qualificationMatrix.possRow,
            isPopulated: s.qualificationMatrix.isPopulated,
            totalActiveLeads: (s.qualificationMatrix as any).totalActiveLeads,
            scoredLeadsCount: (s.qualificationMatrix as any).scoredLeadsCount,
            unscoredLeadsCount: (s.qualificationMatrix as any)
              .unscoredLeadsCount,
            hotCount: (s.qualificationMatrix as any).hotCount,
            possCount: (s.qualificationMatrix as any).possCount,
            scoredPercentage: (s.qualificationMatrix as any).scoredPercentage,
            leads: (s.qualificationMatrix as any).leads,
          });

          if (s.taskStatusCounts) {
            setTaskStatusCounts(s.taskStatusCounts);
          }
        }

        if (scheduleRes && scheduleRes.success && scheduleRes.data) {
          setFollowUpSchedule(scheduleRes.data);
          if (scheduleRes.data.qualificationMatrix) {
            const qm = scheduleRes.data.qualificationMatrix;
            setLeadQualification({
              title: "Lead Qualification",
              subtitle:
                "Matrix distribution across company milestones and buyer readiness",
              percentages: qm.percentages,
              hotRow: qm.hotRow,
              possRow: qm.possRow,
              isPopulated: qm.isPopulated,
              totalActiveLeads: qm.totalActiveLeads,
              scoredLeadsCount: qm.scoredLeadsCount,
              unscoredLeadsCount: qm.unscoredLeadsCount,
              hotCount: qm.hotCount,
              possCount: qm.possCount,
              scoredPercentage: qm.scoredPercentage,
              leads: qm.leads,
            });
          }
        } else if (scheduleRes && !scheduleRes.success && res.success) {
          setLeadsError(
            scheduleRes.message ||
              "Failed to retrieve live follow-up schedule from backend.",
          );
        } else if (summaryRes && !summaryRes.success && res.success) {
          setLeadsError(
            summaryRes.message ||
              "Failed to retrieve live dashboard metrics from backend.",
          );
        }

        // Explicitly handle HTTP error codes - never silently display mock data as live data
        if (res.statusCode === 401 || res.error === "Unauthorized") {
          setLeadsError(
            "Authentication required (HTTP 401). No valid employee session was found. Please log in to view live enquiry data.",
          );
          setNewLeads([]);
          return;
        }

        if (res.statusCode === 403 || res.error === "Forbidden") {
          setLeadsError(
            "Access denied (HTTP 403). Your account role is not authorized to retrieve live enquiries.",
          );
          setNewLeads([]);
          return;
        }

        if (!res.success) {
          setLeadsError(
            res.message || "Failed to retrieve live enquiries from backend.",
          );
          return;
        }

        // 1. Process Enquiries - strictly exclude rejected / closed enquiries
        if (res.data && Array.isArray((res.data as any).availableProjects)) {
          onProjectsLoadedRef.current?.((res.data as any).availableProjects);
        }
        if (res.data && Array.isArray(res.data.enquiries)) {
          let allActiveEnquiries = [...res.data.enquiries];
          const totalPages = Math.max(
            1,
            Number(res.data.pagination?.totalPages ?? 1),
          );
          if (totalPages > 1) {
            const remainingPages = Array.from(
              { length: totalPages - 1 },
              (_, i) => i + 2,
            );
            const remainingResponses = await Promise.all(
              remainingPages.map((pageNum) =>
                enquiryService.getEnquiries({
                  page: pageNum,
                  limit: 100,
                  status: "ACTIVE",
                  rejected: false,
                  excludeCompletedDeals: true,
                  assignedOnly: true,
                  unassigned: false,
                  ...(newLeadsOnly ? { newLeadsOnly: true } : {}),
                }),
              ),
            );

            if (reqSeq !== fetchSeqRef.current) return;

            const failedRemaining = remainingResponses.find((r) => !r.success);
            if (failedRemaining) {
              setLeadsError(
                failedRemaining.message ||
                  "Failed to retrieve remaining assigned leads from backend.",
              );
              setNewLeads([]);
              return;
            }

            const seenIds = new Set(
              allActiveEnquiries
                .map((e) => e.id || (e as any)._id)
                .filter(Boolean)
                .map((id) => id.toString()),
            );
            for (const extraRes of remainingResponses) {
              for (const row of extraRes.data?.enquiries || []) {
                const rowId = (row.id || (row as any)._id)?.toString();
                if (!rowId || seenIds.has(rowId)) continue;
                seenIds.add(rowId);
                allActiveEnquiries.push(row);
              }
            }
          }

          const liveLeads: NewLeadItem[] = allActiveEnquiries
            .filter((e) => e.status !== "CLOSED" && !e.rejection?.reason)
            .map((e, index) => mapEnquiryToNewLeadItem(e, index));

          setNewLeads(liveLeads);
          setLeadsError(null);
        }
      } catch (err: unknown) {
        if (reqSeq !== fetchSeqRef.current) return;
        setLeadsError(
          err instanceof Error
            ? err.message
            : "Unexpected connection error while querying backend.",
        );
      } finally {
        if (reqSeq === fetchSeqRef.current) {
          setIsLoadingLeads(false);
        }
      }
    },
    [
      includeSummary,
      includeFollowUpSchedule,
      scheduleCountsOnly,
      includeQualification,
      includeProjects,
      newLeadsOnly,
      classificationMode,
    ],
  );

  const addNewLead = useCallback(
    (lead: NewLeadItem) => {
      setNewLeads((prev) => {
        const deduped = prev.filter((item) => item.id !== lead.id);
        const updated = [lead, ...deduped];
        return updated.map((item, idx) => ({
          ...item,
          srNo: String(idx + 1).padStart(2, "0"),
        }));
      });

      fetchLiveEnquiries();
    },
    [fetchLiveEnquiries],
  );

  useEffect(() => {
    if (!isEnabled) return;
    if (isDemoMode) {
      // In explicit demo mode: display verified demonstration dataset
      setNewLeads(mockNewLeads);
      setPendingFollowUps(mockPendingFollowUps);
      setFutureFollowUps(mockFutureFollowUps);
      setFollowUpSchedule(defaultFollowUpSchedule);
      setLeadQualification(mockLeadQualification);
      setLeadsError(null);
      setIsLoadingLeads(false);
    } else {
      // In live mode: query live backend API
      fetchLiveEnquiries();
    }
  }, [isEnabled, isDemoMode, fetchLiveEnquiries]);

  // Auto-refresh live dashboard data cleanly when connectivity is restored, follow-up updates occur, focus returns, or cross-tab sync fires
  useEffect(() => {
    if (!isEnabled || isDemoMode) return;
    return subscribeToFollowUpSyncEvents(() => {
      void fetchLiveEnquiries({ silent: true });
    });
  }, [isEnabled, isDemoMode, fetchLiveEnquiries]);

  const refreshLiveLeads = useCallback(() => {
    void fetchLiveEnquiries();
  }, [fetchLiveEnquiries]);

  return {
    selectedPeriod,
    setSelectedPeriod,
    newLeads,
    pendingFollowUps,
    futureFollowUps,
    followUpSchedule,
    leadQualification,
    taskStatusCounts,
    isLoadingLeads,
    leadsError,
    isBackendConnected,
    isDemoMode,
    setIsDemoMode,
    activeFollowUpLead,
    setActiveFollowUpLead,
    addNewLead,
    refreshLeads: isDemoMode
      ? () => {
          setNewLeads(mockNewLeads);
          setPendingFollowUps(mockPendingFollowUps);
          setFutureFollowUps(mockFutureFollowUps);
          setFollowUpSchedule(defaultFollowUpSchedule);
          setLeadQualification(mockLeadQualification);
        }
      : refreshLiveLeads,
  };
};
