import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useOutletContext, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { Plus, RefreshCw, XCircle, Filter, FileSpreadsheet, Inbox, Copy, Users, Search, X, Briefcase } from 'lucide-react';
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
import { AssignLeadModal } from './components/AssignLeadModal.js';
import { QuickCallLogModal } from '../sales-dashboard/components/QuickCallLogModal.js';
import { DuplicateDataPage } from '../duplicate-data/DuplicateDataPage.js';
import { NewEnquiryModal } from '../sales-dashboard/components/NewEnquiryModal.js';
import { mapEnquiryToNewLeadItem, useSalesDashboard } from '../sales-dashboard/hooks/useSalesDashboard.js';
import { NewLeadItem } from '../sales-dashboard/types/dashboard.types.js';
import { matchesTableFilters, TableFilterState } from '../sales-dashboard/utils/dashboardFilters.js';
import {
  formatCrmNextFollowUpLabel,
  formatCrmTimestampParts,
  getFollowUpOutcomeMeta,
  getWorkflowStageMeta,
} from '../../utils/followUpOutcome.js';
import { resolveEnquiryForAssignment } from '../../utils/resolveEnquiryForAssignment.js';
import { resolveLeadHierarchyDisplay } from '../../utils/leadHierarchy.js';
import {
  ASSIGNMENT_LOCKED_MESSAGE,
  isLeadAssignmentLockedForSupervisor,
} from '../../utils/leadAssignment.js';
import { enquiryService } from '../../services/enquiry.service.js';
import {
  ActiveManagerSummary,
  EligibleAgentSummary,
  IEnquiry,
} from '../../types/enquiry.types.js';

interface OutletContextType {
  currentUser: UserProfile;
  onShowPlaceholderNotice: (featureName: string) => void;
}

export type LeadTab = 'MANAGER_LEADS' | 'ACTIVE' | 'UNASSIGNED' | 'DUPLICATES' | 'REJECTED';

export interface LeadsPageProps {
  defaultTab?: LeadTab;
}

const VALID_STAGE_FILTERS = ['FOLLOW_UP', 'MEETING_PLAN', 'SITE_VISIT_PLAN', 'DEAL_DONE'] as const;
const PAGE_SIZE_OPTIONS = [10, 25, 50];

const parseStageParam = (stageParam: string | null): string => {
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
  const upper = raw?.trim().toUpperCase();
  if (
    upper === 'REJECTED' ||
    upper === 'DEAL_LOST' ||
    upper === 'BOOKED_OUTER_SIDE' ||
    upper === 'JUNK' ||
    upper === 'LEGACY'
  ) {
    return upper;
  }
  return 'ALL';
};

const escapeCsvCell = (rawValue: unknown): string => {
  const str = rawValue === undefined || rawValue === null ? '' : String(rawValue);
  const trimmedLeading = str.trimStart();
  const safe =
    trimmedLeading.length > 0 && /^[=+\-@\t\r]/.test(trimmedLeading) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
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
    assignedAgentFilter?: string;
    sortMode?: 'UPLOAD_ORDER' | 'RECENTLY_UPDATED';
    dateFieldFilter?: 'createdAt' | 'updatedAt';
    startDateFilter?: string;
    endDateFilter?: string;
    unassignedPage?: number;
    unassignedLimit?: number;
    unassignedSearch?: string;
    unassignedReason?: string;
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
    () => parseClosureTypeParam(searchParams.get('closureType'))
  );
  const [availableProjects, setAvailableProjects] = useState<string[]>([]);
  const [isExportingAssigned, setIsExportingAssigned] = useState<boolean>(false);
  const useServerStageLeads =
    canAccessUnassigned ||
    stageFilter !== 'ALL' ||
    projectFilter !== 'ALL' ||
    outcomeQueryFilter !== 'ALL';

  useEffect(() => {
    setActiveTab(getInitialTab());
    setStageFilter(parseStageParam(searchParams.get('stage')));
    setProjectFilter(parseProjectParam(searchParams.get('project')));
    setOutcomeQueryFilter(searchParams.get('outcome')?.trim().toUpperCase() || 'ALL');
    setRejectedClosureParam(parseClosureTypeParam(searchParams.get('closureType')));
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

  // Unassigned leads server-paginated state (Admin & Manager only)
  const [unassignedLeads, setUnassignedLeads] = useState<IEnquiry[]>([]);
  const [isLoadingUnassigned, setIsLoadingUnassigned] = useState<boolean>(false);
  const [unassignedError, setUnassignedError] = useState<string | null>(null);
  const [unassignedTotalCount, setUnassignedTotalCount] = useState<number>(0);
  const [unassignedFilteredTotal, setUnassignedFilteredTotal] = useState<number>(0);
  const [unassignedTotalPages, setUnassignedTotalPages] = useState<number>(1);
  const [unassignedPage, setUnassignedPage] = useState<number>(() => Math.max(1, Number(restoredLeadsState?.unassignedPage) || 1));
  const [unassignedLimit, setUnassignedLimit] = useState<number>(() => PAGE_SIZE_OPTIONS.includes(Number(restoredLeadsState?.unassignedLimit)) ? Number(restoredLeadsState?.unassignedLimit) : 10);
  const [unassignedSearch, setUnassignedSearch] = useState<string>(() => restoredLeadsState?.unassignedSearch || '');
  const [debouncedUnassignedSearch, setDebouncedUnassignedSearch] = useState<string>(() => (restoredLeadsState?.unassignedSearch || '').trim());
  const [unassignedReason, setUnassignedReason] = useState<string>(() => restoredLeadsState?.unassignedReason || 'ALL');
  const unassignedFetchSeqRef = useRef<number>(0);

  // Assigned leads server-paginated state (Admin & Manager only)
  const [assignedLeads, setAssignedLeads] = useState<NewLeadItem[]>([]);
  const [isLoadingAssigned, setIsLoadingAssigned] = useState<boolean>(false);
  const [assignedError, setAssignedError] = useState<string | null>(null);
  const [assignedTotalCount, setAssignedTotalCount] = useState<number>(0);
  const [assignedFilteredTotal, setAssignedFilteredTotal] = useState<number>(0);
  const [assignedTotalPages, setAssignedTotalPages] = useState<number>(1);
  const [assignedPage, setAssignedPage] = useState<number>(() => Math.max(1, Number(restoredLeadsState?.assignedPage) || 1));
  const [assignedLimit, setAssignedLimit] = useState<number>(() => PAGE_SIZE_OPTIONS.includes(Number(restoredLeadsState?.assignedLimit)) ? Number(restoredLeadsState?.assignedLimit) : 10);
  const [assignedManagerFilter, setAssignedManagerFilter] = useState<string>(() => restoredLeadsState?.assignedManagerFilter || 'ALL');
  const [assignedAgentFilter, setAssignedAgentFilter] = useState<string>(() => restoredLeadsState?.assignedAgentFilter || 'ALL');
  const [sortMode, setSortMode] = useState<'UPLOAD_ORDER' | 'RECENTLY_UPDATED'>(() => restoredLeadsState?.sortMode === 'RECENTLY_UPDATED' ? 'RECENTLY_UPDATED' : 'UPLOAD_ORDER');
  const [dateFieldFilter, setDateFieldFilter] = useState<'createdAt' | 'updatedAt'>(() => restoredLeadsState?.dateFieldFilter === 'updatedAt' ? 'updatedAt' : 'createdAt');
  const [startDateFilter, setStartDateFilter] = useState<string>(() => restoredLeadsState?.startDateFilter || '');
  const [endDateFilter, setEndDateFilter] = useState<string>(() => restoredLeadsState?.endDateFilter || '');
  const [managers, setManagers] = useState<ActiveManagerSummary[]>([]);
  const [filterAgents, setFilterAgents] = useState<EligibleAgentSummary[]>([]);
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
  const [isExportingManagerLeads, setIsExportingManagerLeads] = useState<boolean>(false);
  const managerLeadsFetchSeqRef = useRef<number>(0);

  // Persist Leads pagination, search, and filter state for step-by-step Back restoration
  useEffect(() => {
    saveViewState(leadsStateKey, {
      assignedPage,
      assignedLimit,
      assignedManagerFilter,
      assignedAgentFilter,
      sortMode,
      dateFieldFilter,
      startDateFilter,
      endDateFilter,
      unassignedPage,
      unassignedLimit,
      unassignedSearch,
      unassignedReason,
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
    assignedAgentFilter,
    sortMode,
    dateFieldFilter,
    startDateFilter,
    endDateFilter,
    unassignedPage,
    unassignedLimit,
    unassignedSearch,
    unassignedReason,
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
        const res = await enquiryService.getEnquiries({
          status: 'CLOSED',
          rejected: true,
          limit: badgeOnly ? 1 : 100
        });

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
  }, []);

  // Fetch active filter metadata (strictly role-scoped)
  const fetchFilterMeta = useCallback(async () => {
    if (!canAccessUnassigned) return;
    try {
      const [rosterRes, managersRes] = await Promise.all([
        enquiryService.getTeamRoster().catch(() => null),
        currentUser.role === 'ADMIN'
          ? enquiryService.getActiveManagers().catch(() => null)
          : Promise.resolve(null),
      ]);

      if (managersRes?.success && Array.isArray(managersRes.data?.managers)) {
        setManagers(
          managersRes.data.managers.filter((m) => m.role === 'MANAGER' || m.role === 'ADMIN')
        );
      }

      if (rosterRes?.success && (Array.isArray(rosterRes.data?.agents) || Array.isArray(rosterRes.data?.teamLeaders))) {
        const currentId = String(currentUser.id || (currentUser as any)._id || '').trim();
        const rawMembers = [
          ...(rosterRes.data.agents || []),
          ...(currentUser.role === 'MANAGER' ? rosterRes.data.teamLeaders || [] : []),
        ];
        const seenIds = new Set<string>();
        const scopedAgents = rawMembers.filter((a) => {
          const aid = (a.id || (a as any)._id || '').toString().trim();
          if (!aid || aid === 'undefined' || !a.isActive) return false;
          if (currentUser.role === 'MANAGER' || currentUser.role === 'TEAM_LEADER') {
            if (aid === currentId) return false;
            if (!((a.isAssignedToCurrentManager || a.managerId === currentUser.id) && a.isTeamActive !== false)) {
              return false;
            }
          }
          if (seenIds.has(aid)) return false;
          seenIds.add(aid);
          return true;
        });

        setFilterAgents(scopedAgents);
      }
    } catch {
      // Non-fatal metadata fetch error
    }
  }, [canAccessUnassigned, currentUser.id, currentUser.role]);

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
    [currentUser, isManagerRole]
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
      try {
        const [assignedBadgeRes, unassignedBadgeRes, managerLeadsBadgeRes] = await Promise.all([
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
        ]);

        if (assignedBadgeRes?.success && assignedBadgeRes.data) {
          const total =
            assignedBadgeRes.data.pagination?.total ??
            assignedBadgeRes.data.pagination?.totalCount ??
            0;
          hasAssignedBadgeCountRef.current = true;
          setAssignedTotalCount(total);
        }
        if (unassignedBadgeRes?.success && unassignedBadgeRes.data) {
          const total =
            unassignedBadgeRes.data.pagination?.total ??
            unassignedBadgeRes.data.pagination?.totalCount ??
            0;
          setUnassignedTotalCount(total);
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
        // Non-fatal badge fetch error
      }
    },
    [canAccessUnassigned, isManagerRole]
  );

  // Fetch unassigned leads from backend (strict DB filtering & server pagination)
  const fetchUnassignedLeads = useCallback(async () => {
    if (!canAccessUnassigned) return;
    const reqSeq = ++unassignedFetchSeqRef.current;
    setIsLoadingUnassigned(true);
    setUnassignedError(null);
    const hasFilters =
      Boolean(debouncedUnassignedSearch) ||
      unassignedReason !== 'ALL' ||
      Boolean(startDateFilter) ||
      Boolean(endDateFilter);
    try {
      const [res, badgeRes] = await Promise.all([
        enquiryService.getEnquiries({
          unassigned: true,
          assignedOnly: false,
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
        }),
        hasFilters
          ? enquiryService.getEnquiries({
              unassigned: true,
              assignedOnly: false,
              status: 'ACTIVE',
              excludeCompletedDeals: true,
              page: 1,
              limit: 1,
            })
          : Promise.resolve(null),
      ]);

      if (reqSeq !== unassignedFetchSeqRef.current) return;

      if (res.success && res.data) {
        const rawRows = res.data.enquiries || [];
        const rows = rawRows.filter((e) => !hasValidAssignedUser(e));
        const serverTotal =
          res.data.pagination?.total ??
          res.data.pagination?.totalCount ??
          rows.length;
        const effectiveTotal =
          rawRows.length > 0 && rows.length === 0 ? 0 : serverTotal;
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

        if (hasFilters && badgeRes?.success && badgeRes.data) {
          const unfilteredTotal =
            badgeRes.data.pagination?.total ??
            badgeRes.data.pagination?.totalCount ??
            effectiveTotal;
          setUnassignedTotalCount(unfilteredTotal);
        } else {
          setUnassignedTotalCount(effectiveTotal);
        }
      } else {
        setUnassignedError(res.message || 'Failed to load unassigned leads.');
      }
    } catch (err: unknown) {
      if (reqSeq === unassignedFetchSeqRef.current) {
        setUnassignedError(err instanceof Error ? err.message : 'Error fetching unassigned leads.');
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
    const hasFilters =
      stageFilter !== 'ALL' ||
      projectFilter !== 'ALL' ||
      outcomeQueryFilter !== 'ALL' ||
      (currentUser.role === 'ADMIN' && assignedManagerFilter !== 'ALL') ||
      assignedAgentFilter !== 'ALL' ||
      Boolean(startDateFilter) ||
      Boolean(endDateFilter);
    try {
      const [res, badgeRes] = await Promise.all([
        enquiryService.getEnquiries({
          assignedOnly: true,
          unassigned: false,
          ...(isDealDoneStage
            ? { completedDeals: true, excludeCompletedDeals: false }
            : { status: 'ACTIVE', excludeCompletedDeals: true }),
          currentStage: stageFilter !== 'ALL' ? stageFilter : undefined,
          project: projectFilter !== 'ALL' ? projectFilter : undefined,
          lastFollowUpOutcome:
            outcomeQueryFilter !== 'ALL' ? outcomeQueryFilter : undefined,
          includeProjects: !hasLoadedProjectsRef.current ? true : undefined,
          page: assignedPage,
          limit: assignedLimit,
          managerId:
            currentUser.role === 'ADMIN' && assignedManagerFilter !== 'ALL'
              ? assignedManagerFilter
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
    assignedAgentFilter,
    sortMode,
    dateFieldFilter,
    startDateFilter,
    endDateFilter,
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
        fetchUnassignedLeads();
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
    return () => {
      window.removeEventListener('nueways:reconnected', handleSync);
      window.removeEventListener('crm:notification-refresh', handleSync);
      window.removeEventListener('nueways:duplicate-reopened', handleSync);
      window.removeEventListener('nueways:duplicate-updated', handleSync);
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
    fetchAssignedLeads,
    refreshLeads,
  ]);

  useEffect(() => {
    if (activeTab === 'REJECTED') {
      if (!hasLoadedFullRejectedRef.current) {
        fetchRejectedLeads(false);
      }
    } else if (activeTab === 'MANAGER_LEADS' && isManagerRole) {
      fetchManagerLeads();
    } else if (activeTab === 'UNASSIGNED' && canAccessUnassigned) {
      fetchUnassignedLeads();
    } else if (activeTab === 'ACTIVE' && useServerStageLeads) {
      fetchAssignedLeads();
    }
  }, [
    activeTab,
    canAccessUnassigned,
    isManagerRole,
    useServerStageLeads,
    fetchRejectedLeads,
    fetchManagerLeads,
    fetchUnassignedLeads,
    fetchAssignedLeads,
  ]);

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

  const handleResetTableFilters = useCallback(() => {
    setStageFilter('ALL');
    setProjectFilter('ALL');
    setAssignedPage(1);
    if (activeTab === 'ACTIVE') {
      setSearchParams((prev) => {
        const nextParams = new URLSearchParams(prev);
        nextParams.delete('stage');
        nextParams.delete('project');
        return nextParams;
      });
    }
  }, [activeTab, setSearchParams]);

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

  const handleOpenUnassignedFollowUp = (lead: IEnquiry) => {
    const rawStage = String((lead as any).currentStage || '').trim().toUpperCase();
    if (!rawStage || rawStage === 'FOLLOW_UP' || rawStage === '01. FOLLOW-UP') {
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
        setUnassignedLeads((prev) =>
          prev.filter((l) => !assignedIds.has(l.id || (l as any)._id))
        );
        setUnassignedTotalCount((prev) => Math.max(0, prev - assignedCount));
        setUnassignedFilteredTotal((prev) => Math.max(0, prev - assignedCount));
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
        fetchUnassignedLeads();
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
        fetchUnassignedLeads();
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

  const handleExportAssignedLeads = useCallback(
    async (tableFilters: TableFilterState) => {
      setIsExportingAssigned(true);
      try {
        const effectiveStage =
          tableFilters.stage && tableFilters.stage !== 'ALL' ? tableFilters.stage : stageFilter;
        const effectiveProject =
          tableFilters.project && tableFilters.project !== 'ALL'
            ? tableFilters.project
            : projectFilter;
        const isDealDoneStage = effectiveStage === 'DEAL_DONE';

        const candidateRows: NewLeadItem[] = [];
        if (isDemoMode) {
          candidateRows.push(...(useServerStageLeads ? assignedLeads : newLeads));
        } else {
          const exportPageSize = 100;
          let currentPage = 1;
          let totalPagesToFetch = 1;

          do {
            const res = await enquiryService.getEnquiries({
              assignedOnly: true,
              unassigned: false,
              ...(isDealDoneStage
                ? { completedDeals: true, excludeCompletedDeals: false }
                : { status: 'ACTIVE', excludeCompletedDeals: true }),
              currentStage: effectiveStage !== 'ALL' ? effectiveStage : undefined,
              project: effectiveProject !== 'ALL' ? effectiveProject : undefined,
              page: currentPage,
              limit: exportPageSize,
              managerId:
                canAccessUnassigned &&
                currentUser.role === 'ADMIN' &&
                assignedManagerFilter !== 'ALL'
                  ? assignedManagerFilter
                  : undefined,
              assignedTo:
                canAccessUnassigned && assignedAgentFilter !== 'ALL'
                  ? assignedAgentFilter
                  : undefined,
              sortBy:
                canAccessUnassigned && sortMode === 'RECENTLY_UPDATED'
                  ? 'updatedAt'
                  : 'createdAt',
              sortOrder: 'desc',
              dateField:
                canAccessUnassigned && (startDateFilter || endDateFilter)
                  ? dateFieldFilter
                  : undefined,
              startDate: canAccessUnassigned && startDateFilter ? startDateFilter : undefined,
              endDate: canAccessUnassigned && endDateFilter ? endDateFilter : undefined,
            });

            if (!res.success || !res.data) {
              throw new Error(res.message || 'Failed to fetch assigned leads for export.');
            }

            const rawRows = res.data.enquiries || [];
            const validRows = rawRows.filter(matchesAssignedLeadScope);
            const srOffset = (currentPage - 1) * exportPageSize;
            candidateRows.push(
              ...validRows.map((e, idx) => mapAssignedEnquiryRow(e, idx, srOffset))
            );

            const total =
              res.data.pagination?.total ??
              res.data.pagination?.totalCount ??
              candidateRows.length;
            totalPagesToFetch = Math.max(
              1,
              res.data.pagination?.totalPages ?? Math.ceil(total / exportPageSize)
            );
            if (rawRows.length === 0) break;
            currentPage += 1;
          } while (currentPage <= totalPagesToFetch);
        }

        const filteredRows = candidateRows.filter((lead) =>
          matchesTableFilters(lead, {
            ...tableFilters,
            agent: currentUser.role === 'SALES' ? 'ALL' : tableFilters.agent,
          })
        );

        if (filteredRows.length === 0) {
          onShowPlaceholderNotice('No assigned leads match the selected filters to export.');
          return;
        }

        const headers = [
          'Sr. No.',
          'Lead Name',
          'Mobile',
          'Project',
          'Assigned Agent',
          'Assigned Role',
          'Team Leader',
          'Reporting Manager',
          'Current Stage',
          'Status',
          'Follow-up Outcome',
          'Next Follow-up',
          'Remark',
          'Latest Remark',
          'Created At',
        ];

        const csvLines = [
          headers.map(escapeCsvCell).join(','),
          ...filteredRows.map((lead, idx) => {
            const stageLabel =
              getWorkflowStageMeta(lead.currentStage)?.label || lead.currentStage || '';
            const outcomeLabel = lead.lastFollowUpOutcome
              ? getFollowUpOutcomeMeta(lead.lastFollowUpOutcome)?.label ||
                lead.lastFollowUpOutcome
              : '';
            const nextFollowUpLabel =
              formatCrmNextFollowUpLabel(lead.nextFollowUpDate, lead.nextFollowUpTime) || '';
            const createdAtLabel =
              formatCrmTimestampParts(lead.createdAt)?.dateTimeLabel || '';
            const hierarchy = resolveLeadHierarchyDisplay(lead);

            return [
              idx + 1,
              lead.name || '',
              lead.mobile || '',
              lead.projectName || '',
              lead.assignedTo?.name || '',
              hierarchy.assignedUserRole || (lead.assignedTo as any)?.role || '',
              hierarchy.teamLeaderName || '',
              hierarchy.managerName || '',
              stageLabel,
              lead.status || 'ACTIVE',
              outcomeLabel,
              nextFollowUpLabel,
              lead.enquiryRemark || '',
              lead.remark || '',
              createdAtLabel,
            ]
              .map(escapeCsvCell)
              .join(',');
          }),
        ];

        const csvContent = `\uFEFF${csvLines.join('\r\n')}`;
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        const dateStamp = new Date().toISOString().slice(0, 10);
        const cleanedSlug =
          effectiveProject !== 'ALL'
            ? effectiveProject
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, '')
            : '';
        const projectSlug = cleanedSlug ? `-${cleanedSlug}` : '';
        link.href = url;
        link.download = `assigned-leads${projectSlug}-${dateStamp}.csv`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
      } catch (err: unknown) {
        onShowPlaceholderNotice(
          err instanceof Error ? err.message : 'Failed to export assigned leads.'
        );
      } finally {
        setIsExportingAssigned(false);
      }
    },
    [
      assignedAgentFilter,
      assignedLeads,
      assignedManagerFilter,
      canAccessUnassigned,
      currentUser.role,
      dateFieldFilter,
      endDateFilter,
      isDemoMode,
      matchesAssignedLeadScope,
      newLeads,
      onShowPlaceholderNotice,
      projectFilter,
      sortMode,
      stageFilter,
      startDateFilter,
      useServerStageLeads,
    ]
  );

  const handleExportManagerLeads = useCallback(
    async (tableFilters: TableFilterState) => {
      if (!isManagerRole) return;
      setIsExportingManagerLeads(true);
      try {
        const effectiveStage =
          tableFilters.stage && tableFilters.stage !== 'ALL'
            ? tableFilters.stage
            : managerLeadsStageFilter;
        const effectiveProject =
          tableFilters.project && tableFilters.project !== 'ALL'
            ? tableFilters.project
            : managerLeadsProjectFilter;

        const candidateRows: NewLeadItem[] = [];
        if (isDemoMode) {
          candidateRows.push(...managerLeads);
        } else {
          const exportPageSize = 100;
          let currentPage = 1;
          let totalPagesToFetch = 1;

          do {
            const res = await enquiryService.getEnquiries({
              ...buildManagerLeadsFilterParams(effectiveStage),
              currentStage: effectiveStage !== 'ALL' ? effectiveStage : undefined,
              project: effectiveProject !== 'ALL' ? effectiveProject : undefined,
              search: debouncedManagerLeadsSearch || undefined,
              page: currentPage,
              limit: exportPageSize,
              sortBy:
                managerLeadsSortMode === 'RECENTLY_UPDATED' ? 'updatedAt' : 'createdAt',
              sortOrder: 'desc',
              dateField:
                managerLeadsStartDateFilter || managerLeadsEndDateFilter
                  ? managerLeadsDateFieldFilter
                  : undefined,
              startDate: managerLeadsStartDateFilter || undefined,
              endDate: managerLeadsEndDateFilter || undefined,
            });

            if (!res.success || !res.data) {
              throw new Error(res.message || "Failed to fetch Manager's Leads for export.");
            }

            const rawRows = res.data.enquiries || [];
            const validRows = rawRows.filter(matchesManagerLeadScope);
            const srOffset = (currentPage - 1) * exportPageSize;
            candidateRows.push(
              ...validRows.map((e, idx) => mapAssignedEnquiryRow(e, idx, srOffset))
            );

            const total =
              res.data.pagination?.total ??
              res.data.pagination?.totalCount ??
              candidateRows.length;
            totalPagesToFetch = Math.max(
              1,
              res.data.pagination?.totalPages ?? Math.ceil(total / exportPageSize)
            );
            if (rawRows.length === 0) break;
            currentPage += 1;
          } while (currentPage <= totalPagesToFetch);
        }

        const filteredRows = candidateRows.filter((lead) =>
          matchesTableFilters(lead, tableFilters)
        );

        if (filteredRows.length === 0) {
          onShowPlaceholderNotice("No Manager's Leads match the selected filters to export.");
          return;
        }

        const headers = [
          'Sr. No.',
          'Lead Name',
          'Mobile',
          'Project',
          'Assigned Agent',
          'Assigned Role',
          'Team Leader',
          'Reporting Manager',
          'Current Stage',
          'Status',
          'Follow-up Outcome',
          'Next Follow-up',
          'Remark',
          'Latest Remark',
          'Created At',
        ];

        const csvLines = [
          headers.map(escapeCsvCell).join(','),
          ...filteredRows.map((lead, idx) => {
            const stageLabel =
              getWorkflowStageMeta(lead.currentStage)?.label || lead.currentStage || '';
            const outcomeLabel = lead.lastFollowUpOutcome
              ? getFollowUpOutcomeMeta(lead.lastFollowUpOutcome)?.label ||
                lead.lastFollowUpOutcome
              : '';
            const nextFollowUpLabel =
              formatCrmNextFollowUpLabel(lead.nextFollowUpDate, lead.nextFollowUpTime) || '';
            const createdAtLabel =
              formatCrmTimestampParts(lead.createdAt)?.dateTimeLabel || '';
            const hierarchy = resolveLeadHierarchyDisplay(lead);

            return [
              idx + 1,
              lead.name || '',
              lead.mobile || '',
              lead.projectName || '',
              lead.assignedTo?.name || '',
              hierarchy.assignedUserRole || (lead.assignedTo as any)?.role || '',
              hierarchy.teamLeaderName || '',
              hierarchy.managerName || '',
              stageLabel,
              lead.status || 'ACTIVE',
              outcomeLabel,
              nextFollowUpLabel,
              lead.enquiryRemark || '',
              lead.remark || '',
              createdAtLabel,
            ]
              .map(escapeCsvCell)
              .join(',');
          }),
        ];

        const csvContent = `\uFEFF${csvLines.join('\r\n')}`;
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        const dateStamp = new Date().toISOString().slice(0, 10);
        const cleanedSlug =
          effectiveProject !== 'ALL'
            ? effectiveProject
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, '')
            : '';
        const projectSlug = cleanedSlug ? `-${cleanedSlug}` : '';
        link.href = url;
        link.download = `${isTeamLeaderRole ? 'team-leaders-leads' : 'managers-leads'}${projectSlug}-${dateStamp}.csv`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
      } catch (err: unknown) {
        onShowPlaceholderNotice(
          err instanceof Error ? err.message : "Failed to export Manager's Leads."
        );
      } finally {
        setIsExportingManagerLeads(false);
      }
    },
    [
      isManagerRole,
      isDemoMode,
      managerLeads,
      managerLeadsStageFilter,
      managerLeadsProjectFilter,
      debouncedManagerLeadsSearch,
      managerLeadsSortMode,
      managerLeadsDateFieldFilter,
      managerLeadsStartDateFilter,
      managerLeadsEndDateFilter,
      buildManagerLeadsFilterParams,
      matchesManagerLeadScope,
      isTeamLeaderRole,
      onShowPlaceholderNotice,
    ]
  );

  const visibleFilterAgents = useMemo(() => {
    if (currentUser.role === 'ADMIN' && assignedManagerFilter !== 'ALL') {
      return filterAgents.filter((a) => a.managerId === assignedManagerFilter);
    }
    return filterAgents;
  }, [currentUser.role, assignedManagerFilter, filterAgents]);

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
              {unassignedTotalCount}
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
            onExport={handleExportManagerLeads}
            isExporting={isExportingManagerLeads}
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
                  <select
                    aria-label="Filter by Manager"
                    value={assignedManagerFilter}
                    onChange={(e) => {
                      setAssignedManagerFilter(e.target.value);
                      setAssignedAgentFilter('ALL');
                      setAssignedPage(1);
                    }}
                    className="w-full sm:w-auto min-h-[40px] px-3 py-1.5 bg-surface-subtle border border-edge rounded-xl text-xs text-content-primary focus:outline-none focus:border-brand-primary"
                  >
                    <option value="ALL">All Managers</option>
                    {managers.map((mgr) => (
                      <option key={mgr.id} value={mgr.id}>
                        {mgr.name}
                      </option>
                    ))}
                  </select>
                )}

                <select
                  aria-label="Filter by Sales Agent"
                  value={assignedAgentFilter}
                  onChange={(e) => {
                    setAssignedAgentFilter(e.target.value);
                    setAssignedPage(1);
                  }}
                  className="w-full sm:w-auto min-h-[40px] px-3 py-1.5 bg-surface-subtle border border-edge rounded-xl text-xs text-content-primary focus:outline-none focus:border-brand-primary"
                >
                  <option value="ALL">
                    {currentUser.role === 'ADMIN' ? 'All Sales Agents' : 'All Team Agents'}
                  </option>
                  {visibleFilterAgents.map((agent) => (
                    <option key={agent.id} value={agent.id}>
                      {agent.name}{agent.role === 'TEAM_LEADER' ? ' (Team Leader)' : ''}
                    </option>
                  ))}
                </select>

                {renderSortAndDateControls('Assigned leads')}
              </div>
            </div>
          )}

          <NewLeadTable
            title={canAccessUnassigned ? 'Assigned Leads' : 'New Lead'}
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
            onExport={handleExportAssignedLeads}
            isExporting={isExportingAssigned}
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
          <div className="bg-surface-card border border-edge rounded-2xl p-3.5 sm:px-5 shadow-xs flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-end gap-2.5 text-xs min-w-0">
            {renderSortAndDateControls('Unassigned leads')}
          </div>

          <UnassignedLeadTable
            leads={unassignedLeads}
            isLoading={isLoadingUnassigned}
            error={unassignedError}
            onRetry={fetchUnassignedLeads}
            onAssignClick={handleOpenSingleAssign}
            onBulkAssignClick={handleOpenBulkAssign}
            onFollowUpClick={handleOpenUnassignedFollowUp}
            onLogCallClick={handleOpenUnassignedLogCall}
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
          initialOutcomeFilter={rejectedClosureParam}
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