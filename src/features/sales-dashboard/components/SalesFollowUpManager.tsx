import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CalendarClock,
  CalendarDays,
  PhoneCall,
  ArrowRight,
  Clock,
  RefreshCw,
  Building2,
  CheckCircle2,
  X,
  UserCheck,
  AlertTriangle,
} from 'lucide-react';
import { Card } from '../../../components/ui/Card.js';
import { Button } from '../../../components/ui/Button.js';
import { LoadingState } from '../../../components/ui/LoadingState.js';
import {
  FollowUpBucket,
  FollowUpNineCategoryKey,
  FollowUpSevenStageKey,
  FollowUpStageCategory,
  FollowUpTenCategoryKey,
  SalesFollowUpItem,
  SalesFollowUpNineStageCounts,
  SalesFollowUpScheduleData,
  SalesFollowUpSevenStageCounts,
  SalesFollowUpStageCounts,
  SalesFollowUpTenStageCounts,
} from '../../../types/enquiry.types.js';
import { DashboardPeriod, NewLeadItem } from '../types/dashboard.types.js';
import { enquiryService } from '../../../services/enquiry.service.js';
import {
  formatFollowUpScheduleLabel,
  getFollowUpOutcomeMeta,
  getWorkflowStageMeta,
} from '../../../utils/followUpOutcome.js';
import { QuickCallLogModal } from './QuickCallLogModal.js';
import { LeadHierarchyDisplay } from '../../../components/ui/LeadHierarchyDisplay.js';
import { LeadMobileContactActions } from '../../../components/ui/LeadMobileContactActions.js';

export interface SalesFollowUpManagerProps {
  schedule: SalesFollowUpScheduleData;
  isLoading?: boolean;
  isDemoMode?: boolean;
  searchQuery?: string;
  selectedPeriod?: DashboardPeriod;
  viewerRole?: 'SALES' | 'MANAGER' | 'TEAM_LEADER' | 'ADMIN';
  classificationMode?: 'default' | 'manager_activity' | 'activity';
  useLegacyFourStageView?: boolean;
  mobileStagePills?: boolean;
  externalOpenBucketRequest?: { bucket: FollowUpBucket; seq: number } | null;
  onReassignClick?: (item: SalesFollowUpItem) => void;
  onRefresh: () => void;
}

interface BucketSectionConfig {
  key: FollowUpBucket;
  title: string;
  badgeText: string;
  description: string;
  emptyTitle: string;
  emptySubtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  iconBgCls: string;
  tagCls: string;
  totalBadgeCls: string;
  totalBadgeDisabledCls: string;
  stageBtnActiveCls: string;
  headerBorderCls: string;
}

const BUCKET_SECTIONS: BucketSectionConfig[] = [
  {
    key: 'PENDING',
    title: 'Pending Leads',
    badgeText: 'Pending Follow-ups',
    description: 'Scheduled date/time has passed without completion.',
    emptyTitle: 'No Pending Follow-ups',
    emptySubtitle: 'All overdue or missed follow-ups have been caught up.',
    icon: AlertCircle,
    iconBgCls: 'bg-rose-50 text-rose-700',
    tagCls: 'bg-rose-50 text-rose-700 border-rose-200',
    totalBadgeCls: 'bg-rose-100 text-rose-800 border-rose-200 hover:bg-rose-200/80 cursor-pointer',
    totalBadgeDisabledCls: 'bg-rose-50/70 text-rose-400 border-rose-200/70 cursor-not-allowed',
    stageBtnActiveCls:
      'bg-rose-50/80 text-rose-700 border-rose-200 hover:bg-rose-100 hover:border-rose-300 cursor-pointer shadow-2xs',
    headerBorderCls: 'border-l-4 border-l-rose-500',
  },
  {
    key: 'TODAY',
    title: "Today's Follow-ups",
    badgeText: "Today's Follow-ups",
    description: 'Follow-ups scheduled for today and awaiting completion.',
    emptyTitle: 'No Pending Follow-ups for Today',
    emptySubtitle: 'Follow-ups scheduled for today will appear here automatically.',
    icon: CalendarClock,
    iconBgCls: 'bg-blue-50 text-brand-primary',
    tagCls: 'bg-blue-50 text-brand-primary border-blue-200',
    totalBadgeCls: 'bg-blue-100 text-brand-primary border-blue-200 hover:bg-blue-200/80 cursor-pointer',
    totalBadgeDisabledCls: 'bg-blue-50/70 text-blue-400 border-blue-200/70 cursor-not-allowed',
    stageBtnActiveCls:
      'bg-blue-50/80 text-brand-primary border-blue-200 hover:bg-blue-100 hover:border-blue-300 cursor-pointer shadow-2xs',
    headerBorderCls: 'border-l-4 border-l-brand-primary',
  },
  {
    key: 'FUTURE',
    title: 'Future Leads',
    badgeText: 'Future Follow-ups',
    description: 'Upcoming follow-ups scheduled for future dates.',
    emptyTitle: 'No Future Follow-ups Scheduled',
    emptySubtitle: 'Schedule a next follow-up after speaking with a customer.',
    icon: CalendarDays,
    iconBgCls: 'bg-emerald-50 text-emerald-700',
    tagCls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    totalBadgeCls: 'bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-200/80 cursor-pointer',
    totalBadgeDisabledCls: 'bg-emerald-50/70 text-emerald-400 border-emerald-200/70 cursor-not-allowed',
    stageBtnActiveCls:
      'bg-emerald-50/80 text-emerald-700 border-emerald-200 hover:bg-emerald-100 hover:border-emerald-300 cursor-pointer shadow-2xs',
    headerBorderCls: 'border-l-4 border-l-emerald-600',
  },
];

interface StageColumnDef {
  key: FollowUpStageCategory;
  field: keyof SalesFollowUpStageCounts;
  label: string;
}

const STAGE_COLUMNS: StageColumnDef[] = [
  { key: 'CONNECTED', field: 'connected', label: 'Connected' },
  { key: 'DETAILS', field: 'details', label: 'Details' },
  { key: 'MEETING', field: 'meeting', label: 'Meeting' },
  { key: 'SITE_VISIT', field: 'siteVisitPlanned', label: 'Site Visit Planned' },
];

interface SevenStageColumnDef {
  key: FollowUpSevenStageKey;
  field: keyof SalesFollowUpSevenStageCounts;
  label: string;
}

const SEVEN_STAGE_COLUMNS: SevenStageColumnDef[] = [
  { key: 'CONNECTED', field: 'connected', label: 'Connected' },
  { key: 'DETAILS_SHARED', field: 'detailsShared', label: 'Details Shared' },
  { key: 'MEETING_SCHEDULED', field: 'meetingPlanned', label: 'Meeting Planned' },
  { key: 'MEETING_DONE', field: 'meetingDone', label: 'Meeting Done' },
  { key: 'SITE_VISIT_PLANNED', field: 'siteVisitPlanned', label: 'Site Visit Planned' },
  { key: 'SITE_VISIT_COMPLETED', field: 'siteVisitDone', label: 'Site Visit Done' },
  { key: 'DEAL_DONE', field: 'dealDone', label: 'Deal Done' },
];

export interface OutcomeCategoryColumnDef {
  key: FollowUpTenCategoryKey;
  field: keyof SalesFollowUpTenStageCounts;
  label: string;
}

export const TEN_OUTCOME_COLUMNS: readonly OutcomeCategoryColumnDef[] = [
  { key: 'NO_ANSWER', field: 'noAnswer', label: 'No Answer' },
  { key: 'CALL_BACK_REQUESTED', field: 'callBackRequested', label: 'Call Back Requested' },
  { key: 'CONNECTED', field: 'connected', label: 'Connected & Discussed' },
  { key: 'DETAILS_SHARED', field: 'detailsShared', label: 'Details Shared' },
  { key: 'MEETING_SCHEDULED', field: 'meetingPlanned', label: 'Meeting Planned' },
  { key: 'MEETING_DONE', field: 'meetingDone', label: 'Meeting Done' },
  { key: 'SITE_VISIT_PLANNED', field: 'siteVisitPlanned', label: 'Site Visit Planned' },
  { key: 'SITE_VISIT_COMPLETED', field: 'siteVisitDone', label: 'Site Visit Done' },
  { key: 'NEGOTIATION', field: 'negotiation', label: 'Negotiation' },
  { key: 'DEAL_DONE', field: 'dealDone', label: 'Deal Done' },
] as const;

export const SEVEN_CURRENT_STAGE_COLUMNS: ReadonlyArray<
  OutcomeCategoryColumnDef & { key: FollowUpNineCategoryKey; field: keyof SalesFollowUpNineStageCounts }
> = [
  { key: 'CONNECTED', field: 'connected', label: 'Connected & Discussed' },
  { key: 'DETAILS_SHARED', field: 'detailsShared', label: 'Details Shared' },
  { key: 'MEETING_SCHEDULED', field: 'meetingPlanned', label: 'Meeting Planned' },
  { key: 'MEETING_DONE', field: 'meetingDone', label: 'Meeting Done' },
  { key: 'SITE_VISIT_PLANNED', field: 'siteVisitPlanned', label: 'Site Visit Planned' },
  { key: 'SITE_VISIT_COMPLETED', field: 'siteVisitDone', label: 'Site Visit Done' },
  { key: 'NEGOTIATION', field: 'negotiation', label: 'Negotiation' },
] as const;

export const NINE_OUTCOME_COLUMNS: ReadonlyArray<
  OutcomeCategoryColumnDef & { key: FollowUpNineCategoryKey; field: keyof SalesFollowUpNineStageCounts }
> = SEVEN_CURRENT_STAGE_COLUMNS;

function createEmptyNineCounts(): SalesFollowUpNineStageCounts {
  return {
    noAnswer: 0,
    callBackRequested: 0,
    connected: 0,
    detailsShared: 0,
    meetingPlanned: 0,
    meetingDone: 0,
    siteVisitPlanned: 0,
    siteVisitDone: 0,
    negotiation: 0,
  };
}

function createEmptyTenCounts(): SalesFollowUpTenStageCounts {
  return {
    ...createEmptyNineCounts(),
    dealDone: 0,
  };
}

function deriveStageCategory(item: SalesFollowUpItem): FollowUpStageCategory {
  if (item.stageCategory) return item.stageCategory;
  if (item.purpose === 'SITE_VISIT' || item.currentStage === 'SITE_VISIT_PLAN') return 'SITE_VISIT';
  if (item.purpose === 'MEETING' || item.currentStage === 'MEETING_PLAN') return 'MEETING';
  if (item.purpose === 'EMAIL') return 'DETAILS';
  return 'CONNECTED';
}

function summarizeStageCounts(items: SalesFollowUpItem[]): SalesFollowUpStageCounts {
  const counts: SalesFollowUpStageCounts = {
    connected: 0,
    details: 0,
    meeting: 0,
    siteVisitPlanned: 0,
  };
  for (const item of items) {
    const cat = deriveStageCategory(item);
    if (cat === 'CONNECTED') counts.connected++;
    else if (cat === 'DETAILS') counts.details++;
    else if (cat === 'MEETING') counts.meeting++;
    else counts.siteVisitPlanned++;
  }
  return counts;
}

function deriveSevenStageKey(item: SalesFollowUpItem): FollowUpSevenStageKey {
  if (item.stageKey) return item.stageKey;
  const outcome = String(item.lastFollowUpOutcome || '').trim().toUpperCase();
  if (item.currentStage === 'DEAL_DONE' || outcome === 'DEAL_DONE') return 'DEAL_DONE';
  if (item.purpose === 'SITE_VISIT' || outcome === 'SITE_VISIT_PLANNED') return 'SITE_VISIT_PLANNED';
  if (outcome === 'SITE_VISIT_COMPLETED') return 'SITE_VISIT_COMPLETED';
  if (item.purpose === 'MEETING' || outcome === 'MEETING_SCHEDULED') return 'MEETING_SCHEDULED';
  if (outcome === 'MEETING_DONE') return 'MEETING_DONE';
  if (item.currentStage === 'SITE_VISIT_PLAN') return 'SITE_VISIT_PLANNED';
  if (item.currentStage === 'MEETING_PLAN') return 'MEETING_SCHEDULED';
  if (item.purpose === 'EMAIL' || outcome === 'DETAILS_SHARED') return 'DETAILS_SHARED';
  return 'CONNECTED';
}

function summarizeSevenStageCounts(items: SalesFollowUpItem[]): SalesFollowUpSevenStageCounts {
  const counts: SalesFollowUpSevenStageCounts = {
    connected: 0,
    detailsShared: 0,
    meetingPlanned: 0,
    meetingDone: 0,
    siteVisitPlanned: 0,
    siteVisitDone: 0,
    dealDone: 0,
  };
  const fieldByKey = new Map(SEVEN_STAGE_COLUMNS.map((c) => [c.key, c.field]));
  for (const item of items) {
    const field = fieldByKey.get(deriveSevenStageKey(item)) || 'connected';
    counts[field]++;
  }
  return counts;
}

const VALID_TEN_KEYS = new Set<string>(TEN_OUTCOME_COLUMNS.map((c) => c.key));

function deriveOutcomeCategoryKey(
  item: SalesFollowUpItem,
  includeDealDone: boolean
): FollowUpTenCategoryKey | null {
  const outcome = String(item.lastFollowUpOutcome || '').trim().toUpperCase();
  const isDealDoneLead = item.currentStage === 'DEAL_DONE' || outcome === 'DEAL_DONE';

  if (!includeDealDone && (isDealDoneLead || item.outcomeStageKey === 'DEAL_DONE')) {
    return null;
  }

  if (item.outcomeStageKey && VALID_TEN_KEYS.has(item.outcomeStageKey)) {
    return item.outcomeStageKey;
  }
  if (includeDealDone && isDealDoneLead) return 'DEAL_DONE';
  if (item.purpose === 'SITE_VISIT') return 'SITE_VISIT_PLANNED';
  if (item.purpose === 'MEETING') return 'MEETING_SCHEDULED';
  if (outcome !== 'DEAL_DONE' && VALID_TEN_KEYS.has(outcome)) {
    return outcome as FollowUpNineCategoryKey;
  }
  if (item.currentStage === 'SITE_VISIT_PLAN') return 'SITE_VISIT_PLANNED';
  if (item.currentStage === 'MEETING_PLAN') return 'MEETING_SCHEDULED';
  if (item.purpose === 'EMAIL') return 'DETAILS_SHARED';
  return 'CONNECTED';
}

function summarizeOutcomeCounts<T extends SalesFollowUpNineStageCounts>(
  items: SalesFollowUpItem[],
  includeDealDone: boolean
): T {
  const counts = (includeDealDone ? createEmptyTenCounts() : createEmptyNineCounts()) as T;
  const cols = includeDealDone ? TEN_OUTCOME_COLUMNS : NINE_OUTCOME_COLUMNS;
  const fieldByKey = new Map(cols.map((c) => [c.key, c.field]));
  for (const item of items) {
    const key = deriveOutcomeCategoryKey(item, includeDealDone);
    if (!key) continue;
    const field = fieldByKey.get(key) as keyof T | undefined;
    if (field && typeof counts[field] === 'number') {
      (counts[field] as number) += 1;
    }
  }
  return counts;
}

export function toQuickActionLeadItem(item: SalesFollowUpItem, index: number): NewLeadItem {
  const words = (item.customerName || 'Lead').trim().split(/\s+/);
  const initials = ((words[0]?.[0] || 'L') + (words[1]?.[0] || '')).toUpperCase();
  return {
    id: item.enquiryId,
    srNo: String(index + 1).padStart(2, '0'),
    name: item.customerName,
    initials,
    avatarColor: 'bg-blue-100 text-brand-primary',
    mobile: item.mobile,
    rawMobile: item.mobile,
    normalizedMobile: item.normalizedMobile,
    price: '',
    remark: item.previousRemark,
    isMockData: false,
    currentStage: item.currentStage,
    nextFollowUpDate: item.followUpDate,
    nextFollowUpTime: item.followUpTime,
    lastFollowUpOutcome: item.lastFollowUpOutcome,
    lastFollowUpAt: item.lastActivityAt,
    journeyProgress: item.journeyProgress,
    journeyProgressStage: item.journeyProgressStage,
    journeyMilestones: item.journeyMilestones,
    negotiation: item.negotiation,
    dealDone: item.dealDone,
    meetingPlan: item.meetingPlan,
    siteVisitPlan: item.siteVisitPlan,
    projectName: item.projectName,
    preferredContactMethod: item.preferredContactMethod,
    isDoNotContact: Boolean(item.isDoNotContact),
  };
}

function matchesSearchFilter(item: SalesFollowUpItem, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const stageLabel = getWorkflowStageMeta(item.currentStage).label;
  return [
    item.customerName,
    item.mobile,
    item.projectName,
    item.currentStage,
    stageLabel,
    item.previousRemark,
    item.assignedAgentName,
    item.followUpDate,
    item.followUpTime,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .includes(q);
}

interface ActiveModalSelection {
  bucket: FollowUpBucket;
  stageCategory?: FollowUpStageCategory;
  stageKey?: FollowUpSevenStageKey;
  outcomeStageKey?: FollowUpTenCategoryKey;
  stageMode?: 'categories';
  expectedCount: number;
}

export const SalesFollowUpManager: React.FC<SalesFollowUpManagerProps> = ({
  schedule,
  isLoading = false,
  isDemoMode = false,
  searchQuery = '',
  selectedPeriod,
  viewerRole = 'SALES',
  classificationMode = 'default',
  useLegacyFourStageView = false,
  mobileStagePills = false,
  externalOpenBucketRequest = null,
  onReassignClick,
  onRefresh,
}) => {
  const navigate = useNavigate();

  const [modalSelection, setModalSelection] = useState<ActiveModalSelection | null>(null);
  const [modalItems, setModalItems] = useState<SalesFollowUpItem[]>([]);
  const [isLoadingModal, setIsLoadingModal] = useState<boolean>(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [selectedFollowUpItem, setSelectedFollowUpItem] = useState<SalesFollowUpItem | null>(null);
  const modalFetchSeqRef = useRef<number>(0);

  const isLegacyAdminView = Boolean(useLegacyFourStageView);
  const isOutcomeCategoriesView = !isLegacyAdminView;

  const stageCountsByBucket = useMemo<Record<FollowUpBucket, SalesFollowUpStageCounts>>(() => {
    return {
      PENDING:
        schedule.stageCounts?.pending || summarizeStageCounts(schedule.pending || []),
      TODAY:
        schedule.stageCounts?.today || summarizeStageCounts(schedule.today || []),
      FUTURE:
        schedule.stageCounts?.future || summarizeStageCounts(schedule.future || []),
    };
  }, [schedule]);

  const sevenStageCountsByBucket = useMemo<
    Record<FollowUpBucket, SalesFollowUpSevenStageCounts>
  >(() => {
    return {
      PENDING:
        schedule.sevenStageCounts?.pending || summarizeSevenStageCounts(schedule.pending || []),
      TODAY:
        schedule.sevenStageCounts?.today || summarizeSevenStageCounts(schedule.today || []),
      FUTURE:
        schedule.sevenStageCounts?.future || summarizeSevenStageCounts(schedule.future || []),
    };
  }, [schedule]);

  const outcomeCountsByBucket = useMemo(() => {
    return {
      PENDING:
        schedule.activeCurrentStageCounts?.pending ||
        schedule.outcomeStageCounts?.pending ||
        summarizeOutcomeCounts<SalesFollowUpNineStageCounts>(schedule.pending || [], false),
      TODAY:
        schedule.activeCurrentStageCounts?.today ||
        schedule.outcomeStageCounts?.today ||
        summarizeOutcomeCounts<SalesFollowUpNineStageCounts>(schedule.today || [], false),
      FUTURE:
        schedule.activeCurrentStageCounts?.future ||
        schedule.outcomeStageCounts?.future ||
        summarizeOutcomeCounts<SalesFollowUpNineStageCounts>(schedule.future || [], false),
    };
  }, [schedule]);

  const totalsByBucket = useMemo<Record<FollowUpBucket, number>>(() => {
    const sumLegacyRow = (r: SalesFollowUpStageCounts) =>
      r.connected + r.details + r.meeting + r.siteVisitPlanned;
    const sumSevenRow = (r: SalesFollowUpSevenStageCounts) =>
      r.connected +
      r.detailsShared +
      r.meetingPlanned +
      r.meetingDone +
      r.siteVisitPlanned +
      r.siteVisitDone +
      r.dealDone;
    const sumActiveCurrentRow = (r: {
      connected: number;
      detailsShared: number;
      meetingPlanned: number;
      meetingDone: number;
      siteVisitPlanned: number;
      siteVisitDone: number;
      negotiation: number;
    }) =>
      r.connected +
      r.detailsShared +
      r.meetingPlanned +
      r.meetingDone +
      r.siteVisitPlanned +
      r.siteVisitDone +
      r.negotiation;

    if (isOutcomeCategoriesView) {
      return {
        PENDING:
          schedule.activeCurrentStageCounts?.totals?.pending ??
          schedule.outcomeStageCounts?.totals?.pending ??
          sumActiveCurrentRow(outcomeCountsByBucket.PENDING),
        TODAY:
          schedule.activeCurrentStageCounts?.totals?.today ??
          schedule.outcomeStageCounts?.totals?.today ??
          sumActiveCurrentRow(outcomeCountsByBucket.TODAY),
        FUTURE:
          schedule.activeCurrentStageCounts?.totals?.future ??
          schedule.outcomeStageCounts?.totals?.future ??
          sumActiveCurrentRow(outcomeCountsByBucket.FUTURE),
      };
    }

    return {
      PENDING:
        schedule.counts?.pending ??
        (isLegacyAdminView
          ? sumLegacyRow(stageCountsByBucket.PENDING)
          : sumSevenRow(sevenStageCountsByBucket.PENDING)),
      TODAY:
        schedule.counts?.today ??
        (isLegacyAdminView
          ? sumLegacyRow(stageCountsByBucket.TODAY)
          : sumSevenRow(sevenStageCountsByBucket.TODAY)),
      FUTURE:
        schedule.counts?.future ??
        (isLegacyAdminView
          ? sumLegacyRow(stageCountsByBucket.FUTURE)
          : sumSevenRow(sevenStageCountsByBucket.FUTURE)),
    };
  }, [
    schedule.counts,
    schedule.outcomeStageCounts,
    isLegacyAdminView,
    isOutcomeCategoriesView,
    stageCountsByBucket,
    sevenStageCountsByBucket,
    outcomeCountsByBucket,
  ]);

  const loadFilteredLeadsForModal = async (
    bucket: FollowUpBucket,
    stageCategory?: FollowUpStageCategory,
    stageKey?: FollowUpSevenStageKey,
    outcomeStageKey?: FollowUpTenCategoryKey,
    stageMode?: 'categories'
  ) => {
    const reqSeq = ++modalFetchSeqRef.current;

    const getFallbackFromProps = (): SalesFollowUpItem[] => {
      const list =
        bucket === 'PENDING'
          ? schedule.pending || []
          : bucket === 'TODAY'
          ? schedule.today || []
          : schedule.future || [];
      if (stageMode === 'categories' || outcomeStageKey) {
        return list.filter((it) => {
          const derived = deriveOutcomeCategoryKey(it, false);
          if (!derived) return false;
          return outcomeStageKey ? derived === outcomeStageKey : true;
        });
      }
      if (stageKey) {
        return list.filter((it) => deriveSevenStageKey(it) === stageKey);
      }
      return stageCategory
        ? list.filter((it) => deriveStageCategory(it) === stageCategory)
        : list;
    };

    if (isDemoMode) {
      setModalItems(getFallbackFromProps());
      setModalError(null);
      setIsLoadingModal(false);
      return;
    }

    setIsLoadingModal(true);
    setModalError(null);

    try {
      const res = await enquiryService.getFollowUpSchedule({
        bucket,
        ...(stageMode ? { stageMode } : {}),
        ...(outcomeStageKey
          ? { outcomeStageKey }
          : stageKey
          ? { stageKey }
          : stageCategory
          ? { stageCategory }
          : {}),
        ...(classificationMode !== 'default' ? { classificationMode } : {}),
        ...(selectedPeriod ? { period: selectedPeriod } : {}),
      });
      if (reqSeq !== modalFetchSeqRef.current) return;

      if (res.success && res.data) {
        const fetchedList =
          bucket === 'PENDING'
            ? res.data.pending || []
            : bucket === 'TODAY'
            ? res.data.today || []
            : res.data.future || [];
        setModalItems(fetchedList);
      } else {
        const fallback = getFallbackFromProps();
        if (fallback.length > 0) {
          setModalItems(fallback);
        } else {
          setModalError(res.message || 'Unable to load follow-up leads right now.');
          setModalItems([]);
        }
      }
    } catch {
      if (reqSeq !== modalFetchSeqRef.current) return;
      const fallback = getFallbackFromProps();
      if (fallback.length > 0) {
        setModalItems(fallback);
      } else {
        setModalError('Failed to connect to the backend while loading leads.');
        setModalItems([]);
      }
    } finally {
      if (reqSeq === modalFetchSeqRef.current) {
        setIsLoadingModal(false);
      }
    }
  };

  const handleOpenStageList = (
    bucket: FollowUpBucket,
    count: number,
    stageCategory?: FollowUpStageCategory
  ) => {
    if (isLegacyAdminView && count <= 0) return;
    setModalSelection({ bucket, stageCategory, expectedCount: count });
    setModalItems([]);
    void loadFilteredLeadsForModal(bucket, stageCategory, undefined, undefined, undefined);
  };

  const handleOpenSevenStageList = (
    bucket: FollowUpBucket,
    count: number,
    stageKey?: FollowUpSevenStageKey
  ) => {
    setModalSelection({ bucket, stageKey, expectedCount: count });
    setModalItems([]);
    void loadFilteredLeadsForModal(bucket, undefined, stageKey, undefined, undefined);
  };

  const handleOpenOutcomeCategoryList = (
    bucket: FollowUpBucket,
    count: number,
    outcomeStageKey?: FollowUpTenCategoryKey
  ) => {
    setModalSelection({
      bucket,
      outcomeStageKey,
      stageMode: 'categories',
      expectedCount: count,
    });
    setModalItems([]);
    void loadFilteredLeadsForModal(bucket, undefined, undefined, outcomeStageKey, 'categories');
  };

  useEffect(() => {
    if (!externalOpenBucketRequest) return;
    const { bucket } = externalOpenBucketRequest;
    const expected = totalsByBucket[bucket] ?? 0;
    if (isOutcomeCategoriesView) {
      handleOpenOutcomeCategoryList(bucket, expected);
    } else if (isLegacyAdminView) {
      handleOpenStageList(bucket, expected);
    } else {
      handleOpenSevenStageList(bucket, expected);
    }
    // Intentionally trigger ONLY when a new KPI click request sequence arrives
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalOpenBucketRequest?.seq]);

  const handleCloseModal = () => {
    modalFetchSeqRef.current += 1;
    setModalSelection(null);
    setModalItems([]);
    setModalError(null);
    setIsLoadingModal(false);
  };

  useEffect(() => {
    if (!modalSelection) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !selectedFollowUpItem) {
        handleCloseModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalSelection, selectedFollowUpItem]);

  const visibleModalItems = useMemo(() => {
    if (!searchQuery.trim()) return modalItems;
    return modalItems.filter((item) => matchesSearchFilter(item, searchQuery));
  }, [modalItems, searchQuery]);

  const modalLead = useMemo(() => {
    if (!selectedFollowUpItem) return null;
    return toQuickActionLeadItem(selectedFollowUpItem, 0);
  }, [selectedFollowUpItem]);

  const activeBucketMeta = modalSelection
    ? BUCKET_SECTIONS.find((b) => b.key === modalSelection.bucket)
    : undefined;
  const activeStageMeta = modalSelection?.outcomeStageKey
    ? SEVEN_CURRENT_STAGE_COLUMNS.find((s) => s.key === modalSelection.outcomeStageKey) ||
      TEN_OUTCOME_COLUMNS.find((s) => s.key === modalSelection.outcomeStageKey)
    : modalSelection?.stageKey
    ? SEVEN_STAGE_COLUMNS.find((s) => s.key === modalSelection.stageKey)
    : modalSelection?.stageCategory
    ? STAGE_COLUMNS.find((s) => s.key === modalSelection.stageCategory)
    : undefined;

  return (
    <div className="space-y-6" aria-label="Follow-up Sections">
      {BUCKET_SECTIONS.map((cfg) => {
        const Icon = cfg.icon;
        const totalCount = totalsByBucket[cfg.key];
        const stageCounts = stageCountsByBucket[cfg.key];
        const sevenStageCounts = sevenStageCountsByBucket[cfg.key];
        const isBucketTotalClickable = !isLegacyAdminView || totalCount > 0;
        const categoryColumns: readonly OutcomeCategoryColumnDef[] =
          SEVEN_CURRENT_STAGE_COLUMNS;
        const bucketOutcomeCounts = outcomeCountsByBucket[cfg.key] as SalesFollowUpTenStageCounts;

        return (
          <Card key={cfg.key} noPadding className={`bg-white ${cfg.headerBorderCls}`}>
            {/* Card Header */}
            <div className="p-4 sm:p-5 sm:px-6 border-b border-edge flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3">
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <div className={`p-1.5 rounded-md shrink-0 ${cfg.iconBgCls}`}>
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base sm:text-lg font-bold text-content-primary">
                      {cfg.title}
                    </h2>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${cfg.tagCls}`}
                    >
                      {cfg.badgeText}
                    </span>
                    <button
                      type="button"
                      data-testid={`followup-bucket-${cfg.key.toLowerCase()}`}
                      disabled={!isBucketTotalClickable}
                      onClick={() =>
                        isLegacyAdminView
                          ? handleOpenStageList(cfg.key, totalCount)
                          : isOutcomeCategoriesView
                          ? handleOpenOutcomeCategoryList(cfg.key, totalCount)
                          : handleOpenSevenStageList(cfg.key, totalCount)
                      }
                      title={
                        totalCount > 0
                          ? `Open all ${totalCount} ${cfg.title.toLowerCase()}`
                          : `View ${cfg.title.toLowerCase()}`
                      }
                      className={`inline-flex items-center justify-center min-w-[1.75rem] px-2.5 py-0.5 rounded-full text-xs font-extrabold border transition-colors ${
                        totalCount > 0
                          ? cfg.totalBadgeCls
                          : isLegacyAdminView
                          ? cfg.totalBadgeDisabledCls
                          : 'bg-slate-50 text-content-muted border-edge hover:bg-slate-100 cursor-pointer'
                      }`}
                    >
                      {totalCount}
                    </button>
                    {cfg.key === 'TODAY' && (selectedPeriod === 'week' || selectedPeriod === 'month') && (
                      <span
                        data-testid="followup-active-period-badge"
                        className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200"
                      >
                        {selectedPeriod === 'week' ? 'This Week' : 'This Month'}
                      </span>
                    )}
                    {cfg.key === 'TODAY' && schedule.businessTimezone && (
                      <span
                        data-testid="crm-timezone-badge"
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-content-secondary border border-edge"
                      >
                        <Clock className="h-3 w-3" />
                        <span>{schedule.businessTimezone}</span>
                      </span>
                    )}
                    {isDemoMode && cfg.key === 'PENDING' && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                        Demo Mode
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-content-muted mt-1">
                    {classificationMode !== 'default' && cfg.key === 'TODAY'
                      ? 'Follow-ups scheduled for today and awaiting completion.'
                      : classificationMode !== 'default' && cfg.key === 'PENDING' && selectedPeriod
                      ? 'Scheduled date has passed without completion.'
                      : classificationMode !== 'default' && cfg.key === 'FUTURE' && selectedPeriod
                      ? 'Upcoming follow-ups scheduled for future dates.'
                      : cfg.description}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <Button
                  size="sm"
                  variant="outline"
                  icon={<RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
                  onClick={onRefresh}
                  disabled={isLoading}
                  className="min-h-[40px]"
                >
                  Sync
                </Button>
              </div>
            </div>

            {isLegacyAdminView ? (
              /* Legacy Admin 4-Stage Summary Row */
              <div
                role="region"
                aria-label={`${cfg.title} Stage Summary`}
                className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-edge-subtle border-b border-edge-subtle bg-surface-subtle/20"
              >
                {STAGE_COLUMNS.map((col) => {
                  const count = stageCounts[col.field] ?? 0;
                  const isClickable = count > 0;
                  return (
                    <div
                      key={`${cfg.key}-${col.key}`}
                      className="py-3.5 px-4 flex flex-col items-center justify-center text-center gap-1.5"
                    >
                      <span className="text-[11px] font-bold text-content-muted uppercase tracking-wider">
                        {col.label}
                      </span>
                      <button
                        type="button"
                        data-testid={`followup-count-${cfg.key.toLowerCase()}-${col.key.toLowerCase()}`}
                        aria-label={`${cfg.title} - ${col.label}: ${count}`}
                        disabled={!isClickable}
                        onClick={() => handleOpenStageList(cfg.key, count, col.key)}
                        className={`inline-flex items-center justify-center min-w-[3rem] min-h-[40px] sm:min-h-[34px] px-3 py-1 rounded-lg text-sm font-extrabold border transition-all ${
                          isClickable
                            ? cfg.stageBtnActiveCls
                            : 'bg-slate-50 text-content-muted border-edge cursor-not-allowed'
                        }`}
                      >
                        {count}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : isOutcomeCategoriesView ? (
              /* Authoritative 7 Current Stage Cards — 4+3 Desktop Grid (All Roles, All Buckets) */
              <div
                role="region"
                aria-label={`${cfg.title} Current Stage Summary`}
                className="p-3 sm:p-4 border-b border-edge-subtle bg-surface-subtle/25 min-w-0"
              >
                <div
                  className={
                    mobileStagePills
                      ? 'flex overflow-x-auto no-scrollbar gap-2 pb-1 whitespace-nowrap sm:grid sm:grid-cols-3 lg:grid-cols-4 sm:gap-2.5 sm:pb-0 sm:overflow-visible sm:whitespace-normal'
                      : 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5'
                  }
                >
                  {categoryColumns.map((col, idx) => {
                    const count = bucketOutcomeCounts[col.field] ?? 0;
                    const isLastOddMobileFull =
                      categoryColumns.length % 2 === 1 && idx === categoryColumns.length - 1;
                    if (mobileStagePills) {
                      return (
                        <button
                          key={`${cfg.key}-${col.key}`}
                          type="button"
                          data-testid={`followup-count-${cfg.key.toLowerCase()}-${col.key.toLowerCase()}`}
                          aria-label={`${cfg.title} - ${col.label}: ${count}`}
                          onClick={() => handleOpenOutcomeCategoryList(cfg.key, count, col.key)}
                          title={`View ${cfg.title.toLowerCase()} in ${col.label} (${count})`}
                          className="shrink-0 whitespace-nowrap inline-flex sm:flex flex-row sm:flex-col items-center justify-between gap-2 rounded-full sm:rounded-xl border border-edge-subtle bg-white px-3.5 py-2 sm:px-2.5 sm:py-3 min-h-[40px] sm:text-center cursor-pointer transition-all hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/40"
                        >
                          <span className="text-[11px] font-bold text-content-muted uppercase tracking-wider leading-tight whitespace-nowrap sm:whitespace-normal sm:min-h-[2rem] flex items-center justify-center">
                            {col.label}
                          </span>
                          <span
                            className={`inline-flex items-center justify-center min-w-[1.75rem] sm:min-w-[3rem] px-2 sm:px-3 py-0.5 sm:py-1 rounded-full sm:rounded-lg text-xs sm:text-sm font-extrabold border transition-all ${
                              count > 0
                                ? cfg.stageBtnActiveCls
                                : 'bg-slate-50 text-content-muted border-edge hover:bg-slate-100 hover:border-slate-300 hover:text-content-primary'
                            }`}
                          >
                            {count}
                          </span>
                        </button>
                      );
                    }
                    return (
                      <div
                        key={`${cfg.key}-${col.key}`}
                        className={`rounded-xl border border-edge-subtle bg-white px-2.5 py-3 flex flex-col items-center justify-between text-center gap-2 min-w-0 ${
                          isLastOddMobileFull ? 'col-span-2 sm:col-span-1' : ''
                        }`}
                      >
                        <span className="text-[11px] font-bold text-content-muted uppercase tracking-wider leading-tight min-h-[2rem] flex items-center justify-center">
                          {col.label}
                        </span>
                        <button
                          type="button"
                          data-testid={`followup-count-${cfg.key.toLowerCase()}-${col.key.toLowerCase()}`}
                          aria-label={`${cfg.title} - ${col.label}: ${count}`}
                          onClick={() => handleOpenOutcomeCategoryList(cfg.key, count, col.key)}
                          title={`View ${cfg.title.toLowerCase()} in ${col.label} (${count})`}
                          className={`inline-flex items-center justify-center min-w-[3rem] min-h-[40px] sm:min-h-[34px] px-3 py-1 rounded-lg text-sm font-extrabold border transition-all cursor-pointer ${
                            count > 0
                              ? cfg.stageBtnActiveCls
                              : 'bg-slate-50 text-content-muted border-edge hover:bg-slate-100 hover:border-slate-300 hover:text-content-primary'
                          }`}
                        >
                          {count}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* Admin 7-Stage Summary Grid (Preserved Untouched) */
              <div
                role="region"
                aria-label={`${cfg.title} Stage Summary`}
                className="p-3 sm:p-4 border-b border-edge-subtle bg-surface-subtle/25 min-w-0"
              >
                <div
                  className={
                    mobileStagePills
                      ? 'flex overflow-x-auto no-scrollbar gap-2 pb-1 whitespace-nowrap sm:grid sm:grid-cols-4 lg:grid-cols-7 sm:gap-2.5 sm:pb-0 sm:overflow-visible sm:whitespace-normal'
                      : 'grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5'
                  }
                >
                  {SEVEN_STAGE_COLUMNS.map((col, idx) => {
                    const count = sevenStageCounts[col.field] ?? 0;
                    const isLastMobileFull = idx === SEVEN_STAGE_COLUMNS.length - 1;
                    if (mobileStagePills) {
                      return (
                        <button
                          key={`${cfg.key}-${col.key}`}
                          type="button"
                          data-testid={`followup-count-${cfg.key.toLowerCase()}-${col.key.toLowerCase()}`}
                          aria-label={`${cfg.title} - ${col.label}: ${count}`}
                          onClick={() => handleOpenSevenStageList(cfg.key, count, col.key)}
                          title={`View ${cfg.title.toLowerCase()} in ${col.label} (${count})`}
                          className="shrink-0 whitespace-nowrap inline-flex sm:flex flex-row sm:flex-col items-center justify-between gap-2 rounded-full sm:rounded-xl border border-edge-subtle bg-white px-3.5 py-2 sm:px-2.5 sm:py-3 min-h-[40px] sm:text-center cursor-pointer transition-all hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/40"
                        >
                          <span className="text-[11px] font-bold text-content-muted uppercase tracking-wider leading-tight whitespace-nowrap sm:whitespace-normal sm:min-h-[2rem] flex items-center justify-center">
                            {col.label}
                          </span>
                          <span
                            className={`inline-flex items-center justify-center min-w-[1.75rem] sm:min-w-[3rem] px-2 sm:px-3 py-0.5 sm:py-1 rounded-full sm:rounded-lg text-xs sm:text-sm font-extrabold border transition-all ${
                              count > 0
                                ? cfg.stageBtnActiveCls
                                : 'bg-slate-50 text-content-muted border-edge hover:bg-slate-100 hover:border-slate-300 hover:text-content-primary'
                            }`}
                          >
                            {count}
                          </span>
                        </button>
                      );
                    }
                    return (
                      <div
                        key={`${cfg.key}-${col.key}`}
                        className={`rounded-xl border border-edge-subtle bg-white px-2.5 py-3 flex flex-col items-center justify-between text-center gap-2 min-w-0 ${
                          isLastMobileFull ? 'col-span-2 sm:col-span-1' : ''
                        }`}
                      >
                        <span className="text-[11px] font-bold text-content-muted uppercase tracking-wider leading-tight min-h-[2rem] flex items-center justify-center">
                          {col.label}
                        </span>
                        <button
                          type="button"
                          data-testid={`followup-count-${cfg.key.toLowerCase()}-${col.key.toLowerCase()}`}
                          aria-label={`${cfg.title} - ${col.label}: ${count}`}
                          onClick={() => handleOpenSevenStageList(cfg.key, count, col.key)}
                          title={`View ${cfg.title.toLowerCase()} in ${col.label} (${count})`}
                          className={`inline-flex items-center justify-center min-w-[3rem] min-h-[40px] sm:min-h-[34px] px-3 py-1 rounded-lg text-sm font-extrabold border transition-all cursor-pointer ${
                            count > 0
                              ? cfg.stageBtnActiveCls
                              : 'bg-slate-50 text-content-muted border-edge hover:bg-slate-100 hover:border-slate-300 hover:text-content-primary'
                          }`}
                        >
                          {count}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Empty State below stage strip when zero items in bucket */}
            {totalCount === 0 && (
              <div className="py-5 px-6 text-center bg-white">
                <CheckCircle2 className="h-6 w-6 text-emerald-500 mx-auto mb-1.5 opacity-85" />
                <div className="text-sm font-bold text-content-primary">{cfg.emptyTitle}</div>
                <p className="text-xs text-content-muted mt-0.5">{cfg.emptySubtitle}</p>
              </div>
            )}
          </Card>
        );
      })}

      {/* Filtered Follow-up Leads Modal on Stage Count Click */}
      {modalSelection && activeBucketMeta && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="followup-stage-modal-title"
          data-testid="followup-stage-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-3 sm:p-6"
        >
          <div className="bg-white rounded-2xl border border-edge shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-edge flex items-start sm:items-center justify-between gap-3 bg-white shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${activeBucketMeta.tagCls}`}
                  >
                    {activeBucketMeta.title}
                  </span>
                  {activeStageMeta && (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-content-primary border border-edge">
                      {activeStageMeta.label}
                    </span>
                  )}
                  <span className="text-xs font-bold text-content-muted">
                    ({visibleModalItems.length}{' '}
                    {visibleModalItems.length === 1 ? 'Lead' : 'Leads'})
                  </span>
                  {schedule.businessTimezone && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-50 text-content-muted border border-edge">
                      <Clock className="h-3 w-3" />
                      <span>{schedule.businessTimezone}</span>
                    </span>
                  )}
                </div>
                <h3
                  id="followup-stage-modal-title"
                  className="text-base sm:text-lg font-bold text-content-primary mt-1"
                >
                  {activeBucketMeta.title}
                  {activeStageMeta ? ` — ${activeStageMeta.label}` : ' (All Stages)'}
                </h3>
              </div>

              <button
                type="button"
                onClick={handleCloseModal}
                aria-label="Close filtered leads modal"
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-content-muted hover:text-content-primary hover:bg-surface-subtle transition-colors cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
              {isLoadingModal ? (
                <div className="p-6">
                  <LoadingState message="Loading matching follow-up leads..." rows={4} />
                </div>
              ) : modalError ? (
                <div className="p-8 text-center">
                  <AlertTriangle className="h-8 w-8 text-amber-500 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-content-primary">{modalError}</p>
                  <div className="mt-3">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void loadFilteredLeadsForModal(
                          modalSelection.bucket,
                          modalSelection.stageCategory,
                          modalSelection.stageKey,
                          modalSelection.outcomeStageKey,
                          modalSelection.stageMode
                        )
                      }
                    >
                      Retry
                    </Button>
                  </div>
                </div>
              ) : visibleModalItems.length === 0 ? (
                <div className="p-8 text-center">
                  <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto mb-2" />
                  <p className="text-sm font-bold text-content-primary">
                    No matching follow-up leads found
                  </p>
                  <p className="text-xs text-content-muted mt-1">
                    {searchQuery.trim()
                      ? 'Clear the dashboard search filter to see all leads in this category.'
                      : 'All scheduled leads in this category have been updated.'}
                  </p>
                </div>
              ) : (
                <>
                  {/* Mobile / Small-Screen Responsive Customer Cards */}
                  <div
                    data-testid="followup-stage-modal-mobile-cards"
                    className="md:hidden p-3 space-y-3 bg-slate-50/40"
                  >
                    {visibleModalItems.map((item) => {
                      const stageMeta = getWorkflowStageMeta(item.currentStage);
                      const outcomeMeta = getFollowUpOutcomeMeta(item.lastFollowUpOutcome);
                      const scheduleLabel =
                        formatFollowUpScheduleLabel(item.followUpDate, item.followUpTime) ||
                        item.followUpDate;
                      const workflowPath =
                        viewerRole === 'SALES'
                          ? `/sales/leads/${item.enquiryId}/workflow`
                          : viewerRole === 'TEAM_LEADER'
                          ? `/team-leader/leads/${item.enquiryId}/workflow`
                          : `/leads/${item.enquiryId}/workflow`;
                      const canReassign =
                        viewerRole !== 'SALES' &&
                        viewerRole !== 'TEAM_LEADER' &&
                        viewerRole !== 'MANAGER' &&
                        Boolean(onReassignClick);

                      return (
                        <div
                          key={`modal-mobile-${item.enquiryId}-${item.taskId || 'plan'}`}
                          data-testid={`followup-modal-card-${item.enquiryId}`}
                          className="rounded-xl border border-edge bg-white p-3.5 shadow-xs space-y-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-sm font-bold text-content-primary break-words">
                                  {item.customerName}
                                </span>
                                {item.isDoNotContact && (
                                  <span
                                    data-testid="lead-dnc-badge"
                                    className="inline-flex items-center text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-700 border border-red-200"
                                  >
                                    DNC
                                  </span>
                                )}
                              </div>
                              <div>
                                <LeadMobileContactActions
                                  displayMobile={item.mobile}
                                  rawMobile={item.mobile}
                                  normalizedMobile={item.normalizedMobile}
                                  leadName={item.customerName}
                                  triggerClassName="min-h-[36px] inline-flex items-center font-mono text-xs font-semibold text-brand-primary"
                                />
                              </div>
                            </div>

                            {item.bucket === 'PENDING' && (
                              <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-bold uppercase rounded-full bg-rose-50 text-rose-700 border border-rose-200 shrink-0">
                                Overdue
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${stageMeta.cls}`}
                            >
                              Current Stage: {item.currentStageLabel || stageMeta.label}
                            </span>
                            {outcomeMeta && (
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${outcomeMeta.badgeCls}`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${outcomeMeta.dotCls}`} />
                                Latest: {outcomeMeta.popupLabel || outcomeMeta.label}
                              </span>
                            )}
                            {typeof item.journeyProgress === 'number' && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-semibold">
                                Journey {item.journeyProgress}%
                                {item.journeyProgressStage ? ` · ${item.journeyProgressStage}` : ''}
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-1 gap-1.5 text-xs text-content-muted bg-slate-50/70 rounded-lg p-2.5 border border-edge-subtle">
                            <div className="flex items-center gap-1.5 text-content-secondary font-medium">
                              <Building2 className="h-3.5 w-3.5 text-content-muted shrink-0" />
                              <span className="truncate">
                                Project: <strong className="text-content-primary">{item.projectName || 'General Enquiry'}</strong>
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-content-secondary">
                              <CalendarClock className="h-3.5 w-3.5 text-content-muted shrink-0" />
                              <span>
                                Follow-up: <strong className="text-content-primary">{item.followUpDate}</strong> at{' '}
                                <strong className="text-content-primary">{item.followUpTime}</strong>
                                {scheduleLabel ? ` (${scheduleLabel})` : ''}
                              </span>
                            </div>
                            <div className="text-content-secondary">
                              <span className="text-content-muted">Assigned Sales Agent: </span>
                              <LeadHierarchyDisplay
                                lead={item}
                                variant="inline"
                                unassignedText="Assigned Agent"
                              />
                            </div>
                            {item.previousRemark && (
                              <p className="text-xs text-content-secondary pt-1 border-t border-edge-subtle break-words">
                                <span className="font-semibold text-content-muted">Last Remark: </span>
                                {item.previousRemark}
                              </p>
                            )}
                          </div>

                          <div className="space-y-2 pt-0.5">
                            <Button
                              size="sm"
                              variant="primary"
                              icon={<PhoneCall className="h-3.5 w-3.5" />}
                              onClick={() => setSelectedFollowUpItem(item)}
                              disabled={Boolean(item.isDoNotContact)}
                              className="w-full min-h-[42px] justify-center"
                            >
                              Update Follow-up
                            </Button>
                            <div className={canReassign ? 'grid grid-cols-2 gap-2' : 'flex'}>
                              {canReassign && onReassignClick && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  icon={<UserCheck className="h-3.5 w-3.5" />}
                                  onClick={() => {
                                    handleCloseModal();
                                    onReassignClick(item);
                                  }}
                                  className="w-full min-h-[40px] justify-center"
                                >
                                  Reassign
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="outline"
                                icon={<ArrowRight className="h-3.5 w-3.5" />}
                                onClick={() => {
                                  handleCloseModal();
                                  navigate(workflowPath);
                                }}
                                className="w-full min-h-[40px] justify-center"
                              >
                                Open Lead
                              </Button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Table Layout */}
                  <div className="hidden md:block overflow-x-auto custom-scrollbar">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="bg-surface-table-header border-b border-edge text-[11px] font-bold text-content-muted uppercase tracking-wider">
                        <th scope="col" className="py-3 pl-6 pr-3 min-w-[155px]">
                          Customer Name
                        </th>
                        <th scope="col" className="py-3 px-3 min-w-[125px]">
                          Mobile Number
                        </th>
                        <th scope="col" className="py-3 px-3 min-w-[135px]">
                          Interested Project
                        </th>
                        <th scope="col" className="py-3 px-3 min-w-[135px]">
                          Current Lead Stage
                        </th>
                        <th scope="col" className="py-3 px-3 min-w-[120px]">
                          Follow-up Date
                        </th>
                        <th scope="col" className="py-3 px-3 min-w-[105px]">
                          Follow-up Time
                        </th>
                        <th scope="col" className="py-3 px-3 min-w-[190px]">
                          Last Remark
                        </th>
                        <th scope="col" className="py-3 px-3 min-w-[140px]">
                          Assigned Sales Agent
                        </th>
                        <th scope="col" className="py-3 pl-3 pr-6 text-right min-w-[205px]">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-edge-subtle">
                      {visibleModalItems.map((item) => {
                        const stageMeta = getWorkflowStageMeta(item.currentStage);
                        const outcomeMeta = getFollowUpOutcomeMeta(item.lastFollowUpOutcome);
                        const scheduleLabel =
                          formatFollowUpScheduleLabel(item.followUpDate, item.followUpTime) ||
                          item.followUpDate;
                        const workflowPath =
                          viewerRole === 'SALES'
                            ? `/sales/leads/${item.enquiryId}/workflow`
                            : viewerRole === 'TEAM_LEADER'
                            ? `/team-leader/leads/${item.enquiryId}/workflow`
                            : `/leads/${item.enquiryId}/workflow`;
                        return (
                          <tr
                            key={`modal-${item.enquiryId}-${item.taskId || 'plan'}`}
                            data-testid={`followup-modal-row-${item.enquiryId}`}
                            className="hover:bg-surface-table-hover transition-colors"
                          >
                            <td className="py-3.5 pl-6 pr-3 align-top font-bold text-content-primary">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span>{item.customerName}</span>
                                {item.isDoNotContact && (
                                  <span
                                    data-testid="lead-dnc-badge"
                                    className="inline-flex items-center text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-700 border border-red-200"
                                  >
                                    DNC
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="py-3.5 px-3 align-top">
                              <LeadMobileContactActions
                                displayMobile={item.mobile}
                                rawMobile={item.mobile}
                                normalizedMobile={item.normalizedMobile}
                                leadName={item.customerName}
                                triggerClassName="font-mono text-xs text-brand-primary font-semibold"
                              />
                            </td>

                            <td className="py-3.5 px-3 align-top">
                              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-content-secondary">
                                <Building2 className="h-3.5 w-3.5 text-content-muted shrink-0" />
                                <span>{item.projectName || 'General Enquiry'}</span>
                              </div>
                            </td>

                            <td className="py-3.5 px-3 align-top">
                              <div className="flex flex-col items-start gap-1">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${stageMeta.cls}`}
                                >
                                  {item.currentStageLabel || stageMeta.label}
                                </span>
                                {outcomeMeta && (
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${outcomeMeta.badgeCls}`}
                                  >
                                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${outcomeMeta.dotCls}`} />
                                    Latest: {outcomeMeta.popupLabel || outcomeMeta.label}
                                  </span>
                                )}
                                {typeof item.journeyProgress === 'number' && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-semibold">
                                    Journey {item.journeyProgress}%
                                    {item.journeyProgressStage ? ` · ${item.journeyProgressStage}` : ''}
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="py-3.5 px-3 align-top">
                              <div className="font-semibold text-content-primary">
                                {item.followUpDate}
                              </div>
                              <div className="text-[11px] text-content-muted">{scheduleLabel}</div>
                              {item.bucket === 'PENDING' && (
                                <span className="inline-block mt-1 px-1.5 py-0.5 text-[10px] font-bold uppercase rounded bg-rose-50 text-rose-700 border border-rose-200">
                                  Overdue
                                </span>
                              )}
                            </td>

                            <td className="py-3.5 px-3 align-top font-semibold text-content-primary">
                              {item.followUpTime}
                            </td>

                            <td className="py-3.5 px-3 align-top">
                              <p className="text-xs text-content-secondary line-clamp-2 max-w-xs">
                                {item.previousRemark}
                              </p>
                            </td>

                            <td className="py-3.5 px-3 align-top">
                              <LeadHierarchyDisplay
                                lead={item}
                                variant="stacked"
                                unassignedText="Assigned Agent"
                              />
                            </td>

                            <td className="py-3.5 pl-3 pr-6 align-top text-right">
                              <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                <Button
                                  size="sm"
                                  variant="primary"
                                  icon={<PhoneCall className="h-3.5 w-3.5" />}
                                  onClick={() => setSelectedFollowUpItem(item)}
                                  disabled={Boolean(item.isDoNotContact)}
                                >
                                  Update Follow-up
                                </Button>
                                {viewerRole !== 'SALES' &&
                                  viewerRole !== 'TEAM_LEADER' &&
                                  viewerRole !== 'MANAGER' &&
                                  onReassignClick && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    icon={<UserCheck className="h-3.5 w-3.5" />}
                                    onClick={() => {
                                      handleCloseModal();
                                      onReassignClick(item);
                                    }}
                                  >
                                    Reassign
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  variant="outline"
                                  icon={<ArrowRight className="h-3.5 w-3.5" />}
                                  onClick={() => {
                                    handleCloseModal();
                                    navigate(workflowPath);
                                  }}
                                >
                                  Open Lead
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Quick Follow-up Update Modal */}
      <QuickCallLogModal
        lead={modalLead}
        taskId={selectedFollowUpItem?.taskId}
        isOpen={Boolean(selectedFollowUpItem)}
        onClose={() => setSelectedFollowUpItem(null)}
        onLogged={() => {
          setSelectedFollowUpItem(null);
          onRefresh();
          if (modalSelection) {
            void loadFilteredLeadsForModal(
              modalSelection.bucket,
              modalSelection.stageCategory,
              modalSelection.stageKey,
              modalSelection.outcomeStageKey,
              modalSelection.stageMode
            );
          }
        }}
      />
    </div>
  );
};
