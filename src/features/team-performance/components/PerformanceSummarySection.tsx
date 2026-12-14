import React from 'react';
import { TrendingUp, Info, CheckCircle2, XCircle, Activity } from 'lucide-react';
import { Card } from '../../../components/ui/Card.js';
import type { LeadPerformanceSummary } from '../../../types/team-performance.types.js';

export interface PerformanceSummarySectionProps {
  summary: LeadPerformanceSummary;
  activeMetricType?: string;
  onDrilldown: (metricType: string, label: string) => void;
}

export const PerformanceSummarySection: React.FC<PerformanceSummarySectionProps> = ({
  summary,
  activeMetricType,
  onDrilldown,
}) => {
  const cards = [
    {
      label: 'Eligible Period / Scope Leads',
      value: summary.totalHandledInPeriod,
      metricType: 'CONVERSION_ELIGIBLE',
      hint: 'Conversion Denominator',
      color: 'text-content-primary border-edge bg-surface-card',
    },
    {
      label: 'Currently Active Leads',
      value: summary.currentlyActiveLeads,
      metricType: 'ACTIVE_LEADS',
      hint: 'Open Pipeline',
      color: 'text-brand-primary border-blue-200 bg-blue-50/40',
    },
    {
      label: 'Closed Leads',
      value: summary.closedLeads,
      metricType: 'CLOSED_LEADS',
      hint: 'Won / Lost / Rejected / Junk',
      color: 'text-content-secondary border-edge bg-surface-subtle/50',
    },
    {
      label: 'Deal Done (Confirmed)',
      value: summary.dealDone,
      metricType: 'DEAL_DONE',
      hint: 'Conversion Numerator',
      color: 'text-emerald-700 border-emerald-200 bg-emerald-50/40',
      icon: CheckCircle2,
    },
    {
      label: 'Deal Lost',
      value: summary.dealLost,
      metricType: 'DEAL_LOST',
      hint: 'Lost in Period',
      color: 'text-rose-700 border-rose-200 bg-rose-50/40',
      icon: XCircle,
    },
  ];

  return (
    <Card className="p-4 sm:p-6 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-brand-primary/10 text-brand-primary text-xs font-extrabold">
            C
          </span>
          <h2 className="text-base sm:text-lg font-bold text-content-primary">
            Lead Performance Summary
          </h2>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-content-secondary bg-surface-subtle px-2.5 py-1.5 rounded-lg border border-edge">
          <Info className="w-3.5 h-3.5 text-brand-primary shrink-0" />
          <span>
            Conversion Formula: <strong>{summary.conversionFormula}</strong>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {cards.map((c) => {
          const isSelected = activeMetricType === c.metricType;
          return (
            <button
              key={c.metricType}
              type="button"
              onClick={() => onDrilldown(c.metricType, c.label)}
              className={`min-h-[82px] p-3 rounded-xl border text-left transition-all cursor-pointer ${
                isSelected
                  ? 'ring-2 ring-brand-primary border-brand-primary bg-brand-primary/5'
                  : `${c.color} hover:shadow-xs`
              }`}
            >
              <span className="block text-[11px] font-semibold text-content-muted leading-tight">
                {c.label}
              </span>
              <span className="block text-xl font-extrabold mt-1.5">{c.value}</span>
              <span className="block text-[10px] text-content-subtle mt-1 truncate">
                {c.hint}
              </span>
            </button>
          );
        })}

        {/* Conversion Rate Card */}
        <button
          type="button"
          onClick={() =>
            onDrilldown('CONVERSION_ELIGIBLE', 'Conversion Eligible Cohort')
          }
          className="min-h-[82px] p-3 rounded-xl border border-indigo-200 bg-indigo-50/50 text-left hover:shadow-xs cursor-pointer"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-semibold text-indigo-800">
              Conversion Rate
            </span>
            <TrendingUp className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
          </div>
          <span className="block text-xl font-extrabold text-indigo-900 mt-1.5">
            {summary.conversionRate}%
          </span>
          <span className="block text-[10px] text-indigo-700 mt-1 truncate">
            {summary.conversionNumerator} / {summary.conversionDenominator} leads
          </span>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-content-muted pt-1 border-t border-edge-subtle">
        <span>Denominator Scope: {summary.conversionDenominatorLabel}</span>
        <span className="inline-flex items-center gap-1">
          <Activity className="w-3.5 h-3.5 text-brand-primary" />
          Last Manual Activity:{' '}
          <strong className="text-content-primary">
            {summary.lastActivityAt
              ? new Date(summary.lastActivityAt).toLocaleString('en-IN', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })
              : 'No manual activity recorded'}
          </strong>
        </span>
      </div>
    </Card>
  );
};
