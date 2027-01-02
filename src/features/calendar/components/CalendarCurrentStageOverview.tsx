import React, { useState } from 'react';
import {
  PhoneCall,
  Share2,
  Handshake,
  CheckCircle2,
  MapPin,
  Flag,
  Scale,
  Trophy,
  TrendingDown,
  UserX,
  ChevronDown,
  ChevronUp,
  X,
} from 'lucide-react';
import {
  CalendarStageMode,
  CalendarStageSummaryItem,
  CalendarStatusFilter,
} from '../../../types/calendar.types.js';
import { STAGE_COLORS } from '../calendarUtils.js';

export interface CalendarCurrentStageOverviewProps {
  stages: CalendarStageSummaryItem[];
  stageMode: CalendarStageMode;
  activeStage: string;
  activeStatus: CalendarStatusFilter;
  stageOverviewTotal: number;
  onChangeStageMode: (mode: CalendarStageMode) => void;
  onSelectStage: (stageCode: string) => void;
  onClearStage: () => void;
}

const STAGE_ICONS: Record<string, React.FC<{ className?: string }>> = {
  CONNECTED: PhoneCall,
  DETAILS_SHARED: Share2,
  MEETING_PLAN: Handshake,
  MEETING_DONE: CheckCircle2,
  SITE_VISIT_PLAN: MapPin,
  SITE_VISIT_COMPLETED: Flag,
  NEGOTIATION: Scale,
  DEAL_DONE: Trophy,
  DEAL_LOST: TrendingDown,
  NOT_INTERESTED: UserX,
};

const APPROVED_OVERVIEW_ORDER: ReadonlyArray<{ stageCode: string; label: string; shortLabel: string }> = [
  { stageCode: 'CONNECTED', label: 'Connected & Discussed', shortLabel: 'Connected' },
  { stageCode: 'DETAILS_SHARED', label: 'Details Shared', shortLabel: 'Details Shared' },
  { stageCode: 'MEETING_PLAN', label: 'Meeting Planned', shortLabel: 'Meeting Plan' },
  { stageCode: 'MEETING_DONE', label: 'Meeting Done', shortLabel: 'Meeting Done' },
  { stageCode: 'SITE_VISIT_PLAN', label: 'Site Visit Planned', shortLabel: 'Visit Planned' },
  { stageCode: 'SITE_VISIT_COMPLETED', label: 'Site Visit Done', shortLabel: 'Visit Done' },
  { stageCode: 'NEGOTIATION', label: 'Negotiation', shortLabel: 'Negotiation' },
  { stageCode: 'DEAL_DONE', label: 'Deal Done', shortLabel: 'Deal Done' },
  { stageCode: 'DEAL_LOST', label: 'Deal Lost', shortLabel: 'Deal Lost' },
  { stageCode: 'NOT_INTERESTED', label: 'Not Interested', shortLabel: 'Not Interested' },
];

export const CalendarCurrentStageOverview: React.FC<CalendarCurrentStageOverviewProps> = ({
  stages,
  stageMode,
  activeStage,
  stageOverviewTotal,
  onChangeStageMode,
  onSelectStage,
  onClearStage,
}) => {
  // Collapse by default on mobile/tablet (<lg) so the Calendar month grid appears immediately above the fold
  const [isCollapsed, setIsCollapsed] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth < 1024,
  );

  // Defensively enforce exact 10 approved overview cards in exact order (never render legacy NEW_LEAD or generic REJECTED cards)
  const stageByCode = new Map(stages.map((s) => [s.stageCode, s]));
  const hasLegacyApiResponse =
    stageByCode.has('NEW_LEAD' as any) || stageByCode.has('REJECTED' as any) ||
    !stageByCode.has('DEAL_LOST' as any) || !stageByCode.has('NOT_INTERESTED' as any);
  const normalizedStages = APPROVED_OVERVIEW_ORDER.map((def) => {
    const found = stageByCode.get(def.stageCode as any);
    return {
      stageCode: def.stageCode,
      label: def.label,
      shortLabel: def.shortLabel,
      count: found ? found.count : null,
    };
  });

  const selectedLabel =
    activeStage !== 'ALL'
      ? normalizedStages.find((s) => s.stageCode === activeStage)?.label || activeStage
      : null;

  return (
    <section
      className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden"
      aria-label="Current Stage Overview"
    >
      {/* Compact Header Row */}
      <div className="px-3.5 py-2 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <h2 className="text-xs sm:text-[13px] font-bold text-[#0F172A]">
            {stageMode === 'historical' ? 'Historical Stage Overview' : 'Current Stage Overview'}
          </h2>
          <span
            className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-slate-200/70 text-slate-700 tabular-nums"
            title="Unique leads in the 10 displayed stages for this period (distinct from Total Open Follow-ups and all-time untouched New Leads)"
          >
            {stageOverviewTotal} in stages
          </span>
          {selectedLabel && (
            <button
              type="button"
              onClick={onClearStage}
              data-testid="calendar-stage-clear-btn"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE] hover:bg-blue-100 cursor-pointer"
              title="Clear selected stage filter"
            >
              <span>Filtered: {selectedLabel}</span>
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {/* Compact Reporting Toggle: Current Stage / Historical Stage */}
          <div
            className="inline-flex items-center p-0.5 rounded-lg bg-slate-200/70 border border-[#E2E8F0]"
            role="group"
            aria-label="Stage reporting mode"
          >
            <button
              type="button"
              onClick={() => onChangeStageMode('current')}
              aria-pressed={stageMode === 'current'}
              data-testid="calendar-stage-mode-current"
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                stageMode === 'current'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-slate-600 hover:text-[#0F172A]'
              }`}
            >
              Current Stage
            </button>
            <button
              type="button"
              onClick={() => onChangeStageMode('historical')}
              aria-pressed={stageMode === 'historical'}
              data-testid="calendar-stage-mode-historical"
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                stageMode === 'historical'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-slate-600 hover:text-[#0F172A]'
              }`}
            >
              Historical Stage
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsCollapsed((p) => !p)}
            className="p-1.5 rounded-lg hover:bg-slate-200/70 text-slate-600 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            aria-label={isCollapsed ? 'Expand stage overview' : 'Collapse stage overview'}
            aria-expanded={!isCollapsed}
          >
            {isCollapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {!isCollapsed && (
        <div className="p-2.5 space-y-2">
          {/* Exact 10 cards: 5 columns x 2 rows on desktop (lg+), 2 columns x 5 rows on mobile — ZERO numbering */}
          {hasLegacyApiResponse && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-medium text-amber-800">
              Backend response appears to be from an older server instance — restart the backend server to load live Deal Lost, Not Interested, and preserved summary totals.
            </div>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-5 gap-1.5 sm:gap-2">
            {normalizedStages.map((st) => {
              const Icon = STAGE_ICONS[st.stageCode] || PhoneCall;
              const style = STAGE_COLORS[st.stageCode] || STAGE_COLORS.CONNECTED;
              const isSelected = activeStage === st.stageCode;

              return (
                <button
                  key={st.stageCode}
                  type="button"
                  aria-pressed={isSelected}
                  data-testid={`calendar-stage-card-${st.stageCode.toLowerCase()}`}
                  onClick={() => onSelectStage(isSelected ? 'ALL' : st.stageCode)}
                  title={
                    st.stageCode === 'DEAL_LOST'
                      ? 'Only enquiries classified specifically as Deal Lost (excludes Junk, Booked Other, Booked by Someone, Legacy Rejected)'
                      : st.stageCode === 'NOT_INTERESTED'
                      ? 'Only enquiries classified specifically as Not Interested (excludes Junk, Booked Other, Booked by Someone, Legacy Rejected)'
                      : `Filter calendar and lead list by ${st.label}`
                  }
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition-all cursor-pointer min-h-[46px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                    style.badgeCls
                  } ${isSelected ? style.activeRing : 'hover:brightness-95'}`}
                >
                  <div className="flex items-center gap-1.5 xl:gap-2 min-w-0">
                    <span className="hidden xl:inline-flex h-6 w-6 rounded-md bg-white/80 items-center justify-center shrink-0">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-[11px] xl:text-[11.5px] font-semibold leading-snug break-words">
                      {st.label}
                    </span>
                  </div>
                  <span className="text-sm sm:text-base font-bold tabular-nums shrink-0">
                    {st.count === null ? '—' : st.count}
                  </span>
                </button>
              );
            })}
          </div>

          {stageMode === 'historical' && (
            <p className="text-[10.5px] text-slate-600 px-0.5">
              Historical Stage reconstructs each lead&apos;s stage strictly from genuine timestamped milestones and activities (including prior months) up to each date. Leads without evidence show &ldquo;Historical stage unavailable&rdquo;.
            </p>
          )}
        </div>
      )}
    </section>
  );
};
