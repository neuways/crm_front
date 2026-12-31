import {
  FollowUpOutcome,
  EnquiryAutomationMetadata,
  LeadOrigin,
  IDealDone,
  IJourneyMilestoneRecord,
  IMeetingPlan,
  INegotiationDetails,
  ISiteVisitPlan,
  PreferredContactMethod,
} from '../../../types/enquiry.types.js';

/**
 * Sales Dashboard Data Contracts
 * Strictly derived from the company-defined sections and Stitch layout.
 */

export type DashboardPeriod = 'all' | 'today' | 'week' | 'month';

export interface DashboardKpiMetric {
  id: string;
  title: string;
  subtitle: string;
  value: number;
  badgeText: string;
  badgeType: 'positive' | 'warning' | 'info' | 'neutral';
  isMockData: boolean;
}

export interface NewLeadItem {
  id: string;
  srNo: string;
  name: string;
  initials: string;
  avatarColor: string;
  mobile: string;
  rawMobile?: string;
  normalizedMobile?: string;
  price: string;
  remark: string;
  enquiryRemark?: string;
  isMockData: boolean;
  createdAt?: string;
  updatedAt?: string;
  assignedTo?: {
    id: string;
    name: string;
    role: string;
    managerName?: string | null;
    managerId?: string | { id?: string; _id?: string; name?: string; role?: string } | null;
  } | null;
  isAssignmentLocked?: boolean;
  reportingHierarchy?: {
    assignedUserRole?: string | null;
    salesAgent: { id: string; name: string; role: string } | null;
    teamLeader: { id: string; name: string; role: string } | null;
    manager: { id: string; name: string; role: string } | null;
  };
  assignedBy?: string | null;
  assignedAt?: string | null;
  createdById?: string | null;
  status?: 'ACTIVE' | 'CLOSED';
  currentStage?: 'FOLLOW_UP' | 'MEETING_PLAN' | 'SITE_VISIT_PLAN' | 'DEAL_DONE' | string;
  currentStageCode?: string;
  currentStageLabel?: string;
  stageParentCategory?: 'PIPELINE' | 'WON' | 'REJECTED' | 'DNC';
  isRejectedStage?: boolean;
  rejectionReasonCode?: string | null;
  stageStatusLabel?: 'Active' | 'Deal Done' | 'Rejected' | 'DNC';
  isUntouchedNewLead?: boolean;
  rejection?: {
    closureType?: string;
    reason?: string;
    remarks?: string;
    previousStage?: string;
    rejectedAt?: string;
  };
  nextFollowUpDate?: string;
  nextFollowUpTime?: string;
  lastFollowUpOutcome?: FollowUpOutcome;
  lastFollowUpAt?: string;
  journeyProgress?: number;
  journeyProgressStage?: string;
  journeyMilestones?: IJourneyMilestoneRecord[];
  negotiation?: INegotiationDetails;
  dealDone?: IDealDone;
  meetingPlan?: IMeetingPlan;
  siteVisitPlan?: ISiteVisitPlan;
  projectName?: string;
  source?: string;
  leadOrigin?: LeadOrigin;
  automationMetadata?: EnquiryAutomationMetadata;
  preferredContactMethod?: PreferredContactMethod;
  isDoNotContact?: boolean;
}

export interface FollowUpStageItem {
  stage: string;
  contacted: number | 'N/A' | string;
  detailShared: number | 'N/A' | string;
  meeting?: number | 'N/A' | string;
  siteVisit?: number | 'N/A' | string;
}

export interface PendingFollowUpData {
  title: string;
  badgeText: string;
  subtitle: string;
  stages: FollowUpStageItem[];
}

export interface FutureFollowUpData {
  title: string;
  badgeText: string;
  subtitle: string;
  stages: FollowUpStageItem[];
}

export interface LeadQualificationMatrix {
  title: string;
  subtitle: string;
  percentages: Array<'0%' | '5%' | '10%' | '20%' | '30%' | '40%' | '50%' | '60%' | '70%' | '80%' | '100%'>;
  hotRow: {
    values: number[];
  };
  warmRow?: {
    values: number[];
  };
  coldRow?: {
    values: number[];
  };
  possRow: {
    values: number[];
  };
  isPopulated?: boolean;
  totalActiveLeads?: number;
  scoredLeadsCount?: number;
  unscoredLeadsCount?: number;
  hotCount?: number;
  warmCount?: number;
  coldCount?: number;
  completedDealsCount?: number;
  possCount?: number;
  scoredPercentage?: number;
  leads?: Array<{
    id: string;
    name: string;
    currentStage: string;
    priority: 'HOT' | 'POSSIBLE';
    readinessScore: number;
    scoreLabel: string;
    calculatedScore: number;
    budgetStatus?: string;
    timeline?: string;
    decisionMaker?: string;
    needClarity?: string;
    notes?: string;
    journeyProgress?: number;
    journeyProgressStage?: string;
  }>;
}
