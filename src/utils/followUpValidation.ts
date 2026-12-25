import Swal from 'sweetalert2';
import type { FollowUpOutcome } from '../types/enquiry.types.js';

export const IST_TIMEZONE = 'Asia/Kolkata';

export const MANUAL_NEXT_FOLLOWUP_OUTCOMES = new Set<FollowUpOutcome>([
  'CONNECTED',
  'DETAILS_SHARED',
  'CALL_BACK_REQUESTED',
  'MEETING_SCHEDULED',
  'SITE_VISIT_PLANNED',
  'MEETING_DONE',
  'SITE_VISIT_COMPLETED',
  'NEGOTIATION',
  'OTHER',
]);

export const AUTO_CURRENT_TIMESTAMP_OUTCOMES = new Set<FollowUpOutcome>([
  'NO_ANSWER',
  'SWITCHED_OFF',
]);

export const AUTO_RETRY_DELAY_MINUTES = 60;

export function getAutoRetryFollowUpParts(
  now: Date = new Date(),
  delayMinutes: number = AUTO_RETRY_DELAY_MINUTES,
): { dateKey: string; time24: string; utcDate: Date } {
  const safeBase =
    now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  const utcDate = new Date(safeBase.getTime() + delayMinutes * 60_000);
  const parts = getIstNowParts(utcDate);
  return {
    dateKey: parts.dateKey,
    time24: parts.time24,
    utcDate,
  };
}

export const CLOSURE_CURRENT_TIMESTAMP_OUTCOMES = new Set<FollowUpOutcome>([
  'NOT_INTERESTED',
  'JUNK',
  'DEAL_LOST',
  'BOOKED_OUTER_SIDE',
]);

export type FollowUpAlertKind =
  | 'MISSING_NEXT'
  | 'PAST_NEXT'
  | 'MISSING_DEAL'
  | 'FUTURE_DEAL';

export const FOLLOW_UP_ALERT_COPY: Record<
  FollowUpAlertKind,
  { title: string; text: string; confirmButtonText: string }
> = {
  MISSING_NEXT: {
    title: 'Date & Time Required',
    text: 'Please select the next follow-up date and time before submitting this update.',
    confirmButtonText: 'OK, Got It',
  },
  PAST_NEXT: {
    title: 'Invalid Follow-up Date & Time',
    text: 'Please select a future date and time for the next follow-up.',
    confirmButtonText: 'OK, Got It',
  },
  MISSING_DEAL: {
    title: 'Deal Completion Date & Time Required',
    text: 'Please enter the actual date and time when the deal was completed.',
    confirmButtonText: 'OK, Got It',
  },
  FUTURE_DEAL: {
    title: 'Invalid Deal Completion Date',
    text: 'Deal completion date and time cannot be in the future.',
    confirmButtonText: 'OK, Got It',
  },
};

export interface IstClockParts {
  dateKey: string;
  time24: string;
  minuteOfDay: number;
}

export function getIstNowParts(now: Date = new Date()): IstClockParts {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const map: Record<string, string> = {};
  for (const part of formatter.formatToParts(now)) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }
  const year = map.year || String(now.getUTCFullYear());
  const month = map.month || String(now.getUTCMonth() + 1).padStart(2, '0');
  const day = map.day || String(now.getUTCDate()).padStart(2, '0');
  const rawHour = parseInt(map.hour || '0', 10);
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = parseInt(map.minute || '0', 10);
  return {
    dateKey: `${year}-${month}-${day}`,
    time24: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    minuteOfDay: hour * 60 + minute,
  };
}

function isValidCalendarDateKey(raw: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!m) return false;
  const y = parseInt(m[1], 10);
  const mo = parseInt(m[2], 10);
  const d = parseInt(m[3], 10);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

function parseClockMinutes(raw: string): number | null {
  const trimmed = raw.trim();
  const tf = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(trimmed);
  if (tf) {
    const h = parseInt(tf[1], 10);
    const m = parseInt(tf[2], 10);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) return h * 60 + m;
    return null;
  }
  const ap = /^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i.exec(trimmed);
  if (ap) {
    let h = parseInt(ap[1], 10);
    const m = ap[2] ? parseInt(ap[2], 10) : 0;
    const mer = ap[3].toUpperCase();
    if (h < 1 || h > 12 || m < 0 || m > 59) return null;
    if (mer === 'AM' && h === 12) h = 0;
    if (mer === 'PM' && h !== 12) h += 12;
    return h * 60 + m;
  }
  return null;
}

export type ClientDateTimeValidationResult =
  | { ok: true }
  | { ok: false; kind: FollowUpAlertKind; field: 'date' | 'time' };

export function validateManualNextFollowUp(
  dateStr?: string | null,
  timeStr?: string | null,
  now: Date = new Date()
): ClientDateTimeValidationResult {
  const cleanDate = typeof dateStr === 'string' ? dateStr.trim() : '';
  const cleanTime = typeof timeStr === 'string' ? timeStr.trim() : '';

  if (!cleanDate) {
    return { ok: false, kind: 'MISSING_NEXT', field: 'date' };
  }
  if (!cleanTime) {
    return { ok: false, kind: 'MISSING_NEXT', field: 'time' };
  }
  if (!isValidCalendarDateKey(cleanDate)) {
    return { ok: false, kind: 'PAST_NEXT', field: 'date' };
  }
  const mins = parseClockMinutes(cleanTime);
  if (mins === null) {
    return { ok: false, kind: 'PAST_NEXT', field: 'time' };
  }

  const nowParts = getIstNowParts(now);
  if (cleanDate < nowParts.dateKey) {
    return { ok: false, kind: 'PAST_NEXT', field: 'date' };
  }
  if (cleanDate === nowParts.dateKey && mins <= nowParts.minuteOfDay) {
    return { ok: false, kind: 'PAST_NEXT', field: 'time' };
  }

  return { ok: true };
}

export function validateDealCompletionDateTimeClient(
  dateStr?: string | null,
  timeStr?: string | null,
  now: Date = new Date()
): ClientDateTimeValidationResult {
  const cleanDate = typeof dateStr === 'string' ? dateStr.trim() : '';
  const cleanTime = typeof timeStr === 'string' ? timeStr.trim() : '';

  if (!cleanDate) {
    return { ok: false, kind: 'MISSING_DEAL', field: 'date' };
  }
  if (!cleanTime) {
    return { ok: false, kind: 'MISSING_DEAL', field: 'time' };
  }
  if (!isValidCalendarDateKey(cleanDate)) {
    return { ok: false, kind: 'MISSING_DEAL', field: 'date' };
  }
  const mins = parseClockMinutes(cleanTime);
  if (mins === null) {
    return { ok: false, kind: 'MISSING_DEAL', field: 'time' };
  }

  const nowParts = getIstNowParts(now);
  if (cleanDate > nowParts.dateKey) {
    return { ok: false, kind: 'FUTURE_DEAL', field: 'date' };
  }
  if (cleanDate === nowParts.dateKey && mins > nowParts.minuteOfDay) {
    return { ok: false, kind: 'FUTURE_DEAL', field: 'time' };
  }

  return { ok: true };
}

/**
 * Formats any timestamp in Asia/Kolkata (IST), e.g., "23 Dec 2026, 02:30 PM".
 */
export function formatIstDateTimeDisplay(raw?: Date | string | null): string {
  if (!raw) return '—';
  const dt = raw instanceof Date ? raw : new Date(raw);
  if (isNaN(dt.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(dt);
}

/**
 * Displays the standardized SweetAlert2 warning popup above any open modal
 * and focuses the missing or invalid field after the alert closes.
 */
export function showFollowUpValidationAlert(
  kind: FollowUpAlertKind,
  focusTarget?: HTMLElement | null | string
): Promise<unknown> {
  const copy = FOLLOW_UP_ALERT_COPY[kind];
  const focusField = () => {
    if (typeof document === 'undefined' && !focusTarget) return;
    const el =
      typeof focusTarget === 'string'
        ? document.getElementById(focusTarget)
        : focusTarget || null;
    if (el && typeof el.focus === 'function') {
      el.focus();
      if (typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  };

  return Swal.fire({
    icon: 'warning',
    title: copy.title,
    text: copy.text,
    confirmButtonText: copy.confirmButtonText,
    confirmButtonColor: '#2563eb',
    allowOutsideClick: false,
    allowEscapeKey: true,
    customClass: {
      container: 'nw-swal-top-z',
    },
    didOpen: (popup) => {
      const container = popup.closest('.swal2-container') as HTMLElement | null;
      if (container) {
        container.style.zIndex = '9999';
      }
    },
    didClose: () => {
      focusField();
    },
  });
}
