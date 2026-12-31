import React from 'react';
import { Layers, ArrowRight } from 'lucide-react';
import { Card } from '../../../components/ui/Card.js';
import type { StageBreakdownMetrics } from '../../../types/team-performance.types.js';

export interface StageBreakdownSectionProps {
  stages: StageBreakdownMetrics;
  activeMetricType?: string;
  onDrilldown: (metricType: string, label: string) => void;
}

export const StageBreakdownSection: React.FC<StageBreakdownSectionProps> = ({
  stages,
  activeMetricType,
  onDrilldown,
}) => {
  const stageRows: Array<{
    label: string;
    count: number;
    metricType: string;
    category: 'Pipeline' | 'Won' | 'Rejected' | 'Closed';
    isRejectionRow?: boolean;
  }> = [
    { label: 'New', count: stages.currentStages.newLead, metricType: 'STAGE_NEW_LEAD', category: 'Pipeline' },
    { label: 'Connected & Discussed', count: stages.currentStages.connected, metricType: 'STAGE_CONNECTED', category: 'Pipeline' },
    { label: 'Details Shared', count: stages.currentStages.detailsShared, metricType: 'STAGE_DETAILS_SHARED', category: 'Pipeline' },
    { label: 'Meeting Planned', count: stages.currentStages.meetingPlan, metricType: 'STAGE_MEETING_PLAN', category: 'Pipeline' },
    { label: 'Site Visit Planned', count: stages.currentStages.siteVisitPlan, metricType: 'STAGE_SITE_VISIT_PLAN', category: 'Pipeline' },
    { label: 'Meeting Done', count: stages.currentStages.meetingDone, metricType: 'STAGE_MEETING_DONE', category: 'Pipeline' },
    { label: 'Site Visit Done', count: stages.currentStages.siteVisitCompleted, metricType: 'STAGE_SITE_VISIT_COMPLETED', category: 'Pipeline' },
    { label: 'Negotiation', count: stages.currentStages.negotiation, metricType: 'STAGE_NEGOTIATION', category: 'Pipeline' },
    { label: 'Deal Done', count: stages.currentStages.dealDone, metricType: 'STAGE_DEAL_DONE', category: 'Won' },
    { label: 'Rejected (All Reasons)', count: stages.currentStages.rejected, metricType: 'STAGE_REJECTED', category: 'Rejected', isRejectionRow: true },
    { label: 'Junk', count: stages.currentStages.junk, metricType: 'STAGE_JUNK', category: 'Rejected', isRejectionRow: true },
    { label: 'Not Interested', count: stages.currentStages.notInterested, metricType: 'STAGE_NOT_INTERESTED', category: 'Rejected', isRejectionRow: true },
    { label: 'Deal Lost', count: stages.currentStages.dealLost, metricType: 'STAGE_DEAL_LOST', category: 'Rejected', isRejectionRow: true },
    { label: 'Booked Other', count: stages.currentStages.bookedOutside, metricType: 'STAGE_BOOKED_OTHER', category: 'Rejected', isRejectionRow: true },
    { label: 'Booked by Someone', count: stages.currentStages.bookedBySomeone ?? 0, metricType: 'STAGE_BOOKED_BY_SOMEONE', category: 'Rejected', isRejectionRow: true },
    { label: 'Do Not Contact', count: stages.currentStages.dnc, metricType: 'STAGE_DNC', category: 'Closed' },
  ];

  const milestoneCards: Array<{ label: string; value: number; metricType: string }> = [
    { label: 'Connected Milestone', value: stages.historicalMilestones.connected, metricType: 'MILESTONE_CONNECTED' },
    { label: 'Details Shared Milestone', value: stages.historicalMilestones.detailsShared, metricType: 'MILESTONE_DETAILS_SHARED' },
    { label: 'Meeting Scheduled Milestone', value: stages.historicalMilestones.meetingScheduled, metricType: 'MILESTONE_MEETING_SCHEDULED' },
    { label: 'Meeting Done Milestone', value: stages.historicalMilestones.meetingDone, metricType: 'MILESTONE_MEETING_DONE' },
    { label: 'Site Visit Planned Milestone', value: stages.historicalMilestones.siteVisitPlanned, metricType: 'MILESTONE_SITE_VISIT_PLANNED' },
    { label: 'Site Visit Done Milestone', value: stages.historicalMilestones.siteVisitCompleted, metricType: 'MILESTONE_SITE_VISIT_COMPLETED' },
    { label: 'Negotiation Milestone', value: stages.historicalMilestones.negotiation, metricType: 'MILESTONE_NEGOTIATION' },
    { label: 'Deal Done Milestone', value: stages.historicalMilestones.dealDone, metricType: 'MILESTONE_DEAL_DONE' },
  ];

  const total = stages.currentInventoryTotal;

  return (
    <Card className="p-4 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-brand-primary/10 text-brand-primary text-xs font-extrabold">
            E
          </span>
          <h2 className="text-base sm:text-lg font-bold text-content-primary">
            Stage-Wise Lead Breakdown
          </h2>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-content-secondary px-2.5 py-1 rounded-lg bg-surface-subtle border border-edge">
          <Layers className="w-3.5 h-3.5 text-brand-primary" />
          Mutually Exclusive Current Stage Inventory: {total}
        </span>
      </div>

      {/* Desktop Current Stage Table */}
      <div className="hidden md:block border border-edge rounded-xl overflow-hidden">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-surface-subtle border-b border-edge text-content-muted font-bold uppercase tracking-wider text-[11px]">
              <th className="py-2.5 px-4">Current Stage</th>
              <th className="py-2.5 px-4">Status Category</th>
              <th className="py-2.5 px-4 text-right">Lead Count</th>
              <th className="py-2.5 px-4 text-right">Share %</th>
              <th className="py-2.5 px-4 text-right">Drill-down</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-edge-subtle">
            {stageRows.map((row) => {
              const selected = activeMetricType === row.metricType;
              const pct = total > 0 ? ((row.count / total) * 100).toFixed(1) : '0.0';
              return (
                <tr
                  key={row.metricType}
                  className={selected ? 'bg-brand-primary/5' : 'hover:bg-surface-table-hover'}
                >
                  <td className="py-2.5 px-4 font-semibold text-content-primary">{row.label}</td>
                  <td className="py-2.5 px-4">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        row.isRejectionRow
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : row.category === 'Won'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : row.category === 'Closed'
                          ? 'bg-slate-100 text-slate-700 border-slate-200'
                          : 'bg-blue-50 text-brand-primary border-blue-200'
                      }`}
                    >
                      {row.isRejectionRow ? 'Rejected' : row.category}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => onDrilldown(row.metricType, `Stage: ${row.label}`)}
                      className={`min-w-[2.25rem] px-2 py-0.5 rounded font-bold border cursor-pointer ${
                        row.isRejectionRow
                          ? 'text-red-700 bg-red-50 border-red-200 hover:bg-red-100'
                          : 'text-brand-primary bg-blue-50 border-blue-100 hover:bg-blue-100'
                      }`}
                    >
                      {row.count}
                    </button>
                  </td>
                  <td className="py-2.5 px-4 text-right text-content-secondary font-medium">
                    {pct}%
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => onDrilldown(row.metricType, `Stage: ${row.label}`)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-brand-primary hover:underline cursor-pointer"
                    >
                      View
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Stage Cards */}
      <div className="md:hidden grid grid-cols-2 gap-2">
        {stageRows.map((row) => {
          const selected = activeMetricType === row.metricType;
          return (
            <button
              key={`mob-${row.metricType}`}
              type="button"
              onClick={() => onDrilldown(row.metricType, `Stage: ${row.label}`)}
              className={`min-h-[60px] p-2.5 rounded-xl border text-left cursor-pointer ${
                selected
                  ? 'ring-2 ring-brand-primary border-brand-primary bg-brand-primary/5'
                  : row.isRejectionRow
                  ? 'border-red-200 bg-red-50/60'
                  : 'border-edge bg-surface-card'
              }`}
            >
              <span
                className={`block text-[11px] font-semibold leading-snug ${
                  row.isRejectionRow ? 'text-red-700' : 'text-content-secondary'
                }`}
              >
                {row.label}
              </span>
              <span
                className={`block text-base font-extrabold mt-1 ${
                  row.isRejectionRow ? 'text-red-700' : 'text-content-primary'
                }`}
              >
                {row.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Historical Milestones Reached (Separate from Mutually Exclusive Current Stage Counts) */}
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-content-muted mb-2">
          Historical Milestones Logged in Selected Period (Unique Leads Reached)
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          {milestoneCards.map((m) => {
            const selected = activeMetricType === m.metricType;
            return (
              <button
                key={m.metricType}
                type="button"
                onClick={() => onDrilldown(m.metricType, m.label)}
                className={`min-h-[58px] p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  selected
                    ? 'ring-2 ring-brand-primary border-brand-primary bg-brand-primary/5'
                    : 'border-edge bg-surface-subtle/50 hover:bg-surface-subtle'
                }`}
              >
                <span className="block text-[10px] font-semibold text-content-muted leading-tight">
                  {m.label}
                </span>
                <span className="block text-base font-extrabold text-content-primary mt-1">
                  {m.value}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </Card>
  );
};
