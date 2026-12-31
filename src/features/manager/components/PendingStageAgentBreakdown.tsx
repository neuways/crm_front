import React from 'react';
import { Clock, Users, ChevronRight, Layers } from 'lucide-react';
import { Card } from '../../../components/ui/Card.js';
import { StatusBadge } from '../../../components/ui/StatusBadge.js';
import {
  ManagerPendingAgentBreakdownItem,
  ManagerPendingStageGroup,
  ManagerPendingStageKey,
} from '../../../types/enquiry.types.js';

export interface PendingStageFilterSelection {
  stageKey: ManagerPendingStageKey;
  stageLabel: string;
  agentId?: string;
  agentName?: string;
}

export interface PendingStageAgentBreakdownProps {
  totalOverdueCount: number;
  stages: ManagerPendingStageGroup[];
  agentBreakdown: ManagerPendingAgentBreakdownItem[];
  isLoading?: boolean;
  subtitle?: string;
  emptyMessage?: string;
  onSelectFilter: (filter: PendingStageFilterSelection) => void;
}

const STAGE_BADGE_COLORS: Record<ManagerPendingStageKey, string> = {
  CONNECTED: 'bg-blue-50 text-blue-800 border-blue-200',
  DETAILS_SHARED: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  MEETING_SCHEDULED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  MEETING_DONE: 'bg-teal-50 text-teal-800 border-teal-200',
  SITE_VISIT_PLANNED: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  SITE_VISIT_COMPLETED: 'bg-purple-50 text-purple-800 border-purple-200',
  NEGOTIATION: 'bg-orange-50 text-orange-800 border-orange-200',
};

export const ALL_ACTIVE_CURRENT_STAGES: Pick<
  ManagerPendingStageGroup,
  'stageKey' | 'stageLabel' | 'stageCategory'
>[] = [
  { stageKey: 'CONNECTED', stageLabel: 'Connected & Discussed', stageCategory: 'CONNECTED' },
  { stageKey: 'DETAILS_SHARED', stageLabel: 'Details Shared', stageCategory: 'DETAILS' },
  { stageKey: 'MEETING_SCHEDULED', stageLabel: 'Meeting Planned', stageCategory: 'MEETING' },
  { stageKey: 'MEETING_DONE', stageLabel: 'Meeting Done', stageCategory: 'MEETING' },
  { stageKey: 'SITE_VISIT_PLANNED', stageLabel: 'Site Visit Planned', stageCategory: 'SITE_VISIT' },
  { stageKey: 'SITE_VISIT_COMPLETED', stageLabel: 'Site Visit Done', stageCategory: 'SITE_VISIT' },
  { stageKey: 'NEGOTIATION', stageLabel: 'Negotiation', stageCategory: 'SITE_VISIT' },
];

export const PendingStageAgentBreakdown: React.FC<PendingStageAgentBreakdownProps> = ({
  totalOverdueCount,
  stages,
  agentBreakdown,
  isLoading = false,
  subtitle = 'Overdue leads grouped by current sales stage and assigned employee.',
  emptyMessage = 'No overdue pending follow-ups found for your team.',
  onSelectFilter,
}) => {
  const hasStageApiMismatch = !isLoading && totalOverdueCount > 0 && stages.length === 0;
  const displayStages: Array<ManagerPendingStageGroup & { isMissing?: boolean }> =
    ALL_ACTIVE_CURRENT_STAGES.map((stage) => {
      const existingStage = stages.find((item) => item.stageKey === stage.stageKey);
      if (existingStage) return existingStage;
      return { ...stage, totalPending: 0, agents: [], isMissing: hasStageApiMismatch };
    });

  return (
    <Card noPadding className="overflow-hidden" data-testid="pending-stage-agent-breakdown">
      {/* Section Header */}
      <div className="p-4 sm:p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-edge bg-surface-subtle/20">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="p-1.5 bg-red-50 text-status-danger rounded-md shrink-0">
              <Clock className="h-4 w-4" />
            </div>
            <h2 className="text-base sm:text-lg font-bold text-content-primary">
              Pending Follow-ups — Current Stage Breakdown
            </h2>
            <StatusBadge
              label={
                totalOverdueCount > 0
                  ? `${totalOverdueCount} Overdue Lead${totalOverdueCount === 1 ? '' : 's'}`
                  : 'Zero Backlog'
              }
              variant={totalOverdueCount > 0 ? 'danger' : 'success'}
              showDot
            />
          </div>
          <p className="text-xs text-content-muted mt-1 pl-0 sm:pl-8">
            {subtitle}
          </p>
        </div>
      </div>

      {/* Exact 7 Current Stage Cards — 4+3 Desktop Grid */}
      <div className="p-4 sm:px-6 border-b border-edge bg-slate-50/50">
        <div className="text-[11px] font-bold uppercase tracking-wider text-content-muted mb-2.5 flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5 text-brand-primary" />
          Pending Follow-up Summary Across 7 Current Stages (Click a count to view leads)
        </div>
        {hasStageApiMismatch && (
          <div className="mb-2.5 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 font-medium">
            Stage-wise breakdown data is unavailable from the server response. Please refresh.
          </div>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {displayStages.map((stage) => (
            <button
              key={stage.stageKey}
              type="button"
              disabled={isLoading || stage.isMissing || stage.totalPending === 0}
              onClick={() =>
                onSelectFilter({
                  stageKey: stage.stageKey,
                  stageLabel: stage.stageLabel,
                })
              }
              data-testid={`pending-stage-summary-${stage.stageKey}`}
              className={`p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between gap-2 min-w-0 min-h-[76px] ${
                stage.isMissing
                  ? 'bg-amber-50/60 text-amber-800 border-amber-200 cursor-default'
                  : stage.totalPending > 0
                    ? `${STAGE_BADGE_COLORS[stage.stageKey]} hover:shadow-xs cursor-pointer`
                    : 'bg-white text-content-muted border-edge opacity-70 cursor-default'
              }`}
            >
              <span className="text-xs font-bold leading-snug">{stage.stageLabel}</span>
              <div className="flex items-center justify-between">
                <span className="text-2xl font-extrabold tabular-nums">
                  {stage.isMissing ? '—' : stage.totalPending}
                </span>
                {!stage.isMissing && stage.totalPending > 0 && (
                  <ChevronRight className="w-4 h-4 opacity-75 shrink-0" />
                )}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Stage-wise Sales Agent Breakdown Table */}
      <div className="overflow-x-auto custom-scrollbar">
        <table className="w-full text-left border-collapse text-xs sm:text-sm">
          <thead>
            <tr className="bg-surface-table-header border-b border-edge text-[11px] font-bold text-content-muted uppercase tracking-wider">
              <th scope="col" className="py-3 pl-6 pr-3 min-w-[180px]">
                Current Stage
              </th>
              <th scope="col" className="py-3 px-4 min-w-[180px]">
                Sales Agent
              </th>
              <th scope="col" className="py-3 pl-4 pr-6 text-right min-w-[160px]">
                Pending Leads
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-edge-subtle">
            {isLoading && agentBreakdown.length === 0 ? (
              <tr>
                <td colSpan={3} className="py-8 text-center text-xs text-content-muted">
                  Loading pending stage-wise workload...
                </td>
              </tr>
            ) : agentBreakdown.length === 0 ? (
              <tr>
                <td colSpan={3} className="py-8 text-center text-xs text-content-muted">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              agentBreakdown.map((row) => (
                <tr
                  key={`${row.stageKey}-${row.agentId}`}
                  data-testid={`stage-agent-row-${row.stageKey}-${row.agentId}`}
                  className="hover:bg-surface-table-hover transition-colors"
                >
                  <td className="py-3 pl-6 pr-3">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${STAGE_BADGE_COLORS[row.stageKey]}`}
                    >
                      {row.stageLabel}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-semibold text-content-primary">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-content-muted shrink-0" />
                      {row.agentName}
                    </span>
                  </td>
                  <td className="py-3 pl-4 pr-6 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        onSelectFilter({
                          stageKey: row.stageKey,
                          stageLabel: row.stageLabel,
                          agentId: row.agentId,
                          agentName: row.agentName,
                        })
                      }
                      data-testid={`stage-agent-count-btn-${row.stageKey}-${row.agentId}`}
                      className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[30px] px-3 py-1 rounded-full text-xs font-extrabold bg-blue-50 text-brand-primary border border-blue-200 hover:bg-brand-primary hover:text-white transition-colors cursor-pointer"
                      title={`View ${row.pendingCount} pending lead${row.pendingCount === 1 ? '' : 's'} for ${row.agentName} in ${row.stageLabel}`}
                    >
                      <span>{row.pendingCount}</span>
                      <span className="font-semibold">
                        Lead{row.pendingCount === 1 ? '' : 's'}
                      </span>
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
};
