import React from 'react';
import { AlertCircle, Clock, CalendarPlus, CheckCircle2, Timer } from 'lucide-react';
import {
  FollowUpCountdownKind,
  computeFollowUpCountdownState,
  useCalendarNowMs,
} from '../hooks/useCalendarClock.js';

export interface FollowUpCountdownBadgeProps {
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  isAnytime?: boolean;
  followUpStatus?: string | null;
  taskStatus?: string | null;
  actualActivityTime?: string | null;
}

const BADGE_STYLES: Record<Exclude<FollowUpCountdownKind, 'NONE'>, { cls: string; Icon: React.FC<{ className?: string }> }> = {
  OVERDUE: {
    cls: 'bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]',
    Icon: AlertCircle,
  },
  DUE_SOON: {
    cls: 'bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]',
    Icon: Timer,
  },
  TODAY: {
    cls: 'bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE]',
    Icon: Clock,
  },
  FUTURE: {
    cls: 'bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]',
    Icon: CalendarPlus,
  },
  COMPLETED: {
    cls: 'bg-[#F1F5F9] text-slate-600 border border-[#CBD5E1]',
    Icon: CheckCircle2,
  },
  ANYTIME: {
    cls: 'bg-slate-50 text-slate-600 border border-slate-200',
    Icon: Clock,
  },
};

function needsLiveTick(
  followUpStatus?: string | null,
  taskStatus?: string | null,
  isAnytime?: boolean,
  scheduledTime?: string | null,
): boolean {
  const s = String(followUpStatus || '').trim().toUpperCase();
  const t = String(taskStatus || '').trim().toUpperCase();
  if (s === 'COMPLETED' || s === 'NEW_LEAD' || s === 'HISTORICAL') return false;
  if (t === 'COMPLETED' || t === 'CANCELLED' || t === 'SUPERSEDED') return false;
  if (isAnytime || !scheduledTime || scheduledTime === '—' || /^anytime$/i.test(scheduledTime.trim())) {
    return false;
  }
  return true;
}

/**
 * Isolated per-lead countdown badge using the single shared Calendar clock store.
 * - Subscribes to ticks ONLY when the follow-up is active & timed (Completed/Anytime/Cancelled do not tick).
 * - Uses aria-live="off" to avoid noisy per-second screen-reader announcements.
 */
export const FollowUpCountdownBadge: React.FC<FollowUpCountdownBadgeProps> = React.memo(
  ({ scheduledDate, scheduledTime, isAnytime, followUpStatus, taskStatus, actualActivityTime }) => {
    const live = needsLiveTick(followUpStatus, taskStatus, isAnytime, scheduledTime);
    const nowMs = useCalendarNowMs(live);
    const state = computeFollowUpCountdownState({
      scheduledDate,
      scheduledTime,
      isAnytime,
      followUpStatus,
      taskStatus,
      actualActivityTime,
      nowMs,
    });

    if (state.kind === 'NONE') return null;

    const { cls, Icon } = BADGE_STYLES[state.kind];
    return (
      <span
        data-testid={`followup-countdown-${state.kind.toLowerCase()}`}
        aria-live="off"
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-bold tabular-nums whitespace-nowrap ${cls}`}
      >
        <Icon className="h-3 w-3 shrink-0" />
        <span>{state.label}</span>
      </span>
    );
  },
);

FollowUpCountdownBadge.displayName = 'FollowUpCountdownBadge';
