import React from 'react';
import { ChevronRight, Calendar as CalendarIcon } from 'lucide-react';
import {
  CalendarDayBucket,
  CalendarDetailTab,
  CalendarStatusFilter,
} from '../../../types/calendar.types.js';
import {
  formatShortDate,
  formatWeekdayShort,
  parseDateKey,
} from '../calendarUtils.js';

export interface CalendarWeekViewProps {
  weekDays: string[];
  todayKey: string;
  selectedDate: string;
  daysByKey: Map<string, CalendarDayBucket>;
  onOpenDateDetails: (
    dateKey: string,
    opts?: { status?: CalendarStatusFilter; tab?: CalendarDetailTab },
  ) => void;
}

export const CalendarWeekView: React.FC<CalendarWeekViewProps> = ({
  weekDays,
  todayKey,
  selectedDate,
  daysByKey,
  onOpenDateDetails,
}) => {
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-xs overflow-hidden">
      {/* Desktop 7-Column Week Grid */}
      <div className="hidden lg:grid lg:grid-cols-7 lg:divide-x divide-[#E2E8F0]">
        {weekDays.map((dateKey) => {
          const bucket = daysByKey.get(dateKey);
          const isToday = dateKey === todayKey;
          const isSelected = dateKey === selectedDate;
          const parsed = parseDateKey(dateKey);
          const hasAny = Boolean(
            bucket &&
              (bucket.totalOutstanding > 0 || bucket.newLeads > 0 || bucket.completed > 0),
          );

          return (
            <div
              key={dateKey}
              role="button"
              tabIndex={0}
              onClick={() => onOpenDateDetails(dateKey)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpenDateDetails(dateKey);
                }
              }}
              className={`flex flex-col text-left min-h-[250px] p-3 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB] ${
                isToday
                  ? 'bg-[#EFF6FF]/60 hover:bg-[#EFF6FF]'
                  : isSelected
                  ? 'bg-slate-50 hover:bg-slate-100'
                  : 'bg-white hover:bg-[#F8FAFC]'
              }`}
            >
              <div className="flex items-start justify-between gap-2 pb-2.5 mb-2.5 border-b border-[#E2E8F0] w-full">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                    {formatWeekdayShort(dateKey)}
                  </p>
                  <div className="flex items-center gap-1.5 mt-1">
                    <span
                      className={`text-lg font-bold tabular-nums leading-none ${
                        isToday
                          ? 'inline-flex items-center justify-center h-7 w-7 rounded-full bg-[#2563EB] text-white text-sm'
                          : 'text-[#0F172A]'
                      }`}
                    >
                      {parsed.day}
                    </span>
                    {isToday && (
                      <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#2563EB] text-white">
                        Today
                      </span>
                    )}
                  </div>
                </div>
                {bucket && bucket.totalOutstanding > 0 && (
                  <span
                    className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full text-[10px] font-bold bg-[#0F172A] text-white tabular-nums"
                    title="Unique outstanding follow-ups"
                  >
                    {bucket.totalOutstanding}
                  </span>
                )}
              </div>

              {hasAny ? (
                <div className="flex flex-col gap-2 w-full flex-1">
                  {bucket!.newLeads > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenDateDetails(dateKey, { status: 'NEW_LEAD', tab: 'leads' });
                      }}
                      className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-[#F5F3FF] border border-[#DDD6FE] text-[#7C3AED] hover:bg-violet-100 text-xs font-semibold cursor-pointer"
                    >
                      <span>New Leads</span>
                      <span className="font-bold tabular-nums">{bucket!.newLeads}</span>
                    </button>
                  )}
                  {bucket!.pending > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenDateDetails(dateKey, { status: 'PENDING', tab: 'leads' });
                      }}
                      className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] hover:bg-red-100 text-xs font-semibold cursor-pointer"
                    >
                      <span>Pending</span>
                      <span className="font-bold tabular-nums">{bucket!.pending}</span>
                    </button>
                  )}
                  {bucket!.today > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenDateDetails(dateKey, { status: 'TODAY', tab: 'leads' });
                      }}
                      className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-[#2563EB] hover:bg-blue-100 text-xs font-semibold cursor-pointer"
                    >
                      <span>Today&apos;s</span>
                      <span className="font-bold tabular-nums">{bucket!.today}</span>
                    </button>
                  )}
                  {bucket!.future > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenDateDetails(dateKey, { status: 'FUTURE', tab: 'leads' });
                      }}
                      className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] hover:bg-green-100 text-xs font-semibold cursor-pointer"
                    >
                      <span>Future</span>
                      <span className="font-bold tabular-nums">{bucket!.future}</span>
                    </button>
                  )}
                  {bucket!.completed > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenDateDetails(dateKey, { status: 'ALL_RECORDS', tab: 'completed' });
                      }}
                      className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-[#F1F5F9] border border-[#CBD5E1] text-[#475569] hover:bg-slate-200 text-xs font-semibold cursor-pointer"
                    >
                      <span>Completed</span>
                      <span className="font-bold tabular-nums">{bucket!.completed}</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-slate-400 text-xs gap-1">
                  <CalendarIcon className="h-4 w-4 opacity-50" />
                  <span>No records</span>
                </div>
              )}

              <div className="mt-3 pt-2 border-t border-[#E2E8F0] w-full flex items-center justify-between text-[11px] font-semibold text-[#2563EB]">
                <span>Open Day</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Tablet & Mobile Vertical Day Cards */}
      <div className="lg:hidden divide-y divide-[#E2E8F0]">
        {weekDays.map((dateKey) => {
          const bucket = daysByKey.get(dateKey);
          const isToday = dateKey === todayKey;
          const hasAny = Boolean(
            bucket &&
              (bucket.totalOutstanding > 0 || bucket.newLeads > 0 || bucket.completed > 0),
          );

          return (
            <button
              key={dateKey}
              type="button"
              onClick={() => onOpenDateDetails(dateKey)}
              className={`w-full text-left p-3.5 transition-colors flex flex-col gap-2.5 cursor-pointer ${
                isToday ? 'bg-[#EFF6FF]/60 hover:bg-[#EFF6FF]' : 'bg-white hover:bg-[#F8FAFC]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold uppercase ${
                      isToday ? 'bg-[#2563EB] text-white' : 'bg-slate-100 text-[#475569]'
                    }`}
                  >
                    {formatWeekdayShort(dateKey)}
                  </span>
                  <span className="text-sm font-bold text-[#0F172A] truncate">
                    {formatShortDate(dateKey)}
                  </span>
                  {isToday && (
                    <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE]">
                      Today
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-bold text-[#0F172A] tabular-nums">
                    {bucket?.totalOutstanding || 0} out.
                  </span>
                  <ChevronRight className="h-4 w-4 text-[#475569]" />
                </div>
              </div>

              {hasAny ? (
                <div className="flex flex-wrap gap-1.5">
                  {bucket!.newLeads > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#F5F3FF] text-[#7C3AED] border border-[#DDD6FE]">
                      New {bucket!.newLeads}
                    </span>
                  )}
                  {bucket!.pending > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]">
                      Pending {bucket!.pending}
                    </span>
                  )}
                  {bucket!.today > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE]">
                      Today&apos;s {bucket!.today}
                    </span>
                  )}
                  {bucket!.future > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]">
                      Future {bucket!.future}
                    </span>
                  )}
                  {bucket!.completed > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1]">
                      Completed {bucket!.completed}
                    </span>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No records</p>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
