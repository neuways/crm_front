import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  PhoneCall,
  X,
} from 'lucide-react';
import { Button } from '../../../components/ui/Button.js';
import { LoadingState } from '../../../components/ui/LoadingState.js';
import { LeadHierarchyDisplay } from '../../../components/ui/LeadHierarchyDisplay.js';
import { LeadMobileContactActions } from '../../../components/ui/LeadMobileContactActions.js';
import { SalesFollowUpItem } from '../../../types/enquiry.types.js';
import {
  formatFollowUpScheduleLabel,
  getFollowUpOutcomeMeta,
  getWorkflowStageMeta,
} from '../../../utils/followUpOutcome.js';
import { FutureFollowUpCellSelection } from './FutureFollowUpMatrixTable.js';

export interface FutureFollowUpLeadsModalProps {
  selection: FutureFollowUpCellSelection | null;
  items: SalesFollowUpItem[];
  businessTimezone?: string;
  viewerRole?: 'SALES' | 'MANAGER' | 'TEAM_LEADER' | 'ADMIN';
  isLoading: boolean;
  error: string | null;
  onClose: () => void;
  onRetry: () => void;
  onUpdateFollowUp: (item: SalesFollowUpItem) => void;
}

export const FutureFollowUpLeadsModal: React.FC<FutureFollowUpLeadsModalProps> = ({
  selection,
  items,
  businessTimezone = 'Asia/Kolkata',
  viewerRole = 'SALES',
  isLoading,
  error,
  onClose,
  onRetry,
  onUpdateFollowUp,
}) => {
  useEffect(() => {
    if (!selection || typeof window === 'undefined') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selection, onClose]);

  const navigate = useNavigate();

  if (!selection) return null;

  const getWorkflowPath = (enquiryId: string): string => {
    switch (viewerRole) {
      case 'ADMIN':
        return `/admin/leads/${enquiryId}/workflow`;
      case 'MANAGER':
        return `/manager/leads/${enquiryId}/workflow`;
      case 'TEAM_LEADER':
        return `/team-leader/leads/${enquiryId}/workflow`;
      case 'SALES':
      default:
        return `/sales/leads/${enquiryId}/workflow`;
    }
  };

  const countLabel = isLoading ? selection.count : items.length;
  const purposeLabels: Record<SalesFollowUpItem['purpose'], string> = {
    CALL: 'Call',
    WHATSAPP: 'WhatsApp',
    EMAIL: 'Email',
    MEETING: 'Meeting',
    SITE_VISIT: 'Site Visit',
    OTHER: 'Other Follow-up',
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="future-matrix-modal-title"
      data-testid="future-followup-leads-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-3 sm:p-6"
    >
      <div className="bg-white rounded-2xl border border-edge shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-edge flex items-start sm:items-center justify-between gap-3 bg-white shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border bg-emerald-50 text-emerald-700 border-emerald-200">
                <CalendarDays className="h-3 w-3" />
                <span>Future Follow-ups</span>
              </span>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-content-primary border border-edge">
                {selection.stageLabel}
              </span>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-brand-primary border border-blue-200">
                Scheduled Follow-ups
              </span>
              <span
                data-testid="future-modal-lead-count"
                className="text-xs font-bold text-content-muted"
              >
                ({countLabel} {countLabel === 1 ? 'Lead' : 'Leads'})
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-50 text-content-muted border border-edge">
                <Clock className="h-3 w-3" />
                <span>{businessTimezone}</span>
              </span>
            </div>
            <h3
              id="future-matrix-modal-title"
              className="text-base sm:text-lg font-bold text-content-primary mt-1"
            >
              {selection.stageLabel} — Future Follow-ups
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close future follow-ups modal"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-content-muted hover:text-content-primary hover:bg-surface-subtle transition-colors cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {isLoading ? (
            <div className="p-6" data-testid="future-modal-loading">
              <LoadingState message="Loading scheduled future follow-up leads..." rows={4} />
            </div>
          ) : error ? (
            <div className="p-8 text-center" data-testid="future-modal-error">
              <AlertTriangle className="h-8 w-8 text-amber-500 mx-auto mb-2" />
              <p className="text-sm font-semibold text-content-primary">{error}</p>
              <div className="mt-3">
                <Button size="sm" variant="outline" onClick={onRetry}>
                  Retry
                </Button>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="p-10 text-center" data-testid="future-modal-empty">
              <CheckCircle2 className="h-9 w-9 text-emerald-500 mx-auto mb-2.5" />
              <p className="text-sm font-bold text-content-primary">
                No future follow-ups scheduled for {selection.stageLabel} — Future Follow-ups
              </p>
              <p className="text-xs text-content-muted mt-1 max-w-md mx-auto">
                Leads with an active follow-up scheduled from tomorrow onwards in this stage will appear here automatically.
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Cards (< 768px) */}
              <div className="md:hidden p-4 flex flex-col gap-3 bg-surface-subtle/20">
                {items.map((item) => {
                  const stageMeta = getWorkflowStageMeta(item.currentStage);
                  const outcomeMeta = getFollowUpOutcomeMeta(item.lastFollowUpOutcome);
                  const scheduleLabel =
                    formatFollowUpScheduleLabel(item.followUpDate, item.followUpTime) ||
                    item.followUpDate;

                  return (
                    <div
                      key={`future-modal-mobile-${item.enquiryId}-${item.taskId || 'plan'}`}
                      className="rounded-xl border border-edge bg-surface-card p-4 shadow-xs space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold text-content-primary truncate">
                            {item.customerName}
                          </div>
                          <LeadMobileContactActions
                            displayMobile={item.mobile}
                            rawMobile={item.mobile}
                            normalizedMobile={item.normalizedMobile}
                            leadName={item.customerName}
                            triggerClassName="inline-flex items-center min-h-[36px] font-mono text-xs font-semibold text-brand-primary"
                          />
                        </div>
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap shrink-0">
                          {purposeLabels[item.purpose] || 'Scheduled Follow-up'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-content-primary border border-edge">
                          {selection.stageLabel}
                        </span>
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${stageMeta.cls}`}>
                          {stageMeta.label}
                        </span>
                        {outcomeMeta && (
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${outcomeMeta.badgeCls}`}>
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${outcomeMeta.dotCls}`} />
                            {outcomeMeta.popupLabel || outcomeMeta.label}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 text-xs pt-2 border-t border-edge-subtle">
                        <div className="min-w-0">
                          <span className="block text-[10px] font-semibold uppercase tracking-wider text-content-muted">
                            Project
                          </span>
                          <span className="font-semibold text-content-secondary block truncate">
                            {item.projectName || 'General Enquiry'}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="block text-[10px] font-semibold uppercase tracking-wider text-content-muted">
                            Scheduled
                          </span>
                          <span className="font-semibold text-content-primary block truncate">
                            {scheduleLabel}
                          </span>
                        </div>
                        <div className="col-span-2 min-w-0">
                          <span className="block text-[10px] font-semibold uppercase tracking-wider text-content-muted mb-0.5">
                            Assigned
                          </span>
                          <LeadHierarchyDisplay
                            lead={item}
                            variant="badges"
                            unassignedText={item.assignedAgentName || 'Assigned Agent'}
                          />
                        </div>
                      </div>

                      {item.previousRemark && (
                        <p className="text-xs text-content-muted bg-surface-subtle p-2 rounded-lg border border-edge-subtle break-words">
                          {item.previousRemark}
                        </p>
                      )}

                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <Button
                          size="sm"
                          variant="primary"
                          icon={<PhoneCall className="h-3.5 w-3.5" />}
                          onClick={() => onUpdateFollowUp(item)}
                          className="min-h-[40px] w-full justify-center"
                        >
                          Update Follow-up
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          icon={<ArrowRight className="h-3.5 w-3.5" />}
                          onClick={() => {
                            onClose();
                            navigate(getWorkflowPath(item.enquiryId));
                          }}
                          className="min-h-[40px] w-full justify-center"
                        >
                          Open Lead
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="hidden md:block overflow-x-auto custom-scrollbar">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-surface-table-header border-b border-edge text-[11px] font-bold text-content-muted uppercase tracking-wider">
                    <th scope="col" className="py-3 pl-6 pr-3 min-w-[155px]">
                      Customer Name
                    </th>
                    <th scope="col" className="py-3 px-3 min-w-[120px]">
                      Mobile Number
                    </th>
                    <th scope="col" className="py-3 px-3 min-w-[130px]">
                      Interested Project
                    </th>
                    <th scope="col" className="py-3 px-3 min-w-[140px]">
                      Current Stage
                    </th>
                    <th scope="col" className="py-3 px-3 min-w-[165px]">
                      Next Activity &amp; Remarks
                    </th>
                    <th scope="col" className="py-3 px-3 min-w-[130px]">
                      Scheduled Date / Time
                    </th>
                    <th scope="col" className="py-3 px-3 min-w-[175px]">
                      Assigned Employee
                    </th>
                    <th scope="col" className="py-3 pl-3 pr-6 text-right min-w-[200px]">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-edge-subtle">
                  {items.map((item) => {
                    const stageMeta = getWorkflowStageMeta(item.currentStage);
                    const outcomeMeta = getFollowUpOutcomeMeta(item.lastFollowUpOutcome);
                    const scheduleLabel =
                      formatFollowUpScheduleLabel(item.followUpDate, item.followUpTime) ||
                      item.followUpDate;

                    return (
                      <tr
                        key={`future-modal-${item.enquiryId}-${item.taskId || 'plan'}`}
                        data-testid={`future-modal-row-${item.enquiryId}`}
                        className="hover:bg-surface-table-hover transition-colors"
                      >
                        <td className="py-3.5 pl-6 pr-3 align-top font-bold text-content-primary">
                          {item.customerName}
                        </td>

                        <td className="py-3.5 px-3 align-top">
                          <LeadMobileContactActions
                            displayMobile={item.mobile}
                            rawMobile={item.mobile}
                            normalizedMobile={item.normalizedMobile}
                            leadName={item.customerName}
                            triggerClassName="font-mono text-xs text-brand-primary font-semibold"
                          />
                        </td>

                        <td className="py-3.5 px-3 align-top">
                          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-content-secondary">
                            <Building2 className="h-3.5 w-3.5 text-content-muted shrink-0" />
                            <span>{item.projectName || 'General Enquiry'}</span>
                          </div>
                        </td>

                        <td className="py-3.5 px-3 align-top">
                          <div className="flex flex-col items-start gap-1">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border bg-slate-100 text-content-primary border-edge`}
                            >
                              {selection.stageLabel}
                            </span>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${stageMeta.cls}`}
                            >
                              {stageMeta.label}
                            </span>
                            {outcomeMeta && (
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${outcomeMeta.badgeCls}`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${outcomeMeta.dotCls}`}
                                />
                                {outcomeMeta.popupLabel || outcomeMeta.label}
                              </span>
                            )}
                            {typeof item.journeyProgress === 'number' && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-semibold">
                                Journey {item.journeyProgress}%
                                {item.journeyProgressStage ? ` · ${item.journeyProgressStage}` : ''}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 align-top">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 mb-1">
                            {purposeLabels[item.purpose] || 'Scheduled Follow-up'}
                          </span>
                          <div className="text-[11px] font-medium text-content-secondary mb-0.5">
                            {item.nextScheduledAction}
                          </div>
                          <p className="text-xs text-content-muted line-clamp-2 max-w-xs">
                            {item.previousRemark}
                          </p>
                        </td>

                        <td className="py-3.5 px-3 align-top">
                          <div className="font-semibold text-content-primary">
                            {item.followUpDate}
                          </div>
                          <div className="text-[11px] font-medium text-content-secondary">
                            {item.followUpTime}
                          </div>
                          <div className="text-[10px] text-content-muted mt-0.5">
                            {scheduleLabel}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 align-top">
                          <LeadHierarchyDisplay
                            lead={item}
                            variant="stacked"
                            unassignedText={item.assignedAgentName || 'Assigned Agent'}
                          />
                        </td>

                        <td className="py-3.5 pl-3 pr-6 align-top text-right">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            <Button
                              size="sm"
                              variant="primary"
                              icon={<PhoneCall className="h-3.5 w-3.5" />}
                              onClick={() => onUpdateFollowUp(item)}
                            >
                              Update Follow-up
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              icon={<ArrowRight className="h-3.5 w-3.5" />}
                              onClick={() => {
                                onClose();
                                navigate(getWorkflowPath(item.enquiryId));
                              }}
                            >
                              Open Lead
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
