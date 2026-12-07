import type {
  LeadQualificationOverviewData,
  QualifiedJourneyProspectItem,
} from '../../../types/enquiry.types.js';

export type QualificationMatrixCategory = 'HOT' | 'POSS';

export type QualificationPercentageValue = 10 | 20 | 30 | 40 | 50 | 60 | 80 | 100;

export const QUALIFICATION_PERCENTAGES: readonly QualificationPercentageValue[] = [
  10, 20, 30, 40, 50, 60, 80, 100,
] as const;

export const STAGE_MILESTONE_BY_PERCENTAGE: Record<QualificationPercentageValue, string> = {
  10: 'Initial Connect Done',
  20: 'Brochure & Plan Shared',
  30: 'Budget & Need Screened',
  40: 'Meeting Scheduled',
  50: 'Unit Options Shortlisted',
  60: 'Site Visit Completed',
  80: 'Commercial Negotiation',
  100: 'Booking Ready',
};

export interface QualificationMatrixLeadItem {
  id: string;
  name: string;
  initials: string;
  category: QualificationMatrixCategory;
  percentage: QualificationPercentageValue;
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

export function mapOverviewProspectToMatrixLead(
  prospect: QualifiedJourneyProspectItem
): QualificationMatrixLeadItem {
  const category: QualificationMatrixCategory =
    prospect.priority === 'HOT' ? 'HOT' : 'POSS';
  const rawPct = prospect.matrixPercentage ?? prospect.journeyProgress ?? 10;
  const pct = (
    (QUALIFICATION_PERCENTAGES as readonly number[]).includes(rawPct) ? rawPct : 10
  ) as QualificationPercentageValue;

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

  const stageSummary =
    prospect.journeyProgressStage ||
    prospect.currentInteractionOutcomeLabel ||
    prospect.currentStageLabel ||
    STAGE_MILESTONE_BY_PERCENTAGE[pct];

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
    requirement: prospect.requirement?.trim() || prospect.currentStageLabel || 'Active Lead',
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
  byCell: Record<QualificationMatrixCategory, Record<QualificationPercentageValue, number>>;
  totalHot: number;
  totalPoss: number;
} {
  const emptyRow = (): Record<QualificationPercentageValue, number> => ({
    10: 0,
    20: 0,
    30: 0,
    40: 0,
    50: 0,
    60: 0,
    80: 0,
    100: 0,
  });

  const hotByPct = emptyRow();
  const possByPct = emptyRow();

  if (!overview) {
    return {
      byCell: { HOT: hotByPct, POSS: possByPct },
      totalHot: 0,
      totalPoss: 0,
    };
  }

  const hotArr = overview.matrixHotRow?.values;
  const possArr = overview.matrixPossRow?.values;
  const pctValues = overview.matrixPercentValues;

  if (Array.isArray(hotArr) && Array.isArray(possArr) && hotArr.length === 8 && possArr.length === 8) {
    QUALIFICATION_PERCENTAGES.forEach((pct, idx) => {
      hotByPct[pct] = Number(hotArr[idx]) || 0;
      possByPct[pct] = Number(possArr[idx]) || 0;
    });
  } else if (Array.isArray(overview.hotRow?.values) && Array.isArray(overview.possRow?.values)) {
    const legacyValues = Array.isArray(pctValues) && pctValues.length === overview.hotRow.values.length
      ? pctValues
      : [10, 20, 30, 40, 60, 100];
    legacyValues.forEach((pct, idx) => {
      if ((QUALIFICATION_PERCENTAGES as readonly number[]).includes(pct)) {
        const key = pct as QualificationPercentageValue;
        hotByPct[key] = Number(overview.hotRow.values[idx]) || 0;
        possByPct[key] = Number(overview.possRow.values[idx]) || 0;
      }
    });
  }

  const totalHot =
    typeof overview.matrixHotCount === 'number'
      ? overview.matrixHotCount
      : QUALIFICATION_PERCENTAGES.reduce((sum, pct) => sum + hotByPct[pct], 0);
  const totalPoss =
    typeof overview.matrixPossCount === 'number'
      ? overview.matrixPossCount
      : QUALIFICATION_PERCENTAGES.reduce((sum, pct) => sum + possByPct[pct], 0);

  return {
    byCell: { HOT: hotByPct, POSS: possByPct },
    totalHot,
    totalPoss,
  };
}

export function getQualificationMatrixCounts(
  leads: readonly QualificationMatrixLeadItem[]
): {
  byCell: Record<QualificationMatrixCategory, Record<QualificationPercentageValue, number>>;
  totalHot: number;
  totalPoss: number;
} {
  const byCell: Record<QualificationMatrixCategory, Record<QualificationPercentageValue, number>> = {
    HOT: { 10: 0, 20: 0, 30: 0, 40: 0, 50: 0, 60: 0, 80: 0, 100: 0 },
    POSS: { 10: 0, 20: 0, 30: 0, 40: 0, 50: 0, 60: 0, 80: 0, 100: 0 },
  };

  let totalHot = 0;
  let totalPoss = 0;

  for (const lead of leads) {
    byCell[lead.category][lead.percentage] = (byCell[lead.category][lead.percentage] || 0) + 1;
    if (lead.category === 'HOT') {
      totalHot += 1;
    } else {
      totalPoss += 1;
    }
  }

  return { byCell, totalHot, totalPoss };
}

export function filterQualificationMatrixLeads(
  leads: readonly QualificationMatrixLeadItem[],
  category: QualificationMatrixCategory,
  percentage: QualificationPercentageValue
): QualificationMatrixLeadItem[] {
  return leads.filter((lead) => lead.category === category && lead.percentage === percentage);
}
