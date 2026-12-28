import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  TrendingUp,
  Lock,
  Handshake,
  ShieldAlert,
  Clock,
  User,
  Award,
} from 'lucide-react';
import { Button } from '../../../components/ui/Button.js';
import { enquiryService } from '../../../services/enquiry.service.js';
import {
  IEnquiry,
  IJourneyMilestoneRecord,
  JourneyMilestoneKey,
} from '../../../types/enquiry.types.js';
import { getWorkflowStageMeta } from '../../../utils/followUpOutcome.js';

export interface JourneyBreadcrumbMilestoneConfig {
  key: JourneyMilestoneKey;
  label: string;
  percentage: number;
}

export const CUSTOMER_JOURNEY_BREADCRUMB_MILESTONES: ReadonlyArray<JourneyBreadcrumbMilestoneConfig> =
  [
    { key: 'CONNECTED', label: 'Connected & Discussed', percentage: 10 },
    { key: 'DETAILS_SHARED', label: 'Details Shared', percentage: 20 },
    { key: 'MEETING_SCHEDULED', label: 'Meeting Planned', percentage: 30 },
    { key: 'SITE_VISIT_PLANNED', label: 'Site Visit Planned', percentage: 40 },
    { key: 'MEETING_DONE', label: 'Meeting Done', percentage: 40 },
    { key: 'SITE_VISIT_COMPLETED', label: 'Site Visit Done', percentage: 60 },
    { key: 'DEAL_DONE', label: 'Deal Done', percentage: 100 },
  ];

export type BreadcrumbStepVisualState = 'COMPLETED' | 'CURRENT' | 'SKIPPED' | 'UPCOMING';

export interface DerivedJourneyStepView {
  key: JourneyMilestoneKey;
  label: string;
  percentage: number;
  state: BreadcrumbStepVisualState;
  record?: IJourneyMilestoneRecord;
}

export interface DerivedCustomerJourneyView {
  progressPercent: number;
  currentStageLabel: string;
  nextMilestone: JourneyBreadcrumbMilestoneConfig | null;
  steps: DerivedJourneyStepView[];
  completedRecords: IJourneyMilestoneRecord[];
  hasNegotiationStatus: boolean;
}

export interface JourneyHistorySupplement {
  activities?: Array<{
    type?: string;
    outcome?: string;
    performedBy?: unknown;
    performedByName?: string;
    createdByName?: string;
    createdAt?: string;
    metadata?: Record<string, unknown>;
  }>;
  followUps?: Array<{
    status?: string;
    outcome?: string;
    notes?: string;
    completedAt?: string;
    updatedAt?: string;
    followUpDate?: string;
    createdAt?: string;
    assignedTo?: string | { name?: string } | null;
  }>;
}

const MILESTONE_CONFIG_BY_KEY = new Map<JourneyMilestoneKey, JourneyBreadcrumbMilestoneConfig>(
  CUSTOMER_JOURNEY_BREADCRUMB_MILESTONES.map((m) => [m.key, m])
);

function resolveActivityMilestoneKey(act: {
  type?: string;
  outcome?: string;
  metadata?: Record<string, unknown>;
}): JourneyMilestoneKey | null {
  let code =
    (typeof act?.outcome === 'string' ? act.outcome : undefined) ||
    (typeof act?.metadata?.outcome === 'string' ? (act.metadata.outcome as string) : undefined);

  if (!code) {
    switch (act?.type) {
      case 'MEETING_PLANNED':
        code = 'MEETING_SCHEDULED';
        break;
      case 'MEETING_COMPLETED':
        code = 'MEETING_DONE';
        break;
      case 'SITE_VISIT_PLANNED':
        code = 'SITE_VISIT_PLANNED';
        break;
      case 'SITE_VISIT_COMPLETED':
        code = 'SITE_VISIT_COMPLETED';
        break;
      case 'DEAL_COMPLETED':
        code = 'DEAL_DONE';
        break;
      default:
        break;
    }
  }

  const normalized = typeof code === 'string' ? (code.trim().toUpperCase() as JourneyMilestoneKey) : null;
  return normalized && MILESTONE_CONFIG_BY_KEY.has(normalized) ? normalized : null;
}

/**
 * Derives permanent forward-only milestone UI states strictly from saved database fields
 * and (when earlier steps are missing from a partially backfilled array) saved journey history.
 */
export function deriveCustomerJourneyView(
  lead: IEnquiry,
  supplement?: JourneyHistorySupplement
): DerivedCustomerJourneyView {
  const completedMap = new Map<JourneyMilestoneKey, IJourneyMilestoneRecord>();
  const savedRecords = Array.isArray(lead.journeyMilestones) ? lead.journeyMilestones : [];

  for (const rec of savedRecords) {
    if (rec?.key && !completedMap.has(rec.key)) {
      completedMap.set(rec.key, { ...rec });
    }
  }

  // Fallback ONLY for legacy unhydrated enquiries that carry scalar journeyProgress without array history
  const scalarPct = typeof lead.journeyProgress === 'number' ? lead.journeyProgress : 0;
  if (completedMap.size === 0 && (scalarPct > 0 || lead.dealDone?.isConfirmed)) {
    const matchedConfig =
      lead.dealDone?.isConfirmed
        ? CUSTOMER_JOURNEY_BREADCRUMB_MILESTONES[6]
        : CUSTOMER_JOURNEY_BREADCRUMB_MILESTONES.find(
            (m) =>
              lead.journeyProgressStage &&
              m.label.toLowerCase() === lead.journeyProgressStage.trim().toLowerCase()
          ) || CUSTOMER_JOURNEY_BREADCRUMB_MILESTONES.find((m) => m.percentage === scalarPct);

    if (matchedConfig) {
      completedMap.set(matchedConfig.key, {
        key: matchedConfig.key,
        label: matchedConfig.label,
        percentage: matchedConfig.percentage,
        completedAt:
          lead.journeyProgressUpdatedAt ||
          lead.lastFollowUpAt ||
          lead.updatedAt ||
          lead.createdAt,
        completedByName:
          typeof lead.assignedTo === 'object' && lead.assignedTo !== null
            ? lead.assignedTo.name
            : lead.assignedToName,
      });
    }
  }

  // Reconcile genuinely completed milestones from saved activity/follow-up history
  // only up to the persisted progress ceiling (never marking genuinely skipped steps as completed).
  if (supplement && (Array.isArray(supplement.activities) || Array.isArray(supplement.followUps))) {
    const activities = Array.isArray(supplement.activities) ? supplement.activities : [];
    const followUps = Array.isArray(supplement.followUps) ? supplement.followUps : [];

    let latestCorrectionMs = 0;
    let retainedByCorrection: Set<string> | null = null;
    for (const act of activities) {
      if (act?.type === 'JOURNEY_MILESTONE_CORRECTED') {
        const ts = act.createdAt ? new Date(act.createdAt).getTime() : 0;
        if (!isNaN(ts) && ts >= latestCorrectionMs) {
          latestCorrectionMs = ts;
          const retained = act.metadata?.retainedMilestones;
          retainedByCorrection = Array.isArray(retained)
            ? new Set(retained.map((k) => String(k)))
            : null;
        }
      }
    }

    let maxPersistedPct = scalarPct;
    completedMap.forEach((rec) => {
      maxPersistedPct = Math.max(maxPersistedPct, rec.percentage || 0);
    });

    interface CandidateEvent {
      config: JourneyBreadcrumbMilestoneConfig;
      timestampMs: number;
      completedAt: string;
      completedByName?: string;
    }

    const candidates: CandidateEvent[] = [];

    for (const act of activities) {
      const key = resolveActivityMilestoneKey(act);
      if (!key) continue;
      const cfg = MILESTONE_CONFIG_BY_KEY.get(key);
      if (!cfg || cfg.percentage > maxPersistedPct) continue;
      const ts = act.createdAt ? new Date(act.createdAt).getTime() : 0;
      if (isNaN(ts) || ts <= 0) continue;
      if (latestCorrectionMs > 0 && ts < latestCorrectionMs && retainedByCorrection && !retainedByCorrection.has(key)) {
        continue;
      }
      candidates.push({
        config: cfg,
        timestampMs: ts,
        completedAt: act.createdAt!,
        completedByName: act.performedByName || act.createdByName || undefined,
      });
    }

    for (const task of followUps) {
      if (String(task?.status || '').toUpperCase() !== 'COMPLETED') continue;
      if (task?.notes === 'System initialized pending follow-up task') continue;
      const rawOutcome = typeof task?.outcome === 'string' ? (task.outcome.trim().toUpperCase() as JourneyMilestoneKey) : null;
      const cfg = rawOutcome ? MILESTONE_CONFIG_BY_KEY.get(rawOutcome) : undefined;
      if (!cfg || cfg.percentage > maxPersistedPct) continue;
      const rawTs = task.completedAt || task.followUpDate || task.createdAt || task.updatedAt;
      const ts = rawTs ? new Date(rawTs).getTime() : 0;
      if (isNaN(ts) || ts <= 0) continue;
      if (latestCorrectionMs > 0 && ts < latestCorrectionMs && retainedByCorrection && !retainedByCorrection.has(cfg.key)) {
        continue;
      }
      const actorName =
        typeof task.assignedTo === 'object' && task.assignedTo !== null
          ? task.assignedTo.name
          : undefined;
      candidates.push({
        config: cfg,
        timestampMs: ts,
        completedAt: rawTs!,
        completedByName: actorName || undefined,
      });
    }

    candidates.sort((a, b) => a.timestampMs - b.timestampMs);

    let highestPctSeen = 0;
    for (const evt of candidates) {
      const existing = completedMap.get(evt.config.key);
      if (existing) {
        highestPctSeen = Math.max(highestPctSeen, existing.percentage || evt.config.percentage);
        if (!existing.completedByName && evt.completedByName) {
          completedMap.set(evt.config.key, {
            ...existing,
            completedByName: evt.completedByName,
          });
        }
        continue;
      }
      if (evt.config.percentage < highestPctSeen) {
        continue;
      }
      highestPctSeen = Math.max(highestPctSeen, evt.config.percentage);
      completedMap.set(evt.config.key, {
        key: evt.config.key,
        label: evt.config.label,
        percentage: evt.config.percentage,
        completedAt: evt.completedAt,
        completedByName: evt.completedByName,
      });
    }
  }

  let maxRecordPct = 0;
  let highestCompletedIndex = -1;
  CUSTOMER_JOURNEY_BREADCRUMB_MILESTONES.forEach((m, idx) => {
    const rec = completedMap.get(m.key);
    if (rec) {
      maxRecordPct = Math.max(maxRecordPct, rec.percentage || m.percentage);
      highestCompletedIndex = Math.max(highestCompletedIndex, idx);
    }
  });

  const progressPercent = Math.max(0, Math.min(100, Math.max(scalarPct, maxRecordPct)));
  const isJourneyComplete = progressPercent >= 100 || completedMap.has('DEAL_DONE');

  // Identify the immediate next milestone after the highest permanently completed milestone
  let currentTargetIndex = -1;
  if (!isJourneyComplete) {
    if (highestCompletedIndex === -1) {
      currentTargetIndex = 0;
    } else {
      const nextIdx = CUSTOMER_JOURNEY_BREADCRUMB_MILESTONES.findIndex((m, idx) => {
        if (completedMap.has(m.key)) return false;
        // Both Site Visit Planned and Meeting Done share 40%; once Meeting Done is completed,
        // the next forward milestone is Site Visit Done (60%) unless Site Visit Planned is also unreached before 40%.
        if (highestCompletedIndex === 4 && idx < 5) return false;
        return idx > highestCompletedIndex;
      });
      currentTargetIndex = nextIdx;
    }
  }

  const steps: DerivedJourneyStepView[] = CUSTOMER_JOURNEY_BREADCRUMB_MILESTONES.map((m, idx) => {
    const record = completedMap.get(m.key);
    let state: BreadcrumbStepVisualState = 'UPCOMING';
    if (record) {
      state = 'COMPLETED';
    } else if (idx === currentTargetIndex) {
      state = 'CURRENT';
    } else if (highestCompletedIndex > idx) {
      state = 'SKIPPED';
    }
    return {
      key: m.key,
      label: m.label,
      percentage: m.percentage,
      state,
      record,
    };
  });

  const latestCompletedStep =
    highestCompletedIndex >= 0 ? CUSTOMER_JOURNEY_BREADCRUMB_MILESTONES[highestCompletedIndex] : null;
  const currentStageLabel =
    lead.journeyProgressStage ||
    latestCompletedStep?.label ||
    (progressPercent === 0 ? 'Initial Enquiry' : `${progressPercent}% Completed`);

  const nextMilestone =
    currentTargetIndex >= 0 ? CUSTOMER_JOURNEY_BREADCRUMB_MILESTONES[currentTargetIndex] : null;

  const neg = lead.negotiation;
  const hasNegotiationStatus = Boolean(
    lead.lastFollowUpOutcome === 'NEGOTIATION' ||
      (neg &&
        (neg.quotedPrice !== undefined ||
          neg.customerOfferedPrice !== undefined ||
          neg.finalNegotiatedAmount !== undefined ||
          Boolean(neg.paymentTerms?.trim()) ||
          Boolean(neg.remarks?.trim())))
  );

  return {
    progressPercent,
    currentStageLabel,
    nextMilestone,
    steps,
    completedRecords: Array.from(completedMap.values()),
    hasNegotiationStatus,
  };
}

function formatMilestoneTimestamp(raw?: string): string {
  if (!raw) return '';
  const d = new Date(raw);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatInrAmount(val?: number): string {
  if (val === undefined || val === null || isNaN(Number(val))) return 'Not set';
  return `₹${Number(val).toLocaleString('en-IN')}`;
}

export interface CustomerJourneyBreadcrumbProps {
  lead: IEnquiry;
  userRole?: string;
  onCorrected?: () => void;
}

export const CustomerJourneyBreadcrumb: React.FC<CustomerJourneyBreadcrumbProps> = ({
  lead,
  userRole,
  onCorrected,
}) => {
  const [historySupplement, setHistorySupplement] = useState<JourneyHistorySupplement | undefined>(
    undefined
  );
  const baseView = useMemo(() => deriveCustomerJourneyView(lead), [lead]);
  const resolvedLeadId = lead.id || lead._id;
  const needsHistoryHydration = useMemo(
    () =>
      Boolean(resolvedLeadId) &&
      baseView.progressPercent > 0 &&
      (baseView.steps.some((s) => s.state === 'SKIPPED') ||
        baseView.steps.some((s) => s.state === 'COMPLETED' && !s.record?.completedByName)),
    [resolvedLeadId, baseView]
  );

  useEffect(() => {
    let isCancelled = false;
    if (!needsHistoryHydration || !resolvedLeadId) {
      setHistorySupplement(undefined);
      return () => {
        isCancelled = true;
      };
    }

    const hydrateHistory = async () => {
      try {
        const [firstActRes, followUpsRes] = await Promise.all([
          enquiryService.getActivities(resolvedLeadId, { page: 1, limit: 100 }),
          enquiryService.getFollowUps(resolvedLeadId),
        ]);

        const allActivities: any[] =
          firstActRes.success && Array.isArray(firstActRes.data?.activities)
            ? [...firstActRes.data.activities]
            : [];

        const totalPages = Math.min(5, firstActRes.data?.pagination?.totalPages ?? 1);
        if (totalPages > 1) {
          const extraPages = await Promise.all(
            Array.from({ length: totalPages - 1 }, (_, i) =>
              enquiryService.getActivities(resolvedLeadId, { page: i + 2, limit: 100 })
            )
          );
          for (const pageRes of extraPages) {
            if (pageRes.success && Array.isArray(pageRes.data?.activities)) {
              allActivities.push(...pageRes.data.activities);
            }
          }
        }

        const followUps: any[] =
          followUpsRes.success && Array.isArray(followUpsRes.data?.followUps)
            ? followUpsRes.data.followUps
            : [];

        if (!isCancelled) {
          setHistorySupplement({ activities: allActivities, followUps });
        }
      } catch {
        if (!isCancelled) {
          setHistorySupplement(undefined);
        }
      }
    };

    void hydrateHistory();

    return () => {
      isCancelled = true;
    };
  }, [
    needsHistoryHydration,
    resolvedLeadId,
    lead.updatedAt,
    lead.journeyProgress,
    lead.journeyMilestones?.length,
  ]);

  const view = useMemo(
    () => deriveCustomerJourneyView(lead, historySupplement),
    [lead, historySupplement]
  );
  const [isCorrectionOpen, setIsCorrectionOpen] = useState<boolean>(false);
  const [targetMilestoneKey, setTargetMilestoneKey] = useState<string>('');
  const [correctionReason, setCorrectionReason] = useState<string>('');
  const [correctionError, setCorrectionError] = useState<string | null>(null);
  const [isSubmittingCorrection, setIsSubmittingCorrection] = useState<boolean>(false);

  const stageMeta = getWorkflowStageMeta(lead.currentStage);

  const handleOpenAdminCorrection = () => {
    setCorrectionError(null);
    setCorrectionReason('');
    setTargetMilestoneKey('');
    setIsCorrectionOpen(true);
  };

  const handleSubmitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead.id || isSubmittingCorrection) return;
    if (!correctionReason.trim()) {
      setCorrectionError('Mandatory audit reason is required.');
      return;
    }

    setCorrectionError(null);
    setIsSubmittingCorrection(true);
    try {
      const targetKey = targetMilestoneKey
        ? (targetMilestoneKey as JourneyMilestoneKey)
        : null;
      const res = await enquiryService.correctJourneyProgress(lead.id, {
        targetMilestoneKey: targetKey,
        reason: correctionReason.trim(),
      });
      if (!res.success) {
        setCorrectionError(res.message || 'Failed to correct journey milestone.');
        return;
      }
      setIsCorrectionOpen(false);
      onCorrected?.();
    } catch (err: unknown) {
      setCorrectionError(
        err instanceof Error ? err.message : 'Network error correcting milestone.'
      );
    } finally {
      setIsSubmittingCorrection(false);
    }
  };

  return (
    <div
      data-testid="customer-journey-breadcrumb"
      className="hidden md:block bg-surface-card border border-edge rounded-card shadow-xs overflow-hidden"
    >
      {/* Top Header Strip */}
      <div className="px-4 sm:px-5 py-3.5 bg-slate-50/80 border-b border-edge flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 min-w-0 max-w-full">
          <TrendingUp className="w-4 h-4 text-brand-primary shrink-0" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-content-primary">
            Customer Journey Progress
          </h2>
          <span
            data-testid="journey-progress-percentage-badge"
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold border max-w-full break-words ${
              view.progressPercent >= 100
                ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                : view.progressPercent > 0
                ? 'bg-blue-50 text-brand-primary border-blue-200'
                : 'bg-slate-100 text-slate-600 border-slate-300'
            }`}
          >
            {view.progressPercent}% Complete
          </span>
          <span className="text-xs font-semibold text-content-secondary min-w-0 break-words">
            Current: <strong className="text-content-primary">{view.currentStageLabel}</strong>
          </span>
          {view.nextMilestone && (
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-50/70 text-blue-800 border border-blue-200 max-w-full break-words">
              Next Milestone: {view.nextMilestone.label} ({view.nextMilestone.percentage}%)
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
          {view.hasNegotiationStatus && (
            <span
              data-testid="negotiation-commercial-badge"
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-violet-50 text-violet-800 border border-violet-300 max-w-full break-words"
              title="Negotiation is tracked as a commercial status without changing Lead Stage"
            >
              <Handshake className="w-3 h-3 text-violet-600 shrink-0" />
              <span>Commercial Status: Negotiation Active</span>
            </span>
          )}
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 max-w-full break-words"
            title="Completed milestones remain permanently saved and cannot move backward through ordinary follow-ups"
          >
            <Lock className="w-2.5 h-2.5 shrink-0" />
            <span>Permanent Forward-Only</span>
          </span>

          {userRole === 'ADMIN' && view.progressPercent > 0 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleOpenAdminCorrection}
              data-testid="admin-journey-correct-btn"
              className="text-[11px] py-1 px-2.5 min-h-[40px] sm:min-h-[32px] border-amber-300 text-amber-800 hover:bg-amber-50 font-semibold"
            >
              Admin Correction
            </Button>
          )}
        </div>
      </div>

      {/* Connecting Progress Track + 7 Horizontal Milestones */}
      <div className="p-4 sm:p-5 space-y-4">
        {/* Continuous Horizontal Progress Track */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-content-muted">
            <span>Customer Milestone Progression</span>
            
          </div>
          <div className="w-full h-2.5 rounded-full overflow-hidden bg-slate-100">
            <div
              data-testid="journey-progress-bar-fill"
              className={`h-full rounded-full transition-all duration-300 ${
                view.progressPercent >= 100
                  ? 'bg-emerald-600'
                  : 'bg-linear-to-r from-emerald-500 via-brand-primary to-blue-500'
              }`}
              style={{ width: `${view.progressPercent}%` }}
            />
          </div>
        </div>

        {/* Responsive Vertical/2-Col Mobile Timeline + 7-Step Horizontal Breadcrumb on md+ */}
        <div className="relative md:overflow-x-auto md:pb-1 custom-scrollbar">
          {/* Desktop Connecting Line Behind Milestone Circles */}
          <div
            aria-hidden="true"
            className="hidden lg:block absolute top-6 left-[7%] right-[7%] h-0.5 bg-slate-200 z-0"
          />

          <ol
            data-testid="journey-milestones-list"
            className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-7 lg:grid-cols-7 md:min-w-[700px] lg:min-w-0 gap-2 sm:gap-2.5 relative z-10"
          >
            {view.steps.map((step, idx) => {
              const isCompleted = step.state === 'COMPLETED';
              const isCurrent = step.state === 'CURRENT';
              const isSkipped = step.state === 'SKIPPED';

              const cardClasses = isCompleted
                ? 'bg-emerald-50/80 border-emerald-300 text-emerald-950'
                : isCurrent
                ? 'bg-blue-50 border-blue-400 ring-2 ring-blue-500/20 text-blue-950 shadow-xs'
                : isSkipped
                ? 'bg-slate-50/60 border-slate-200/80 text-slate-400'
                : 'bg-slate-50 border-slate-200 text-slate-600';

              const circleClasses = isCompleted
                ? 'bg-emerald-600 text-white border-emerald-600'
                : isCurrent
                ? 'bg-brand-primary text-white border-brand-primary ring-4 ring-blue-100'
                : isSkipped
                ? 'bg-slate-100 text-slate-400 border-slate-300'
                : 'bg-white text-slate-500 border-slate-300';

              const statusPill = isCompleted ? (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  Completed
                </span>
              ) : isCurrent ? (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-300">
                  Current Step
                </span>
              ) : isSkipped ? (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
                  Optional / Skipped
                </span>
              ) : (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-white text-slate-500 border border-slate-200">
                  Upcoming
                </span>
              );

              const formattedAt = formatMilestoneTimestamp(step.record?.completedAt);

              return (
                <li
                  key={step.key}
                  data-testid={`journey-milestone-${step.key}`}
                  data-milestone-state={step.state}
                  className={`min-w-0 p-2.5 rounded-lg border flex flex-col justify-between gap-2 transition-colors ${cardClasses}`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className={`w-6 h-6 rounded-full border flex items-center justify-center text-[11px] font-bold shrink-0 ${circleClasses}`}
                    >
                      {isCompleted ? (
                        <Check className="w-3.5 h-3.5" aria-label="Completed check" />
                      ) : step.key === 'DEAL_DONE' && isCurrent ? (
                        <Award className="w-3.5 h-3.5" />
                      ) : (
                        idx + 1
                      )}
                    </span>
                    <span
                      className={`text-[11px] font-extrabold ${
                        isCompleted
                          ? 'text-emerald-700'
                          : isCurrent
                          ? 'text-brand-primary'
                          : 'text-slate-400'
                      }`}
                    >
                      {step.percentage}%
                    </span>
                  </div>

                  <div className="space-y-1 min-w-0">
                    <p className="text-xs font-bold leading-snug break-words">{step.label}</p>
                    <div className="max-w-full">{statusPill}</div>
                  </div>

                  {isCompleted && (formattedAt || step.record?.completedByName) && (
                    <div className="pt-1.5 border-t border-emerald-200/70 space-y-0.5 text-[10px] text-emerald-800">
                      {formattedAt && (
                        <div className="flex items-center gap-1 truncate" title={formattedAt}>
                          <Clock className="w-2.5 h-2.5 shrink-0" />
                          <span className="truncate">{formattedAt}</span>
                        </div>
                      )}
                      {step.record?.completedByName && (
                        <div
                          className="flex items-center gap-1 truncate font-medium"
                          title={`Completed by ${step.record.completedByName}`}
                        >
                          <User className="w-2.5 h-2.5 shrink-0" />
                          <span className="truncate">{step.record.completedByName}</span>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        {/* Separate Commercial Status: Negotiation Details (Never alters Lead Stage) */}
        {view.hasNegotiationStatus && (
          <div
            data-testid="negotiation-commercial-panel"
            className="p-3.5 rounded-lg bg-violet-50/80 border border-violet-200 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Handshake className="w-4 h-4 text-violet-700 shrink-0" />
                <span className="text-xs font-bold text-violet-950 break-words">
                  Commercial Activity Status: Negotiation
                </span>
              </div>
              <span className="inline-flex flex-wrap items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-semibold bg-white text-violet-900 border border-violet-200 max-w-full break-words">
                Lead Stage Unchanged: <strong>{stageMeta.label}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
              <div className="p-2 rounded bg-white border border-violet-100 min-w-0 break-words">
                <span className="block text-[10px] font-bold uppercase text-violet-700">
                  Quoted Amount
                </span>
                <span className="font-bold text-slate-900">
                  {formatInrAmount(lead.negotiation?.quotedPrice)}
                </span>
              </div>
              <div className="p-2 rounded bg-white border border-violet-100 min-w-0 break-words">
                <span className="block text-[10px] font-bold uppercase text-violet-700">
                  Offered Amount
                </span>
                <span className="font-bold text-slate-900">
                  {formatInrAmount(lead.negotiation?.customerOfferedPrice)}
                </span>
              </div>
              <div className="p-2 rounded bg-white border border-violet-100 min-w-0 break-words">
                <span className="block text-[10px] font-bold uppercase text-violet-700">
                  Final Negotiated Amount
                </span>
                <span className="font-extrabold text-violet-900">
                  {formatInrAmount(lead.negotiation?.finalNegotiatedAmount)}
                </span>
              </div>
              <div className="p-2 rounded bg-white border border-violet-100 min-w-0 break-words">
                <span className="block text-[10px] font-bold uppercase text-violet-700">
                  Payment Terms
                </span>
                <span className="font-semibold text-slate-800">
                  {lead.negotiation?.paymentTerms || 'Not specified'}
                </span>
              </div>
            </div>

            {(lead.negotiation?.remarks || lead.negotiation?.updatedByName) && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-violet-900 pt-1">
                {lead.negotiation?.remarks && (
                  <p className="font-medium min-w-0 break-words">
                    <span className="font-bold">Negotiation Remarks:</span> {lead.negotiation.remarks}
                  </p>
                )}
                {lead.negotiation?.updatedByName && (
                  <span className="text-violet-700 sm:ml-auto break-words">
                    Recorded by {lead.negotiation.updatedByName}
                    {lead.negotiation?.updatedAt
                      ? ` · ${formatMilestoneTimestamp(lead.negotiation.updatedAt)}`
                      : ''}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Admin-Only Audited Milestone Correction Modal */}
      {isCorrectionOpen && userRole === 'ADMIN' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs overflow-y-auto"
          role="dialog"
          aria-modal="true"
          data-testid="admin-journey-correction-modal"
        >
          <div className="bg-white border border-edge rounded-card shadow-dropdown max-w-md w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-amber-50 text-amber-700 rounded-lg shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Admin Milestone Correction
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Correct an accidentally logged journey milestone for{' '}
                  <strong>{lead.name}</strong>. This administrative override records a permanent
                  audit log entry.
                </p>
              </div>
            </div>

            {correctionError && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-700 font-medium">
                {correctionError}
              </div>
            )}

            <form onSubmit={handleSubmitCorrection} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Target Valid Milestone
                </label>
                <select
                  value={targetMilestoneKey}
                  onChange={(e) => setTargetMilestoneKey(e.target.value)}
                  className="w-full p-2.5 border border-slate-300 rounded-lg text-xs text-slate-900 bg-white"
                  data-testid="admin-correction-target-select"
                >
                  <option value="">0% — Reset to Initial Enquiry (No Completed Milestones)</option>
                  {CUSTOMER_JOURNEY_BREADCRUMB_MILESTONES.map((m) => (
                    <option key={m.key} value={m.key}>
                      {m.percentage}% — {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mandatory Audit Reason <span className="text-red-600">*</span>
                </label>
                <textarea
                  rows={3}
                  value={correctionReason}
                  onChange={(e) => setCorrectionReason(e.target.value)}
                  required
                  placeholder="Explain why this milestone correction is authorized (e.g., Agent selected Deal Done by mistake before site visit)..."
                  className="w-full p-2.5 border border-slate-300 rounded-lg text-xs text-slate-900"
                  data-testid="admin-correction-reason-input"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-2 border-t border-edge">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setIsCorrectionOpen(false)}
                  disabled={isSubmittingCorrection}
                  className="w-full sm:w-auto min-h-[40px]"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  variant="primary"
                  disabled={isSubmittingCorrection || !correctionReason.trim()}
                  className="w-full sm:w-auto min-h-[40px] bg-amber-600 hover:bg-amber-700 text-white"
                  data-testid="admin-correction-submit-btn"
                >
                  {isSubmittingCorrection ? 'Saving Correction...' : 'Confirm Audited Correction'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
