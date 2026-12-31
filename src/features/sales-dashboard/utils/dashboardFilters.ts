import { DashboardPeriod, NewLeadItem } from "../types/dashboard.types.js";
import { formatLeadSourceLabel } from "../../../types/enquiry.types.js";
import {
  CRM_BUSINESS_TIMEZONE,
  formatCrmNextFollowUpLabel,
  getCrmDateKey,
  getFollowUpOutcomeMeta,
  normalizeJourneyStageKey,
  resolveAuthoritativeJourneyStageKey,
  resolveLeadDisplayStageMeta,
} from "../../../utils/followUpOutcome.js";

export interface TableFilterState {
  stage: string;
  status: string;
  agent: string;
  project?: string;
  source?: string;
  followUp: string;
  outcome?: string;
}

const pad2 = (n: number): string => String(n).padStart(2, "0");

const shiftDateKey = (dateKey: string, deltaDays: number): string => {
  const [yStr, mStr, dStr] = dateKey.split("-");
  const dt = new Date(
    Date.UTC(
      parseInt(yStr, 10),
      parseInt(mStr, 10) - 1,
      parseInt(dStr, 10) + deltaDays,
    ),
  );
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
};

/**
 * Computes YYYY-MM-DD start/end calendar bounds in Asia/Kolkata for Today, This Week (Mon-Sun), or This Month.
 */
export const getCrmPeriodDateKeyRange = (
  period: DashboardPeriod,
  referenceNow: Date = new Date(),
): { todayKey: string; startKey: string; endKey: string } => {
  const todayKey =
    getCrmDateKey(referenceNow, CRM_BUSINESS_TIMEZONE) ||
    `${referenceNow.getFullYear()}-${pad2(referenceNow.getMonth() + 1)}-${pad2(referenceNow.getDate())}`;

  if (period === "all") {
    return { todayKey, startKey: "", endKey: "" };
  }

  if (period === "today") {
    return { todayKey, startKey: todayKey, endKey: todayKey };
  }

  const [yStr, mStr, dStr] = todayKey.split("-");
  const year = parseInt(yStr, 10);
  const month = parseInt(mStr, 10);
  const day = parseInt(dStr, 10);

  if (period === "week") {
    const utcDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
    const diffToMonday = (utcDay + 6) % 7;
    const startKey = shiftDateKey(todayKey, -diffToMonday);
    const endKey = shiftDateKey(startKey, 6);
    return { todayKey, startKey, endKey };
  }

  // Current calendar month in Asia/Kolkata: 1st to last day of month
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    todayKey,
    startKey: `${year}-${pad2(month)}-01`,
    endKey: `${year}-${pad2(month)}-${pad2(lastDay)}`,
  };
};

/**
 * Checks if a given ISO date string or calendar date falls within the specified CRM period (Asia/Kolkata).
 */
export const isWithinPeriod = (
  dateString: string | undefined | null,
  period: DashboardPeriod,
): boolean => {
  if (period === "all") return true;
  if (!dateString) return false;
  const dateKey = getCrmDateKey(dateString, CRM_BUSINESS_TIMEZONE);
  if (!dateKey) return false;

  const { startKey, endKey } = getCrmPeriodDateKeyRange(period);
  return dateKey >= startKey && dateKey <= endKey;
};

/**
 * Evaluates whether a lead matches the selected dashboard date period (Today / This Week / This Month).
 * A lead matches if its creation date or next follow-up date falls within the period.
 * Visual demonstration dataset records (isMockData: true) are always preserved.
 */
export const matchesDatePeriod = (
  lead: NewLeadItem,
  period: DashboardPeriod,
): boolean => {
  if (lead.isMockData) return true;
  if (period === "all") return true;

  const createdInPeriod = isWithinPeriod(lead.createdAt, period);
  const followUpInPeriod = lead.nextFollowUpDate
    ? isWithinPeriod(lead.nextFollowUpDate, period)
    : false;

  return createdInPeriod || followUpInPeriod;
};

/**
 * Evaluates whether a lead matches the dashboard global filter search term.
 * Supports matching across:
 * - Lead/customer name
 * - Assigned Sales Agent name
 * - Current workflow stage (raw and formatted labels)
 * - Status ('ACTIVE')
 * - Follow-up date (formatted date string or 'none scheduled')
 * - Project / requirement details
 * - Masked or unmasked mobile number
 * - Date keywords ('today', 'week', 'month')
 */
export const matchesGlobalFilter = (
  lead: NewLeadItem,
  term: string,
): boolean => {
  if (!term || !term.trim()) return true;
  const q = term.trim().toLowerCase();

  // 1. Lead / Customer Name
  if (lead.name?.toLowerCase().includes(q)) return true;

  // 2. Assigned Sales Agent Name
  if (lead.assignedTo?.name?.toLowerCase().includes(q)) return true;
  if (
    !lead.assignedTo &&
    ("unassigned".includes(q) || "unassigned queue".includes(q))
  )
    return true;

  // 3. Current Customer Journey Stage
  const displayStageMeta = resolveLeadDisplayStageMeta(lead);
  if (lead.currentStage?.toLowerCase().includes(q)) return true;
  if (displayStageMeta.label.toLowerCase().includes(q)) return true;
  const resolvedStageKey = resolveAuthoritativeJourneyStageKey(lead);
  const stageKeywords: Record<string, string> = {
    NEW_LEAD: "new lead untouched initial contact",
    FOLLOW_UP: "new lead untouched initial contact",
    CONNECTED: "connected discussed",
    DETAILS_SHARED: "details shared detail shared",
    MEETING_SCHEDULED:
      "meeting plan stage 2 meeting planned agreed discussion",
    MEETING_DONE: "meeting done meeting completed",
    SITE_VISIT_PLANNED:
      "site visit plan stage 3 visit planned property tour",
    SITE_VISIT_COMPLETED: "site visit done site visit completed",
    NEGOTIATION: "negotiation commercial price",
    DEAL_DONE: "deal done stage 4 closed completed deal",
  };
  if (stageKeywords[resolvedStageKey]?.toLowerCase().includes(q)) return true;

  // 3b. Granular Follow-Up Outcome
  if (lead.lastFollowUpOutcome) {
    if (lead.lastFollowUpOutcome.toLowerCase().includes(q)) return true;
    const outcomeMeta = getFollowUpOutcomeMeta(lead.lastFollowUpOutcome);
    if (outcomeMeta?.label.toLowerCase().includes(q)) return true;
  }

  // 4. Status
  if (lead.status?.toLowerCase().includes(q)) return true;
  if (q === "active" && (!lead.status || lead.status === "ACTIVE")) return true;

  // 5. Follow-up Date
  if (lead.nextFollowUpDate) {
    const rawDate = lead.nextFollowUpDate.toLowerCase();
    const formattedDate = new Date(lead.nextFollowUpDate)
      .toLocaleDateString()
      .toLowerCase();
    const crmLabel =
      formatCrmNextFollowUpLabel(
        lead.nextFollowUpDate,
        lead.nextFollowUpTime,
      )?.toLowerCase() || "";
    if (
      rawDate.includes(q) ||
      formattedDate.includes(q) ||
      crmLabel.includes(q)
    )
      return true;
    if (lead.nextFollowUpTime?.toLowerCase().includes(q)) return true;
  } else {
    if ("none scheduled".includes(q) || "no follow-up".includes(q)) return true;
  }

  // 6. Project Name
  if (lead.projectName?.toLowerCase().includes(q)) return true;

  // 7. Mobile (clean digits or masked string)
  if (lead.mobile?.toLowerCase().includes(q)) return true;
  const digitsOnlyLead = lead.mobile?.replace(/\D/g, "") || "";
  const digitsOnlyQ = q.replace(/\D/g, "");
  if (digitsOnlyQ && digitsOnlyLead.includes(digitsOnlyQ)) return true;

  // 8. Remark / Requirement / Lead Source
  if (lead.remark?.toLowerCase().includes(q)) return true;
  if (lead.source) {
    if (lead.source.toLowerCase().includes(q)) return true;
    const formattedSource = formatLeadSourceLabel(lead.source);
    if (formattedSource && formattedSource.toLowerCase().includes(q))
      return true;
  }

  // 9. Period keywords in search input
  if (
    q === "today" &&
    isWithinPeriod(lead.createdAt || lead.nextFollowUpDate, "today")
  )
    return true;
  if (
    (q === "week" || q === "this week") &&
    isWithinPeriod(lead.createdAt || lead.nextFollowUpDate, "week")
  )
    return true;
  if (
    (q === "month" || q === "this month") &&
    isWithinPeriod(lead.createdAt || lead.nextFollowUpDate, "month")
  )
    return true;

  return false;
};

/**
 * Evaluates whether a lead matches the New Lead table filter criteria:
 * - Current Stage
 * - Status
 * - Assigned Agent
 * - Follow-up Date (Scheduled, None scheduled, Today, This Week, Overdue)
 */
export const matchesTableFilters = (
  lead: NewLeadItem,
  filters: TableFilterState,
): boolean => {
  // 1. Stage Filter (consistent with authoritative displayed current operational stage)
  if (filters.stage !== "ALL") {
    const displayedMeta = resolveLeadDisplayStageMeta(lead);
    const displayedKey = normalizeJourneyStageKey(displayedMeta.key) || displayedMeta.key;
    const targetStageKey = normalizeJourneyStageKey(filters.stage);
    if (targetStageKey) {
      if (targetStageKey === "NEW_LEAD" || targetStageKey === "FOLLOW_UP") {
        if (displayedKey !== "NEW_LEAD" && displayedKey !== "FOLLOW_UP") {
          return false;
        }
      } else if (displayedKey !== targetStageKey) {
        return false;
      }
    } else if (
      (lead.currentStageCode || lead.currentStage) !== filters.stage
    ) {
      return false;
    }
  }

  // 2. Status Filter
  if (filters.status !== "ALL") {
    const leadStatus = lead.status || "ACTIVE";
    if (leadStatus !== filters.status) return false;
  }

  // 3. Assigned Agent Filter
  if (filters.agent !== "ALL") {
    if (filters.agent === "__UNASSIGNED__") {
      if (lead.assignedTo) return false;
    } else {
      if (lead.assignedTo?.name !== filters.agent) return false;
    }
  }

  // 3b. Project Filter
  if (filters.project && filters.project !== "ALL") {
    const targetProject = filters.project.trim().toLowerCase();
    const leadProject = (lead.projectName || "").trim().toLowerCase();
    if (!leadProject || leadProject !== targetProject) return false;
  }

  // 3c. Lead Source Filter
  if (filters.source && filters.source !== "ALL") {
    const leadSource = (lead.source || "").trim();
    if (leadSource !== filters.source) return false;
  }

  // 4. Follow-up Date Filter
  if (filters.followUp !== "ALL") {
    if (filters.followUp === "SCHEDULED" && !lead.nextFollowUpDate)
      return false;
    if (filters.followUp === "NONE" && lead.nextFollowUpDate) return false;
    if (filters.followUp === "TODAY") {
      if (
        !lead.nextFollowUpDate ||
        !isWithinPeriod(lead.nextFollowUpDate, "today")
      )
        return false;
    }
    if (filters.followUp === "WEEK") {
      if (
        !lead.nextFollowUpDate ||
        !isWithinPeriod(lead.nextFollowUpDate, "week")
      )
        return false;
    }
    if (filters.followUp === "OVERDUE") {
      if (!lead.nextFollowUpDate) return false;
      const targetKey = getCrmDateKey(lead.nextFollowUpDate);
      const todayKey = getCrmDateKey(new Date());
      if (!targetKey || !todayKey || targetKey >= todayKey) return false;
    }
  }

  // 5. Follow-up Outcome Filter
  if (filters.outcome && filters.outcome !== "ALL") {
    if (filters.outcome === "__NONE__") {
      if (lead.lastFollowUpOutcome) return false;
    } else if (lead.lastFollowUpOutcome !== filters.outcome) {
      return false;
    }
  }

  return true;
};
