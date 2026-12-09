import React, { useState, useEffect, useMemo, useRef } from 'react';
import Swal from 'sweetalert2';
import {
  PhoneCall,
  Clock,
  Calendar,
  Loader2,
  CheckCircle2,
  MessageSquare,
  Mail,
  Handshake,
  AlertTriangle,
  Award,
  MapPin,
  Users,
  Lock,
  Check,
} from 'lucide-react';
import { Button } from '../../../components/ui/Button.js';
import { NewLeadItem } from '../types/dashboard.types.js';
import { enquiryService } from '../../../services/enquiry.service.js';
import {
  ActiveManagerSummary,
  FollowUpOutcome,
  REJECTED_REASONS,
  DEAL_LOST_REASONS,
  JUNK_REASONS,
  BOOKED_OUTER_SIDE_REASONS,
} from '../../../types/enquiry.types.js';
import {
  FOLLOW_UP_OUTCOME_META,
  QUICK_ACTIVITY_OUTCOMES,
  LEAD_JOURNEY_OUTCOME_SEQUENCE,
  buildJourneyMilestoneRecord,
  deriveStageWiseOutcomeState,
} from '../../../utils/followUpOutcome.js';

export interface FollowUpUpdateFormProps {
  lead: NewLeadItem;
  taskId?: string;
  resetKey?: string | number | boolean;
  onLogged: () => void;
  onCancel?: () => void;
  inlineMode?: boolean;
  submitLabel?: string;
  initialChannel?: 'CALL' | 'WHATSAPP' | 'EMAIL';
  initialOutcome?: FollowUpOutcome;
  initialNextFollowUpDate?: string;
  initialNextFollowUpTime?: string;
  initialMeetingDetails?: {
    meetingDate?: string;
    meetingTime?: string;
    meetingPlace?: string;
    managerId?: string | null;
  } | null;
  initialSiteVisitDetails?: {
    siteVisitDate?: string;
    siteVisitTime?: string;
    siteVisitAddress?: string;
    managerId?: string | null;
  } | null;
  availableManagers?: ActiveManagerSummary[];
  disabled?: boolean;
  headerContextSlot?: React.ReactNode;
  footerHistorySlot?: React.ReactNode;
}

const DURATION_PRESETS = [
  { label: 'Less than 1 minute', seconds: 45 },
  { label: '1–3 minutes', seconds: 120 },
  { label: '3–10 minutes', seconds: 360 },
  { label: '10+ minutes', seconds: 720 },
];

const TERMINAL_CLOSURE_OUTCOMES = new Set<FollowUpOutcome>([
  'NOT_INTERESTED',
  'JUNK',
  'DEAL_LOST',
  'BOOKED_OUTER_SIDE',
]);

function getReasonsForOutcome(outcome: FollowUpOutcome): readonly string[] {
  switch (outcome) {
    case 'JUNK':
      return JUNK_REASONS;
    case 'DEAL_LOST':
      return DEAL_LOST_REASONS;
    case 'BOOKED_OUTER_SIDE':
      return BOOKED_OUTER_SIDE_REASONS;
    case 'NOT_INTERESTED':
    default:
      return REJECTED_REASONS;
  }
}

export function formatDateInputIso(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (isNaN(parsed.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(parsed);
}

export function formatTimeInput24(raw?: string | null, fallback = '10:30'): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  const tfMatch = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(trimmed);
  if (tfMatch) {
    const h = parseInt(tfMatch[1], 10);
    const m = parseInt(tfMatch[2], 10);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
  }
  const apMatch = /^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i.exec(trimmed);
  if (apMatch) {
    let h = parseInt(apMatch[1], 10);
    const m = apMatch[2] ? parseInt(apMatch[2], 10) : 0;
    const mer = apMatch[3].toUpperCase();
    if (h >= 1 && h <= 12 && m >= 0 && m <= 59) {
      if (mer === 'AM' && h === 12) h = 0;
      if (mer === 'PM' && h !== 12) h += 12;
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
  }
  return fallback;
}

export const FollowUpUpdateForm: React.FC<FollowUpUpdateFormProps> = ({
  lead,
  taskId,
  resetKey = true,
  onLogged,
  onCancel,
  inlineMode = false,
  submitLabel,
  initialChannel,
  initialOutcome,
  initialNextFollowUpDate,
  initialNextFollowUpTime,
  initialMeetingDetails,
  initialSiteVisitDetails,
  availableManagers,
  disabled = false,
  headerContextSlot,
  footerHistorySlot,
}) => {
  const [leadSnapshot, setLeadSnapshot] = useState<NewLeadItem>(lead);
  const [activeTaskId, setActiveTaskId] = useState<string | undefined>(taskId);

  const stageState = useMemo(() => deriveStageWiseOutcomeState(leadSnapshot), [leadSnapshot]);

  const resolveDefaultOutcome = (
    state: ReturnType<typeof deriveStageWiseOutcomeState>,
    targetLead?: NewLeadItem | null
  ): FollowUpOutcome => {
    if (state.isDealDoneCompleted) return 'DEAL_DONE';
    if (initialOutcome && !state.lockedOutcomes.has(initialOutcome)) {
      return initialOutcome;
    }
    // Preserve progression from any completed milestone rather than resetting back to No Answer
    if (state.highestCompletedIndex >= 0 && state.nextEligibleOutcome) {
      return state.nextEligibleOutcome;
    }
    const savedLastOutcome = targetLead?.lastFollowUpOutcome;
    if (
      savedLastOutcome === 'CALL_BACK_REQUESTED' ||
      (typeof targetLead?.journeyProgress === 'number' && targetLead.journeyProgress > 0)
    ) {
      return state.nextEligibleOutcome || 'CONNECTED';
    }
    const fallback = inlineMode ? 'CONNECTED' : 'NO_ANSWER';
    if (!state.lockedOutcomes.has(fallback)) {
      return fallback;
    }
    return state.nextEligibleOutcome || fallback;
  };

  const resolvedInitialChannel: 'CALL' | 'WHATSAPP' | 'EMAIL' =
    initialChannel ||
    (lead?.preferredContactMethod === 'WHATSAPP' || lead?.preferredContactMethod === 'EMAIL'
      ? lead.preferredContactMethod
      : 'CALL');

  const [purpose, setPurpose] = useState<'CALL' | 'WHATSAPP' | 'EMAIL'>(resolvedInitialChannel);
  const [outcome, setOutcome] = useState<FollowUpOutcome>(() =>
    resolveDefaultOutcome(deriveStageWiseOutcomeState(lead), lead)
  );
  const [notes, setNotes] = useState<string>('');
  const [durationSeconds, setDurationSeconds] = useState<number | undefined>(undefined);
  const [nextFollowUpDate, setNextFollowUpDate] = useState<string>('');
  const [nextFollowUpTime, setNextFollowUpTime] = useState<string>('10:30');
  const [markCompleted, setMarkCompleted] = useState<boolean>(false);
  const [advanceToMeeting, setAdvanceToMeeting] = useState<boolean>(false);

  const [quotedPrice, setQuotedPrice] = useState<string>('');
  const [customerOfferedPrice, setCustomerOfferedPrice] = useState<string>('');
  const [finalNegotiatedAmount, setFinalNegotiatedAmount] = useState<string>('');
  const [paymentTerms, setPaymentTerms] = useState<string>('');
  const [negotiationRemarks, setNegotiationRemarks] = useState<string>('');

  const [closureReason, setClosureReason] = useState<string>('');

  const [dealProject, setDealProject] = useState<string>('');
  const [dealPropertyType, setDealPropertyType] = useState<string>('');
  const [dealPrice, setDealPrice] = useState<string>('');
  const [dealSize, setDealSize] = useState<string>('');

  const [meetingDate, setMeetingDate] = useState<string>('');
  const [meetingTime, setMeetingTime] = useState<string>('11:00');
  const [meetingType, setMeetingType] = useState<string>('Office Meeting');
  const [meetingLocation, setMeetingLocation] = useState<string>('');

  const [visitDate, setVisitDate] = useState<string>('');
  const [visitTime, setVisitTime] = useState<string>('11:00');
  const [visitArrangement, setVisitArrangement] = useState<'SELF' | 'WITH_MANAGER'>('SELF');
  const [visitManagerId, setVisitManagerId] = useState<string>('');
  const [visitLocation, setVisitLocation] = useState<string>('');
  const [managers, setManagers] = useState<ActiveManagerSummary[]>(availableManagers || []);

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const submitInFlightRef = useRef<boolean>(false);
  const initializedSessionRef = useRef<string>('');
  const hasUserInteractedRef = useRef<boolean>(false);

  useEffect(() => {
    setLeadSnapshot(lead);
  }, [lead]);

  useEffect(() => {
    setActiveTaskId(taskId);
  }, [taskId]);

  useEffect(() => {
    if (availableManagers && availableManagers.length > 0) {
      setManagers(availableManagers);
    }
  }, [availableManagers]);

  useEffect(() => {
    if (!resetKey || !lead) {
      initializedSessionRef.current = '';
      hasUserInteractedRef.current = false;
      return;
    }

    const sessionIdentity = `${String(resetKey)}::${lead.id}::${taskId || ''}::${initialOutcome || ''}::${initialChannel || ''}`;
    const isFreshSession = initializedSessionRef.current !== sessionIdentity;
    const freshStageState = deriveStageWiseOutcomeState(lead);
    const resolvedOutcome = resolveDefaultOutcome(freshStageState, lead);
    const resolvedChannel: 'CALL' | 'WHATSAPP' | 'EMAIL' =
      initialChannel ||
      (lead.preferredContactMethod === 'WHATSAPP' || lead.preferredContactMethod === 'EMAIL'
        ? lead.preferredContactMethod
        : 'CALL');

    setLeadSnapshot(lead);
    setActiveTaskId(taskId);

    if (isFreshSession) {
      initializedSessionRef.current = sessionIdentity;
      hasUserInteractedRef.current = false;

      setPurpose(resolvedChannel);
      setOutcome(resolvedOutcome);
      setNotes('');
      setDurationSeconds(undefined);
      setNextFollowUpDate(formatDateInputIso(initialNextFollowUpDate));
      setNextFollowUpTime(formatTimeInput24(initialNextFollowUpTime, '10:30'));
      setMarkCompleted(!(resolvedOutcome === 'NO_ANSWER' || resolvedOutcome === 'SWITCHED_OFF'));
      setAdvanceToMeeting(false);

      setQuotedPrice(
        lead.negotiation?.quotedPrice !== undefined ? String(lead.negotiation.quotedPrice) : ''
      );
      setCustomerOfferedPrice(
        lead.negotiation?.customerOfferedPrice !== undefined
          ? String(lead.negotiation.customerOfferedPrice)
          : ''
      );
      setFinalNegotiatedAmount(
        lead.negotiation?.finalNegotiatedAmount !== undefined
          ? String(lead.negotiation.finalNegotiatedAmount)
          : ''
      );
      setPaymentTerms(lead.negotiation?.paymentTerms || '');
      setNegotiationRemarks(lead.negotiation?.remarks || '');

      if (TERMINAL_CLOSURE_OUTCOMES.has(resolvedOutcome)) {
        const reasons = getReasonsForOutcome(resolvedOutcome);
        setClosureReason(reasons[0] || '');
      } else {
        setClosureReason('');
      }
      setDealProject(lead.projectName || '');
      setDealPropertyType('');
      setDealPrice(
        lead.negotiation?.finalNegotiatedAmount !== undefined
          ? String(lead.negotiation.finalNegotiatedAmount)
          : ''
      );
      setDealSize('');

      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tomorrowIso = tomorrow.toISOString().split('T')[0];

      setMeetingDate(formatDateInputIso(initialMeetingDetails?.meetingDate) || tomorrowIso);
      setMeetingTime(formatTimeInput24(initialMeetingDetails?.meetingTime, '11:00'));
      setMeetingType('Office Meeting');
      setMeetingLocation(initialMeetingDetails?.meetingPlace || '');

      setVisitDate(formatDateInputIso(initialSiteVisitDetails?.siteVisitDate) || tomorrowIso);
      setVisitTime(formatTimeInput24(initialSiteVisitDetails?.siteVisitTime, '11:00'));
      const preVisitMgr = initialSiteVisitDetails?.managerId
        ? String(initialSiteVisitDetails.managerId)
        : '';
      setVisitArrangement(preVisitMgr ? 'WITH_MANAGER' : 'SELF');
      setVisitManagerId(preVisitMgr);
      setVisitLocation(initialSiteVisitDetails?.siteVisitAddress || lead.projectName || '');

      if (managers.length === 0 && (!availableManagers || availableManagers.length === 0)) {
        enquiryService
          .getActiveManagers()
          .then((res) => {
            if (res.success && Array.isArray(res.data?.managers)) {
              setManagers(res.data.managers);
            }
          })
          .catch(() => {
            // Non-blocking manager lookup fallback
          });
      }
    } else if (!hasUserInteractedRef.current) {
      // Async lead hydration completed before user interaction: keep form stage-aligned without clearing inputs
      setOutcome(resolvedOutcome);
      setMarkCompleted(!(resolvedOutcome === 'NO_ANSWER' || resolvedOutcome === 'SWITCHED_OFF'));
      if (!initialChannel) {
        setPurpose(resolvedChannel);
      }
      if (!dealProject && lead.projectName) {
        setDealProject(lead.projectName);
      }
      if (!meetingLocation && initialMeetingDetails?.meetingPlace) {
        setMeetingLocation(initialMeetingDetails.meetingPlace);
      }
      if (!visitLocation && (initialSiteVisitDetails?.siteVisitAddress || lead.projectName)) {
        setVisitLocation(initialSiteVisitDetails?.siteVisitAddress || lead.projectName || '');
      }
    }
  }, [
    resetKey,
    lead,
    taskId,
    inlineMode,
    initialChannel,
    initialOutcome,
    initialNextFollowUpDate,
    initialNextFollowUpTime,
    initialMeetingDetails,
    initialSiteVisitDetails,
  ]);

  const isCallbackRequired = outcome === 'CALL_BACK_REQUESTED';
  const isMeetingPlannedOutcome = outcome === 'MEETING_SCHEDULED';
  const isSiteVisitPlannedOutcome = outcome === 'SITE_VISIT_PLANNED';
  const isClosureOutcome = TERMINAL_CLOSURE_OUTCOMES.has(outcome);
  const isDealDoneOutcome = outcome === 'DEAL_DONE';
  const isTerminalOutcome = isClosureOutcome || isDealDoneOutcome;
  const isNegotiationOutcome = outcome === 'NEGOTIATION';
  const showAdvanceToggle =
    outcome === 'MEETING_SCHEDULED' && (!lead.currentStage || lead.currentStage === 'FOLLOW_UP');

  const handleOutcomeSelect = (code: FollowUpOutcome) => {
    if (disabled || isSubmitting || stageState.isDealDoneCompleted || stageState.lockedOutcomes.has(code)) {
      return;
    }
    hasUserInteractedRef.current = true;
    setOutcome(code);
    setMarkCompleted(!(code === 'NO_ANSWER' || code === 'SWITCHED_OFF'));
    if (code === 'CALL_BACK_REQUESTED' && !nextFollowUpDate) {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      setNextFollowUpDate(tomorrow.toISOString().split('T')[0]);
    }
    if (TERMINAL_CLOSURE_OUTCOMES.has(code)) {
      const reasons = getReasonsForOutcome(code);
      setClosureReason(reasons[0] || '');
      setNextFollowUpDate('');
    } else if (code === 'DEAL_DONE') {
      setNextFollowUpDate('');
      setClosureReason('');
    } else {
      setClosureReason('');
    }
    if (code !== 'MEETING_SCHEDULED') setAdvanceToMeeting(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled || isSubmitting || submitInFlightRef.current) return;

    if (stageState.isDealDoneCompleted || stageState.lockedOutcomes.has(outcome)) {
      const nextLabel = stageState.nextEligibleOutcome
        ? FOLLOW_UP_OUTCOME_META[stageState.nextEligibleOutcome]?.popupLabel ||
          stageState.nextEligibleOutcome
        : 'the next eligible stage';
      Swal.fire({
        icon: 'info',
        title: 'Stage Already Completed',
        text: stageState.isDealDoneCompleted
          ? 'This deal is already completed (100%). Further journey stage updates are locked.'
          : `${
              FOLLOW_UP_OUTCOME_META[outcome]?.popupLabel || outcome
            } is already completed and locked. Please select ${nextLabel} or log a call attempt.`,
      });
      return;
    }

    if (isCallbackRequired && (!nextFollowUpDate.trim() || !nextFollowUpTime.trim())) {
      Swal.fire({
        icon: 'warning',
        title: 'Callback Schedule Required',
        text: 'Please specify next callback date and time when Call Back Requested is selected.',
      });
      return;
    }

    if (isMeetingPlannedOutcome) {
      if (!meetingDate.trim() || !meetingTime.trim() || !meetingLocation.trim()) {
        Swal.fire({
          icon: 'warning',
          title: 'Meeting Schedule Required',
          text: 'Please enter meeting date, time, and preferred meeting type/location.',
        });
        return;
      }
    }

    if (isSiteVisitPlannedOutcome) {
      if (!visitDate.trim() || !visitTime.trim() || !visitLocation.trim()) {
        Swal.fire({
          icon: 'warning',
          title: 'Site Visit Schedule Required',
          text: 'Please enter visit date, time, and visit location.',
        });
        return;
      }
      if (visitArrangement === 'WITH_MANAGER' && !visitManagerId.trim()) {
        Swal.fire({
          icon: 'warning',
          title: 'Manager Selection Required',
          text: 'Please select a Manager for the With Manager site visit arrangement.',
        });
        return;
      }
    }

    if (isClosureOutcome && !closureReason.trim()) {
      Swal.fire({
        icon: 'warning',
        title: 'Closure Reason Required',
        text: `Please select a reason for ${FOLLOW_UP_OUTCOME_META[outcome]?.popupLabel || outcome}.`,
      });
      return;
    }

    const toOptionalNum = (val: string): number | undefined => {
      const t = val.trim();
      if (!t) return undefined;
      const n = Number(t);
      return isNaN(n) ? undefined : n;
    };

    if (isNegotiationOutcome) {
      const qp = toOptionalNum(quotedPrice);
      const cop = toOptionalNum(customerOfferedPrice);
      const fna = toOptionalNum(finalNegotiatedAmount);
      if ((qp !== undefined && qp < 0) || (cop !== undefined && cop < 0) || (fna !== undefined && fna < 0)) {
        Swal.fire({
          icon: 'warning',
          title: 'Invalid Price Value',
          text: 'Negotiation price values must be zero or positive numbers.',
        });
        return;
      }
      if (
        qp === undefined &&
        cop === undefined &&
        fna === undefined &&
        !paymentTerms.trim() &&
        !negotiationRemarks.trim() &&
        !notes.trim()
      ) {
        Swal.fire({
          icon: 'warning',
          title: 'Negotiation Details Required',
          text: 'Please enter at least one commercial field or negotiation remark.',
        });
        return;
      }
    }

    submitInFlightRef.current = true;
    setIsSubmitting(true);
    try {
      const submittedNextFollowUpDate =
        isMeetingPlannedOutcome
          ? meetingDate.trim()
          : isSiteVisitPlannedOutcome
          ? visitDate.trim()
          : !isTerminalOutcome && (isCallbackRequired || nextFollowUpDate)
          ? nextFollowUpDate.trim()
          : undefined;

      const res = await enquiryService.logQuickActivity(lead.id, {
        purpose,
        outcome,
        notes: notes.trim() || undefined,
        callDurationSeconds: durationSeconds,
        nextFollowUpDate: submittedNextFollowUpDate,
        nextFollowUpTime:
          isMeetingPlannedOutcome
            ? meetingTime.trim()
            : isSiteVisitPlannedOutcome
            ? visitTime.trim()
            : !isTerminalOutcome && (isCallbackRequired || (nextFollowUpDate && nextFollowUpTime))
            ? nextFollowUpTime
            : undefined,
        advanceStage: outcome === 'MEETING_SCHEDULED' ? advanceToMeeting : false,
        taskId: activeTaskId,
        markCompleted,
        ...(isMeetingPlannedOutcome
          ? {
              meetingDetails: {
                meetingDate: meetingDate.trim(),
                meetingTime: meetingTime.trim(),
                meetingType: meetingType.trim() || undefined,
                meetingLocation: meetingLocation.trim(),
                remarks: notes.trim() || undefined,
              },
            }
          : {}),
        ...(isSiteVisitPlannedOutcome
          ? {
              siteVisitDetails: {
                visitDate: visitDate.trim(),
                visitTime: visitTime.trim(),
                arrangement: visitArrangement,
                managerId: visitArrangement === 'WITH_MANAGER' ? visitManagerId.trim() : undefined,
                visitLocation: visitLocation.trim(),
                projectName: lead.projectName || undefined,
                remarks: notes.trim() || undefined,
              },
            }
          : {}),
        ...(isNegotiationOutcome
          ? {
              negotiation: {
                quotedPrice: toOptionalNum(quotedPrice),
                customerOfferedPrice: toOptionalNum(customerOfferedPrice),
                finalNegotiatedAmount: toOptionalNum(finalNegotiatedAmount),
                paymentTerms: paymentTerms.trim() || undefined,
                remarks: negotiationRemarks.trim() || notes.trim() || undefined,
              },
            }
          : {}),
        ...(isClosureOutcome ? { closureReason: closureReason.trim() } : {}),
        ...(isDealDoneOutcome
          ? {
              dealDoneDetails: {
                project: dealProject.trim() || lead.projectName || undefined,
                propertyType: dealPropertyType.trim() || undefined,
                price: toOptionalNum(dealPrice),
                size: dealSize.trim() || undefined,
                remarks: notes.trim() || undefined,
                isConfirmed: true,
              },
            }
          : {}),
      });

      if (!res.success) {
        Swal.fire({
          icon: 'error',
          title: 'Could Not Update Follow-up',
          text: res.message || 'Failed to record follow-up update.',
        });
        return;
      }

      const updatedLead = res.data?.enquiry;
      const fallbackMilestone = !updatedLead ? buildJourneyMilestoneRecord(outcome) : null;
      const nextSnapshot: NewLeadItem = updatedLead
        ? {
            ...leadSnapshot,
            journeyProgress: updatedLead.journeyProgress,
            journeyProgressStage: updatedLead.journeyProgressStage,
            journeyMilestones: updatedLead.journeyMilestones,
            dealDone: updatedLead.dealDone,
            negotiation: updatedLead.negotiation,
            currentStage: updatedLead.currentStage,
            lastFollowUpOutcome: updatedLead.lastFollowUpOutcome,
            lastFollowUpAt: updatedLead.lastFollowUpAt,
            nextFollowUpDate: updatedLead.nextFollowUpDate ?? undefined,
            nextFollowUpTime: updatedLead.nextFollowUpTime ?? undefined,
          }
        : {
            ...leadSnapshot,
            lastFollowUpOutcome: outcome,
            lastFollowUpAt: new Date().toISOString(),
            ...(outcome === 'DEAL_DONE'
              ? {
                  journeyProgress: 100,
                  journeyProgressStage: 'Deal Done',
                  currentStage: 'DEAL_DONE',
                  dealDone: {
                    ...(leadSnapshot.dealDone || {}),
                    isConfirmed: true,
                    confirmedAt: new Date().toISOString(),
                  },
                }
              : {}),
            ...(outcome === 'NEGOTIATION'
              ? {
                  negotiation: {
                    ...(leadSnapshot.negotiation || {}),
                    updatedAt: new Date().toISOString(),
                  },
                }
              : {}),
            ...(fallbackMilestone
              ? {
                  journeyMilestones: [
                    ...(Array.isArray(leadSnapshot.journeyMilestones)
                      ? leadSnapshot.journeyMilestones
                      : []),
                    fallbackMilestone,
                  ],
                }
              : {}),
          };

      setLeadSnapshot(nextSnapshot);

      const returnedTask = res.data?.followUp;
      const futureTask = res.data?.futureFollowUp;
      if (futureTask?._id || futureTask?.id) {
        setActiveTaskId(futureTask._id || futureTask.id);
      } else if (returnedTask?.status === 'COMPLETED') {
        setActiveTaskId(undefined);
      }

      const nextStageState = deriveStageWiseOutcomeState(nextSnapshot);
      if (nextStageState.isDealDoneCompleted) {
        setOutcome('DEAL_DONE');
      } else if (nextStageState.lockedOutcomes.has(outcome)) {
        const nextOutcome = nextStageState.nextEligibleOutcome || 'NO_ANSWER';
        setOutcome(nextOutcome);
        setMarkCompleted(!(nextOutcome === 'NO_ANSWER' || nextOutcome === 'SWITCHED_OFF'));
      }

      setNotes('');
      setDurationSeconds(undefined);

      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('nueways:followup-updated', { detail: { enquiryId: lead.id } })
        );
      }

      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: 'Follow-up updated successfully.',
        showConfirmButton: false,
        timer: 3000,
        timerProgressBar: true,
      });

      onLogged();
    } catch (err: unknown) {
      Swal.fire({
        icon: 'error',
        title: 'Error Saving Follow-up',
        text: err instanceof Error ? err.message : 'Unable to save follow-up update.',
      });
    } finally {
      submitInFlightRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className={inlineMode ? 'space-y-4' : 'flex flex-col flex-1 min-h-0 overflow-hidden'}>
      <div className={inlineMode ? 'space-y-4' : 'p-4 sm:p-5 space-y-4 overflow-y-auto custom-scrollbar flex-1 min-h-0'}>
        {!inlineMode && headerContextSlot}
        <fieldset disabled={disabled || isSubmitting} className="space-y-4">
          {/* 1. Channel Used */}
          <div>
            <label className="block text-xs font-semibold text-content-secondary mb-1.5">
              Channel Used
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['CALL', 'WHATSAPP', 'EMAIL'] as const).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => {
                    hasUserInteractedRef.current = true;
                    setPurpose(ch);
                    if (ch !== 'CALL') {
                      setDurationSeconds(undefined);
                    }
                  }}
                  className={`min-h-[40px] min-w-0 py-2 px-1 sm:px-2.5 rounded-lg border text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 sm:gap-1.5 transition-colors cursor-pointer ${
                    purpose === ch
                      ? 'bg-brand-primary text-white border-brand-primary'
                      : 'bg-surface-card text-content-secondary border-edge hover:bg-surface-subtle'
                  }`}
                >
                  {ch === 'CALL' && <PhoneCall className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />}
                  {ch === 'WHATSAPP' && <MessageSquare className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />}
                  {ch === 'EMAIL' && <Mail className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />}
                  <span className="whitespace-nowrap">{ch === 'CALL' ? 'Call' : ch === 'WHATSAPP' ? 'WhatsApp' : 'Email'}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 2. All 15 Approved Interaction Outcomes (Stage-Wise Locking) */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label className="block text-xs font-semibold text-content-secondary">
                Interaction Outcome <span className="text-red-500">*</span>
              </label>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {stageState.highestCompletedIndex >= 0 && (
                  <span
                    data-testid="journey-stage-progress-pill"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200"
                  >
                    <Lock className="w-2.5 h-2.5 text-emerald-700" />
                    <span>
                      {stageState.lockedOutcomes.size}/{LEAD_JOURNEY_OUTCOME_SEQUENCE.length} stages completed
                    </span>
                  </span>
                )}
                {stageState.nextEligibleOutcome && !stageState.isDealDoneCompleted && (
                  <span
                    data-testid="next-eligible-stage-pill"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold bg-blue-50 text-brand-primary border border-blue-200"
                  >
                    <span>
                      Next: {FOLLOW_UP_OUTCOME_META[stageState.nextEligibleOutcome]?.popupLabel || stageState.nextEligibleOutcome}
                    </span>
                  </span>
                )}
              </div>
            </div>
            <div
              data-testid="interaction-outcome-grid"
              className="grid grid-cols-2 sm:grid-cols-3 gap-2"
            >
              {QUICK_ACTIVITY_OUTCOMES.map((code) => {
                const meta = FOLLOW_UP_OUTCOME_META[code];
                const stageRole = stageState.getOutcomeRole(code);
                const completedMeta = stageState.completedRecordsMap.get(code);
                const isCompletedLocked = stageRole === 'COMPLETED_LOCKED';
                const isNextEligible = stageRole === 'NEXT_ELIGIBLE';
                const isSelected = !isCompletedLocked && outcome === code;
                const buttonDisabled =
                  disabled || isSubmitting || stageState.isDealDoneCompleted || isCompletedLocked;

                const completedTooltip = isCompletedLocked
                  ? `${meta.popupLabel} completed${
                      completedMeta?.completedByName ? ` by ${completedMeta.completedByName}` : ''
                    }${
                      completedMeta?.completedAt
                        ? ` on ${new Date(completedMeta.completedAt).toLocaleString('en-IN')}`
                        : ''
                    } (Locked)`
                  : undefined;

                return (
                  <button
                    key={code}
                    type="button"
                    disabled={buttonDisabled}
                    aria-disabled={isCompletedLocked ? 'true' : undefined}
                    data-outcome-code={code}
                    data-stage-role={stageRole}
                    data-stage-state={
                      isCompletedLocked
                        ? 'locked'
                        : isNextEligible
                        ? 'next'
                        : stageRole === 'UPCOMING'
                        ? 'upcoming'
                        : 'available'
                    }
                    title={completedTooltip}
                    aria-pressed={isSelected}
                    onClick={() => handleOutcomeSelect(code)}
                    className={`min-h-[40px] px-2 sm:px-2.5 py-2 rounded-lg border text-left text-[11px] sm:text-xs font-semibold flex items-center gap-1.5 sm:gap-2 transition-all min-w-0 ${
                      isCompletedLocked
                        ? 'bg-slate-50 text-content-secondary border-edge cursor-not-allowed select-none'
                        : isSelected
                        ? `${meta.badgeCls} ring-2 ring-brand-primary/50 font-bold shadow-xs cursor-pointer`
                        : isNextEligible
                        ? 'bg-blue-50/60 text-content-primary border-blue-300 hover:bg-blue-50 cursor-pointer ring-1 ring-blue-200'
                        : 'bg-white text-content-secondary border-edge hover:bg-surface-subtle cursor-pointer'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dotCls}`} />
                    <span className="min-w-0 flex-1 whitespace-normal break-words leading-snug">{meta.popupLabel}</span>
                    {isCompletedLocked ? (
                      <span
                        data-testid={`outcome-locked-tag-${code}`}
                        aria-label="Completed"
                        title="Completed"
                        className="ml-auto inline-flex items-center justify-center text-emerald-600 shrink-0"
                      >
                        <Check className="w-4 h-4 stroke-[2.5]" />
                      </span>
                    ) : isNextEligible ? (
                      <span
                        data-testid={`outcome-next-tag-${code}`}
                        className="ml-auto px-1.5 py-0.5 rounded bg-blue-100 text-brand-primary text-[9px] font-bold shrink-0"
                      >
                        Next
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
            {stageState.highestCompletedIndex >= 0 && !stageState.isDealDoneCompleted && (
              <p
                data-testid="stage-wise-lock-hint"
                className="mt-1.5 text-[11px] text-content-muted flex items-center gap-1.5"
              >
                <Lock className="w-3 h-3 shrink-0 text-emerald-700" />
                <span>
                  Completed milestones are locked to preserve journey history; select the next stage or log an unsuccessful attempt.
                </span>
              </p>
            )}
          </div>

          {/* 3A. Conditional Commercial Fields: Negotiation */}
          {isNegotiationOutcome && (
            <div className="p-3.5 rounded-lg bg-violet-50/70 border border-violet-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-violet-950 flex items-center gap-1.5">
                  <Handshake className="w-4 h-4 text-violet-600" />
                  Negotiation Commercial Details
                </span>
                <span className="text-[11px] font-semibold text-violet-700 bg-violet-100 px-2 py-0.5 rounded">
                  Lead Stage Unchanged
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-violet-900 mb-1">
                    Quoted Price (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={quotedPrice}
                    onChange={(e) => setQuotedPrice(e.target.value)}
                    placeholder="e.g. 8500000"
                    className="w-full min-h-[40px] sm:min-h-0 p-2 sm:p-1.5 bg-white border border-violet-200 rounded text-xs text-content-primary"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-violet-900 mb-1">
                    Customer Offered Price (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={customerOfferedPrice}
                    onChange={(e) => setCustomerOfferedPrice(e.target.value)}
                    placeholder="e.g. 8000000"
                    className="w-full min-h-[40px] sm:min-h-0 p-2 sm:p-1.5 bg-white border border-violet-200 rounded text-xs text-content-primary"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-violet-900 mb-1">
                    Final Negotiated Amount (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={finalNegotiatedAmount}
                    onChange={(e) => setFinalNegotiatedAmount(e.target.value)}
                    placeholder="e.g. 8200000"
                    className="w-full min-h-[40px] sm:min-h-0 p-2 sm:p-1.5 bg-white border border-violet-200 rounded text-xs text-content-primary"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-violet-900 mb-1">
                  Payment Terms
                </label>
                <input
                  type="text"
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  placeholder="e.g. 20:80 CLP, 10% booking within 7 days"
                  className="w-full min-h-[40px] sm:min-h-0 p-2 sm:p-1.5 bg-white border border-violet-200 rounded text-xs text-content-primary"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-violet-900 mb-1">
                  Negotiation Remarks
                </label>
                <textarea
                  rows={2}
                  value={negotiationRemarks}
                  onChange={(e) => setNegotiationRemarks(e.target.value)}
                  placeholder="Key commercial terms, concessions, or approval notes..."
                  className="w-full p-2 bg-white border border-violet-200 rounded text-xs text-content-primary"
                />
              </div>
            </div>
          )}

          {/* 3B. Conditional Closure Reason */}
          {isClosureOutcome && (
            <div className="p-3.5 rounded-lg bg-red-50/70 border border-red-200 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-red-950 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-red-600" />
                  {FOLLOW_UP_OUTCOME_META[outcome]?.popupLabel} Reason
                </span>
                <span className="text-[11px] font-semibold text-red-700">
                  Closes active follow-ups automatically
                </span>
              </div>
              <select
                value={closureReason}
                onChange={(e) => setClosureReason(e.target.value)}
                required
                className="w-full min-h-[40px] sm:min-h-0 p-2 bg-white border border-red-200 rounded-lg text-xs text-content-primary font-medium"
              >
                <option value="">Select reason...</option>
                {getReasonsForOutcome(outcome).map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* 3C. Conditional Confirmation Fields: Deal Done */}
          {isDealDoneOutcome && (
            <div className="p-3.5 rounded-lg bg-emerald-50/80 border border-emerald-200 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-emerald-600" />
                  Deal Done Confirmation
                </span>
                <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded">
                  Journey Progress: 100%
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-emerald-900 mb-1">
                    Project Name
                  </label>
                  <input
                    type="text"
                    value={dealProject}
                    onChange={(e) => setDealProject(e.target.value)}
                    placeholder="e.g. Saya South X"
                    className="w-full min-h-[40px] sm:min-h-0 p-2 sm:p-1.5 bg-white border border-emerald-200 rounded text-xs text-content-primary"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-emerald-900 mb-1">
                    Property Type
                  </label>
                  <input
                    type="text"
                    value={dealPropertyType}
                    onChange={(e) => setDealPropertyType(e.target.value)}
                    placeholder="e.g. Residential 3BHK / Retail"
                    className="w-full min-h-[40px] sm:min-h-0 p-2 sm:p-1.5 bg-white border border-emerald-200 rounded text-xs text-content-primary"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-emerald-900 mb-1">
                    Final Deal Price (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={dealPrice}
                    onChange={(e) => setDealPrice(e.target.value)}
                    placeholder="e.g. 8200000"
                    className="w-full min-h-[40px] sm:min-h-0 p-2 sm:p-1.5 bg-white border border-emerald-200 rounded text-xs text-content-primary"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-emerald-900 mb-1">
                    Size / Unit
                  </label>
                  <input
                    type="text"
                    value={dealSize}
                    onChange={(e) => setDealSize(e.target.value)}
                    placeholder="e.g. 1650 sq.ft"
                    className="w-full min-h-[40px] sm:min-h-0 p-2 sm:p-1.5 bg-white border border-emerald-200 rounded text-xs text-content-primary"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 3D. Conditional Meeting Planned Details */}
          {isMeetingPlannedOutcome && (
            <div className="p-3.5 rounded-lg bg-emerald-50/60 border border-emerald-200 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-emerald-600" />
                  Meeting Schedule Details *
                </span>
                <span className="text-[11px] font-semibold text-emerald-700">
                  Syncs across Sales &amp; Manager
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="min-w-0">
                  <label className="block text-[11px] font-semibold text-emerald-900 mb-1">
                    Meeting Date *
                  </label>
                  <input
                    type="date"
                    value={meetingDate}
                    onChange={(e) => setMeetingDate(e.target.value)}
                    required
                    className="w-full min-w-0 max-w-full min-h-[40px] sm:min-h-0 p-2 sm:p-1.5 bg-white border border-emerald-200 rounded text-xs text-content-primary"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-[11px] font-semibold text-emerald-900 mb-1">
                    Meeting Time *
                  </label>
                  <input
                    type="time"
                    value={meetingTime}
                    onChange={(e) => setMeetingTime(e.target.value)}
                    required
                    className="w-full min-w-0 max-w-full min-h-[40px] sm:min-h-0 p-2 sm:p-1.5 bg-white border border-emerald-200 rounded text-xs text-content-primary"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-[11px] font-semibold text-emerald-900 mb-1">
                    Preferred Meeting Type
                  </label>
                  <select
                    value={meetingType}
                    onChange={(e) => setMeetingType(e.target.value)}
                    className="w-full min-h-[40px] sm:min-h-0 p-2 sm:p-1.5 bg-white border border-emerald-200 rounded text-xs text-content-primary"
                  >
                    <option value="Office Meeting">Office Meeting</option>
                    <option value="Client Location">Client Location</option>
                    <option value="Video / Online Meeting">Video / Online Meeting</option>
                    <option value="Cafe / External">Cafe / External</option>
                  </select>
                </div>
                <div className="min-w-0">
                  <label className="block text-[11px] font-semibold text-emerald-900 mb-1">
                    Meeting Location *
                  </label>
                  <input
                    type="text"
                    value={meetingLocation}
                    onChange={(e) => setMeetingLocation(e.target.value)}
                    required
                    placeholder="e.g. Corporate Office / Zoom / Client Office"
                    className="w-full min-h-[40px] sm:min-h-0 p-2 sm:p-1.5 bg-white border border-emerald-200 rounded text-xs text-content-primary"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 3E. Conditional Site Visit Planned Details */}
          {isSiteVisitPlannedOutcome && (
            <div className="p-3.5 rounded-lg bg-indigo-50/70 border border-indigo-200 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-indigo-600" />
                  Site Visit Schedule Details *
                </span>
                <span className="text-[11px] font-semibold text-indigo-700">
                  Syncs across Sales &amp; Manager
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="min-w-0">
                  <label className="block text-[11px] font-semibold text-indigo-900 mb-1">
                    Visit Date *
                  </label>
                  <input
                    type="date"
                    value={visitDate}
                    onChange={(e) => setVisitDate(e.target.value)}
                    required
                    className="w-full min-w-0 max-w-full min-h-[40px] sm:min-h-0 p-2 sm:p-1.5 bg-white border border-indigo-200 rounded text-xs text-content-primary"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-[11px] font-semibold text-indigo-900 mb-1">
                    Visit Time *
                  </label>
                  <input
                    type="time"
                    value={visitTime}
                    onChange={(e) => setVisitTime(e.target.value)}
                    required
                    className="w-full min-w-0 max-w-full min-h-[40px] sm:min-h-0 p-2 sm:p-1.5 bg-white border border-indigo-200 rounded text-xs text-content-primary"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-indigo-900 mb-1">
                  Visit Arrangement *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['SELF', 'WITH_MANAGER'] as const).map((arr) => (
                    <button
                      key={arr}
                      type="button"
                      onClick={() => {
                        setVisitArrangement(arr);
                        if (arr === 'SELF') setVisitManagerId('');
                      }}
                      className={`min-h-[40px] py-2 px-2.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        visitArrangement === arr
                          ? 'bg-brand-primary text-white border-brand-primary shadow-xs'
                          : 'bg-white text-content-secondary border-indigo-200 hover:bg-indigo-50/50'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>{arr === 'SELF' ? 'Self' : 'With Manager'}</span>
                    </button>
                  ))}
                </div>
              </div>

              {visitArrangement === 'WITH_MANAGER' && (
                <div>
                  <label className="block text-[11px] font-semibold text-indigo-900 mb-1">
                    Select Manager *
                  </label>
                  <select
                    value={visitManagerId}
                    onChange={(e) => setVisitManagerId(e.target.value)}
                    required
                    className="w-full min-h-[40px] sm:min-h-0 p-2 sm:p-1.5 bg-white border border-indigo-200 rounded text-xs text-content-primary"
                  >
                    <option value="">-- Select Manager --</option>
                    {managers.map((mgr) => (
                      <option key={mgr.id} value={mgr.id}>
                        {mgr.role === 'ADMIN' ? `Direct Admin — ${mgr.name}` : mgr.name} ({mgr.email})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-indigo-900 mb-1">
                  Visit Location *
                </label>
                <input
                  type="text"
                  value={visitLocation}
                  onChange={(e) => setVisitLocation(e.target.value)}
                  required
                  placeholder="e.g. Project Site Address, Tower 2, Whitefield"
                  className="w-full min-h-[40px] sm:min-h-0 p-2 sm:p-1.5 bg-white border border-indigo-200 rounded text-xs text-content-primary"
                />
              </div>
            </div>
          )}

          {/* Optional Call Duration */}
          {purpose === 'CALL' && (
            <div>
              <label className="text-xs font-semibold text-content-secondary mb-1.5 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-content-muted" />
                <span>Call Duration (Optional)</span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {DURATION_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      setDurationSeconds((prev) => (prev === preset.seconds ? undefined : preset.seconds))
                    }
                    className={`min-h-[40px] sm:min-h-[32px] px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer transition-colors ${
                      durationSeconds === preset.seconds
                        ? 'bg-blue-50 text-brand-primary border-blue-300'
                        : 'bg-white text-content-secondary border-edge hover:bg-surface-subtle'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Completion toggle + Lead Stage Preservation */}
          <div className="p-3 rounded-lg bg-slate-50 border border-edge space-y-2">
            <label className="flex items-start gap-2 text-xs text-content-primary cursor-pointer">
              <input
                type="checkbox"
                checked={markCompleted}
                onChange={(e) => setMarkCompleted(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded text-brand-primary"
              />
              <span>
                <strong className="block font-bold">Mark scheduled follow-up as Completed</strong>
                <span className="text-[11px] text-content-muted">
                  Call attempts (No Answer / Switched Off) remain pending unless explicitly completed or rescheduled.
                </span>
              </span>
            </label>
            <p className="text-[11px] text-brand-primary font-medium pl-6 break-words">
              Lead Stage remains unchanged unless updated in lead workflow.
              {lead.currentStage ? ` (Current: ${lead.currentStage})` : ''}
            </p>
          </div>

          {/* 4. Conditional Next Follow-up Date & Time */}
          {!isTerminalOutcome && !isMeetingPlannedOutcome && !isSiteVisitPlannedOutcome && (
            <div
              className={`p-3 rounded-lg border space-y-2 ${
                isCallbackRequired ? 'bg-amber-50/70 border-amber-300' : 'bg-surface-subtle/50 border-edge'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-content-primary">
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                  {isCallbackRequired
                    ? 'Next Follow-up Date & Time (Required) *'
                    : 'Next Follow-up Date & Time (Optional)'}
                </span>
                {!isCallbackRequired && nextFollowUpDate && (
                  <button
                    type="button"
                    onClick={() => setNextFollowUpDate('')}
                    className="min-h-[32px] px-1 text-[11px] font-semibold text-content-muted hover:text-status-danger cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="min-w-0">
                  <label className="block text-[11px] font-semibold text-content-secondary mb-1">
                    Next Follow-up Date
                  </label>
                  <input
                    type="date"
                    value={nextFollowUpDate}
                    onChange={(e) => {
                      hasUserInteractedRef.current = true;
                      setNextFollowUpDate(e.target.value);
                    }}
                    required={isCallbackRequired}
                    className="w-full min-w-0 max-w-full min-h-[40px] sm:min-h-[34px] p-2 sm:p-1.5 bg-white border border-edge rounded text-xs text-content-primary"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-[11px] font-semibold text-content-secondary mb-1">
                    Next Follow-up Time
                  </label>
                  <input
                    type="time"
                    value={nextFollowUpTime}
                    onChange={(e) => setNextFollowUpTime(e.target.value)}
                    required={isCallbackRequired}
                    className="w-full min-w-0 max-w-full min-h-[40px] sm:min-h-[34px] p-2 sm:p-1.5 bg-white border border-edge rounded text-xs text-content-primary"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Optional Stage Advance Toggle */}
          {showAdvanceToggle && (
            <label className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex items-start gap-2 text-xs text-emerald-950 cursor-pointer">
              <input
                type="checkbox"
                checked={advanceToMeeting}
                onChange={(e) => setAdvanceToMeeting(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded text-emerald-600"
              />
              <span>
                <strong className="block font-bold">Advance Lead to Step 2 (Meeting Plan)</strong>
                <span className="text-[11px] text-emerald-800">
                  Meeting Planned enables progression to Step 2 immediately.
                </span>
              </span>
            </label>
          )}

          {/* 5. Remarks / Customer Note */}
          <div>
            <label className="block text-xs font-semibold text-content-secondary mb-1">
              Customer Remarks / Interaction Note
            </label>
            <textarea
              value={notes}
              onChange={(e) => {
                hasUserInteractedRef.current = true;
                setNotes(e.target.value);
              }}
              rows={2}
              placeholder="e.g. Ringing no response, shared brochure, discussed 3BHK pricing, scheduled site visit..."
              className="w-full p-2.5 bg-surface-card border border-edge rounded-lg text-xs text-content-primary placeholder:text-content-muted focus:outline-hidden focus:ring-1 focus:ring-brand-primary"
            />
          </div>
        </fieldset>
        {!inlineMode && footerHistorySlot}
      </div>

      {/* 6. Submit / Cancel Footer */}
      <div
        className={
          inlineMode
            ? 'pt-3 border-t border-edge flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2'
            : 'px-4 sm:px-5 py-3.5 bg-white border-t border-edge flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 shrink-0'
        }
      >
        {onCancel && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onCancel}
            disabled={isSubmitting}
            className="w-full sm:w-auto min-h-[40px] justify-center"
          >
            Cancel
          </Button>
        )}
        <Button
          type="submit"
          size="sm"
          variant="primary"
          disabled={
            disabled ||
            isSubmitting ||
            stageState.isDealDoneCompleted ||
            stageState.lockedOutcomes.has(outcome)
          }
          icon={isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
          className="w-full sm:w-auto min-h-[40px] justify-center"
        >
          {isSubmitting
            ? 'Saving...'
            : stageState.isDealDoneCompleted
            ? 'Deal Done — Completed'
            : submitLabel || 'Save / Update'}
        </Button>
      </div>
    </form>
  );
};
