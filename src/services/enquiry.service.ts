/**
 * Neuways CRM - Enquiry Service
 *
 * Interacts with backend enquiry endpoints:
 * - GET /api/v1/enquiries (retrieves active prospect enquiries)
 * - GET /api/v1/enquiries/:id/activities
 */

import { api } from "./api.js";
import {
  IEnquiry,
  PaginationMeta,
  ApiResponse,
  CreateEnquiryInput,
  CreateEnquiryData,
  UpdateEnquiryInput,
  CreateFollowUpPayload,
  ClientDashboardSummaryData,
  WorkflowStepInput,
  ActiveManagerSummary,
  QualifyLeadInput,
  TeamMemberPerformance,
  EligibleAgentSummary,
  GetDuplicateRecordsResult,
  IFollowUpTaskClient,
  UpdateTaskStatusPayload,
  ClosureType,
  DealLostInput,
  EnableDoNotContactInput,
  RevokeDoNotContactInput,
  DncDetails,
  DashboardDatePeriod,
} from "../types/enquiry.types.js";

export interface UnassignedOriginCounts {
  total: number;
  manual: number;
  automation: number;
}

export interface GetEnquiriesResponseData {
  enquiries: IEnquiry[];
  pagination: PaginationMeta;
  availableProjects?: string[];
  unassignedCounts?: UnassignedOriginCounts;
}

export const DAILY_WORK_REPORT_SYNC_STORAGE_KEY = "nueways:daily-work-report-sync";

function notifyDailyWorkReportRefresh(detail?: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage?.setItem(
      DAILY_WORK_REPORT_SYNC_STORAGE_KEY,
      JSON.stringify({ ...(detail || {}), ts: Date.now() }),
    );
  } catch {
    // Ignore storage quota or SSR errors
  }
  window.dispatchEvent(
    new CustomEvent("nueways:daily-work-report-refresh", { detail }),
  );
}

export class EnquiryService {
  /**
   * Registers a new lead enquiry on the backend: POST /api/v1/enquiries.
   * Handles duplicate detection (HTTP 409 Conflict) and input validation (HTTP 400).
   */
  async createEnquiry(
    input: CreateEnquiryInput,
  ): Promise<ApiResponse<CreateEnquiryData>> {
    const res = await api.post<CreateEnquiryData, CreateEnquiryInput>(
      "/enquiries",
      input,
    );
    if (res.success) {
      notifyDailyWorkReportRefresh({
        action: "create",
        source: res.data?.enquiry?.source || input.source,
      });
    }
    return res;
  }

  /**
   * Updates editable fields (e.g. remark, source) on an existing enquiry: PATCH /api/v1/enquiries/:id.
   */
  async updateEnquiry(
    enquiryId: string,
    input: UpdateEnquiryInput,
  ): Promise<ApiResponse<{ enquiry: IEnquiry }>> {
    const res = await api.patch<{ enquiry: IEnquiry }, UpdateEnquiryInput>(
      `/enquiries/${enquiryId}`,
      input,
    );
    if (res.success) {
      notifyDailyWorkReportRefresh({
        action: "update",
        enquiryId,
        source: res.data?.enquiry?.source ?? input.source,
      });
      if (typeof window !== "undefined") {
        try {
          window.localStorage?.setItem(
            "nueways:followup-qualification-sync",
            JSON.stringify({ enquiryId, ts: Date.now() }),
          );
        } catch {
          // Ignore storage errors
        }
        window.dispatchEvent(
          new CustomEvent("nueways:followup-updated", { detail: { enquiryId } }),
        );
      }
    }
    return res;
  }

  /**
   * Fetches latest active enquiries from backend.
   */
  async getEnquiries(params?: {
    page?: number;
    limit?: number;
    status?: "ACTIVE" | "CLOSED";
    search?: string;
    currentStage?: string;
    pipelineStage?: string;
    rejectionReason?: string;
    excludeCompletedDeals?: boolean;
    completedDeals?: boolean;
    rejected?: boolean;
    dealLost?: boolean;
    closureType?: ClosureType;
    lastFollowUpOutcome?: string;
    unassigned?: boolean;
    assignedOnly?: boolean;
    includeSelf?: boolean;
    createdByMe?: boolean;
    managerLeadsOnly?: boolean;
    newLeadsOnly?: boolean;
    unassignedReason?: string;
    assignedTo?: string;
    excludeAssignedTo?: string;
    managerId?: string;
    teamLeaderId?: string;
    project?: string;
    includeProjects?: boolean;
    compact?: "dropdown";
    leadOrigin?: "MANUAL" | "AUTOMATION" | "ALL";
    automationProvider?: string;
    automationSearchEngine?: string;
    automationCategory?: string;
    automationLocation?: string;
    automationVerificationStatus?: string;
    fetchedDateFrom?: string;
    fetchedDateTo?: string;
    importedDateFrom?: string;
    importedDateTo?: string;
    sortBy?: "updatedAt" | "createdAt" | "lastFollowUpAt" | "importRowNumber";
    sortOrder?: "asc" | "desc";
    sortMode?: "MIXED" | "LATEST" | "OLDEST" | "CATEGORY" | "LOCATION";
    period?: DashboardDatePeriod;
    dateField?: "createdAt" | "updatedAt" | "nextFollowUpDate";
    startDate?: string;
    endDate?: string;
  }): Promise<ApiResponse<GetEnquiriesResponseData>> {
    const searchParams = new URLSearchParams();
    if (params?.page) searchParams.set("page", params.page.toString());
    if (params?.limit) searchParams.set("limit", params.limit.toString());
    if (params?.status) searchParams.set("status", params.status);
    if (params?.search) searchParams.set("search", params.search);
    if (params?.currentStage && params.currentStage !== "ALL") {
      searchParams.set("currentStage", params.currentStage);
    }
    if (params?.pipelineStage && params.pipelineStage !== "ALL") {
      searchParams.set("pipelineStage", params.pipelineStage);
    }
    if (params?.rejectionReason && params.rejectionReason !== "ALL") {
      searchParams.set("rejectionReason", params.rejectionReason);
    }
    if (params?.excludeCompletedDeals !== undefined) {
      searchParams.set(
        "excludeCompletedDeals",
        params.excludeCompletedDeals.toString(),
      );
    }
    if (params?.completedDeals !== undefined) {
      searchParams.set("completedDeals", params.completedDeals.toString());
    }
    if (params?.rejected !== undefined) {
      searchParams.set("rejected", params.rejected.toString());
    }
    if (params?.dealLost !== undefined) {
      searchParams.set("dealLost", params.dealLost.toString());
    }
    if (params?.closureType) {
      searchParams.set("closureType", params.closureType);
    }
    if (params?.lastFollowUpOutcome) {
      searchParams.set("lastFollowUpOutcome", params.lastFollowUpOutcome);
    }
    if (params?.unassigned !== undefined) {
      searchParams.set("unassigned", params.unassigned.toString());
    }
    if (params?.assignedOnly !== undefined) {
      searchParams.set("assignedOnly", params.assignedOnly.toString());
    }
    if (params?.includeSelf !== undefined) {
      searchParams.set("includeSelf", params.includeSelf.toString());
    }
    if (params?.createdByMe !== undefined) {
      searchParams.set("createdByMe", params.createdByMe.toString());
    }
    if (params?.managerLeadsOnly !== undefined) {
      searchParams.set("managerLeadsOnly", params.managerLeadsOnly.toString());
    }
    if (params?.newLeadsOnly !== undefined) {
      searchParams.set("newLeadsOnly", params.newLeadsOnly.toString());
    }
    if (params?.unassignedReason) {
      searchParams.set("unassignedReason", params.unassignedReason);
    }
    if (params?.assignedTo) {
      searchParams.set("assignedTo", params.assignedTo);
    }
    if (params?.excludeAssignedTo) {
      searchParams.set("excludeAssignedTo", params.excludeAssignedTo);
    }
    if (params?.managerId && params.managerId !== "ALL") {
      searchParams.set("managerId", params.managerId);
    }
    if (params?.teamLeaderId && params.teamLeaderId !== "ALL") {
      searchParams.set("teamLeaderId", params.teamLeaderId);
    }
    if (params?.project && params.project !== "ALL") {
      searchParams.set("project", params.project);
    }
    if (params?.includeProjects) {
      searchParams.set("includeProjects", "true");
    }
    if (params?.compact) {
      searchParams.set("compact", params.compact);
    }
    if (params?.leadOrigin && params.leadOrigin !== "ALL") {
      searchParams.set("leadOrigin", params.leadOrigin);
    }
    if (params?.automationProvider && params.automationProvider !== "ALL") {
      searchParams.set("automationProvider", params.automationProvider);
    }
    if (params?.automationSearchEngine && params.automationSearchEngine !== "ALL") {
      searchParams.set("automationSearchEngine", params.automationSearchEngine);
    }
    if (params?.automationCategory && params.automationCategory !== "ALL") {
      searchParams.set("automationCategory", params.automationCategory);
    }
    if (params?.automationLocation && params.automationLocation !== "ALL") {
      searchParams.set("automationLocation", params.automationLocation);
    }
    if (params?.automationVerificationStatus && params.automationVerificationStatus !== "ALL") {
      searchParams.set("automationVerificationStatus", params.automationVerificationStatus);
    }
    if (params?.fetchedDateFrom) {
      searchParams.set("fetchedDateFrom", params.fetchedDateFrom);
    }
    if (params?.fetchedDateTo) {
      searchParams.set("fetchedDateTo", params.fetchedDateTo);
    }
    if (params?.importedDateFrom) {
      searchParams.set("importedDateFrom", params.importedDateFrom);
    }
    if (params?.importedDateTo) {
      searchParams.set("importedDateTo", params.importedDateTo);
    }
    if (params?.sortBy) {
      searchParams.set("sortBy", params.sortBy);
    }
    if (params?.sortOrder) {
      searchParams.set("sortOrder", params.sortOrder);
    }
    if (params?.sortMode) {
      searchParams.set("sortMode", params.sortMode);
    }
    if (params?.period) {
      searchParams.set("period", params.period);
    }
    if (params?.dateField) {
      searchParams.set("dateField", params.dateField);
    }
    if (params?.startDate) {
      searchParams.set("startDate", params.startDate);
    }
    if (params?.endDate) {
      searchParams.set("endDate", params.endDate);
    }

    const query = searchParams.toString() ? `?${searchParams.toString()}` : "";
    return api.get<GetEnquiriesResponseData>(`/enquiries${query}`);
  }

  /**
   * Fetches role-scoped Managers, Team Leaders, and Sales Agents from the authoritative
   * employee directory for dashboard hierarchy filtering (includes employees with zero leads).
   */
  async getHierarchyFilterOptions(): Promise<
    ApiResponse<{
      rootRole: "ADMIN" | "MANAGER" | "TEAM_LEADER";
      rootId: string;
      managers: Array<{ id: string; name: string; role: "MANAGER" }>;
      teamLeaders: Array<{
        id: string;
        name: string;
        role: "TEAM_LEADER";
        managerId: string | null;
      }>;
      salesAgents: Array<{
        id: string;
        name: string;
        role: "SALES";
        managerId: string | null;
        teamLeaderId: string | null;
        topManagerId: string | null;
      }>;
    }>
  > {
    return api.get("/enquiries/hierarchy-filter-options");
  }

  /**
   * Real-time global CRM search across leads by customer name, mobile, and project name.
   * Scoped by role: Sales sees own leads, Manager sees team leads, Admin sees organization-wide.
   */
  async searchLeads(
    query: string,
    limit: number = 8,
  ): Promise<ApiResponse<GetEnquiriesResponseData>> {
    const trimmed = query.trim();
    if (!trimmed) {
      return {
        success: true,
        data: {
          enquiries: [],
          pagination: {
            total: 0,
            page: 1,
            limit,
            totalPages: 0,
            hasMore: false,
          },
        },
      };
    }
    return this.getEnquiries({
      search: trimmed,
      limit,
      excludeCompletedDeals: false,
    });
  }

  /**
   * Records a follow-up action for an enquiry.
   */
  async createFollowUp(
    enquiryId: string,
    input: CreateFollowUpPayload,
  ): Promise<ApiResponse<any>> {
    const res = await api.post<any, CreateFollowUpPayload>(
      `/enquiries/${enquiryId}/follow-ups`,
      input,
    );
    if (res.success && typeof window !== "undefined") {
      try {
        window.localStorage?.setItem(
          "nueways:followup-qualification-sync",
          JSON.stringify({ enquiryId, ts: Date.now() }),
        );
      } catch {
        // Ignore storage errors
      }
      window.dispatchEvent(
        new CustomEvent("nueways:followup-updated", { detail: { enquiryId } }),
      );
    }
    return res;
  }

  /**
   * Retrieves all recorded follow-ups for an enquiry.
   */
  async getFollowUps(
    enquiryId: string,
  ): Promise<ApiResponse<{ followUps: any[] }>> {
    return api.get<{ followUps: any[] }>(`/enquiries/${enquiryId}/follow-ups`);
  }

  /**
   * REQ-22: Updates the status of a specific follow-up task.
   * Path: PATCH /api/v1/enquiries/:id/follow-ups/:taskId/status
   */
  async updateTaskStatus(
    enquiryId: string,
    taskId: string,
    input: UpdateTaskStatusPayload,
  ): Promise<ApiResponse<{ task: IFollowUpTaskClient; activity: any }>> {
    return api.patch<
      { task: IFollowUpTaskClient; activity: any },
      UpdateTaskStatusPayload
    >(`/enquiries/${enquiryId}/follow-ups/${taskId}/status`, input);
  }

  /**
   * Retrieves aggregated dynamic dashboard summary (KPI metrics & follow-up stage breakdowns).
   */
  countCreatedLeads(agent: string, period: DashboardDatePeriod) {
    return api.get<{ total: number }>(
      "/enquiries/created-count?" + new URLSearchParams({ agent, period }),
    );
  }

  async getDashboardSummary(params?: {
    period?: DashboardDatePeriod;
  }): Promise<ApiResponse<ClientDashboardSummaryData>> {
    const qs = params?.period
      ? `?period=${encodeURIComponent(params.period)}`
      : "";
    return api.get<ClientDashboardSummaryData>(
      `/enquiries/dashboard-summary${qs}`,
    );
  }

  /**
   * Retrieves simplified Phase 1 Sales Follow-up Schedule (Pending / Today / Future).
   */
  async getFollowUpSchedule(params?: {
    bucket?: import("../types/enquiry.types.js").FollowUpBucket;
    stageCategory?: import("../types/enquiry.types.js").FollowUpStageCategory;
    stageKey?: import("../types/enquiry.types.js").FollowUpSevenStageKey;
    outcomeStageKey?: import("../types/enquiry.types.js").FollowUpTenCategoryKey;
    stageMode?: "categories";
    activityKey?: import("../types/enquiry.types.js").FutureFollowUpActivityKey;
    countsOnly?: boolean;
    includeQualification?: boolean;
    classificationMode?: "default" | "manager_activity" | "activity";
    period?: DashboardDatePeriod;
  }): Promise<
    ApiResponse<import("../types/enquiry.types.js").SalesFollowUpScheduleData>
  > {
    const q = new URLSearchParams();
    if (params?.bucket) q.append("bucket", params.bucket);
    if (params?.stageCategory) q.append("stageCategory", params.stageCategory);
    if (params?.stageKey) q.append("stageKey", params.stageKey);
    if (params?.outcomeStageKey)
      q.append("outcomeStageKey", params.outcomeStageKey);
    if (params?.stageMode) q.append("stageMode", params.stageMode);
    if (params?.activityKey) q.append("activityKey", params.activityKey);
    if (params?.countsOnly) q.append("countsOnly", "true");
    if (params?.includeQualification) q.append("includeQualification", "true");
    if (params?.classificationMode)
      q.append("classificationMode", params.classificationMode);
    if (params?.period) q.append("period", params.period);
    const qs = q.toString();
    return api.get<
      import("../types/enquiry.types.js").SalesFollowUpScheduleData
    >(`/enquiries/follow-ups/schedule${qs ? `?${qs}` : ""}`);
  }

  /**
   * Health check to detect live backend connectivity.
   */
  async checkBackendHealth(): Promise<boolean> {
    try {
      const res = await api.get<{ status: string }>("/health");
      return res.success === true || (res as any).status === "ok";
    } catch {
      return false;
    }
  }

  /**
   * Retrieves single enquiry details with latest stage, saved plans, and assigned info.
   */
  async getEnquiryById(
    enquiryId: string,
  ): Promise<ApiResponse<{ enquiry: IEnquiry }>> {
    return api.get<{ enquiry: IEnquiry }>(`/enquiries/${enquiryId}`);
  }

  /**
   * Retrieves list of active managers for workflow meeting & site visit assignment.
   */
  async getActiveManagers(): Promise<
    ApiResponse<{ managers: ActiveManagerSummary[] }>
  > {
    return api.get<{ managers: ActiveManagerSummary[] }>(
      "/enquiries/managers",
      { cacheTtlMs: 30_000 },
    );
  }

  /**
   * Records a sequential workflow step (Follow-up, Meeting Plan, Site Visit Plan, Deal Done).
   */
  async saveWorkflowStep(
    enquiryId: string,
    input: WorkflowStepInput,
  ): Promise<ApiResponse<{ enquiry: IEnquiry; activity?: any }>> {
    const res = await api.patch<
      { enquiry: IEnquiry; activity?: any },
      WorkflowStepInput
    >(`/enquiries/${enquiryId}/workflow`, input);
    if (res.success && typeof window !== "undefined") {
      try {
        window.localStorage?.setItem(
          "nueways:followup-qualification-sync",
          JSON.stringify({ enquiryId, ts: Date.now() }),
        );
      } catch {
        // Ignore storage errors
      }
      window.dispatchEvent(
        new CustomEvent("nueways:followup-updated", { detail: { enquiryId } }),
      );
    }
    return res;
  }

  /**
   * REQ-31: Cancels an active meeting plan.
   * Path: PATCH /api/v1/enquiries/:id/meeting/cancel
   */
  async cancelMeetingPlan(
    enquiryId: string,
    cancellationReason: string,
  ): Promise<ApiResponse<{ enquiry: IEnquiry; activity?: any }>> {
    return api.patch<
      { enquiry: IEnquiry; activity?: any },
      { cancellationReason: string }
    >(`/enquiries/${enquiryId}/meeting/cancel`, { cancellationReason });
  }

  /**
   * REQ-31: Cancels an active site visit plan.
   * Path: PATCH /api/v1/enquiries/:id/site-visit/cancel
   */
  async cancelSiteVisitPlan(
    enquiryId: string,
    cancellationReason: string,
  ): Promise<ApiResponse<{ enquiry: IEnquiry; activity?: any }>> {
    return api.patch<
      { enquiry: IEnquiry; activity?: any },
      { cancellationReason: string }
    >(`/enquiries/${enquiryId}/site-visit/cancel`, { cancellationReason });
  }

  /**
   * Updates enquiry status (e.g. ACTIVE -> CLOSED) with mandatory closing reason.
   */
  async changeStatus(
    enquiryId: string,
    input: { status: "ACTIVE" | "CLOSED"; reason?: string },
  ): Promise<ApiResponse<{ enquiry: IEnquiry; statusChanged: boolean }>> {
    return api.patch<
      { enquiry: IEnquiry; statusChanged: boolean },
      { status: "ACTIVE" | "CLOSED"; reason?: string }
    >(`/enquiries/${enquiryId}/status`, input);
  }

  /**
   * Marks an active lead as Rejected / Lost with mandatory predefined reason.
   */
  async rejectLead(
    enquiryId: string,
    input: { reason: string; remarks?: string },
  ): Promise<ApiResponse<{ enquiry: IEnquiry; activity?: any }>> {
    return api.patch<
      { enquiry: IEnquiry; activity?: any },
      { reason: string; remarks?: string }
    >(`/enquiries/${enquiryId}/reject`, input);
  }

  /**
   * REQ-36: Marks an active lead as Deal Lost with dedicated reason and mandatory remarks.
   */
  async markDealLost(
    enquiryId: string,
    input: DealLostInput,
  ): Promise<ApiResponse<{ enquiry: IEnquiry; activity?: any }>> {
    return api.patch<{ enquiry: IEnquiry; activity?: any }, DealLostInput>(
      `/enquiries/${enquiryId}/deal-lost`,
      input,
    );
  }

  /**
   * Records lead qualification scoring dimensions and notes for an enquiry.
   */
  async qualifyLead(
    enquiryId: string,
    input: QualifyLeadInput,
  ): Promise<ApiResponse<{ enquiry: IEnquiry; qualification: any }>> {
    return api.patch<
      { enquiry: IEnquiry; qualification: any },
      QualifyLeadInput
    >(`/enquiries/${enquiryId}/qualification`, input);
  }

  /**
   * Retrieves finalized completed property deals: GET /api/v1/enquiries/completed-deals.
   */
  async getCompletedDeals(params?: {
    page?: number;
    limit?: number;
    search?: string;
  }): Promise<ApiResponse<{ deals: IEnquiry[]; pagination: PaginationMeta }>> {
    const searchParams = new URLSearchParams();
    if (params?.page) searchParams.set("page", params.page.toString());
    if (params?.limit) searchParams.set("limit", params.limit.toString());
    if (params?.search) searchParams.set("search", params.search);

    const query = searchParams.toString() ? `?${searchParams.toString()}` : "";
    return api.get<{ deals: IEnquiry[]; pagination: PaginationMeta }>(
      `/enquiries/completed-deals${query}`,
    );
  }

  /**
   * Adds an immutable remark to an enquiry: POST /api/v1/enquiries/:id/remarks
   * Handles requiresConfirmation (HTTP 400 with contact details detected) while preserving ApiResponse contract.
   */
  async addRemark(
    id: string,
    payload: { remark: string; confirmContactDetails?: boolean },
  ): Promise<
    ApiResponse<{ activity?: any; detectedTypes?: ("MOBILE" | "EMAIL")[] }> & {
      requiresConfirmation?: boolean;
    }
  > {
    const res = await api.post<{
      activity?: any;
      detectedTypes?: ("MOBILE" | "EMAIL")[];
    }>(`/enquiries/${id}/remarks`, payload);

    const detectedTypes = (res.data as any)?.detectedTypes;
    const requiresConfirmation = Boolean(
      (res as any).requiresConfirmation ||
      res.error === "Contact Details Detected" ||
      (res.statusCode === 400 &&
        Array.isArray(detectedTypes) &&
        detectedTypes.length > 0),
    );

    if (requiresConfirmation) {
      return {
        ...res,
        requiresConfirmation: true,
      };
    }

    return res;
  }

  /**
   * Retrieves audit activity timeline for an enquiry.
   */
  async getActivities(
    enquiryId: string,
    params?: { page?: number; limit?: number },
  ): Promise<ApiResponse<{ activities: any[]; pagination?: PaginationMeta }>> {
    const searchParams = new URLSearchParams();
    if (params?.page) searchParams.set("page", params.page.toString());
    if (params?.limit) searchParams.set("limit", params.limit.toString());
    const query = searchParams.toString() ? `?${searchParams.toString()}` : "";
    return api.get<{ activities: any[]; pagination?: PaginationMeta }>(
      `/enquiries/${enquiryId}/activities${query}`,
    );
  }

  /**
   * Assigns or reassigns an enquiry to a sales agent: PATCH /api/v1/enquiries/:id/assign
   */
  async assignLead(
    enquiryId: string,
    assignedTo: string,
    options?: { reason?: string },
  ): Promise<ApiResponse<{ enquiry: IEnquiry }>> {
    return api.patch<
      { enquiry: IEnquiry },
      {
        assignedTo: string;
        assignedToId: string;
        reason?: string;
        reassignmentReason?: string;
      }
    >(`/enquiries/${enquiryId}/assign`, {
      assignedTo,
      assignedToId: assignedTo,
      ...(options?.reason?.trim()
        ? {
            reason: options.reason.trim(),
            reassignmentReason: options.reason.trim(),
          }
        : {}),
    });
  }

  /**
   * Bulk assigns multiple unassigned or active enquiries: POST /api/v1/enquiries/bulk-assign
   */
  async bulkAssignLeads(
    enquiryIds: string[],
    config: { assignedToId?: string; method?: "MANUAL" | "ROUND_ROBIN" },
  ): Promise<
    ApiResponse<{
      assignedCount: number;
      failedCount: number;
      message: string;
      errors?: any[];
    }>
  > {
    const resolvedAgentId = config.assignedToId?.trim() || undefined;
    return api.post<any, any>("/enquiries/bulk-assign", {
      enquiryIds,
      ...(resolvedAgentId
        ? { assignedTo: resolvedAgentId, assignedToId: resolvedAgentId }
        : {}),
      method: config.method || "MANUAL",
    });
  }

  /**
   * Retrieves team performance metrics for Manager / Admin: GET /api/v1/enquiries/team
   */
  async getTeamPerformance(params?: {
    period?: DashboardDatePeriod;
  }): Promise<ApiResponse<{ team: TeamMemberPerformance[] }>> {
    const qs = params?.period
      ? `?period=${encodeURIComponent(params.period)}`
      : "";
    return api.get<{ team: TeamMemberPerformance[] }>(`/enquiries/team${qs}`);
  }

  private buildWorkloadRecordsQuery(params: {
    category: import("../types/enquiry.types").AgentWorkloadCategory;
    agentId?: string;
    search?: string;
    stage?: string;
    stageKey?: string;
    project?: string;
    purpose?: string;
    taskStatus?: string;
    outcome?: string;
    closureType?: string;
    period?: DashboardDatePeriod;
    page?: number;
    limit?: number;
  }): string {
    const searchParams = new URLSearchParams();
    searchParams.set("category", params.category);
    if (params.agentId) searchParams.set("agentId", params.agentId);
    if (params.search && params.search.trim()) {
      searchParams.set("search", params.search.trim());
    }
    if (params.stage) searchParams.set("stage", params.stage);
    if (params.stageKey) searchParams.set("stageKey", params.stageKey);
    if (params.project) searchParams.set("project", params.project);
    if (params.purpose) searchParams.set("purpose", params.purpose);
    if (params.taskStatus) searchParams.set("taskStatus", params.taskStatus);
    if (params.outcome) searchParams.set("outcome", params.outcome);
    if (params.closureType) searchParams.set("closureType", params.closureType);
    if (params.period) searchParams.set("period", params.period);
    if (params.page) searchParams.set("page", String(params.page));
    if (params.limit) searchParams.set("limit", String(params.limit));
    return searchParams.toString();
  }

  /**
   * Retrieves team-wide KPI drilldown records across team members:
   * GET /api/v1/enquiries/team/workload-records
   */
  async getTeamWorkloadRecords(params: {
    category: import("../types/enquiry.types").AgentWorkloadCategory;
    agentId?: string;
    search?: string;
    stage?: string;
    stageKey?: string;
    project?: string;
    purpose?: string;
    taskStatus?: string;
    outcome?: string;
    closureType?: string;
    period?: DashboardDatePeriod;
    page?: number;
    limit?: number;
  }): Promise<
    ApiResponse<import("../types/enquiry.types").AgentWorkloadRecordsData>
  > {
    const qs = this.buildWorkloadRecordsQuery(params);
    return api.get<import("../types/enquiry.types").AgentWorkloadRecordsData>(
      `/enquiries/team/workload-records?${qs}`,
    );
  }

  /**
   * Retrieves agent-filtered workload drilldown records for Sales Team Workload Snapshot & Sales Team Performance:
   * GET /api/v1/enquiries/team/:agentId/workload-records
   */
  async getTeamMemberWorkloadRecords(
    agentId: string,
    params: {
      category: import("../types/enquiry.types").AgentWorkloadCategory;
      search?: string;
      stage?: string;
      stageKey?: string;
      project?: string;
      purpose?: string;
      taskStatus?: string;
      outcome?: string;
      closureType?: string;
      period?: DashboardDatePeriod;
      page?: number;
      limit?: number;
    },
  ): Promise<
    ApiResponse<import("../types/enquiry.types").AgentWorkloadRecordsData>
  > {
    const qs = this.buildWorkloadRecordsQuery(params);
    return api.get<import("../types/enquiry.types").AgentWorkloadRecordsData>(
      `/enquiries/team/${encodeURIComponent(agentId)}/workload-records?${qs}`,
    );
  }

  /**
   * Retrieves team roster and eligible sales agents for Manager / Admin: GET /api/v1/enquiries/team/roster
   */
  async getTeamRoster(): Promise<
    ApiResponse<{
      agents: EligibleAgentSummary[];
      teamLeaders?: EligibleAgentSummary[];
    }>
  > {
    return api.get<{
      agents: EligibleAgentSummary[];
      teamLeaders?: EligibleAgentSummary[];
    }>("/enquiries/team/roster", { cacheTtlMs: 30_000 });
  }

  /**
   * Assigns an available sales agent to the authenticated Manager's team: POST /api/v1/enquiries/team/assign
   * Optionally assigns initial leads in the same onboarding request.
   */
  async assignAgentToTeam(
    agentId: string,
    initialLeadIds?: string[],
    supervisorId?: string,
  ): Promise<
    ApiResponse<{
      agent: EligibleAgentSummary;
      assignedLeadsCount?: number;
      failedLeadsCount?: number;
    }>
  > {
    return api.post<
      {
        agent: EligibleAgentSummary;
        assignedLeadsCount?: number;
        failedLeadsCount?: number;
      },
      { agentId: string; initialLeadIds?: string[]; supervisorId?: string }
    >("/enquiries/team/assign", {
      agentId,
      ...(initialLeadIds && initialLeadIds.length > 0
        ? { initialLeadIds }
        : {}),
      ...(supervisorId ? { supervisorId } : {}),
    });
  }

  /**
   * Activates or deactivates team membership for an agent: PATCH /api/v1/enquiries/team/members/:agentId/status
   */
  async updateTeamMemberStatus(
    agentId: string,
    isTeamActive: boolean,
  ): Promise<ApiResponse<{ agent: EligibleAgentSummary }>> {
    return api.patch<
      { agent: EligibleAgentSummary },
      { isTeamActive: boolean }
    >(`/enquiries/team/members/${agentId}/status`, { isTeamActive });
  }

  /**
   * Safely removes a Sales Agent from the team, preserving account/lead history
   * and reassigning active leads to a selected teammate or Manager pool:
   * POST /api/v1/enquiries/team/members/:agentId/remove
   */
  async removeTeamMember(
    agentId: string,
    payload?: { reassignToAgentId?: string | null; reason?: string },
  ): Promise<
    ApiResponse<import("../types/enquiry.types").RemoveTeamMemberResponse>
  > {
    return api.post<
      import("../types/enquiry.types").RemoveTeamMemberResponse,
      { reassignToAgentId?: string | null; reason?: string }
    >(
      `/enquiries/team/members/${encodeURIComponent(agentId)}/remove`,
      payload || {},
    );
  }

  /**
   * Deletes an enquiry. Restricted to ADMIN role. Finalized deals cannot be deleted.
   */
  async deleteEnquiry(enquiryId: string): Promise<ApiResponse<void>> {
    return api.delete<void>(`/enquiries/${enquiryId}`);
  }

  /**
   * Retrieves role-scoped duplicate records.
   */
  async getDuplicateRecords(params?: {
    page?: number;
    limit?: number;
    search?: string;
    matchReason?: string;
    includeBulk?: boolean;
    source?: string;
    category?: string;
  }): Promise<ApiResponse<GetDuplicateRecordsResult>> {
    const searchParams = new URLSearchParams();
    if (params?.page) searchParams.set("page", params.page.toString());
    if (params?.limit) searchParams.set("limit", params.limit.toString());
    if (params?.search) searchParams.set("search", params.search);
    if (params?.matchReason && params.matchReason !== "ALL")
      searchParams.set("matchReason", params.matchReason);
    if (params?.includeBulk !== undefined)
      searchParams.set("includeBulk", params.includeBulk.toString());
    if (params?.source) searchParams.set("source", params.source);
    if (params?.category) searchParams.set("category", params.category);

    return api.get<GetDuplicateRecordsResult>(
      `/enquiries/duplicates?${searchParams.toString()}`,
    );
  }

  /**
   * Read-only duplicate pre-check for blur / debounced validation in enquiry forms.
   */
  async checkDuplicates(
    input: { mobile?: string; email?: string },
    options?: { signal?: AbortSignal },
  ): Promise<ApiResponse<CreateEnquiryData>> {
    return api.post<CreateEnquiryData, { mobile?: string; email?: string }>(
      "/enquiries/duplicates/check",
      input,
      options,
    );
  }

  /**
   * Explicitly confirms adding an eligible inactive / DNC lead attempt to Duplicate Data.
   */
  async confirmAddToDuplicateData(
    input: CreateEnquiryInput,
  ): Promise<ApiResponse<CreateEnquiryData>> {
    const res = await api.post<CreateEnquiryData, CreateEnquiryInput>(
      "/enquiries/duplicates/confirm",
      {
        ...input,
        confirmAddToDuplicateData: true,
      },
    );
    if (res.success && typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("nueways:duplicate-updated", {
          detail: {
            duplicateId: res.data?.duplicateId,
            pendingCount: res.data?.pendingCount,
          },
        }),
      );
      window.dispatchEvent(new CustomEvent("crm:notification-refresh"));
    }
    return res;
  }

  async reopenDuplicateAsNewLead(input: {
    duplicateId: string;
    assignedToId?: string | null;
  }): Promise<
    ApiResponse<{
      id: string;
      status: "ACTIVE";
      enquiry?: IEnquiry;
      duplicateId?: string;
      previousEnquiryId?: string;
      isReEnquiry?: boolean;
      authorizedDestination?: string;
      existingLeadId?: string;
      reopenedEnquiryId?: string;
      responseCode?: string;
      leadSummary?: CreateEnquiryData["leadSummary"];
    }>
  > {
    const res = await api.post<
      {
        id: string;
        status: "ACTIVE";
        enquiry?: IEnquiry;
        duplicateId?: string;
        previousEnquiryId?: string;
        isReEnquiry?: boolean;
        authorizedDestination?: string;
        existingLeadId?: string;
        reopenedEnquiryId?: string;
        responseCode?: string;
        leadSummary?: CreateEnquiryData["leadSummary"];
      },
      { duplicateId: string; assignedToId?: string | null }
    >("/enquiries/duplicates/reopen", input);

    if (res.success && typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("nueways:duplicate-reopened", {
          detail: {
            duplicateId: input.duplicateId,
            leadId: res.data?.id,
          },
        }),
      );
      window.dispatchEvent(
        new CustomEvent("nueways:duplicate-updated", {
          detail: { duplicateId: input.duplicateId },
        }),
      );
      window.dispatchEvent(new CustomEvent("crm:notification-refresh"));
    }

    return res;
  }
  /**
   * Retrieves quick total duplicate count scoped by role.
   */
  async getDuplicateCount(params?: {
    includeBulk?: boolean;
    source?: string;
    category?: string;
  }): Promise<number> {
    try {
      const searchParams = new URLSearchParams();
      if (params?.includeBulk !== undefined)
        searchParams.set("includeBulk", params.includeBulk.toString());
      if (params?.source) searchParams.set("source", params.source);
      if (params?.category) searchParams.set("category", params.category);
      const queryStr = searchParams.toString()
        ? `?${searchParams.toString()}`
        : "";
      const res = await api.get<{ totalCount: number }>(
        `/enquiries/duplicates/count${queryStr}`,
      );
      if (res.success) {
        if (res.data && typeof res.data.totalCount === "number") {
          return res.data.totalCount;
        }
        if (res.data && typeof (res.data as any).count === "number") {
          return (res.data as any).count;
        }
        if (typeof (res as any).count === "number") {
          return (res as any).count;
        }
      }
      return 0;
    } catch {
      return 0;
    }
  }

  /**
   * REQ-38: Enables Do Not Contact restriction for a lead and its normalized mobile.
   * Path: PATCH /api/v1/enquiries/:id/do-not-contact/enable
   */
  async enableDoNotContact(
    enquiryId: string,
    input: EnableDoNotContactInput,
  ): Promise<
    ApiResponse<{
      enquiry: IEnquiry;
      dncRecord?: DncDetails;
      cancelledTasksCount?: number;
      affectedEnquiriesCount?: number;
    }>
  > {
    return api.patch<
      {
        enquiry: IEnquiry;
        dncRecord?: DncDetails;
        cancelledTasksCount?: number;
        affectedEnquiriesCount?: number;
      },
      EnableDoNotContactInput
    >(`/enquiries/${enquiryId}/do-not-contact/enable`, input);
  }

  /**
   * REQ-38: Revokes Do Not Contact restriction (MANAGER & ADMIN only).
   * Path: PATCH /api/v1/enquiries/:id/do-not-contact/revoke
   */
  async revokeDoNotContact(
    enquiryId: string,
    input: RevokeDoNotContactInput,
  ): Promise<
    ApiResponse<{
      enquiry: IEnquiry;
      dncRecord?: DncDetails;
      affectedEnquiriesCount?: number;
    }>
  > {
    return api.patch<
      {
        enquiry: IEnquiry;
        dncRecord?: DncDetails;
        affectedEnquiriesCount?: number;
      },
      RevokeDoNotContactInput
    >(`/enquiries/${enquiryId}/do-not-contact/revoke`, input);
  }

  /**
   * REQ-38: Retrieves Do Not Contact status and history for an enquiry.
   * Path: GET /api/v1/enquiries/:id/do-not-contact
   */
  async getDoNotContactStatus(enquiryId: string): Promise<
    ApiResponse<{
      isDoNotContact: boolean;
      normalizedMobile: string;
      details?: DncDetails | null;
    }>
  > {
    return api.get<{
      isDoNotContact: boolean;
      normalizedMobile: string;
      details?: DncDetails | null;
    }>(`/enquiries/${enquiryId}/do-not-contact`);
  }

  /**
   * 1-Click Quick Interaction & Call Attempt Logging:
   * Path: POST /api/v1/enquiries/:id/quick-activity
   */
  async logQuickActivity(
    enquiryId: string,
    input: import("../types/enquiry.types.js").QuickActivityPayload,
  ): Promise<
    ApiResponse<{
      enquiry: IEnquiry;
      activity?: any;
      followUp?: any;
      futureFollowUp?: any;
    }>
  > {
    const res = await api.post<
      {
        enquiry: IEnquiry;
        activity?: any;
        followUp?: any;
        futureFollowUp?: any;
      },
      import("../types/enquiry.types.js").QuickActivityPayload
    >(`/enquiries/${enquiryId}/quick-activity`, input);
    if (res.success && typeof window !== "undefined") {
      try {
        window.localStorage?.setItem(
          "nueways:followup-qualification-sync",
          JSON.stringify({ enquiryId, ts: Date.now() }),
        );
      } catch {
        // Ignore storage errors
      }
      window.dispatchEvent(
        new CustomEvent("nueways:followup-updated", { detail: { enquiryId } }),
      );
    }
    return res;
  }

  /**
   * Team Work & Call Accountability Report:
   * Path: GET /api/v1/enquiries/team-activity-report
   */
  async getTeamActivityReport(params?: {
    period?: import("../types/enquiry.types.js").ReportPeriod;
    startDate?: string;
    endDate?: string;
    employeeId?: string;
    managerId?: string;
  }): Promise<
    ApiResponse<import("../types/enquiry.types.js").TeamActivityReportData>
  > {
    const q = new URLSearchParams();
    if (params?.period) q.append("period", params.period);
    if (params?.startDate) q.append("startDate", params.startDate);
    if (params?.endDate) q.append("endDate", params.endDate);
    if (params?.employeeId) q.append("employeeId", params.employeeId);
    if (params?.managerId) q.append("managerId", params.managerId);
    const qs = q.toString();
    return api.get<import("../types/enquiry.types.js").TeamActivityReportData>(
      `/enquiries/team-activity-report${qs ? `?${qs}` : ""}`,
    );
  }

  /**
   * Cross-Lead Chronological Activity Feed:
   * Path: GET /api/v1/enquiries/activity-feed
   */
  async getActivityFeed(params?: {
    period?: import("../types/enquiry.types.js").ReportPeriod;
    startDate?: string;
    endDate?: string;
    employeeId?: string;
    managerId?: string;
    outcome?: string;
    activityType?: string;
    enquiryId?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<
    ApiResponse<import("../types/enquiry.types.js").ActivityFeedData>
  > {
    const q = new URLSearchParams();
    if (params?.period) q.append("period", params.period);
    if (params?.startDate) q.append("startDate", params.startDate);
    if (params?.endDate) q.append("endDate", params.endDate);
    if (params?.employeeId) q.append("employeeId", params.employeeId);
    if (params?.managerId) q.append("managerId", params.managerId);
    if (params?.outcome) q.append("outcome", params.outcome);
    if (params?.activityType) q.append("activityType", params.activityType);
    if (params?.enquiryId) q.append("enquiryId", params.enquiryId);
    if (params?.search) q.append("search", params.search);
    if (params?.page) q.append("page", String(params.page));
    if (params?.limit) q.append("limit", String(params.limit));
    const qs = q.toString();
    return api.get<import("../types/enquiry.types.js").ActivityFeedData>(
      `/enquiries/activity-feed${qs ? `?${qs}` : ""}`,
    );
  }

  /**
   * Explicit Daily Work Report Submission (Sales -> Manager + Admin, Manager -> Admin):
   * Path: POST /api/v1/enquiries/work-report/submit
   */
  async submitWorkReport(
    input: import("../types/enquiry.types.js").SubmitWorkReportPayload,
  ): Promise<ApiResponse<{ activity?: any }>> {
    return api.post<
      { activity?: any },
      import("../types/enquiry.types.js").SubmitWorkReportPayload
    >("/enquiries/work-report/submit", input);
  }

  /**
   * Explicitly authorized Admin-only audited milestone correction:
   * Path: PATCH /api/v1/enquiries/:id/journey-progress/correct
   */
  async correctJourneyProgress(
    enquiryId: string,
    input: {
      targetMilestoneKey:
        | import("../types/enquiry.types.js").JourneyMilestoneKey
        | null;
      reason: string;
    },
  ): Promise<ApiResponse<{ enquiry?: IEnquiry; activity?: any }>> {
    return api.patch<
      { enquiry?: IEnquiry; activity?: any },
      {
        targetMilestoneKey:
          | import("../types/enquiry.types.js").JourneyMilestoneKey
          | null;
        reason: string;
      }
    >(`/enquiries/${enquiryId}/journey-progress/correct`, input);
  }

  private buildPendingOverdueQueryString(params?: {
    stageKey?: import("../types/enquiry.types.js").ManagerPendingStageKey;
    agentId?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): string {
    const q = new URLSearchParams();
    if (params?.stageKey) q.append("stageKey", params.stageKey);
    if (params?.agentId) q.append("agentId", params.agentId);
    if (params?.search) q.append("search", params.search);
    if (params?.page) q.append("page", String(params.page));
    if (params?.limit) q.append("limit", String(params.limit));
    return q.toString();
  }

  /**
   * Manager & Admin Dedicated Pending Follow-ups API:
   * Overdue incomplete leads (oldest missed first) + 6-stage Sales Agent breakdown.
   * Path: GET /api/v1/enquiries/follow-ups/manager-pending
   */
  async getManagerPendingFollowUps(params?: {
    stageKey?: import("../types/enquiry.types.js").ManagerPendingStageKey;
    agentId?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<
    ApiResponse<import("../types/enquiry.types.js").ManagerPendingFollowUpsData>
  > {
    const qs = this.buildPendingOverdueQueryString(params);
    return api.get<
      import("../types/enquiry.types.js").ManagerPendingFollowUpsData
    >(`/enquiries/follow-ups/manager-pending${qs ? `?${qs}` : ""}`);
  }

  /**
   * Shared Role-Scoped Pending Follow-ups API (SALES own, MANAGER team, ADMIN org-wide):
   * Path: GET /api/v1/enquiries/follow-ups/pending-overdue
   */
  async getPendingOverdueFollowUps(params?: {
    stageKey?: import("../types/enquiry.types.js").ManagerPendingStageKey;
    agentId?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<
    ApiResponse<import("../types/enquiry.types.js").ManagerPendingFollowUpsData>
  > {
    const qs = this.buildPendingOverdueQueryString(params);
    return api.get<
      import("../types/enquiry.types.js").ManagerPendingFollowUpsData
    >(`/enquiries/follow-ups/pending-overdue${qs ? `?${qs}` : ""}`);
  }

  /**
   * Role-scoped Lead Qualification overview integrated with permanent Customer Journey Progress:
   * Path: GET /api/v1/enquiries/qualification/journey-overview
   */
  async getLeadQualificationOverview(params?: {
    category?: import("../types/enquiry.types.js").MatrixQualificationCategory;
    priority?: "HOT" | "POSSIBLE";
    journeyProgress?: number;
    matrixProgress?: number;
    search?: string;
    page?: number;
    limit?: number;
    period?: DashboardDatePeriod;
    newLeadsPeriod?: DashboardDatePeriod;
  }): Promise<
    ApiResponse<
      import("../types/enquiry.types.js").LeadQualificationOverviewData
    >
  > {
    const q = new URLSearchParams();
    if (params?.category) q.append("category", params.category);
    if (params?.priority) q.append("priority", params.priority);
    if (typeof params?.journeyProgress === "number") {
      q.append("journeyProgress", String(params.journeyProgress));
    }
    if (typeof params?.matrixProgress === "number") {
      q.append("matrixProgress", String(params.matrixProgress));
    }
    if (params?.search) q.append("search", params.search);
    if (params?.page) q.append("page", String(params.page));
    if (params?.limit) q.append("limit", String(params.limit));
    if (params?.period) q.append("period", params.period);
    if (params?.newLeadsPeriod) q.append("newLeadsPeriod", params.newLeadsPeriod);
    const qs = q.toString();
    return api.get<
      import("../types/enquiry.types.js").LeadQualificationOverviewData
    >(`/enquiries/qualification/journey-overview${qs ? `?${qs}` : ""}`);
  }

  /**
   * Exports ALL authorized CRM leads across every status as a styled Excel (.xlsx) workbook.
   * Authorization, masking, and full dataset retrieval are strictly enforced server-side.
   * Path: GET /api/v1/enquiries/export/all
   */
  async exportAllLeadsExcel(): Promise<{ exportedCount: number; filename: string }> {
    const response = await api.authorizedFetch("/enquiries/export/all");

    if (!response.ok) {
      let msg = "Failed to export leads to Excel. Please try again.";
      try {
        const errBody = await response.json();
        if (errBody?.message) {
          msg = errBody.message;
        }
      } catch {
        if (response.status === 403) {
          msg = "You are not authorized to export leads.";
        } else if (response.status === 401) {
          msg = "Your session has expired. Please sign in again.";
        }
      }
      throw new Error(msg);
    }

    const blob = await response.blob();
    if (!blob || blob.size === 0) {
      throw new Error("Received an empty Excel file from the server.");
    }

    const headerCount = Number(response.headers.get("X-Export-Count"));
    const exportedCount =
      Number.isFinite(headerCount) && headerCount >= 0 ? headerCount : 0;

    const disposition = response.headers.get("Content-Disposition") || "";
    const filenameMatch = /filename="?([^";]+)"?/i.exec(disposition);
    const headerFilename = response.headers.get("X-Export-Filename") || "";
    const now = new Date();
    const istParts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).formatToParts(now);
    const dd = istParts.find((p) => p.type === "day")?.value || "01";
    const mm = istParts.find((p) => p.type === "month")?.value || "01";
    const yyyy = istParts.find((p) => p.type === "year")?.value || String(now.getFullYear());
    const filename =
      (filenameMatch?.[1] || headerFilename || "").trim() ||
      `Neuways_All_Leads_${dd}-${mm}-${yyyy}.xlsx`;

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    return { exportedCount, filename };
  }

  /**
   * ADMIN-only export for Unassigned Leads (All, Manual, Automation, Filtered, or Selected).
   * Uses POST /api/v1/enquiries/export/unassigned so large cross-page selections are safe.
   */
  async exportUnassignedLeadsExcel(payload: {
    scope: "ALL" | "MANUAL" | "AUTOMATION" | "FILTERED" | "SELECTED";
    selectedIds?: string[];
    filters?: {
      origin?: "MANUAL" | "AUTOMATION";
      search?: string;
      unassignedReason?: string;
      sortBy?: "createdAt" | "updatedAt";
      sortOrder?: "asc" | "desc";
      dateField?: "createdAt" | "updatedAt";
      startDate?: string;
      endDate?: string;
      automationCategory?: string;
      automationLocation?: string;
      automationProvider?: string;
      automationSearchEngine?: string;
      automationVerificationStatus?: string;
      fetchedDateFrom?: string;
      fetchedDateTo?: string;
      importedDateFrom?: string;
      importedDateTo?: string;
    };
  }): Promise<{
    empty: boolean;
    exportedCount: number;
    manualCount: number;
    automationCount: number;
    filename: string;
    message?: string;
  }> {
    const response = await api.authorizedFetch("/enquiries/export/unassigned", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const contentType = (response.headers.get("Content-Type") || "").toLowerCase();

    if (!response.ok) {
      let msg = "Failed to export unassigned leads to Excel. Please try again.";
      try {
        const errBody = await response.json();
        if (errBody?.message) msg = errBody.message;
      } catch {
        if (response.status === 403) msg = "Only Administrators can export unassigned leads.";
        else if (response.status === 401) msg = "Your session has expired. Please sign in again.";
      }
      throw new Error(msg);
    }

    if (contentType.includes("application/json")) {
      const json = (await response.json()) as {
        empty?: boolean;
        exportedCount?: number;
        message?: string;
      };
      if (json.empty || json.exportedCount === 0) {
        return {
          empty: true,
          exportedCount: 0,
          manualCount: 0,
          automationCount: 0,
          filename: "",
          message: json.message || "There are no unassigned leads available for export.",
        };
      }
      throw new Error(json.message || "Unexpected response while exporting unassigned leads.");
    }

    const blob = await response.blob();
    if (!blob || blob.size === 0) {
      throw new Error("Received an empty Excel file from the server.");
    }

    const exportedCount = Number(response.headers.get("X-Export-Count")) || 0;
    const manualCount = Number(response.headers.get("X-Export-Manual-Count")) || 0;
    const automationCount = Number(response.headers.get("X-Export-Automation-Count")) || 0;
    const disposition = response.headers.get("Content-Disposition") || "";
    const filenameMatch = /filename="?([^";]+)"?/i.exec(disposition);
    const headerFilename = response.headers.get("X-Export-Filename") || "";
    const filename =
      (filenameMatch?.[1] || headerFilename || "").trim() ||
      `Neuways_${payload.scope === "ALL" ? "All" : payload.scope}_Unassigned_Leads.xlsx`;

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    return {
      empty: false,
      exportedCount,
      manualCount,
      automationCount,
      filename,
    };
  }
}

export const enquiryService = new EnquiryService();
