import React from 'react';
import { CalendarDays, CheckCircle2, Clock } from 'lucide-react';
import { Card } from '../../../components/ui/Card.js';
import type {
  FollowUpNineCategoryKey,
  SalesFollowUpNineStageCounts,
} from '../../../types/enquiry.types.js';

export interface FutureStageCardDefinition {
  stageKey: FollowUpNineCategoryKey;
  stageLabel: string;
  field: keyof SalesFollowUpNineStageCounts;
}

export const FUTURE_STAGE_CARD_DEFINITIONS: ReadonlyArray<FutureStageCardDefinition> = [
  { stageKey: 'NO_ANSWER', stageLabel: 'No Answer', field: 'noAnswer' },
  { stageKey: 'CALL_BACK_REQUESTED', stageLabel: 'Call Back', field: 'callBackRequested' },
  { stageKey: 'CONNECTED', stageLabel: 'Connected', field: 'connected' },
  { stageKey: 'DETAILS_SHARED', stageLabel: 'Details Shared', field: 'detailsShared' },
  { stageKey: 'MEETING_SCHEDULED', stageLabel: 'Meeting Planned', field: 'meetingPlanned' },
  { stageKey: 'MEETING_DONE', stageLabel: 'Meeting Done', field: 'meetingDone' },
  { stageKey: 'SITE_VISIT_PLANNED', stageLabel: 'Site Visit Planned', field: 'siteVisitPlanned' },
  { stageKey: 'SITE_VISIT_COMPLETED', stageLabel: 'Site Visit Done', field: 'siteVisitDone' },
  { stageKey: 'NEGOTIATION', stageLabel: 'Negotiation', field: 'negotiation' },
];

export interface FutureFollowUpCellSelection {
  stageKey: FollowUpNineCategoryKey;
  stageLabel: string;
  activityLabel: string;
  count: number;
}

export interface FutureFollowUpMatrixTableProps {
  counts?: SalesFollowUpNineStageCounts;
  totalFutureCount: number;
  businessTimezone?: string;
  isLoading?: boolean;
  selectedCell?: FutureFollowUpCellSelection | null;
  onCellClick: (selection: FutureFollowUpCellSelection) => void;
}

export const FutureFollowUpMatrixTable: React.FC<FutureFollowUpMatrixTableProps> = ({
  counts,
  totalFutureCount,
  businessTimezone = 'Asia/Kolkata',
  isLoading = false,
  selectedCell,
  onCellClick,
}) => {
  return (
    <Card noPadding className="bg-white border-l-4 border-l-emerald-600 mb-6">
      {/* Header matching Dashboard Future Leads design */}
      <div className="p-4 sm:p-5 sm:px-6 border-b border-edge flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="p-1.5 rounded-md shrink-0 bg-emerald-50 text-emerald-700">
            <CalendarDays className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold text-content-primary">
                Future Leads
              </h2>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border bg-emerald-50 text-emerald-700 border-emerald-200">
                Future Follow-ups
              </span>
              <span
                data-testid="future-matrix-total-badge"
                className={`inline-flex items-center justify-center min-w-[1.75rem] px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${
                  totalFutureCount > 0
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                    : 'bg-slate-50 text-content-muted border-edge'
                }`}
              >
                {totalFutureCount}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-content-secondary border border-edge">
                <Clock className="h-3 w-3" />
                <span>{businessTimezone}</span>
              </span>
            </div>
            <p className="text-xs text-content-muted mt-1">
              Upcoming follow-ups scheduled for tomorrow onwards. Click any stage count to view matching leads.
            </p>
          </div>
        </div>
      </div>

      {/* 9-Stage Compact Horizontal Cards Strip */}
      <div
        role="region"
        aria-label="Future Leads Stage Summary"
        data-testid="future-followup-nine-cards"
        className={`p-3 sm:p-4 border-b border-edge-subtle bg-surface-subtle/25 transition-opacity ${
          isLoading ? 'opacity-65' : 'opacity-100'
        }`}
      >
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-9 gap-2.5">
          {FUTURE_STAGE_CARD_DEFINITIONS.map((def, idx) => {
            const numericCount = counts?.[def.field] ?? 0;
            const isLastMobileFull = idx === FUTURE_STAGE_CARD_DEFINITIONS.length - 1;
            const isSelected = selectedCell?.stageKey === def.stageKey;

            return (
              <div
                key={def.stageKey}
                data-testid={`future-stage-card-${def.stageKey.toLowerCase()}`}
                className={`rounded-xl border border-edge-subtle bg-white px-2.5 py-3 flex flex-col items-center justify-between text-center gap-2 min-w-0 ${
                  isLastMobileFull ? 'col-span-2 sm:col-span-1' : ''
                }`}
              >
                <span className="text-[11px] font-bold text-content-muted uppercase tracking-wider leading-tight min-h-[2rem] flex items-center justify-center break-words">
                  {def.stageLabel}
                </span>
                <button
                  type="button"
                  data-testid={`future-matrix-cell-${def.stageKey.toLowerCase()}`}
                  onClick={() =>
                    onCellClick({
                      stageKey: def.stageKey,
                      stageLabel: def.stageLabel,
                      activityLabel: def.stageLabel,
                      count: numericCount,
                    })
                  }
                  title={`View future follow-ups in ${def.stageLabel} (${numericCount})`}
                  aria-label={`View ${numericCount} future follow-up leads for ${def.stageLabel}`}
                  className={`inline-flex items-center justify-center min-w-[3rem] min-h-[40px] sm:min-h-[34px] px-3 py-1.5 rounded-lg text-sm font-extrabold border transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-emerald-500/30 ${
                    isSelected
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : numericCount > 0
                      ? 'bg-emerald-50/80 text-emerald-700 border-emerald-200 hover:bg-emerald-100 hover:border-emerald-300 shadow-2xs'
                      : 'bg-slate-50 text-content-muted border-edge hover:bg-slate-100 hover:border-slate-300 hover:text-content-primary'
                  }`}
                >
                  {numericCount}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Empty State below stage strip when zero future leads */}
      {totalFutureCount === 0 && !isLoading && (
        <div className="py-5 px-6 text-center bg-white" data-testid="future-empty-state">
          <CheckCircle2 className="h-6 w-6 text-emerald-500 mx-auto mb-1.5 opacity-85" />
          <div className="text-sm font-bold text-content-primary">
            No Future Follow-ups Scheduled
          </div>
          <p className="text-xs text-content-muted mt-0.5">
            Schedule a next follow-up after speaking with a customer.
          </p>
        </div>
      )}
    </Card>
  );
};
