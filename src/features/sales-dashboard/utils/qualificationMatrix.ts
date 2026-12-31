import type {
  LeadQualificationOverviewData,
  MatrixQualificationCategory,
  QualifiedJourneyProspectItem,
} from '../../../types/enquiry.types.js';

export type QualificationGridCategory = 'HOT' | 'WARM' | 'COLD';
export type QualificationMatrixCategory = MatrixQualificationCategory;

export type QualificationPercentageValue = 0 | 10 | 20 | 30 | 40 | 50 | 60 | 80;
export type QualificationLeadPercentageValue = QualificationPercentageValue | 100;

export const QUALIFICATION_PERCENTAGES: readonly QualificationPercentageValue[] = [
  0, 10, 20, 30, 40, 50, 60, 80,
] as const;

export const STAGE_MILESTONE_BY_PERCENTAGE: Record<QualificationLeadPercentageValue, string> = {
  0: 'New Lead',
  10: 'Connected & Discussed',
  20: 'Details Shared',
  30: 'Meeting Planned',
  40: 'Meeting Done',
  50: 'Site Visit Planned',
  60: 'Site Visit Done',
  80: 'Negotiation',
  100: 'Deal Done',
};

export function resolveQualificationCategoryForPercentage(
  percentage: number,
  isCompletedDeal: boolean = false
): QualificationMatrixCategory {
  if (isCompletedDeal || percentage >= 100) return 'COMPLETED';
  if (percentage === 40 || percentage === 60 || percentage === 80) return 'HOT';
  if (percentage === 20 || percentage === 30 || percentage === 50) return 'WARM';
  return 'COLD';
}

export interface QualificationMatrixLeadItem {
  id: string;
  name: string;
  initials: string;
  category: QualificationMatrixCategory;
  percentage: QualificationLeadPercentageValue;
  mobile: string;
  rawMobile: string;
  projectName: string;
  requirement: string;
  budget: string;
  assignedAgent: string;
  assignedAgentRole?: string | null;
  teamLeader: string | null;
  reportingManager: string | null;
  stageSummary: string;
  nextFollowUp: string;
  lastUpdated: string;
}

const BUDGET_STATUS_LABELS: Record<string, string> = {
  VERIFIED_BUDGET: 'Verified Budget',
  LOAN_PRE_APPROVED: 'Loan Pre-Approved',
  STRETCH_BUDGET: 'Stretch Budget',
  UNCONFIRMED: 'Budget Unconfirmed',
};

function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'LD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

function formatBudgetAmount(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '';
  if (amount >= 10000000) {
    return `₹${(amount / 10000000).toFixed(amount % 10000000 === 0 ? 0 : 2)} Cr`;
  }
  if (amount >= 100000) {
    return `₹${(amount / 100000).toFixed(amount % 100000 === 0 ? 0 : 1)} L`;
  }
  return `₹${amount.toLocaleString('en-IN')}`;
}

function formatBudgetLabel(prospect: QualifiedJourneyProspectItem): string {
  const hasMin = typeof prospect.budgetMin === 'number' && prospect.budgetMin > 0;
  const hasMax = typeof prospect.budgetMax === 'number' && prospect.budgetMax > 0;
  if (hasMin && hasMax) {
    return prospect.budgetMin === prospect.budgetMax
      ? formatBudgetAmount(prospect.budgetMin!)
      : `${formatBudgetAmount(prospect.budgetMin!)} - ${formatBudgetAmount(prospect.budgetMax!)}`;
  }
  if (hasMax) return `Up to ${formatBudgetAmount(prospect.budgetMax!)}`;
  if (hasMin) return `From ${formatBudgetAmount(prospect.budgetMin!)}`;
  if (prospect.budgetStatus && BUDGET_STATUS_LABELS[prospect.budgetStatus]) {
    return BUDGET_STATUS_LABELS[prospect.budgetStatus];
  }
  if (prospect.scoreLabel) return prospect.scoreLabel;
  return '';
}

function formatRelativeDate(iso?: string): string {
  if (!iso) return 'Recently';
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts) || ts <= 0) return 'Recently';
  try {
    return new Date(ts).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return 'Recently';
  }
}

const STAGE_LABEL_BY_CODE: Record<string, string> = {
  NEW_LEAD: 'New Lead',
  NEW_NO_INTERACTION: 'New Lead',
  CONNECTED: 'Connected & Discussed',
  DETAILS_SHARED: 'Details Shared',
  MEETING_PLAN: 'Meeting Planned',
  MEETING_SCHEDULED: 'Meeting Planned',
  MEETING_DONE: 'Meeting Done',
  SITE_VISIT_PLAN: 'Site Visit Planned',
  SITE_VISIT_PLANNED: 'Site Visit Planned',
  SITE_VISIT_COMPLETED: 'Site Visit Done',
  NEGOTIATION: 'Negotiation',
  DEAL_DONE: 'Deal Done',
};

function isGenericFollowUpLabel(raw?: string | null): boolean {
  if (!raw) return true;
  const cleaned = raw.replace(/^\d+\.\s*/, '').trim().toLowerCase().replace(/[\s_-]+/g, ' ');
  return !cleaned || cleaned === 'follow up' || cleaned === 'followup';
}

function resolveAuthoritativeMatrixStageLabel(
  prospect: QualifiedJourneyProspectItem,
  pct: QualificationLeadPercentageValue
): string {
  const candidates = [
    prospect.resolvedCurrentStageLabel,
    prospect.currentStageLabel,
  ];
  for (const raw of candidates) {
    if (typeof raw === 'string' && !isGenericFollowUpLabel(raw)) {
      return raw.replace(/^\d+\.\s*/, '').trim();
    }
  }
  const code = String(prospect.currentStageCode || '').trim().toUpperCase();
  if (code && STAGE_LABEL_BY_CODE[code]) {
    return STAGE_LABEL_BY_CODE[code];
  }
  return STAGE_MILESTONE_BY_PERCENTAGE[pct];
}

export function mapOverviewProspectToMatrixLead(
  prospect: QualifiedJourneyProspectItem
): QualificationMatrixLeadItem {
  const isCompleted =
    prospect.qualificationCategory === 'COMPLETED' ||
    prospect.currentStage === 'DEAL_DONE' ||
    prospect.currentStageCode === 'DEAL_DONE' ||
    (typeof prospect.matrixPercentage === 'number' && prospect.matrixPercentage >= 100) ||
    prospect.journeyProgress >= 100;

  const rawPct =
    typeof prospect.matrixPercentage === 'number'
      ? prospect.matrixPercentage
      : typeof prospect.journeyProgress === 'number'
      ? prospect.journeyProgress
      : 0;

  const validLeadPercentages: readonly QualificationLeadPercentageValue[] = [
    ...QUALIFICATION_PERCENTAGES,
    100,
  ];
  const pct = (
    validLeadPercentages.includes(rawPct as QualificationLeadPercentageValue) ? rawPct : 0
  ) as QualificationLeadPercentageValue;

  const category: QualificationMatrixCategory =
    prospect.qualificationCategory ||
    resolveQualificationCategoryForPercentage(pct, isCompleted);

  const mobile = (prospect.mobile || '').trim();
  const hierarchy = prospect.reportingHierarchy;
  const assignedAgent =
    hierarchy?.salesAgent?.name ||
    prospect.assignedAgentName ||
    'Unassigned';
  const assignedAgentRole =
    hierarchy?.assignedUserRole || prospect.assignedAgentRole || null;
  const teamLeader =
    hierarchy?.teamLeader?.name ?? prospect.teamLeaderName ?? null;
  const reportingManager =
    hierarchy?.manager?.name ?? prospect.reportingManagerName ?? null;

  const stageSummary = resolveAuthoritativeMatrixStageLabel(prospect, pct);

  const nextFollowUp = prospect.nextFollowUpDate
    ? prospect.nextFollowUpTime
      ? `${prospect.nextFollowUpDate} · ${prospect.nextFollowUpTime}`
      : prospect.nextFollowUpDate
    : 'Not scheduled';

  return {
    id: prospect.enquiryId,
    name: prospect.customerName || 'Unnamed Lead',
    initials: computeInitials(prospect.customerName || 'Lead'),
    category,
    percentage: pct,
    mobile: mobile || '—',
    rawMobile: mobile,
    projectName: prospect.projectName?.trim() || 'Project not specified',
    requirement: prospect.requirement?.trim() || stageSummary || 'Active Lead',
    budget: formatBudgetLabel(prospect),
    assignedAgent,
    assignedAgentRole,
    teamLeader,
    reportingManager,
    stageSummary,
    nextFollowUp,
    lastUpdated: formatRelativeDate(prospect.lastActivityAt),
  };
}

export function extractCountsFromOverview(overview?: LeadQualificationOverviewData | null): {
  byCell: Record<QualificationGridCategory, Record<QualificationPercentageValue, number>>;
  totalHot: number;
  totalWarm: number;
  totalCold: number;
  totalCompletedDeals: number;
  legacyUnmappedCount: number;
} {
  const emptyRow = (): Record<QualificationPercentageValue, number> => ({
    0: 0,
    10: 0,
    20: 0,
    30: 0,
    40: 0,
    50: 0,
    60: 0,
    80: 0,
  });

  const hotByPct = emptyRow();
  const warmByPct = emptyRow();
  const coldByPct = emptyRow();
  let legacyUnmappedCount = 0;

  if (!overview) {
    return {
      byCell: { HOT: hotByPct, WARM: warmByPct, COLD: coldByPct },
      totalHot: 0,
      totalWarm: 0,
      totalCold: 0,
      totalCompletedDeals: 0,
      legacyUnmappedCount: 0,
    };
  }

  const hotArr = overview.matrixHotRow?.values;
  const warmArr = overview.matrixWarmRow?.values;
  const coldArr = overview.matrixColdRow?.values;
  const pctValues = overview.matrixPercentValues;

  if (
    Array.isArray(pctValues) &&
    Array.isArray(hotArr) &&
    Array.isArray(warmArr) &&
    Array.isArray(coldArr)
  ) {
    pctValues.forEach((pct, idx) => {
      if ((QUALIFICATION_PERCENTAGES as readonly number[]).includes(pct)) {
        const key = pct as QualificationPercentageValue;
        hotByPct[key] = Number(hotArr[idx]) || 0;
        warmByPct[key] = Number(warmArr[idx]) || 0;
        coldByPct[key] = Number(coldArr[idx]) || 0;
      } else {
        legacyUnmappedCount +=
          (Number(hotArr[idx]) || 0) +
          (Number(warmArr[idx]) || 0) +
          (Number(coldArr[idx]) || 0);
      }
    });
  } else if (Array.isArray(hotArr) && hotArr.length === QUALIFICATION_PERCENTAGES.length) {
    QUALIFICATION_PERCENTAGES.forEach((pct, idx) => {
      hotByPct[pct] = Number(hotArr[idx]) || 0;
      if (Array.isArray(warmArr)) warmByPct[pct] = Number(warmArr[idx]) || 0;
      if (Array.isArray(coldArr)) coldByPct[pct] = Number(coldArr[idx]) || 0;
    });
  }

  // Always derive header totals directly from visible applicable cells so headers
  // mathematically match row sums even if an older backend payload contains a legacy 5% bucket.
  const totalHot = hotByPct[40] + hotByPct[60] + hotByPct[80];
  const totalWarm = warmByPct[20] + warmByPct[30] + warmByPct[50];
  const totalCold = coldByPct[0] + coldByPct[10];
  const totalCompletedDeals =
    typeof overview.completedDealsCount === 'number' ? overview.completedDealsCount : 0;

  return {
    byCell: { HOT: hotByPct, WARM: warmByPct, COLD: coldByPct },
    totalHot,
    totalWarm,
    totalCold,
    totalCompletedDeals,
    legacyUnmappedCount,
  };
}

export function getQualificationMatrixCounts(
  leads: readonly QualificationMatrixLeadItem[]
): {
  byCell: Record<QualificationGridCategory, Record<QualificationPercentageValue, number>>;
  totalHot: number;
  totalWarm: number;
  totalCold: number;
  totalCompletedDeals: number;
} {
  const emptyRow = (): Record<QualificationPercentageValue, number> => ({
    0: 0,
    10: 0,
    20: 0,
    30: 0,
    40: 0,
    50: 0,
    60: 0,
    80: 0,
  });

  const byCell: Record<QualificationGridCategory, Record<QualificationPercentageValue, number>> = {
    HOT: emptyRow(),
    WARM: emptyRow(),
    COLD: emptyRow(),
  };

  let totalHot = 0;
  let totalWarm = 0;
  let totalCold = 0;
  let totalCompletedDeals = 0;

  for (const lead of leads) {
    if (lead.category === 'COMPLETED' || lead.percentage >= 100) {
      totalCompletedDeals += 1;
      continue;
    }
    const pct = lead.percentage as QualificationPercentageValue;
    if ((QUALIFICATION_PERCENTAGES as readonly number[]).includes(pct)) {
      byCell[lead.category][pct] = (byCell[lead.category][pct] || 0) + 1;
    }
    if (lead.category === 'HOT') {
      totalHot += 1;
    } else if (lead.category === 'WARM') {
      totalWarm += 1;
    } else {
      totalCold += 1;
    }
  }

  return { byCell, totalHot, totalWarm, totalCold, totalCompletedDeals };
}

export function filterQualificationMatrixLeads(
  leads: readonly QualificationMatrixLeadItem[],
  category: QualificationMatrixCategory,
  percentage?: QualificationPercentageValue
): QualificationMatrixLeadItem[] {
  if (category === 'COMPLETED') {
    return leads.filter((lead) => lead.category === 'COMPLETED' || lead.percentage >= 100);
  }
  if (typeof percentage === 'number') {
    return leads.filter((lead) => lead.category === category && lead.percentage === percentage);
  }
  return leads.filter((lead) => lead.category === category);
}
