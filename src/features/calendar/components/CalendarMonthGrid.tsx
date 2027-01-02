import React from 'react';
import {
  ChevronRight,
  Info,
  AlertCircle,
  Clock,
  CalendarPlus,
  CheckCircle2,
} from 'lucide-react';
import {
  CalendarDayBucket,
  CalendarDetailTab,
  CalendarStatusFilter,
} from '../../../types/calendar.types.js';
import {
  STAGE_COLORS,
  WEEKDAY_LABELS,
  buildMonthGrid,
  formatReadableDate,
} from '../calendarUtils.js';

export interface CalendarMonthGridProps {
  year: number;
  month: number; // 1..12
  todayKey: string;
  selectedDate: string;
  daysByKey: Map<string, CalendarDayBucket>;
  onSelectDate: (dateKey: string) => void;
  onOpenDateDetails: (
    dateKey: string,
    opts?: { status?: CalendarStatusFilter; tab?: CalendarDetailTab; stageCode?: string },
  ) => void;
}

export const CalendarMonthGrid: React.FC<CalendarMonthGridProps> = ({
  year,
  month,
  todayKey,
  selectedDate,
  daysByKey,
  onSelectDate,
  onOpenDateDetails,
}) => {
  const cells = buildMonthGrid(year, month);
  const selectedBucket = daysByKey.get(selectedDate);

  const handleChipClick = (
    e: React.MouseEvent,
    dateKey: string,
    opts: { status?: CalendarStatusFilter; tab?: CalendarDetailTab; stageCode?: string },
  ) => {
    e.stopPropagation();
    onSelectDate(dateKey);
    onOpenDateDetails(dateKey, opts);
  };

  return (
    <div className="space-y-2.5">
      {/* Compact Legend ABOVE the calendar grid with data-clarity tooltip */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-[11px] font-medium text-slate-600">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
          <span className="inline-flex items-center gap-1">
            <AlertCircle className="h-3 w-3 text-[#DC2626]" />
            <span>Pending</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3 text-[#2563EB]" />
            <span>Today</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <CalendarPlus className="h-3 w-3 text-[#15803D]" />
            <span>Future</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="h-3 w-3 text-slate-500" />
            <span>Completed</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#7C3AED]" />
            <span>New</span>
          </span>
        </div>
        <span
          className="inline-flex items-center gap-1 text-[10.5px] text-slate-500"
          title="Top-right slate badge counts unique participating leads on that date. Completed counts individual completed tasks — so a lead with both an open follow-up and a completed task on the same day appears in both statuses while counting once in Unique leads."
        >
          <Info className="h-3.5 w-3.5 text-slate-400 shrink-0" />
          <span>Badge = unique leads · Completed = tasks</span>
        </span>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        {/* Sticky Weekday Header (Mon to Sun) */}
        <div className="sticky top-0 z-20 grid grid-cols-7 border-b border-[#E2E8F0] bg-[#F8FAFC]/95 backdrop-blur-xs">
          {WEEKDAY_LABELS.map((wd) => (
            <div
              key={wd}
              className="py-2 text-center text-[11px] font-bold uppercase tracking-wider text-slate-600"
            >
              <span className="hidden sm:inline">{wd}</span>
              <span className="sm:hidden">{wd.slice(0, 2)}</span>
            </div>
          ))}
        </div>

        {/* Date Cells Grid */}
        <div className="grid grid-cols-7 divide-x divide-y divide-[#E2E8F0]">
          {cells.map((cell) => {
            const bucket = daysByKey.get(cell.dateKey);
            const isToday = cell.dateKey === todayKey;
            const isSelected = cell.dateKey === selectedDate;
            const sortedStages = bucket?.sortedStages || [];
            const visibleStages = sortedStages.slice(0, 4);
            const extraStageCount = Math.max(0, sortedStages.length - 4);
            const uniqueCount = bucket?.uniqueLeads || 0;
            const hasNew = Boolean(bucket && bucket.newLeads > 0);
            const hasPending = Boolean(bucket && bucket.pending > 0);
            const hasToday = Boolean(bucket && bucket.today > 0);
            const hasFuture = Boolean(bucket && bucket.future > 0);
            const hasCompleted = Boolean(bucket && bucket.completed > 0);
            const hasAny = uniqueCount > 0 || hasNew || hasPending || hasToday || hasFuture || hasCompleted;

            let cellBg = 'bg-white hover:bg-[#F8FAFC]';
            if (!cell.isCurrentMonth) {
              cellBg = 'bg-slate-50/70 hover:bg-slate-100/80';
            } else if (isToday) {
              cellBg = 'bg-[#EFF6FF]/45 hover:bg-[#EFF6FF]/80';
            } else if (isSelected) {
              cellBg = 'bg-slate-50/90 hover:bg-slate-100/70';
            } else if (hasPending && cell.dateKey < todayKey) {
              cellBg = 'bg-[#FEF2F2]/25 hover:bg-[#FEF2F2]/60';
            } else if (hasFuture && cell.dateKey > todayKey) {
              cellBg = 'bg-[#F0FDF4]/35 hover:bg-[#F0FDF4]/70';
            } else if (hasCompleted && bucket!.totalOutstanding === 0 && bucket!.newLeads === 0) {
              cellBg = 'bg-slate-50/40 hover:bg-slate-100/70';
            }

            return (
              <div
                key={cell.dateKey}
                role="button"
                tabIndex={0}
                data-testid={`calendar-cell-${cell.dateKey}`}
                aria-selected={isSelected}
                onClick={() => {
                  onSelectDate(cell.dateKey);
                  if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
                    onOpenDateDetails(cell.dateKey, { tab: 'time' });
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectDate(cell.dateKey);
                    onOpenDateDetails(cell.dateKey, { tab: 'time' });
                  }
                }}
                className={`group relative flex flex-col justify-between text-left transition-colors min-h-[54px] lg:min-h-[118px] p-1.5 lg:p-2 cursor-pointer focus-visible:outline-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-[#2563EB] ${cellBg} ${
                  isSelected && !isToday
                    ? 'z-10 ring-[1.5px] ring-inset ring-slate-700'
                    : isSelected && isToday
                    ? 'z-10 ring-[1.5px] ring-inset ring-[#2563EB]'
                    : ''
                }`}
                aria-label={`${formatReadableDate(cell.dateKey)}${
                  uniqueCount > 0 ? `, ${uniqueCount} unique leads` : ''
                }${hasPending ? `, ${bucket!.pending} pending` : ''}${hasToday ? `, ${bucket!.today} today` : ''}${hasFuture ? `, ${bucket!.future} future` : ''}${hasCompleted ? `, ${bucket!.completed} completed` : ''}`}
              >
                {/* Top Row: Date number + Today label + soft Unique Leads pill */}
                <div className="flex items-center justify-between gap-1 w-full">
                  <div className="flex items-center gap-1 min-w-0">
                    <span
                      className={`text-xs sm:text-[13px] font-bold leading-none tabular-nums ${
                        isToday
                          ? 'inline-flex items-center justify-center h-6 w-6 rounded-full bg-[#2563EB] text-white'
                          : cell.isCurrentMonth
                          ? 'text-[#0F172A]'
                          : 'text-slate-400'
                      }`}
                    >
                      {cell.day}
                    </span>
                    {isToday && (
                      <span className="hidden lg:inline-flex items-center text-[9.5px] font-bold uppercase tracking-wide text-[#2563EB]">
                        Today
                      </span>
                    )}
                  </div>

                  {uniqueCount > 0 && cell.isCurrentMonth && (
                    <span
                      className="hidden lg:inline-flex items-center justify-center min-w-[22px] h-[19px] px-1.5 rounded-md text-[10.5px] font-semibold bg-slate-100 text-slate-700 border border-slate-200/80 tabular-nums shrink-0"
                      title={`${uniqueCount} unique participating lead${uniqueCount === 1 ? '' : 's'} on this date`}
                    >
                      {uniqueCount}
                    </span>
                  )}
                </div>

                {/* Desktop: Top 4 non-zero stage rows + "+N more" + readable status chips */}
                {hasAny && (
                  <div className="hidden lg:flex flex-col gap-1 mt-1.5 w-full flex-1">
                    {visibleStages.map((st) => {
                      const style = STAGE_COLORS[st.stageCode] || STAGE_COLORS.CONNECTED;
                      return (
                        <button
                          key={st.stageCode}
                          type="button"
                          onClick={(e) =>
                            handleChipClick(e, cell.dateKey, {
                              status: 'ALL_RECORDS',
                              tab: 'time',
                              stageCode: st.stageCode,
                            })
                          }
                          title={`${st.label}: ${st.count}`}
                          className={`w-full flex items-center justify-between gap-1 px-1.5 py-0.5 rounded text-[10.5px] font-medium leading-tight cursor-pointer hover:brightness-95 transition-all ${style.badgeCls}`}
                        >
                          <span className="inline-flex items-center gap-1 min-w-0">
                            <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${style.dotCls}`} />
                            <span className="truncate">{style.shortLabel}</span>
                          </span>
                          <span className="tabular-nums font-bold shrink-0">{st.count}</span>
                        </button>
                      );
                    })}

                    {extraStageCount > 0 && (
                      <button
                        type="button"
                        onClick={(e) =>
                          handleChipClick(e, cell.dateKey, {
                            status: 'ALL_RECORDS',
                            tab: 'time',
                          })
                        }
                        className="text-left px-1 text-[10.5px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                      >
                        +{extraStageCount} more
                      </button>
                    )}

                    {/* Readable Operational Status Strip */}
                    {(hasPending || hasToday || hasFuture || hasCompleted) && (
                      <div className="mt-auto pt-1 flex items-center gap-1 flex-wrap">
                        {hasPending && (
                          <button
                            type="button"
                            onClick={(e) =>
                              handleChipClick(e, cell.dateKey, { status: 'PENDING', tab: 'time' })
                            }
                            title={`${bucket!.pending} Pending follow-ups`}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA] tabular-nums cursor-pointer hover:bg-red-100"
                          >
                            <AlertCircle className="h-2.5 w-2.5 shrink-0" />
                            <span>{bucket!.pending}</span>
                            <span className="hidden xl:inline">Pending</span>
                          </button>
                        )}
                        {hasToday && (
                          <button
                            type="button"
                            onClick={(e) =>
                              handleChipClick(e, cell.dateKey, { status: 'TODAY', tab: 'time' })
                            }
                            title={`${bucket!.today} Today's follow-ups`}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE] tabular-nums cursor-pointer hover:bg-blue-100"
                          >
                            <Clock className="h-2.5 w-2.5 shrink-0" />
                            <span>{bucket!.today}</span>
                            <span className="hidden xl:inline">Today</span>
                          </button>
                        )}
                        {hasFuture && (
                          <button
                            type="button"
                            onClick={(e) =>
                              handleChipClick(e, cell.dateKey, { status: 'FUTURE', tab: 'time' })
                            }
                            title={`${bucket!.future} Future follow-ups`}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] tabular-nums cursor-pointer hover:bg-green-100"
                          >
                            <CalendarPlus className="h-2.5 w-2.5 shrink-0" />
                            <span>{bucket!.future}</span>
                            <span className="hidden xl:inline">Future</span>
                          </button>
                        )}
                        {hasCompleted && (
                          <button
                            type="button"
                            onClick={(e) =>
                              handleChipClick(e, cell.dateKey, {
                                status: 'ALL_RECORDS',
                                tab: 'time',
                              })
                            }
                            title={`${bucket!.completed} Completed follow-up task(s)`}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#F1F5F9] text-slate-600 border border-[#CBD5E1] tabular-nums cursor-pointer hover:bg-slate-200"
                          >
                            <CheckCircle2 className="h-2.5 w-2.5 shrink-0" />
                            <span>{bucket!.completed}</span>
                            <span className="hidden xl:inline">Done</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Compact Mobile & Tablet Indicators (count + overdue/today/future status dots) */}
                {hasAny && (
                  <div className="flex lg:hidden flex-col items-center gap-0.5 mt-1 w-full">
                    {uniqueCount > 0 && (
                      <span className="text-[10px] font-bold text-[#0F172A] tabular-nums leading-none">
                        {uniqueCount}
                      </span>
                    )}
                    <div className="flex items-center justify-center gap-0.5">
                      {hasPending && <span className="h-1.5 w-1.5 rounded-full bg-[#DC2626]" title="Pending" />}
                      {hasToday && <span className="h-1.5 w-1.5 rounded-full bg-[#2563EB]" title="Today" />}
                      {hasFuture && <span className="h-1.5 w-1.5 rounded-full bg-[#15803D]" title="Future" />}
                      {hasNew && <span className="h-1.5 w-1.5 rounded-full bg-[#7C3AED]" title="New Leads" />}
                      {!hasPending && !hasToday && !hasFuture && !hasNew && hasCompleted && (
                        <span className="h-1.5 w-1.5 rounded-full bg-slate-400" title="Completed" />
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Mobile & Tablet Selected Date Summary Card */}
      <div className="lg:hidden bg-white border border-[#E2E8F0] rounded-xl p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#0F172A] truncate">
              {formatReadableDate(selectedDate)}
            </p>
            <p className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
              {selectedBucket?.uniqueLeads || 0} unique lead
              {(selectedBucket?.uniqueLeads || 0) === 1 ? '' : 's'}
              {selectedBucket?.pending ? ` · ${selectedBucket.pending} pending` : ''}
              {selectedBucket?.today ? ` · ${selectedBucket.today} today` : ''}
              {selectedBucket?.completed ? ` · ${selectedBucket.completed} completed` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenDateDetails(selectedDate)}
            className="min-h-[40px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold shrink-0 cursor-pointer"
          >
            <span>Open Day</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {(selectedBucket?.sortedStages || []).length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {selectedBucket!.sortedStages.map((st) => {
              const style = STAGE_COLORS[st.stageCode] || STAGE_COLORS.CONNECTED;
              return (
                <button
                  key={st.stageCode}
                  type="button"
                  onClick={() =>
                    onOpenDateDetails(selectedDate, {
                      status: 'ALL_RECORDS',
                      tab: 'time',
                      stageCode: st.stageCode,
                    })
                  }
                  className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold cursor-pointer ${style.badgeCls}`}
                >
                  {style.shortLabel}: {st.count}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
