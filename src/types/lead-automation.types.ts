export type LeadAutomationProviderId = "serpapi";
export type LeadAutomationSearchEngineKey = "google_maps" | "google";
export type AutomationLeadType =
  | "BUYER_REQUIREMENT"
  | "EXPANSION_PROSPECT"
  | "RAW_BUSINESS_CONTACT";

export type AutomationSourceSubtype =
  | "DIRECT_BUYER"
  | "BROKER_CLIENT_REQUIREMENT"
  | "BUSINESS_EXPANSION"
  | "PROPERTY_ADVERTISEMENT"
  | "EXISTING_BUSINESS_LISTING"
  | "UNVERIFIED_REQUIREMENT";

export type AutomationPropertyType =
  | "COMMERCIAL"
  | "RESIDENTIAL"
  | "PLOT"
  | "STUDIO"
  | "OFFICE"
  | "SHOP"
  | "SHOWROOM"
  | "FOOD_COURT"
  | "OTHER"
  | "UNKNOWN";

export type AutomationRequirementType =
  | "BUY"
  | "RENT"
  | "LEASE"
  | "INVESTMENT"
  | "UNKNOWN";

export type AutomationVerificationStatus =
  | "UNVERIFIED"
  | "REVIEW_REQUIRED"
  | "ADMIN_VERIFIED"
  | "REJECTED"
  | "EXPIRED";

export type SearchDiscoveryMode = "ALL" | AutomationLeadType;

export type ProspectSortMode =
  | "MIXED"
  | "LATEST"
  | "OLDEST"
  | "CATEGORY"
  | "LOCATION";

export interface AutomationDisplaySettings {
  defaultSortMode: ProspectSortMode;
  preferredPerCategory: number;
  maxPerCategory: number;
}

export type AutomationProspectStatus =
  | "PENDING"
  | "ELIGIBLE"
  | "IMPORTED"
  | "DUPLICATE"
  | "INVALID_PHONE"
  | "MISSING_PHONE"
  | "DNC_BLOCKED"
  | "REVIEW_REQUIRED"
  | "FAILED";

export interface AutomationLocationConfig {
  id: string;
  city: string;
  locality?: string;
  state?: string;
  marketRegion?: "Delhi" | "Noida" | "Other NCR";
  country: string;
  enabled: boolean;
}

export interface AutomationCategoryConfig {
  id: string;
  name: string;
  keyword: string;
  group?: string;
  enabled: boolean;
}

export type LiveAutomationStatus =
  | "CONNECTED_RUNNING"
  | "FETCHING"
  | "PAUSED"
  | "DISCONNECTED"
  | "STATUS_UNAVAILABLE"
  | "CREDITS_EXHAUSTED";

export type WorkerStatus = "ONLINE" | "OFFLINE" | "FETCHING" | "STOPPED" | "UNKNOWN";

export interface QuotaCheckSnapshot {
  allowed: boolean;
  reason?: string;
  hourlyUsed: number;
  dailyUsed: number;
  monthlyUsed: number;
  providerRemaining: number | null;
  searchesPerMonth: number | null;
  remainingSearches: number | null;
  usagePercent: number;
  creditsExhausted: boolean;
}

export interface BacklogAutoImportProgress {
  jobId: string | null;
  inProgress: boolean;
  status: "IDLE" | "RUNNING" | "COMPLETED" | "STOPPED";
  totalEligible: number;
  processed: number;
  imported: number;
  duplicates: number;
  dncBlocked: number;
  reviewRequired: number;
  failed: number;
  skipped: number;
  startedAt: string | null;
  finishedAt: string | null;
  message: string | null;
}

export interface ToggleAutoImportResult {
  autoImportEnabled: boolean;
  isAutomationRunning: boolean;
  startedBacklogImport: boolean;
  eligibleCount: number;
  backlogImport: BacklogAutoImportProgress;
  config: LeadAutomationConfig;
  liveStatus: LiveAutomationStatusSnapshot;
  message: string;
}

export interface LiveAutomationStatusSnapshot {
  liveStatus: LiveAutomationStatus;
  statusLabel: string;
  workerStatus: WorkerStatus;
  workerOwner?: string | null;
  workerHeartbeatAt: string | null;
  heartbeatIntervalSec?: number;
  heartbeatStaleThresholdSec?: number;
  isFetching: boolean;
  isRunning: boolean;
  isPaused: boolean;
  schedulerEnabled: boolean;
  autoImportEnabled: boolean;
  connected: boolean;
  connectionError: string | null;
  lastAttemptedFetchAt?: string | null;
  lastSuccessfulFetchAt: string | null;
  lastResultCount?: number | null;
  lastNewProspectsCount?: number | null;
  lastRecoveryAt?: string | null;
  lastSanitizedError?: string | null;
  consecutiveFailures?: number;
  nextScheduledFetchAt: string | null;
  currentSearchEngine: string | null;
  currentKeyword: string | null;
  currentLocation: string | null;
  lastSearchEngine?: string | null;
  lastSearchKeyword?: string | null;
  lastSearchLocation?: string | null;
  nextSearchEngine?: string | null;
  nextSearchKeyword?: string | null;
  nextSearchLocation?: string | null;
  remainingCredits: number | null;
  searchesPerMonth: number | null;
  planName: string | null;
  creditsExhausted: boolean;
  intervalHours: number;
  checkedAt: string;
  autoImportProgress?: BacklogAutoImportProgress;
}

export interface CategoryUsageMetric {
  leadType: AutomationLeadType;
  searchesConsumed: number;
  recordsFetched: number;
  recordsClassified: number;
  importedLeads: number;
}

export interface LeadAutomationSummary {
  totalBusinessesFetched: number;
  todayBusinessesFetched: number;
  buyerRequirements?: number;
  expansionProspects?: number;
  rawBusinessContacts?: number;
  verifiedProspects?: number;
  eligibleLeads: number;
  eligibleAutoImportCount?: number;
  importedLeads: number;
  unassignedImportedLeads: number;
  duplicateLeads: number;
  invalidPhoneNumbers: number;
  missingPhoneNumbers: number;
  dncBlockedLeads: number;
  reviewRequired: number;
  failedRecords: number;
  remainingApiSearches: number | null;
  categoryUsage?: CategoryUsageMetric[];
  quota: QuotaCheckSnapshot;
}

export interface LeadAutomationProviderStatus {
  provider: LeadAutomationProviderId;
  providerName: string;
  apiKeyConfigured: boolean;
  connectionStatus: "CONNECTED" | "ERROR" | "NOT_CHECKED" | "UNCONFIGURED";
  googleMapsStatus: "READY" | "PENDING_CHECK" | "UNCONFIGURED";
  googleSearchStatus: "READY" | "PENDING_CHECK" | "UNCONFIGURED";
  monthlySearchLimit: number | null;
  searchesConsumed: number;
  todayAppSearches?: number;
  remainingSearches: number | null;
  providerSearchesLeft: number | null;
  planName: string | null;
  nextRenewalDate: string | null;
  lastCheckedAt: string | null;
  lastSuccessfulRunAt: string | null;
  nextScheduledRunAt: string | null;
  schedulerStatus: "ACTIVE" | "PAUSED";
  liveStatus?: LiveAutomationStatusSnapshot;
  quota: QuotaCheckSnapshot;
  message: string | null;
}

export interface LeadAutomationConfig {
  provider: LeadAutomationProviderId;
  activeSearchEngine: "AUTO_ROTATE" | LeadAutomationSearchEngineKey;
  searchMode?: SearchDiscoveryMode;
  propertyFilters?: AutomationPropertyType[];
  buyerRequirementKeywords?: string[];
  expansionKeywords?: string[];
  rawBusinessKeywords?: string[];
  autoImportByCategory?: Record<AutomationLeadType, boolean>;
  locations: AutomationLocationConfig[];
  categories: AutomationCategoryConfig[];
  customKeywords: string[];
  maxSearchesPerRun: number;
  multiSearchApproved?: boolean;
  processBacklogPoolOnRun?: boolean;
  intervalHours: number;
  timezone: string;
  autoImportEnabled: boolean;
  dryRunMode: boolean;
  schedulerEnabled: boolean;
  isPaused: boolean;
  displaySettings?: AutomationDisplaySettings;
  creditsExhausted?: boolean;
  lastConnectionError?: string | null;
  lastRunAt: string | null;
  lastSuccessfulRunAt: string | null;
  nextScheduledRunAt: string | null;
  isLocked: boolean;
  envFlags: {
    featureEnabled: boolean;
    dryRunDefault: boolean;
    autoImportFlag: boolean;
    schedulerFlag: boolean;
    apiKeyConfigured: boolean;
    assignmentMode: string;
  };
  scheduleSlots: Array<{
    hourIst: number;
    label: string;
    searchEngine: LeadAutomationSearchEngineKey;
  }>;
  updatedAt?: string;
}

export type AutomationConversionStatus = "UNCONVERTED" | "CONVERTED";

export interface AutomationProspectRecord {
  _id: string;
  id?: string;
  provider: string;
  searchEngine: LeadAutomationSearchEngineKey;
  searchEngineLabel: "Google Maps" | "Google Search";
  runId: string;
  leadType?: AutomationLeadType;
  leadTypeLabel?: string;
  sourceSubtype?: AutomationSourceSubtype;
  contactName?: string;
  businessName: string;
  originalPhone?: string;
  publicEnquiryContact?: string;
  normalizedPhone?: string;
  email?: string;
  website?: string;
  businessAddress?: string;
  city?: string;
  state?: string;
  businessLocality?: string;
  actualLocationLabel?: string;
  normalizedLocation?: string;
  interestedLocation?: string;
  businessCategory?: string;
  normalizedCategory?: string;
  normalizedCategoryLabel?: string;
  propertyType?: AutomationPropertyType;
  requirementType?: AutomationRequirementType;
  budgetMin?: number | null;
  budgetMax?: number | null;
  requiredArea?: number | null;
  areaUnit?: string | null;
  requirementDescription?: string;
  originalSourceUrl?: string;
  sourceDomain?: string;
  sourceTitle?: string;
  evidenceExcerpt?: string;
  publishedDate?: string;
  classificationReason?: string;
  verificationStatus?: AutomationVerificationStatus;
  verifiedAt?: string | null;
  verifiedByName?: string;
  rejectionReason?: string;
  placeId?: string;
  googleMapsUrl?: string;
  rating?: number;
  reviewCount?: number;
  searchKeyword: string;
  searchLocation: string;
  fetchedAt: string;
  importStatus: AutomationProspectStatus;
  duplicateReason?: string;
  validationReason?: string;
  crmLeadId?: string | null;
  inAutomationPool?: boolean;
  addedToPoolAt?: string | null;
  conversionStatus?: AutomationConversionStatus;
  convertedEnquiryId?: string | null;
  convertedByName?: string | null;
  convertedAt?: string | null;
  legacyEnquiryId?: string | null;
  lastError?: string;
}

export interface CallingPoolCountResponse {
  total: number;
  unconverted: number;
  converted: number;
}

export interface CallingPoolListResponse extends PaginatedResponse<AutomationProspectRecord> {
  poolTotal: number;
  convertedTotal: number;
}

export interface CallingPoolPrintRow {
  serialNumber: number;
  id: string;
  businessName: string;
  mobileNumber: string;
  category: string;
  location: string;
}

export interface CallingPoolPrintResponse {
  generatedAt: string;
  total: number;
  scope: "filtered" | "selected";
  items: CallingPoolPrintRow[];
}

export interface AutomationRunRecord {
  _id: string;
  runId: string;
  trigger: "MANUAL_PREVIEW" | "MANUAL_FETCH" | "SCHEDULER";
  provider: string;
  searchEngine: LeadAutomationSearchEngineKey;
  searchEngineLabel: "Google Maps" | "Google Search";
  searchKeyword: string;
  searchQuery: string;
  searchLocation: string;
  dryRun: boolean;
  autoImport: boolean;
  status: string;
  searchesConsumed: number;
  totalResults: number;
  eligibleCount: number;
  importedCount: number;
  duplicateCount: number;
  skippedCount: number;
  failedCount: number;
  durationMs: number;
  startedAt: string;
  finishedAt?: string;
  errorMessage?: string;
  newlyFetchedCount?: number;
  poolPreviouslyFetchedEligibleCount?: number;
  eligiblePoolAvailableCount?: number;
  newlyFetchedImportedCount?: number;
  poolBacklogImportedCount?: number;
  pendingReviewCount?: number;
  categoriesCoveredCount?: number;
  categoriesCovered?: CategoryCoverageRunEntry[];
  locationsCoveredCount?: number;
  locationsCovered?: string[];
  limitedCategoryDiversity?: boolean;
  diversityNote?: string;
}

export interface NextSearchPreview {
  location: string;
  keyword: string;
  category: AutomationLeadType;
  normalizedCategory?: string;
  searchEngine: string;
  scheduledExecutionTime: string | null;
  estimatedApiSearches: number;
}

export interface LastSearchSummary {
  keyword: string | null;
  location: string | null;
  searchEngine: string | null;
  executedAt: string | null;
  resultsReceived: number | null;
  newUniqueContacts: number | null;
}

export interface LocationCoverageRow {
  location: string;
  enabled: boolean;
  totalSearches: number;
  totalFetched: number;
  eligibleRecords: number;
  duplicateRecords: number;
  verifiedProspects: number;
  lastSearchedAt: string | null;
}

export interface CategoryCoverageRunEntry {
  category: string;
  label: string;
  fetched: number;
  eligible: number;
  imported: number;
}

export interface LastRunSummary {
  runId: string;
  status: string;
  executedAt: string | null;
  searchesConsumed: number;
  newlyFetchedCount: number;
  poolPreviouslyFetchedEligibleCount: number;
  eligibleContactsAvailable: number;
  automaticallyImported: number;
  newlyFetchedImportedCount: number;
  poolBacklogImportedCount: number;
  categoriesCoveredCount: number;
  categoriesCovered: CategoryCoverageRunEntry[];
  locationsCoveredCount: number;
  locationsCovered: string[];
  duplicatesDetected: number;
  pendingReviewCount: number;
  remainingCredits: number | null;
  limitedCategoryDiversity: boolean;
  diversityNote: string | null;
}

export interface LeadAutomationTransparency {
  nextSearchPreview: NextSearchPreview | null;
  lastSearchSummary?: LastSearchSummary | null;
  lastRunSummary?: LastRunSummary | null;
  locationCoverage: LocationCoverageRow[];
  categoryCoverage?: Record<string, number>;
  eligibleCategoryCoverage?: Record<string, number>;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  sortMode?: ProspectSortMode;
  newContactsAvailable?: number;
}
