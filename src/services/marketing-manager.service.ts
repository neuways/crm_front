import { api } from './api.js';
import { ApiResponse } from '../types/enquiry.types.js';

export type MmLeadPool = 'MANUAL' | 'BULK_UPLOADED';
export type MmDatePreset = 'all' | 'today' | 'yesterday' | 'week' | 'month' | 'custom';
export type SalesHierarchyRole = 'MANAGER' | 'TEAM_LEADER' | 'SALES';

export const MM_OUTCOME_COLUMNS = [
  { key: 'NO_ANSWER', label: 'No Answer', tone: 'text-slate-700 bg-slate-50 border-slate-200' },
  { key: 'SWITCHED_OFF', label: 'Switched Off / Not Reachable', tone: 'text-slate-700 bg-slate-50 border-slate-200' },
  { key: 'CALL_BACK_REQUESTED', label: 'Call Back Requested', tone: 'text-amber-700 bg-amber-50 border-amber-200' },
  { key: 'CONNECTED', label: 'Connected & Discussed', tone: 'text-blue-700 bg-blue-50 border-blue-200' },
  { key: 'DETAILS_SHARED', label: 'Details Shared', tone: 'text-indigo-700 bg-indigo-50 border-indigo-200' },
  { key: 'MEETING_SCHEDULED', label: 'Meeting Planned', tone: 'text-violet-700 bg-violet-50 border-violet-200' },
  { key: 'SITE_VISIT_PLANNED', label: 'Site Visit Planned', tone: 'text-purple-700 bg-purple-50 border-purple-200' },
  { key: 'MEETING_DONE', label: 'Meeting Done', tone: 'text-cyan-700 bg-cyan-50 border-cyan-200' },
  { key: 'SITE_VISIT_COMPLETED', label: 'Site Visit Done', tone: 'text-teal-700 bg-teal-50 border-teal-200' },
  { key: 'NOT_INTERESTED', label: 'Not Interested', tone: 'text-orange-700 bg-orange-50 border-orange-200' },
  { key: 'JUNK', label: 'Junk', tone: 'text-rose-700 bg-rose-50 border-rose-200' },
  { key: 'DEAL_LOST', label: 'Deal Lost', tone: 'text-red-700 bg-red-50 border-red-200' },
  { key: 'NEGOTIATION', label: 'Negotiation', tone: 'text-sky-700 bg-sky-50 border-sky-200' },
  { key: 'DEAL_DONE', label: 'Deal Done', tone: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
  { key: 'BOOKED_OUTER_SIDE', label: 'Booked in Outer Side', tone: 'text-fuchsia-700 bg-fuchsia-50 border-fuchsia-200' },
] as const;

export const MM_CURRENT_STAGE_COLUMNS = [
  { key: 'CURRENT_MEETING_SCHEDULED', field: 'meetingScheduled', label: 'Meeting Appts (Live)', tone: 'text-violet-700 bg-violet-50 border-violet-200' },
  { key: 'CURRENT_SITE_VISIT_PLANNED', field: 'siteVisitPlanned', label: 'Site Visit Appts (Live)', tone: 'text-purple-700 bg-purple-50 border-purple-200' },
  { key: 'CURRENT_CONNECTED', field: 'connected', label: 'Connected & Discussed', tone: 'text-blue-700 bg-blue-50 border-blue-200' },
  { key: 'CURRENT_DETAILS_SHARED', field: 'detailsShared', label: 'Details Shared', tone: 'text-indigo-700 bg-indigo-50 border-indigo-200' },
  { key: 'CURRENT_MEETING_PLAN', field: 'meetingPlan', label: 'Meeting Planned', tone: 'text-violet-700 bg-violet-50 border-violet-200' },
  { key: 'CURRENT_SITE_VISIT_PLAN', field: 'siteVisitPlan', label: 'Site Visit Planned', tone: 'text-purple-700 bg-purple-50 border-purple-200' },
  { key: 'CURRENT_MEETING_DONE', field: 'meetingDone', label: 'Meeting Done', tone: 'text-cyan-700 bg-cyan-50 border-cyan-200' },
  { key: 'CURRENT_SITE_VISIT_COMPLETED', field: 'siteVisitCompleted', label: 'Site Visit Done', tone: 'text-teal-700 bg-teal-50 border-teal-200' },
  { key: 'CURRENT_NEGOTIATION', field: 'negotiation', label: 'Negotiation', tone: 'text-sky-700 bg-sky-50 border-sky-200' },
  { key: 'CURRENT_DEAL_DONE', field: 'dealDone', label: 'Deal Done', tone: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
  { key: 'CURRENT_REJECTED', field: 'rejected', label: 'Rejected (All)', tone: 'text-red-700 bg-red-50 border-red-200' },
  { key: 'CURRENT_JUNK', field: 'junk', label: 'Junk', tone: 'text-red-700 bg-red-50 border-red-200' },
  { key: 'CURRENT_NOT_INTERESTED', field: 'notInterested', label: 'Not Interested', tone: 'text-red-700 bg-red-50 border-red-200' },
  { key: 'CURRENT_DEAL_LOST', field: 'dealLost', label: 'Deal Lost', tone: 'text-red-700 bg-red-50 border-red-200' },
  { key: 'CURRENT_BOOKED_OTHER', field: 'bookedOther', label: 'Booked Other', tone: 'text-red-700 bg-red-50 border-red-200' },
  { key: 'CURRENT_BOOKED_BY_SOMEONE', field: 'bookedBySomeone', label: 'Booked by Someone', tone: 'text-red-700 bg-red-50 border-red-200' },
  { key: 'CURRENT_DNC', field: 'dnc', label: 'Do Not Contact', tone: 'text-slate-700 bg-slate-100 border-slate-300' },
] as const;

export const MM_UNIFIED_PIPELINE_COLUMNS = [
  { key: 'CURRENT_CONNECTED', field: 'connected', label: 'Connected & Discussed', tone: 'text-blue-800 bg-blue-50 border-blue-200' },
  { key: 'CURRENT_DETAILS_SHARED', field: 'detailsShared', label: 'Details Shared', tone: 'text-indigo-800 bg-indigo-50 border-indigo-200' },
  { key: 'CURRENT_MEETING_PLAN', field: 'meetingPlan', label: 'Meeting Planned', tone: 'text-violet-800 bg-violet-50 border-violet-200' },
  { key: 'CURRENT_SITE_VISIT_PLAN', field: 'siteVisitPlan', label: 'Site Visit Planned', tone: 'text-teal-800 bg-teal-50 border-teal-200' },
  { key: 'CURRENT_MEETING_DONE', field: 'meetingDone', label: 'Meeting Done', tone: 'text-violet-900 bg-violet-100/70 border-violet-200' },
  { key: 'CURRENT_SITE_VISIT_COMPLETED', field: 'siteVisitCompleted', label: 'Site Visit Done', tone: 'text-teal-900 bg-teal-100/70 border-teal-200' },
  { key: 'CURRENT_NEGOTIATION', field: 'negotiation', label: 'Negotiation', tone: 'text-orange-800 bg-orange-50 border-orange-200' },
  { key: 'CURRENT_DEAL_DONE', field: 'dealDone', label: 'Deal Done', tone: 'text-emerald-800 bg-emerald-50 border-emerald-200' },
] as const;

export const MM_UNIFIED_REJECTION_COLUMNS = [
  { key: 'CURRENT_NOT_INTERESTED', field: 'notInterested', label: 'Not Interested', tone: 'text-red-800 bg-red-50 border-red-200' },
  { key: 'CURRENT_DEAL_LOST', field: 'dealLost', label: 'Deal Lost', tone: 'text-red-800 bg-red-50 border-red-200' },
  { key: 'CURRENT_JUNK', field: 'junk', label: 'Junk', tone: 'text-red-800 bg-red-50 border-red-200' },
  { key: 'CURRENT_BOOKED_OTHER', field: 'bookedOther', label: 'Booked Other', tone: 'text-red-800 bg-red-50 border-red-200' },
  { key: 'CURRENT_BOOKED_BY_SOMEONE', field: 'bookedBySomeone', label: 'Booked by Someone', tone: 'text-red-800 bg-red-50 border-red-200' },
] as const;

export interface MmRowReconciliation {
  olderUntouchedNewLeads: number;
  legacyRejected: number;
  dnc: number;
  unexplainedDifference: number;
}

export type MmCurrentStageKey = (typeof MM_CURRENT_STAGE_COLUMNS)[number]['key'];
export type MmCurrentStageField = (typeof MM_CURRENT_STAGE_COLUMNS)[number]['field'];
export type MmCurrentStageCounts = Record<MmCurrentStageField, number>;

export type MmOutcomeKey = (typeof MM_OUTCOME_COLUMNS)[number]['key'];

export interface MmHierarchyOption {
  id: string;
  name: string;
  role: SalesHierarchyRole;
  managerId: string | null;
  teamLeaderId: string | null;
  isActive: boolean;
}

export interface MmHierarchyOptionsResponse {
  managers: MmHierarchyOption[];
  teamLeaders: MmHierarchyOption[];
  salesAgents: MmHierarchyOption[];
}

export interface MmDashboardSummary {
  totalAssignedLeads: number;
  availableUnassignedLeads: number;
  manualUnassignedLeads: number;
  bulkUploadedUnassignedLeads: number;
  totalPendingFollowUps: number;
  todaysFollowUps: number;
  futureFollowUps: number;
  completedFollowUps: number;
  currentMeetingScheduled: number;
  currentSiteVisitPlanned: number;
  totalDealDone: number;
  totalRejectedLeads: number;
  totalDealLost: number;
  period: {
    preset: MmDatePreset;
    timeZone: string;
    startDateKey: string;
    endDateKey: string;
  };
}

export interface MmMetricsCounts {
  totalAssignedLeads: number;
  newLeads: number;
  pendingFollowUps: number;
  todaysFollowUps: number;
  futureFollowUps: number;
  completedFollowUps: number;
  currentStages?: MmCurrentStageCounts;
  outcomes: Record<MmOutcomeKey, number>;
  reconciliation?: MmRowReconciliation;
}

export interface MmEmployeeRow extends MmMetricsCounts {
  srNo: number;
  employeeId: string;
  name: string;
  role: SalesHierarchyRole;
  managerId: string | null;
  teamLeaderId: string | null;
  rowType: 'EMPLOYEE' | 'TEAM_TOTAL';
  depth: number;
  parentId: string | null;
  hasChildren: boolean;
}

export interface MmTeamPerformanceResponse {
  period: {
    preset: MmDatePreset;
    timeZone: string;
    startDateKey: string;
    endDateKey: string;
  };
  columns: {
    outcomes: Array<{ key: MmOutcomeKey; label: string }>;
  };
  rows: MmEmployeeRow[];
  grandTotal: MmMetricsCounts;
}

export interface MmStageDrilldownRow {
  srNo: number;
  id: string;
  leadId: string;
  customerName: string;
  mobile: string;
  email: string;
  currentStage: string;
  currentStageLabel?: string;
  isRejected?: boolean;
  rejectionReasonCode?: string | null;
  statusLabel?: string;
  leadStatus: string;
  assignedDate: string | null;
  followUpDateTime: string | null;
  lastFollowUpOutcome?: string | null;
  lastFollowUpAt?: string | null;
  interactionOutcome: string | null;
  interactionAt: string | null;
}

export interface MmStageDrilldownResponse {
  employee: { id: string; name: string; role: SalesHierarchyRole };
  metric: string;
  metricLabel: string;
  isOutcomeDrilldown: boolean;
  period: {
    preset: MmDatePreset;
    timeZone: string;
    startDateKey: string;
    endDateKey: string;
  };
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  rows: MmStageDrilldownRow[];
}

export interface MmUnassignedLeadRow {
  id: string;
  leadId: string;
  customerName: string;
  mobile: string;
  email: string;
  leadSource: string;
  pool: MmLeadPool;
  createdDate: string | null;
  assignmentStatus: 'UNASSIGNED';
}

export interface MmUnassignedLeadsResponse {
  pool: MmLeadPool;
  counts: {
    manual: number;
    bulkUploaded: number;
    totalAvailable: number;
  };
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  rows: MmUnassignedLeadRow[];
}

export interface MmSanitizedImport {
  importId: string;
  status: string;
  originalFilename?: string;
  fileSize?: number;
  totalRows: number;
  processedRows: number;
  importedCount: number;
  duplicateCount: number;
  invalidCount: number;
  failedCount: number;
  missingPropertyRows?: number;
  detectedHeaders?: string[];
  suggestedMapping?: Record<string, string>;
  currentBatch?: number;
  totalBatches?: number;
  startedAt?: string | null;
  completedAt?: string | null;
  createdAt?: string | null;
  errorMessage?: string | null;
  rowErrors: Array<{
    rowNumber: number;
    category: string;
    field: string | null;
    reason: string;
  }>;
  sampleValidatedRows?: Array<{
    rowNumber: number;
    customerName: string;
    mobile: string;
    email: string;
    status: string;
    reason?: string;
  }>;
}

const buildQuery = (params: Record<string, string | number | undefined | null>): string => {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      sp.set(k, String(v).trim());
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
};

export type MmDashboardMetric =
  | 'NEW_LEADS'
  | 'TODAYS_LEADS'
  | 'PENDING_LEADS'
  | 'FUTURE_LEADS'
  | 'QUALIFICATION';

export type MmQualCategory = 'HOT' | 'WARM' | 'COLD' | 'COMPLETED';

export interface MmStageTile {
  key: string;
  label: string;
  count: number;
}

export interface MmDashboardSectionsResponse {
  period: {
    preset: MmDatePreset;
    timeZone: string;
    startDateKey: string;
    endDateKey: string;
    todayKey: string;
  };
  newLeadsTotal: number;
  pending: {
    total: number;
    stages: MmStageTile[];
  };
  today: {
    total: number;
    timeZone: string;
    stages: MmStageTile[];
  };
  future: {
    total: number;
    stages: MmStageTile[];
  };
  qualification: {
    totalHot: number;
    totalWarm: number;
    totalCold: number;
    totalCompletedDeals: number;
    matrix: {
      HOT: Record<number, number>;
      WARM: Record<number, number>;
      COLD: Record<number, number>;
      COMPLETED: Record<number, number>;
    };
  };
}

export interface MmDashboardNewLeadRow {
  srNo: number;
  id: string;
  leadId: string;
  customerName: string;
  mobile: string;
  email: string;
  assignedToName: string | null;
  assignedToRole: SalesHierarchyRole | null;
  teamLeaderName: string | null;
  managerName: string | null;
  source: string;
  assignmentStatus: 'ASSIGNED' | 'UNASSIGNED';
  canAssign: boolean;
  pool: MmLeadPool | null;
  status: string;
  createdAt: string | null;
}

export interface MmNewLeadsSummaryRow {
  srNo: number;
  employeeId: string;
  employeeName: string;
  employeeRole: SalesHierarchyRole | 'UNASSIGNED';
  reportingManager: string | null;
  reportingTeamLeader: string | null;
  newLeadsCount: number;
  isUnassigned: boolean;
}

export interface MmNewLeadsSummaryResponse {
  period: {
    preset: MmDatePreset;
    timeZone: string;
    startDateKey: string;
    endDateKey: string;
    todayKey: string;
  };
  total: number;
  rows: MmNewLeadsSummaryRow[];
}

export interface MmTodaysFollowUpsSummaryRow {
  srNo: number;
  employeeId: string;
  employeeName: string;
  employeeRole: SalesHierarchyRole;
  reportingManager: string | null;
  reportingTeamLeader: string | null;
  todaysFollowUpsCount: number;
}

export interface MmTodaysFollowUpsSummaryResponse {
  todayKey: string;
  timeZone: string;
  total: number;
  rows: MmTodaysFollowUpsSummaryRow[];
}

export interface MmTodaysFollowUpDetailRow {
  srNo: number;
  id: string;
  leadId: string;
  customerName: string;
  assignedEmployee: string;
  assignedEmployeeRole: SalesHierarchyRole;
  mobile: string;
  email: string;
  leadSource: string;
  currentStage: string;
  currentStageLabel: string;
  previousOutcome: string | null;
  previousOutcomeLabel: string;
  stageKey: string;
  stageLabel: string;
  scheduledDate: string | null;
  scheduledTime: string | null;
}

export interface MmWorkloadStageChip {
  key: string;
  label: string;
  count: number;
  isOutsideActiveFollowUps?: boolean;
}

export interface MmTodaysFollowUpsResponse {
  employee: { id: string; name: string; role: SalesHierarchyRole } | null;
  todayKey: string;
  timeZone: string;
  employeeTotal: number;
  activeStageTotal?: number;
  dealDoneCount?: number;
  stages: MmWorkloadStageChip[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  rows: MmTodaysFollowUpDetailRow[];
}

export type MmWorkloadCategory = 'NEW' | 'PENDING' | 'TODAY' | 'FUTURE';

export interface MmCombinedWorkloadSummaryRow {
  srNo: number;
  employeeId: string;
  employeeName: string;
  employeeRole: SalesHierarchyRole | 'UNASSIGNED';
  reportingManager: string | null;
  reportingTeamLeader: string | null;
  newLeadsCount: number;
  pendingCount: number;
  todayCount: number;
  futureCount: number;
  isUnassigned: boolean;
}

export interface MmCombinedWorkloadSummaryResponse {
  period: {
    preset: MmDatePreset;
    timeZone: string;
    startDateKey: string;
    endDateKey: string;
    todayKey: string;
  };
  evaluatedAt: string;
  nextTransitionAt: string;
  totals: {
    newLeads: number;
    pending: number;
    today: number;
    future: number;
  };
  rows: MmCombinedWorkloadSummaryRow[];
}

export interface MmWorkloadDetailRow {
  srNo: number;
  id: string;
  leadId: string;
  customerName: string;
  assignedEmployee: string;
  assignedEmployeeRole: SalesHierarchyRole | 'UNASSIGNED';
  mobile: string;
  email: string;
  leadSource: string;
  currentStage: string;
  currentStageLabel: string;
  previousOutcome: string | null;
  previousOutcomeLabel: string;
  stageKey: string;
  stageLabel: string;
  scheduledDate: string | null;
  scheduledTime: string | null;
  overdueDurationLabel: string | null;
  createdAt: string | null;
}

export interface MmWorkloadDetailsResponse {
  employee: {
    id: string;
    name: string;
    role: SalesHierarchyRole | 'UNASSIGNED';
  } | null;
  type: MmWorkloadCategory;
  todayKey: string;
  timeZone: string;
  evaluatedAt: string;
  nextTransitionAt: string;
  counts: {
    newLeads: number;
    pending: number;
    today: number;
    future: number;
  };
  activeStageTotal?: number;
  dealDoneCount?: number;
  stages: MmWorkloadStageChip[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  rows: MmWorkloadDetailRow[];
}

export interface MmDashboardNewLeadsResponse {
  employeeId: string | null;
  employeeName: string | null;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  rows: MmDashboardNewLeadRow[];
}

export interface MmEmployeeBreakdownRow {
  srNo: number;
  employeeId: string;
  employeeName: string;
  employeeRole: SalesHierarchyRole | 'UNASSIGNED';
  reportingManager: string | null;
  reportingTeamLeader: string | null;
  matchingCount: number;
  isUnassigned: boolean;
}

export interface MmDashboardBreakdownResponse {
  metric: MmDashboardMetric;
  metricLabel: string;
  filterLabel: string;
  total: number;
  rows: MmEmployeeBreakdownRow[];
}

export const MM_DASHBOARD_STAGE_ROWS = [
  { key: 'NEW_NO_INTERACTION', label: 'New / No Interaction', tone: 'text-blue-700 bg-blue-50 border-blue-200' },
  ...MM_OUTCOME_COLUMNS,
] as const;

export interface MmDashboardMatrixRow {
  stageKey: string;
  stageLabel: string;
  newLeads: number;
  todaysLeads: number;
  pendingLeads: number;
  futureLeads: number;
}

export interface MmDashboardOverviewResponse {
  period: {
    preset: MmDatePreset;
    timeZone: string;
    startDateKey: string;
    endDateKey: string;
    todayKey: string;
  };
  semantics: {
    newLeads: string;
    todaysLeads: string;
    pendingLeads: string;
    futureLeads: string;
  };
  rows: MmDashboardMatrixRow[];
  totals: {
    newLeads: number;
    todaysLeads: number;
    pendingLeads: number;
    futureLeads: number;
  };
}

export interface MmDashboardLeadRow {
  srNo: number;
  id: string;
  leadId: string;
  customerName: string;
  mobile: string;
  email: string;
  assignedEmployee: string;
  employeeRole: SalesHierarchyRole | 'UNASSIGNED';
  performedByName: string | null;
  interactionOutcome: string;
  interactionOutcomeLabel: string;
  currentStage: string;
  currentStageLabel: string;
  qualCategory?: MmQualCategory;
  qualPct?: number;
  leadStatus: string;
  assignedDate: string | null;
  followUpDateTime: string | null;
}

export interface MmDashboardLeadsResponse {
  metric: MmDashboardMetric;
  metricLabel: string;
  outcome: string;
  outcomeLabel: string;
  employeeName: string | null;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  rows: MmDashboardLeadRow[];
}

export const marketingManagerService = {
  getPropertyOptions(): Promise<ApiResponse<{ properties: Array<{ id: string; propertyName: string }> }>> {
    return api.get('/marketing-manager/property-options');
  },

  getDashboardOverview(params: {
    period: MmDatePreset;
    dateFrom?: string;
    dateTo?: string;
    managerId?: string;
    teamLeaderId?: string;
    assignedTo?: string;
  }): Promise<ApiResponse<MmDashboardOverviewResponse>> {
    return api.get<MmDashboardOverviewResponse>(
      `/marketing-manager/dashboard/overview${buildQuery(params)}`
    );
  },

  getDashboardSections(params: {
    period: MmDatePreset;
    dateFrom?: string;
    dateTo?: string;
    managerId?: string;
    teamLeaderId?: string;
    assignedTo?: string;
  }): Promise<ApiResponse<MmDashboardSectionsResponse>> {
    return api.get<MmDashboardSectionsResponse>(
      `/marketing-manager/dashboard/sections${buildQuery(params)}`
    );
  },

  getDashboardNewLeadsSummary(params: {
    period: MmDatePreset;
    dateFrom?: string;
    dateTo?: string;
    managerId?: string;
    teamLeaderId?: string;
    assignedTo?: string;
  }): Promise<ApiResponse<MmNewLeadsSummaryResponse>> {
    return api.get<MmNewLeadsSummaryResponse>(
      `/marketing-manager/dashboard/new-leads/summary${buildQuery(params)}`
    );
  },

  getDashboardNewLeads(params: {
    period: MmDatePreset;
    dateFrom?: string;
    dateTo?: string;
    managerId?: string;
    teamLeaderId?: string;
    assignedTo?: string;
    employeeId?: string;
    search?: string;
    source?: string;
    outcome?: string;
    status?: string;
    page: number;
    limit: number;
  }): Promise<ApiResponse<MmDashboardNewLeadsResponse>> {
    return api.get<MmDashboardNewLeadsResponse>(
      `/marketing-manager/dashboard/new-leads${buildQuery(params)}`
    );
  },

  getDashboardTodaysFollowUpsSummary(params: {
    managerId?: string;
    teamLeaderId?: string;
    assignedTo?: string;
  }): Promise<ApiResponse<MmTodaysFollowUpsSummaryResponse>> {
    return api.get<MmTodaysFollowUpsSummaryResponse>(
      `/marketing-manager/dashboard/todays-follow-ups/summary${buildQuery(params)}`
    );
  },

  getDashboardTodaysFollowUps(params: {
    managerId?: string;
    teamLeaderId?: string;
    assignedTo?: string;
    employeeId?: string;
    stage?: string;
    search?: string;
    page: number;
    limit: number;
  }): Promise<ApiResponse<MmTodaysFollowUpsResponse>> {
    return api.get<MmTodaysFollowUpsResponse>(
      `/marketing-manager/dashboard/todays-follow-ups${buildQuery(params)}`
    );
  },

  getDashboardWorkloadSummary(params: {
    period: MmDatePreset;
    dateFrom?: string;
    dateTo?: string;
    managerId?: string;
    teamLeaderId?: string;
    assignedTo?: string;
  }): Promise<ApiResponse<MmCombinedWorkloadSummaryResponse>> {
    return api.get<MmCombinedWorkloadSummaryResponse>(
      `/marketing-manager/dashboard/workload/summary${buildQuery(params)}`
    );
  },

  getDashboardWorkloadDetails(params: {
    period: MmDatePreset;
    dateFrom?: string;
    dateTo?: string;
    managerId?: string;
    teamLeaderId?: string;
    assignedTo?: string;
    employeeId?: string;
    type?: MmWorkloadCategory;
    stage?: string;
    search?: string;
    page: number;
    limit: number;
  }): Promise<ApiResponse<MmWorkloadDetailsResponse>> {
    return api.get<MmWorkloadDetailsResponse>(
      `/marketing-manager/dashboard/workload${buildQuery(params)}`
    );
  },

  getDashboardBreakdown(params: {
    metric: MmDashboardMetric;
    outcome?: string;
    qualCategory?: string;
    qualPct?: string | number;
    period?: MmDatePreset;
    dateFrom?: string;
    dateTo?: string;
    managerId?: string;
    teamLeaderId?: string;
    assignedTo?: string;
  }): Promise<ApiResponse<MmDashboardBreakdownResponse>> {
    return api.get<MmDashboardBreakdownResponse>(
      `/marketing-manager/dashboard/breakdown${buildQuery(params)}`
    );
  },

  getDashboardLeads(params: {
    metric: MmDashboardMetric;
    outcome?: string;
    qualCategory?: string;
    qualPct?: string | number;
    employeeId?: string;
    period?: MmDatePreset;
    dateFrom?: string;
    dateTo?: string;
    managerId?: string;
    teamLeaderId?: string;
    assignedTo?: string;
    page: number;
    limit: number;
  }): Promise<ApiResponse<MmDashboardLeadsResponse>> {
    return api.get<MmDashboardLeadsResponse>(
      `/marketing-manager/dashboard/leads${buildQuery(params)}`
    );
  },

  getHierarchyOptions(): Promise<ApiResponse<MmHierarchyOptionsResponse>> {
    return api.get<MmHierarchyOptionsResponse>('/marketing-manager/hierarchy-options');
  },

  getDashboard(params: {
    period: MmDatePreset;
    startDate?: string;
    endDate?: string;
    managerId?: string;
    teamLeaderId?: string;
    salesAgentId?: string;
  }): Promise<ApiResponse<MmDashboardSummary>> {
    return api.get<MmDashboardSummary>(`/marketing-manager/dashboard${buildQuery(params)}`);
  },

  getTeamPerformance(params: {
    period: MmDatePreset;
    startDate?: string;
    endDate?: string;
    managerId?: string;
    teamLeaderId?: string;
    salesAgentId?: string;
    search?: string;
  }): Promise<ApiResponse<MmTeamPerformanceResponse>> {
    return api.get<MmTeamPerformanceResponse>(
      `/marketing-manager/team-performance${buildQuery(params)}`
    );
  },

  getStageDetails(params: {
    employeeId: string;
    metric: string;
    period: MmDatePreset;
    startDate?: string;
    endDate?: string;
    managerId?: string;
    teamLeaderId?: string;
    salesAgentId?: string;
    search?: string;
    page: number;
    limit: number;
  }): Promise<ApiResponse<MmStageDrilldownResponse>> {
    return api.get<MmStageDrilldownResponse>(
      `/marketing-manager/team-performance/stage${buildQuery(params)}`
    );
  },

  async exportTeamPerformanceExcel(params: {
    period: MmDatePreset;
    startDate?: string;
    endDate?: string;
    managerId?: string;
    teamLeaderId?: string;
    salesAgentId?: string;
    search?: string;
  }): Promise<{ filename: string; rowCount: number }> {
    const response = await api.authorizedFetch(
      `/marketing-manager/team-performance/export${buildQuery(params)}`,
      { method: 'GET' }
    );
    if (!response.ok) {
      let message = 'Failed to export team performance summary.';
      try {
        const err = (await response.json()) as { message?: string };
        if (err?.message) message = err.message;
      } catch {
        // Ignore parse error
      }
      throw new Error(message);
    }
    const rowCount = Number(response.headers.get('X-Export-Count') || '0');
    const filename =
      response.headers.get('X-Export-Filename') || 'neuways-team-performance-summary.xlsx';
    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
    return { filename, rowCount };
  },

  createLead(payload: {
    name: string;
    mobile: string;
    email?: string;
    projectName?: string;
    unitType?: string;
    preferredLocation?: string;
    requirement?: string;
    budgetMin?: number;
    budgetMax?: number;
    remark?: string;
    description?: string;
    source?: string;
    preferredContactMethod?: 'CALL' | 'WHATSAPP' | 'EMAIL';
    preferredContactTiming?: string;
    assignmentMethod?: 'ROUND_ROBIN' | 'MANUAL';
    assignedToId?: string | null;
  }): Promise<ApiResponse<any>> {
    return api.post('/marketing-manager/leads', payload);
  },

  listUnassignedLeads(params: {
    pool: MmLeadPool;
    customerName?: string;
    leadId?: string;
    leadSource?: string;
    startDate?: string;
    endDate?: string;
    page: number;
    limit: number;
  }): Promise<ApiResponse<MmUnassignedLeadsResponse>> {
    return api.get<MmUnassignedLeadsResponse>(
      `/marketing-manager/unassigned-leads${buildQuery(params)}`
    );
  },

  assignSingle(payload: {
    leadId: string;
    recipientId: string;
    idempotencyKey?: string;
  }): Promise<ApiResponse<{ assigned: boolean; leadId: string; message: string }>> {
    return api.post('/marketing-manager/assignments/single', payload);
  },

  assignSelected(payload: {
    leadIds: string[];
    recipientId: string;
    pool: MmLeadPool;
    idempotencyKey?: string;
  }): Promise<
    ApiResponse<{
      requestedCount: number;
      assignedCount: number;
      skippedCount: number;
      failedCount: number;
      recipientName: string;
    }>
  > {
    return api.post('/marketing-manager/assignments/selected', payload);
  },

  assignByQuantity(payload: {
    pool: MmLeadPool;
    allocations: Array<{ recipientId: string; quantity: number }>;
    idempotencyKey?: string;
  }): Promise<
    ApiResponse<{
      pool: MmLeadPool;
      totalRequested: number;
      assignedCount: number;
      skippedCount: number;
      failedCount: number;
      remainingAvailable: number;
      allocations: Array<{
        recipientId: string;
        recipientName: string;
        requested: number;
        assigned: number;
        skipped: number;
      }>;
    }>
  > {
    return api.post('/marketing-manager/assignments/quantity', payload);
  },

  uploadBulkFile(file: File): Promise<ApiResponse<any>> {
    const fd = new FormData();
    fd.append('file', file);
    return api.postFormData('/marketing-manager/bulk-import/upload', fd);
  },

  previewBulkImport(importId: string, columnMapping: Record<string, string>): Promise<ApiResponse<any>> {
    return api.post('/marketing-manager/bulk-import/preview', { importId, columnMapping });
  },

  confirmBulkImport(importId: string, columnMapping: Record<string, string>): Promise<ApiResponse<any>> {
    return api.post('/marketing-manager/bulk-import/confirm', { importId, columnMapping });
  },

  getBulkImportStatus(importId: string): Promise<ApiResponse<any>> {
    return api.get(`/marketing-manager/bulk-import/status/${encodeURIComponent(importId)}`);
  },

  cancelBulkImport(importId: string): Promise<ApiResponse<{ importId: string; status: string }>> {
    return api.post(`/marketing-manager/bulk-import/cancel/${encodeURIComponent(importId)}`, {});
  },

  listBulkImportHistory(): Promise<ApiResponse<any[]>> {
    return api.get('/marketing-manager/bulk-import/history');
  },
};
