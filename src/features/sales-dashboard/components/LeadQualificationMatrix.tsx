import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Flame,
  Layers,
  RefreshCw,
  Snowflake,
  Sun,
  User,
  X,
} from 'lucide-react';
import { Card } from '../../../components/ui/Card.js';
import { LeadMobileContactActions } from '../../../components/ui/LeadMobileContactActions.js';
import { enquiryService } from '../../../services/enquiry.service.js';
import type { LeadQualificationOverviewData } from '../../../types/enquiry.types.js';
import type { DashboardPeriod } from '../types/dashboard.types.js';
import {
  extractCountsFromOverview,
  filterQualificationMatrixLeads,
  getQualificationMatrixCounts,
  mapOverviewProspectToMatrixLead,
  QUALIFICATION_PERCENTAGES,
  QualificationGridCategory,
  QualificationMatrixCategory,
  QualificationMatrixLeadItem,
  QualificationPercentageValue,
  STAGE_MILESTONE_BY_PERCENTAGE,
} from '../utils/qualificationMatrix.js';

export interface SelectedQualificationCell {
  category: QualificationMatrixCategory;
  percentage?: QualificationPercentageValue;
}

export interface LeadQualificationMatrixProps {
  /** Role-scoped live overview payload returned by GET /enquiries/qualification/journey-overview */
  overview?: LeadQualificationOverviewData | null;
  /** Optional active dashboard period used for qualification cell drilldown requests */
  period?: DashboardPeriod;
  /** Optional Dashboard New Leads period used ONLY to split Cold 0% vs 10% (full inventory preserved) */
  newLeadsPeriod?: DashboardPeriod;
  /** Optional explicit real-shape items (used primarily for deterministic unit tests; never defaults to mock data) */
  leads?: readonly QualificationMatrixLeadItem[];
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onLeadClick?: (enquiryId: string) => void;
  defaultSelectedCell?: SelectedQualificationCell | null;
  className?: string;
}

function formatMatrixLeadHierarchy(lead: QualificationMatrixLeadItem): string {
  const parts: string[] = [];
  if (lead.assignedAgentRole === 'TEAM_LEADER') {
    parts.push(`TL: ${lead.assignedAgent}`);
    if (lead.reportingManager) parts.push(`Manager: ${lead.reportingManager}`);
  } else if (lead.assignedAgentRole === 'MANAGER') {
    parts.push(`Manager: ${lead.assignedAgent}`);
  } else {
    parts.push(`Sales: ${lead.assignedAgent}`);
    if (lead.teamLeader) parts.push(`TL: ${lead.teamLeader}`);
    if (lead.reportingManager) parts.push(`Manager: ${lead.reportingManager}`);
  }
  return parts.join(' · ');
}

interface CategoryTheme {
  key: QualificationMatrixCategory;
  label: string;
  emoji: string;
  subtitle: string;
  totalLabel: string;
  rowHeaderCls: string;
  stickyBgCls: string;
  badgeIconBgCls: string;
  summaryPillCls: string;
  summaryPillSelectedCls: string;
  summaryCountCls: string;
  cellIdleCls: string;
  cellMutedCls: string;
  cellHoverCls: string;
  cellSelectedCls: string;
  headerActiveTextCls: string;
  avatarCls: string;
  filterBannerBadgeCls: string;
  stageChipCls: string;
}

const PRIMARY_PERCENTAGES_BY_CATEGORY: Record<QualificationGridCategory, Set<QualificationPercentageValue>> = {
  HOT: new Set([40, 60, 80]),
  WARM: new Set([20, 30, 50]),
  COLD: new Set([0, 10]),
};

const HOT_THEME: CategoryTheme = {
  key: 'HOT',
  label: 'Hot Leads',
  emoji: '🔥',
  subtitle: 'Meeting Done · Site Visit Done · Negotiation',
  totalLabel: 'Total Hot Leads',
  rowHeaderCls: 'border-l-4 border-l-orange-500 text-red-950',
  stickyBgCls: 'bg-[#fff7f5]',
  badgeIconBgCls: 'bg-gradient-to-br from-red-100 to-orange-100 text-orange-600 border-orange-200',
  summaryPillCls:
    'bg-gradient-to-r from-red-50 via-orange-50 to-amber-50/70 border-orange-200/90 text-red-950 hover:border-orange-400',
  summaryPillSelectedCls:
    'bg-gradient-to-r from-red-100 via-orange-100 to-amber-100 border-orange-500 text-red-950 ring-2 ring-orange-300 shadow-sm',
  summaryCountCls: 'bg-gradient-to-br from-red-600 to-orange-500 text-white shadow-sm',
  cellIdleCls:
    'bg-gradient-to-b from-red-50/85 to-orange-50/75 border-orange-200/80 text-red-900',
  cellMutedCls:
    'bg-slate-50/70 border-slate-200/75 text-slate-400',
  cellHoverCls:
    'hover:from-red-100 hover:to-orange-100 hover:border-orange-400 hover:text-red-950 hover:shadow-sm hover:-translate-y-0.5',
  cellSelectedCls:
    'bg-gradient-to-br from-red-600 via-red-500 to-orange-500 border-red-600 text-white shadow-md ring-2 ring-orange-300 ring-offset-1',
  headerActiveTextCls: 'text-red-700 bg-orange-50/90 border-orange-200',
  avatarCls: 'bg-gradient-to-br from-red-100 to-orange-100 text-red-800 border-orange-200',
  filterBannerBadgeCls:
    'bg-gradient-to-r from-red-50 to-orange-50 text-red-800 border-orange-200',
  stageChipCls: 'bg-orange-50 text-orange-800 border-orange-200',
};

const WARM_THEME: CategoryTheme = {
  key: 'WARM',
  label: 'Warm Leads',
  emoji: '☀️',
  subtitle: 'Details Shared · Meeting Planned · Site Visit Planned',
  totalLabel: 'Total Warm Leads',
  rowHeaderCls: 'border-l-4 border-l-amber-500 text-amber-950',
  stickyBgCls: 'bg-[#fffbeb]',
  badgeIconBgCls: 'bg-gradient-to-br from-amber-100 to-yellow-100 text-amber-600 border-amber-200',
  summaryPillCls:
    'bg-gradient-to-r from-amber-50 via-yellow-50 to-orange-50/60 border-amber-200/90 text-amber-950 hover:border-amber-400',
  summaryPillSelectedCls:
    'bg-gradient-to-r from-amber-100 via-yellow-100 to-orange-100 border-amber-500 text-amber-950 ring-2 ring-amber-300 shadow-sm',
  summaryCountCls: 'bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-sm',
  cellIdleCls:
    'bg-gradient-to-b from-amber-50/85 to-yellow-50/75 border-amber-200/80 text-amber-900',
  cellMutedCls:
    'bg-slate-50/70 border-slate-200/75 text-slate-400',
  cellHoverCls:
    'hover:from-amber-100 hover:to-yellow-100 hover:border-amber-400 hover:text-amber-950 hover:shadow-sm hover:-translate-y-0.5',
  cellSelectedCls:
    'bg-gradient-to-br from-amber-500 via-amber-500 to-orange-500 border-amber-600 text-white shadow-md ring-2 ring-amber-300 ring-offset-1',
  headerActiveTextCls: 'text-amber-800 bg-amber-50/90 border-amber-200',
  avatarCls: 'bg-gradient-to-br from-amber-100 to-yellow-100 text-amber-800 border-amber-200',
  filterBannerBadgeCls:
    'bg-gradient-to-r from-amber-50 to-yellow-50 text-amber-800 border-amber-200',
  stageChipCls: 'bg-amber-50 text-amber-800 border-amber-200',
};

const COLD_THEME: CategoryTheme = {
  key: 'COLD',
  label: 'Cold Leads',
  emoji: '❄️',
  subtitle: 'New Lead · Connected & Discussed',
  totalLabel: 'Total Cold Leads',
  rowHeaderCls: 'border-l-4 border-l-sky-500 text-sky-950',
  stickyBgCls: 'bg-[#f4f9ff]',
  badgeIconBgCls: 'bg-gradient-to-br from-sky-100 to-blue-100 text-sky-600 border-sky-200',
  summaryPillCls:
    'bg-gradient-to-r from-sky-50 via-blue-50 to-indigo-50/60 border-sky-200/90 text-sky-950 hover:border-sky-400',
  summaryPillSelectedCls:
    'bg-gradient-to-r from-sky-100 via-blue-100 to-indigo-100 border-sky-500 text-sky-950 ring-2 ring-sky-300 shadow-sm',
  summaryCountCls: 'bg-gradient-to-br from-sky-600 to-blue-600 text-white shadow-sm',
  cellIdleCls:
    'bg-gradient-to-b from-sky-50/85 to-blue-50/75 border-sky-200/80 text-sky-950',
  cellMutedCls:
    'bg-slate-50/70 border-slate-200/75 text-slate-400',
  cellHoverCls:
    'hover:from-sky-100 hover:to-blue-100 hover:border-sky-400 hover:text-sky-950 hover:shadow-sm hover:-translate-y-0.5',
  cellSelectedCls:
    'bg-gradient-to-br from-sky-600 via-blue-600 to-indigo-600 border-sky-600 text-white shadow-md ring-2 ring-sky-300 ring-offset-1',
  headerActiveTextCls: 'text-sky-700 bg-sky-50/90 border-sky-200',
  avatarCls: 'bg-gradient-to-br from-sky-100 to-blue-100 text-sky-800 border-sky-200',
  filterBannerBadgeCls:
    'bg-gradient-to-r from-sky-50 to-blue-50 text-sky-800 border-sky-200',
  stageChipCls: 'bg-sky-50 text-sky-800 border-sky-200',
};

const COMPLETED_THEME: CategoryTheme = {
  key: 'COMPLETED',
  label: 'Completed Deals',
  emoji: '🏆',
  subtitle: 'Deal Done at 100% · Separated from active Hot/Warm/Cold',
  totalLabel: 'Total Completed Deals',
  rowHeaderCls: 'border-l-4 border-l-emerald-500 text-emerald-950',
  stickyBgCls: 'bg-[#f2fdf7]',
  badgeIconBgCls: 'bg-gradient-to-br from-emerald-100 to-teal-100 text-emerald-600 border-emerald-200',
  summaryPillCls:
    'bg-gradient-to-r from-emerald-50 via-teal-50 to-green-50/70 border-emerald-200/90 text-emerald-950 hover:border-emerald-400',
  summaryPillSelectedCls:
    'bg-gradient-to-r from-emerald-100 via-teal-100 to-green-100 border-emerald-500 text-emerald-950 ring-2 ring-emerald-300 shadow-sm',
  summaryCountCls: 'bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-sm',
  cellIdleCls:
    'bg-gradient-to-b from-emerald-50/85 to-teal-50/75 border-emerald-200/80 text-emerald-950',
  cellMutedCls:
    'bg-slate-50/70 border-slate-200/75 text-slate-400',
  cellHoverCls:
    'hover:from-emerald-100 hover:to-teal-100 hover:border-emerald-400 hover:text-emerald-950 hover:shadow-sm hover:-translate-y-0.5',
  cellSelectedCls:
    'bg-gradient-to-br from-emerald-600 via-teal-600 to-green-600 border-emerald-600 text-white shadow-md ring-2 ring-emerald-300 ring-offset-1',
  headerActiveTextCls: 'text-emerald-700 bg-emerald-50/90 border-emerald-200',
  avatarCls: 'bg-gradient-to-br from-emerald-100 to-teal-100 text-emerald-800 border-emerald-200',
  filterBannerBadgeCls:
    'bg-gradient-to-r from-emerald-50 to-teal-50 text-emerald-800 border-emerald-200',
  stageChipCls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
};

const GRID_CATEGORY_CONFIG: readonly (CategoryTheme & { key: QualificationGridCategory })[] = [
  { ...HOT_THEME, key: 'HOT' },
  { ...WARM_THEME, key: 'WARM' },
  { ...COLD_THEME, key: 'COLD' },
] as const;

const SUMMARY_PILL_CONFIG: readonly CategoryTheme[] = [
  HOT_THEME,
  WARM_THEME,
  COLD_THEME,
  COMPLETED_THEME,
] as const;

const THEME_BY_CATEGORY: Record<QualificationMatrixCategory, CategoryTheme> = {
  HOT: HOT_THEME,
  WARM: WARM_THEME,
  COLD: COLD_THEME,
  COMPLETED: COMPLETED_THEME,
};

function CategoryIcon({ category }: { category: QualificationMatrixCategory }) {
  if (category === 'HOT') return <Flame className="w-3.5 h-3.5" aria-hidden="true" />;
  if (category === 'WARM') return <Sun className="w-3.5 h-3.5" aria-hidden="true" />;
  if (category === 'COLD') return <Snowflake className="w-3.5 h-3.5" aria-hidden="true" />;
  return <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />;
}

export const LeadQualificationMatrix: React.FC<LeadQualificationMatrixProps> = ({
  overview,
  period,
  newLeadsPeriod,
  leads,
  isLoading = false,
  error = null,
  onRetry,
  onLeadClick,
  defaultSelectedCell = null,
  className = '',
}) => {
  const [selectedCell, setSelectedCell] = useState<SelectedQualificationCell | null>(
    defaultSelectedCell
  );
  const [fetchedLeads, setFetchedLeads] = useState<QualificationMatrixLeadItem[]>([]);
  const [cellTotalCount, setCellTotalCount] = useState<number | null>(null);
  const [listPage, setListPage] = useState<number>(1);
  const [listTotalPages, setListTotalPages] = useState<number>(1);
  const [isLoadingLeads, setIsLoadingLeads] = useState(false);
  const [cellError, setCellError] = useState<string | null>(null);
  const requestIdRef = useRef(0);
  const prevPeriodRef = useRef<DashboardPeriod | undefined>(period);
  const prevNewLeadsPeriodRef = useRef<DashboardPeriod | undefined>(newLeadsPeriod);

  const hasExplicitLeadsProp = Array.isArray(leads);
  const hideZeroPlaceholderGrid = !hasExplicitLeadsProp && !overview && (isLoading || Boolean(error));

  const { byCell, totalHot, totalWarm, totalCold, totalCompletedDeals, legacyUnmappedCount } = useMemo(() => {
    if (hasExplicitLeadsProp) {
      return { ...getQualificationMatrixCounts(leads), legacyUnmappedCount: 0 };
    }
    return extractCountsFromOverview(overview);
  }, [hasExplicitLeadsProp, leads, overview]);

  const totalByCategory: Record<QualificationMatrixCategory, number> = {
    HOT: totalHot,
    WARM: totalWarm,
    COLD: totalCold,
    COMPLETED: totalCompletedDeals,
  };

  const fetchFilteredLeads = useCallback(
    async (
      selection: SelectedQualificationCell,
      targetPage: number = 1
    ) => {
      if (hasExplicitLeadsProp) return;
      const reqId = ++requestIdRef.current;
      setIsLoadingLeads(true);
      setCellError(null);
      try {
        const res = await enquiryService.getLeadQualificationOverview({
          category: selection.category,
          ...(typeof selection.percentage === 'number'
            ? { matrixProgress: selection.percentage }
            : {}),
          ...(period ? { period } : {}),
          ...(newLeadsPeriod ? { newLeadsPeriod } : {}),
          page: targetPage,
          limit: 100,
        });
        if (requestIdRef.current !== reqId) return;
        if (!res.success || !res.data) {
          setFetchedLeads([]);
          setCellTotalCount(null);
          setListTotalPages(1);
          setCellError(res.message || 'Unable to load leads for this qualification filter.');
          return;
        }
        const mapped = (res.data.prospects || []).map(mapOverviewProspectToMatrixLead);
        setFetchedLeads(mapped);
        setListPage(res.data.pagination?.page || targetPage);
        setListTotalPages(res.data.pagination?.totalPages || 1);
        setCellTotalCount(
          typeof res.data.pagination?.total === 'number'
            ? res.data.pagination.total
            : mapped.length
        );
      } catch (err: unknown) {
        if (requestIdRef.current !== reqId) return;
        const msg =
          err instanceof Error ? err.message : 'Unable to load leads for this qualification filter.';
        setFetchedLeads([]);
        setCellTotalCount(null);
        setListTotalPages(1);
        setCellError(msg);
      } finally {
        if (requestIdRef.current === reqId) {
          setIsLoadingLeads(false);
        }
      }
    },
    [hasExplicitLeadsProp, period, newLeadsPeriod]
  );

  useEffect(() => {
    if (
      prevPeriodRef.current !== period ||
      prevNewLeadsPeriodRef.current !== newLeadsPeriod
    ) {
      prevPeriodRef.current = period;
      prevNewLeadsPeriodRef.current = newLeadsPeriod;
      requestIdRef.current += 1;
      setFetchedLeads([]);
      setCellTotalCount(null);
      setCellError(null);
      setListTotalPages(1);
      if (listPage !== 1) {
        setListPage(1);
        return;
      }
    }
    if (!selectedCell || hasExplicitLeadsProp) return;
    void fetchFilteredLeads(selectedCell, listPage);
  }, [selectedCell, listPage, hasExplicitLeadsProp, period, newLeadsPeriod, overview?.evaluatedAt, fetchFilteredLeads]);

  const filteredLeads = useMemo(() => {
    if (!selectedCell) return [];
    if (hasExplicitLeadsProp) {
      return filterQualificationMatrixLeads(
        leads,
        selectedCell.category,
        selectedCell.percentage
      );
    }
    return fetchedLeads;
  }, [hasExplicitLeadsProp, leads, selectedCell, fetchedLeads]);

  const displayedMatchCount =
    !hasExplicitLeadsProp && cellTotalCount !== null ? cellTotalCount : filteredLeads.length;

  const activeTheme = selectedCell ? THEME_BY_CATEGORY[selectedCell.category] : null;

  const clearSelection = () => {
    requestIdRef.current += 1;
    setSelectedCell(null);
    setFetchedLeads([]);
    setCellTotalCount(null);
    setListPage(1);
    setListTotalPages(1);
    setCellError(null);
  };

  const handleToggleSelection = (
    category: QualificationMatrixCategory,
    percentage?: QualificationPercentageValue
  ) => {
    setSelectedCell((prev) => {
      const sameCategory = prev?.category === category;
      const samePct =
        typeof percentage === 'number'
          ? prev?.percentage === percentage
          : prev?.percentage === undefined;

      if (prev && sameCategory && samePct) {
        requestIdRef.current += 1;
        setFetchedLeads([]);
        setCellTotalCount(null);
        setListPage(1);
        setListTotalPages(1);
        setCellError(null);
        return null;
      }

      if (!hasExplicitLeadsProp) {
        setFetchedLeads([]);
        setCellTotalCount(null);
        setCellError(null);
      }
      setListPage(1);
      setListTotalPages(1);
      return typeof percentage === 'number' ? { category, percentage } : { category };
    });
  };

  const selectedFilterMilestoneLabel = selectedCell
    ? selectedCell.category === 'COMPLETED'
      ? STAGE_MILESTONE_BY_PERCENTAGE[100]
      : typeof selectedCell.percentage === 'number'
      ? STAGE_MILESTONE_BY_PERCENTAGE[selectedCell.percentage]
      : THEME_BY_CATEGORY[selectedCell.category].subtitle
    : '';

  return (
    <Card
      noPadding
      className={`mb-6 overflow-hidden ${className}`}
      data-testid="lead-qualification-matrix-card"
    >
      {/* Compact Header & Clickable Category Totals Strip */}
      <div className="px-4 py-4 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 border-b border-edge bg-white">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-gradient-to-br from-orange-50 via-white to-sky-50 border border-edge shrink-0">
              <Layers className="w-4 h-4 text-brand-primary" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-content-primary tracking-tight">
                Lead Qualification Matrix
              </h2>
            </div>
          </div>
        </div>

        {/* Clickable Total Hot, Warm, Cold & Completed Deals Summary Pills */}
        <div
          className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 w-full lg:w-auto shrink-0"
          data-testid="qualification-matrix-summary"
        >
          {SUMMARY_PILL_CONFIG.map((theme) => {
            const total = totalByCategory[theme.key];
            const isTotalSelected =
              selectedCell?.category === theme.key && selectedCell?.percentage === undefined;
            return (
              <button
                key={theme.key}
                type="button"
                onClick={() => handleToggleSelection(theme.key)}
                aria-pressed={isTotalSelected}
                data-testid={`matrix-summary-${theme.key.toLowerCase()}`}
                data-selected={isTotalSelected ? 'true' : 'false'}
                title={`Click to view ${total} ${theme.totalLabel}`}
                className={`min-w-0 min-h-[40px] flex sm:inline-flex items-center justify-between sm:justify-start gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary ${
                  isTotalSelected ? theme.summaryPillSelectedCls : theme.summaryPillCls
                }`}
              >
                <span className="text-[11px] sm:text-xs font-semibold flex items-center gap-1 sm:gap-1.5 min-w-0">
                  <span aria-hidden="true" className="shrink-0">
                    {theme.emoji}
                  </span>
                  <span className="truncate">{theme.totalLabel}</span>
                </span>
                <span
                  className={`inline-flex items-center justify-center min-w-[1.75rem] sm:min-w-[2rem] h-6 px-1.5 sm:px-2 rounded-lg text-xs font-extrabold tabular-nums shrink-0 ${theme.summaryCountCls}`}
                >
                  {hideZeroPlaceholderGrid ? '—' : total}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Explicit API/DB Error Banner (never falls back to fake data) */}
      {error && (
        <div
          data-testid="qualification-matrix-error"
          className="px-4 py-3 sm:px-6 bg-red-50 border-b border-red-200 flex flex-wrap items-center justify-between gap-2 text-xs text-red-800"
          role="alert"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>Unable to load live qualification matrix: {error}</span>
          </span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-red-200 text-red-700 font-semibold hover:bg-red-100 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}

      {/* Explicit Alert If Legacy Backend Payload Still Contains Removed 5% Bucket */}
      {legacyUnmappedCount > 0 && !error && (
        <div
          data-testid="qualification-matrix-legacy-warning"
          className="px-4 py-2.5 sm:px-6 bg-amber-50 border-b border-amber-200 flex items-center gap-2 text-xs text-amber-900"
          role="alert"
        >
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Server returned <strong>{legacyUnmappedCount}</strong> lead{legacyUnmappedCount === 1 ? '' : 's'} in a removed legacy percentage bucket (e.g. 5%). Rebuild and restart the backend server to reclassify them under Current Stage rules.
          </span>
        </div>
      )}

      {/* Explicit Loading Indicator */}
      {isLoading && !overview && !hasExplicitLeadsProp && !error && (
        <div
          data-testid="qualification-matrix-loading"
          className="px-4 py-2.5 sm:px-6 bg-slate-50 border-b border-edge-subtle text-xs text-content-muted flex items-center gap-2"
        >
          <RefreshCw className="w-3.5 h-3.5 animate-spin text-brand-primary" />
          <span>Loading real-time lead qualification counts...</span>
        </div>
      )}

      {/* Desktop & Tablet Horizontal Matrix Table (0%–100% Columns Across Top, Hot/Warm/Cold/Completed Rows) */}
      {!hideZeroPlaceholderGrid && (
      <div className="hidden sm:block overflow-x-auto custom-scrollbar bg-white">
        <table
          className="w-full border-collapse text-left min-w-[860px]"
          data-testid="qualification-matrix-grid"
        >
          <thead>
            <tr className="bg-slate-50/90 border-b border-edge">
              <th
                scope="col"
                className="sticky left-0 z-10 bg-slate-50 py-3 pl-5 pr-4 text-[11px] font-bold uppercase tracking-wider text-content-muted w-[220px] min-w-[205px] border-r border-edge-subtle shadow-[4px_0_8px_-4px_rgba(15,23,42,0.06)]"
              >
                Lead Category
              </th>
              {QUALIFICATION_PERCENTAGES.map((pct) => {
                const isColumnSelected = selectedCell?.percentage === pct;
                return (
                  <th
                    key={pct}
                    scope="col"
                    data-testid={`matrix-col-header-${pct}`}
                    className="py-2.5 px-1.5 text-center min-w-[64px]"
                  >
                    <span
                      title={STAGE_MILESTONE_BY_PERCENTAGE[pct]}
                      className={`inline-flex items-center justify-center px-2.5 py-1 rounded-md text-xs font-extrabold tabular-nums border transition-colors ${
                        isColumnSelected && activeTheme
                          ? activeTheme.headerActiveTextCls
                          : 'text-content-secondary bg-white border-edge-subtle'
                      }`}
                    >
                      {pct}%
                    </span>
                  </th>
                );
              })}
              <th
                scope="col"
                data-testid="matrix-col-header-100"
                className="py-2.5 px-1.5 text-center min-w-[68px] bg-emerald-50/60"
              >
                <span
                  title={STAGE_MILESTONE_BY_PERCENTAGE[100]}
                  className={`inline-flex items-center justify-center px-2.5 py-1 rounded-md text-xs font-extrabold tabular-nums border transition-colors ${
                    selectedCell?.category === 'COMPLETED'
                      ? COMPLETED_THEME.headerActiveTextCls
                      : 'text-emerald-800 bg-white border-emerald-200'
                  }`}
                >
                  100%
                </span>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-edge-subtle">
            {GRID_CATEGORY_CONFIG.map((theme) => {
              const primarySet = PRIMARY_PERCENTAGES_BY_CATEGORY[theme.key];
              return (
                <tr
                  key={theme.key}
                  data-testid={`matrix-row-${theme.key.toLowerCase()}`}
                  className="transition-colors"
                >
                  {/* Sticky Vertical Category Header Cell */}
                  <th
                    scope="row"
                    className={`sticky left-0 z-10 py-3 pl-4 pr-4 border-r border-edge-subtle shadow-[4px_0_8px_-4px_rgba(15,23,42,0.06)] ${theme.stickyBgCls} ${theme.rowHeaderCls}`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${theme.badgeIconBgCls}`}
                      >
                        <CategoryIcon category={theme.key} />
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold leading-tight flex items-center gap-1.5">
                          <span aria-hidden="true">{theme.emoji}</span>
                          <span>{theme.label}</span>
                        </div>
                        <div className="text-[11px] font-medium text-content-muted truncate mt-0.5">
                          {theme.subtitle}
                        </div>
                      </div>
                    </div>
                  </th>

                  {/* Applicable Clickable Percentage Count Cells / Subtle Dash for Non-Applicable */}
                  {QUALIFICATION_PERCENTAGES.map((pct) => {
                    const count = byCell[theme.key][pct] ?? 0;
                    const isPrimaryCell = primarySet.has(pct);
                    const isSelected =
                      selectedCell?.category === theme.key && selectedCell?.percentage === pct;

                    if (!isPrimaryCell) {
                      return (
                        <td
                          key={pct}
                          data-testid={`matrix-cell-na-${theme.key.toLowerCase()}-${pct}`}
                          className="p-1.5 sm:p-2 text-center align-middle"
                        >
                          <span
                            className="inline-flex items-center justify-center text-sm font-medium text-slate-300 select-none"
                            aria-label="Not applicable"
                          >
                            —
                          </span>
                        </td>
                      );
                    }

                    return (
                      <td key={pct} className="p-1.5 sm:p-2 text-center align-middle">
                        <button
                          type="button"
                          onClick={() => handleToggleSelection(theme.key, pct)}
                          aria-pressed={isSelected}
                          aria-label={`${theme.label} at ${pct}% qualification (${STAGE_MILESTONE_BY_PERCENTAGE[pct]}): ${count} leads`}
                          title={`Click to view ${count} ${theme.label} at ${pct}% (${STAGE_MILESTONE_BY_PERCENTAGE[pct]})`}
                          data-testid={`matrix-cell-${theme.key.toLowerCase()}-${pct}`}
                          data-selected={isSelected ? 'true' : 'false'}
                          className={`relative w-full min-h-[48px] px-2 py-2 rounded-xl border flex flex-col items-center justify-center transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary ${
                            isSelected
                              ? theme.cellSelectedCls
                              : `${theme.cellIdleCls} ${theme.cellHoverCls}`
                          }`}
                        >
                          <span className="text-base sm:text-lg font-extrabold tabular-nums leading-none">
                            {count}
                          </span>
                          {isSelected && (
                            <span
                              className="mt-1 inline-flex items-center gap-0.5 text-[9px] font-bold uppercase tracking-wider text-white/90"
                              aria-hidden="true"
                            >
                              <Check className="w-2.5 h-2.5" />
                              Active
                            </span>
                          )}
                        </button>
                      </td>
                    );
                  })}

                  <td className="p-1.5 sm:p-2 text-center align-middle bg-emerald-50/20">
                    <span
                      className="inline-flex items-center justify-center text-sm font-medium text-slate-300 select-none"
                      aria-label="Not applicable"
                    >
                      —
                    </span>
                  </td>
                </tr>
              );
            })}

            {/* Completed Deals Row (Deal Done at 100%) */}
            <tr data-testid="matrix-row-completed" className="transition-colors">
              <th
                scope="row"
                className={`sticky left-0 z-10 py-3 pl-4 pr-4 border-r border-edge-subtle shadow-[4px_0_8px_-4px_rgba(15,23,42,0.06)] ${COMPLETED_THEME.stickyBgCls} ${COMPLETED_THEME.rowHeaderCls}`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${COMPLETED_THEME.badgeIconBgCls}`}
                  >
                    <CategoryIcon category="COMPLETED" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold leading-tight flex items-center gap-1.5">
                      <span aria-hidden="true">{COMPLETED_THEME.emoji}</span>
                      <span>{COMPLETED_THEME.label}</span>
                    </div>
                    <div className="text-[11px] font-medium text-content-muted truncate mt-0.5">
                      Deal Done at 100%
                    </div>
                  </div>
                </div>
              </th>
              {QUALIFICATION_PERCENTAGES.map((pct) => (
                <td key={`completed-na-${pct}`} className="p-1.5 sm:p-2 text-center align-middle">
                  <span
                    className="inline-flex items-center justify-center text-sm font-medium text-slate-300 select-none"
                    aria-label="Not applicable"
                  >
                    —
                  </span>
                </td>
              ))}
              <td className="p-1.5 sm:p-2 text-center align-middle bg-emerald-50/40">
                {(() => {
                  const isSelected = selectedCell?.category === 'COMPLETED';
                  const count = totalByCategory.COMPLETED;
                  return (
                    <button
                      type="button"
                      onClick={() => handleToggleSelection('COMPLETED')}
                      aria-pressed={isSelected}
                      aria-label={`Completed Deals at 100% qualification (Deal Done): ${count} leads`}
                      title={`Click to view ${count} Completed Deals (Deal Done)`}
                      data-testid="matrix-cell-completed-100"
                      data-selected={isSelected ? 'true' : 'false'}
                      className={`relative w-full min-h-[48px] px-2 py-2 rounded-xl border flex flex-col items-center justify-center transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                        isSelected
                          ? COMPLETED_THEME.cellSelectedCls
                          : `${COMPLETED_THEME.cellIdleCls} ${COMPLETED_THEME.cellHoverCls}`
                      }`}
                    >
                      <span className="text-base sm:text-lg font-extrabold tabular-nums leading-none">
                        {count}
                      </span>
                      {isSelected && (
                        <span
                          className="mt-1 inline-flex items-center gap-0.5 text-[9px] font-bold uppercase tracking-wider text-white/90"
                          aria-hidden="true"
                        >
                          <Check className="w-2.5 h-2.5" />
                          Active
                        </span>
                      )}
                    </button>
                  );
                })()}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      )}

      {/* Compact Mobile Matrix Cards (< 640px) */}
      {!hideZeroPlaceholderGrid && (
      <div className="sm:hidden p-3 space-y-3 bg-slate-50/50" data-testid="qualification-matrix-mobile">
        {GRID_CATEGORY_CONFIG.map((theme) => {
          const total = totalByCategory[theme.key];
          const primarySet = PRIMARY_PERCENTAGES_BY_CATEGORY[theme.key];
          const isMobileTotalSelected =
            selectedCell?.category === theme.key && selectedCell?.percentage === undefined;
          return (
            <div
              key={theme.key}
              className={`rounded-xl border border-edge bg-white overflow-hidden shadow-sm ${theme.rowHeaderCls}`}
            >
              <div
                className={`px-3.5 py-2.5 flex items-center justify-between border-b border-edge-subtle ${theme.stickyBgCls}`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span aria-hidden="true">{theme.emoji}</span>
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold leading-tight">{theme.label}</div>
                    <div className="text-[11px] font-medium text-content-muted truncate">{theme.subtitle}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleSelection(theme.key)}
                  aria-pressed={isMobileTotalSelected}
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-extrabold tabular-nums shrink-0 cursor-pointer transition-transform ${
                    theme.summaryCountCls
                  } ${isMobileTotalSelected ? 'ring-2 ring-offset-1 ring-slate-400' : ''}`}
                >
                  Total: {total}
                </button>
              </div>

              <div className="p-2.5 grid grid-cols-3 gap-2">
                {QUALIFICATION_PERCENTAGES.filter((pct) => primarySet.has(pct)).map((pct) => {
                  const count = byCell[theme.key][pct] ?? 0;
                  const isSelected =
                    selectedCell?.category === theme.key && selectedCell?.percentage === pct;

                  return (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => handleToggleSelection(theme.key, pct)}
                      aria-pressed={isSelected}
                      aria-label={`${theme.label} ${pct}%: ${count} leads`}
                      data-testid={`matrix-mobile-cell-${theme.key.toLowerCase()}-${pct}`}
                      className={`min-h-[40px] w-full min-w-0 py-2 px-1.5 rounded-lg border flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                        isSelected
                          ? theme.cellSelectedCls
                          : `${theme.cellIdleCls} ${theme.cellHoverCls}`
                      }`}
                    >
                      <span
                        className={`text-[10px] font-bold tabular-nums ${
                          isSelected ? 'text-white/90' : 'text-content-muted'
                        }`}
                      >
                        {pct}%
                      </span>
                      <span className="text-base font-extrabold tabular-nums leading-tight">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

        {/* Mobile Completed Deals Card (Deal Done at 100%) */}
        <div
          className={`rounded-xl border border-edge bg-white overflow-hidden shadow-sm ${COMPLETED_THEME.rowHeaderCls}`}
        >
          <div
            className={`px-3.5 py-2.5 flex items-center justify-between border-b border-edge-subtle ${COMPLETED_THEME.stickyBgCls}`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span aria-hidden="true">{COMPLETED_THEME.emoji}</span>
              <div className="min-w-0">
                <div className="text-sm font-extrabold leading-tight">{COMPLETED_THEME.label}</div>
                <div className="text-[11px] font-medium text-content-muted truncate">
                  Deal Done at 100%
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleToggleSelection('COMPLETED')}
              aria-pressed={selectedCell?.category === 'COMPLETED'}
              data-testid="matrix-mobile-cell-completed-100"
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-extrabold tabular-nums shrink-0 cursor-pointer transition-transform ${
                COMPLETED_THEME.summaryCountCls
              } ${selectedCell?.category === 'COMPLETED' ? 'ring-2 ring-offset-1 ring-emerald-400' : ''}`}
            >
              {totalByCategory.COMPLETED}
            </button>
          </div>
        </div>
      </div>
      )}

      {/* Filtered Matching Leads Panel Shown On Cell or Summary Total Click */}
      {selectedCell && activeTheme && (
        <div
          className="border-t border-edge bg-white"
          data-testid="qualification-matrix-filtered-panel"
        >
          <div className="px-4 py-3 sm:px-6 bg-slate-50/85 border-b border-edge flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                data-testid="matrix-filtered-badge"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold border ${activeTheme.filterBannerBadgeCls}`}
              >
                <span aria-hidden="true">{activeTheme.emoji}</span>
                <span>{activeTheme.label}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {selectedCell.category === 'COMPLETED'
                    ? '100%'
                    : typeof selectedCell.percentage === 'number'
                    ? `${selectedCell.percentage}%`
                    : 'All Levels'}
                </span>
              </span>

              <span
                data-testid="matrix-filtered-count"
                className="text-xs font-bold text-content-primary"
              >
                {isLoadingLeads
                  ? 'Loading matching leads...'
                  : `${displayedMatchCount} matching lead${displayedMatchCount === 1 ? '' : 's'}`}
              </span>

              <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-white border border-edge text-content-muted">
                {selectedFilterMilestoneLabel}
              </span>
            </div>

            <button
              type="button"
              onClick={clearSelection}
              data-testid="matrix-clear-selection-btn"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-content-secondary bg-white border border-edge hover:bg-slate-100 hover:text-content-primary transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Close</span>
            </button>
          </div>

          {cellError ? (
            <div className="py-6 px-4 text-center space-y-2" role="alert">
              <p className="text-xs font-medium text-red-700">{cellError}</p>
              <button
                type="button"
                onClick={() => void fetchFilteredLeads(selectedCell, listPage)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Retry</span>
              </button>
            </div>
          ) : isLoadingLeads ? (
            <div className="py-8 px-4 text-center text-xs text-content-muted flex items-center justify-center gap-2">
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-brand-primary" />
              <span>
                Fetching matching {activeTheme.label}
                {typeof selectedCell.percentage === 'number'
                  ? ` at ${selectedCell.percentage}%`
                  : ''}
                ...
              </span>
            </div>
          ) : filteredLeads.length === 0 ? (
            <div className="py-8 px-4 text-center text-xs text-content-muted">
              No leads currently match {activeTheme.label}
              {typeof selectedCell.percentage === 'number'
                ? ` at ${selectedCell.percentage}%`
                : selectedCell.category === 'COMPLETED'
                ? ' (100%)'
                : ''}
              .
            </div>
          ) : (
            <>
              <div className="max-h-[360px] overflow-y-auto custom-scrollbar divide-y divide-edge-subtle">
                {filteredLeads.map((lead) => {
                  const leadTheme = THEME_BY_CATEGORY[lead.category] || activeTheme;
                  return (
                  <div
                    key={lead.id}
                    data-testid={`matrix-filtered-lead-${lead.id}`}
                    className="px-4 py-3 sm:px-6 flex flex-col md:flex-row md:items-center justify-between gap-2.5 hover:bg-surface-table-hover transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-full border flex items-center justify-center text-xs font-extrabold shrink-0 ${leadTheme.avatarCls}`}
                      >
                        {lead.initials}
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {onLeadClick ? (
                            <button
                              type="button"
                              onClick={() => onLeadClick(lead.id)}
                              className="text-sm font-bold text-content-primary hover:text-brand-primary hover:underline truncate cursor-pointer text-left"
                            >
                              {lead.name}
                            </button>
                          ) : (
                            <span className="text-sm font-bold text-content-primary truncate">
                              {lead.name}
                            </span>
                          )}
                          <LeadMobileContactActions
                            displayMobile={lead.mobile}
                            rawMobile={lead.rawMobile}
                            leadName={lead.name}
                          />
                          <span
                            data-testid={`matrix-lead-stage-badge-${lead.id}`}
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold leading-tight border whitespace-normal break-words max-w-full ${leadTheme.stageChipCls}`}
                          >
                            {lead.percentage}% · {lead.stageSummary}
                          </span>
                          {lead.budget && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              {lead.budget}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-content-muted">
                          <span className="inline-flex items-center gap-1">
                            <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>
                              <strong className="text-content-secondary">{lead.projectName}</strong> ·{' '}
                              {lead.requirement}
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{formatMatrixLeadHierarchy(lead)}</span>
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap md:flex-col md:items-end justify-between gap-1 text-[11px] shrink-0 pl-12 md:pl-0">
                      <span className="inline-flex items-center gap-1 text-brand-primary font-semibold">
                        <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                        <span>Next: {lead.nextFollowUp}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-content-muted">
                        <Clock className="w-3 h-3 shrink-0" />
                        <span>Updated {lead.lastUpdated}</span>
                      </span>
                    </div>
                  </div>
                  );
                })}
              </div>

              {!hasExplicitLeadsProp && listTotalPages > 1 && (
                <div className="px-4 py-2.5 sm:px-6 border-t border-edge-subtle bg-slate-50/70 flex items-center justify-between text-xs text-content-muted">
                  <span>
                    Page {listPage} of {listTotalPages} ({displayedMatchCount} total)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={listPage <= 1 || isLoadingLeads}
                      onClick={() => setListPage((p) => Math.max(1, p - 1))}
                      className="px-2.5 py-1 rounded-md border border-edge bg-white font-semibold text-content-secondary disabled:opacity-50 cursor-pointer"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={listPage >= listTotalPages || isLoadingLeads}
                      onClick={() => setListPage((p) => Math.min(listTotalPages, p + 1))}
                      className="px-2.5 py-1 rounded-md border border-edge bg-white font-semibold text-content-secondary disabled:opacity-50 cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </Card>
  );
};
