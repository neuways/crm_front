export type PerformancePeriodPreset =
  | 'today'
  | 'yesterday'
  | 'week'
  | 'last_week'
  | 'month'
  | 'last_month'
  | 'custom'
  | 'all'
  | '7d';

export type PerformanceUserRole = 'ADMIN' | 'MANAGER' | 'TEAM_LEADER' | 'SALES';
export type PerformanceViewMode = 'personal' | 'team';

export interface PerformancePeriodMetadata {
  preset: PerformancePeriodPreset;
  label: string;
  timeZone: string;
  startDateKey?: string;
  endDateKey?: string;
  rangeStart?: string;
  rangeEnd?: string;
}

export interface AssignmentBreakdownRow {
  key: string;
  assignedById: string | null;
  assignedByName: string;
  assignedByRole: string;
  assignmentSource: string;
  leadCount: number;
  percentage: number;
  metricType: 'ASSIGNMENT_SOURCE';
  filterValue: string;
}

export interface LeadAttributionMetrics {
  totalLeadsCreatedByEmployee: number;
  totalCurrentlyAssignedLeads: number;
  leadsCreatedAndAssignedToSelf: number;
  leadsAssignedByAdmin: number;
  leadsAssignedByManager: number;
  leadsAssignedByTeamLeader: number;
  leadsAssignedByOtherUsers: number;
  leadsAssignedAutomatically: number;
  leadsReceivedThroughReassignment: number;
  leadsTransferredToOtherEmployees: number;
  currentlyActiveLeads: number;
  closedLeads: number;
  historicalAssignmentEvents: number;
  unknownLegacyAssignmentSources: number;
  periodAssignedLeadsReceived: number;
}

export interface LeadPerformanceSummary {
  totalHandledInPeriod: number;
  currentlyActiveLeads: number;
  closedLeads: number;
  dealDone: number;
  dealLost: number;
  conversionRate: number;
  conversionNumerator: number;
  conversionDenominator: number;
  conversionFormula: string;
  conversionDenominatorLabel: string;
  lastActivityAt: string | null;
}

export interface FollowUpAndActivityMetrics {
  totalFollowUpActivities: number;
  uniqueLeadsFollowedUp: number;
  leadsUpdated: number;
  totalUpdateActivities: number;
  newLeadsNotContacted: number;
  pendingFollowUps: number;
  overdueFollowUps: number;
  todaysFollowUps: number;
  futureFollowUps: number;
  completedFollowUps: number;
  rescheduledFollowUps: number;
  connectedCalls: number;
  noAnswer: number;
  switchedOff: number;
  callbackRequested: number;
  detailsShared: number;
  whatsappActivities: number;
  emailActivities: number;
  meetingScheduled: number;
  meetingCompleted: number;
  siteVisitPlanned: number;
  siteVisitCompleted: number;
  negotiation: number;
  dealDone: number;
  dealLost: number;
  notInterested: number;
  junkLeads: number;
  rejectedLeads: number;
  bookedOutside: number;
  doNotContact: number;
  otherOutcomes: number;
}

export interface StageBreakdownMetrics {
  currentInventoryTotal: number;
  currentStages: {
    newLead: number;
    connected: number;
    detailsShared: number;
    meetingPlan: number;
    meetingDone: number;
    siteVisitPlan: number;
    siteVisitCompleted: number;
    negotiation: number;
    dealDone: number;
    dealLost: number;
    notInterested: number;
    junk: number;
    rejected: number;
    bookedOutside: number;
    bookedBySomeone?: number;
    dnc: number;
    otherOutcomes: number;
  };
  historicalMilestones: {
    connected: number;
    detailsShared: number;
    meetingScheduled: number;
    meetingDone: number;
    siteVisitPlanned: number;
    siteVisitCompleted: number;
    negotiation: number;
    dealDone: number;
  };
}

export interface TeamPerformanceEmployeeRow {
  employeeId: string;
  employeeCode: string;
  name: string;
  email: string;
  role: PerformanceUserRole;
  isActive: boolean;
  reportingManagerId: string | null;
  reportingManagerName: string | null;
  reportingTeamLeaderId: string | null;
  reportingTeamLeaderName: string | null;
  totalCurrentlyAssignedLeads: number;
  selfCreatedLeads: number;
  newLeads: number;
  followUpLeads: number;
  updatedLeads: number;
  pendingFollowUps: number;
  todaysFollowUps?: number;
  futureFollowUps?: number;
  connected?: number;
  detailsShared?: number;
  meetingPlanned?: number;
  siteVisitPlanned?: number;
  meetingDone?: number;
  siteVisitDone?: number;
  dealDoneCurrent?: number;
  rejected?: number;
  dncCount?: number;
  otherExcludedCount?: number;
  rejectedBreakdown?: {
    junk: number;
    notInterested: number;
    dealLost: number;
    bookedOther: number;
    bookedBySomeone: number;
    legacyRejected: number;
  };
  meetingScheduled: number;
  siteVisitScheduled: number;
  negotiation: number;
  dealDone: number;
  dealLost: number;
  conversionRate: number;
  conversionNumerator: number;
  conversionDenominator: number;
  lastActivityAt: string | null;
}

export interface EmployeeSnapshot {
  scopeMemberCount: number;
  assignmentBreakdown: AssignmentBreakdownRow[];
  attributionMetrics: LeadAttributionMetrics;
  performanceSummary: LeadPerformanceSummary;
  followUpAndActivity: FollowUpAndActivityMetrics;
  stageBreakdown: StageBreakdownMetrics;
}

export interface TeamPerformanceListResponse {
  period: PerformancePeriodMetadata;
  formula: {
    formula: string;
    numeratorLabel: string;
    denominatorLabel: string;
  };
  employees: TeamPerformanceEmployeeRow[];
  summary: {
    totalEmployees: number;
    totalCurrentlyAssignedLeads: number;
    totalSelfCreatedLeads: number;
    totalUpdatedLeads: number;
    totalPendingFollowUps: number;
    totalDealDone: number;
    totalDealLost: number;
    overallConversionRate: number;
  };
  filterOptions: {
    roles: PerformanceUserRole[];
    employees: Array<{
      id: string;
      name: string;
      role: PerformanceUserRole;
      managerId: string | null;
    }>;
  };
  pagination: {
    total: number;
    totalRecords?: number;
    page: number;
    currentPage?: number;
    limit: number;
    totalPages: number;
  };
}

export interface EmployeeDetailsResponse {
  period: PerformancePeriodMetadata;
  viewMode: PerformanceViewMode;
  canToggleTeamView: boolean;
  employee: {
    id: string;
    employeeCode: string;
    name: string;
    email: string;
    phone: string | null;
    role: PerformanceUserRole;
    isActive: boolean;
    isTeamActive: boolean;
    createdAt: string | null;
    reportingManager: { id: string; name: string; role: PerformanceUserRole } | null;
    reportingTeamLeader: { id: string; name: string; role: PerformanceUserRole } | null;
    directSubordinateCount: number;
    totalSubordinateCount: number;
  };
  personal: EmployeeSnapshot;
  team: (EmployeeSnapshot & {
    subordinates: TeamPerformanceEmployeeRow[];
  }) | null;
}

export interface DrilldownLeadRow {
  leadId: string;
  customerName: string;
  mobile: string | null;
  projectName: string | null;
  leadSource: string | null;
  createdById: string | null;
  createdByName: string;
  assignedById: string | null;
  assignedByName: string;
  assignedByRole: string;
  assignmentSource: string;
  assignedToId: string | null;
  assignedToName: string;
  assignmentDate: string | null;
  currentStage: string;
  currentStageLabel?: string;
  parentCategory?: 'PIPELINE' | 'WON' | 'REJECTED' | 'DNC';
  isRejected?: boolean;
  rejectionReasonCode?: string | null;
  statusLabel?: string;
  leadStatus: string;
  lastFollowUpAt: string | null;
  lastFollowUpOutcome: string | null;
  lastUpdatedByName: string | null;
  nextFollowUpDate: string | null;
  nextFollowUpTime: string | null;
  dealCompletionAt?: string | null;
  dealCompletionDate?: string | null;
  dealCompletionTime?: string | null;
  dealSubmittedAt?: string | null;
  latestRemark: string | null;
  canViewWorkflow: boolean;
  isAccessRestricted: boolean;
  matchedActivityCount?: number;
  matchedActivities?: Array<{
    activityId: string;
    type: string;
    outcome: string | null;
    purpose: string | null;
    note: string;
    performedByName: string;
    createdAt: string;
  }>;
}

export interface EmployeeDrilldownResponse {
  metricType: string;
  filterValue: string | null;
  viewMode: PerformanceViewMode;
  leads: DrilldownLeadRow[];
  pagination: {
    total: number;
    totalRecords?: number;
    page: number;
    currentPage?: number;
    limit: number;
    totalPages: number;
  };
}

export interface EmployeeTimelineEvent {
  id: string;
  category: 'ASSIGNMENT' | 'ACTIVITY';
  eventType: string;
  leadId: string | null;
  customerName: string;
  projectName: string | null;
  actorName: string;
  actorRole: string;
  targetEmployeeName: string | null;
  previousEmployeeName: string | null;
  assignmentSource: string | null;
  assignmentMethod: string | null;
  outcome: string | null;
  purpose: string | null;
  note: string;
  timestamp: string;
  canViewWorkflow: boolean;
  isAccessRestricted: boolean;
}

export interface EmployeeHistoryResponse {
  events: EmployeeTimelineEvent[];
  pagination: {
    total: number;
    totalRecords?: number;
    page: number;
    currentPage?: number;
    limit: number;
    totalPages: number;
  };
}
