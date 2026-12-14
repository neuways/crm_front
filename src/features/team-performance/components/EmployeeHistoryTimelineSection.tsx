import React from 'react';
import { History, ArrowRightLeft, Activity, Lock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from '../../../components/ui/Card.js';
import { Button } from '../../../components/ui/Button.js';
import { LoadingState } from '../../../components/ui/LoadingState.js';
import { ErrorState } from '../../../components/ui/ErrorState.js';
import { EmptyState } from '../../../components/ui/EmptyState.js';
import type { EmployeeTimelineEvent } from '../../../types/team-performance.types.js';

export interface EmployeeHistoryTimelineSectionProps {
  events: EmployeeTimelineEvent[];
  total: number;
  page: number;
  totalPages: number;
  filterType: 'ALL' | 'ASSIGNMENT' | 'ACTIVITY';
  isLoading: boolean;
  error: string | null;
  rolePrefix: string;
  onChangeFilterType: (t: 'ALL' | 'ASSIGNMENT' | 'ACTIVITY') => void;
  onChangePage: (nextPage: number) => void;
  onRetry: () => void;
}

export const EmployeeHistoryTimelineSection: React.FC<
  EmployeeHistoryTimelineSectionProps
> = ({
  events,
  total,
  page,
  totalPages,
  filterType,
  isLoading,
  error,
  rolePrefix,
  onChangeFilterType,
  onChangePage,
  onRetry,
}) => {
  const workflowBase = rolePrefix ? `/${rolePrefix}/leads` : '/leads';

  return (
    <Card className="p-4 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-brand-primary/10 text-brand-primary text-xs font-extrabold">
            G
          </span>
          <h2 className="text-base sm:text-lg font-bold text-content-primary">
            Assignment & Activity History
          </h2>
          <span className="text-xs font-semibold text-content-muted">({total})</span>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(['ALL', 'ASSIGNMENT', 'ACTIVITY'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => onChangeFilterType(t)}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer shrink-0 ${
                filterType === t
                  ? 'bg-brand-primary text-white border-brand-primary'
                  : 'bg-surface-card text-content-secondary border-edge hover:bg-surface-subtle'
              }`}
            >
              {t === 'ALL' ? 'All Events' : t === 'ASSIGNMENT' ? 'Assignments' : 'Follow-up Activities'}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <LoadingState message="Loading assignment and activity timeline..." rows={3} />
      ) : error ? (
        <ErrorState message={error} onRetry={onRetry} />
      ) : events.length === 0 ? (
        <EmptyState
          title="No history records in selected window"
          description="Try selecting a wider period preset or switch the event filter."
          icon={<History className="w-6 h-6" />}
        />
      ) : (
        <div className="space-y-2.5">
          {events.map((ev) => {
            const isAssign = ev.category === 'ASSIGNMENT';
            return (
              <div
                key={ev.id}
                className="p-3.5 rounded-xl border border-edge bg-surface-subtle/40 space-y-1.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        isAssign
                          ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                          : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      }`}
                    >
                      {isAssign ? (
                        <ArrowRightLeft className="w-3 h-3" />
                      ) : (
                        <Activity className="w-3 h-3" />
                      )}
                      {ev.eventType}
                    </span>
                    {ev.assignmentSource && (
                      <span className="px-2 py-0.5 rounded bg-surface-card border border-edge text-[10px] font-semibold text-content-secondary">
                        Source: {ev.assignmentSource}
                      </span>
                    )}
                    {ev.purpose && (
                      <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-[10px] font-bold text-brand-primary">
                        {ev.purpose}
                      </span>
                    )}
                    {ev.outcome && (
                      <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-800">
                        {ev.outcome}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-content-muted whitespace-nowrap">
                    {new Date(ev.timestamp).toLocaleString('en-IN', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs font-bold text-content-primary break-words">
                      {ev.isAccessRestricted ? (
                        <span className="inline-flex items-center gap-1 text-content-muted">
                          <Lock className="w-3 h-3 shrink-0" />
                          {ev.customerName}
                        </span>
                      ) : ev.leadId && ev.canViewWorkflow ? (
                        <Link
                          to={`${workflowBase}/${ev.leadId}/workflow`}
                          className="text-brand-primary hover:underline"
                        >
                          {ev.customerName}
                          {ev.projectName ? ` — ${ev.projectName}` : ''}
                        </Link>
                      ) : (
                        <span>
                          {ev.customerName}
                          {ev.projectName ? ` — ${ev.projectName}` : ''}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-content-secondary break-words">{ev.note}</p>
                    <p className="text-[11px] text-content-muted">
                      Actor: <strong className="text-content-primary">{ev.actorName}</strong> (
                      {ev.actorRole})
                      {ev.previousEmployeeName && ev.targetEmployeeName
                        ? ` • ${ev.previousEmployeeName} → ${ev.targetEmployeeName}`
                        : ev.targetEmployeeName
                        ? ` → ${ev.targetEmployeeName}`
                        : ''}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 border-t border-edge-subtle">
              <span className="text-xs text-content-muted">
                Page {page} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => onChangePage(page - 1)}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= totalPages}
                  onClick={() => onChangePage(page + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  );
};
