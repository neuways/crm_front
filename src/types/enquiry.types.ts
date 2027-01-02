/**
 * Enquiry and Activity contracts mirroring backend source code:
 * server/src/types/enquiry.types.ts & models
 */

export const DATA_CALLING_LEAD_SOURCE = "DATA_CALLING" as const;
export const SERPAPI_LEAD_SOURCE = "SerpApi" as const;
export const DEFAULT_LEAD_SOURCE = "Website Enquiry" as const;

export const LEAD_SOURCE_OPTIONS = [
  { value: "Website Enquiry", label: "Website Enquiry" },
  { value: "Phone Call", label: "Phone Call / Inbound" },
  { value: "Walk-in", label: "Walk-in Customer" },
  { value: "Referral", label: "Client Referral" },
  { value: "Channel Partner", label: "Channel Partner / Broker" },
  { value: "Digital Campaign", label: "Digital Ad Campaign" },
  { value: "Social Media", label: "Social Media" },
  { value: DATA_CALLING_LEAD_SOURCE, label: "Data Calling" },
  { value: SERPAPI_LEAD_SOURCE, label: "SerpApi" },
] as const;

export const KNOWN_LEAD_SOURCE_VALUES = [
  "Website Enquiry",
  "Phone Call",
  "Walk-in",
  "Referral",
  "Channel Partner",
  "Digital Campaign",
  "Social Media",
  DATA_CALLING_LEAD_SOURCE,
  SERPAPI_LEAD_SOURCE,
] as const;

export type KnownLeadSource = (typeof KNOWN_LEAD_SOURCE_VALUES)[number];
export type LeadSource = KnownLeadSource | (string & {});

export const LEAD_SOURCE_LABELS: Record<KnownLeadSource, string> = {
  "Website Enquiry": "Website Enquiry",
  "Phone Call": "Phone Call / Inbound",
  "Walk-in": "Walk-in Customer",
  Referral: "Client Referral",
  "Channel Partner": "Channel Partner / Broker",
  "Digital Campaign": "Digital Ad Campaign",
  "Social Media": "Social Media",
  DATA_CALLING: "Data Calling",
  SerpApi: "SerpApi",
};

export type LeadOrigin = "MANUAL" | "AUTOMATION";

export interface EnquiryAutomationMetadata {
  provider: string;
  searchEngine: "Google Maps" | "Google Search" | string;
  externalRecordId?: string;
  automationProspectId?: string;
  automationRunId?: string;
  businessName?: string;
  businessLocality?: string;
  requestedLocation?: string;
  googlePlaceId?: string;
  importedAt?: string;
  prospectType?: string;
  leadType?: string;
  sourceSubtype?: string;
  propertyType?: string;
  requirementType?: string;
  originalSourceUrl?: string;
  sourceDomain?: string;
  evidenceExcerpt?: string;
  publishedDate?: string;
  verificationStatus?: string;
  email?: string;
  placeId?: string;
  dataId?: string;
  cid?: string;
  businessCategory?: string;
  businessAddress?: string;
  city?: string;
  state?: string;
  website?: string;
  googleMapsUrl?: string;
  rating?: number;
  reviewCount?: number;
  searchKeyword?: string;
  searchLocation?: string;
  originalPhone?: string;
  fetchedAt?: string;
  runId?: string;
  prospectId?: string;
}

const AUTOMATION_PROVIDER_LABELS: Record<string, string> = {
  serpapi: "SerpApi",
  outscraper: "Outscraper",
  apify: "Apify",
};

export function formatAutomationProviderLabel(provider?: string | null): string {
  if (!provider || typeof provider !== "string") return "Automation";
  const key = provider.trim().toLowerCase();
  if (!key) return "Automation";
  return AUTOMATION_PROVIDER_LABELS[key] || provider.trim();
}

export function isAutomationEnquiry(
  lead?: Partial<IEnquiry> | { leadOrigin?: string; source?: string; automationMetadata?: EnquiryAutomationMetadata } | null,
): boolean {
  if (!lead) return false;
  if (lead.leadOrigin === "AUTOMATION") return true;
  if (lead.automationMetadata?.provider || lead.automationMetadata?.prospectId || lead.automationMetadata?.automationProspectId) {
    return true;
  }
  if (typeof lead.source === "string" && /^(serpapi|outscraper|apify)$/i.test(lead.source.trim())) {
    return true;
  }
  if (
    typeof (lead as Partial<IEnquiry>).unassignedReason === "string" &&
    /^lead automation/i.test((lead as Partial<IEnquiry>).unassignedReason!.trim())
  ) {
    return true;
  }
  return false;
}

export function formatLeadSourceBadgeText(
  lead?: Partial<IEnquiry> | { leadOrigin?: string; source?: string; automationMetadata?: EnquiryAutomationMetadata } | null,
): string {
  if (!lead) return "";
  const meta = lead.automationMetadata;
  if (isAutomationEnquiry(lead)) {
    const providerLabel = meta?.provider
      ? formatAutomationProviderLabel(meta.provider)
      : formatLeadSourceLabel(lead.source) || "Automation";
    const engine = typeof meta?.searchEngine === "string" ? meta.searchEngine.trim() : "";
    return engine ? `${providerLabel} · ${engine}` : providerLabel;
  }
  return lead.source ? formatLeadSourceLabel(lead.source) : "";
}

export function resolveAutomationLocationDisplay(
  meta?: EnquiryAutomationMetadata | null,
): { city: string; locality: string; combined: string } {
  if (!meta) return { city: "", locality: "", combined: "" };
  const city = (meta.city || "").trim();
  let locality = (meta.businessLocality || "").trim();
  if (!locality) {
    const rawLoc = (meta.requestedLocation || meta.searchLocation || "").trim();
    if (rawLoc.includes(",")) {
      locality = rawLoc.split(",")[0].trim();
    } else if (rawLoc && city && rawLoc.toLowerCase() !== city.toLowerCase()) {
      locality = rawLoc;
    }
  }
  if (locality && city && locality.toLowerCase() === city.toLowerCase()) {
    locality = "";
  }
  const combined =
    locality && city ? `${locality}, ${city}` : city || locality || (meta.businessAddress || "").trim();
  return { city, locality, combined };
}

/**
 * Formats stored lead source values (e.g. DATA_CALLING -> "Data Calling")
 * while preserving legacy/custom values unchanged.
 */
export function formatLeadSourceLabel(source?: string | null): string {
  if (typeof source !== "string") return "";
  const trimmed = source.trim();
  if (!trimmed) return "";
  if (trimmed === DATA_CALLING_LEAD_SOURCE) {
    return LEAD_SOURCE_LABELS.DATA_CALLING;
  }
  return LEAD_SOURCE_LABELS[trimmed as KnownLeadSource] || trimmed;
}

export type PreferredContactMethod = "CALL" | "WHATSAPP" | "EMAIL";
export type EnquiryStatus = "ACTIVE" | "CLOSED";
export type WorkflowStage =
  | "FOLLOW_UP"
  | "MEETING_PLAN"
  | "SITE_VISIT_PLAN"
  | "DEAL_DONE";
export type ClosureType =
  | "REJECTED"
  | "DEAL_LOST"
  | "JUNK"
  | "BOOKED_OUTER_SIDE";

export const PREDEFINED_REJECTION_REASONS = [
  "Budget too high",
  "Property not suitable",
  "Location issue",
  "Payment/loan issue",
  "Chose another property/competitor",
  "Not interested",
  "Other",
] as const;

export type RejectionReason = (typeof PREDEFINED_REJECTION_REASONS)[number];

/**
 * REQ-36: Dedicated Predefined Reasons for Lead Rejection
 */
export const REJECTED_REASONS = [
  "Not interested",
  "Location issue",
  "Budget mismatch",
  "Budget too high",
  "Property not suitable",
  "Invalid enquiry",
  "Other",
] as const;

export type RejectedReason = (typeof REJECTED_REASONS)[number];

/**
 * REQ-36: Dedicated Predefined Reasons for Deal Lost
 */
export const DEAL_LOST_REASONS = [
  "Chose another property/competitor",
  "Chose another property / competitor",
  "Payment/loan issue",
  "Payment / loan issue",
  "Pricing issue",
  "Property preference changed",
  "Other",
] as const;

export type DealLostReason = (typeof DEAL_LOST_REASONS)[number];

export const JUNK_REASONS = [
  "Invalid number / unreachable",
  "Duplicate / spam enquiry",
  "No genuine buying intent",
  "Test / accidental enquiry",
  "Junk",
  "Other",
] as const;

export type JunkReason = (typeof JUNK_REASONS)[number];

export const BOOKED_OUTER_SIDE_REASONS = [
  "Booked with another builder / developer",
  "Booked through external broker / channel",
  "Competitor pricing or inventory preference",
  "Location / possession timeline matched elsewhere",
  "Booked in Outer Side",
  "Other",
] as const;

export type BookedOuterSideReason = (typeof BOOKED_OUTER_SIDE_REASONS)[number];

export type JourneyMilestoneKey =
  | "NO_ANSWER"
  | "CALL_BACK_REQUESTED"
  | "CONNECTED"
  | "DETAILS_SHARED"
  | "MEETING_SCHEDULED"
  | "MEETING_DONE"
  | "SITE_VISIT_PLANNED"
  | "SITE_VISIT_COMPLETED"
  | "NEGOTIATION"
  | "DEAL_DONE";

export interface IJourneyMilestoneRecord {
  key: JourneyMilestoneKey;
  label: string;
  percentage: number;
  completedAt: string;
  completedBy?: string | null;
  completedByName?: string;
}

export interface INegotiationDetails {
  quotedPrice?: number;
  customerOfferedPrice?: number;
  finalNegotiatedAmount?: number;
  paymentTerms?: string;
  remarks?: string;
  updatedBy?: string | { _id?: string; id?: string; name?: string };
  updatedByName?: string;
  updatedAt?: string;
}

export interface IRejectionDetails {
  closureType?: ClosureType;
  reason: string;
  remarks?: string;
  rejectedBy?:
    | string
    | { id: string; name: string; email?: string; role?: string };
  rejectedByName?: string;
  rejectedAt: string;
  previousStage: WorkflowStage;
}

export interface RejectEnquiryInput {
  reason: RejectionReason | string;
  remarks?: string;
}

export interface DealLostInput {
  reason: DealLostReason | string;
  remarks: string;
}

export interface ICancellationHistoryItem {
  cancellationReason: string;
  cancelledAt: string | Date;
  cancelledBy?: string | null;
  cancelledByName?: string;
  previousDate?: string;
  previousTime?: string;
}

export interface IMeetingPlan {
  meetingPlace?: string;
  meetingDate?: string;
  meetingTime?: string;
  projectDetails?: string;
  managerId?: string | null;
  managerName?: string;
  remarks?: string;
  meetingResult?: string;
  isCompleted: boolean;
  completedAt?: string;
  updatedAt?: string;
  status?: "SCHEDULED" | "COMPLETED" | "CANCELLED";
  isCancelled?: boolean;
  cancellationReason?: string;
  cancelledAt?: string;
  cancelledBy?: string | null;
  cancelledByName?: string;
  previousDate?: string;
  previousTime?: string;
  cancellationHistory?: ICancellationHistoryItem[];
}

export interface ISiteVisitPlan {
  siteVisitAddress?: string;
  siteVisitDate?: string;
  siteVisitTime?: string;
  projectName?: string;
  managerId?: string | null;
  managerName?: string;
  remarks?: string;
  visitOutcome?: string;
  isCompleted: boolean;
  completedAt?: string;
  updatedAt?: string;
  status?: "SCHEDULED" | "COMPLETED" | "CANCELLED";
  isCancelled?: boolean;
  cancellationReason?: string;
  cancelledAt?: string;
  cancelledBy?: string | null;
  cancelledByName?: string;
  previousDate?: string;
  previousTime?: string;
  cancellationHistory?: ICancellationHistoryItem[];
}

export interface IDealDone {
  project?: string;
  propertyType?: string;
  price?: number;
  size?: string;
  remarks?: string;
  isConfirmed: boolean;
  confirmedAt?: string;
  dealCompletionDate?: string;
  dealCompletionTime?: string;
  submittedAt?: string;
}

export type BudgetStatus =
  | "VERIFIED_BUDGET"
  | "LOAN_PRE_APPROVED"
  | "STRETCH_BUDGET"
  | "UNCONFIRMED";
export type PurchaseTimeline =
  | "IMMEDIATE"
  | "WITHIN_30_DAYS"
  | "WITHIN_90_DAYS"
  | "ABOVE_90_DAYS";
export type DecisionMaker =
  | "SOLE_DECISION_MAKER"
  | "JOINT_DECISION_MAKER"
  | "INFLUENCER_ONLY";
export type RequirementClarity =
  | "SPECIFIC_UNIT_TYPE"
  | "GENERAL_REQUIREMENT"
  | "EXPLORATORY";
export type LeadPriority = "HOT" | "POSSIBLE";
export type ReadinessPercentage =
  | "10%"
  | "20%"
  | "50%"
  | "70%"
  | "80%"
  | "100%";

export interface ILeadQualification {
  budgetStatus?: BudgetStatus;
  timeline?: PurchaseTimeline;
  decisionMaker?: DecisionMaker;
  needClarity?: RequirementClarity;
  priority?: LeadPriority;
  readinessScore?: number;
  scoreLabel?: ReadinessPercentage;
  calculatedScore?: number;
  notes?: string;
  isQualified: boolean;
  qualifiedAt?: string;
  qualifiedBy?: string;
  qualifiedByName?: string;
}

export interface IEnquiry {
  id: string;
  _id?: string;
  name: string;
  mobile: string;
  normalizedMobile: string;
  email?: string;
  normalizedEmail?: string;
  projectName?: string;
  unitType?: string;
  preferredLocation?: string;
  requirement?: string;
  budgetMin?: number;
  budgetMax?: number;
  description?: string;
  remark?: string;
  source?: LeadSource;
  leadOrigin?: LeadOrigin;
  automationMetadata?: EnquiryAutomationMetadata;
  preferredContactMethod?: PreferredContactMethod;
  preferredContactTiming?: string;
  status: EnquiryStatus;
  isActive: boolean;
  isDoNotContact?: boolean;
  assignedTo?:
    | string
    | {
        id: string;
        _id?: string;
        name: string;
        email?: string;
        role?: string;
        managerId?:
          | string
          | {
              id?: string;
              _id?: string;
              name?: string;
              role?: string;
              managerId?:
                | string
                | { id?: string; _id?: string; name?: string; role?: string }
                | null;
            }
          | null;
        managerName?: string | null;
        managerRole?: string | null;
        teamLeaderId?: string | null;
        teamLeaderName?: string | null;
        reportingManagerId?: string | null;
        reportingManagerName?: string | null;
        directSupervisorName?: string | null;
        directSupervisorRole?: string | null;
      }
    | null;
  reportingHierarchy?: {
    assignedUserRole?: string | null;
    salesAgent: { id: string; name: string; role: string } | null;
    teamLeader: { id: string; name: string; role: string } | null;
    manager: { id: string; name: string; role: string } | null;
  };
  assignedToName?: string;
  isAssignmentLocked?: boolean;
  assignedBy?: string | { id?: string; _id?: string; name?: string } | null;
  assignedAt?: string | null;
  createdById?: string | { id?: string; _id?: string; name?: string } | null;
  unassignedReason?: string;
  managerId?: string | null;
  currentStage?: WorkflowStage;
  meetingPlan?: IMeetingPlan;
  siteVisitPlan?: ISiteVisitPlan;
  dealDone?: IDealDone;
  negotiation?: INegotiationDetails;
  journeyProgress?: number;
  journeyProgressStage?: string;
  journeyProgressUpdatedAt?: string;
  journeyMilestones?: IJourneyMilestoneRecord[];
  qualification?: ILeadQualification;
  rejection?: IRejectionDetails;
  nextFollowUpDate?: string;
  nextFollowUpTime?: string;
  lastFollowUpOutcome?: FollowUpOutcome;
  lastFollowUpAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateEnquiryInput {
  name: string;
  mobile: string;
  email?: string;
  projectName?: string;
  unitType?: string;
  preferredLocation?: string;
  requirement?: string;
  budgetMin?: number;
  budgetMax?: number;
  description?: string;
  remark?: string;
  source?: LeadSource;
  leadOrigin?: LeadOrigin;
  automationMetadata?: EnquiryAutomationMetadata;
  preferredContactMethod?: PreferredContactMethod;
  preferredContactTiming?: string;
  assignedToId?: string | null;
  assignmentMethod?: "ROUND_ROBIN" | "MANUAL";
  allowReEnquiry?: boolean;
  previousEnquiryId?: string;
  confirmAddToDuplicateData?: boolean;
  isBulkUpload?: boolean;
}

export interface UpdateEnquiryInput {
  name?: string;
  email?: string | null;
  projectName?: string | null;
  unitType?: string | null;
  requirement?: string | null;
  preferredLocation?: string | null;
  source?: LeadSource | null;
  preferredContactTiming?: string | null;
  budgetMin?: number | null;
  budgetMax?: number | null;
  remark?: string | null;
}

export interface PreviousEnquirySummary {
  id: string;
  customerName: string;
  mobile: string;
  email?: string;
  previousProject?: string;
  previousAssignedAgent?: string;
  previousTeamLeader?: string;
  previousManager?: string;
  previousReportingHierarchy?: {
    assignedUserRole?: string | null;
    salesAgent: { id: string; name: string; role: string } | null;
    teamLeader: { id: string; name: string; role: string } | null;
    manager: { id: string; name: string; role: string } | null;
  };
  previousStatus: "Deal Done" | "Rejected";
  previousBudget?: string;
  previousEnquiryDate?: string;
  previousRemarks?: string;
}

export type DuplicateResponseCode =
  | "ACTIVE_LEAD_EXISTS"
  | "INACTIVE_LEAD_FOUND"
  | "PENDING_DUPLICATE_EXISTS"
  | "PREVIOUS_DEAL_COMPLETED"
  | "DNC_RESTRICTED"
  | "IDENTITY_CONFLICT"
  | "DUPLICATE_ADDED"
  | "DUPLICATE_REOPENED"
  | "ALREADY_REOPENED";

export type DuplicateListingCategory =
  | "PENDING"
  | "REOPENED"
  | "DNC"
  | "ACTIVE_CONFLICT"
  | "ALL";

export interface DuplicateHistoricalAttempt {
  attemptedAt: string;
  attemptedByName: string;
  attemptedName?: string;
  attemptedMobile?: string;
  attemptedEmail?: string;
  attemptedProjectName?: string;
  attemptedSource?: string;
}

export interface DuplicateLeadSummary {
  leadReferenceId?: string;
  customerName: string;
  maskedMobile: string;
  createdByName?: string;
  assignedAgentName?: string;
  reportingTeamLeader?: string;
  reportingManager?: string;
  leadStatus: "ACTIVE" | "CLOSED";
  currentStage: string;
  interestedProject?: string;
  leadCreationDate?: string;
  lastFollowUpDate?: string;
  lastFollowUpOutcome?: string;
  lastFollowUpRemark?: string;
  nextFollowUpDate?: string;
  nextFollowUpTime?: string;
  closureDate?: string;
  rejectionReason?: string;
  dealCompletionDate?: string;
  previousDealStatus?: string;
  matchType: "MOBILE" | "EMAIL" | "BOTH";
  isDoNotContact: boolean;
  isDealDone: boolean;
  canViewExistingLead: boolean;
  authorizedDestination?: string;
  isRestrictedCrossTeam: boolean;
}

export interface PendingDuplicateSummary {
  duplicateId: string;
  previousEnquiryId: string;
  previousCustomerName: string;
  maskedMobile: string;
  existingDuplicateStatus: string;
  firstDetectionDate: string;
  previousLeadStatus: "ACTIVE" | "CLOSED";
  previousAssignedAgent?: string;
  isDoNotContact: boolean;
  canViewDuplicateRecord: boolean;
  authorizedDestination?: string;
}

export interface DuplicateRecordItem {
  id: string;
  createdAt: string;
  firstDetectedAt?: string;
  latestAttemptAt?: string;
  attemptCount?: number;
  historicalAttempts?: DuplicateHistoricalAttempt[];
  matchReason: "MOBILE" | "EMAIL" | "BOTH";
  performedByName: string;
  performedById?: string | null;
  canViewDuplicateRecord?: boolean;
  source?: string;
  category?: "PENDING" | "REOPENED" | "DNC" | "ACTIVE_CONFLICT";
  isDoNotContact?: boolean;
  hasActiveLeadConflict?: boolean;
  activeLeadConflict?: {
    exists: true;
    customerName?: string;
    maskedMobile?: string;
    assignedAgentName?: string;
    currentStage?: string;
    matchType?: string;
    authorizedDestination?: string;
  };
  reviewStatus?:
    | "PENDING_REVIEW"
    | "REVIEWED"
    | "REOPENED"
    | "DISMISSED"
    | "ACTIVE_LEAD_EXISTS"
    | "DNC_RESTRICTED"
    | "DEAL_DONE"
    | "REJECTED";
  reopenedEnquiryId?: string;
  reopenedAt?: string;
  reopenedByName?: string;
  duplicateReference?: string;
  importId?: string;
  importRowNumber?: number;
  attemptedLead: {
    name: string;
    mobile: string;
    email?: string;
    projectName?: string;
    source?: string;
  };
  previousEnquiry: {
    id: string;
    name: string;
    mobile: string;
    email?: string;
    projectName?: string;
    status: "ACTIVE" | "CLOSED";
    currentStage?: string;
    isDealDone: boolean;
    isRejected: boolean;
    rejectionReason?: string;
    assignedTo?: {
      id: string;
      name: string;
      role: string;
      managerName?: string | null;
      managerRole?: string | null;
      teamLeaderId?: string | null;
      teamLeaderName?: string | null;
      reportingManagerId?: string | null;
      reportingManagerName?: string | null;
    } | null;
    reportingHierarchy?: {
      assignedUserRole?: string | null;
      salesAgent: { id: string; name: string; role: string } | null;
      teamLeader: { id: string; name: string; role: string } | null;
      manager: { id: string; name: string; role: string } | null;
    };
    createdAt: string;
    remarks?: string;
  };
}

export interface GetDuplicateRecordsResult {
  duplicateRecords: DuplicateRecordItem[];
  totalCount: number;
  counts?: {
    pending: number;
    reopened: number;
    dnc: number;
    activeConflict: number;
    total: number;
  };
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export type DuplicateType =
  | "MOBILE_MATCH"
  | "EMAIL_MATCH"
  | "BOTH_FIELDS_MATCH"
  | "CROSS_FIELD_MATCH"
  | "CONCURRENT_COLLISION";

export interface MatchedEnquirySummary {
  id: string;
  name: string;
  status: EnquiryStatus;
  assignedTo?: {
    id: string;
    name: string;
    role: string;
  } | null;
  createdAt: string;
  matchReason: "MOBILE" | "EMAIL" | "BOTH";
}

export interface DuplicateMatches {
  mobileMatch?: IEnquiry | MatchedEnquirySummary;
  emailMatch?: IEnquiry | MatchedEnquirySummary;
}

export interface CreateEnquiryData {
  enquiry?: IEnquiry;
  matches?: DuplicateMatches;
  matchedEnquiries?: MatchedEnquirySummary[];
  isRedFlag?: boolean;
  hasActiveLead?: boolean;
  previousEnquiry?: PreviousEnquirySummary;
  isReEnquiry?: boolean;
  responseCode?: DuplicateResponseCode;
  requiresConfirmation?: boolean;
  isDncRestricted?: boolean;
  leadSummary?: DuplicateLeadSummary;
  pendingDuplicate?: PendingDuplicateSummary;
  crossFieldMatches?: {
    mobileSummary?: DuplicateLeadSummary;
    emailSummary?: DuplicateLeadSummary;
  };
  duplicateId?: string;
  pendingCount?: number;
}

export type ActivityType =
  | "REMARK_ADDED"
  | "ASSIGNMENT_CHANGED"
  | "STATUS_CHANGED"
  | "DUPLICATE_MATCH_DETECTED";

export interface IEnquiryActivity {
  id: string;
  enquiryId: string;
  performedBy: string;
  performedByName: string;
  createdById?: string;
  createdByName?: string;
  type: ActivityType;
  note?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface PaginationMeta {
  total: number;
  totalCount?: number;
  page: number;
  limit: number;
  totalPages: number;
  hasMore: boolean;
}

export interface ApiResponse<T> {
  success: boolean;
  statusCode?: number;
  retryAfterSeconds?: number;
  message?: string;
  data?: T;
  error?: string;
  isDuplicate?: boolean;
  duplicateType?: DuplicateType;
  responseCode?: DuplicateResponseCode;
  requiresConfirmation?: boolean;
  isDncRestricted?: boolean;
  hasActiveLead?: boolean;
  leadSummary?: DuplicateLeadSummary;
  pendingDuplicate?: PendingDuplicateSummary;
  crossFieldMatches?: {
    mobileSummary?: DuplicateLeadSummary;
    emailSummary?: DuplicateLeadSummary;
  };
  isRedFlag?: boolean;
  previousEnquiry?: PreviousEnquirySummary;
}

export type FollowUpOutcome =
  | "NO_ANSWER"
  | "SWITCHED_OFF"
  | "CALL_BACK_REQUESTED"
  | "CONNECTED"
  | "DETAILS_SHARED"
  | "MEETING_SCHEDULED"
  | "SITE_VISIT_PLANNED"
  | "MEETING_DONE"
  | "SITE_VISIT_COMPLETED"
  | "NOT_INTERESTED"
  | "JUNK"
  | "DEAL_LOST"
  | "NEGOTIATION"
  | "DEAL_DONE"
  | "BOOKED_OUTER_SIDE"
  | "OTHER";

export type TaskStatus =
  | "PENDING"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED"
  | "RESCHEDULED";

export interface TaskStatusCounts {
  pending: number;
  inProgress: number;
  completed: number;
  cancelled: number;
  rescheduled: number;
}

export interface IFollowUpTaskClient {
  _id: string;
  enquiryId: string;
  assignedTo:
    | string
    | { _id: string; name: string; email?: string; role?: string };
  purpose: "CALL" | "WHATSAPP" | "EMAIL" | "MEETING" | "SITE_VISIT" | "OTHER";
  followUpDate: string;
  followUpTime: string;
  notes?: string;
  status: TaskStatus;
  outcome?: FollowUpOutcome;
  nextFollowUpDate?: string;
  nextFollowUpTime?: string;
  isInitialTask?: boolean;
  cancellationReason?: string;
  previousStatus?: TaskStatus;
  previousFollowUpDate?: string;
  previousFollowUpTime?: string;
  statusChangedAt?: string;
  statusChangedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateTaskStatusPayload {
  status: TaskStatus;
  notes?: string;
  cancellationReason?: string;
  followUpDate?: string;
  followUpTime?: string;
  rescheduledDate?: string;
  rescheduledTime?: string;
}

export interface CreateFollowUpPayload {
  purpose: "CALL" | "WHATSAPP" | "EMAIL" | "MEETING" | "SITE_VISIT" | "OTHER";
  followUpDate: string;
  followUpTime: string;
  notes: string;
  status?: TaskStatus;
  outcome?: FollowUpOutcome;
  nextFollowUpDate?: string;
  nextFollowUpTime?: string;
  taskId?: string;
  markCompleted?: boolean;
  leadStatus?: "ACTIVE" | "CLOSED";
  closingReason?: string;
}

export interface ClientFollowUpStageSummary {
  stage: string;
  contacted: number | "N/A" | string;
  detailShared: number | "N/A" | string;
  meeting?: number | "N/A" | string;
  siteVisit?: number | "N/A" | string;
}

export interface ScoredLeadClientSummary {
  id: string;
  name: string;
  currentStage: string;
  priority: LeadPriority;
  readinessScore: number;
  scoreLabel: ReadinessPercentage;
  calculatedScore: number;
  budgetStatus?: BudgetStatus;
  timeline?: PurchaseTimeline;
  decisionMaker?: DecisionMaker;
  needClarity?: RequirementClarity;
  notes?: string;
  journeyProgress?: number;
  journeyProgressStage?: string;
}

export interface QualificationActiveLeadOption {
  id: string;
  name: string;
  mobile: string;
  currentStage: string;
  projectName?: string;
  lastFollowUpOutcome?: FollowUpOutcome;
  journeyProgress?: number;
  journeyProgressStage?: string;
}

export interface ScheduledMilestonesSummary {
  meetings: number;
  siteVisits: number;
  total: number;
  pendingMeetings: number;
  futureMeetings: number;
  pendingSiteVisits: number;
  futureSiteVisits: number;
}

export interface CurrentPipelineRejectionBreakdown {
  junk: number;
  notInterested: number;
  dealLost: number;
  bookedOther: number;
  bookedBySomeone: number;
  legacyRejected: number;
}

export interface CurrentPipelineSummary {
  /** Sum of the 10 visible mutually exclusive pipeline cards (Connected through Deal Lost & Not Interested). */
  total: number;
  /** Separate count of untouched New Leads (displayed in top New Leads KPI, excluded from `total`). */
  newLead: number;
  /** Total eligible CRM leads evaluated across all sales stages, all rejection reasons, and untouched New Leads. */
  totalEligibleLeads?: number;
  connected: number;
  detailsShared: number;
  meetingPlanned: number;
  siteVisitPlanned: number;
  meetingDone: number;
  siteVisitDone: number;
  negotiation: number;
  dealDone: number;
  /** Authoritative count of unique leads whose current terminal classification is DEAL_LOST. */
  dealLost?: number;
  /** Authoritative count of unique leads whose current terminal classification is NOT_INTERESTED. */
  notInterested?: number;
  /** Preserved parent total of all rejected leads across all 5 reasons + legacy fallback. */
  rejected: number;
  rejectionBreakdown: CurrentPipelineRejectionBreakdown;
  excludedCount?: number;
}

const isNonNegFinite = (val: unknown): val is number =>
  typeof val === "number" && Number.isFinite(val) && val >= 0;

/**
 * Runtime contract guard for Lead Pipeline Overview responses.
 * Ensures missing/malformed backend payloads NEVER silently render as all zeros.
 */
export function isValidCurrentPipelineSummary(
  value: unknown,
): value is CurrentPipelineSummary {
  if (!value || typeof value !== "object") return false;
  const cp = value as Record<string, unknown>;
  const requiredNumericFields = [
    "total",
    "connected",
    "detailsShared",
    "meetingPlanned",
    "siteVisitPlanned",
    "meetingDone",
    "siteVisitDone",
    "negotiation",
    "dealDone",
    "rejected",
  ] as const;
  if (!requiredNumericFields.every((field) => isNonNegFinite(cp[field]))) {
    return false;
  }
  const rb =
    cp.rejectionBreakdown && typeof cp.rejectionBreakdown === "object"
      ? (cp.rejectionBreakdown as Record<string, unknown>)
      : null;
  const hasDealLost =
    isNonNegFinite(cp.dealLost) || isNonNegFinite(rb?.dealLost);
  const hasNotInterested =
    isNonNegFinite(cp.notInterested) || isNonNegFinite(rb?.notInterested);
  return hasDealLost && hasNotInterested;
}

export interface ClientDashboardSummaryData {
  dailyVelocity: number;
  pendingFollowUpsCount: number;
  futureFollowUpsCount: number;
  activePipelineCount: number;
  totalLeadsCount?: number;
  totalLeadsBreakdown?: {
    total: number;
    assigned: number;
    unassigned: number;
    manual: number;
    automation: number;
    bulkUploaded: number;
    inactive: number;
    completedDeals: number;
    closedRejected: number;
    doNotContact: number;
  };
  completedDealsCount?: number;
  rejectedCount?: number;
  dealLostCount?: number;
  bookedOuterSideCount?: number;
  junkCount?: number;
  negotiationCount?: number;
  explicitRejectedCount?: number;
  legacyClosedCount?: number;
  activeAgentsCount?: number;
  teamMembersCount?: number;
  stageBreakdown?: {
    followUp: number;
    meetingPlan: number;
    siteVisitPlan: number;
    dealDone: number;
  };
  journeyStageBreakdown?: {
    followUp: number;
    connected: number;
    detailsShared: number;
    meetingPlan: number;
    siteVisitPlan: number;
    negotiation: number;
    dealDone: number;
  };
  currentPipeline?: CurrentPipelineSummary;
  scheduledMilestones?: ScheduledMilestonesSummary;
  pendingStages: ClientFollowUpStageSummary[];
  futureStages: ClientFollowUpStageSummary[];
  qualificationMatrix: {
    isPopulated: boolean;
    percentages: Array<"10%" | "20%" | "50%" | "70%" | "80%" | "100%">;
    hotRow: { values: number[] };
    possRow: { values: number[] };
    totalActiveLeads?: number;
    scoredLeadsCount?: number;
    unscoredLeadsCount?: number;
    hotCount?: number;
    possCount?: number;
    scoredPercentage?: number;
    leads?: ScoredLeadClientSummary[];
    activeLeadOptions?: QualificationActiveLeadOption[];
  };
  taskStatusCounts?: TaskStatusCounts;
}

export interface TeamMemberPerformance {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  isTeamActive?: boolean;
  managerId?: string | null;
  managerName?: string | null;
  managerRole?: string | null;
  activeLeadsCount: number;
  todayLeadsCount?: number;
  stageWorkload: {
    followUp: number;
    meetingPlan: number;
    siteVisitPlan: number;
  };
  pendingFollowUpsCount: number;
  futureFollowUpsCount: number;
  completedDealsCount: number;
  rejectedCount: number;
  dealLostCount?: number;
  legacyClosedCount?: number;
}

export interface GetTeamPerformanceResponse {
  success: boolean;
  data: {
    team: TeamMemberPerformance[];
  };
  message?: string;
}

export interface QualifyLeadInput {
  budgetStatus?: BudgetStatus;
  timeline?: PurchaseTimeline;
  decisionMaker?: DecisionMaker;
  needClarity?: RequirementClarity;
  priority?: LeadPriority;
  readinessScore?: number;
  scoreLabel?: ReadinessPercentage;
  notes?: string;
}

export interface ActiveManagerSummary {
  id: string;
  name: string;
  email: string;
  role?: "ADMIN" | "MANAGER";
}

export interface WorkflowStepInput {
  step: WorkflowStage;
  // Step 1: Follow-up
  purpose?: "CALL" | "WHATSAPP" | "EMAIL" | "MEETING" | "SITE_VISIT" | "OTHER";
  outcome?: FollowUpOutcome;
  followUpDate?: string;
  followUpTime?: string;
  notes?: string;
  nextFollowUpDate?: string;
  nextFollowUpTime?: string;
  taskId?: string;
  markCompleted?: boolean;
  enquiryUpdate?: {
    projectName?: string;
    preferredLocation?: string;
    requirement?: string;
    budgetMin?: number;
    budgetMax?: number;
    description?: string;
  };
  // Step 2: Meeting Plan
  meetingPlace?: string;
  meetingDate?: string;
  meetingTime?: string;
  projectDetails?: string;
  managerId?: string | null;
  remarks?: string;
  meetingResult?: string;
  // Step 3: Site Visit Plan
  siteVisitAddress?: string;
  siteVisitDate?: string;
  siteVisitTime?: string;
  projectName?: string;
  visitOutcome?: string;
  // Step 4: Deal Done
  project?: string;
  propertyType?: string;
  price?: number;
  size?: string;
  isConfirmed?: boolean;
  // Common Controls
  action?: "SAVE" | "CANCEL" | "RESCHEDULE";
  isCancelled?: boolean;
  cancellationReason?: string;
  isCompleted?: boolean;
  advanceStage?: boolean;
  leadStatus?: "ACTIVE" | "CLOSED";
  closingReason?: string;
}

export type TeamMembershipStatusLabel =
  | "Available"
  | "Assigned to your team"
  | "Deactivated in your team"
  | "Assigned to another team";

export interface EligibleAgentSummary {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  isTeamActive: boolean;
  managerId: string | null;
  managerName: string | null;
  managerRole?: string | null;
  canAssign: boolean;
  isAssignedToCurrentManager: boolean;
  statusLabel: TeamMembershipStatusLabel;
  activeLeadsCount?: number;
}

export interface GetTeamRosterResponse {
  success: boolean;
  data: {
    agents: EligibleAgentSummary[];
    teamLeaders?: EligibleAgentSummary[];
  };
  message?: string;
}

/**
 * REQ-38: Do Not Contact (DNC) Types and Interfaces
 */
export const DNC_ACTIVATION_REASONS = [
  "CUSTOMER_EXPLICITLY_REQUESTED",
  "LEGAL_REGULATORY_OPT_OUT",
  "OTHER",
] as const;

export type DncActivationReason = (typeof DNC_ACTIVATION_REASONS)[number];

export const DNC_ACTIVATION_REASON_LABELS: Record<DncActivationReason, string> =
  {
    CUSTOMER_EXPLICITLY_REQUESTED: "Customer Explicitly Requested",
    LEGAL_REGULATORY_OPT_OUT: "Legal / Regulatory Opt-Out",
    OTHER: "Other",
  };

export const DNC_REVOCATION_REASONS = [
  "CUSTOMER_RENEWED_CONSENT",
  "MANAGER_OVERRIDE",
  "OTHER",
] as const;

export type DncRevocationReason = (typeof DNC_REVOCATION_REASONS)[number];

export const DNC_REVOCATION_REASON_LABELS: Record<DncRevocationReason, string> =
  {
    CUSTOMER_RENEWED_CONSENT: "Customer Renewed Consent",
    MANAGER_OVERRIDE: "Manager Override",
    OTHER: "Other",
  };

export interface EnableDoNotContactInput {
  reason: string;
  remarks: string;
}

export interface RevokeDoNotContactInput {
  reason: string;
  remarks: string;
}

export interface IDncHistoryEntry {
  action: "ENABLED" | "REVOKED";
  reason: string;
  remarks: string;
  actorId: string;
  actorName: string;
  timestamp: string;
  previousState: boolean;
  newState: boolean;
}

export interface DncDetails {
  normalizedMobile: string;
  isDoNotContact: boolean;
  reason?: string;
  remarks?: string;
  activatedBy?: string;
  activatedByName?: string;
  activatedAt?: string;
  revocationReason?: string;
  revocationRemarks?: string;
  revokedBy?: string;
  revokedByName?: string;
  revokedAt?: string;
  history?: IDncHistoryEntry[];
}

export interface DoNotContactResponse {
  success: boolean;
  message: string;
  data: {
    enquiry?: IEnquiry;
    dncRecord?: DncDetails;
    cancelledTasksCount?: number;
    affectedEnquiriesCount?: number;
  };
}

export interface GetDoNotContactResponse {
  success: boolean;
  data: {
    isDoNotContact: boolean;
    normalizedMobile: string;
    details?: DncDetails | null;
  };
  message?: string;
}

export type DashboardDatePeriod = "all" | "today" | "week" | "month";
export type ReportPeriod =
  | "today"
  | "yesterday"
  | "week"
  | "7d"
  | "month"
  | "custom"
  | "all";

export interface NegotiationInput {
  quotedPrice?: number;
  customerOfferedPrice?: number;
  finalNegotiatedAmount?: number;
  paymentTerms?: string;
  remarks?: string;
}

export interface DealDoneQuickInput {
  project?: string;
  propertyType?: string;
  price?: number;
  size?: string;
  remarks?: string;
  isConfirmed?: boolean;
  dealCompletionDate?: string;
  dealCompletionTime?: string;
}

export interface QuickMeetingScheduleInput {
  meetingDate: string;
  meetingTime: string;
  meetingType?: string;
  meetingLocation: string;
  remarks?: string;
}

export interface QuickSiteVisitScheduleInput {
  visitDate: string;
  visitTime: string;
  arrangement: "SELF" | "WITH_MANAGER";
  managerId?: string;
  visitLocation: string;
  projectName?: string;
  remarks?: string;
}

export interface QuickActivityPayload {
  purpose?: "CALL" | "WHATSAPP" | "EMAIL" | "MEETING" | "SITE_VISIT" | "OTHER";
  outcome: FollowUpOutcome;
  notes?: string;
  callDurationSeconds?: number;
  nextFollowUpDate?: string;
  nextFollowUpTime?: string;
  advanceStage?: boolean;
  taskId?: string;
  markCompleted?: boolean;
  negotiation?: NegotiationInput;
  closureReason?: string;
  dealDoneDetails?: DealDoneQuickInput;
  dealCompletionDate?: string;
  dealCompletionTime?: string;
  meetingDetails?: QuickMeetingScheduleInput;
  siteVisitDetails?: QuickSiteVisitScheduleInput;
}

export type AccountabilityStatus = "ACTIVE_TODAY" | "LOW_ACTIVITY" | "INACTIVE";

export interface EmployeeWorkSummary {
  employeeId: string;
  name: string;
  email: string;
  role: "MANAGER" | "TEAM_LEADER" | "SALES" | "ADMIN";
  isActive: boolean;
  managerId: string | null;
  managerName: string | null;
  assignedLeadsCount?: number;
  totalCallsLogged: number;
  connectedCount: number;
  noAnswerBusyCount: number;
  switchedOffCount: number;
  callbackRequestedCount: number;
  meetingAgreedCount: number;
  notInterestedCount: number;
  meetingsScheduledCount: number;
  meetingsCompletedCount: number;
  meetingsCount?: number;
  siteVisitsCompletedCount: number;
  dealsClosedCount: number;
  totalDealValue: number;
  pendingOverdueCount: number;
  pendingTodayCount: number;
  totalActivitiesCount: number;
  lastActiveAt: string | null;
  activityStatus: AccountabilityStatus;
}

export interface TeamActivityReportSummary {
  totalCallsLogged: number;
  connectedCount: number;
  unansweredCount: number;
  callbackRequestedCount: number;
  meetingsCount: number;
  siteVisitsCompletedCount: number;
  dealsClosedCount: number;
  totalDealValue: number;
  pendingOverdueCount: number;
  totalAssignedLeads?: number;
  activeEmployeesCount: number;
  lowActivityEmployeesCount: number;
  inactiveEmployeesCount: number;
}

export interface TeamActivityReportData {
  period: ReportPeriod;
  rangeStart?: string;
  rangeEnd?: string;
  employees: EmployeeWorkSummary[];
  managers: Array<{ id: string; name: string }>;
  summary: TeamActivityReportSummary;
}

export interface ActivityFeedData {
  activities: any[];
  employees: Array<{ id: string; name: string; role: string }>;
  pagination?: PaginationMeta;
}

export interface SubmitWorkReportPayload {
  summaryNotes?: string;
  period?: ReportPeriod;
}

export type FollowUpBucket = "PENDING" | "TODAY" | "FUTURE";
export type FollowUpStageCategory =
  | "CONNECTED"
  | "DETAILS"
  | "MEETING"
  | "SITE_VISIT";
export type FollowUpSevenStageKey =
  | "CONNECTED"
  | "DETAILS_SHARED"
  | "MEETING_SCHEDULED"
  | "MEETING_DONE"
  | "SITE_VISIT_PLANNED"
  | "SITE_VISIT_COMPLETED"
  | "DEAL_DONE";

export type FollowUpActiveCurrentStageKey =
  | "CONNECTED"
  | "DETAILS_SHARED"
  | "MEETING_SCHEDULED"
  | "MEETING_DONE"
  | "SITE_VISIT_PLANNED"
  | "SITE_VISIT_COMPLETED"
  | "NEGOTIATION";

export interface SalesFollowUpActiveCurrentStageCounts {
  connected: number;
  detailsShared: number;
  meetingPlanned: number;
  meetingDone: number;
  siteVisitPlanned: number;
  siteVisitDone: number;
  negotiation: number;
}

export type FollowUpNineCategoryKey =
  | "NO_ANSWER"
  | "CALL_BACK_REQUESTED"
  | "CONNECTED"
  | "DETAILS_SHARED"
  | "MEETING_SCHEDULED"
  | "MEETING_DONE"
  | "SITE_VISIT_PLANNED"
  | "SITE_VISIT_COMPLETED"
  | "NEGOTIATION";

export type FollowUpTenCategoryKey = FollowUpNineCategoryKey | "DEAL_DONE";

export type FutureFollowUpActivityKey =
  | "DETAILS_SHARED"
  | "MEETING_SCHEDULED"
  | "MEETING_DONE"
  | "SITE_VISIT_PLANNED"
  | "SITE_VISIT_COMPLETED"
  | "DEAL_DONE";
export type FutureFollowUpMatrixCellValue = number | "N/A";

export interface FutureFollowUpMatrixRow {
  stageKey: FollowUpSevenStageKey;
  stageLabel: string;
  detailsShared: FutureFollowUpMatrixCellValue;
  meetingPlanned: FutureFollowUpMatrixCellValue;
  meetingDone: FutureFollowUpMatrixCellValue;
  siteVisitPlanned: FutureFollowUpMatrixCellValue;
  siteVisitDone: FutureFollowUpMatrixCellValue;
  dealDone: FutureFollowUpMatrixCellValue;
  total: number;
}

export interface SalesFollowUpStageCounts {
  connected: number;
  details: number;
  meeting: number;
  siteVisitPlanned: number;
}

export interface SalesFollowUpSevenStageCounts {
  connected: number;
  detailsShared: number;
  meetingPlanned: number;
  meetingDone: number;
  siteVisitPlanned: number;
  siteVisitDone: number;
  dealDone: number;
}

export interface SalesFollowUpNineStageCounts {
  noAnswer: number;
  callBackRequested: number;
  connected: number;
  detailsShared: number;
  meetingPlanned: number;
  meetingDone: number;
  siteVisitPlanned: number;
  siteVisitDone: number;
  negotiation: number;
}

export interface SalesFollowUpTenStageCounts extends SalesFollowUpNineStageCounts {
  dealDone: number;
}

export interface SalesFollowUpOutcomeCategorySummary {
  pending: SalesFollowUpNineStageCounts;
  today: SalesFollowUpTenStageCounts;
  future: SalesFollowUpNineStageCounts;
  totals: {
    pending: number;
    today: number;
    future: number;
  };
}

export interface SalesFollowUpItem {
  enquiryId: string;
  taskId?: string;
  customerName: string;
  mobile: string;
  normalizedMobile?: string;
  projectName?: string;
  preferredContactMethod?: PreferredContactMethod;
  isDoNotContact?: boolean;
  followUpDate: string;
  followUpTime: string;
  scheduledAt: string;
  bucket: FollowUpBucket;
  stageCategory?: FollowUpStageCategory;
  stageKey?: FollowUpSevenStageKey;
  outcomeStageKey?: FollowUpTenCategoryKey;
  currentStageCode?: string;
  currentStageLabel?: string;
  activityKey?: FutureFollowUpActivityKey;
  futureStageKey?: FollowUpSevenStageKey;
  futureStageLabel?: string;
  futureNextActivityLabel?: string;
  purpose: "CALL" | "WHATSAPP" | "EMAIL" | "MEETING" | "SITE_VISIT" | "OTHER";
  taskStatus: TaskStatus;
  currentStage: WorkflowStage;
  assignedAgentId?: string;
  assignedAgentName?: string;
  assignedAgentRole?: string | null;
  teamLeaderId?: string | null;
  teamLeaderName?: string | null;
  reportingManagerId?: string | null;
  reportingManagerName?: string | null;
  reportingHierarchy?: {
    assignedUserRole?: string | null;
    salesAgent: { id: string; name: string; role: string } | null;
    teamLeader: { id: string; name: string; role: string } | null;
    manager: { id: string; name: string; role: string } | null;
  };
  journeyProgress?: number;
  journeyProgressStage?: string;
  journeyMilestones?: IJourneyMilestoneRecord[];
  negotiation?: INegotiationDetails;
  dealDone?: IDealDone;
  meetingPlan?: IMeetingPlan;
  siteVisitPlan?: ISiteVisitPlan;
  lastActivity?: string;
  lastActivityAt?: string;
  lastFollowUpOutcome?: FollowUpOutcome;
  previousRemark: string;
  nextScheduledAction: string;
}

export interface SalesFollowUpScheduleCounts {
  pending: number;
  today: number;
  future: number;
}

export interface SalesFollowUpScheduleStageSummary {
  pending: SalesFollowUpStageCounts;
  today: SalesFollowUpStageCounts;
  future: SalesFollowUpStageCounts;
}

export interface SalesFollowUpScheduleSevenStageSummary {
  pending: SalesFollowUpSevenStageCounts;
  today: SalesFollowUpSevenStageCounts;
  future: SalesFollowUpSevenStageCounts;
}

export interface SalesFollowUpOutcomesSummary {
  negotiation: number;
  dealLost: number;
  bookedOuterSide: number;
  junk: number;
}

export interface SalesFollowUpScheduleData {
  businessTimezone: string;
  evaluatedAt: string;
  nextTransitionAt?: string;
  counts: SalesFollowUpScheduleCounts;
  stageCounts?: SalesFollowUpScheduleStageSummary;
  sevenStageCounts?: SalesFollowUpScheduleSevenStageSummary;
  outcomeStageCounts?: SalesFollowUpOutcomeCategorySummary;
  activeCurrentStageCounts?: {
    pending: SalesFollowUpActiveCurrentStageCounts;
    today: SalesFollowUpActiveCurrentStageCounts;
    future: SalesFollowUpActiveCurrentStageCounts;
    totals: {
      pending: number;
      today: number;
      future: number;
    };
  };
  excludedUntouchedNewLeadsCount?: {
    pending: number;
    today: number;
    future: number;
    total: number;
  };
  futureStageMatrix?: FutureFollowUpMatrixRow[];
  futureMatrixTotal?: number;
  outcomesSummary?: SalesFollowUpOutcomesSummary;
  pending: SalesFollowUpItem[];
  today: SalesFollowUpItem[];
  future: SalesFollowUpItem[];
  qualificationMatrix?: ClientDashboardSummaryData["qualificationMatrix"];
}

export type ManagerPendingStageKey = FollowUpActiveCurrentStageKey;

export interface ManagerPendingOverdueLeadItem {
  enquiryId: string;
  taskId?: string;
  customerName: string;
  mobile: string;
  normalizedMobile?: string;
  projectName?: string;
  preferredContactMethod?: PreferredContactMethod;
  price?: string;
  assignedAgentId: string;
  assignedAgentName: string;
  assignedAgentRole?: string | null;
  teamLeaderId?: string | null;
  teamLeaderName?: string | null;
  reportingManagerId?: string | null;
  reportingManagerName?: string | null;
  reportingHierarchy?: {
    assignedUserRole?: string | null;
    salesAgent: { id: string; name: string; role: string } | null;
    teamLeader: { id: string; name: string; role: string } | null;
    manager: { id: string; name: string; role: string } | null;
  };
  currentStage: WorkflowStage;
  currentStageLabel: string;
  stageKey: ManagerPendingStageKey;
  stageLabel: string;
  stageCategory: FollowUpStageCategory;
  lastFollowUpOutcome?: FollowUpOutcome;
  lastFollowUpOutcomeLabel: string;
  scheduledDate: string;
  scheduledTime: string;
  scheduledAt: string;
  overdueSinceLabel: string;
  overdueDurationLabel: string;
  overdueMinutes: number;
  purpose: "CALL" | "WHATSAPP" | "EMAIL" | "MEETING" | "SITE_VISIT" | "OTHER";
  taskStatus: TaskStatus;
  previousRemark: string;
  isDoNotContact?: boolean;
  journeyProgress?: number;
  journeyProgressStage?: string;
  journeyMilestones?: IJourneyMilestoneRecord[];
  negotiation?: INegotiationDetails;
  dealDone?: IDealDone;
  meetingPlan?: IMeetingPlan;
  siteVisitPlan?: ISiteVisitPlan;
}

export interface ManagerPendingAgentBreakdownItem {
  stageKey: ManagerPendingStageKey;
  stageLabel: string;
  stageCategory: FollowUpStageCategory;
  agentId: string;
  agentName: string;
  pendingCount: number;
}

export interface ManagerPendingStageGroup {
  stageKey: ManagerPendingStageKey;
  stageLabel: string;
  stageCategory: FollowUpStageCategory;
  totalPending: number;
  agents: Array<{
    agentId: string;
    agentName: string;
    pendingCount: number;
  }>;
}

export interface ManagerPendingFollowUpsData {
  businessTimezone: string;
  evaluatedAt: string;
  totalOverdueCount: number;
  excludedUntouchedNewLeadsCount?: number;
  stages: ManagerPendingStageGroup[];
  agentBreakdown: ManagerPendingAgentBreakdownItem[];
  items: ManagerPendingOverdueLeadItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export type JourneyQualificationPercentageLabel =
  | "0%"
  | "5%"
  | "10%"
  | "20%"
  | "30%"
  | "40%"
  | "50%"
  | "60%"
  | "80%"
  | "100%";

export type MatrixQualificationCategory = "HOT" | "WARM" | "COLD" | "COMPLETED";

export interface QualifiedJourneyProspectItem {
  enquiryId: string;
  customerName: string;
  mobile: string;
  normalizedMobile?: string;
  projectName?: string;
  currentStage: WorkflowStage;
  currentStageCode?: string;
  currentStageLabel: string;
  resolvedCurrentStageLabel?: string;
  assignedAgentId?: string;
  assignedAgentName: string;
  assignedAgentRole?: string | null;
  teamLeaderId?: string | null;
  teamLeaderName?: string | null;
  reportingManagerId?: string | null;
  reportingManagerName?: string | null;
  reportingHierarchy?: {
    assignedUserRole?: string | null;
    salesAgent: { id: string; name: string; role: string } | null;
    teamLeader: { id: string; name: string; role: string } | null;
    manager: { id: string; name: string; role: string } | null;
  };
  currentInteractionOutcome?: FollowUpOutcome;
  currentInteractionOutcomeLabel: string;
  journeyProgress: number;
  journeyProgressLabel: JourneyQualificationPercentageLabel;
  journeyProgressStage: string;
  requirement?: string;
  budgetMin?: number;
  budgetMax?: number;
  matrixPercentage?: number;
  matrixPercentageLabel?: MatrixQualificationPercentageLabel;
  qualificationCategory?: MatrixQualificationCategory;
  priority: "HOT" | "POSSIBLE";
  isBantQualified: boolean;
  calculatedScore?: number;
  scoreLabel?: string;
  budgetStatus?: string;
  timeline?: string;
  decisionMaker?: string;
  needClarity?: string;
  qualificationNotes?: string;
  lastActivity?: string;
  lastActivityAt?: string;
  nextFollowUpDate?: string;
  nextFollowUpTime?: string;
}

export interface QualificationJourneyStageRow {
  percentage: number;
  percentageLabel: JourneyQualificationPercentageLabel;
  stageLabel: string;
  leadCount: number;
  hotCount: number;
  possibleCount: number;
}

export type MatrixQualificationPercentageLabel =
  | "0%"
  | "5%"
  | "10%"
  | "20%"
  | "30%"
  | "40%"
  | "50%"
  | "60%"
  | "80%"
  | "100%";

export interface LeadQualificationOverviewData {
  businessTimezone: string;
  evaluatedAt: string;
  isPopulated: boolean;
  percentages: JourneyQualificationPercentageLabel[];
  stages: QualificationJourneyStageRow[];
  hotRow: { values: number[] };
  possRow: { values: number[] };
  matrixPercentages?: MatrixQualificationPercentageLabel[];
  matrixPercentValues?: number[];
  matrixHotRow?: { values: number[] };
  matrixWarmRow?: { values: number[] };
  matrixColdRow?: { values: number[] };
  matrixPossRow?: { values: number[] };
  matrixHotCount?: number;
  matrixWarmCount?: number;
  matrixColdCount?: number;
  matrixPossCount?: number;
  completedDealsCount?: number;
  matrixTotalLeads?: number;
  totalActiveLeads: number;
  progressedLeadsCount: number;
  bantQualifiedCount: number;
  hotCount: number;
  possCount: number;
  activeLeadOptions: Array<{
    id: string;
    name: string;
    mobile: string;
    currentStage: string;
    projectName?: string;
    lastFollowUpOutcome?: FollowUpOutcome;
    journeyProgress?: number;
    journeyProgressStage?: string;
  }>;
  reconciliation?: {
    totalExaminedLeads: number;
    totalEligibleCrmLeads: number;
    classified: {
      hot: number;
      warm: number;
      cold: number;
      completed: number;
      totalActive: number;
      totalClassified: number;
    };
    excluded: {
      rejected: number;
      rejectionBreakdown: {
        junk: number;
        notInterested: number;
        dealLost: number;
        bookedOther: number;
        bookedBySomeone: number;
        legacyRejected: number;
      };
      dnc: number;
      inactive: number;
      unconfirmedAutomation: number;
      otherExcluded: number;
    };
    unresolved: number;
    duplicateIdsCount: number;
    unexplainedDifference: number;
  };
  prospects: QualifiedJourneyProspectItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export type AgentWorkloadCategory =
  | "ACTIVE_LEADS"
  | "TODAY_LEADS"
  | "FOLLOW_UP_STAGE"
  | "MEETING_STAGE"
  | "SITE_VISIT_STAGE"
  | "PENDING_TASKS"
  | "FUTURE_TASKS"
  | "COMPLETED_DEALS"
  | "REJECTED_LOST";

export interface AgentWorkloadRecordItem {
  id: string;
  enquiryId: string;
  taskId?: string;
  customerName: string;
  mobile: string;
  normalizedMobile?: string;
  projectName?: string;
  currentStage: WorkflowStage | string;
  currentStageLabel: string;
  status: "ACTIVE" | "CLOSED";
  isDoNotContact?: boolean;
  assignedAgentId: string;
  assignedAgentName: string;
  assignedAgentRole?: string | null;
  teamLeaderId?: string | null;
  teamLeaderName?: string | null;
  reportingManagerId?: string | null;
  reportingManagerName?: string | null;
  reportingHierarchy?: {
    assignedUserRole?: string | null;
    salesAgent: { id: string; name: string; role: string } | null;
    teamLeader: { id: string; name: string; role: string } | null;
    manager: { id: string; name: string; role: string } | null;
  };
  lastFollowUpOutcome?: FollowUpOutcome | string;
  lastFollowUpOutcomeLabel?: string;
  journeyProgress?: number;
  journeyProgressStage?: string;
  remark?: string;
  createdAt?: string;
  updatedAt?: string;
  todayStageKey?: FollowUpTenCategoryKey;
  todayStageLabel?: string;
  todayActivityNote?: string;
  todayActivityAt?: string;
  taskPurpose?:
    | "CALL"
    | "WHATSAPP"
    | "EMAIL"
    | "MEETING"
    | "SITE_VISIT"
    | "OTHER";
  taskStatus?: TaskStatus;
  scheduledDate?: string;
  scheduledTime?: string;
  scheduledAt?: string;
  isOverdue?: boolean;
  isUntrackedMilestone?: boolean;
  nextFollowUpDate?: string;
  nextFollowUpTime?: string;
  propertyType?: string;
  dealPrice?: number;
  unitSize?: string;
  confirmedAt?: string;
  dealRemarks?: string;
  closureType?: string;
  closureReason?: string;
  closedAt?: string;
  closedRemarks?: string;
  previousStage?: string;
}

export interface AgentWorkloadRecordsData {
  businessTimezone: string;
  evaluatedAt: string;
  agent: {
    id: string;
    name: string;
    email: string;
    isActive: boolean;
  };
  category: AgentWorkloadCategory;
  unfilteredTotal: number;
  availableProjects: string[];
  availableAgents?: Array<{ id: string; name: string }>;
  items: AgentWorkloadRecordItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface RemoveTeamMemberResponse {
  removedAgent: {
    id: string;
    name: string;
    email: string;
    isActive: boolean;
    isTeamActive: boolean;
    managerId: string | null;
  };
  reassignedLeadsCount: number;
  reassignedTarget: {
    mode: "SALES_AGENT" | "MANAGER_POOL";
    id: string | null;
    name: string;
  };
}
