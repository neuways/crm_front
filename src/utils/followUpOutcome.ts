import {
  FollowUpOutcome,
  IEnquiry,
  IJourneyMilestoneRecord,
  JourneyMilestoneKey,
  WorkflowStage,
} from "../types/enquiry.types.js";

export interface FollowUpOutcomeMeta {
  value: FollowUpOutcome;
  label: string;
  popupLabel: string;
  shortLabel: string;
  badgeCls: string;
  dotCls: string;
}

export const FOLLOW_UP_OUTCOME_META: Record<
  FollowUpOutcome,
  FollowUpOutcomeMeta
> = {
  NO_ANSWER: {
    value: "NO_ANSWER",
    label: "No Answer / Busy",
    popupLabel: "No Answer",
    shortLabel: "No Answer / Busy",
    badgeCls: "bg-orange-50 text-orange-800 border-orange-200",
    dotCls: "bg-orange-500",
  },
  SWITCHED_OFF: {
    value: "SWITCHED_OFF",
    label: "Switched Off / Not Reachable",
    popupLabel: "Switched Off / Not Reachable",
    shortLabel: "Switched Off",
    badgeCls: "bg-rose-50 text-rose-800 border-rose-200",
    dotCls: "bg-rose-500",
  },
  CALL_BACK_REQUESTED: {
    value: "CALL_BACK_REQUESTED",
    label: "Call Back Requested",
    popupLabel: "Call Back Requested",
    shortLabel: "Call Back",
    badgeCls: "bg-amber-50 text-amber-800 border-amber-200",
    dotCls: "bg-amber-500",
  },
  CONNECTED: {
    value: "CONNECTED",
    label: "Connected & Discussed",
    popupLabel: "Connected & Discussed",
    shortLabel: "Connected",
    badgeCls: "bg-blue-50 text-blue-800 border-blue-200",
    dotCls: "bg-blue-500",
  },
  DETAILS_SHARED: {
    value: "DETAILS_SHARED",
    label: "Details Shared",
    popupLabel: "Details Shared",
    shortLabel: "Details Shared",
    badgeCls: "bg-cyan-50 text-cyan-800 border-cyan-200",
    dotCls: "bg-cyan-500",
  },
  MEETING_SCHEDULED: {
    value: "MEETING_SCHEDULED",
    label: "Meeting Agreed",
    popupLabel: "Meeting Planned",
    shortLabel: "Meeting Agreed",
    badgeCls: "bg-emerald-50 text-emerald-800 border-emerald-200",
    dotCls: "bg-emerald-600",
  },
  SITE_VISIT_PLANNED: {
    value: "SITE_VISIT_PLANNED",
    label: "Site Visit Planned",
    popupLabel: "Site Visit Planned",
    shortLabel: "Visit Planned",
    badgeCls: "bg-indigo-50 text-indigo-800 border-indigo-200",
    dotCls: "bg-indigo-600",
  },
  MEETING_DONE: {
    value: "MEETING_DONE",
    label: "Meeting Done",
    popupLabel: "Meeting Done",
    shortLabel: "Meeting Done",
    badgeCls: "bg-teal-50 text-teal-800 border-teal-200",
    dotCls: "bg-teal-600",
  },
  SITE_VISIT_COMPLETED: {
    value: "SITE_VISIT_COMPLETED",
    label: "Site Visit Completed",
    popupLabel: "Site Visit Done",
    shortLabel: "Site Visit Done",
    badgeCls: "bg-purple-50 text-purple-800 border-purple-200",
    dotCls: "bg-purple-600",
  },
  NOT_INTERESTED: {
    value: "NOT_INTERESTED",
    label: "Not Interested / Lost",
    popupLabel: "Not Interested",
    shortLabel: "Not Interested",
    badgeCls: "bg-red-50 text-red-700 border-red-200",
    dotCls: "bg-red-500",
  },
  JUNK: {
    value: "JUNK",
    label: "Junk",
    popupLabel: "Junk",
    shortLabel: "Junk",
    badgeCls: "bg-slate-100 text-slate-700 border-slate-300",
    dotCls: "bg-slate-600",
  },
  DEAL_LOST: {
    value: "DEAL_LOST",
    label: "Deal Lost",
    popupLabel: "Deal Lost",
    shortLabel: "Deal Lost",
    badgeCls: "bg-red-100 text-red-800 border-red-300",
    dotCls: "bg-red-700",
  },
  NEGOTIATION: {
    value: "NEGOTIATION",
    label: "Negotiation",
    popupLabel: "Negotiation",
    shortLabel: "Negotiation",
    badgeCls: "bg-violet-50 text-violet-800 border-violet-300",
    dotCls: "bg-violet-600",
  },
  DEAL_DONE: {
    value: "DEAL_DONE",
    label: "Deal Done",
    popupLabel: "Deal Done",
    shortLabel: "Deal Done",
    badgeCls: "bg-emerald-100 text-emerald-900 border-emerald-300",
    dotCls: "bg-emerald-700",
  },
  BOOKED_OUTER_SIDE: {
    value: "BOOKED_OUTER_SIDE",
    label: "Booked in Outer Side",
    popupLabel: "Booked in Outer Side",
    shortLabel: "Outer Side",
    badgeCls: "bg-yellow-50 text-yellow-800 border-yellow-300",
    dotCls: "bg-yellow-600",
  },
  OTHER: {
    value: "OTHER",
    label: "Other",
    popupLabel: "Other",
    shortLabel: "Other",
    badgeCls: "bg-slate-100 text-slate-700 border-slate-200",
    dotCls: "bg-slate-500",
  },
};

export const QUICK_ACTIVITY_OUTCOMES: FollowUpOutcome[] = [
  "NO_ANSWER",
  "SWITCHED_OFF",
  "CALL_BACK_REQUESTED",
  "CONNECTED",
  "DETAILS_SHARED",
  "MEETING_SCHEDULED",
  "SITE_VISIT_PLANNED",
  "MEETING_DONE",
  "SITE_VISIT_COMPLETED",
  "NOT_INTERESTED",
  "JUNK",
  "DEAL_LOST",
  "NEGOTIATION",
  "DEAL_DONE",
  "BOOKED_OUTER_SIDE",
];

export function getFollowUpOutcomeMeta(
  outcome?: FollowUpOutcome | string | null,
): FollowUpOutcomeMeta | null {
  if (!outcome) return null;
  return (
    (FOLLOW_UP_OUTCOME_META as Record<string, FollowUpOutcomeMeta>)[outcome] ||
    null
  );
}

export const LEAD_JOURNEY_OUTCOME_SEQUENCE: ReadonlyArray<FollowUpOutcome> = [
  "CONNECTED",
  "DETAILS_SHARED",
  "MEETING_SCHEDULED",
  "MEETING_DONE",
  "SITE_VISIT_PLANNED",
  "SITE_VISIT_COMPLETED",
  "NEGOTIATION",
  "DEAL_DONE",
];

const JOURNEY_SEQUENCE_INDEX: Partial<Record<FollowUpOutcome, number>> =
  Object.fromEntries(
    LEAD_JOURNEY_OUTCOME_SEQUENCE.map((code, idx) => [code, idx]),
  );

const JOURNEY_PERCENTAGES_BY_MILESTONE: Array<{
  key: JourneyMilestoneKey;
  label: string;
  percentage: number;
}> = [
  { key: "NO_ANSWER", label: "No Answer", percentage: 0 },
  { key: "CALL_BACK_REQUESTED", label: "Call Back Requested", percentage: 5 },
  { key: "CONNECTED", label: "Connected & Discussed", percentage: 10 },
  { key: "DETAILS_SHARED", label: "Details Shared", percentage: 20 },
  { key: "MEETING_SCHEDULED", label: "Meeting Planned", percentage: 30 },
  { key: "MEETING_DONE", label: "Meeting Done", percentage: 40 },
  { key: "SITE_VISIT_PLANNED", label: "Site Visit Planned", percentage: 50 },
  { key: "SITE_VISIT_COMPLETED", label: "Site Visit Done", percentage: 60 },
  { key: "NEGOTIATION", label: "Negotiation", percentage: 80 },
  { key: "DEAL_DONE", label: "Deal Done", percentage: 100 },
];

export function buildJourneyMilestoneRecord(
  outcome: FollowUpOutcome,
  completedAt: string = new Date().toISOString(),
): IJourneyMilestoneRecord | null {
  const milestoneDef = JOURNEY_PERCENTAGES_BY_MILESTONE.find(
    (m) => m.key === outcome,
  );
  if (!milestoneDef) return null;
  return {
    key: milestoneDef.key,
    label: FOLLOW_UP_OUTCOME_META[outcome]?.popupLabel || milestoneDef.label,
    percentage: milestoneDef.percentage,
    completedAt,
  };
}

export type OutcomeStageRole =
  | "COMPLETED_LOCKED"
  | "NEXT_ELIGIBLE"
  | "UPCOMING"
  | "NON_MILESTONE";

export interface CompletedMilestoneMeta {
  completedAt?: string;
  completedByName?: string;
  isDirectlyRecorded: boolean;
}

export interface StageWiseOutcomeState {
  lockedOutcomes: Set<FollowUpOutcome>;
  completedRecordsMap: Map<FollowUpOutcome, CompletedMilestoneMeta>;
  nextEligibleOutcome: FollowUpOutcome | null;
  highestCompletedIndex: number;
  isDealDoneCompleted: boolean;
  getOutcomeRole: (code: FollowUpOutcome) => OutcomeStageRole;
}

export type StageWiseOutcomeLeadInput = Omit<
  Partial<IEnquiry>,
  | "assignedTo"
  | "lastFollowUpOutcome"
  | "journeyMilestones"
  | "negotiation"
  | "dealDone"
  | "currentStage"
  | "rejection"
> & {
  currentStage?: WorkflowStage | string | null;
  lastFollowUpOutcome?: FollowUpOutcome | string | null;
  lastFollowUpAt?: string;
  journeyProgress?: number;
  journeyProgressStage?: string;
  journeyProgressUpdatedAt?: string;
  rejection?: {
    closureType?: string;
    reason?: string;
    remarks?: string;
    rejectedBy?:
      | string
      | { id: string; name: string; email?: string; role?: string };
    rejectedByName?: string;
    rejectedAt?: string;
    previousStage?: WorkflowStage | string;
  };
  journeyMilestones?: Array<{
    key: JourneyMilestoneKey;
    label?: string;
    percentage?: number;
    completedAt?: string;
    completedByName?: string;
  }>;
  negotiation?: {
    quotedPrice?: number;
    customerOfferedPrice?: number;
    finalNegotiatedAmount?: number;
    paymentTerms?: string;
    remarks?: string;
    updatedByName?: string;
    updatedAt?: string;
  };
  dealDone?: {
    isConfirmed?: boolean;
    confirmedAt?: string;
  };
  assignedTo?: string | { id?: string; _id?: string; name?: string } | null;
  assignedToName?: string;
};

export function deriveStageWiseOutcomeState(
  lead?: StageWiseOutcomeLeadInput | null,
): StageWiseOutcomeState {
  const completedRecordsMap = new Map<
    FollowUpOutcome,
    CompletedMilestoneMeta
  >();
  const savedRecords = Array.isArray(lead?.journeyMilestones)
    ? lead!.journeyMilestones!
    : [];

  for (const rec of savedRecords) {
    if (
      rec?.key &&
      rec.key in JOURNEY_SEQUENCE_INDEX &&
      !completedRecordsMap.has(rec.key)
    ) {
      completedRecordsMap.set(rec.key, {
        completedAt: rec.completedAt,
        completedByName: rec.completedByName,
        isDirectlyRecorded: true,
      });
    }
  }

  const scalarPct =
    typeof lead?.journeyProgress === "number" ? lead.journeyProgress : 0;
  const isDealDoneCompleted = Boolean(
    completedRecordsMap.has("DEAL_DONE") ||
    lead?.dealDone?.isConfirmed === true ||
    scalarPct >= 100 ||
    String(lead?.currentStage || "")
      .trim()
      .toUpperCase() === "DEAL_DONE",
  );

  // Legacy scalar compatibility only when journeyMilestones array is not persisted yet
  if (
    completedRecordsMap.size === 0 &&
    (scalarPct > 0 || isDealDoneCompleted)
  ) {
    const matched = isDealDoneCompleted
      ? (JOURNEY_PERCENTAGES_BY_MILESTONE.find((m) => m.key === "DEAL_DONE") ??
        JOURNEY_PERCENTAGES_BY_MILESTONE[9])
      : JOURNEY_PERCENTAGES_BY_MILESTONE.find(
          (m) =>
            lead?.journeyProgressStage &&
            m.label.toLowerCase() ===
              lead.journeyProgressStage.trim().toLowerCase(),
        ) ||
        JOURNEY_PERCENTAGES_BY_MILESTONE.find(
          (m) => m.percentage === scalarPct,
        );

    if (matched) {
      completedRecordsMap.set(matched.key, {
        completedAt:
          lead?.journeyProgressUpdatedAt ||
          lead?.lastFollowUpAt ||
          lead?.updatedAt ||
          lead?.createdAt,
        completedByName:
          typeof lead?.assignedTo === "object" && lead.assignedTo !== null
            ? lead.assignedTo.name
            : lead?.assignedToName,
        isDirectlyRecorded: true,
      });
    }
  }

  const neg = lead?.negotiation;
  const hasNegotiation = Boolean(
    lead?.lastFollowUpOutcome === "NEGOTIATION" ||
    (neg &&
      (neg.updatedAt ||
        neg.quotedPrice !== undefined ||
        neg.customerOfferedPrice !== undefined ||
        neg.finalNegotiatedAmount !== undefined ||
        Boolean(neg.paymentTerms?.trim()) ||
        Boolean(neg.remarks?.trim()))),
  );
  if (hasNegotiation) {
    completedRecordsMap.set("NEGOTIATION", {
      completedAt: neg?.updatedAt || lead?.lastFollowUpAt,
      completedByName: neg?.updatedByName,
      isDirectlyRecorded: true,
    });
  }

  if (isDealDoneCompleted && !completedRecordsMap.has("DEAL_DONE")) {
    completedRecordsMap.set("DEAL_DONE", {
      completedAt:
        lead?.dealDone?.confirmedAt ||
        lead?.journeyProgressUpdatedAt ||
        lead?.lastFollowUpAt,
      completedByName:
        typeof lead?.assignedTo === "object" && lead.assignedTo !== null
          ? lead.assignedTo.name
          : lead?.assignedToName,
      isDirectlyRecorded: true,
    });
  }

  let highestCompletedIndex = -1;
  LEAD_JOURNEY_OUTCOME_SEQUENCE.forEach((code, idx) => {
    if (completedRecordsMap.has(code)) {
      highestCompletedIndex = Math.max(highestCompletedIndex, idx);
    }
  });
  if (isDealDoneCompleted) {
    highestCompletedIndex = LEAD_JOURNEY_OUTCOME_SEQUENCE.length - 1;
  }

  const lockedOutcomes = new Set<FollowUpOutcome>();
  LEAD_JOURNEY_OUTCOME_SEQUENCE.forEach((code, idx) => {
    if (isDealDoneCompleted || idx <= highestCompletedIndex) {
      lockedOutcomes.add(code);
    }
  });

  const nextEligibleOutcome =
    isDealDoneCompleted ||
    highestCompletedIndex >= LEAD_JOURNEY_OUTCOME_SEQUENCE.length - 1
      ? null
      : LEAD_JOURNEY_OUTCOME_SEQUENCE[highestCompletedIndex + 1];

  const getOutcomeRole = (code: FollowUpOutcome): OutcomeStageRole => {
    if (!(code in JOURNEY_SEQUENCE_INDEX)) {
      return "NON_MILESTONE";
    }
    if (lockedOutcomes.has(code)) {
      return "COMPLETED_LOCKED";
    }
    if (nextEligibleOutcome === code) {
      return "NEXT_ELIGIBLE";
    }
    return "UPCOMING";
  };

  return {
    lockedOutcomes,
    completedRecordsMap,
    nextEligibleOutcome,
    highestCompletedIndex,
    isDealDoneCompleted,
    getOutcomeRole,
  };
}

export const CRM_BUSINESS_TIMEZONE = "Asia/Kolkata";

const pad2 = (n: number): string => String(n).padStart(2, "0");

export function getCrmDateKey(
  rawDate?: Date | string | null,
  timeZone: string = CRM_BUSINESS_TIMEZONE,
): string | null {
  if (!rawDate) return null;

  if (typeof rawDate === "string") {
    const trimmed = rawDate.trim();
    if (!trimmed) return null;

    const dateOnlyMatch = /^(\d{4}-\d{2}-\d{2})$/.exec(trimmed);
    if (dateOnlyMatch) return dateOnlyMatch[1];

    const utcMidnightMatch = /^(\d{4}-\d{2}-\d{2})T00:00:00(?:\.000)?Z$/i.exec(
      trimmed,
    );
    if (utcMidnightMatch) return utcMidnightMatch[1];

    const parsed = new Date(trimmed);
    if (isNaN(parsed.getTime())) return null;
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(parsed);
  }

  if (isNaN(rawDate.getTime())) return null;
  if (
    rawDate.getUTCHours() === 0 &&
    rawDate.getUTCMinutes() === 0 &&
    rawDate.getUTCSeconds() === 0 &&
    rawDate.getUTCMilliseconds() === 0
  ) {
    return `${rawDate.getUTCFullYear()}-${pad2(rawDate.getUTCMonth() + 1)}-${pad2(rawDate.getUTCDate())}`;
  }

  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(rawDate);
}

function computeDateKeyDiffDays(
  targetKey: string,
  referenceKey: string,
): number {
  const [ty, tm, td] = targetKey.split("-").map((n) => parseInt(n, 10));
  const [ry, rm, rd] = referenceKey.split("-").map((n) => parseInt(n, 10));
  const targetUtc = Date.UTC(ty, tm - 1, td);
  const refUtc = Date.UTC(ry, rm - 1, rd);
  return Math.round((targetUtc - refUtc) / (1000 * 60 * 60 * 24));
}

function formatDateKeyDayMonth(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map((n) => parseInt(n, 10));
  if (isNaN(y) || isNaN(m) || isNaN(d)) return dateKey;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC",
    day: "2-digit",
    month: "short",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function formatCrmClockTime(rawTime?: string | null): string | null {
  if (!rawTime || typeof rawTime !== "string") return null;
  const trimmed = rawTime.trim();
  if (!trimmed) return null;

  const amPmMatch = /^(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*(AM|PM)$/i.exec(
    trimmed,
  );
  if (amPmMatch) {
    const h = parseInt(amPmMatch[1], 10);
    const m = amPmMatch[2] ? parseInt(amPmMatch[2], 10) : 0;
    const mer = amPmMatch[3].toUpperCase();
    if (h >= 1 && h <= 12 && m >= 0 && m <= 59) {
      return `${pad2(h)}:${pad2(m)} ${mer}`;
    }
  }

  const twentyFourMatch = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(trimmed);
  if (twentyFourMatch) {
    const h24 = parseInt(twentyFourMatch[1], 10);
    const m = parseInt(twentyFourMatch[2], 10);
    if (h24 >= 0 && h24 <= 23 && m >= 0 && m <= 59) {
      const mer = h24 >= 12 ? "PM" : "AM";
      const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
      return `${pad2(h12)}:${pad2(m)} ${mer}`;
    }
  }

  return trimmed;
}

export interface CrmTimestampParts {
  dateKey: string;
  dayMonthLabel: string;
  timeLabel: string;
  dateTimeLabel: string;
  diffDays: number;
}

export function formatCrmTimestampParts(
  rawTimestamp?: Date | string | null,
  timeZone: string = CRM_BUSINESS_TIMEZONE,
): CrmTimestampParts | null {
  if (!rawTimestamp) return null;
  const parsed =
    rawTimestamp instanceof Date ? rawTimestamp : new Date(rawTimestamp);
  if (isNaN(parsed.getTime())) return null;

  const dateKey = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(parsed);
  const todayKey = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const diffDays = computeDateKeyDiffDays(dateKey, todayKey);
  const dayMonthLabel = formatDateKeyDayMonth(dateKey);
  const rawTime = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })
    .format(parsed)
    .replace(/\u202f/g, " ")
    .toUpperCase();

  return {
    dateKey,
    dayMonthLabel,
    timeLabel: rawTime,
    dateTimeLabel: `${dayMonthLabel}, ${rawTime}`,
    diffDays,
  };
}

export function formatCrmCreatedDisplay(
  createdAt?: Date | string | null,
  timeZone: string = CRM_BUSINESS_TIMEZONE,
): { statusLabel: string; dateTimeLabel: string } | null {
  const parts = formatCrmTimestampParts(createdAt, timeZone);
  if (!parts) return null;

  const statusLabel =
    parts.diffDays === 0
      ? "Created today"
      : parts.diffDays === -1
        ? "Created yesterday"
        : `Created ${parts.dayMonthLabel}`;

  return {
    statusLabel,
    dateTimeLabel: parts.dateTimeLabel,
  };
}

export function formatCrmLastActivityLabel(
  lastFollowUpAt?: Date | string | null,
  timeZone: string = CRM_BUSINESS_TIMEZONE,
): string | null {
  const parts = formatCrmTimestampParts(lastFollowUpAt, timeZone);
  return parts ? parts.dateTimeLabel : null;
}

export function formatCrmNextFollowUpLabel(
  dateStr?: Date | string | null,
  timeStr?: string | null,
  timeZone: string = CRM_BUSINESS_TIMEZONE,
): string | null {
  const dateKey = getCrmDateKey(dateStr, timeZone);
  if (!dateKey) return null;

  const dayMonthLabel = formatDateKeyDayMonth(dateKey);
  const clock = formatCrmClockTime(timeStr);
  return clock ? `${dayMonthLabel}, ${clock}` : dayMonthLabel;
}

export function formatFollowUpScheduleLabel(
  dateStr?: string | null,
  timeStr?: string | null,
): string | null {
  if (!dateStr) return null;
  const dateKey = getCrmDateKey(dateStr, CRM_BUSINESS_TIMEZONE);
  if (!dateKey) {
    return [dateStr, timeStr].filter(Boolean).join(" ").trim() || null;
  }

  const todayKey = getCrmDateKey(new Date(), CRM_BUSINESS_TIMEZONE)!;
  const diffDays = computeDateKeyDiffDays(dateKey, todayKey);

  const dayLabel =
    diffDays === 0
      ? "Today"
      : diffDays === 1
        ? "Tomorrow"
        : formatDateKeyDayMonth(dateKey);

  return timeStr ? `${dayLabel} ${timeStr}` : dayLabel;
}

export type JourneyDisplayStageKey =
  | "FOLLOW_UP"
  | "NEW_LEAD"
  | "CONNECTED"
  | "DETAILS_SHARED"
  | "MEETING_SCHEDULED"
  | "MEETING_DONE"
  | "SITE_VISIT_PLANNED"
  | "SITE_VISIT_COMPLETED"
  | "NEGOTIATION"
  | "DEAL_DONE";

export interface JourneyStageMeta {
  key: JourneyDisplayStageKey | string;
  label: string;
  cls: string;
}

export const JOURNEY_STAGE_META: Record<
  JourneyDisplayStageKey,
  JourneyStageMeta
> = {
  FOLLOW_UP: {
    key: "NEW_LEAD",
    label: "New Lead",
    cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  NEW_LEAD: {
    key: "NEW_LEAD",
    label: "New Lead",
    cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  CONNECTED: {
    key: "CONNECTED",
    label: "Connected & Discussed",
    cls: "bg-blue-50 text-blue-800 border-blue-200",
  },
  DETAILS_SHARED: {
    key: "DETAILS_SHARED",
    label: "Details Shared",
    cls: "bg-cyan-50 text-cyan-800 border-cyan-200",
  },
  MEETING_SCHEDULED: {
    key: "MEETING_SCHEDULED",
    label: "Meeting Planned",
    cls: "bg-purple-50 text-purple-700 border-purple-200",
  },
  MEETING_DONE: {
    key: "MEETING_DONE",
    label: "Meeting Done",
    cls: "bg-teal-50 text-teal-800 border-teal-200",
  },
  SITE_VISIT_PLANNED: {
    key: "SITE_VISIT_PLANNED",
    label: "Site Visit Planned",
    cls: "bg-amber-50 text-amber-700 border-amber-200",
  },
  SITE_VISIT_COMPLETED: {
    key: "SITE_VISIT_COMPLETED",
    label: "Site Visit Done",
    cls: "bg-purple-50 text-purple-800 border-purple-200",
  },
  NEGOTIATION: {
    key: "NEGOTIATION",
    label: "Negotiation",
    cls: "bg-violet-50 text-violet-800 border-violet-300",
  },
  DEAL_DONE: {
    key: "DEAL_DONE",
    label: "Deal Done",
    cls: "bg-emerald-50 text-emerald-800 border-emerald-300 font-bold",
  },
};

export const JOURNEY_STAGE_FILTER_OPTIONS: ReadonlyArray<{
  value: JourneyDisplayStageKey;
  label: string;
}> = [
  { value: "NEW_LEAD", label: "New Lead" },
  { value: "CONNECTED", label: "Connected & Discussed" },
  { value: "DETAILS_SHARED", label: "Details Shared" },
  { value: "MEETING_SCHEDULED", label: "Meeting Planned" },
  { value: "MEETING_DONE", label: "Meeting Done" },
  { value: "SITE_VISIT_PLANNED", label: "Site Visit Planned" },
  { value: "SITE_VISIT_COMPLETED", label: "Site Visit Done" },
  { value: "NEGOTIATION", label: "Negotiation" },
  { value: "DEAL_DONE", label: "Deal Done" },
];

const JOURNEY_STAGE_RANK: Record<JourneyDisplayStageKey, number> = {
  FOLLOW_UP: 0,
  NEW_LEAD: 0,
  CONNECTED: 1,
  DETAILS_SHARED: 2,
  MEETING_SCHEDULED: 3,
  MEETING_DONE: 4,
  SITE_VISIT_PLANNED: 5,
  SITE_VISIT_COMPLETED: 6,
  NEGOTIATION: 7,
  DEAL_DONE: 8,
};

/**
 * Maps any canonical stage enum, legacy workflow stage, or human-readable stage label
 * to its canonical JourneyDisplayStageKey. Returns null for unrecognized strings.
 */
export function normalizeJourneyStageKey(
  raw?: string | null,
): JourneyDisplayStageKey | null {
  if (!raw || typeof raw !== "string") return null;
  const upper = raw.trim().toUpperCase().replace(/\s+/g, " ");
  if (!upper) return null;

  if (upper === "NEW_LEAD" || upper === "NEW LEAD" || upper === "NEW") {
    return "NEW_LEAD";
  }
  if (
    upper === "FOLLOW_UP" ||
    upper === "01. FOLLOW-UP" ||
    upper === "01. FOLLOW_UP" ||
    upper === "01. FOLLOW UP" ||
    upper === "FOLLOW-UP" ||
    upper === "FOLLOW UP"
  ) {
    return "FOLLOW_UP";
  }
  if (
    upper === "CONNECTED" ||
    upper === "CONNECTED & DISCUSSED" ||
    upper === "CONNECTED AND DISCUSSED"
  ) {
    return "CONNECTED";
  }
  if (
    upper === "DETAILS_SHARED" ||
    upper === "DETAILS SHARED" ||
    upper === "DETAIL SHARED"
  ) {
    return "DETAILS_SHARED";
  }
  if (
    upper === "MEETING_SCHEDULED" ||
    upper === "MEETING_PLAN" ||
    upper === "02. MEETING PLAN" ||
    upper === "02. MEETING_PLAN" ||
    upper === "MEETING PLAN" ||
    upper === "MEETING PLANNED" ||
    upper === "MEETING AGREED"
  ) {
    return "MEETING_SCHEDULED";
  }
  if (
    upper === "MEETING_DONE" ||
    upper === "MEETING DONE" ||
    upper === "MEETING COMPLETED"
  ) {
    return "MEETING_DONE";
  }
  if (
    upper === "SITE_VISIT_PLANNED" ||
    upper === "SITE_VISIT_PLAN" ||
    upper === "03. SITE VISIT PLAN" ||
    upper === "03. SITE_VISIT_PLAN" ||
    upper === "SITE VISIT PLAN" ||
    upper === "SITE VISIT PLANNED"
  ) {
    return "SITE_VISIT_PLANNED";
  }
  if (
    upper === "SITE_VISIT_COMPLETED" ||
    upper === "SITE_VISIT_DONE" ||
    upper === "SITE VISIT DONE" ||
    upper === "SITE VISIT COMPLETED"
  ) {
    return "SITE_VISIT_COMPLETED";
  }
  if (upper === "NEGOTIATION") {
    return "NEGOTIATION";
  }
  if (
    upper === "DEAL_DONE" ||
    upper === "04. DEAL DONE" ||
    upper === "04. DEAL_DONE" ||
    upper === "DEAL DONE"
  ) {
    return "DEAL_DONE";
  }
  return null;
}

export interface LeadStageResolutionInput {
  status?: string | null;
  currentStage?: string | null;
  currentStageCode?: string | null;
  currentStageLabel?: string | null;
  isRejectedStage?: boolean;
  rejectionReasonCode?: string | null;
  isUntouchedNewLead?: boolean;
  lastFollowUpOutcome?: FollowUpOutcome | string | null;
  lastFollowUpAt?: string | Date | null;
  rejection?: {
    closureType?: string | null;
    reason?: string | null;
  } | null;
  journeyProgress?: number | null;
  journeyProgressStage?: string | null;
  journeyMilestones?: Array<{
    key?: string | null;
    label?: string | null;
    percentage?: number | null;
  }> | null;
  meetingPlan?: {
    meetingDate?: string | null;
    status?: string | null;
    isCompleted?: boolean;
    isCancelled?: boolean;
  } | null;
  siteVisitPlan?: {
    siteVisitDate?: string | null;
    status?: string | null;
    isCompleted?: boolean;
    isCancelled?: boolean;
  } | null;
  negotiation?: {
    quotedPrice?: number;
    customerOfferedPrice?: number;
    finalNegotiatedAmount?: number;
    paymentTerms?: string | null;
    remarks?: string | null;
    updatedAt?: string | Date | null;
  } | null;
  dealDone?: {
    isConfirmed?: boolean;
  } | null;
}

/**
 * Derives the authoritative current customer journey stage from existing CRM fields.
 * Forward-only: temporary call outcomes (NO_ANSWER, SWITCHED_OFF, CALL_BACK_REQUESTED, OTHER)
 * NEVER downgrade or overwrite an already-achieved advanced journey stage.
 */
export function resolveAuthoritativeJourneyStageKey(
  lead?: LeadStageResolutionInput | null,
): JourneyDisplayStageKey {
  if (!lead) return "FOLLOW_UP";

  let best: JourneyDisplayStageKey = "FOLLOW_UP";
  const promote = (candidate?: JourneyDisplayStageKey | null) => {
    if (!candidate) return;
    if (JOURNEY_STAGE_RANK[candidate] > JOURNEY_STAGE_RANK[best]) {
      best = candidate;
    }
  };

  // 1. Deal Done (authoritative terminal win)
  const rawStageKey = normalizeJourneyStageKey(lead.currentStage);
  if (
    lead.dealDone?.isConfirmed === true ||
    rawStageKey === "DEAL_DONE" ||
    (typeof lead.journeyProgress === "number" && lead.journeyProgress >= 100) ||
    normalizeJourneyStageKey(lead.lastFollowUpOutcome) === "DEAL_DONE"
  ) {
    return "DEAL_DONE";
  }

  // 2. Stored workflow stage (never loses MEETING_PLAN / SITE_VISIT_PLAN / etc.)
  promote(rawStageKey);

  // 3. Stored journey milestone history (forward-only)
  if (Array.isArray(lead.journeyMilestones)) {
    for (const m of lead.journeyMilestones) {
      promote(normalizeJourneyStageKey(m?.key));
      promote(normalizeJourneyStageKey(m?.label));
    }
  }

  // 4. Structured plan / commercial subdocuments
  const neg = lead.negotiation;
  if (
    neg &&
    (Boolean(neg.updatedAt) ||
      neg.quotedPrice !== undefined ||
      neg.customerOfferedPrice !== undefined ||
      neg.finalNegotiatedAmount !== undefined ||
      Boolean(neg.paymentTerms?.trim()) ||
      Boolean(neg.remarks?.trim()))
  ) {
    promote("NEGOTIATION");
  }

  const sv = lead.siteVisitPlan;
  if (sv && !sv.isCancelled) {
    if (
      sv.isCompleted ||
      String(sv.status || "").toUpperCase() === "COMPLETED"
    ) {
      promote("SITE_VISIT_COMPLETED");
    } else if (
      Boolean(sv.siteVisitDate?.trim()) ||
      String(sv.status || "").toUpperCase() === "SCHEDULED"
    ) {
      promote("SITE_VISIT_PLANNED");
    }
  }

  const mp = lead.meetingPlan;
  if (mp && !mp.isCancelled) {
    if (
      mp.isCompleted ||
      String(mp.status || "").toUpperCase() === "COMPLETED"
    ) {
      promote("MEETING_DONE");
    } else if (
      Boolean(mp.meetingDate?.trim()) ||
      String(mp.status || "").toUpperCase() === "SCHEDULED"
    ) {
      promote("MEETING_SCHEDULED");
    }
  }

  // 5. Stored journeyProgressStage & journeyProgress numeric milestone fallback
  promote(normalizeJourneyStageKey(lead.journeyProgressStage));
  if (typeof lead.journeyProgress === "number") {
    if (lead.journeyProgress >= 80) promote("NEGOTIATION");
    else if (lead.journeyProgress >= 60) promote("SITE_VISIT_COMPLETED");
    else if (lead.journeyProgress >= 50) promote("SITE_VISIT_PLANNED");
    else if (lead.journeyProgress >= 40) promote("MEETING_DONE");
    else if (lead.journeyProgress >= 30) promote("MEETING_SCHEDULED");
    else if (lead.journeyProgress >= 20) promote("DETAILS_SHARED");
    else if (lead.journeyProgress >= 10) promote("CONNECTED");
  }

  // 6. Last follow-up outcome ONLY when it is a true customer journey milestone
  // (NO_ANSWER, SWITCHED_OFF, CALL_BACK_REQUESTED, OTHER return null and never downgrade/promote)
  promote(normalizeJourneyStageKey(lead.lastFollowUpOutcome));

  return best;
}

const REJECTED_CURRENT_STAGE_CODES = new Set([
  "JUNK",
  "NOT_INTERESTED",
  "DEAL_LOST",
  "BOOKED_OTHER",
  "BOOKED_BY_SOMEONE",
  "BOOKED_OUTER_SIDE",
  "REJECTED",
]);

const RED_CURRENT_STAGE_CLS = "bg-red-50 text-red-700 border-red-200 font-semibold";

function resolveFallbackRejectedStageMeta(
  lead?: LeadStageResolutionInput | null,
): JourneyStageMeta | null {
  if (!lead) return null;
  const outcome = String(lead.lastFollowUpOutcome || "").trim().toUpperCase();
  const ct = String(lead.rejection?.closureType || "").trim().toUpperCase();
  const reason = String(lead.rejection?.reason || "").trim();
  const isClosedOrRejected =
    lead.status === "CLOSED" ||
    Boolean(ct) ||
    outcome === "NOT_INTERESTED" ||
    outcome === "REJECTED" ||
    outcome === "DEAL_LOST" ||
    outcome === "JUNK" ||
    outcome === "BOOKED_OUTER_SIDE";
  if (!isClosedOrRejected) return null;

  if (ct === "DEAL_LOST" || outcome === "DEAL_LOST") {
    return { key: "DEAL_LOST", label: "Deal Lost", cls: RED_CURRENT_STAGE_CLS };
  }
  if (ct === "JUNK" || outcome === "JUNK" || /\bjunk\b/i.test(reason)) {
    return { key: "JUNK", label: "Junk", cls: RED_CURRENT_STAGE_CLS };
  }
  if (/booked\s*by\s*someone|external\s*broker/i.test(reason)) {
    return { key: "BOOKED_BY_SOMEONE", label: "Booked by Someone", cls: RED_CURRENT_STAGE_CLS };
  }
  if (
    ct === "BOOKED_OUTER_SIDE" ||
    outcome === "BOOKED_OUTER_SIDE" ||
    /booked\s*other|booked\s*in\s*outer\s*side|another\s*builder/i.test(reason)
  ) {
    return { key: "BOOKED_OTHER", label: "Booked Other", cls: RED_CURRENT_STAGE_CLS };
  }
  if (outcome === "NOT_INTERESTED" || /not\s*interested/i.test(reason)) {
    return { key: "NOT_INTERESTED", label: "Not Interested", cls: RED_CURRENT_STAGE_CLS };
  }
  return { key: "REJECTED", label: "Rejected", cls: RED_CURRENT_STAGE_CLS };
}

/**
 * Returns stage badge metadata for a full lead record using the authoritative
 * backend-resolved operational stage (never displaying generic "Follow-up").
 */
export function resolveLeadDisplayStageMeta(
  lead?: LeadStageResolutionInput | null,
): JourneyStageMeta {
  if (!lead) return JOURNEY_STAGE_META.NEW_LEAD;

  // 1. Authoritative backend-resolved operational stage (from currentStageResolver.ts)
  const serverCode = String(lead.currentStageCode || "").trim().toUpperCase();
  if (serverCode) {
    if (lead.isRejectedStage || REJECTED_CURRENT_STAGE_CODES.has(serverCode)) {
      return {
        key: serverCode,
        label:
          (typeof lead.currentStageLabel === "string" && lead.currentStageLabel.trim()) ||
          resolveFallbackRejectedStageMeta(lead)?.label ||
          "Rejected",
        cls: RED_CURRENT_STAGE_CLS,
      };
    }
    if (serverCode === "NEW_LEAD") {
      return JOURNEY_STAGE_META.NEW_LEAD;
    }
    const normalizedServerKey = normalizeJourneyStageKey(serverCode);
    if (normalizedServerKey && normalizedServerKey !== "FOLLOW_UP") {
      return JOURNEY_STAGE_META[normalizedServerKey];
    }
  }

  // 2. Fallback for lightweight callers without currentStageCode
  const rejectedMeta = resolveFallbackRejectedStageMeta(lead);
  if (rejectedMeta) {
    return rejectedMeta;
  }

  const resolved = resolveAuthoritativeJourneyStageKey(lead);
  if (resolved !== "FOLLOW_UP" && resolved !== "NEW_LEAD") {
    return JOURNEY_STAGE_META[resolved];
  }

  // Rule A: Any genuine interaction promotes out of NEW_LEAD to Connected & Discussed
  // (never renders generic "Follow-up" as a Current Stage).
  const hasGenuineInteraction =
    Boolean(lead.lastFollowUpOutcome) || Boolean(lead.lastFollowUpAt);
  if (lead.isUntouchedNewLead === false || hasGenuineInteraction) {
    return JOURNEY_STAGE_META.CONNECTED;
  }

  // If currentStage holds a non-empty unrecognized value, surface it cleanly
  if (
    typeof lead.currentStage === "string" &&
    lead.currentStage.trim() &&
    normalizeJourneyStageKey(lead.currentStage) === null
  ) {
    return getWorkflowStageMeta(lead.currentStage);
  }
  return JOURNEY_STAGE_META.NEW_LEAD;
}

function formatUnknownStageLabel(raw: string): string {
  return raw
    .trim()
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function getWorkflowStageMeta(
  stage?: WorkflowStage | string | null,
): JourneyStageMeta {
  if (!stage || typeof stage !== "string" || !stage.trim()) {
    return JOURNEY_STAGE_META.NEW_LEAD;
  }
  const upper = stage.trim().toUpperCase().replace(/\s+/g, "_");
  if (REJECTED_CURRENT_STAGE_CODES.has(upper)) {
    const labelMap: Record<string, string> = {
      JUNK: "Junk",
      NOT_INTERESTED: "Not Interested",
      DEAL_LOST: "Deal Lost",
      BOOKED_OTHER: "Booked Other",
      BOOKED_OUTER_SIDE: "Booked Other",
      BOOKED_BY_SOMEONE: "Booked by Someone",
      REJECTED: "Rejected",
    };
    return {
      key: upper,
      label: labelMap[upper] || "Rejected",
      cls: RED_CURRENT_STAGE_CLS,
    };
  }
  const normalized = normalizeJourneyStageKey(stage);
  if (normalized) {
    return normalized === "FOLLOW_UP"
      ? JOURNEY_STAGE_META.NEW_LEAD
      : JOURNEY_STAGE_META[normalized];
  }
  // Do NOT blindly default unrecognized stage strings to "Follow-up"
  return {
    key: stage.trim(),
    label: formatUnknownStageLabel(stage),
    cls: "bg-slate-100 text-slate-700 border-slate-200",
  };
}
