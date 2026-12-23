import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  CalendarClock,
  TrendingUp,
  MessageSquareText,
  History,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { NewLeadItem } from '../types/dashboard.types.js';
import { FollowUpUpdateForm } from './FollowUpUpdateForm.js';
import { PreviousFollowUpHistorySection } from './PreviousFollowUpHistorySection.js';
import { LeadMobileContactActions } from '../../../components/ui/LeadMobileContactActions.js';
import { enquiryService } from '../../../services/enquiry.service.js';
import { IEnquiry } from '../../../types/enquiry.types.js';
import {
  formatFollowUpScheduleLabel,
  getFollowUpOutcomeMeta,
  resolveLeadDisplayStageMeta,
} from '../../../utils/followUpOutcome.js';

export interface QuickCallLogModalProps {
  lead: NewLeadItem | null;
  taskId?: string;
  isOpen: boolean;
  onClose: () => void;
  onLogged: () => void;
}

function mergeLeadWithEnquiry(baseLead: NewLeadItem, enq: IEnquiry): NewLeadItem {
  const enquiryId = enq.id || enq._id || baseLead.id;
  return {
    ...baseLead,
    id: enquiryId,
    name: enq.name || baseLead.name,
    mobile: enq.mobile || baseLead.mobile,
    rawMobile: enq.mobile || baseLead.rawMobile || baseLead.mobile,
    normalizedMobile: enq.normalizedMobile || baseLead.normalizedMobile,
    remark:
      baseLead.remark && baseLead.remark !== 'No previous remarks'
        ? baseLead.remark
        : enq.description || enq.requirement || baseLead.remark || '',
    enquiryRemark: enq.description || enq.requirement || baseLead.enquiryRemark,
    status: enq.status || baseLead.status,
    currentStage: enq.currentStage || baseLead.currentStage,
    nextFollowUpDate: enq.nextFollowUpDate || baseLead.nextFollowUpDate,
    nextFollowUpTime: enq.nextFollowUpTime || baseLead.nextFollowUpTime,
    lastFollowUpOutcome: enq.lastFollowUpOutcome || baseLead.lastFollowUpOutcome,
    lastFollowUpAt: enq.lastFollowUpAt || baseLead.lastFollowUpAt,
    journeyProgress:
      typeof enq.journeyProgress === 'number' ? enq.journeyProgress : baseLead.journeyProgress,
    journeyProgressStage: enq.journeyProgressStage || baseLead.journeyProgressStage,
    journeyMilestones:
      Array.isArray(enq.journeyMilestones) && enq.journeyMilestones.length > 0
        ? enq.journeyMilestones
        : baseLead.journeyMilestones,
    negotiation: enq.negotiation || baseLead.negotiation,
    dealDone: enq.dealDone || baseLead.dealDone,
    meetingPlan: enq.meetingPlan || baseLead.meetingPlan,
    siteVisitPlan: enq.siteVisitPlan || baseLead.siteVisitPlan,
    projectName: enq.projectName || baseLead.projectName,
    preferredContactMethod: enq.preferredContactMethod || baseLead.preferredContactMethod,
    isDoNotContact:
      typeof enq.isDoNotContact === 'boolean' ? enq.isDoNotContact : baseLead.isDoNotContact,
  };
}

export const QuickCallLogModal: React.FC<QuickCallLogModalProps> = ({
  lead,
  taskId,
  isOpen,
  onClose,
  onLogged,
}) => {
  const [hydratedLead, setHydratedLead] = useState<NewLeadItem | null>(null);
  const [historyList, setHistoryList] = useState<any[]>([]);
  const [activityList, setActivityList] = useState<any[]>([]);
  const [activityTotal, setActivityTotal] = useState<number>(0);
  const [activityPage, setActivityPage] = useState<number>(1);
  const [isLoadingHistory, setIsLoadingHistory] = useState<boolean>(false);
  const [isLoadingMoreActivities, setIsLoadingMoreActivities] = useState<boolean>(false);
  const [showHistory, setShowHistory] = useState<boolean>(true);

  useEffect(() => {
    if (!isOpen || !lead?.id) {
      setHydratedLead(null);
      setHistoryList([]);
      setActivityList([]);
      setActivityTotal(0);
      setActivityPage(1);
      return;
    }

    setHydratedLead(lead);

    if (lead.isMockData || typeof window === 'undefined') {
      return;
    }

    let cancelled = false;
    setIsLoadingHistory(true);

    Promise.allSettled([
      enquiryService.getEnquiryById(lead.id),
      enquiryService.getFollowUps(lead.id),
      enquiryService.getActivities(lead.id, { page: 1, limit: 10 }),
    ])
      .then(([enqRes, followUpsRes, actsRes]) => {
        if (cancelled) return;

        if (enqRes.status === 'fulfilled' && enqRes.value.success && enqRes.value.data?.enquiry) {
          setHydratedLead(mergeLeadWithEnquiry(lead, enqRes.value.data.enquiry));
        }

        if (
          followUpsRes.status === 'fulfilled' &&
          followUpsRes.value.success &&
          Array.isArray(followUpsRes.value.data?.followUps)
        ) {
          setHistoryList(followUpsRes.value.data.followUps);
        }

        if (actsRes.status === 'fulfilled' && actsRes.value.success) {
          const rows = Array.isArray(actsRes.value.data?.activities)
            ? actsRes.value.data.activities
            : [];
          setActivityList(rows);
          setActivityTotal(actsRes.value.data?.pagination?.total ?? rows.length);
          setActivityPage(1);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingHistory(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, lead?.id]);

  const handleLoadMoreActivities = async () => {
    const targetId = effectiveLead?.id;
    if (!targetId || isLoadingMoreActivities) return;
    const nextPage = activityPage + 1;
    setIsLoadingMoreActivities(true);
    try {
      const res = await enquiryService.getActivities(targetId, { page: nextPage, limit: 10 });
      if (res.success && Array.isArray(res.data?.activities)) {
        setActivityList((prev) => [...prev, ...res.data!.activities]);
        setActivityTotal(res.data.pagination?.total ?? activityTotal);
        setActivityPage(nextPage);
      }
    } catch {
      // Non-blocking history load fallback
    } finally {
      setIsLoadingMoreActivities(false);
    }
  };

  const effectiveLead = useMemo(() => {
    if (!lead) return null;
    if (hydratedLead && hydratedLead.id === lead.id) return hydratedLead;
    return lead;
  }, [lead, hydratedLead]);

  if (!isOpen || !lead || !effectiveLead) return null;

  const stageMeta = resolveLeadDisplayStageMeta(effectiveLead);
  const outcomeMeta = getFollowUpOutcomeMeta(effectiveLead.lastFollowUpOutcome);
  const journeyPct =
    typeof effectiveLead.journeyProgress === 'number' ? effectiveLead.journeyProgress : 0;
  const scheduledLabel = formatFollowUpScheduleLabel(
    effectiveLead.nextFollowUpDate,
    effectiveLead.nextFollowUpTime
  );
  const latestActivityNote = activityList.find(
    (act) => typeof act?.note === 'string' && act.note.trim().length > 0
  )?.note;
  const preservedRemark =
    (effectiveLead.remark && effectiveLead.remark !== 'No previous remarks'
      ? effectiveLead.remark
      : undefined) ||
    latestActivityNote ||
    effectiveLead.enquiryRemark ||
    effectiveLead.remark ||
    '';

  const savedContextPanel = (
    <div
      data-testid="quick-log-saved-context"
      className="rounded-xl border border-edge bg-slate-50/80 p-3 space-y-2 text-xs"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${stageMeta.cls}`}>
          Stage: {stageMeta.label}
        </span>
        {outcomeMeta && (
          <span
            data-testid="quick-log-previous-outcome-badge"
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${outcomeMeta.badgeCls}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${outcomeMeta.dotCls}`} />
            Previous: {outcomeMeta.popupLabel || outcomeMeta.label}
          </span>
        )}
        <span
          data-testid="quick-log-journey-progress"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200"
        >
          <TrendingUp className="w-3 h-3 shrink-0" />
          Journey {journeyPct}%
          {effectiveLead.journeyProgressStage ? ` · ${effectiveLead.journeyProgressStage}` : ''}
        </span>
      </div>

      <div className="w-full h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
        <div
          className="h-full bg-brand-primary transition-all duration-300"
          style={{ width: `${Math.min(100, Math.max(0, journeyPct))}%` }}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-content-secondary">
        <div className="flex items-start gap-1.5">
          <CalendarClock className="w-3.5 h-3.5 text-brand-primary shrink-0 mt-0.5" />
          <span>
            <strong className="text-content-primary">Existing Schedule: </strong>
            {effectiveLead.nextFollowUpDate ? (
              <span>
                {effectiveLead.nextFollowUpDate}
                {effectiveLead.nextFollowUpTime ? ` at ${effectiveLead.nextFollowUpTime}` : ''}
                {scheduledLabel ? ` (${scheduledLabel})` : ''}
              </span>
            ) : (
              'Not scheduled'
            )}
          </span>
        </div>

        <div className="flex items-start gap-1.5">
          <MessageSquareText className="w-3.5 h-3.5 text-content-muted shrink-0 mt-0.5" />
          <span className="break-words">
            <strong className="text-content-primary">Previous Remark: </strong>
            {preservedRemark || 'No previous remarks'}
          </span>
        </div>
      </div>
    </div>
  );

  const totalHistoryEntries = Math.max(activityTotal, activityList.length) + historyList.length;
  const historyPanel = (
    <div
      data-testid="quick-log-history-section"
      className="pt-2 border-t border-edge-subtle space-y-2"
    >
      <button
        type="button"
        onClick={() => setShowHistory((prev) => !prev)}
        className="w-full min-h-[38px] flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-edge text-xs font-bold text-content-primary transition-colors cursor-pointer"
      >
        <span className="inline-flex items-center gap-1.5">
          <History className="w-3.5 h-3.5 text-brand-primary shrink-0" />
          <span>
            Previous Activity History
            {totalHistoryEntries > 0 ? ` (${totalHistoryEntries})` : ''}
          </span>
        </span>
        {showHistory ? (
          <ChevronUp className="w-4 h-4 text-content-muted shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-content-muted shrink-0" />
        )}
      </button>

      {showHistory && (
        <div className="rounded-lg border border-edge-subtle bg-white p-2.5 sm:p-3">
          {isLoadingHistory && activityList.length === 0 && historyList.length === 0 ? (
            <p className="text-xs text-content-muted py-2 text-center">
              Loading previous follow-ups and activity history...
            </p>
          ) : (
            <PreviousFollowUpHistorySection
              historyList={historyList}
              activityList={activityList}
              activityTotal={activityTotal}
              isLoadingMoreActivities={isLoadingMoreActivities}
              onLoadMoreActivities={() => void handleLoadMoreActivities()}
            />
          )}
        </div>
      )}
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Log Call / Quick Update"
    >
      <div className="bg-surface-card border border-edge rounded-card shadow-dropdown max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header: Customer Name & Interactive Call / WhatsApp Mobile Number */}
        <div className="p-3.5 px-4 sm:p-4 sm:px-5 border-b border-edge flex items-center justify-between gap-2 bg-slate-50/80 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 border border-blue-200/70 ${
                effectiveLead.avatarColor || 'bg-blue-100 text-brand-primary'
              }`}
              title={effectiveLead.name}
            >
              {lead.initials ||
                effectiveLead.initials ||
                (effectiveLead.name || 'Customer')
                  .trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((part) => part[0]?.toUpperCase() || '')
                  .join('') ||
                'CU'}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-content-primary truncate">
                Log Call / Quick Update
              </h3>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-content-muted mt-0.5">
                <span>
                  Customer: <strong className="text-content-primary">{effectiveLead.name}</strong>
                </span>
                <span className="inline-flex items-center gap-1">
                  Mobile:{' '}
                  <LeadMobileContactActions
                    displayMobile={effectiveLead.mobile}
                    rawMobile={effectiveLead.rawMobile || effectiveLead.mobile}
                    normalizedMobile={effectiveLead.normalizedMobile}
                    leadName={effectiveLead.name}
                    triggerClassName="font-mono font-semibold text-brand-primary"
                  />
                </span>
                {effectiveLead.projectName && (
                  <span className="text-[11px] bg-blue-50 text-brand-primary px-1.5 py-0.5 rounded font-semibold">
                    {effectiveLead.projectName}
                  </span>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-content-subtle hover:text-content-primary hover:bg-slate-200/60 rounded-md shrink-0 cursor-pointer"
            aria-label="Close quick log modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <FollowUpUpdateForm
          lead={effectiveLead}
          taskId={taskId}
          resetKey={isOpen}
          inlineMode={false}
          submitLabel="Save / Update"
          initialMeetingDetails={effectiveLead.meetingPlan || null}
          initialSiteVisitDetails={effectiveLead.siteVisitPlan || null}
          headerContextSlot={savedContextPanel}
          footerHistorySlot={historyPanel}
          onCancel={onClose}
          onLogged={() => {
            onLogged();
            onClose();
          }}
        />
      </div>
    </div>
  );
};
