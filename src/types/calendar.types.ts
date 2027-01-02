import { UserRole } from './auth.types.js';

export type CalendarScope = 'team' | 'my';
export type CalendarStageMode = 'current' | 'historical';
export type CalendarViewMode = 'month' | 'week' | 'day';
export type CalendarDetailTab = 'stages' | 'time' | 'employees' | 'leads' | 'completed';
export type CalendarStatusFilter =
  | 'ALL_RECORDS'
  | 'OUTSTANDING'
  | 'NEW_LEAD'
  | 'PENDING'
  | 'TODAY'
  | 'FUTURE'
  | 'COMPLETED';
export type FollowUpBucket = 'PENDING' | 'TODAY' | 'FUTURE';

export type CalendarStageCode =
  | 'NEW_LEAD'
  | 'CONNECTED'
  | 'DETAILS_SHARED'
  | 'MEETING_PLAN'
  | 'MEETING_DONE'
  | 'SITE_VISIT_PLAN'
  | 'SITE_VISIT_COMPLETED'
  | 'NEGOTIATION'
  | 'DEAL_DONE'
  | 'DEAL_LOST'
  | 'NOT_INTERESTED'
  | 'REJECTED';

export interface CalendarPermissions {
  role: UserRole;
  defaultScope: CalendarScope;
  allowedScopes: CalendarScope[];
  canUseTeamScope: boolean;
  canUseMyScope: boolean;
  canFilterManagers: boolean;
  canFilterTeamLeaders: boolean;
  canFilterSalesAgents: boolean;
  canViewLeadDetails: boolean;
  canEditFollowUp: boolean;
  isContactMasked: boolean;
}

export interface CalendarCounts {
  totalOutstanding: number;
  pending: number;
  today: number;
  future: number;
}

export interface CalendarSummaryTotals extends CalendarCounts {
  newLeads: number;
  newLeadsInPeriod?: number;
  newLeadsEarlier?: number;
  completed: number;
  totalUniqueLeads: number;
  stageOverviewTotal?: number;
  totalActivities: number;
  unresolvedCount: number;
}

export interface CalendarStageSummaryItem {
  stageCode: CalendarStageCode;
  label: string;
  shortLabel: string;
  count: number;
}

export interface CalendarRejectionReasonSummaryItem {
  code: string;
  label: string;
  count: number;
}

export interface CalendarDayBucket extends CalendarCounts {
  dateKey: string;
  newLeads: number;
  completed: number;
  uniqueLeads: number;
  activities: number;
  stages: Record<string, number>;
  sortedStages: Array<{ stageCode: string; label: string; count: number }>;
}

export interface CalendarFilterOption {
  id: string;
  name: string;
  role: UserRole;
  managerId: string | null;
  teamLeaderId: string | null;
  isActive: boolean;
}

export interface CalendarStageOption {
  key: string;
  code: string;
  label: string;
}

export interface CalendarFilterOptions {
  managers: CalendarFilterOption[];
  teamLeaders: CalendarFilterOption[];
  salesAgents: CalendarFilterOption[];
  currentStages: CalendarStageOption[];
}

export interface CalendarRangeMeta {
  startDate: string;
  endDate: string;
  selectedDate?: string;
  todayKey: string;
  timeZone: string;
  evaluatedAt: string;
  nowMinuteOfDay?: number;
  currentTimeLabel?: string;
}

export interface CalendarSummaryResponse {
  scope: CalendarScope;
  stageMode: CalendarStageMode;
  permissions: CalendarPermissions;
  range: CalendarRangeMeta;
  totals: CalendarSummaryTotals;
  stageSummary: CalendarStageSummaryItem[];
  rejectionReasons: CalendarRejectionReasonSummaryItem[];
  days: CalendarDayBucket[];
  filterOptions: CalendarFilterOptions;
}

export interface CalendarStageBreakdownRow {
  stageCode: CalendarStageCode;
  label: string;
  count: number;
  employees: Array<{
    employeeId: string;
    employeeName: string;
    role: UserRole;
    count: number;
  }>;
  rejectionReasons?: CalendarRejectionReasonSummaryItem[];
}

export interface CalendarStagesResponse {
  scope: CalendarScope;
  stageMode: CalendarStageMode;
  permissions: CalendarPermissions;
  range: CalendarRangeMeta;
  totalUniqueLeads: number;
  stages: CalendarStageBreakdownRow[];
}

export interface CalendarLeadRecord {
  enquiryId: string;
  leadId: string;
  taskId: string | null;
  customerName: string;
  mobile: string;
  email: string;
  projectName: string;
  budget: string;
  budgetMin: number | null;
  budgetMax: number | null;
  isNewLead: boolean;
  createdAtDate: string | null;
  createdAtTime: string | null;
  scheduledDate: string;
  scheduledTime: string;
  actualActivityTime: string | null;
  isAnytime: boolean;
  timeSortMinutes: number;
  timeGroupKey: string;
  followUpStatus: FollowUpBucket | 'NEW_LEAD' | 'COMPLETED' | 'HISTORICAL';
  overdueLabel: string | null;
  currentStageKey: string;
  currentStageCode: string;
  currentStageLabel: string;
  historicalStageCode: string | null;
  historicalStageLabel: string | null;
  rejectionReasonCode: string | null;
  latestInteractionCode: string | null;
  latestInteractionLabel: string;
  assignedToId: string;
  assignedToName: string;
  assignedToRole: UserRole | null;
  teamLeaderId: string | null;
  teamLeaderName: string;
  managerId: string | null;
  managerName: string;
  latestRemark: string;
  hasMeeting: boolean;
  meetingDate: string | null;
  meetingTime: string | null;
  hasSiteVisit: boolean;
  siteVisitDate: string | null;
  siteVisitTime: string | null;
  taskPurpose: string | null;
  taskStatus: string | null;
  source: string;
  canViewLeadDetails: boolean;
  canEditFollowUp: boolean;
}

export interface CalendarCompletedRecord {
  taskId: string;
  enquiryId: string;
  customerName: string;
  mobile: string;
  email: string;
  projectName: string;
  purpose: string;
  outcome: string;
  outcomeLabel: string;
  completedDate: string;
  completedTime: string;
  scheduledDate: string | null;
  scheduledTime: string | null;
  performedById: string | null;
  performedByName: string;
  assignedToId: string;
  assignedToName: string;
  teamLeaderName: string;
  managerName: string;
  currentStageLabel: string;
  notes: string;
  canViewLeadDetails: boolean;
}

export interface CalendarTimeGroup {
  timeKey: string;
  label: string;
  isAnytime: boolean;
  sortMinutes: number;
  counts: CalendarCounts;
  leads: CalendarLeadRecord[];
}

export interface CalendarDateScheduleGroup {
  dateKey: string;
  totalCount: number;
  groups: CalendarTimeGroup[];
}

export interface CalendarScheduleResponse {
  scope: CalendarScope;
  stageMode: CalendarStageMode;
  permissions: CalendarPermissions;
  range: CalendarRangeMeta;
  totals: CalendarSummaryTotals;
  groups: CalendarTimeGroup[];
  dateGroups?: CalendarDateScheduleGroup[];
  unscheduledLeads?: CalendarLeadRecord[];
}

export interface CalendarEmployeeBreakdownNode {
  employeeId: string;
  employeeName: string;
  role: UserRole;
  managerId: string | null;
  teamLeaderId: string | null;
  isDirectAgent: boolean;
  isActive: boolean;
  personalCounts: CalendarSummaryTotals;
  teamCounts: CalendarSummaryTotals;
  uniqueEnquiryIdsCount: number;
  hasChildren: boolean;
  children: CalendarEmployeeBreakdownNode[];
}

export interface CalendarEmployeesResponse {
  scope: CalendarScope;
  stageMode: CalendarStageMode;
  permissions: CalendarPermissions;
  range: CalendarRangeMeta;
  totals: CalendarSummaryTotals;
  employees: CalendarEmployeeBreakdownNode[];
}

export interface CalendarLeadsResponse {
  scope: CalendarScope;
  stageMode: CalendarStageMode;
  permissions: CalendarPermissions;
  range: CalendarRangeMeta;
  totals: CalendarSummaryTotals;
  leads: CalendarLeadRecord[];
  enquiryIds: string[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface CalendarCompletedResponse {
  scope: CalendarScope;
  permissions: CalendarPermissions;
  range: CalendarRangeMeta;
  total: number;
  items: CalendarCompletedRecord[];
  taskIds: string[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface CalendarBundleResponse<T = any> {
  tab: CalendarDetailTab;
  summary: CalendarSummaryResponse;
  tabData: T;
}

export interface CalendarQueryParams {
  scope: CalendarScope;
  stageMode?: CalendarStageMode;
  startDate?: string;
  endDate?: string;
  selectedDate?: string;
  managerId?: string;
  teamLeaderId?: string;
  employeeId?: string;
  currentStage?: string;
  rejectionReason?: string;
  status?: CalendarStatusFilter | string;
  search?: string;
  page?: number;
  limit?: number;
  tab?: CalendarDetailTab;
}
