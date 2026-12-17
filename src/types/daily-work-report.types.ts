import type { UserRole } from './auth.types.js';

export type DailyWorkReportStatus = 'PENDING' | 'DRAFT' | 'SUBMITTED';

export type DailyWorkReportPreset =
  | 'today'
  | 'yesterday'
  | 'week'
  | 'last_week'
  | 'month'
  | 'last_month'
  | 'custom';

export type DrilldownMetricKey =
  | 'freshLeads'
  | 'siteVisitsDone'
  | 'meetingsDone'
  | 'closuresDone';

export interface DailyReportRevisionEntry {
  updatedAt: string;
  updatedBy: string;
  updatedByName: string;
  action: 'DRAFT_SAVED' | 'SUBMITTED' | 'UPDATED' | 'METRICS_REFRESHED' | 'FINALIZED';
  previousValues?: Record<string, unknown>;
  newValues?: Record<string, unknown>;
}

export interface DailyWorkReportView {
  id: string | null;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  employeeRole: UserRole;
  reportingManagerId: string | null;
  reportingManagerName: string | null;
  reportingTeamLeaderId: string | null;
  reportingTeamLeaderName: string | null;
  reportDate: string;
  status: DailyWorkReportStatus;
  totalCallsDone: number | null;
  callsConnected: number | null;
  connectionRate: number;
  freshLeads: number;
  siteVisitsDone: number;
  meetingsDone: number;
  closuresDone: number;
  remarks: string;
  submittedAt: string | null;
  lastUpdatedAt: string | null;
  metricsUpdatedAt: string | null;
  finalizedAt: string | null;
  isEditable: boolean;
  metricsUnavailable: boolean;
  metricsErrorMessage?: string;
  revisionHistory: DailyReportRevisionEntry[];
}

export interface TeamReportSummary {
  totalEmployees: number;
  totalReportSlots: number;
  isMultiDayRange: boolean;
  reportsSubmitted: number;
  reportsDraft: number;
  reportsPending: number;
  totalCalls: number;
  callsConnected: number;
  freshLeads: number;
  siteVisitsDone: number;
  meetingsDone: number;
  closuresDone: number;
  overallConnectionRate: number;
}

export interface TeamReportsListResponse {
  summary: TeamReportSummary;
  reports: DailyWorkReportView[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  dateRange: {
    preset: string;
    startDate: string;
    endDate: string;
    todayDate: string;
  };
  filterOptions: {
    roles: UserRole[];
    managers: Array<{ id: string; name: string }>;
    teamLeaders: Array<{ id: string; name: string; managerId: string | null }>;
  };
  metricsUnavailable: boolean;
  metricsErrorMessage?: string;
}

export interface ReportHistoryTotals {
  daysCount: number;
  submittedCount: number;
  totalCalls: number;
  callsConnected: number;
  connectionRate: number;
  freshLeads: number;
  siteVisitsDone: number;
  meetingsDone: number;
  closuresDone: number;
}

export interface MyReportHistoryResponse {
  reports: DailyWorkReportView[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  dateRange: {
    preset: string;
    startDate: string;
    endDate: string;
    todayDate: string;
  };
  filteredTotals: ReportHistoryTotals;
  weeklyTotals: ReportHistoryTotals;
  monthlyTotals: ReportHistoryTotals;
}

export interface EmployeeReportDetailsResponse {
  report: DailyWorkReportView;
  recentHistory: DailyWorkReportView[];
}

export interface DrilldownRecordItem {
  id: string;
  metric: DrilldownMetricKey;
  enquiryId: string | null;
  customerName: string;
  mobile: string | null;
  projectName: string | null;
  source: string | null;
  currentStage: string | null;
  leadStatus: string | null;
  timestamp: string;
  summary: string;
  dealValue?: number | null;
  isReEnquiry?: boolean;
  canViewWorkflow: boolean;
  isAccessRestricted: boolean;
}

export interface EmployeeDrilldownResponse {
  metric: DrilldownMetricKey;
  reportDate: string;
  records: DrilldownRecordItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface WriteDailyReportPayload {
  date?: string;
  totalCallsDone?: number | null;
  callsConnected?: number | null;
  remarks?: string;
}

export interface TeamReportsQuery {
  preset?: DailyWorkReportPreset;
  startDate?: string;
  endDate?: string;
  search?: string;
  role?: string;
  managerId?: string;
  teamLeaderId?: string;
  status?: string;
  employeeId?: string;
  page?: number;
  limit?: number;
}
