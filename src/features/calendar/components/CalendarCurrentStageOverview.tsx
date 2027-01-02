import React, { useState } from 'react';
import {
  UserPlus,
  PhoneCall,
  Share2,
  Handshake,
  CheckCircle2,
  MapPin,
  Flag,
  Scale,
  Trophy,
  XCircle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  CalendarRejectionReasonSummaryItem,
  CalendarStageMode,
  CalendarStageSummaryItem,
} from '../../../types/calendar.types.js';
import { STAGE_COLORS } from '../calendarUtils.js';

export interface CalendarCurrentStageOverviewProps {
  stages: CalendarStageSummaryItem[];
  rejectionReasons: CalendarRejectionReasonSummaryItem[];
  stageMode: CalendarStageMode;
  activeStage: string;
  activeRejectionReason: string;
  totalUniqueLeads: number;
  onChangeStageMode: (mode: CalendarStageMode) => void;
  onSelectStage: (stageCode: string) => void;
  onSelectRejectionReason: (reasonCode: string) => void;
}

const STAGE_ICONS: Record<string, React.FC<{ className?: string }>> = {
  NEW_LEAD: UserPlus,
  CONNECTED: PhoneCall,
  DETAILS_SHARED: Share2,
  MEETING_PLAN: Handshake,
  MEETING_DONE: CheckCircle2,
  SITE_VISIT_PLAN: MapPin,
  SITE_VISIT_COMPLETED: Flag,
  NEGOTIATION: Scale,
  DEAL_DONE: Trophy,
  REJECTED: XCircle,
};

export const CalendarCurrentStageOverview: React.FC<CalendarCurrentStageOverviewProps> = ({
  stages,
  rejectionReasons,
  stageMode,
  activeStage,
  activeRejectionReason,
  totalUniqueLeads,
  onChangeStageMode,
  onSelectStage,
  onSelectRejectionReason,
}) => {
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);

  return (
    <section
      className="bg-white border border-[#E2E8F0] rounded-xl shadow-xs overflow-hidden"
      aria-label="Current Stage Overview"
    >
      {/* Header Row */}
      <div className="px-4 py-2.5 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <h2 className="text-xs sm:text-sm font-bold text-[#0F172A]">
            {stageMode === 'historical' ? 'Historical Stage Overview' : 'Current Stage Overview'}
          </h2>
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200/80 text-[#0F172A] tabular-nums">
            {totalUniqueLeads} unique lead{totalUniqueLeads === 1 ? '' : 's'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Compact Reporting Toggle: Current Stage / Historical Stage */}
          <div
            className="inline-flex items-center p-0.5 rounded-lg bg-slate-200/70 border border-[#E2E8F0]"
            role="group"
            aria-label="Stage reporting mode"
          >
            <button
              type="button"
              onClick={() => onChangeStageMode('current')}
              data-testid="calendar-stage-mode-current"
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                stageMode === 'current'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Current Stage
            </button>
            <button
              type="button"
              onClick={() => onChangeStageMode('historical')}
              data-testid="calendar-stage-mode-historical"
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                stageMode === 'historical'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Historical Stage
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsCollapsed((p) => !p)}
            className="p-1.5 rounded-lg hover:bg-slate-200/70 text-[#475569] cursor-pointer"
            aria-label={isCollapsed ? 'Expand stage overview' : 'Collapse stage overview'}
          >
            {isCollapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {!isCollapsed && (
        <div className="p-3 space-y-2.5">
          {/* 5-column, 2-row Desktop Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            {stages.map((st, idx) => {
              const Icon = STAGE_ICONS[st.stageCode] || PhoneCall;
              const style = STAGE_COLORS[st.stageCode] || STAGE_COLORS.CONNECTED;
              const isSelected = activeStage === st.stageCode;

              return (
                <button
                  key={st.stageCode}
                  type="button"
                  data-testid={`calendar-stage-card-${st.stageCode.toLowerCase()}`}
                  onClick={() => onSelectStage(isSelected ? 'ALL' : st.stageCode)}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition-all cursor-pointer ${
                    style.badgeCls
                  } ${isSelected ? style.activeRing : 'hover:brightness-95'}`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="h-6 w-6 rounded-md bg-white/80 inline-flex items-center justify-center shrink-0">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                      <span className="block text-[9px] font-bold opacity-70 tabular-nums leading-none">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="block text-[11px] font-bold truncate leading-tight mt-0.5">
                        {st.label}
                      </span>
                    </div>
                  </div>
                  <span className="text-base font-extrabold tabular-nums shrink-0">
                    {st.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Rejected Sub-reason Drill-down Chips (never double-counted with parent Rejected!) */}
          {activeStage === 'REJECTED' && rejectionReasons.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#E2E8F0]">
              <span className="text-[11px] font-bold text-[#DC2626] mr-1">
                Rejection Reasons:
              </span>
              <button
                type="button"
                onClick={() => onSelectRejectionReason('ALL')}
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer ${
                  !activeRejectionReason || activeRejectionReason === 'ALL'
                    ? 'bg-[#DC2626] text-white border-[#DC2626]'
                    : 'bg-white text-[#475569] border-[#E2E8F0] hover:bg-red-50'
                }`}
              >
                All Rejected
              </button>
              {rejectionReasons.map((r) => (
                <button
                  key={r.code}
                  type="button"
                  onClick={() =>
                    onSelectRejectionReason(activeRejectionReason === r.code ? 'ALL' : r.code)
                  }
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border cursor-pointer ${
                    activeRejectionReason === r.code
                      ? 'bg-[#DC2626] text-white border-[#DC2626]'
                      : 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA] hover:bg-red-100'
                  }`}
                >
                  {r.label} ({r.count})
                </button>
              ))}
            </div>
          )}

          {stageMode === 'historical' && (
            <p className="text-[10px] text-[#475569]">
              Historical Stage reconstructs each lead&apos;s stage strictly from genuine timestamped milestones and activities up to each date. Leads without timestamped stage evidence display &ldquo;Historical stage unavailable&rdquo;.
            </p>
          )}
        </div>
      )}
    </section>
  );
};
