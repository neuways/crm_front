import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Swal from 'sweetalert2';
import { useOutletContext, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { Plus, RefreshCw, XCircle, Filter, FileSpreadsheet, Inbox, Copy, Users, Search, X, Briefcase, RotateCcw, UserRound, Bot, Download, ChevronDown } from 'lucide-react';
import { savePageViewState } from '../../utils/navigationHistory.js';
import { UserProfile } from '../../types/auth.types.js';
import { Button } from '../../components/ui/Button.js';
import { BackButton } from '../../components/ui/BackButton.js';
import { useSmartNavigation } from '../../context/NavigationHistoryContext.js';
import { NewLeadTable } from '../sales-dashboard/components/NewLeadTable.js';
import {
  RejectedLeadTable,
  RejectedTableOutcomeFilter,
} from './components/RejectedLeadTable.js';
import { UnassignedLeadTable } from './components/UnassignedLeadTable.js';
import {
  AutomationUnassignedLeadTable,
  AutomationFilterState,
} from './components/AutomationUnassignedLeadTable.js';
import { AssignLeadModal } from './components/AssignLeadModal.js';
import { QuickCallLogModal } from '../sales-dashboard/components/QuickCallLogModal.js';
import { DuplicateDataPage } from '../duplicate-data/DuplicateDataPage.js';
import { NewEnquiryModal } from '../sales-dashboard/components/NewEnquiryModal.js';
import { mapEnquiryToNewLeadItem, useSalesDashboard } from '../sales-dashboard/hooks/useSalesDashboard.js';
import { NewLeadItem } from '../sales-dashboard/types/dashboard.types.js';
import { resolveEnquiryForAssignment } from '../../utils/resolveEnquiryForAssignment.js';
import {
  ASSIGNMENT_LOCKED_MESSAGE,
  isLeadAssignmentLockedForSupervisor,
} from '../../utils/leadAssignment.js';
import { enquiryService } from '../../services/enquiry.service.js';
import { leadAutomationService } from '../../services/lead-automation.service.js';
import { IEnquiry, isAutomationEnquiry } from '../../types/enquiry.types.js';
import type { AutomationProspectRecord } from '../../types/lead-automation.types.js';
import type { HierarchyDirectoryOptions } from '../../components/ui/HierarchyLeadFilter.js';
import {
  normalizeJourneyStageKey,
  resolveAuthoritativeJourneyStageKey,
} from '../../utils/followUpOutcome.js';

interface OutletContextType {
  currentUser: UserProfile;
  onShowPlaceholderNotice: (featureName: string) => void;
}

export type LeadTab = 'MANAGER_LEADS' | 'ACTIVE' | 'UNASSIGNED' | 'DUPLICATES' | 'REJECTED';

export interface LeadsPageProps {
  defaultTab?: LeadTab;
}

const VALID_STAGE_FILTERS = [
  'FOLLOW_UP',
  'CONNECTED',
  'DETAILS_SHARED',
  'MEETING_SCHEDULED',
  'MEETING_PLAN',
  'MEETING_DONE',
  'SITE_VISIT_PLANNED',
  'SITE_VISIT_PLAN',
  'SITE_VISIT_COMPLETED',
  'NEGOTIATION',
  'DEAL_DONE',
] as const;
const PAGE_SIZE_OPTIONS = [10, 25, 50];

const parseStageParam = (stageParam: string | null): string => {
  const normalized = normalizeJourneyStageKey(stageParam);
  if (normalized) return normalized;
  const upper = stageParam?.toUpperCase();
  if (upper && (VALID_STAGE_FILTERS as readonly string[]).includes(upper)) {
    return upper;
  }
  return 'ALL';
};

const parseProjectParam = (projectParam: string | null): string => {
  const trimmed = projectParam?.trim();
  if (!trimmed || trimmed.toUpperCase() === 'ALL') return 'ALL';
  return trimmed;
};

const parseClosureTypeParam = (raw: string | null): RejectedTableOutcomeFilter => {
  const upper = raw?.trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (
    upper === 'REJECTED' ||
    upper === 'DEAL_LOST' ||
    upper === 'NOT_INTERESTED' ||
    upper === 'BOOKED_OTHER' ||
    upper === 'BOOKED_BY_SOMEONE' ||
    upper === 'BOOKED_OUTER_SIDE' ||
    upper === 'JUNK' ||
    upper === 'LEGACY'
  ) {
    return upper;
  }
  return 'ALL';
};

const PIPELINE_STAGE_LABELS: Record<string, string> = {
  NEW_LEAD: 'New',
  CONNECTED: 'Connected & Discussed',
  DETAILS_SHARED: 'Details Shared',
  MEETING_PLAN: 'Meeting Planned',
  SITE_VISIT_PLAN: 'Site Visit Planned',
  MEETING_DONE: 'Meeting Done',
  SITE_VISIT_COMPLETED: 'Site Visit Done',
  NEGOTIATION: 'Negotiation',
  DEAL_DONE: 'Deal Done',
  DEAL_LOST: 'Deal Lost',
  NOT_INTERESTED: 'Not Interested',
  REJECTED: 'Rejected',
};

const parsePipelineStageParam = (raw: string | null): string => {
  const upper = raw?.trim().toUpperCase().replace(/[\s-]+/g, '_') || '';
  return PIPELINE_STAGE_LABELS[upper] ? upper : 'ALL';
};

const parsePipelinePeriodParam = (raw: string | null): 'today' | 'week' | 'month' | undefined => {
  const lower = raw?.trim().toLowerCase();
  if (lower === 'today' || lower === 'week' || lower === 'month') return lower;
  return undefined;
};

const extractEnquiryAssigneeId = (enquiry: IEnquiry): string => {
  const rawAssignee = (enquiry as any).assignedTo;
  if (!rawAssignee) return '';
  if (typeof rawAssignee === 'string') return rawAssignee.trim();
  const resolved = rawAssignee.id || rawAssignee._id || rawAssignee.userId || '';
  return resolved ? String(resolved).trim() : '';
};

const mapAssignedEnquiryRow = (
  enquiry: Parameters<typeof mapEnquiryToNewLeadItem>[0],
  index: number,
  srOffset: number
): NewLeadItem => {
  const rawMapped = mapEnquiryToNewLeadItem(enquiry, index, srOffset) as NewLeadItem & {
    reportingHierarchy?: any;
  };
  const mapped = {
    ...rawMapped,
    reportingHierarchy: (enquiry as any).reportingHierarchy,
  };
  const latest =
    typeof (enquiry as any).latestRemark === 'string'
      ? (enquiry as any).latestRemark.trim()
      : '';
  const fallbackProject =
    mapped.projectName?.trim() ||
    (enquiry as any).siteVisitPlan?.projectName?.trim() ||
    (enquiry as any).dealDone?.project?.trim() ||
    undefined;

  return {
    ...mapped,
    ...(latest ? { remark: latest, latestRemark: latest } : {}),
    ...(fallbackProject ? { projectName: fallbackProject } : {}),
  } as NewLeadItem;
};

export const LeadsPage: React.FC<LeadsPageProps> = ({ defaultTab }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { getViewState, saveViewState } = useSmartNavigation();
  const { currentUser, onShowPlaceholderNotice } = useOutletContext<OutletContextType>();
  const leadsStateKey = `leads-page:${location.pathname}`;
  const restoredLeadsState = getViewState<{
    assignedPage?: number;
    assignedLimit?: number;
    assignedManagerFilter?: string;
    assignedTeamLeaderFilter?: string;
    assignedAgentFilter?: string;
    sortMode?: 'UPLOAD_ORDER' | 'RECENTLY_UPDATED';
    dateFieldFilter?: 'createdAt' | 'updatedAt';
    startDateFilter?: string;
    endDateFilter?: string;
    unassignedPage?: number;
    unassignedLimit?: number;
    unassignedSearch?: string;
    unassignedReason?: string;
    unassignedSubTab?: 'MANUAL' | 'AUTOMATION';
    autoUnassignedPage?: number;
    autoUnassignedLimit?: number;
    autoFilters?: AutomationFilterState;
    unassignedScrollY?: number;
    managerLeadsPage?: number;
    managerLeadsLimit?: number;
    managerLeadsSearch?: string;
    managerLeadsStageFilter?: string;
    managerLeadsProjectFilter?: string;
    managerLeadsSortMode?: 'UPLOAD_ORDER' | 'RECENTLY_UPDATED';
    managerLeadsDateFieldFilter?: 'createdAt' | 'updatedAt';
    managerLeadsStartDateFilter?: string;
    managerLeadsEndDateFilter?: string;
  }>(leadsStateKey);
  const [isNewEnquiryModalOpen, setIsNewEnquiryModalOpen] = useState<boolean>(false);

  const isTeamLeaderRole = currentUser.role === 'TEAM_LEADER';
  const canAccessUnassigned = currentUser.role === 'ADMIN' || currentUser.role === 'MANAGER' || isTeamLeaderRole;
  const isManagerRole = currentUser.role === 'MANAGER' || isTeamLeaderRole;
  const isAllLeadsScope =
    currentUser.role === 'ADMIN' &&
    searchParams.get('scope')?.toLowerCase() === 'all';
  const rejectedInFlightRef = useRef<Promise<void> | null>(null);
  const hasLoadedFullRejectedRef = useRef<boolean>(false);
  const hasAssignedBadgeCountRef = useRef<boolean>(false);
  const hasManagerLeadsBadgeCountRef = useRef<boolean>(false);
  const hasLoadedProjectsRef = useRef<boolean>(false);
  const rawAssignedEnquiriesMapRef = useRef<Map<string, IEnquiry>>(new Map());
  const rawManagerLeadsMapRef = useRef<Map<string, IEnquiry>>(new Map());

  // Determine initial tab from props or URL query param
  const getInitialTab = useCallback((): LeadTab => {
    if (defaultTab) return defaultTab;
    const tabParam = searchParams.get('tab')?.toLowerCase();
    if ((tabParam === 'manager-leads' || tabParam === 'managers-leads') && isManagerRole) {
      return 'MANAGER_LEADS';
    }
    if (tabParam === 'unassigned' && canAccessUnassigned) return 'UNASSIGNED';
    if (tabParam === 'assigned' && canAccessUnassigned) return 'ACTIVE';
    if (tabParam === 'duplicates' || tabParam === 'duplicate-data') return 'DUPLICATES';
    if (tabParam === 'rejected') return 'REJECTED';
    return 'ACTIVE';
  }, [defaultTab, searchParams, canAccessUnassigned, isManagerRole]);

  const [activeTab, setActiveTab] = useState<LeadTab>(getInitialTab);
  const [stageFilter, setStageFilter] = useState<string>(() => parseStageParam(searchParams.get('stage')));
  const [projectFilter, setProjectFilter] = useState<string>(() => parseProjectParam(searchParams.get('project')));
  const [outcomeQueryFilter, setOutcomeQueryFilter] = useState<string>(
    () => searchParams.get('outcome')?.trim().toUpperCase() || 'ALL'
  );
  const [rejectedClosureParam, setRejectedClosureParam] = useState<RejectedTableOutcomeFilter>(
    () => parseClosureTypeParam(searchParams.get('rejectionReason') || searchParams.get('closureType'))
  );
  const [pipelineStageParam, setPipelineStageParam] = useState<string>(
    () => parsePipelineStageParam(searchParams.get('pipelineStage'))
  );
  const [pipelinePeriodParam, setPipelinePeriodParam] = useState<'today' | 'week' | 'month' | undefined>(
    () => parsePipelinePeriodParam(searchParams.get('period'))
  );
  const isRejectedPipelineDrilldown =
    pipelineStageParam === 'REJECTED' ||
    pipelineStageParam === 'DEAL_LOST' ||
    pipelineStageParam === 'NOT_INTERESTED';
  const isPipelineDrilldown = pipelineStageParam !== 'ALL' && !isRejectedPipelineDrilldown;
  const [availableProjects, setAvailableProjects] = useState<string[]>([]);
  const [isExportingAllLeads, setIsExportingAllLeads] = useState<boolean>(false);
  const exportAllInFlightRef = useRef<boolean>(false);
  const useServerStageLeads =
    canAccessUnassigned ||
    isPipelineDrilldown ||
    stageFilter !== 'ALL' ||
    projectFilter !== 'ALL' ||
    outcomeQueryFilter !== 'ALL';

  useEffect(() => {
    setActiveTab(getInitialTab());
    setStageFilter(parseStageParam(searchParams.get('stage')));
    setProjectFilter(parseProjectParam(searchParams.get('project')));
    setOutcomeQueryFilter(searchParams.get('outcome')?.trim().toUpperCase() || 'ALL');
    setRejectedClosureParam(
      parseClosureTypeParam(searchParams.get('rejectionReason') || searchParams.get('closureType'))
    );
    setPipelineStageParam(parsePipelineStageParam(searchParams.get('pipelineStage')));
    setPipelinePeriodParam(parsePipelinePeriodParam(searchParams.get('period')));
    const originParam = searchParams.get('origin')?.toLowerCase();
    if (originParam === 'automation') setUnassignedSubTab('AUTOMATION');
    else if (originParam === 'manual') setUnassignedSubTab('MANUAL');
  }, [getInitialTab, searchParams]);

  const mergeProjectOptions = useCallback((incoming: string[]) => {
    if (!Array.isArray(incoming) || incoming.length === 0) return;
    setAvailableProjects((prev) => {
      const byLower = new Map<string, string>();
      for (const item of [...prev, ...incoming]) {
        if (typeof item !== 'string') continue;
        const trimmed = item.trim();
        if (!trimmed || trimmed.toUpperCase() === 'ALL') continue;
        const lower = trimmed.toLowerCase();
        if (!byLower.has(lower)) {
          byLower.set(lower, trimmed);
        }
      }
      return Array.from(byLower.values()).sort((a, b) =>
        a.localeCompare(b, undefined, { sensitivity: 'base' })
      );
    });
  }, []);

  // Rejected leads data state
  const [rejectedLeads, setRejectedLeads] = useState<IEnquiry[]>([]);
  const [isLoadingRejected, setIsLoadingRejected] = useState<boolean>(false);
  const [rejectedError, setRejectedError] = useState<string | null>(null);
  const [rejectedTotalCount, setRejectedTotalCount] = useState<number>(0);

  // Unassigned leads server-paginated state (Admin & Manager only) — independent Manual & Automation tabs
  const [unassignedSubTab, setUnassignedSubTab] = useState<'MANUAL' | 'AUTOMATION'>(() => {
    const originParam = searchParams.get('origin')?.toLowerCase();
    if (originParam === 'automation') return 'AUTOMATION';
    if (originParam === 'manual') return 'MANUAL';
    return restoredLeadsState?.unassignedSubTab === 'AUTOMATION' ? 'AUTOMATION' : 'MANUAL';
  });
  const [unassignedCounts, setUnassignedCounts] = useState<{
    total: number;
    manual: number;
    automation: number;
  } | null>(null);
  const [unassignedCountsError, setUnassignedCountsError] = useState<boolean>(false);
  const unassignedCountsSeqRef = useRef<number>(0);
  const [selectedManualIds, setSelectedManualIds] = useState<Set<string>>(new Set());
  const [selectedAutoIds, setSelectedAutoIds] = useState<Set<string>>(new Set());
  const [isExportMenuOpen, setIsExportMenuOpen] = useState<boolean>(false);
  const [isExportingUnassigned, setIsExportingUnassigned] = useState<boolean>(false);
  const exportUnassignedInFlightRef = useRef<boolean>(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const [unassignedLeads, setUnassignedLeads] = useState<IEnquiry[]>([]);
  const [isLoadingUnassigned, setIsLoadingUnassigned] = useState<boolean>(false);
  const [unassignedError, setUnassignedError] = useState<string | null>(null);
  const [unassignedFilteredTotal, setUnassignedFilteredTotal] = useState<number>(0);
  const [unassignedTotalPages, setUnassignedTotalPages] = useState<number>(1);
  const [unassignedPage, setUnassignedPage] = useState<number>(() => Math.max(1, Number(restoredLeadsState?.unassignedPage) || 1));
  const [unassignedLimit, setUnassignedLimit] = useState<number>(() => PAGE_SIZE_OPTIONS.includes(Number(restoredLeadsState?.unassignedLimit)) ? Number(restoredLeadsState?.unassignedLimit) : 10);
  const [unassignedSearch, setUnassignedSearch] = useState<string>(() => restoredLeadsState?.unassignedSearch || '');
  const [debouncedUnassignedSearch, setDebouncedUnassignedSearch] = useState<string>(() => (restoredLeadsState?.unassignedSearch || '').trim());
  const [unassignedReason, setUnassignedReason] = useState<string>(() => restoredLeadsState?.unassignedReason || 'ALL');
  const unassignedFetchSeqRef = useRef<number>(0);

  const defaultAutoFilters: AutomationFilterState = useMemo(
    () => ({
      search: '',
      category: '',
      location: '',
      provider: 'ALL',
      searchEngine: 'ALL',
      verificationStatus: 'ALL',
      fetchedDateFrom: '',
      fetchedDateTo: '',
      importedDateFrom: '',
      importedDateTo: '',
    }),
    []
  );
  const [autoUnassignedLeads, setAutoUnassignedLeads] = useState<IEnquiry[]>([]);
  const [isLoadingAutoUnassigned, setIsLoadingAutoUnassigned] = useState<boolean>(false);
  const [autoUnassignedError, setAutoUnassignedError] = useState<string | null>(null);
  const [autoUnassignedFilteredTotal, setAutoUnassignedFilteredTotal] = useState<number>(0);
  const [autoUnassignedTotalPages, setAutoUnassignedTotalPages] = useState<number>(1);
  const [autoUnassignedPage, setAutoUnassignedPage] = useState<number>(() => Math.max(1, Number(restoredLeadsState?.autoUnassignedPage) || 1));
  const [autoUnassignedLimit, setAutoUnassignedLimit] = useState<number>(() => PAGE_SIZE_OPTIONS.includes(Number(restoredLeadsState?.autoUnassignedLimit)) ? Number(restoredLeadsState?.autoUnassignedLimit) : 10);
  const [autoFilters, setAutoFilters] = useState<AutomationFilterState>(() => ({
    search: restoredLeadsState?.autoFilters?.search || '',
    category: restoredLeadsState?.autoFilters?.category || '',
    location: restoredLeadsState?.autoFilters?.location || '',
    provider: restoredLeadsState?.autoFilters?.provider || 'ALL',
    searchEngine: restoredLeadsState?.autoFilters?.searchEngine || 'ALL',
    verificationStatus: restoredLeadsState?.autoFilters?.verificationStatus || 'ALL',
    fetchedDateFrom: restoredLeadsState?.autoFilters?.fetchedDateFrom || '',
    fetchedDateTo: restoredLeadsState?.autoFilters?.fetchedDateTo || '',
    importedDateFrom: restoredLeadsState?.autoFilters?.importedDateFrom || '',
    importedDateTo: restoredLeadsState?.autoFilters?.importedDateTo || '',
  }));
  const [debouncedAutoSearch, setDebouncedAutoSearch] = useState<string>(() => (restoredLeadsState?.autoFilters?.search || '').trim());
  const autoFetchSeqRef = useRef<number>(0);
  const [automationPoolCount, setAutomationPoolCount] = useState<number | null>(null);
  const [isExportingPool, setIsExportingPool] = useState<boolean>(false);
  const [isPrintingPool, setIsPrintingPool] = useState<boolean>(false);

  // Assigned leads server-paginated state (Admin & Manager only)
  const [assignedLeads, setAssignedLeads] = useState<NewLeadItem[]>([]);
  const [isLoadingAssigned, setIsLoadingAssigned] = useState<boolean>(false);
  const [assignedError, setAssignedError] = useState<string | null>(null);
  const [assignedTotalCount, setAssignedTotalCount] = useState<number>(0);
  const [assignedFilteredTotal, setAssignedFilteredTotal] = useState<number>(0);
  const [assignedTotalPages, setAssignedTotalPages] = useState<number>(1);
  const [assignedPage, setAssignedPage] = useState<number>(() => Math.max(1, Number(restoredLeadsState?.assignedPage) || 1));
  const [assignedLimit, setAssignedLimit] = useState<number>(() => PAGE_SIZE_OPTIONS.includes(Number(restoredLeadsState?.assignedLimit)) ? Number(restoredLeadsState?.assignedLimit) : 10);
  const [assignedTableResetNonce, setAssignedTableResetNonce] = useState<number>(0);
  const [assignedManagerFilter, setAssignedManagerFilter] = useState<string>(() => {
    const saved = restoredLeadsState?.assignedManagerFilter;
    // Normalize legacy saved state where Admin ID was stored as Manager filter
    if (saved && currentUser.role === 'ADMIN' && saved === currentUser.id) {
      return 'ALL';
    }
    return saved || 'ALL';
  });
  const [assignedTeamLeaderFilter, setAssignedTeamLeaderFilter] = useState<string>(
    () => restoredLeadsState?.assignedTeamLeaderFilter || 'ALL'
  );
  const [assignedAgentFilter, setAssignedAgentFilter] = useState<string>(
    () => restoredLeadsState?.assignedAgentFilter || 'ALL'
  );
  const [sortMode, setSortMode] = useState<'UPLOAD_ORDER' | 'RECENTLY_UPDATED'>(() => restoredLeadsState?.sortMode === 'RECENTLY_UPDATED' ? 'RECENTLY_UPDATED' : 'UPLOAD_ORDER');
  const [dateFieldFilter, setDateFieldFilter] = useState<'createdAt' | 'updatedAt'>(() => restoredLeadsState?.dateFieldFilter === 'updatedAt' ? 'updatedAt' : 'createdAt');
  const [startDateFilter, setStartDateFilter] = useState<string>(() => restoredLeadsState?.startDateFilter || '');
  const [endDateFilter, setEndDateFilter] = useState<string>(() => restoredLeadsState?.endDateFilter || '');
  const [hierarchyOptions, setHierarchyOptions] = useState<HierarchyDirectoryOptions>({
    rootRole:
      currentUser.role === 'ADMIN'
        ? 'ADMIN'
        : currentUser.role === 'MANAGER'
        ? 'MANAGER'
        : 'TEAM_LEADER',
    rootId: currentUser.id,
    managers: [],
    teamLeaders: [],
    salesAgents: [],
  });
  const [quickLogUnassignedLead, setQuickLogUnassignedLead] = useState<NewLeadItem | null>(null);
  const assignedFetchSeqRef = useRef<number>(0);

  // Team Leader's Leads / Manager's Leads server-paginated state (scoped strictly to current assignee)
  const [managerLeads, setManagerLeads] = useState<NewLeadItem[]>([]);
  const [isLoadingManagerLeads, setIsLoadingManagerLeads] = useState<boolean>(false);
  const [managerLeadsError, setManagerLeadsError] = useState<string | null>(null);
  const [managerLeadsTotalCount, setManagerLeadsTotalCount] = useState<number>(0);
  const [managerLeadsFilteredTotal, setManagerLeadsFilteredTotal] = useState<number>(0);
  const [managerLeadsTotalPages, setManagerLeadsTotalPages] = useState<number>(1);
  const [managerLeadsPage, setManagerLeadsPage] = useState<number>(() => Math.max(1, Number(restoredLeadsState?.managerLeadsPage) || 1));
  const [managerLeadsLimit, setManagerLeadsLimit] = useState<number>(() => PAGE_SIZE_OPTIONS.includes(Number(restoredLeadsState?.managerLeadsLimit)) ? Number(restoredLeadsState?.managerLeadsLimit) : 10);
  const [managerLeadsSearch, setManagerLeadsSearch] = useState<string>(() => restoredLeadsState?.managerLeadsSearch || '');
  const [debouncedManagerLeadsSearch, setDebouncedManagerLeadsSearch] = useState<string>(() => (restoredLeadsState?.managerLeadsSearch || '').trim());
  const [managerLeadsStageFilter, setManagerLeadsStageFilter] = useState<string>(() => restoredLeadsState?.managerLeadsStageFilter || 'ALL');
  const [managerLeadsProjectFilter, setManagerLeadsProjectFilter] = useState<string>(() => restoredLeadsState?.managerLeadsProjectFilter || 'ALL');
  const [managerLeadsSortMode, setManagerLeadsSortMode] = useState<'UPLOAD_ORDER' | 'RECENTLY_UPDATED'>(() => restoredLeadsState?.managerLeadsSortMode === 'RECENTLY_UPDATED' ? 'RECENTLY_UPDATED' : 'UPLOAD_ORDER');
  const [managerLeadsDateFieldFilter, setManagerLeadsDateFieldFilter] = useState<'createdAt' | 'updatedAt'>(() => restoredLeadsState?.managerLeadsDateFieldFilter === 'updatedAt' ? 'updatedAt' : 'createdAt');
  const [managerLeadsStartDateFilter, setManagerLeadsStartDateFilter] = useState<string>(() => restoredLeadsState?.managerLeadsStartDateFilter || '');
  const [managerLeadsEndDateFilter, setManagerLeadsEndDateFilter] = useState<string>(() => restoredLeadsState?.managerLeadsEndDateFilter || '');
  const managerLeadsFetchSeqRef = useRef<number>(0);

  // Persist Leads pagination, search, and filter state for step-by-step Back restoration
  useEffect(() => {
    saveViewState(leadsStateKey, {
      assignedPage,
      assignedLimit,
      assignedManagerFilter,
      assignedTeamLeaderFilter,
      assignedAgentFilter,
      sortMode,
      dateFieldFilter,
      startDateFilter,
      endDateFilter,
      unassignedPage,
      unassignedLimit,
      unassignedSearch,
      unassignedReason,
      unassignedSubTab,
      autoUnassignedPage,
      autoUnassignedLimit,
      autoFilters,
      managerLeadsPage,
      managerLeadsLimit,
      managerLeadsSearch,
      managerLeadsStageFilter,
      managerLeadsProjectFilter,
      managerLeadsSortMode,
      managerLeadsDateFieldFilter,
      managerLeadsStartDateFilter,
      managerLeadsEndDateFilter,
    });
  }, [
    saveViewState,
    leadsStateKey,
    assignedPage,
    assignedLimit,
    assignedManagerFilter,
    assignedTeamLeaderFilter,
    assignedAgentFilter,
    sortMode,
    dateFieldFilter,
    startDateFilter,
    endDateFilter,
    unassignedPage,
    unassignedLimit,
    unassignedSearch,
    unassignedReason,
    unassignedSubTab,
    autoUnassignedPage,
    autoUnassignedLimit,
    autoFilters,
    managerLeadsPage,
    managerLeadsLimit,
    managerLeadsSearch,
    managerLeadsStageFilter,
    managerLeadsProjectFilter,
    managerLeadsSortMode,
    managerLeadsDateFieldFilter,
    managerLeadsStartDateFilter,
    managerLeadsEndDateFilter,
  ]);

  const prevServerFiltersRef = useRef<{ stage: string; project: string }>({
    stage: stageFilter,
    project: projectFilter,
  });

  useEffect(() => {
    if (
      prevServerFiltersRef.current.stage !== stageFilter ||
      prevServerFiltersRef.current.project !== projectFilter
    ) {
      prevServerFiltersRef.current = { stage: stageFilter, project: projectFilter };
      setAssignedPage(1);
    }
  }, [stageFilter, projectFilter]);

  // Duplicate count state for tab badge
  const [duplicateCount, setDuplicateCount] = useState<number>(0);

  // Assignment Modal state
  const [isAssignModalOpen, setIsAssignModalOpen] = useState<boolean>(false);
  const [leadsToAssign, setLeadsToAssign] = useState<IEnquiry[]>([]);
  const [isAssignReassignment, setIsAssignReassignment] = useState<boolean>(false);

  const handleSalesProjectsLoaded = useCallback(
    (projects: string[]) => {
      hasLoadedProjectsRef.current = true;
      mergeProjectOptions(projects);
    },
    [mergeProjectOptions]
  );

  const {
    newLeads,
    isLoadingLeads,
    leadsError,
    isDemoMode,
    refreshLeads
  } = useSalesDashboard({
    enabled: !canAccessUnassigned && stageFilter === 'ALL' && projectFilter === 'ALL',
    includeSummary: false,
    includeProjects: true,
    onProjectsLoaded: handleSalesProjectsLoaded,
  });

  // Debounce unassigned & manager leads searches
  useEffect(() => {
    const timer = setTimeout(() => {
      const normalized = unassignedSearch.trim();
      setDebouncedUnassignedSearch((prev) => {
        if (prev !== normalized) {
          setUnassignedPage(1);
        }
        return normalized;
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [unassignedSearch]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const normalized = autoFilters.search.trim();
      setDebouncedAutoSearch((prev) => {
        if (prev !== normalized) {
          setAutoUnassignedPage(1);
        }
        return normalized;
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [autoFilters.search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const normalized = managerLeadsSearch.trim();
      setDebouncedManagerLeadsSearch((prev) => {
        if (prev !== normalized) {
          setManagerLeadsPage(1);
        }
        return normalized;
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [managerLeadsSearch]);

  // Fetch real persisted rejected / lost enquiries from backend (badgeOnly=true loads only total count)
  const fetchRejectedLeads = useCallback(async (badgeOnly = false) => {
    if (rejectedInFlightRef.current) {
      return rejectedInFlightRef.current;
    }
    const run = (async () => {
      if (!badgeOnly) {
        setIsLoadingRejected(true);
      }
      setRejectedError(null);
      try {
        const res = await enquiryService.getEnquiries(
          isRejectedPipelineDrilldown
            ? {
                pipelineStage: pipelineStageParam,
                period: pipelinePeriodParam,
                limit: badgeOnly ? 1 : 100,
              }
            : {
                status: 'CLOSED',
                rejected: true,
                limit: badgeOnly ? 1 : 100,
              }
        );

        if (res.success && res.data) {
          if (!badgeOnly) {
            setRejectedLeads(res.data.enquiries || []);
            hasLoadedFullRejectedRef.current = true;
          }
          const total = res.data.pagination?.total ?? res.data.pagination?.totalCount ?? (res.data.enquiries || []).length;
          setRejectedTotalCount(total);
        } else if (!badgeOnly) {
          setRejectedError(res.message || 'Failed to load rejected leads.');
        }
      } catch (err: unknown) {
        if (!badgeOnly) {
          setRejectedError(err instanceof Error ? err.message : 'Error fetching rejected leads.');
        }
      } finally {
        rejectedInFlightRef.current = null;
        if (!badgeOnly) {
          setIsLoadingRejected(false);
        }
      }
    })();
    rejectedInFlightRef.current = run;
    return run;
  }, [isRejectedPipelineDrilldown, pipelineStageParam, pipelinePeriodParam]);

  // Fetch authoritative role-scoped hierarchy directory (never derived from paginated leads;
  // includes active employees with zero leads and full direct + nested reporting relationships).
  const fetchFilterMeta = useCallback(async () => {
    if (!canAccessUnassigned) return;
    try {
      const res = await enquiryService.getHierarchyFilterOptions();
      if (res.success && res.data) {
        setHierarchyOptions(res.data);
        // Defensively clear any restored filter ID that is no longer inside authorized options
        if (currentUser.role === 'ADMIN') {
          setAssignedManagerFilter((prev) =>
            prev === 'ALL' || res.data!.managers.some((m) => m.id === prev) ? prev : 'ALL'
          );
          setAssignedTeamLeaderFilter((prev) =>
            prev === 'ALL' || res.data!.teamLeaders.some((tl) => tl.id === prev) ? prev : 'ALL'
          );
        } else if (currentUser.role === 'MANAGER') {
          setAssignedTeamLeaderFilter((prev) =>
            prev === 'ALL' || res.data!.teamLeaders.some((tl) => tl.id === prev) ? prev : 'ALL'
          );
        }
        setAssignedAgentFilter((prev) =>
          prev === 'ALL' || res.data!.salesAgents.some((s) => s.id === prev) ? prev : 'ALL'
        );
      }
    } catch {
      // Non-fatal metadata fetch error
    }
  }, [canAccessUnassigned, currentUser.role]);

  // Defensive client-side guard ensuring Assigned Leads rows always have a real assigned user
  const hasValidAssignedUser = (enquiry: IEnquiry): boolean => {
    return Boolean(extractEnquiryAssigneeId(enquiry));
  };

  // Defensive client-side guard ensuring Own Leads rows are strictly held by the logged-in TL/Manager
  const matchesManagerLeadScope = useCallback(
    (enquiry: IEnquiry): boolean => {
      const currentId = String(
        currentUser.id || (currentUser as any)._id || (currentUser as any).userId || ''
      )
        .trim()
        .toLowerCase();
      if (!currentId) return false;
      const assigneeId = extractEnquiryAssigneeId(enquiry).toLowerCase();
      return Boolean(assigneeId) && assigneeId === currentId;
    },
    [currentUser]
  );

  // Defensive client-side guard ensuring Assigned Leads strictly contain assigned hierarchy members (excluding TL/Manager self)
  const matchesAssignedLeadScope = useCallback(
    (enquiry: IEnquiry): boolean => {
      if (isAllLeadsScope || isPipelineDrilldown) return true;
      const assigneeId = extractEnquiryAssigneeId(enquiry).toLowerCase();
      if (!assigneeId) return false;
      if (!isManagerRole) return true;
      const currentId = String(
        currentUser.id || (currentUser as any)._id || (currentUser as any).userId || ''
      )
        .trim()
        .toLowerCase();
      return Boolean(currentId) && assigneeId !== currentId;
    },
    [currentUser, isManagerRole, isAllLeadsScope, isPipelineDrilldown]
  );

  // Shared query params for Team Leader's Leads / Manager's Leads listing & export
  const buildManagerLeadsFilterParams = useCallback(
    (stageOverride?: string) => {
      const activeStage = stageOverride ?? managerLeadsStageFilter;
      const isDealDoneStage = activeStage === 'DEAL_DONE';
      return {
        managerLeadsOnly: true,
        ...(isDealDoneStage
          ? { completedDeals: true, excludeCompletedDeals: false }
          : { status: 'ACTIVE' as const, excludeCompletedDeals: true }),
      };
    },
    [managerLeadsStageFilter]
  );

  const applyUnassignedCounts = useCallback(
    (
      uc: { total: number; manual: number; automation: number } | undefined | null,
      seq: number,
    ) => {
      if (seq < unassignedCountsSeqRef.current) return;
      if (
        uc &&
        typeof uc.total === 'number' &&
        typeof uc.manual === 'number' &&
        typeof uc.automation === 'number'
      ) {
        unassignedCountsSeqRef.current = seq;
        setUnassignedCounts({
          total: uc.total,
          manual: uc.manual,
          automation: uc.automation,
        });
        setUnassignedCountsError(false);
      } else {
        setUnassignedCountsError(true);
      }
    },
    [],
  );

  // Restore saved scroll position when returning to Unassigned Leads from Lead Details
  const hasRestoredScrollRef = useRef<boolean>(false);
  useEffect(() => {
    if (
      !hasRestoredScrollRef.current &&
      activeTab === 'UNASSIGNED' &&
      !isLoadingUnassigned &&
      !isLoadingAutoUnassigned &&
      typeof restoredLeadsState?.unassignedScrollY === 'number' &&
      restoredLeadsState.unassignedScrollY > 0
    ) {
      hasRestoredScrollRef.current = true;
      window.scrollTo({ top: restoredLeadsState.unassignedScrollY, behavior: 'auto' });
    }
  }, [activeTab, isLoadingUnassigned, isLoadingAutoUnassigned, restoredLeadsState?.unassignedScrollY]);

  // Close Export Excel dropdown on outside click or Escape
  useEffect(() => {
    if (!isExportMenuOpen) return;
    const onDocClick = (ev: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(ev.target as Node)) {
        setIsExportMenuOpen(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setIsExportMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isExportMenuOpen]);

  // Fetch exact independent tab badge counts via lightweight limit=1 queries
  const fetchTabBadgeCounts = useCallback(
    async (opts?: {
      includeAssigned?: boolean;
      includeUnassigned?: boolean;
      includeManagerLeads?: boolean;
    }) => {
      if (!canAccessUnassigned) return;
      const includeAssigned = opts?.includeAssigned ?? true;
      const includeUnassigned = opts?.includeUnassigned ?? true;
      const includeManagerLeads = Boolean(isManagerRole && (opts?.includeManagerLeads ?? true));
      if (!includeAssigned && !includeUnassigned && !includeManagerLeads) return;
      const countSeq = includeUnassigned ? ++unassignedCountsSeqRef.current : 0;
      try {
        const [assignedBadgeRes, unassignedBadgeRes, managerLeadsBadgeRes, poolCountRes] = await Promise.all([
          includeAssigned
            ? enquiryService.getEnquiries({
                assignedOnly: true,
                unassigned: false,
                status: 'ACTIVE',
                excludeCompletedDeals: true,
                page: 1,
                limit: 1,
              })
            : Promise.resolve(null),
          includeUnassigned
            ? enquiryService.getEnquiries({
                unassigned: true,
                assignedOnly: false,
                status: 'ACTIVE',
                excludeCompletedDeals: true,
                page: 1,
                limit: 1,
              })
            : Promise.resolve(null),
          includeManagerLeads
            ? enquiryService.getEnquiries({
                managerLeadsOnly: true,
                status: 'ACTIVE',
                excludeCompletedDeals: true,
                page: 1,
                limit: 1,
              })
            : Promise.resolve(null),
          currentUser.role === 'ADMIN' && includeUnassigned
            ? leadAutomationService.getCallingPoolCount().catch(() => null)
            : Promise.resolve(null),
        ]);

        if (poolCountRes && poolCountRes.success && poolCountRes.data) {
          setAutomationPoolCount(poolCountRes.data.unconverted);
        }

        if (assignedBadgeRes?.success && assignedBadgeRes.data) {
          const total =
            assignedBadgeRes.data.pagination?.total ??
            assignedBadgeRes.data.pagination?.totalCount ??
            0;
          hasAssignedBadgeCountRef.current = true;
          setAssignedTotalCount(total);
        }
        if (unassignedBadgeRes?.success && unassignedBadgeRes.data) {
          applyUnassignedCounts(unassignedBadgeRes.data.unassignedCounts, countSeq);
        } else if (includeUnassigned && unassignedBadgeRes && !unassignedBadgeRes.success) {
          if (countSeq >= unassignedCountsSeqRef.current) {
            setUnassignedCountsError(true);
          }
        }
        if (managerLeadsBadgeRes?.success && managerLeadsBadgeRes.data) {
          const total =
            managerLeadsBadgeRes.data.pagination?.total ??
            managerLeadsBadgeRes.data.pagination?.totalCount ??
            0;
          hasManagerLeadsBadgeCountRef.current = true;
          setManagerLeadsTotalCount(total);
        }
      } catch {
        if (includeUnassigned && countSeq >= unassignedCountsSeqRef.current) {
          setUnassignedCountsError(true);
        }
      }
    },
    [canAccessUnassigned, isManagerRole, applyUnassignedCounts]
  );

  // Fetch Manual unassigned leads from backend (strict origin=MANUAL separation)
  const fetchUnassignedLeads = useCallback(async () => {
    if (!canAccessUnassigned) return;
    const reqSeq = ++unassignedFetchSeqRef.current;
    const countSeq = ++unassignedCountsSeqRef.current;
    setIsLoadingUnassigned(true);
    setUnassignedError(null);
    try {
      const res = await enquiryService.getEnquiries({
        unassigned: true,
        assignedOnly: false,
        leadOrigin: 'MANUAL',
        status: 'ACTIVE',
        excludeCompletedDeals: true,
        page: unassignedPage,
        limit: unassignedLimit,
        search: debouncedUnassignedSearch || undefined,
        unassignedReason: unassignedReason !== 'ALL' ? unassignedReason : undefined,
        sortBy: sortMode === 'RECENTLY_UPDATED' ? 'updatedAt' : 'createdAt',
        sortOrder: 'desc',
        dateField: startDateFilter || endDateFilter ? dateFieldFilter : undefined,
        startDate: startDateFilter || undefined,
        endDate: endDateFilter || undefined,
      });

      if (reqSeq !== unassignedFetchSeqRef.current) return;

      if (res.success && res.data) {
        const rawRows = res.data.enquiries || [];
        const rows = rawRows.filter((e) => !hasValidAssignedUser(e) && !isAutomationEnquiry(e));
        const serverTotal =
          res.data.pagination?.total ??
          res.data.pagination?.totalCount ??
          rows.length;
        const effectiveTotal =
          rawRows.length !== rows.length ? rows.length : serverTotal;
        const computedTotalPages =
          effectiveTotal === 0
            ? 1
            : (res.data.pagination?.totalPages ??
              Math.max(1, Math.ceil(effectiveTotal / unassignedLimit)));

        if (rows.length === 0 && effectiveTotal > 0 && unassignedPage > computedTotalPages && computedTotalPages >= 1) {
          setUnassignedPage(computedTotalPages);
          return;
        }

        setUnassignedLeads(rows);
        setUnassignedFilteredTotal(effectiveTotal);
        setUnassignedTotalPages(Math.max(1, computedTotalPages));
        applyUnassignedCounts(res.data.unassignedCounts, countSeq);
      } else {
        setUnassignedError(res.message || 'Failed to load unassigned manual leads.');
        if (countSeq >= unassignedCountsSeqRef.current) setUnassignedCountsError(true);
      }
    } catch (err: unknown) {
      if (reqSeq === unassignedFetchSeqRef.current) {
        setUnassignedError(err instanceof Error ? err.message : 'Error fetching unassigned leads.');
        if (countSeq >= unassignedCountsSeqRef.current) setUnassignedCountsError(true);
      }
    } finally {
      if (reqSeq === unassignedFetchSeqRef.current) {
        setIsLoadingUnassigned(false);
      }
    }
  }, [
    canAccessUnassigned,
    unassignedPage,
    unassignedLimit,
    debouncedUnassignedSearch,
    unassignedReason,
    sortMode,
    dateFieldFilter,
    startDateFilter,
    endDateFilter,
    applyUnassignedCounts,
  ]);

  // Fetch Automation Leads directly from the separated AutomationProspect calling pool (Admin-only).
  // Never queries CRM Enquiry documents and never mixes into the parent Unassigned Leads badge.
  const fetchAutoUnassignedLeads = useCallback(async () => {
    if (!canAccessUnassigned) return;
    const reqSeq = ++autoFetchSeqRef.current;
    setIsLoadingAutoUnassigned(true);
    setAutoUnassignedError(null);
    try {
      if (currentUser.role === 'ADMIN') {
        const res = await leadAutomationService.listCallingPool({
          search: debouncedAutoSearch || undefined,
          category: autoFilters.category.trim() || undefined,
          location: autoFilters.location.trim() || undefined,
          provider: autoFilters.provider !== 'ALL' ? autoFilters.provider : undefined,
          searchEngine: autoFilters.searchEngine !== 'ALL' ? autoFilters.searchEngine : undefined,
          verificationStatus:
            autoFilters.verificationStatus !== 'ALL' ? autoFilters.verificationStatus : undefined,
          conversionStatus: autoFilters.callingStatus || 'UNCONVERTED',
          dateFrom: autoFilters.fetchedDateFrom || undefined,
          dateTo: autoFilters.fetchedDateTo || undefined,
          poolDateFrom: autoFilters.importedDateFrom || undefined,
          poolDateTo: autoFilters.importedDateTo || undefined,
          sortMode: sortMode === 'RECENTLY_UPDATED' ? 'LATEST' : 'MIXED',
          page: autoUnassignedPage,
          limit: autoUnassignedLimit,
        });

        if (reqSeq !== autoFetchSeqRef.current) return;

        if (res.success && res.data) {
          const mappedRows: IEnquiry[] = (res.data.items || []).map((p: AutomationProspectRecord) => {
            const id = String(p._id || p.id || '');
            return {
              id,
              _id: id,
              name: p.businessName || p.contactName || 'Business Contact',
              mobile: p.originalPhone || p.normalizedPhone || '',
              normalizedMobile: p.normalizedPhone || '',
              email: p.email || undefined,
              source: p.provider || 'SerpApi',
              status: 'ACTIVE',
              isActive: true,
              leadOrigin: 'AUTOMATION',
              assignedTo: null,
              conversionStatus: p.conversionStatus || 'UNCONVERTED',
              convertedEnquiryId: p.convertedEnquiryId || null,
              automationMetadata: {
                provider: p.provider,
                searchEngine: p.searchEngineLabel || p.searchEngine,
                prospectId: id,
                businessName: p.businessName,
                businessCategory: p.businessCategory || p.normalizedCategoryLabel,
                businessAddress: p.businessAddress,
                businessLocality: p.businessLocality,
                city: p.city,
                state: p.state,
                website: p.website,
                googleMapsUrl: p.googleMapsUrl,
                originalSourceUrl: p.originalSourceUrl,
                searchKeyword: p.searchKeyword,
                searchLocation: p.searchLocation,
                requestedLocation: p.searchLocation,
                originalPhone: p.originalPhone,
                fetchedAt: p.fetchedAt,
                importedAt: p.addedToPoolAt || p.fetchedAt,
                verificationStatus: p.verificationStatus,
                rating: p.rating,
                reviewCount: p.reviewCount,
                email: p.email,
              },
              createdAt: p.addedToPoolAt || p.fetchedAt,
              updatedAt: p.addedToPoolAt || p.fetchedAt,
            } as unknown as IEnquiry;
          });
          setAutoUnassignedLeads(mappedRows);
          setAutoUnassignedFilteredTotal(res.data.total ?? mappedRows.length);
          setAutoUnassignedTotalPages(Math.max(1, res.data.totalPages || 1));
          if (typeof res.data.poolTotal === 'number') {
            setAutomationPoolCount(res.data.poolTotal);
          }
        } else {
          setAutoUnassignedError(res.message || 'Failed to load automation calling pool.');
        }
        return;
      }

      // Non-Admin supervisors retain empty list without access to the Admin prospect pool
      setAutoUnassignedLeads([]);
      setAutoUnassignedFilteredTotal(0);
      setAutoUnassignedTotalPages(1);
    } catch (err: unknown) {
      if (reqSeq === autoFetchSeqRef.current) {
        setAutoUnassignedError(err instanceof Error ? err.message : 'Error fetching automation leads.');
      }
    } finally {
      if (reqSeq === autoFetchSeqRef.current) {
        setIsLoadingAutoUnassigned(false);
      }
    }
  }, [
    canAccessUnassigned,
    currentUser.role,
    autoUnassignedPage,
    autoUnassignedLimit,
    debouncedAutoSearch,
    autoFilters.category,
    autoFilters.location,
    autoFilters.provider,
    autoFilters.searchEngine,
    autoFilters.verificationStatus,
    autoFilters.callingStatus,
    autoFilters.fetchedDateFrom,
    autoFilters.fetchedDateTo,
    autoFilters.importedDateFrom,
    autoFilters.importedDateTo,
    sortMode,
  ]);

  // Fetch assigned active pipeline leads from backend (strict DB filtering & server pagination)
  const fetchAssignedLeads = useCallback(async () => {
    if (
      !canAccessUnassigned &&
      stageFilter === 'ALL' &&
      projectFilter === 'ALL' &&
      outcomeQueryFilter === 'ALL'
    ) {
      return;
    }
    const reqSeq = ++assignedFetchSeqRef.current;
    setIsLoadingAssigned(true);
    setAssignedError(null);
    const isDealDoneStage = stageFilter === 'DEAL_DONE';
    const useUnrestrictedAllScope =
      isPipelineDrilldown ||
      (isAllLeadsScope && stageFilter === 'ALL' && outcomeQueryFilter === 'ALL');
    const hasFilters =
      useUnrestrictedAllScope ||
      stageFilter !== 'ALL' ||
      projectFilter !== 'ALL' ||
      outcomeQueryFilter !== 'ALL' ||
      (currentUser.role === 'ADMIN' && assignedManagerFilter !== 'ALL') ||
      ((currentUser.role === 'ADMIN' || currentUser.role === 'MANAGER') &&
        assignedTeamLeaderFilter !== 'ALL') ||
      assignedAgentFilter !== 'ALL' ||
      Boolean(startDateFilter) ||
      Boolean(endDateFilter);
    try {
      const [res, badgeRes] = await Promise.all([
        enquiryService.getEnquiries({
          assignedOnly: !useUnrestrictedAllScope,
          unassigned: false,
          ...(isPipelineDrilldown
            ? {
                pipelineStage: pipelineStageParam,
                period: pipelinePeriodParam,
                excludeCompletedDeals: false,
              }
            : useUnrestrictedAllScope
            ? { excludeCompletedDeals: false }
            : isDealDoneStage
            ? { completedDeals: true, excludeCompletedDeals: false }
            : { status: 'ACTIVE', excludeCompletedDeals: true }),
          currentStage: !isPipelineDrilldown && stageFilter !== 'ALL' ? stageFilter : undefined,
          project: projectFilter !== 'ALL' ? projectFilter : undefined,
          lastFollowUpOutcome:
            outcomeQueryFilter !== 'ALL' ? outcomeQueryFilter : undefined,
          includeProjects: !hasLoadedProjectsRef.current ? true : undefined,
          page: assignedPage,
          limit: assignedLimit,
          managerId:
            currentUser.role === 'ADMIN' &&
            assignedManagerFilter !== 'ALL' &&
            assignedManagerFilter !== currentUser.id
              ? assignedManagerFilter
              : undefined,
          teamLeaderId:
            (currentUser.role === 'ADMIN' || currentUser.role === 'MANAGER') &&
            assignedTeamLeaderFilter !== 'ALL'
              ? assignedTeamLeaderFilter
              : undefined,
          assignedTo:
            assignedAgentFilter !== 'ALL' ? assignedAgentFilter : undefined,
          sortBy: sortMode === 'RECENTLY_UPDATED' ? 'updatedAt' : 'createdAt',
          sortOrder: 'desc',
          dateField: startDateFilter || endDateFilter ? dateFieldFilter : undefined,
          startDate: startDateFilter || undefined,
          endDate: endDateFilter || undefined,
        }),
        canAccessUnassigned && hasFilters && !hasAssignedBadgeCountRef.current
          ? enquiryService.getEnquiries({
              assignedOnly: true,
              unassigned: false,
              status: 'ACTIVE',
              excludeCompletedDeals: true,
              page: 1,
              limit: 1,
            })
          : Promise.resolve(null),
      ]);

      if (reqSeq !== assignedFetchSeqRef.current) return;

      if (res.success && res.data) {
        if (Array.isArray((res.data as any).availableProjects)) {
          hasLoadedProjectsRef.current = true;
          mergeProjectOptions((res.data as any).availableProjects);
        }

        const rawRows = res.data.enquiries || [];
        // Defensive client-side guard: never display unassigned leads or TL/Manager self-owned leads inside Assigned Leads
        const rows = rawRows.filter(matchesAssignedLeadScope);
        const serverTotal =
          res.data.pagination?.total ??
          res.data.pagination?.totalCount ??
          rows.length;
        const droppedOnPage = rawRows.length - rows.length;
        const effectiveTotal =
          rawRows.length > 0 && rows.length === 0
            ? 0
            : droppedOnPage > 0 && serverTotal === rawRows.length
            ? rows.length
            : serverTotal;
        const computedTotalPages =
          effectiveTotal === 0
            ? 1
            : (res.data.pagination?.totalPages ??
              Math.max(1, Math.ceil(effectiveTotal / assignedLimit)));

        if (rawRows.length === 0 && effectiveTotal > 0 && assignedPage > computedTotalPages && computedTotalPages >= 1) {
          setAssignedPage(computedTotalPages);
          return;
        }

        rows.forEach((e) => {
          const eid = e.id || (e as any)._id;
          if (eid) {
            rawAssignedEnquiriesMapRef.current.set(eid.toString(), e);
          }
        });
        const srOffset = (assignedPage - 1) * assignedLimit;
        setAssignedLeads(
          rows.map((e, idx) => mapAssignedEnquiryRow(e, idx, srOffset))
        );
        setAssignedFilteredTotal(rawRows.length !== rows.length ? rows.length : effectiveTotal);
        setAssignedTotalPages(Math.max(1, computedTotalPages));

        if (hasFilters) {
          if (badgeRes?.success && badgeRes.data) {
            const unfilteredTotal =
              badgeRes.data.pagination?.total ??
              badgeRes.data.pagination?.totalCount ??
              effectiveTotal;
            hasAssignedBadgeCountRef.current = true;
            setAssignedTotalCount(unfilteredTotal);
          } else if (!canAccessUnassigned && !hasAssignedBadgeCountRef.current) {
            setAssignedTotalCount(effectiveTotal);
          }
        } else {
          hasAssignedBadgeCountRef.current = true;
          setAssignedTotalCount(effectiveTotal);
        }
      } else {
        setAssignedError(res.message || 'Failed to load assigned leads.');
      }
    } catch (err: unknown) {
      if (reqSeq === assignedFetchSeqRef.current) {
        setAssignedError(err instanceof Error ? err.message : 'Error fetching assigned leads.');
      }
    } finally {
      if (reqSeq === assignedFetchSeqRef.current) {
        setIsLoadingAssigned(false);
      }
    }
  }, [
    canAccessUnassigned,
    currentUser.role,
    stageFilter,
    projectFilter,
    outcomeQueryFilter,
    assignedPage,
    assignedLimit,
    assignedManagerFilter,
    assignedTeamLeaderFilter,
    assignedAgentFilter,
    sortMode,
    dateFieldFilter,
    startDateFilter,
    endDateFilter,
    isAllLeadsScope,
    isPipelineDrilldown,
    pipelineStageParam,
    pipelinePeriodParam,
    matchesAssignedLeadScope,
    mergeProjectOptions,
  ]);

  // Fetch leads currently assigned directly to the logged-in Team Leader or Manager
  const fetchManagerLeads = useCallback(async () => {
    if (!isManagerRole) return;
    const reqSeq = ++managerLeadsFetchSeqRef.current;
    setIsLoadingManagerLeads(true);
    setManagerLeadsError(null);
    const hasFilters =
      Boolean(debouncedManagerLeadsSearch) ||
      managerLeadsStageFilter !== 'ALL' ||
      managerLeadsProjectFilter !== 'ALL' ||
      Boolean(managerLeadsStartDateFilter) ||
      Boolean(managerLeadsEndDateFilter);
    try {
      const [res, badgeRes] = await Promise.all([
        enquiryService.getEnquiries({
          ...buildManagerLeadsFilterParams(),
          currentStage:
            managerLeadsStageFilter !== 'ALL' ? managerLeadsStageFilter : undefined,
          project:
            managerLeadsProjectFilter !== 'ALL' ? managerLeadsProjectFilter : undefined,
          search: debouncedManagerLeadsSearch || undefined,
          includeProjects: !hasLoadedProjectsRef.current ? true : undefined,
          page: managerLeadsPage,
          limit: managerLeadsLimit,
          sortBy:
            managerLeadsSortMode === 'RECENTLY_UPDATED' ? 'updatedAt' : 'createdAt',
          sortOrder: 'desc',
          dateField:
            managerLeadsStartDateFilter || managerLeadsEndDateFilter
              ? managerLeadsDateFieldFilter
              : undefined,
          startDate: managerLeadsStartDateFilter || undefined,
          endDate: managerLeadsEndDateFilter || undefined,
        }),
        hasFilters && !hasManagerLeadsBadgeCountRef.current
          ? enquiryService.getEnquiries({
              managerLeadsOnly: true,
              status: 'ACTIVE',
              excludeCompletedDeals: true,
              page: 1,
              limit: 1,
            })
          : Promise.resolve(null),
      ]);

      if (reqSeq !== managerLeadsFetchSeqRef.current) return;

      if (res.success && res.data) {
        if (Array.isArray((res.data as any).availableProjects)) {
          hasLoadedProjectsRef.current = true;
          mergeProjectOptions((res.data as any).availableProjects);
        }

        const rawRows = res.data.enquiries || [];
        const rows = rawRows.filter(matchesManagerLeadScope);
        const serverTotal =
          res.data.pagination?.total ??
          res.data.pagination?.totalCount ??
          rows.length;
        const droppedOnPage = rawRows.length - rows.length;
        const effectiveTotal =
          rawRows.length > 0 && rows.length === 0
            ? 0
            : droppedOnPage > 0 && serverTotal === rawRows.length
            ? rows.length
            : serverTotal;
        const computedTotalPages =
          effectiveTotal === 0
            ? 1
            : (res.data.pagination?.totalPages ??
              Math.max(1, Math.ceil(effectiveTotal / managerLeadsLimit)));

        if (
          rawRows.length === 0 &&
          effectiveTotal > 0 &&
          managerLeadsPage > computedTotalPages &&
          computedTotalPages >= 1
        ) {
          setManagerLeadsPage(computedTotalPages);
          return;
        }

        rows.forEach((e) => {
          const eid = e.id || (e as any)._id;
          if (eid) {
            rawManagerLeadsMapRef.current.set(eid.toString(), e);
          }
        });
        const srOffset = (managerLeadsPage - 1) * managerLeadsLimit;
        setManagerLeads(rows.map((e, idx) => mapAssignedEnquiryRow(e, idx, srOffset)));
        setManagerLeadsFilteredTotal(rawRows.length !== rows.length ? rows.length : effectiveTotal);
        setManagerLeadsTotalPages(Math.max(1, computedTotalPages));

        if (hasFilters) {
          if (badgeRes?.success && badgeRes.data) {
            const unfilteredTotal =
              badgeRes.data.pagination?.total ??
              badgeRes.data.pagination?.totalCount ??
              effectiveTotal;
            hasManagerLeadsBadgeCountRef.current = true;
            setManagerLeadsTotalCount(unfilteredTotal);
          }
        } else {
          hasManagerLeadsBadgeCountRef.current = true;
          setManagerLeadsTotalCount(effectiveTotal);
        }
      } else {
        setManagerLeadsError(res.message || "Failed to load Manager's Leads.");
      }
    } catch (err: unknown) {
      if (reqSeq === managerLeadsFetchSeqRef.current) {
        setManagerLeadsError(
          err instanceof Error ? err.message : "Error fetching Manager's Leads."
        );
      }
    } finally {
      if (reqSeq === managerLeadsFetchSeqRef.current) {
        setIsLoadingManagerLeads(false);
      }
    }
  }, [
    isManagerRole,
    debouncedManagerLeadsSearch,
    managerLeadsStageFilter,
    managerLeadsProjectFilter,
    managerLeadsPage,
    managerLeadsLimit,
    managerLeadsSortMode,
    managerLeadsDateFieldFilter,
    managerLeadsStartDateFilter,
    managerLeadsEndDateFilter,
    buildManagerLeadsFilterParams,
    matchesManagerLeadScope,
    mergeProjectOptions,
  ]);

  // Fetch duplicate counts using identical backend actionable Pending Duplicates rule
  const fetchDuplicateSummary = useCallback(async () => {
    try {
      const count = await enquiryService.getDuplicateCount({
        category: 'PENDING',
      });
      setDuplicateCount(count);
    } catch {
      setDuplicateCount(0);
    }
  }, []);

  // Load tab-specific or badge summary data on mount
  useEffect(() => {
    fetchDuplicateSummary();
    const initialTab = getInitialTab();
    fetchRejectedLeads(initialTab !== 'REJECTED');
    if (canAccessUnassigned) {
      fetchFilterMeta();
      const hasInitialStage = parseStageParam(searchParams.get('stage')) !== 'ALL';
      const hasInitialProject = parseProjectParam(searchParams.get('project')) !== 'ALL';
      fetchTabBadgeCounts({
        includeAssigned: initialTab !== 'ACTIVE' || hasInitialStage || hasInitialProject,
        includeUnassigned: initialTab !== 'UNASSIGNED',
        includeManagerLeads: isManagerRole && initialTab !== 'MANAGER_LEADS',
      });
    }
    // Intentionally run once per role mount; active-tab queries are driven by the activeTab effect below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    canAccessUnassigned,
    isManagerRole,
    fetchDuplicateSummary,
    fetchRejectedLeads,
    fetchFilterMeta,
    fetchTabBadgeCounts,
  ]);

  // Synchronize on reconnection or CRM event refresh
  useEffect(() => {
    const handleSync = () => {
      hasAssignedBadgeCountRef.current = false;
      hasManagerLeadsBadgeCountRef.current = false;
      hasLoadedProjectsRef.current = false;
      if (activeTab === 'DUPLICATES') {
        fetchDuplicateSummary();
      } else if (activeTab === 'REJECTED') {
        fetchRejectedLeads();
      } else if (activeTab === 'MANAGER_LEADS' && isManagerRole) {
        fetchManagerLeads();
      } else if (activeTab === 'UNASSIGNED' && canAccessUnassigned) {
        if (unassignedSubTab === 'AUTOMATION') {
          fetchAutoUnassignedLeads();
        } else {
          fetchUnassignedLeads();
        }
      } else if (activeTab === 'ACTIVE') {
        if (useServerStageLeads) {
          fetchAssignedLeads();
        } else {
          refreshLeads();
        }
      }
      if (canAccessUnassigned) {
        fetchTabBadgeCounts({
          includeAssigned: activeTab !== 'ACTIVE' || stageFilter !== 'ALL' || projectFilter !== 'ALL',
          includeUnassigned: activeTab !== 'UNASSIGNED',
          includeManagerLeads: isManagerRole && activeTab !== 'MANAGER_LEADS',
        });
      }
    };
    window.addEventListener('nueways:reconnected', handleSync);
    window.addEventListener('crm:notification-refresh', handleSync);
    window.addEventListener('nueways:duplicate-reopened', handleSync);
    window.addEventListener('nueways:duplicate-updated', handleSync);
    window.addEventListener('nueways:followup-updated', handleSync);
    return () => {
      window.removeEventListener('nueways:reconnected', handleSync);
      window.removeEventListener('crm:notification-refresh', handleSync);
      window.removeEventListener('nueways:duplicate-reopened', handleSync);
      window.removeEventListener('nueways:duplicate-updated', handleSync);
      window.removeEventListener('nueways:followup-updated', handleSync);
    };
  }, [
    activeTab,
    canAccessUnassigned,
    isManagerRole,
    stageFilter,
    projectFilter,
    useServerStageLeads,
    fetchDuplicateSummary,
    fetchRejectedLeads,
    fetchTabBadgeCounts,
    fetchManagerLeads,
    fetchUnassignedLeads,
    fetchAutoUnassignedLeads,
    fetchAssignedLeads,
    refreshLeads,
    unassignedSubTab,
  ]);

  useEffect(() => {
    if (activeTab === 'REJECTED') {
      if (isRejectedPipelineDrilldown || !hasLoadedFullRejectedRef.current) {
        fetchRejectedLeads(false);
      }
    } else if (activeTab === 'MANAGER_LEADS' && isManagerRole) {
      fetchManagerLeads();
    } else if (activeTab === 'UNASSIGNED' && canAccessUnassigned) {
      if (unassignedSubTab === 'AUTOMATION') {
        fetchAutoUnassignedLeads();
      } else {
        fetchUnassignedLeads();
      }
    } else if (activeTab === 'ACTIVE' && useServerStageLeads) {
      fetchAssignedLeads();
    }
  }, [
    activeTab,
    isRejectedPipelineDrilldown,
    pipelineStageParam,
    unassignedSubTab,
    canAccessUnassigned,
    isManagerRole,
    useServerStageLeads,
    fetchRejectedLeads,
    fetchManagerLeads,
    fetchUnassignedLeads,
    fetchAutoUnassignedLeads,
    fetchAssignedLeads,
  ]);

  const handleUnassignedSubTabChange = (nextSub: 'MANUAL' | 'AUTOMATION') => {
    setUnassignedSubTab(nextSub);
    if (nextSub === 'MANUAL') {
      setUnassignedPage(1);
    } else {
      setAutoUnassignedPage(1);
    }
    if (activeTab === 'UNASSIGNED') {
      setSearchParams({ tab: 'unassigned', origin: nextSub.toLowerCase() });
    }
  };

  // Sync tab with URL search parameter
  const handleTabChange = (tab: LeadTab) => {
    if (tab === 'UNASSIGNED' && !canAccessUnassigned) return;
    if (tab === 'MANAGER_LEADS' && !isManagerRole) return;
    setActiveTab(tab);
    if (tab === 'MANAGER_LEADS') {
      setSearchParams({ tab: 'manager-leads' });
    } else if (tab === 'ACTIVE') {
      const nextParams: Record<string, string> = {};
      if (canAccessUnassigned) nextParams.tab = 'assigned';
      if (stageFilter !== 'ALL') nextParams.stage = stageFilter;
      if (projectFilter !== 'ALL') nextParams.project = projectFilter;
      setSearchParams(nextParams);
    } else if (tab === 'UNASSIGNED') {
      setSearchParams({ tab: 'unassigned', origin: unassignedSubTab.toLowerCase() });
    } else {
      setSearchParams({ tab: tab.toLowerCase() });
    }
  };

  const handleStageFilterChange = useCallback(
    (nextStage: string) => {
      const normalized = parseStageParam(nextStage);
      setStageFilter(normalized);
      setAssignedPage(1);
      if (activeTab === 'ACTIVE') {
        setSearchParams((prev) => {
          const nextParams = new URLSearchParams(prev);
          if (normalized === 'ALL') {
            nextParams.delete('stage');
          } else {
            nextParams.set('stage', normalized);
          }
          return nextParams;
        });
      }
    },
    [activeTab, setSearchParams]
  );

  const handleProjectFilterChange = useCallback(
    (nextProject: string) => {
      const normalized = parseProjectParam(nextProject);
      setProjectFilter(normalized);
      setAssignedPage(1);
      if (activeTab === 'ACTIVE') {
        setSearchParams((prev) => {
          const nextParams = new URLSearchParams(prev);
          if (normalized === 'ALL') {
            nextParams.delete('project');
          } else {
            nextParams.set('project', normalized);
          }
          return nextParams;
        });
      }
    },
    [activeTab, setSearchParams]
  );

  const hasActiveAssignedFilters =
    (currentUser.role === 'ADMIN' && assignedManagerFilter !== 'ALL') ||
    ((currentUser.role === 'ADMIN' || currentUser.role === 'MANAGER') &&
      assignedTeamLeaderFilter !== 'ALL') ||
    assignedAgentFilter !== 'ALL' ||
    sortMode !== 'UPLOAD_ORDER' ||
    dateFieldFilter !== 'createdAt' ||
    Boolean(startDateFilter) ||
    Boolean(endDateFilter) ||
    stageFilter !== 'ALL' ||
    pipelineStageParam !== 'ALL' ||
    projectFilter !== 'ALL' ||
    outcomeQueryFilter !== 'ALL';

  const handleResetAssignedFilters = useCallback(() => {
    if (!hasActiveAssignedFilters) return;
    const tableStateKey = `leads-table:${location.pathname}:ACTIVE`;

    // Clear persisted table & page filters so old selections never return on refresh or Back
    savePageViewState(currentUser.id ?? null, tableStateKey, {
      currentPage: 1,
      isFilterPanelOpen: false,
      stageFilter: 'ALL',
      statusFilter: 'ALL',
      agentFilter: 'ALL',
      projectFilter: 'ALL',
      sourceFilter: 'ALL',
      followUpFilter: 'ALL',
      outcomeFilter: 'ALL',
    });

    // React 18 batches these setters into a single render & single API reload
    setAssignedManagerFilter('ALL');
    setAssignedTeamLeaderFilter('ALL');
    setAssignedAgentFilter('ALL');
    setSortMode('UPLOAD_ORDER');
    setDateFieldFilter('createdAt');
    setStartDateFilter('');
    setEndDateFilter('');
    setStageFilter('ALL');
    setPipelineStageParam('ALL');
    setPipelinePeriodParam(undefined);
    setProjectFilter('ALL');
    setOutcomeQueryFilter('ALL');
    setAssignedPage(1);
    setAssignedTableResetNonce((n) => n + 1);

    if (activeTab === 'ACTIVE') {
      setSearchParams((prev) => {
        const nextParams = new URLSearchParams(prev);
        nextParams.delete('stage');
        nextParams.delete('pipelineStage');
        nextParams.delete('period');
        nextParams.delete('project');
        nextParams.delete('outcome');
        return nextParams;
      });
    }
  }, [
    hasActiveAssignedFilters,
    location.pathname,
    currentUser.id,
    activeTab,
    setSearchParams,
  ]);

  const handleResetTableFilters = useCallback(() => {
    handleResetAssignedFilters();
  }, [handleResetAssignedFilters]);

  const handleFollowUpClick = (lead: NewLeadItem) => {
    const targetPrefix =
      currentUser.role === 'TEAM_LEADER'
        ? '/team-leader/leads'
        : currentUser.role === 'MANAGER'
        ? '/manager/leads'
        : currentUser.role === 'ADMIN'
        ? '/admin/leads'
        : '/sales/leads';
    navigate(`${targetPrefix}/${lead.id}/workflow`);
  };

  const handleViewRejectedDetails = (lead: IEnquiry) => {
    const targetPrefix =
      currentUser.role === 'TEAM_LEADER'
        ? '/team-leader/leads'
        : currentUser.role === 'MANAGER'
        ? '/manager/leads'
        : currentUser.role === 'ADMIN'
        ? '/admin/leads'
        : '/sales/leads';
    navigate(`${targetPrefix}/${lead.id || (lead as any)._id}/workflow`);
  };

  // Assign & Unassigned workflow action handlers
  const handleOpenSingleAssign = (lead: IEnquiry) => {
    setIsAssignReassignment(false);
    setLeadsToAssign([lead]);
    setIsAssignModalOpen(true);
  };

  const handleOpenBulkAssign = (selected: IEnquiry[]) => {
    setIsAssignReassignment(false);
    setLeadsToAssign(selected);
    setIsAssignModalOpen(true);
  };

  const handleOpenQuickFollowUp = (lead: NewLeadItem) => {
    setQuickLogUnassignedLead(lead);
  };

  const handleOpenAssignedLeadAssign = async (lead: NewLeadItem) => {
    if (!canAccessUnassigned) return;
    if (
      (isTeamLeaderRole || isManagerRole) &&
      isLeadAssignmentLockedForSupervisor(lead, currentUser)
    ) {
      onShowPlaceholderNotice(ASSIGNMENT_LOCKED_MESSAGE);
      return;
    }
    setIsAssignReassignment(Boolean(lead.assignedTo));
    const resolved = await resolveEnquiryForAssignment(
      lead,
      rawAssignedEnquiriesMapRef.current
    );
    if (
      (isTeamLeaderRole || isManagerRole) &&
      isLeadAssignmentLockedForSupervisor(resolved, currentUser)
    ) {
      onShowPlaceholderNotice(ASSIGNMENT_LOCKED_MESSAGE);
      return;
    }
    setLeadsToAssign([resolved]);
    setIsAssignModalOpen(true);
  };

  const handleOpenManagerLeadAssign = async (lead: NewLeadItem) => {
    if (!isManagerRole && !isTeamLeaderRole) return;
    if (isLeadAssignmentLockedForSupervisor(lead, currentUser)) {
      onShowPlaceholderNotice(ASSIGNMENT_LOCKED_MESSAGE);
      return;
    }
    setIsAssignReassignment(Boolean(lead.assignedTo));
    const resolved = await resolveEnquiryForAssignment(
      lead,
      rawManagerLeadsMapRef.current
    );
    if (isLeadAssignmentLockedForSupervisor(resolved, currentUser)) {
      onShowPlaceholderNotice(ASSIGNMENT_LOCKED_MESSAGE);
      return;
    }
    setLeadsToAssign([resolved]);
    setIsAssignModalOpen(true);
  };

  const handleOpenUnassignedDetails = useCallback(
    (lead: IEnquiry) => {
      const crmId = (lead.id || (lead as any)._id || '').toString().trim();
      if (!crmId) return;
      saveViewState(leadsStateKey, {
        assignedPage,
        assignedLimit,
        assignedManagerFilter,
        assignedTeamLeaderFilter,
        assignedAgentFilter,
        sortMode,
        dateFieldFilter,
        startDateFilter,
        endDateFilter,
        unassignedPage,
        unassignedLimit,
        unassignedSearch,
        unassignedReason,
        unassignedSubTab,
        autoUnassignedPage,
        autoUnassignedLimit,
        autoFilters,
        unassignedScrollY: typeof window !== 'undefined' ? window.scrollY : 0,
        managerLeadsPage,
        managerLeadsLimit,
        managerLeadsSearch,
        managerLeadsStageFilter,
        managerLeadsProjectFilter,
        managerLeadsSortMode,
        managerLeadsDateFieldFilter,
        managerLeadsStartDateFilter,
        managerLeadsEndDateFilter,
      });
      const targetPrefix =
        currentUser.role === 'TEAM_LEADER'
          ? '/team-leader/leads'
          : currentUser.role === 'MANAGER'
          ? '/manager/leads'
          : currentUser.role === 'ADMIN'
          ? '/admin/leads'
          : '/sales/leads';
      navigate(`${targetPrefix}/${crmId}/workflow`);
    },
    [
      saveViewState,
      leadsStateKey,
      assignedPage,
      assignedLimit,
      assignedManagerFilter,
      assignedTeamLeaderFilter,
      assignedAgentFilter,
      sortMode,
      dateFieldFilter,
      startDateFilter,
      endDateFilter,
      unassignedPage,
      unassignedLimit,
      unassignedSearch,
      unassignedReason,
      unassignedSubTab,
      autoUnassignedPage,
      autoUnassignedLimit,
      autoFilters,
      managerLeadsPage,
      managerLeadsLimit,
      managerLeadsSearch,
      managerLeadsStageFilter,
      managerLeadsProjectFilter,
      managerLeadsSortMode,
      managerLeadsDateFieldFilter,
      managerLeadsStartDateFilter,
      managerLeadsEndDateFilter,
      currentUser.role,
      navigate,
    ]
  );

  const handleOpenUnassignedFollowUp = (lead: IEnquiry) => {
    if (resolveAuthoritativeJourneyStageKey(lead) === 'FOLLOW_UP') {
      setQuickLogUnassignedLead(mapEnquiryToNewLeadItem(lead, 0));
      return;
    }
    const lid = lead.id || (lead as any)._id;
    if (lid) {
      const targetPrefix =
        currentUser.role === 'TEAM_LEADER'
          ? '/team-leader/leads'
          : currentUser.role === 'MANAGER'
          ? '/manager/leads'
          : currentUser.role === 'ADMIN'
          ? '/admin/leads'
          : '/sales/leads';
      navigate(`${targetPrefix}/${lid}/workflow`);
    }
  };

  const handleOpenUnassignedLogCall = (lead: IEnquiry) => {
    setQuickLogUnassignedLead(mapEnquiryToNewLeadItem(lead, 0));
  };

  const handleAssignSuccess = () => {
    const assignedCount = leadsToAssign.length;
    if (assignedCount > 0) {
      const assignedIds = new Set(
        leadsToAssign.map((l) => l.id || (l as any)._id).filter(Boolean)
      );
      if (isManagerRole) {
        const removedFromManagerLeadsCount = managerLeads.filter((l) =>
          assignedIds.has(l.id)
        ).length;
        if (removedFromManagerLeadsCount > 0) {
          setManagerLeads((prev) => prev.filter((l) => !assignedIds.has(l.id)));
          setManagerLeadsFilteredTotal((prev) =>
            Math.max(0, prev - removedFromManagerLeadsCount)
          );
          setManagerLeadsTotalCount((prev) =>
            Math.max(0, prev - removedFromManagerLeadsCount)
          );
          setAssignedTotalCount((prev) => prev + removedFromManagerLeadsCount);
        }
      }
      if (!isAssignReassignment) {
        const removedManual = unassignedLeads.filter((l) =>
          assignedIds.has(l.id || (l as any)._id)
        ).length;
        const removedAuto = autoUnassignedLeads.filter((l) =>
          assignedIds.has(l.id || (l as any)._id)
        ).length;
        if (removedManual > 0) {
          setUnassignedLeads((prev) =>
            prev.filter((l) => !assignedIds.has(l.id || (l as any)._id))
          );
          setUnassignedFilteredTotal((prev) => Math.max(0, prev - removedManual));
          setSelectedManualIds((prev) => {
            const next = new Set(prev);
            assignedIds.forEach((id) => next.delete(id));
            return next;
          });
        }
        if (removedAuto > 0) {
          setAutoUnassignedLeads((prev) =>
            prev.filter((l) => !assignedIds.has(l.id || (l as any)._id))
          );
          setAutoUnassignedFilteredTotal((prev) => Math.max(0, prev - removedAuto));
          setSelectedAutoIds((prev) => {
            const next = new Set(prev);
            assignedIds.forEach((id) => next.delete(id));
            return next;
          });
        }
        setUnassignedCounts((prev) =>
          prev
            ? {
                manual: Math.max(0, prev.manual - removedManual),
                automation: Math.max(0, prev.automation - removedAuto),
                total: Math.max(0, prev.total - assignedCount),
              }
            : null
        );
        setAssignedTotalCount((prev) => prev + assignedCount);
      }
    }

    if (canAccessUnassigned) {
      hasAssignedBadgeCountRef.current = false;
      hasManagerLeadsBadgeCountRef.current = false;
      fetchTabBadgeCounts({
        includeAssigned: true,
        includeUnassigned: !isAssignReassignment,
        includeManagerLeads: isManagerRole,
      });
      fetchAssignedLeads();
      if (isManagerRole) {
        fetchManagerLeads();
      }
      if (!isAssignReassignment) {
        if (unassignedSubTab === 'AUTOMATION') {
          fetchAutoUnassignedLeads();
        } else {
          fetchUnassignedLeads();
        }
      }
    } else {
      refreshLeads();
    }

    const actionWord = isAssignReassignment ? 'reassigned' : 'assigned';
    onShowPlaceholderNotice(
      leadsToAssign.length === 1
        ? `Lead "${leadsToAssign[0].name}" ${actionWord} successfully.`
        : `${leadsToAssign.length} leads ${actionWord} successfully.`
    );
  };

  const handleRefreshAll = () => {
    hasAssignedBadgeCountRef.current = false;
    hasManagerLeadsBadgeCountRef.current = false;
    hasLoadedProjectsRef.current = false;
    fetchDuplicateSummary();
    hasLoadedFullRejectedRef.current = false;
    fetchRejectedLeads(activeTab !== 'REJECTED');
    if (canAccessUnassigned) {
      fetchFilterMeta();
      if (activeTab === 'MANAGER_LEADS' && isManagerRole) {
        fetchManagerLeads();
        fetchTabBadgeCounts({ includeAssigned: true, includeUnassigned: true, includeManagerLeads: false });
      } else if (activeTab === 'UNASSIGNED') {
        if (unassignedSubTab === 'AUTOMATION') {
          fetchAutoUnassignedLeads();
        } else {
          fetchUnassignedLeads();
        }
        fetchTabBadgeCounts({ includeAssigned: true, includeUnassigned: false, includeManagerLeads: isManagerRole });
      } else {
        fetchAssignedLeads();
        fetchTabBadgeCounts({
          includeAssigned: activeTab !== 'ACTIVE' || stageFilter !== 'ALL' || projectFilter !== 'ALL',
          includeUnassigned: true,
          includeManagerLeads: isManagerRole,
        });
      }
    } else if (stageFilter !== 'ALL' || projectFilter !== 'ALL') {
      fetchAssignedLeads();
    } else {
      refreshLeads();
    }
  };

  const isAdminRole = currentUser.role === 'ADMIN';

  const getPoolFiltersPayload = useCallback(
    () => ({
      search: debouncedAutoSearch || undefined,
      category: autoFilters.category.trim() || undefined,
      location: autoFilters.location.trim() || undefined,
      provider: autoFilters.provider !== 'ALL' ? autoFilters.provider : undefined,
      searchEngine: autoFilters.searchEngine !== 'ALL' ? autoFilters.searchEngine : undefined,
      verificationStatus:
        autoFilters.verificationStatus !== 'ALL' ? autoFilters.verificationStatus : undefined,
      dateFrom: autoFilters.fetchedDateFrom || undefined,
      dateTo: autoFilters.fetchedDateTo || undefined,
      poolDateFrom: autoFilters.importedDateFrom || undefined,
      poolDateTo: autoFilters.importedDateTo || undefined,
    }),
    [debouncedAutoSearch, autoFilters]
  );

  const handleExportPoolExcel = useCallback(
    async (scope: 'all' | 'filtered' | 'selected') => {
      if (!isAdminRole || isExportingPool) return;
      const selectedList = Array.from(selectedAutoIds);
      if (scope === 'selected' && selectedList.length === 0) {
        await Swal.fire({
          icon: 'warning',
          title: 'No Contacts Selected',
          text: 'Please select at least one automation contact before exporting selected rows.',
          confirmButtonColor: '#2563eb',
        });
        return;
      }
      setIsExportingPool(true);
      try {
        const result = await leadAutomationService.exportCallingPoolExcel({
          scope,
          ...(scope === 'selected' ? { selectedIds: selectedList } : {}),
          ...(scope === 'filtered' ? { filters: getPoolFiltersPayload() } : {}),
        });
        if (result.empty || result.exportedCount === 0) {
          await Swal.fire({
            icon: 'warning',
            title: 'No Eligible Contacts',
            text: 'No eligible calling contacts matched your export request.',
            confirmButtonColor: '#2563eb',
          });
          return;
        }
        await Swal.fire({
          icon: 'success',
          title: 'Export Successful',
          text: `${result.exportedCount} eligible contact${result.exportedCount === 1 ? '' : 's'} exported to Excel. Zero CRM enquiries created.`,
          confirmButtonColor: '#2563eb',
        });
      } catch (err: unknown) {
        await Swal.fire({
          icon: 'error',
          title: 'Export Failed',
          text: err instanceof Error ? err.message : 'Unable to export automation contacts.',
          confirmButtonColor: '#2563eb',
        });
      } finally {
        setIsExportingPool(false);
      }
    },
    [isAdminRole, isExportingPool, selectedAutoIds, getPoolFiltersPayload]
  );

  const handlePrintPool = useCallback(
    async (scope: 'filtered' | 'selected') => {
      if (!isAdminRole || isPrintingPool) return;
      const selectedList = Array.from(selectedAutoIds);
      if (scope === 'selected' && selectedList.length === 0) {
        await Swal.fire({
          icon: 'warning',
          title: 'No Contacts Selected',
          text: 'Please select at least one contact before printing.',
          confirmButtonColor: '#2563eb',
        });
        return;
      }
      setIsPrintingPool(true);
      try {
        const res = await leadAutomationService.getCallingPoolPrintData({
          scope,
          ...(scope === 'selected' ? { selectedIds: selectedList } : {}),
          ...(scope === 'filtered' ? { filters: getPoolFiltersPayload() } : {}),
        });
        if (!res.success || !res.data || res.data.items.length === 0) {
          await Swal.fire({
            icon: 'warning',
            title: 'No Eligible Contacts',
            text: 'No eligible calling contacts available to print.',
            confirmButtonColor: '#2563eb',
          });
          return;
        }
        const esc = (s: unknown) =>
          String(s ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
        const genDate = new Date(res.data.generatedAt).toLocaleString('en-IN', {
          timeZone: 'Asia/Kolkata',
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        });
        const rowsHtml = res.data.items
          .map(
            (row) => `<tr>
              <td>${esc(row.serialNumber)}</td>
              <td>${esc(row.businessName)}</td>
              <td class="phone">${esc(row.mobileNumber)}</td>
              <td>${esc(row.category)}</td>
              <td>${esc(row.location)}</td>
              <td class="remarks">&nbsp;</td>
            </tr>`
          )
          .join('');
        const printWin = window.open('', '_blank', 'width=960,height=720');
        if (!printWin) {
          await Swal.fire({
            icon: 'warning',
            title: 'Pop-up Blocked',
            text: 'Please allow pop-ups to open the A4 printable calling sheet.',
            confirmButtonColor: '#2563eb',
          });
          return;
        }
        printWin.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Neuways CRM — Calling Sheet</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    body { font-family: Arial, sans-serif; color: #0f172a; margin: 0; font-size: 11px; }
    header { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid #1d4ed8; padding-bottom: 8px; margin-bottom: 12px; }
    header h1 { margin: 0; font-size: 16px; color: #1d4ed8; }
    header .meta { font-size: 10px; color: #475569; text-align: right; }
    table { width: 100%; border-collapse: collapse; }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-size: 10px; text-transform: uppercase; letter-spacing: 0.03em; }
    td.phone { font-family: monospace; white-space: nowrap; }
    td.remarks { width: 22%; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>Neuways CRM — Automation Calling Sheet</h1>
      <div style="font-size:10px;color:#475569;">Offline Sales Distribution · Total Contacts: ${esc(res.data.total)}</div>
    </div>
    <div class="meta">Generated: ${esc(genDate)} IST</div>
  </header>
  <table>
    <thead>
      <tr>
        <th style="width:6%;">Sr.</th>
        <th style="width:24%;">Business Name</th>
        <th style="width:16%;">Mobile Number</th>
        <th style="width:16%;">Category</th>
        <th style="width:16%;">Location</th>
        <th style="width:22%;">Calling Remarks</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <script>window.onload = function(){ window.focus(); window.print(); };</script>
</body>
</html>`);
        printWin.document.close();
      } catch (err: unknown) {
        await Swal.fire({
          icon: 'error',
          title: 'Print Failed',
          text: err instanceof Error ? err.message : 'Unable to prepare printable calling sheet.',
          confirmButtonColor: '#2563eb',
        });
      } finally {
        setIsPrintingPool(false);
      }
    },
    [isAdminRole, isPrintingPool, selectedAutoIds, getPoolFiltersPayload]
  );

  const activeSelectedUnassignedIds = useMemo(() => {
    const merged = new Set<string>();
    selectedManualIds.forEach((id) => merged.add(id));
    selectedAutoIds.forEach((id) => merged.add(id));
    return Array.from(merged);
  }, [selectedManualIds, selectedAutoIds]);

  const handleExportUnassignedExcel = useCallback(
    async (scope: 'ALL' | 'MANUAL' | 'AUTOMATION' | 'FILTERED' | 'SELECTED') => {
      if (!isAdminRole || exportUnassignedInFlightRef.current) return;
      setIsExportMenuOpen(false);

      // Route Automation calling-pool exports strictly to the separated AutomationProspect pool
      if (scope === 'AUTOMATION') {
        await handleExportPoolExcel('all');
        return;
      }
      if (scope === 'FILTERED' && unassignedSubTab === 'AUTOMATION') {
        await handleExportPoolExcel('filtered');
        return;
      }
      if (scope === 'SELECTED' && unassignedSubTab === 'AUTOMATION') {
        await handleExportPoolExcel('selected');
        return;
      }

      if (scope === 'SELECTED' && activeSelectedUnassignedIds.length === 0) {
        await Swal.fire({
          icon: 'warning',
          title: 'No Leads Selected',
          text: 'Please select at least one unassigned lead before exporting selected rows.',
          confirmButtonColor: '#2563eb',
        });
        return;
      }

      exportUnassignedInFlightRef.current = true;
      setIsExportingUnassigned(true);
      try {
        const result = await enquiryService.exportUnassignedLeadsExcel({
          scope,
          ...(scope === 'SELECTED' ? { selectedIds: activeSelectedUnassignedIds } : {}),
          ...(scope === 'FILTERED'
            ? {
                filters:
                  unassignedSubTab === 'MANUAL'
                    ? {
                        origin: 'MANUAL',
                        search: debouncedUnassignedSearch || undefined,
                        unassignedReason: unassignedReason !== 'ALL' ? unassignedReason : undefined,
                        sortBy: sortMode === 'RECENTLY_UPDATED' ? 'updatedAt' : 'createdAt',
                        sortOrder: 'desc',
                        dateField: startDateFilter || endDateFilter ? dateFieldFilter : undefined,
                        startDate: startDateFilter || undefined,
                        endDate: endDateFilter || undefined,
                      }
                    : {
                        origin: 'AUTOMATION',
                        search: debouncedAutoSearch || undefined,
                        automationCategory: autoFilters.category.trim() || undefined,
                        automationLocation: autoFilters.location.trim() || undefined,
                        automationProvider: autoFilters.provider !== 'ALL' ? autoFilters.provider : undefined,
                        automationSearchEngine:
                          autoFilters.searchEngine !== 'ALL' ? autoFilters.searchEngine : undefined,
                        automationVerificationStatus:
                          autoFilters.verificationStatus !== 'ALL'
                            ? autoFilters.verificationStatus
                            : undefined,
                        fetchedDateFrom: autoFilters.fetchedDateFrom || undefined,
                        fetchedDateTo: autoFilters.fetchedDateTo || undefined,
                        importedDateFrom: autoFilters.importedDateFrom || undefined,
                        importedDateTo: autoFilters.importedDateTo || undefined,
                        sortBy: sortMode === 'RECENTLY_UPDATED' ? 'updatedAt' : 'createdAt',
                        sortOrder: 'desc',
                        dateField: startDateFilter || endDateFilter ? dateFieldFilter : undefined,
                        startDate: startDateFilter || undefined,
                        endDate: endDateFilter || undefined,
                      },
              }
            : {}),
        });

        if (result.empty || result.exportedCount === 0) {
          await Swal.fire({
            icon: 'warning',
            title: 'No Leads Available',
            text: 'There are no unassigned leads available for export.',
            confirmButtonColor: '#2563eb',
          });
          return;
        }

        await Swal.fire({
          icon: 'success',
          title: 'Export Successful',
          text: `${result.exportedCount} unassigned lead${result.exportedCount === 1 ? '' : 's'} exported successfully.`,
          confirmButtonColor: '#2563eb',
        });
      } catch (err: unknown) {
        await Swal.fire({
          icon: 'error',
          title: 'Export Failed',
          text:
            err instanceof Error
              ? err.message
              : 'Failed to export unassigned leads to Excel. Please try again.',
          confirmButtonColor: '#2563eb',
        });
      } finally {
        exportUnassignedInFlightRef.current = false;
        setIsExportingUnassigned(false);
      }
    },
    [
      isAdminRole,
      handleExportPoolExcel,
      activeSelectedUnassignedIds,
      unassignedSubTab,
      debouncedUnassignedSearch,
      unassignedReason,
      sortMode,
      dateFieldFilter,
      startDateFilter,
      endDateFilter,
      debouncedAutoSearch,
      autoFilters,
    ]
  );

  const renderUnassignedBadgeValue = (val: number | undefined, isParent = false) => {
    if (unassignedCounts !== null && typeof val === 'number') {
      return val;
    }
    if (unassignedCountsError) {
      return (
        <span title="Count unavailable — click Refresh" aria-label="Count unavailable">
          !
        </span>
      );
    }
    return (
      <span
        className={`inline-block w-2 h-2 rounded-full animate-pulse ${
          isParent ? 'bg-amber-400' : 'bg-slate-400'
        }`}
        aria-label="Loading count"
      />
    );
  };

  const handleExportAllLeads = useCallback(async () => {
    if (!isAdminRole || exportAllInFlightRef.current) return;
    exportAllInFlightRef.current = true;
    setIsExportingAllLeads(true);
    try {
      const result = await enquiryService.exportAllLeadsExcel();
      const count = result.exportedCount;
      await Swal.fire({
        icon: 'success',
        title: 'Export Successful',
        text: `${count} lead${count === 1 ? '' : 's'} exported successfully.`,
        confirmButtonColor: '#2563eb',
      });
    } catch (err: unknown) {
      await Swal.fire({
        icon: 'error',
        title: 'Export Failed',
        text:
          err instanceof Error
            ? err.message
            : 'Failed to export leads to Excel. Please try again.',
        confirmButtonColor: '#2563eb',
      });
    } finally {
      exportAllInFlightRef.current = false;
      setIsExportingAllLeads(false);
    }
  }, [isAdminRole]);

  const visibleFilterTeamLeaders = useMemo(() => {
    if (currentUser.role === 'MANAGER') {
      return hierarchyOptions.teamLeaders;
    }
    if (currentUser.role !== 'ADMIN') {
      return [];
    }
    if (assignedManagerFilter === 'ALL' || assignedManagerFilter === currentUser.id) {
      return hierarchyOptions.teamLeaders;
    }
    return hierarchyOptions.teamLeaders.filter(
      (tl) => tl.managerId === assignedManagerFilter
    );
  }, [currentUser.role, currentUser.id, assignedManagerFilter, hierarchyOptions.teamLeaders]);

  const visibleFilterAgents = useMemo(() => {
    let list = hierarchyOptions.salesAgents;
    if (
      currentUser.role === 'ADMIN' &&
      assignedManagerFilter !== 'ALL' &&
      assignedManagerFilter !== currentUser.id
    ) {
      list = list.filter(
        (a) =>
          a.topManagerId === assignedManagerFilter ||
          a.managerId === assignedManagerFilter
      );
    }
    if (
      (currentUser.role === 'ADMIN' || currentUser.role === 'MANAGER') &&
      assignedTeamLeaderFilter !== 'ALL'
    ) {
      list = list.filter(
        (a) =>
          a.teamLeaderId === assignedTeamLeaderFilter ||
          a.managerId === assignedTeamLeaderFilter
      );
    }
    return list;
  }, [
    currentUser.role,
    currentUser.id,
    assignedManagerFilter,
    assignedTeamLeaderFilter,
    hierarchyOptions.salesAgents,
  ]);

  const isGlobalLoading =
    (activeTab === 'MANAGER_LEADS' && isLoadingManagerLeads) ||
    (activeTab === 'ACTIVE' && (useServerStageLeads ? isLoadingAssigned : isLoadingLeads)) ||
    (activeTab === 'UNASSIGNED' && isLoadingUnassigned) ||
    (activeTab === 'REJECTED' && isLoadingRejected);

  const renderDateRangeInputs = (opts: {
    ariaPrefix: string;
    dateField: 'createdAt' | 'updatedAt';
    onDateFieldChange: (next: 'createdAt' | 'updatedAt') => void;
    startDate: string;
    onStartDateChange: (next: string) => void;
    endDate: string;
    onEndDateChange: (next: string) => void;
  }) => (
    <div
      data-testid={`${opts.ariaPrefix.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-date-filters`}
      className="w-full sm:w-auto flex flex-col sm:flex-row sm:items-center gap-2 min-w-0"
    >
      <div className="w-full sm:w-auto">
        <select
          aria-label={`${opts.ariaPrefix} date field`}
          value={opts.dateField}
          onChange={(e) => opts.onDateFieldChange(e.target.value as 'createdAt' | 'updatedAt')}
          className="w-full sm:w-auto min-h-[40px] px-3 py-1.5 bg-surface-subtle border border-edge rounded-xl text-xs text-content-primary focus:outline-none focus:border-brand-primary"
        >
          <option value="createdAt">Upload Date</option>
          <option value="updatedAt">Update Date</option>
        </select>
      </div>

      <div className="grid grid-cols-2 sm:flex gap-2 w-full sm:w-auto min-w-0">
        <input
          type="date"
          aria-label={`${opts.ariaPrefix} from date`}
          title="From date"
          value={opts.startDate}
          onChange={(e) => opts.onStartDateChange(e.target.value)}
          className="w-full min-w-0 min-h-[40px] px-2.5 sm:px-3 py-1.5 bg-surface-subtle border border-edge rounded-xl text-xs text-content-primary focus:outline-none focus:border-brand-primary"
        />
        <input
          type="date"
          aria-label={`${opts.ariaPrefix} to date`}
          title="To date"
          value={opts.endDate}
          onChange={(e) => opts.onEndDateChange(e.target.value)}
          className="w-full min-w-0 min-h-[40px] px-2.5 sm:px-3 py-1.5 bg-surface-subtle border border-edge rounded-xl text-xs text-content-primary focus:outline-none focus:border-brand-primary"
        />
      </div>
    </div>
  );

  const renderSortAndDateControls = (ariaPrefix: string) => (
    <>
      <select
        aria-label={`${ariaPrefix} sort order`}
        value={sortMode}
        onChange={(e) => {
          setSortMode(e.target.value as 'UPLOAD_ORDER' | 'RECENTLY_UPDATED');
          setAssignedPage(1);
          setUnassignedPage(1);
        }}
        className="w-full sm:w-auto min-h-[40px] px-3 py-1.5 bg-surface-subtle border border-edge rounded-xl text-xs text-content-primary focus:outline-none focus:border-brand-primary"
      >
        <option value="UPLOAD_ORDER">Sort: Upload Order</option>
        <option value="RECENTLY_UPDATED">Sort: Recently Updated</option>
      </select>

      {renderDateRangeInputs({
        ariaPrefix,
        dateField: dateFieldFilter,
        onDateFieldChange: (nextField) => {
          setDateFieldFilter(nextField);
          if (startDateFilter || endDateFilter) {
            setAssignedPage(1);
            setUnassignedPage(1);
          }
        },
        startDate: startDateFilter,
        onStartDateChange: (nextDate) => {
          setStartDateFilter(nextDate);
          setAssignedPage(1);
          setUnassignedPage(1);
        },
        endDate: endDateFilter,
        onEndDateChange: (nextDate) => {
          setEndDateFilter(nextDate);
          setAssignedPage(1);
          setUnassignedPage(1);
        },
      })}
    </>
  );

  return (
    <div className="w-full max-w-full min-w-0 overflow-x-hidden space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 min-w-0">
        <div className="min-w-0">
          <BackButton className="mb-2" />
          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-brand-primary uppercase mb-1">
            <span>Neuways CRM</span>
            <span className="text-slate-300">/</span>
            <span>Leads</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-content-primary tracking-tight">
            Leads &amp; Enquiries
          </h1>
          <p className="text-xs sm:text-sm text-content-muted mt-1 max-w-2xl leading-relaxed break-words">
            {currentUser.role === 'ADMIN'
              ? 'Organization-wide lead pipeline, unassigned pool, duplicate matches and rejected enquiries directory.'
              : currentUser.role === 'MANAGER' || currentUser.role === 'TEAM_LEADER'
              ? `Team lead pipeline, unassigned pool, duplicate matches and rejected enquiries for ${currentUser.name}'s sales team.`
              : `Active pipeline enquiries assigned to ${currentUser.name}. Continue follow-up workflows and track customer requirements.`}
          </p>
        </div>

        {/* Action Controls */}
        <div className="grid grid-cols-2 sm:flex items-center gap-2 sm:gap-2.5 sm:flex-wrap w-full sm:w-auto shrink-0">
          <Button
            size="sm"
            variant="outline"
            icon={<RefreshCw className={`h-3.5 w-3.5 ${isGlobalLoading ? 'animate-spin' : ''}`} />}
            onClick={handleRefreshAll}
            disabled={isGlobalLoading}
            className="min-h-[40px] w-full sm:w-auto justify-center"
          >
            Refresh
          </Button>
          <Button
            size="sm"
            variant="outline"
            icon={<FileSpreadsheet className="h-4 w-4 text-emerald-600" />}
            onClick={() => navigate('/bulk-upload')}
            title="Bulk Data Upload (Excel / CSV)"
            className="hover:border-emerald-500 hover:text-emerald-700 font-medium min-h-[40px] w-full sm:w-auto justify-center"
          >
            <span className="sm:hidden">Bulk Upload</span>
            <span className="hidden sm:inline">Bulk Data Upload</span>
            <span className="hidden sm:inline-block text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
              Excel / CSV
            </span>
          </Button>
          <Button
            size="sm"
            variant="primary"
            icon={<Plus className="h-4 w-4" />}
            onClick={() => setIsNewEnquiryModalOpen(true)}
            className="col-span-2 sm:col-span-1 w-full sm:w-auto min-h-[40px] shadow-sm shadow-blue-500/20 justify-center"
          >
            New Lead Enquiry
          </Button>
        </div>
      </div>

      {/* Pipeline View Tabs (Manager's Leads [Manager only], Assigned Leads, Unassigned Leads, Duplicates, Rejected) */}
      <div className="flex items-center gap-2 border-b border-edge pb-2 overflow-x-auto no-scrollbar min-w-0">
        {/* 0. Manager's Leads Tab (Manager Only - positioned before Assigned Leads) */}
        {isManagerRole && (
          <button
            type="button"
            data-testid="tab-managers-leads"
            onClick={() => handleTabChange('MANAGER_LEADS')}
            className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors flex items-center gap-2 cursor-pointer shrink-0 ${
              activeTab === 'MANAGER_LEADS'
                ? 'bg-brand-primary text-white shadow-xs'
                : 'text-content-muted hover:text-content-primary hover:bg-slate-100'
            }`}
          >
            <Briefcase className="w-3.5 h-3.5" />
            <span>{isTeamLeaderRole ? "Team Leader's Leads" : "Manager's Leads"}</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                activeTab === 'MANAGER_LEADS' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {managerLeadsTotalCount}
            </span>
          </button>
        )}

        {/* 1. Assigned Leads Tab (Default Active for Admin/Manager) / Active Pipeline Tab (Sales) */}
        <button
          type="button"
          onClick={() => handleTabChange('ACTIVE')}
          className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors flex items-center gap-2 cursor-pointer shrink-0 ${
            activeTab === 'ACTIVE'
              ? 'bg-brand-primary text-white shadow-xs'
              : 'text-content-muted hover:text-content-primary hover:bg-slate-100'
          }`}
        >
          <Filter className="w-3.5 h-3.5" />
          <span>{canAccessUnassigned ? 'Assigned Leads' : 'Active Pipeline'}</span>
          <span
            className={`px-1.5 py-0.2 rounded-full text-[10px] ${
              activeTab === 'ACTIVE' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
            }`}
          >
            {useServerStageLeads ? assignedTotalCount : newLeads.length}
          </span>
        </button>

        {/* 2. Unassigned Leads Tab (Admin & Manager Only - Hidden from Sales Agent) */}
        {canAccessUnassigned && (
          <button
            type="button"
            onClick={() => handleTabChange('UNASSIGNED')}
            className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors flex items-center gap-2 cursor-pointer shrink-0 ${
              activeTab === 'UNASSIGNED'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-content-muted hover:text-content-primary hover:bg-slate-100'
            }`}
          >
            <Inbox className="w-3.5 h-3.5" />
            <span>Unassigned Leads</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                activeTab === 'UNASSIGNED' ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
              }`}
            >
              {renderUnassignedBadgeValue(unassignedCounts?.manual, true)}
            </span>
          </button>
        )}

        {/* Duplicate Data Tab (All Roles) */}
        <button
          type="button"
          onClick={() => handleTabChange('DUPLICATES')}
          className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors flex items-center gap-2 cursor-pointer shrink-0 ${
            activeTab === 'DUPLICATES'
              ? 'bg-purple-600 text-white shadow-xs'
              : 'text-content-muted hover:text-content-primary hover:bg-slate-100'
          }`}
        >
          <Copy className="w-3.5 h-3.5" />
          <span>Duplicate Data</span>
          <span
            className={`px-1.5 py-0.2 rounded-full text-[10px] ${
              activeTab === 'DUPLICATES' ? 'bg-white/20 text-white' : 'bg-purple-100 text-purple-800'
            }`}
          >
            {duplicateCount}
          </span>
        </button>

        {/* Rejected / Lost Leads Tab (All Roles) */}
        <button
          type="button"
          onClick={() => handleTabChange('REJECTED')}
          className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors flex items-center gap-2 cursor-pointer shrink-0 ${
            activeTab === 'REJECTED'
              ? 'bg-red-600 text-white shadow-xs'
              : 'text-content-muted hover:text-content-primary hover:bg-slate-100'
          }`}
        >
          <XCircle className="w-3.5 h-3.5" />
          <span>Rejected / Lost Leads</span>
          <span
            className={`px-1.5 py-0.2 rounded-full text-[10px] ${
              activeTab === 'REJECTED' ? 'bg-white/20 text-white' : 'bg-red-100 text-red-700'
            }`}
          >
            {rejectedTotalCount}
          </span>
        </button>
      </div>

      {/* Main Tab Views */}
      {activeTab === 'MANAGER_LEADS' && isManagerRole && (
        <div className="space-y-4 min-w-0">
          <div className="bg-surface-card border border-edge rounded-2xl p-3.5 sm:px-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs min-w-0">
            <div className="flex items-center gap-2 text-content-secondary font-medium min-w-0">
              <Briefcase className="w-4 h-4 text-brand-primary shrink-0" />
              <span className="truncate">Leads currently assigned to {currentUser.name}</span>
            </div>
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 w-full lg:w-auto min-w-0">
              <div className="relative flex items-center w-full sm:w-auto min-w-0">
                <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-content-subtle">
                  <Search className="h-3.5 w-3.5" />
                </div>
                <input
                  type="text"
                  aria-label="Search Manager's Leads"
                  value={managerLeadsSearch}
                  onChange={(e) => setManagerLeadsSearch(e.target.value)}
                  placeholder="Search name, mobile, project..."
                  className="pl-8 pr-7 py-1.5 min-h-[40px] bg-surface-subtle border border-edge rounded-xl text-xs text-content-primary placeholder:text-content-muted focus:outline-none focus:border-brand-primary w-full sm:w-56 min-w-0"
                />
                {managerLeadsSearch && (
                  <button
                    type="button"
                    onClick={() => setManagerLeadsSearch('')}
                    aria-label="Clear Manager's Leads search"
                    className="absolute inset-y-0 right-0 pr-2 flex items-center text-content-muted hover:text-content-primary"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <select
                aria-label="Manager's Leads sort order"
                value={managerLeadsSortMode}
                onChange={(e) => {
                  setManagerLeadsSortMode(e.target.value as 'UPLOAD_ORDER' | 'RECENTLY_UPDATED');
                  setManagerLeadsPage(1);
                }}
                className="w-full sm:w-auto min-h-[40px] px-3 py-1.5 bg-surface-subtle border border-edge rounded-xl text-xs text-content-primary focus:outline-none focus:border-brand-primary"
              >
                <option value="UPLOAD_ORDER">Sort: Upload Order</option>
                <option value="RECENTLY_UPDATED">Sort: Recently Updated</option>
              </select>

              {renderDateRangeInputs({
                ariaPrefix: "Manager's Leads",
                dateField: managerLeadsDateFieldFilter,
                onDateFieldChange: (nextField) => {
                  setManagerLeadsDateFieldFilter(nextField);
                  if (managerLeadsStartDateFilter || managerLeadsEndDateFilter) {
                    setManagerLeadsPage(1);
                  }
                },
                startDate: managerLeadsStartDateFilter,
                onStartDateChange: (nextDate) => {
                  setManagerLeadsStartDateFilter(nextDate);
                  setManagerLeadsPage(1);
                },
                endDate: managerLeadsEndDateFilter,
                onEndDateChange: (nextDate) => {
                  setManagerLeadsEndDateFilter(nextDate);
                  setManagerLeadsPage(1);
                },
              })}
            </div>
          </div>

          <NewLeadTable
            title="Leads"
            leads={managerLeads}
            isLoading={isLoadingManagerLeads}
            error={managerLeadsError}
            isDemoMode={isDemoMode}
            onRetry={fetchManagerLeads}
            onLeadClick={handleFollowUpClick}
            onFollowUpClick={handleOpenQuickFollowUp}
            onAssignLeadClick={handleOpenManagerLeadAssign}
            onShowNotice={onShowPlaceholderNotice}
            hideAgentFilter={false}
            initialStageFilter={managerLeadsStageFilter}
            onStageFilterChange={(nextStage) => {
              setManagerLeadsStageFilter(parseStageParam(nextStage));
              setManagerLeadsPage(1);
            }}
            showProjectFilter={true}
            projectOptions={availableProjects}
            initialProjectFilter={managerLeadsProjectFilter}
            onProjectFilterChange={(nextProject) => {
              setManagerLeadsProjectFilter(parseProjectParam(nextProject));
              setManagerLeadsPage(1);
            }}
            onResetServerFilters={() => {
              setManagerLeadsSearch('');
              setManagerLeadsStageFilter('ALL');
              setManagerLeadsProjectFilter('ALL');
              setManagerLeadsStartDateFilter('');
              setManagerLeadsEndDateFilter('');
              setManagerLeadsPage(1);
            }}
            onExport={isAdminRole ? handleExportAllLeads : undefined}
            isExporting={isAdminRole ? isExportingAllLeads : false}
            statePersistenceKey={`leads-table:${location.pathname}:MANAGER_LEADS`}
            serverPagination={{
              page: managerLeadsPage,
              limit: managerLeadsLimit,
              total: managerLeadsFilteredTotal,
              totalPages: managerLeadsTotalPages,
              pageSizeOptions: PAGE_SIZE_OPTIONS,
              onPageChange: (nextPage) => setManagerLeadsPage(nextPage),
              onPageSizeChange: (nextLimit) => {
                setManagerLeadsLimit(nextLimit);
                setManagerLeadsPage(1);
              },
            }}
          />
        </div>
      )}

      {activeTab === 'ACTIVE' && (
        <div className="space-y-4 min-w-0">
          {canAccessUnassigned && (
            <div className="bg-surface-card border border-edge rounded-2xl p-3.5 sm:px-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs min-w-0">
              <div className="flex items-center gap-2 text-content-secondary font-medium min-w-0">
                <Users className="w-4 h-4 text-brand-primary shrink-0" />
                <span className="truncate">
                  {currentUser.role === 'ADMIN'
                    ? 'Organization Assigned Pipeline'
                    : `${currentUser.name}'s Team Assigned Pipeline`}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 w-full lg:w-auto min-w-0">
                {currentUser.role === 'ADMIN' && (
                  <button
                    type="button"
                    data-testid="pipeline-org-root-btn"
                    onClick={() => {
                      setAssignedManagerFilter('ALL');
                      setAssignedTeamLeaderFilter('ALL');
                      setAssignedAgentFilter('ALL');
                      setAssignedPage(1);
                    }}
                    title="Click to reset to complete organization hierarchy"
                    className={`w-full sm:w-auto min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                      assignedManagerFilter === 'ALL' &&
                      assignedTeamLeaderFilter === 'ALL' &&
                      assignedAgentFilter === 'ALL'
                        ? 'bg-blue-50 text-brand-primary border-blue-200'
                        : 'bg-surface-subtle text-content-primary border-edge hover:bg-slate-100'
                    }`}
                  >
                    {currentUser.name}
                  </button>
                )}

                {currentUser.role === 'ADMIN' && (
                  <select
                    aria-label="Filter by Manager"
                    data-testid="pipeline-manager-select"
                    value={assignedManagerFilter}
                    onChange={(e) => {
                      setAssignedManagerFilter(e.target.value);
                      setAssignedTeamLeaderFilter('ALL');
                      setAssignedAgentFilter('ALL');
                      setAssignedPage(1);
                    }}
                    className="w-full sm:w-auto min-h-[40px] px-3 py-1.5 bg-surface-subtle border border-edge rounded-xl text-xs text-content-primary focus:outline-none focus:border-brand-primary"
                  >
                    <option value="ALL">All Managers</option>
                    {hierarchyOptions.managers.map((mgr) => (
                      <option key={mgr.id} value={mgr.id}>
                        {mgr.name}
                      </option>
                    ))}
                  </select>
                )}

                {(currentUser.role === 'ADMIN' || currentUser.role === 'MANAGER') && (
                  <select
                    aria-label="Filter by Team Leader"
                    data-testid="pipeline-team-leader-select"
                    value={assignedTeamLeaderFilter}
                    onChange={(e) => {
                      setAssignedTeamLeaderFilter(e.target.value);
                      setAssignedAgentFilter('ALL');
                      setAssignedPage(1);
                    }}
                    className="w-full sm:w-auto min-h-[40px] px-3 py-1.5 bg-surface-subtle border border-edge rounded-xl text-xs text-content-primary focus:outline-none focus:border-brand-primary"
                  >
                    <option value="ALL">All Team Leaders</option>
                    {visibleFilterTeamLeaders.map((tl) => (
                      <option key={tl.id} value={tl.id}>
                        {tl.name}
                      </option>
                    ))}
                  </select>
                )}

                <select
                  aria-label="Filter by Sales Agent"
                  data-testid="pipeline-sales-agent-select"
                  value={assignedAgentFilter}
                  onChange={(e) => {
                    setAssignedAgentFilter(e.target.value);
                    setAssignedPage(1);
                  }}
                  className="w-full sm:w-auto min-h-[40px] px-3 py-1.5 bg-surface-subtle border border-edge rounded-xl text-xs text-content-primary focus:outline-none focus:border-brand-primary"
                >
                  <option value="ALL">All Sales Agents</option>
                  {visibleFilterAgents.map((agent) => (
                    <option key={agent.id} value={agent.id}>
                      {agent.name}
                    </option>
                  ))}
                </select>

                {renderSortAndDateControls('Assigned leads')}

                <button
                  type="button"
                  data-testid="pipeline-reset-filters-btn"
                  onClick={handleResetAssignedFilters}
                  disabled={!hasActiveAssignedFilters}
                  title={
                    hasActiveAssignedFilters
                      ? 'Reset all hierarchy, sort, date, and table filters'
                      : 'All filters are already at their default values'
                  }
                  className="inline-flex items-center justify-center gap-1.5 w-full sm:w-auto min-h-[40px] px-3 py-1.5 rounded-xl border border-edge bg-white text-xs font-semibold text-content-secondary hover:text-content-primary hover:bg-surface-subtle transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-white disabled:hover:text-content-secondary"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>Reset Filters</span>
                </button>
              </div>
            </div>
          )}

          {isPipelineDrilldown && (
            <div
              data-testid="pipeline-drilldown-banner"
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">Pipeline Stage Filter:</span>
                <span className="px-2 py-0.5 rounded-md bg-white border border-blue-200 font-semibold text-brand-primary">
                  {PIPELINE_STAGE_LABELS[pipelineStageParam] || pipelineStageParam}
                </span>
                {pipelinePeriodParam && (
                  <span className="px-2 py-0.5 rounded-md bg-white border border-blue-200 font-medium capitalize">
                    Period: {pipelinePeriodParam}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleResetAssignedFilters}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-blue-300 font-semibold text-blue-800 hover:bg-blue-100 cursor-pointer"
              >
                <X className="h-3 w-3" />
                Clear Pipeline Filter
              </button>
            </div>
          )}

          <NewLeadTable
            key={`assigned-leads-table-${assignedTableResetNonce}`}
            title={
              isPipelineDrilldown
                ? `Pipeline — ${PIPELINE_STAGE_LABELS[pipelineStageParam] || pipelineStageParam}`
                : canAccessUnassigned
                ? 'Assigned Leads'
                : 'New Lead'
            }
            leads={useServerStageLeads ? assignedLeads : newLeads}
            isLoading={useServerStageLeads ? isLoadingAssigned : isLoadingLeads}
            error={useServerStageLeads ? assignedError : leadsError}
            isDemoMode={isDemoMode}
            onRetry={useServerStageLeads ? fetchAssignedLeads : refreshLeads}
            onLeadClick={handleFollowUpClick}
            onFollowUpClick={handleOpenQuickFollowUp}
            onAssignLeadClick={canAccessUnassigned ? handleOpenAssignedLeadAssign : undefined}
            onShowNotice={onShowPlaceholderNotice}
            hideAgentFilter={currentUser.role === 'SALES'}
            initialStageFilter={stageFilter}
            onStageFilterChange={handleStageFilterChange}
            showProjectFilter={true}
            projectOptions={availableProjects}
            initialProjectFilter={projectFilter}
            onProjectFilterChange={handleProjectFilterChange}
            onResetServerFilters={handleResetTableFilters}
            onExport={isAdminRole ? handleExportAllLeads : undefined}
            isExporting={isAdminRole ? isExportingAllLeads : false}
            statePersistenceKey={`leads-table:${location.pathname}:ACTIVE`}
            serverPagination={
              useServerStageLeads
                ? {
                    page: assignedPage,
                    limit: assignedLimit,
                    total: assignedFilteredTotal,
                    totalPages: assignedTotalPages,
                    pageSizeOptions: PAGE_SIZE_OPTIONS,
                    onPageChange: (nextPage) => setAssignedPage(nextPage),
                    onPageSizeChange: (nextLimit) => {
                      setAssignedLimit(nextLimit);
                      setAssignedPage(1);
                    },
                  }
                : undefined
            }
          />
        </div>
      )}

      {activeTab === 'UNASSIGNED' && canAccessUnassigned && (
        <div className="space-y-4 min-w-0">
          <div className="bg-surface-card border border-edge rounded-2xl p-3.5 sm:px-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs min-w-0">
            {/* Sub-tabs: Manual Leads | Automation Leads (LEFT side of Sort & Date controls) */}
            <div
              className="inline-flex items-center gap-1.5 bg-surface-subtle p-1 rounded-xl border border-edge w-full sm:w-auto shrink-0"
              role="tablist"
              aria-label="Unassigned lead origin tabs"
            >
              <button
                type="button"
                role="tab"
                aria-selected={unassignedSubTab === 'MANUAL'}
                data-testid="unassigned-subtab-manual"
                onClick={() => handleUnassignedSubTabChange('MANUAL')}
                className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  unassignedSubTab === 'MANUAL'
                    ? 'bg-white text-brand-primary shadow-xs border border-edge'
                    : 'text-content-muted hover:text-content-primary'
                }`}
              >
                <UserRound className="w-3.5 h-3.5 shrink-0" />
                <span>Manual Leads</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                    unassignedSubTab === 'MANUAL'
                      ? 'bg-blue-100 text-brand-primary'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {renderUnassignedBadgeValue(unassignedCounts?.manual)}
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={unassignedSubTab === 'AUTOMATION'}
                data-testid="unassigned-subtab-automation"
                onClick={() => handleUnassignedSubTabChange('AUTOMATION')}
                className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  unassignedSubTab === 'AUTOMATION'
                    ? 'bg-white text-indigo-700 shadow-xs border border-indigo-200'
                    : 'text-content-muted hover:text-content-primary'
                }`}
              >
                <Bot className="w-3.5 h-3.5 shrink-0" />
                <span>Automation Leads</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                    unassignedSubTab === 'AUTOMATION'
                      ? 'bg-indigo-100 text-indigo-700'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {isAdminRole
                    ? renderUnassignedBadgeValue(automationPoolCount ?? 0)
                    : renderUnassignedBadgeValue(unassignedCounts?.automation)}
                </span>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-end gap-2.5 min-w-0">
              {renderSortAndDateControls('Unassigned leads')}
              {isAdminRole && (
                <div className="relative" ref={exportMenuRef}>
                  <button
                    type="button"
                    data-testid="unassigned-export-excel-btn"
                    disabled={isExportingUnassigned}
                    onClick={() => setIsExportMenuOpen((v) => !v)}
                    aria-haspopup="menu"
                    aria-expanded={isExportMenuOpen}
                    className="w-full sm:w-auto min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span>{isExportingUnassigned ? 'Exporting...' : 'Export Excel'}</span>
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  </button>
                  {isExportMenuOpen && (
                    <div
                      role="menu"
                      data-testid="unassigned-export-menu"
                      className="absolute right-0 mt-1.5 w-72 max-w-[90vw] rounded-xl border border-edge bg-surface-card shadow-xl z-40 py-1.5 text-left"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        data-testid="export-option-all"
                        onClick={() => void handleExportUnassignedExcel('ALL')}
                        className="w-full px-3.5 py-2 hover:bg-surface-subtle text-left cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-xs font-semibold text-content-primary">
                          <span>All Unassigned Leads</span>
                          <span className="text-[10px] text-content-muted">
                            {unassignedCounts ? unassignedCounts.manual : '—'}
                          </span>
                        </div>
                        <div className="text-[10px] text-content-muted">
                          Both Manual &amp; Automation sheets (ignores filters)
                        </div>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        data-testid="export-option-manual"
                        onClick={() => void handleExportUnassignedExcel('MANUAL')}
                        className="w-full px-3.5 py-2 hover:bg-surface-subtle text-left cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-xs font-semibold text-content-primary">
                          <span>Manual Leads Only</span>
                          <span className="text-[10px] text-content-muted">
                            {unassignedCounts ? unassignedCounts.manual : '—'}
                          </span>
                        </div>
                        <div className="text-[10px] text-content-muted">
                          All manual unassigned records (23 columns)
                        </div>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        data-testid="export-option-automation"
                        onClick={() => void handleExportUnassignedExcel('AUTOMATION')}
                        className="w-full px-3.5 py-2 hover:bg-surface-subtle text-left cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-xs font-semibold text-content-primary">
                          <span>Automation Leads Only</span>
                          <span className="text-[10px] text-content-muted">
                            {isAdminRole
                              ? automationPoolCount ?? 0
                              : unassignedCounts
                                ? unassignedCounts.automation
                                : '—'}
                          </span>
                        </div>
                        <div className="text-[10px] text-content-muted">
                          All imported automation unassigned leads (29 columns)
                        </div>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        data-testid="export-option-filtered"
                        onClick={() => void handleExportUnassignedExcel('FILTERED')}
                        className="w-full px-3.5 py-2 hover:bg-surface-subtle text-left cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-xs font-semibold text-content-primary">
                          <span>Filtered Results</span>
                          <span className="text-[10px] text-content-muted">
                            {unassignedSubTab === 'MANUAL'
                              ? unassignedFilteredTotal
                              : autoUnassignedFilteredTotal}
                          </span>
                        </div>
                        <div className="text-[10px] text-content-muted">
                          Current tab &amp; active search/filters across all pages
                        </div>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        data-testid="export-option-selected"
                        disabled={activeSelectedUnassignedIds.length === 0}
                        onClick={() => void handleExportUnassignedExcel('SELECTED')}
                        className="w-full px-3.5 py-2 hover:bg-surface-subtle text-left cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <div className="flex items-center justify-between text-xs font-semibold text-content-primary">
                          <span>Selected Leads</span>
                          <span className="text-[10px] text-content-muted">
                            {activeSelectedUnassignedIds.length}
                          </span>
                        </div>
                        <div className="text-[10px] text-content-muted">
                          Explicitly checked CRM lead IDs across pages
                        </div>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {unassignedSubTab === 'MANUAL' ? (
            <UnassignedLeadTable
              leads={unassignedLeads}
              isLoading={isLoadingUnassigned}
              error={unassignedError}
              onRetry={fetchUnassignedLeads}
              onAssignClick={handleOpenSingleAssign}
              onBulkAssignClick={handleOpenBulkAssign}
              onFollowUpClick={handleOpenUnassignedFollowUp}
              onLogCallClick={handleOpenUnassignedLogCall}
              selectedIds={selectedManualIds}
              onSelectedIdsChange={setSelectedManualIds}
              serverPagination={{
                page: unassignedPage,
                limit: unassignedLimit,
                total: unassignedFilteredTotal,
                totalPages: unassignedTotalPages,
                searchTerm: unassignedSearch,
                onSearchChange: (val) => setUnassignedSearch(val),
                selectedReason: unassignedReason,
                onReasonChange: (val) => {
                  setUnassignedReason(val);
                  setUnassignedPage(1);
                },
                pageSizeOptions: PAGE_SIZE_OPTIONS,
                onPageChange: (nextPage) => setUnassignedPage(nextPage),
                onPageSizeChange: (nextLimit) => {
                  setUnassignedLimit(nextLimit);
                  setUnassignedPage(1);
                },
              }}
            />
          ) : (
            <AutomationUnassignedLeadTable
              leads={autoUnassignedLeads}
              isLoading={isLoadingAutoUnassigned}
              error={autoUnassignedError}
              isAdmin={currentUser.role === 'ADMIN'}
              isPoolMode={currentUser.role === 'ADMIN'}
              isExporting={isExportingPool}
              isPrinting={isPrintingPool}
              onExportExcel={handleExportPoolExcel}
              onPrint={handlePrintPool}
              onRetry={fetchAutoUnassignedLeads}
              onOpenLeadDetails={handleOpenUnassignedDetails}
              onAssignClick={handleOpenSingleAssign}
              onBulkAssignClick={handleOpenBulkAssign}
              onFollowUpClick={handleOpenUnassignedFollowUp}
              onLogCallClick={handleOpenUnassignedLogCall}
              selectedIds={selectedAutoIds}
              onSelectedIdsChange={setSelectedAutoIds}
              filters={autoFilters}
              onFiltersChange={(next) => {
                setAutoFilters(next);
                setAutoUnassignedPage(1);
              }}
              onResetFilters={() => {
                setAutoFilters(defaultAutoFilters);
                setDebouncedAutoSearch('');
                setAutoUnassignedPage(1);
              }}
              page={autoUnassignedPage}
              limit={autoUnassignedLimit}
              total={autoUnassignedFilteredTotal}
              totalPages={autoUnassignedTotalPages}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              onPageChange={(nextPage) => setAutoUnassignedPage(nextPage)}
              onPageSizeChange={(nextLimit) => {
                setAutoUnassignedLimit(nextLimit);
                setAutoUnassignedPage(1);
              }}
            />
          )}
        </div>
      )}

      {activeTab === 'DUPLICATES' && (
        <DuplicateDataPage
          isEmbedded={true}
          currentUser={currentUser}
          onReopened={() => {
            hasAssignedBadgeCountRef.current = false;
            hasManagerLeadsBadgeCountRef.current = false;
            fetchDuplicateSummary();
            if (canAccessUnassigned) {
              fetchTabBadgeCounts({
                includeAssigned: true,
                includeUnassigned: true,
                includeManagerLeads: isManagerRole,
              });
              fetchAssignedLeads();
              fetchUnassignedLeads();
              if (isManagerRole) {
                fetchManagerLeads();
              }
            } else {
              if (useServerStageLeads) {
                fetchAssignedLeads();
              }
              refreshLeads();
            }
          }}
        />
      )}

      {activeTab === 'REJECTED' && (
        <RejectedLeadTable
          leads={rejectedLeads}
          isLoading={isLoadingRejected}
          error={rejectedError}
          totalCount={rejectedTotalCount}
          initialOutcomeFilter={
            pipelineStageParam === 'DEAL_LOST'
              ? 'DEAL_LOST'
              : pipelineStageParam === 'NOT_INTERESTED'
                ? 'NOT_INTERESTED'
                : rejectedClosureParam
          }
          onRetry={fetchRejectedLeads}
          onViewDetails={handleViewRejectedDetails}
        />
      )}

      {/* Assign / Reassign Lead Modal */}
      <AssignLeadModal
        isOpen={isAssignModalOpen}
        onClose={() => setIsAssignModalOpen(false)}
        selectedLeads={leadsToAssign}
        currentUser={currentUser}
        isReassignment={isAssignReassignment}
        onSuccess={handleAssignSuccess}
      />

      {/* Quick Call Log Modal for Unassigned Leads Tab */}
      <QuickCallLogModal
        lead={quickLogUnassignedLead}
        isOpen={Boolean(quickLogUnassignedLead)}
        onClose={() => setQuickLogUnassignedLead(null)}
        onLogged={() => {
          if (canAccessUnassigned) {
            fetchUnassignedLeads();
            fetchTabBadgeCounts({
              includeAssigned: true,
              includeUnassigned: true,
              includeManagerLeads: isManagerRole,
            });
            fetchAssignedLeads();
            if (isManagerRole) {
              fetchManagerLeads();
            }
          } else {
            if (useServerStageLeads) {
              fetchAssignedLeads();
            }
            refreshLeads();
          }
        }}
      />

      {/* New Enquiry Modal */}
      <NewEnquiryModal
        isOpen={isNewEnquiryModalOpen}
        onClose={() => setIsNewEnquiryModalOpen(false)}
        isDemoMode={isDemoMode}
        onEnquiryCreated={(lead, rawEnquiry) => {
          hasLoadedProjectsRef.current = false;
          if (canAccessUnassigned) {
            hasAssignedBadgeCountRef.current = false;
            hasManagerLeadsBadgeCountRef.current = false;
            fetchTabBadgeCounts({
              includeAssigned: true,
              includeUnassigned: true,
              includeManagerLeads: isManagerRole,
            });
            fetchAssignedLeads();
            fetchUnassignedLeads();
            if (isManagerRole) {
              fetchManagerLeads();
            }
          } else {
            if (useServerStageLeads) {
              fetchAssignedLeads();
            }
            refreshLeads();
          }
          const assignedId =
            lead.assignedTo?.id ||
            (rawEnquiry?.assignedTo as any)?._id?.toString() ||
            (rawEnquiry?.assignedTo as any)?.id?.toString() ||
            (typeof rawEnquiry?.assignedTo === 'string' ? rawEnquiry.assignedTo : null);

          if (currentUser.role === 'SALES' && assignedId && assignedId !== currentUser.id) {
            onShowPlaceholderNotice(
              `Lead "${lead.name}" created and assigned to ${lead.assignedTo?.name || 'peer agent'} via Round Robin.`
            );
          }
        }}
      />
    </div>
  );
};