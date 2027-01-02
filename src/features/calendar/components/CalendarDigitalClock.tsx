import React from 'react';
import { formatIstDigitalClockParts, useCalendarNowMs } from '../hooks/useCalendarClock.js';

export interface CalendarDigitalClockProps {
  className?: string;
}

/**
 * Compact, content-sized deep-navy IST live digital clock for the Calendar toolbar center.
 * - No redundant date line (the CRM header already shows the date).
 * - Isolated via React.memo + shared useCalendarNowMs() so ONLY this pill re-renders per second.
 * - Uses aria-live="off" so screen readers never announce every second.
 */
export const CalendarDigitalClock: React.FC<CalendarDigitalClockProps> = React.memo(
  ({ className = '' }) => {
    const nowMs = useCalendarNowMs(true);
    const { hh, mm, ss, ampm } = formatIstDigitalClockParts(nowMs);

    return (
      <div
        data-testid="calendar-digital-clock"
        aria-live="off"
        aria-label={`Current time ${hh}:${mm} ${ampm} IST`}
        className={`h-9 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F172A] border border-slate-800 px-3 shrink-0 shadow-xs ${className}`}
      >
        <span className="font-mono text-[13px] sm:text-sm font-bold tracking-wider text-white tabular-nums leading-none whitespace-nowrap">
          {hh}
          <span className="text-[#60A5FA] mx-0.5">:</span>
          {mm}
          <span className="text-[#60A5FA] mx-0.5">:</span>
          {ss}
        </span>
        <span className="text-[10px] font-bold text-[#93C5FD] uppercase tracking-wide leading-none whitespace-nowrap">
          {ampm}
        </span>
        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-blue-500/20 border border-blue-400/30 text-[9px] font-bold text-[#93C5FD] tracking-wider leading-none whitespace-nowrap">
          IST
        </span>
      </div>
    );
  },
);

CalendarDigitalClock.displayName = 'CalendarDigitalClock';
