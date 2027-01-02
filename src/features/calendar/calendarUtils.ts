import { UserRole } from '../../types/auth.types.js';
import { CalendarLeadRecord, CalendarScope, CalendarSummaryTotals } from '../../types/calendar.types.js';
import { NewLeadItem } from '../sales-dashboard/types/dashboard.types.js';

export const CALENDAR_TIMEZONE = 'Asia/Kolkata';

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export const SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export const CALENDAR_COLORS = {
  newLeads: {
    text: '#7C3AED',
    bg: '#F5F3FF',
    border: '#DDD6FE',
    pillCls: 'bg-[#F5F3FF] text-[#7C3AED] border border-[#DDD6FE]',
    dotCls: 'bg-[#7C3AED]',
  },
  pending: {
    text: '#DC2626',
    bg: '#FEF2F2',
    border: '#FECACA',
    pillCls: 'bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]',
    dotCls: 'bg-[#DC2626]',
  },
  today: {
    text: '#2563EB',
    bg: '#EFF6FF',
    border: '#BFDBFE',
    pillCls: 'bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE]',
    dotCls: 'bg-[#2563EB]',
  },
  future: {
    text: '#15803D',
    bg: '#F0FDF4',
    border: '#BBF7D0',
    pillCls: 'bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]',
    dotCls: 'bg-[#15803D]',
  },
  completed: {
    text: '#475569',
    bg: '#F1F5F9',
    border: '#CBD5E1',
    pillCls: 'bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1]',
    dotCls: 'bg-[#64748B]',
  },
} as const;

export const STAGE_COLORS: Record<
  string,
  {
    text: string;
    bg: string;
    border: string;
    badgeCls: string;
    activeRing: string;
    dotCls: string;
    shortLabel: string;
  }
> = {
  NEW_LEAD: {
    text: '#7C3AED',
    bg: '#F5F3FF',
    border: '#DDD6FE',
    badgeCls: 'bg-[#F5F3FF] text-[#7C3AED] border border-[#DDD6FE]',
    activeRing: 'ring-2 ring-[#7C3AED] border-[#7C3AED]',
    dotCls: 'bg-[#7C3AED]',
    shortLabel: 'New Lead',
  },
  CONNECTED: {
    text: '#2563EB',
    bg: '#EFF6FF',
    border: '#BFDBFE',
    badgeCls: 'bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE]',
    activeRing: 'ring-2 ring-[#2563EB] border-[#2563EB]',
    dotCls: 'bg-[#2563EB]',
    shortLabel: 'Connected',
  },
  DETAILS_SHARED: {
    text: '#D97706',
    bg: '#FFFBEB',
    border: '#FDE68A',
    badgeCls: 'bg-[#FFFBEB] text-[#D97706] border border-[#FDE68A]',
    activeRing: 'ring-2 ring-[#D97706] border-[#D97706]',
    dotCls: 'bg-[#D97706]',
    shortLabel: 'Details Shared',
  },
  MEETING_PLAN: {
    text: '#4F46E5',
    bg: '#EEF2FF',
    border: '#C7D2FE',
    badgeCls: 'bg-[#EEF2FF] text-[#4F46E5] border border-[#C7D2FE]',
    activeRing: 'ring-2 ring-[#4F46E5] border-[#4F46E5]',
    dotCls: 'bg-[#4F46E5]',
    shortLabel: 'Meeting Plan',
  },
  MEETING_DONE: {
    text: '#059669',
    bg: '#ECFDF5',
    border: '#A7F3D0',
    badgeCls: 'bg-[#ECFDF5] text-[#059669] border border-[#A7F3D0]',
    activeRing: 'ring-2 ring-[#059669] border-[#059669]',
    dotCls: 'bg-[#059669]',
    shortLabel: 'Meeting Done',
  },
  SITE_VISIT_PLAN: {
    text: '#0891B2',
    bg: '#ECFEFF',
    border: '#A5F3FC',
    badgeCls: 'bg-[#ECFEFF] text-[#0891B2] border border-[#A5F3FC]',
    activeRing: 'ring-2 ring-[#0891B2] border-[#0891B2]',
    dotCls: 'bg-[#0891B2]',
    shortLabel: 'Visit Planned',
  },
  SITE_VISIT_COMPLETED: {
    text: '#0D9488',
    bg: '#F0FDFA',
    border: '#99F6E4',
    badgeCls: 'bg-[#F0FDFA] text-[#0D9488] border border-[#99F6E4]',
    activeRing: 'ring-2 ring-[#0D9488] border-[#0D9488]',
    dotCls: 'bg-[#0D9488]',
    shortLabel: 'Visit Done',
  },
  NEGOTIATION: {
    text: '#EA580C',
    bg: '#FFF7ED',
    border: '#FED7AA',
    badgeCls: 'bg-[#FFF7ED] text-[#EA580C] border border-[#FED7AA]',
    activeRing: 'ring-2 ring-[#EA580C] border-[#EA580C]',
    dotCls: 'bg-[#EA580C]',
    shortLabel: 'Negotiation',
  },
  DEAL_DONE: {
    text: '#15803D',
    bg: '#F0FDF4',
    border: '#BBF7D0',
    badgeCls: 'bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]',
    activeRing: 'ring-2 ring-[#15803D] border-[#15803D]',
    dotCls: 'bg-[#15803D]',
    shortLabel: 'Deal Done',
  },
  DEAL_LOST: {
    text: '#C2410C',
    bg: '#FFF7ED',
    border: '#FDBA74',
    badgeCls: 'bg-[#FFF7ED] text-[#C2410C] border border-[#FDBA74]',
    activeRing: 'ring-2 ring-[#C2410C] border-[#C2410C]',
    dotCls: 'bg-[#EA580C]',
    shortLabel: 'Deal Lost',
  },
  NOT_INTERESTED: {
    text: '#BE123C',
    bg: '#FFF1F2',
    border: '#FECDD3',
    badgeCls: 'bg-[#FFF1F2] text-[#BE123C] border border-[#FECDD3]',
    activeRing: 'ring-2 ring-[#BE123C] border-[#BE123C]',
    dotCls: 'bg-[#E11D48]',
    shortLabel: 'Not Interested',
  },
  REJECTED: {
    text: '#DC2626',
    bg: '#FEF2F2',
    border: '#FECACA',
    badgeCls: 'bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]',
    activeRing: 'ring-2 ring-[#DC2626] border-[#DC2626]',
    dotCls: 'bg-[#DC2626]',
    shortLabel: 'Rejected',
  },
};

export const EMPTY_COUNTS: CalendarSummaryTotals = {
  totalOutstanding: 0,
  newLeads: 0,
  pending: 0,
  today: 0,
  future: 0,
  completed: 0,
  totalUniqueLeads: 0,
  totalActivities: 0,
  unresolvedCount: 0,
};

const pad2 = (n: number) => String(n).padStart(2, '0');

export function getTodayIstParts(now: Date = new Date()): {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  minuteOfDay: number;
  dateKey: string;
} {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: CALENDAR_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const map: Record<string, string> = {};
  for (const p of formatter.formatToParts(now)) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const year = parseInt(map.year || String(now.getUTCFullYear()), 10);
  const month = parseInt(map.month || String(now.getUTCMonth() + 1), 10);
  const day = parseInt(map.day || String(now.getUTCDate()), 10);
  const rawHour = parseInt(map.hour || '0', 10);
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = parseInt(map.minute || '0', 10);
  return {
    year,
    month,
    day,
    minuteOfDay: hour * 60 + minute,
    dateKey: `${year}-${pad2(month)}-${pad2(day)}`,
  };
}

export function makeDateKey(year: number, month1Based: number, day: number): string {
  return `${year}-${pad2(month1Based)}-${pad2(day)}`;
}

export function parseDateKey(dateKey: string): { year: number; month: number; day: number } {
  const [y, m, d] = dateKey.split('-').map((n) => parseInt(n, 10));
  return { year: y, month: m, day: d };
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const { year, month, day } = parseDateKey(dateKey);
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return makeDateKey(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function shiftMonth(year: number, month1Based: number, deltaMonths: number): {
  year: number;
  month: number;
} {
  const dt = new Date(Date.UTC(year, month1Based - 1 + deltaMonths, 1));
  return { year: dt.getUTCFullYear(), month: dt.getUTCMonth() + 1 };
}

export function getMonthRange(year: number, month1Based: number): {
  startDate: string;
  endDate: string;
  daysInMonth: number;
} {
  const daysInMonth = new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
  return {
    startDate: makeDateKey(year, month1Based, 1),
    endDate: makeDateKey(year, month1Based, daysInMonth),
    daysInMonth,
  };
}

export function getWeekRangeMondayToSunday(anchorDateKey: string): {
  startDate: string;
  endDate: string;
  days: string[];
} {
  const { year, month, day } = parseDateKey(anchorDateKey);
  const utcDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0=Sun..6=Sat
  const diffToMonday = (utcDay + 6) % 7;
  const startDate = shiftDateKey(anchorDateKey, -diffToMonday);
  const days: string[] = [];
  for (let i = 0; i < 7; i += 1) {
    days.push(shiftDateKey(startDate, i));
  }
  return { startDate, endDate: days[6], days };
}

export interface CalendarGridCell {
  dateKey: string;
  day: number;
  isCurrentMonth: boolean;
  weekdayIndex: number; // 0=Mon..6=Sun
}

/**
 * Generates a Monday-to-Sunday monthly grid (5 or 6 rows, exact multiples of 7),
 * supporting 28/29/30/31-day months, leap years, and Dec↔Jan boundaries.
 */
export function buildMonthGrid(year: number, month1Based: number): CalendarGridCell[] {
  const firstDow = new Date(Date.UTC(year, month1Based - 1, 1)).getUTCDay(); // 0=Sun..6=Sat
  const leadingOffset = (firstDow + 6) % 7; // Mon=0..Sun=6
  const daysInMonth = new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
  const totalCells = Math.ceil((leadingOffset + daysInMonth) / 7) * 7;

  const firstKey = makeDateKey(year, month1Based, 1);
  const cells: CalendarGridCell[] = [];
  for (let i = 0; i < totalCells; i += 1) {
    const key = shiftDateKey(firstKey, i - leadingOffset);
    const parsed = parseDateKey(key);
    cells.push({
      dateKey: key,
      day: parsed.day,
      isCurrentMonth: parsed.month === month1Based && parsed.year === year,
      weekdayIndex: i % 7,
    });
  }
  return cells;
}

export function formatReadableDate(dateKey: string): string {
  const { year, month, day } = parseDateKey(dateKey);
  const dt = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(dt);
}

export function formatShortDate(dateKey: string): string {
  const { year, month, day } = parseDateKey(dateKey);
  return `${day} ${SHORT_MONTH_NAMES[month - 1]} ${year}`;
}

export function formatWeekdayShort(dateKey: string): string {
  const { year, month, day } = parseDateKey(dateKey);
  const utcDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return WEEKDAY_LABELS[(utcDay + 6) % 7];
}

export function getDefaultCalendarScopeForRole(role: UserRole): CalendarScope {
  return role === 'SALES' ? 'my' : 'team';
}

export function getRoleLabel(role: UserRole | null | undefined): string {
  if (role === 'ADMIN') return 'Admin';
  if (role === 'MANAGER') return 'Manager';
  if (role === 'TEAM_LEADER') return 'Team Leader';
  if (role === 'MARKETING_MANAGER') return 'Marketing Manager';
  if (role === 'SALES') return 'Sales Agent';
  return 'Employee';
}

export function buildLeadWorkflowPath(role: UserRole, enquiryId: string): string {
  if (role === 'ADMIN') return `/admin/leads/${enquiryId}/workflow`;
  if (role === 'MANAGER') return `/manager/leads/${enquiryId}/workflow`;
  if (role === 'TEAM_LEADER') return `/team-leader/leads/${enquiryId}/workflow`;
  return `/sales/leads/${enquiryId}/workflow`;
}

export function mapCalendarLeadToQuickModalItem(lead: CalendarLeadRecord): NewLeadItem {
  const initials = lead.customerName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'L';

  return {
    id: lead.enquiryId,
    srNo: '1',
    name: lead.customerName,
    initials,
    avatarColor: 'bg-blue-100 text-blue-700',
    mobile: lead.mobile,
    rawMobile: lead.mobile,
    price: lead.budget,
    remark: lead.latestRemark,
    isMockData: false,
    projectName: lead.projectName !== '—' ? lead.projectName : undefined,
    nextFollowUpDate: lead.isNewLead ? undefined : lead.scheduledDate,
    nextFollowUpTime: lead.isNewLead || lead.isAnytime || lead.scheduledTime === '—' ? undefined : lead.scheduledTime,
    lastFollowUpOutcome: (lead.latestInteractionCode || undefined) as any,
    currentStageCode: lead.currentStageCode,
    currentStageLabel: lead.currentStageLabel,
    status: 'ACTIVE',
    assignedTo: {
      id: lead.assignedToId,
      name: lead.assignedToName,
      role: lead.assignedToRole || 'SALES',
    },
  };
}
