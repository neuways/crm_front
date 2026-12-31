import React, { useCallback, useEffect, useState } from 'react';
import { X, Clock, PhoneCall, ArrowRight, AlertCircle, User, Building, Calendar } from 'lucide-react';
import { Button } from '../../../components/ui/Button.js';
import { enquiryService } from '../../../services/enquiry.service.js';
import {
  ApiResponse,
  ManagerPendingFollowUpsData,
  ManagerPendingOverdueLeadItem,
  ManagerPendingStageKey,
} from '../../../types/enquiry.types.js';
import { PendingStageFilterSelection } from './PendingStageAgentBreakdown.js';
import { LeadHierarchyDisplay } from '../../../components/ui/LeadHierarchyDisplay.js';
import { LeadMobileContactActions } from '../../../components/ui/LeadMobileContactActions.js';

export interface FilteredPendingLeadsModalProps {
  filter: PendingStageFilterSelection | null;
  refreshToken: number;
  fetchOverdueLeads?: (params?: {
    stageKey?: ManagerPendingStageKey;
    agentId?: string;
    page?: number;
    limit?: number;
  }) => Promise<ApiResponse<ManagerPendingFollowUpsData>>;
  onClose: () => void;
  onUpdateFollowUp: (lead: ManagerPendingOverdueLeadItem) => void;
  onOpenLead: (enquiryId: string) => void;
}

export const FilteredPendingLeadsModal: React.FC<FilteredPendingLeadsModalProps> = ({
  filter,
  refreshToken,
  fetchOverdueLeads,
  onClose,
  onUpdateFollowUp,
  onOpenLead,
}) => {
  const [items, setItems] = useState<ManagerPendingOverdueLeadItem[]>([]);
  const [page, setPage] = useState<number>(1);
  const [total, setTotal] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadFilteredLeads = useCallback(
    async (targetPage: number) => {
      if (!filter) return;
      setIsLoading(true);
      setError(null);
      try {
        const loader = fetchOverdueLeads ?? enquiryService.getManagerPendingFollowUps.bind(enquiryService);
        const res = await loader({
          stageKey: filter.stageKey,
          agentId: filter.agentId,
          page: targetPage,
          limit: 15,
        });
        if (!res.success || !res.data) {
          setError(res.message || 'Failed to load filtered pending leads.');
          return;
        }
        setItems(res.data.items || []);
        setPage(res.data.pagination.page);
        setTotal(res.data.pagination.total);
        setTotalPages(res.data.pagination.totalPages);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Unable to fetch matching overdue leads.');
      } finally {
        setIsLoading(false);
      }
    },
    [filter, fetchOverdueLeads]
  );

  useEffect(() => {
    if (filter) {
      void loadFilteredLeads(1);
    }
  }, [filter, refreshToken, loadFilteredLeads]);

  if (!filter) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      data-testid="filtered-pending-leads-modal"
    >
      <div className="bg-surface-card border border-edge rounded-card shadow-dropdown max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-edge bg-slate-50/80 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-content-primary truncate">
              {filter.stageLabel}
              {filter.agentName ? ` — ${filter.agentName}` : ''}
            </h3>
            <p className="text-xs text-content-muted mt-0.5">
              {total} overdue lead{total === 1 ? '' : 's'} sorted oldest missed follow-up first
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close filtered pending leads dialog"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-content-muted hover:text-content-primary hover:bg-slate-200/70 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-edge custom-scrollbar">
          {error && (
            <div className="m-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              {error}
            </div>
          )}

          {isLoading ? (
            <div className="py-12 text-center text-xs text-content-muted">
              Loading matching overdue leads...
            </div>
          ) : items.length === 0 ? (
            <div className="py-12 text-center text-xs text-content-muted flex flex-col items-center gap-2">
              <AlertCircle className="w-7 h-7 text-slate-300" />
              <span>No overdue pending leads match this filter.</span>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.enquiryId}
                data-testid={`filtered-pending-lead-row-${item.enquiryId}`}
                className="px-4 sm:px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-surface-subtle/40 transition-colors"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-content-primary">
                      {item.customerName}
                    </span>
                    <LeadMobileContactActions
                      displayMobile={item.mobile}
                      rawMobile={item.mobile}
                      normalizedMobile={item.normalizedMobile}
                      leadName={item.customerName}
                      triggerClassName="text-xs font-mono text-brand-primary font-semibold min-h-[32px] inline-flex items-center"
                    />
                    {item.isDoNotContact && (
                      <span
                        data-testid="lead-dnc-badge"
                        className="inline-flex items-center text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-700 border border-red-200"
                      >
                        DNC
                      </span>
                    )}
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200">
                      Current Stage: {item.currentStageLabel || item.stageLabel}
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                      Latest Interaction: {item.lastFollowUpOutcomeLabel}
                    </span>
                    {typeof item.journeyProgress === 'number' && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-semibold">
                        Journey {item.journeyProgress}%
                        {item.journeyProgressStage ? ` · ${item.journeyProgressStage}` : ''}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-content-muted">
                    <span className="inline-flex items-center gap-1">
                      <User className="w-3.5 h-3.5 text-slate-400" />
                      <LeadHierarchyDisplay
                        lead={item}
                        variant="inline"
                        unassignedText={item.assignedAgentName || 'Unassigned'}
                      />
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Building className="w-3.5 h-3.5 text-slate-400" />
                      Project: <strong className="text-content-secondary">{item.projectName || 'General'}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      Scheduled:{' '}
                      <strong className="text-content-secondary">
                        {item.scheduledDate} at {item.scheduledTime}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1 text-red-700 font-semibold">
                      <Clock className="w-3.5 h-3.5" />
                      Missed: {item.overdueSinceLabel} ({item.overdueDurationLabel})
                    </span>
                  </div>

                  {item.previousRemark && (
                    <p className="text-xs text-content-secondary line-clamp-2">
                      <span className="font-semibold text-content-muted">Last Remark: </span>
                      {item.previousRemark}
                    </p>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto shrink-0">
                  <Button
                    size="sm"
                    variant="primary"
                    icon={<PhoneCall className="h-3.5 w-3.5" />}
                    onClick={() => onUpdateFollowUp(item)}
                    disabled={Boolean(item.isDoNotContact)}
                    className="min-h-[40px] w-full sm:w-auto justify-center"
                  >
                    Update Follow-up
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    icon={<ArrowRight className="h-3.5 w-3.5" />}
                    onClick={() => onOpenLead(item.enquiryId)}
                    className="min-h-[40px] w-full sm:w-auto justify-center"
                  >
                    Open Lead
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer Pagination */}
        <div className="px-4 sm:px-5 py-3 border-t border-edge bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs shrink-0">
          <span className="text-content-muted">
            Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({total} total)
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={isLoading || page <= 1}
              onClick={() => void loadFilteredLeads(page - 1)}
              className="min-h-[40px]"
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={isLoading || page >= totalPages}
              onClick={() => void loadFilteredLeads(page + 1)}
              className="min-h-[40px]"
            >
              Next
            </Button>
            <Button size="sm" variant="outline" onClick={onClose} className="min-h-[40px]">
              Close
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
