import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  Check,
  Clock,
  Flame,
  Layers,
  RefreshCw,
  Star,
  User,
  X,
} from 'lucide-react';
import { Card } from '../../../components/ui/Card.js';
import { LeadMobileContactActions } from '../../../components/ui/LeadMobileContactActions.js';
import { enquiryService } from '../../../services/enquiry.service.js';
import type { LeadQualificationOverviewData } from '../../../types/enquiry.types.js';
import {
  extractCountsFromOverview,
  filterQualificationMatrixLeads,
  getQualificationMatrixCounts,
  mapOverviewProspectToMatrixLead,
  QUALIFICATION_PERCENTAGES,
  QualificationMatrixCategory,
  QualificationMatrixLeadItem,
  QualificationPercentageValue,
  STAGE_MILESTONE_BY_PERCENTAGE,
} from '../utils/qualificationMatrix.js';

export interface SelectedQualificationCell {
  category: QualificationMatrixCategory;
  percentage: QualificationPercentageValue;
}

export interface LeadQualificationMatrixProps {
  /** Role-scoped live overview payload returned by GET /enquiries/qualification/journey-overview */
  overview?: LeadQualificationOverviewData | null;
  /** Optional explicit real-shape items (used primarily for deterministic unit tests; never defaults to mock data) */
  leads?: readonly QualificationMatrixLeadItem[];
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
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
  summaryCountCls: string;
  cellIdleCls: string;
  cellHoverCls: string;
  cellSelectedCls: string;
  headerActiveTextCls: string;
  avatarCls: string;
  filterBannerBadgeCls: string;
  stageChipCls: string;
}

const CATEGORY_CONFIG: readonly CategoryTheme[] = [
  {
    key: 'HOT',
    label: 'Hot Leads',
    emoji: '🔥',
    subtitle: 'High intent · Immediate priority',
    totalLabel: 'Total Hot Leads',
    rowHeaderCls: 'border-l-4 border-l-orange-500 text-red-950',
    stickyBgCls: 'bg-[#fff7f5]',
    badgeIconBgCls: 'bg-gradient-to-br from-red-100 to-orange-100 text-orange-600 border-orange-200',
    summaryPillCls:
      'bg-gradient-to-r from-red-50 via-orange-50 to-amber-50/70 border-orange-200/90 text-red-950',
    summaryCountCls: 'bg-gradient-to-br from-red-600 to-orange-500 text-white shadow-sm',
    cellIdleCls:
      'bg-gradient-to-b from-red-50/85 to-orange-50/75 border-orange-200/80 text-red-900',
    cellHoverCls:
      'hover:from-red-100 hover:to-orange-100 hover:border-orange-400 hover:text-red-950 hover:shadow-sm hover:-translate-y-0.5',
    cellSelectedCls:
      'bg-gradient-to-br from-red-600 via-red-500 to-orange-500 border-red-600 text-white shadow-md ring-2 ring-orange-300 ring-offset-1',
    headerActiveTextCls: 'text-red-700 bg-orange-50/90 border-orange-200',
    avatarCls: 'bg-gradient-to-br from-red-100 to-orange-100 text-red-800 border-orange-200',
    filterBannerBadgeCls:
      'bg-gradient-to-r from-red-50 to-orange-50 text-red-800 border-orange-200',
    stageChipCls: 'bg-orange-50 text-orange-800 border-orange-200',
  },
  {
    key: 'POSS',
    label: 'Poss Leads',
    emoji: '⭐',
    subtitle: 'Active nurture · Strong pipeline',
    totalLabel: 'Total Poss Leads',
    rowHeaderCls: 'border-l-4 border-l-indigo-500 text-indigo-950',
    stickyBgCls: 'bg-[#f6f7ff]',
    badgeIconBgCls: 'bg-gradient-to-br from-blue-100 to-purple-100 text-indigo-600 border-indigo-200',
    summaryPillCls:
      'bg-gradient-to-r from-blue-50 via-indigo-50 to-purple-50/80 border-indigo-200/90 text-indigo-950',
    summaryCountCls: 'bg-gradient-to-br from-blue-600 to-purple-600 text-white shadow-sm',
    cellIdleCls:
      'bg-gradient-to-b from-blue-50/80 to-purple-50/70 border-indigo-200/80 text-indigo-950',
    cellHoverCls:
      'hover:from-blue-100 hover:to-purple-100 hover:border-indigo-400 hover:text-indigo-950 hover:shadow-sm hover:-translate-y-0.5',
    cellSelectedCls:
      'bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 border-indigo-600 text-white shadow-md ring-2 ring-indigo-300 ring-offset-1',
    headerActiveTextCls: 'text-indigo-700 bg-indigo-50/90 border-indigo-200',
    avatarCls: 'bg-gradient-to-br from-blue-100 to-purple-100 text-indigo-800 border-indigo-200',
    filterBannerBadgeCls:
      'bg-gradient-to-r from-blue-50 to-purple-50 text-indigo-800 border-indigo-200',
    stageChipCls: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
] as const;

const THEME_BY_CATEGORY: Record<QualificationMatrixCategory, CategoryTheme> = {
  HOT: CATEGORY_CONFIG[0],
  POSS: CATEGORY_CONFIG[1],
};

export const LeadQualificationMatrix: React.FC<LeadQualificationMatrixProps> = ({
  overview,
  leads,
  isLoading = false,
  error = null,
  onRetry,
  defaultSelectedCell = null,
  className = '',
}) => {
  const [selectedCell, setSelectedCell] = useState<SelectedQualificationCell | null>(
    defaultSelectedCell
  );
  const [fetchedLeads, setFetchedLeads] = useState<QualificationMatrixLeadItem[]>([]);
  const [cellTotalCount, setCellTotalCount] = useState<number | null>(null);
  const [isLoadingLeads, setIsLoadingLeads] = useState(false);
  const [cellError, setCellError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  const hasExplicitLeadsProp = Array.isArray(leads);

  const { byCell, totalHot, totalPoss } = useMemo(() => {
    if (hasExplicitLeadsProp) {
      return getQualificationMatrixCounts(leads);
    }
    return extractCountsFromOverview(overview);
  }, [hasExplicitLeadsProp, leads, overview]);

  const fetchCellLeads = useCallback(
    async (category: QualificationMatrixCategory, percentage: QualificationPercentageValue) => {
      if (hasExplicitLeadsProp) return;
      const reqId = ++requestIdRef.current;
      setIsLoadingLeads(true);
      setCellError(null);
      try {
        const res = await enquiryService.getLeadQualificationOverview({
          priority: category === 'HOT' ? 'HOT' : 'POSSIBLE',
          matrixProgress: percentage,
          limit: 100,
        });
        if (requestIdRef.current !== reqId) return;
        if (!res.success || !res.data) {
          setFetchedLeads([]);
          setCellTotalCount(null);
          setCellError(res.message || 'Unable to load leads for this qualification cell.');
          return;
        }
        const mapped = (res.data.prospects || []).map(mapOverviewProspectToMatrixLead);
        setFetchedLeads(mapped);
        setCellTotalCount(
          typeof res.data.pagination?.total === 'number'
            ? res.data.pagination.total
            : mapped.length
        );
      } catch (err: unknown) {
        if (requestIdRef.current !== reqId) return;
        const msg = err instanceof Error ? err.message : 'Unable to load leads for this qualification cell.';
        setFetchedLeads([]);
        setCellTotalCount(null);
        setCellError(msg);
      } finally {
        if (requestIdRef.current === reqId) {
          setIsLoadingLeads(false);
        }
      }
    },
    [hasExplicitLeadsProp]
  );

  useEffect(() => {
    if (!selectedCell || hasExplicitLeadsProp) return;
    void fetchCellLeads(selectedCell.category, selectedCell.percentage);
  }, [selectedCell, hasExplicitLeadsProp, overview?.evaluatedAt, fetchCellLeads]);

  const filteredLeads = useMemo(() => {
    if (!selectedCell) return [];
    if (hasExplicitLeadsProp) {
      return filterQualificationMatrixLeads(leads, selectedCell.category, selectedCell.percentage);
    }
    return fetchedLeads;
  }, [hasExplicitLeadsProp, leads, selectedCell, fetchedLeads]);

  const displayedMatchCount =
    !hasExplicitLeadsProp && cellTotalCount !== null ? cellTotalCount : filteredLeads.length;

  const activeTheme = selectedCell ? THEME_BY_CATEGORY[selectedCell.category] : null;

  const handleToggleCell = (
    category: QualificationMatrixCategory,
    percentage: QualificationPercentageValue
  ) => {
    setSelectedCell((prev) => {
      if (prev && prev.category === category && prev.percentage === percentage) {
        requestIdRef.current += 1;
        setFetchedLeads([]);
        setCellTotalCount(null);
        setCellError(null);
        return null;
      }
      if (!hasExplicitLeadsProp) {
        setFetchedLeads([]);
        setCellTotalCount(null);
        setCellError(null);
      }
      return { category, percentage };
    });
  };

  return (
    <Card
      noPadding
      className={`mb-6 overflow-hidden ${className}`}
      data-testid="lead-qualification-matrix-card"
    >
      {/* Compact Header & Summary Strip */}
      <div className="px-4 py-4 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 border-b border-edge bg-white">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-gradient-to-br from-orange-50 via-white to-indigo-50 border border-edge shrink-0">
              <Layers className="w-4 h-4 text-brand-primary" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-content-primary tracking-tight">
                Lead Qualification Matrix
              </h2>
              <p className="text-xs text-content-muted mt-0.5">
                Click any qualification cell to inspect matching leads by readiness percentage.
              </p>
            </div>
          </div>
        </div>

        {/* Compact Total Hot Leads & Total Poss Leads Summary */}
        <div
          className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 w-full lg:w-auto shrink-0"
          data-testid="qualification-matrix-summary"
        >
          {CATEGORY_CONFIG.map((theme) => {
            const total = theme.key === 'HOT' ? totalHot : totalPoss;
            return (
              <div
                key={theme.key}
                data-testid={`matrix-summary-${theme.key.toLowerCase()}`}
                className={`min-w-0 min-h-[40px] flex sm:inline-flex items-center justify-between sm:justify-start gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl border ${theme.summaryPillCls}`}
              >
                <span className="text-[11px] sm:text-xs font-semibold flex items-center gap-1 sm:gap-1.5 min-w-0">
                  <span aria-hidden="true" className="shrink-0">{theme.emoji}</span>
                  <span className="truncate">{theme.totalLabel}</span>
                </span>
                <span
                  className={`inline-flex items-center justify-center min-w-[1.75rem] sm:min-w-[2rem] h-6 px-1.5 sm:px-2 rounded-lg text-xs font-extrabold tabular-nums shrink-0 ${theme.summaryCountCls}`}
                >
                  {isLoading && !overview && !hasExplicitLeadsProp ? '—' : total}
                </span>
              </div>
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

      {/* Desktop & Tablet Horizontal Matrix Table (Percentages Across Top, Hot/Poss Rows) */}
      <div className="hidden sm:block overflow-x-auto custom-scrollbar bg-white">
        <table
          className="w-full border-collapse text-left min-w-[740px]"
          data-testid="qualification-matrix-grid"
        >
          <thead>
            <tr className="bg-slate-50/90 border-b border-edge">
              <th
                scope="col"
                className="sticky left-0 z-10 bg-slate-50 py-3 pl-5 pr-4 text-[11px] font-bold uppercase tracking-wider text-content-muted w-[195px] min-w-[185px] border-r border-edge-subtle shadow-[4px_0_8px_-4px_rgba(15,23,42,0.06)]"
              >
                Lead Type
              </th>
              {QUALIFICATION_PERCENTAGES.map((pct) => {
                const isColumnSelected = selectedCell?.percentage === pct;
                return (
                  <th
                    key={pct}
                    scope="col"
                    data-testid={`matrix-col-header-${pct}`}
                    className="py-2.5 px-1.5 text-center min-w-[68px]"
                  >
                    <span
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
            </tr>
          </thead>

          <tbody className="divide-y divide-edge-subtle">
            {CATEGORY_CONFIG.map((theme) => {
              const Icon = theme.key === 'HOT' ? Flame : Star;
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
                        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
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

                  {/* Clickable Percentage Count Cells */}
                  {QUALIFICATION_PERCENTAGES.map((pct) => {
                    const count = byCell[theme.key][pct] ?? 0;
                    const isSelected =
                      selectedCell?.category === theme.key && selectedCell?.percentage === pct;

                    return (
                      <td key={pct} className="p-1.5 sm:p-2 text-center align-middle">
                        <button
                          type="button"
                          onClick={() => handleToggleCell(theme.key, pct)}
                          aria-pressed={isSelected}
                          aria-label={`${theme.label} at ${pct}% qualification: ${count} leads`}
                          title={`Click to view ${count} ${theme.label} at ${pct}%`}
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
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Compact Mobile Matrix Cards (< 640px) */}
      <div className="sm:hidden p-3 space-y-3 bg-slate-50/50" data-testid="qualification-matrix-mobile">
        {CATEGORY_CONFIG.map((theme) => {
          const total = theme.key === 'HOT' ? totalHot : totalPoss;
          return (
            <div
              key={theme.key}
              className={`rounded-xl border border-edge bg-white overflow-hidden shadow-sm ${theme.rowHeaderCls}`}
            >
              <div
                className={`px-3.5 py-2.5 flex items-center justify-between border-b border-edge-subtle ${theme.stickyBgCls}`}
              >
                <div className="flex items-center gap-2">
                  <span aria-hidden="true">{theme.emoji}</span>
                  <div>
                    <div className="text-sm font-extrabold leading-tight">{theme.label}</div>
                    <div className="text-[11px] font-medium text-content-muted">{theme.subtitle}</div>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-extrabold tabular-nums ${theme.summaryCountCls}`}
                >
                  Total: {total}
                </span>
              </div>

              <div className="p-2.5 grid grid-cols-4 sm:flex sm:flex-wrap gap-2">
                {QUALIFICATION_PERCENTAGES.map((pct) => {
                  const count = byCell[theme.key][pct] ?? 0;
                  const isSelected =
                    selectedCell?.category === theme.key && selectedCell?.percentage === pct;

                  return (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => handleToggleCell(theme.key, pct)}
                      aria-pressed={isSelected}
                      aria-label={`${theme.label} ${pct}%: ${count} leads`}
                      data-testid={`matrix-mobile-cell-${theme.key.toLowerCase()}-${pct}`}
                      className={`min-h-[40px] w-full sm:w-auto sm:flex-1 min-w-0 py-2 px-1.5 rounded-lg border flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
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
      </div>

      {/* Filtered Matching Leads Panel Shown On Cell Click */}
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
                <span>{selectedCell.percentage}%</span>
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
                {STAGE_MILESTONE_BY_PERCENTAGE[selectedCell.percentage]}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                requestIdRef.current += 1;
                setSelectedCell(null);
                setFetchedLeads([]);
                setCellTotalCount(null);
                setCellError(null);
              }}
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
                onClick={() => void fetchCellLeads(selectedCell.category, selectedCell.percentage)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Retry</span>
              </button>
            </div>
          ) : isLoadingLeads ? (
            <div className="py-8 px-4 text-center text-xs text-content-muted flex items-center justify-center gap-2">
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-brand-primary" />
              <span>Fetching matching {activeTheme.label} at {selectedCell.percentage}%...</span>
            </div>
          ) : filteredLeads.length === 0 ? (
            <div className="py-8 px-4 text-center text-xs text-content-muted">
              No leads currently match {activeTheme.label} at {selectedCell.percentage}%.
            </div>
          ) : (
            <div className="max-h-[360px] overflow-y-auto custom-scrollbar divide-y divide-edge-subtle">
              {filteredLeads.map((lead) => (
                <div
                  key={lead.id}
                  data-testid={`matrix-filtered-lead-${lead.id}`}
                  className="px-4 py-3 sm:px-6 flex flex-col md:flex-row md:items-center justify-between gap-2.5 hover:bg-surface-table-hover transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-full border flex items-center justify-center text-xs font-extrabold shrink-0 ${activeTheme.avatarCls}`}
                    >
                      {lead.initials}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-content-primary truncate">
                          {lead.name}
                        </span>
                        <LeadMobileContactActions
                          displayMobile={lead.mobile}
                          rawMobile={lead.rawMobile}
                          leadName={lead.name}
                        />
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border ${activeTheme.stageChipCls}`}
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
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  );
};
