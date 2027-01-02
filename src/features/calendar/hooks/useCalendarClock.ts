import { useSyncExternalStore } from 'react';
import { CALENDAR_TIMEZONE } from '../calendarUtils.js';

/**
 * Single shared, visibility-aware 1-second timestamp store for the Calendar module.
 * - Strictly ONE interval for the entire page regardless of how many countdown badges are mounted.
 * - Pauses ticking when the tab is hidden (`document.hidden === true`) to save CPU/battery.
 * - Recalculates immediately via `Date.now()` when returning visible (zero drift after sleep).
 * - NEVER triggers any API request, network call, or Calendar data refresh.
 */
const subscribers = new Set<() => void>();
let currentNowMs = Date.now();
let intervalId: number | null = null;
let visibilityListenerAttached = false;

function notifyAll() {
  currentNowMs = Date.now();
  subscribers.forEach((cb) => cb());
}

function startTimer() {
  if (typeof window === 'undefined') return;
  if (intervalId !== null) return;
  if (typeof document !== 'undefined' && document.hidden) return;
  currentNowMs = Date.now();
  intervalId = window.setInterval(notifyAll, 1000);
}

function stopTimer() {
  if (typeof window === 'undefined') return;
  if (intervalId !== null) {
    window.clearInterval(intervalId);
    intervalId = null;
  }
}

function handleVisibilityChange() {
  if (typeof document === 'undefined') return;
  if (document.hidden) {
    stopTimer();
  } else {
    notifyAll();
    if (subscribers.size > 0) startTimer();
  }
}

function subscribe(callback: () => void): () => void {
  subscribers.add(callback);
  if (typeof document !== 'undefined' && !visibilityListenerAttached) {
    document.addEventListener('visibilitychange', handleVisibilityChange);
    visibilityListenerAttached = true;
  }
  if (subscribers.size === 1) {
    currentNowMs = Date.now();
    startTimer();
  }
  return () => {
    subscribers.delete(callback);
    if (subscribers.size === 0) {
      stopTimer();
      if (typeof document !== 'undefined' && visibilityListenerAttached) {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        visibilityListenerAttached = false;
      }
    }
  };
}

function getSnapshot(): number {
  return currentNowMs;
}

function getServerSnapshot(): number {
  return Date.now();
}

export function useCalendarNowMs(enabled = true): number {
  return useSyncExternalStore(
    enabled ? subscribe : () => () => {},
    getSnapshot,
    getServerSnapshot,
  );
}

const IST_TIME_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: CALENDAR_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: true,
});

const IST_DATE_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  timeZone: CALENDAR_TIMEZONE,
  weekday: 'long',
  day: '2-digit',
  month: 'long',
  year: 'numeric',
});

const IST_DATE_KEY_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: CALENDAR_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export interface IstClockParts {
  hh: string;
  mm: string;
  ss: string;
  ampm: string;
  dateLine: string;
  dateKey: string;
}

export function formatIstDigitalClockParts(nowMs: number): IstClockParts {
  const dt = new Date(Number.isFinite(nowMs) ? nowMs : Date.now());
  let hh = '12';
  let mm = '00';
  let ss = '00';
  let ampm = 'AM';
  for (const p of IST_TIME_FORMATTER.formatToParts(dt)) {
    if (p.type === 'hour') hh = p.value.padStart(2, '0');
    else if (p.type === 'minute') mm = p.value.padStart(2, '0');
    else if (p.type === 'second') ss = p.value.padStart(2, '0');
    else if (p.type === 'dayPeriod') ampm = p.value.toUpperCase();
  }
  const dateLine = IST_DATE_FORMATTER.format(dt);
  const dateKey = IST_DATE_KEY_FORMATTER.format(dt);
  return { hh, mm, ss, ampm, dateLine, dateKey };
}

/**
 * Converts a YYYY-MM-DD + time label (e.g. "02:30 PM", "14:30") strictly in Asia/Kolkata (+05:30)
 * into a UTC epoch timestamp in milliseconds.
 * Returns null for Anytime, blank, or unparseable values (never invents a time).
 */
export function parseIstScheduledUtcMs(
  scheduledDate: string | null | undefined,
  scheduledTime: string | null | undefined,
  isAnytime?: boolean,
): number | null {
  if (isAnytime) return null;
  if (!scheduledDate || !/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate.trim())) return null;
  const rawTime = String(scheduledTime || '').trim();
  if (!rawTime || rawTime === '—' || /^anytime$/i.test(rawTime)) return null;

  let hour24 = -1;
  let minute = -1;
  const m12 = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)$/i.exec(rawTime);
  if (m12) {
    const h = parseInt(m12[1], 10);
    const min = parseInt(m12[2], 10);
    const period = m12[4].toUpperCase();
    if (h < 1 || h > 12 || min < 0 || min > 59) return null;
    hour24 = period === 'PM' ? (h === 12 ? 12 : h + 12) : h === 12 ? 0 : h;
    minute = min;
  } else {
    const m24 = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(rawTime);
    if (!m24) return null;
    const h = parseInt(m24[1], 10);
    const min = parseInt(m24[2], 10);
    if (h < 0 || h > 23 || min < 0 || min > 59) return null;
    hour24 = h;
    minute = min;
  }

  const hh = String(hour24).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  // India Standard Time (Asia/Kolkata) is fixed UTC+05:30 with no DST.
  const ms = Date.parse(`${scheduledDate.trim()}T${hh}:${mm}:00+05:30`);
  return Number.isNaN(ms) ? null : ms;
}

export function formatCountdownDuration(absSeconds: number, includeDays = false): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(absSeconds) ? absSeconds : 0));
  const days = Math.floor(safe / 86400);
  const remAfterDays = includeDays ? safe % 86400 : safe;
  const hours = Math.floor(remAfterDays / 3600);
  const minutes = Math.floor((remAfterDays % 3600) / 60);
  const seconds = remAfterDays % 60;
  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (includeDays && days > 0) {
    return `${String(days).padStart(2, '0')}d ${hh}:${mm}:${ss}`;
  }
  return `${hh}:${mm}:${ss}`;
}

export type FollowUpCountdownKind =
  | 'OVERDUE'
  | 'DUE_SOON'
  | 'TODAY'
  | 'FUTURE'
  | 'COMPLETED'
  | 'ANYTIME'
  | 'NONE';

export interface FollowUpCountdownState {
  kind: FollowUpCountdownKind;
  label: string;
}

export function computeFollowUpCountdownState(input: {
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  isAnytime?: boolean;
  followUpStatus?: string | null;
  taskStatus?: string | null;
  actualActivityTime?: string | null;
  nowMs: number;
}): FollowUpCountdownState {
  const statusUp = String(input.followUpStatus || '').trim().toUpperCase();
  const taskUp = String(input.taskStatus || '').trim().toUpperCase();

  if (statusUp === 'COMPLETED' || taskUp === 'COMPLETED') {
    const suffix = input.actualActivityTime && input.actualActivityTime !== '—'
      ? ` · ${input.actualActivityTime}`
      : '';
    return { kind: 'COMPLETED', label: `Completed${suffix}` };
  }
  if (taskUp === 'CANCELLED' || taskUp === 'SUPERSEDED') {
    return { kind: 'NONE', label: '' };
  }
  if (statusUp === 'NEW_LEAD' || statusUp === 'HISTORICAL') {
    return { kind: 'NONE', label: '' };
  }
  if (input.isAnytime || !input.scheduledTime || /^anytime$/i.test(input.scheduledTime.trim())) {
    return { kind: 'ANYTIME', label: 'Anytime' };
  }

  const targetMs = parseIstScheduledUtcMs(input.scheduledDate, input.scheduledTime, input.isAnytime);
  if (targetMs === null) {
    return { kind: 'ANYTIME', label: 'Anytime' };
  }

  const nowMs = Number.isFinite(input.nowMs) ? input.nowMs : Date.now();
  const diffSec = Math.floor((targetMs - nowMs) / 1000);

  if (diffSec < 0) {
    return {
      kind: 'OVERDUE',
      label: `Overdue by ${formatCountdownDuration(Math.abs(diffSec), Math.abs(diffSec) >= 86400)}`,
    };
  }
  if (diffSec <= 300) {
    return {
      kind: 'DUE_SOON',
      label: `Due in ${formatCountdownDuration(diffSec, false)}`,
    };
  }

  const todayKey = formatIstDigitalClockParts(nowMs).dateKey;
  if (input.scheduledDate && input.scheduledDate.trim() === todayKey) {
    return {
      kind: 'TODAY',
      label: `Due in ${formatCountdownDuration(diffSec, false)}`,
    };
  }

  return {
    kind: 'FUTURE',
    label: `Due in ${formatCountdownDuration(diffSec, true)}`,
  };
}

export function getActiveTimerSubscriberCount(): number {
  return subscribers.size;
}
