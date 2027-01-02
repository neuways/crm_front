import React from 'react';
import { ChevronRight } from 'lucide-react';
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
    <div className="space-y-3">
      <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-xs overflow-hidden">
        {/* Weekday Header (Mon to Sun) */}
        <div className="grid grid-cols-7 border-b border-[#E2E8F0] bg-[#F8FAFC]">
          {WEEKDAY_LABELS.map((wd) => (
            <div
              key={wd}
              className="py-2 sm:py-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-[#475569]"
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
            const hasPending = Boolean(bucket && bucket.pending > 0);
            const hasToday = Boolean(bucket && bucket.today > 0);
            const hasFuture = Boolean(bucket && bucket.future > 0);
            const hasCompleted = Boolean(bucket && bucket.completed > 0);
            const hasAny = uniqueCount > 0 || hasPending || hasToday || hasFuture || hasCompleted;

            let cellBg = 'bg-white hover:bg-[#F8FAFC]';
            if (!cell.isCurrentMonth) {
              cellBg = 'bg-slate-50/70 hover:bg-slate-100/80';
            } else if (isToday) {
              cellBg = 'bg-[#EFF6FF]/60 hover:bg-[#EFF6FF]';
            } else if (hasPending && cell.dateKey < todayKey) {
              cellBg = 'bg-[#FEF2F2]/35 hover:bg-[#FEF2F2]/70';
            } else if (hasFuture && cell.dateKey > todayKey) {
              cellBg = 'bg-[#F0FDF4]/50 hover:bg-[#F0FDF4]';
            } else if (hasCompleted && bucket!.totalOutstanding === 0 && bucket!.newLeads === 0) {
              cellBg = 'bg-slate-50/45 hover:bg-slate-100/70';
            }

            return (
              <div
                key={cell.dateKey}
                role="button"
                tabIndex={0}
                data-testid={`calendar-cell-${cell.dateKey}`}
                onClick={() => {
                  onSelectDate(cell.dateKey);
                  if (typeof window !== 'undefined' && window.innerWidth >= 640) {
                    onOpenDateDetails(cell.dateKey, { tab: 'stages' });
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectDate(cell.dateKey);
                    onOpenDateDetails(cell.dateKey, { tab: 'stages' });
                  }
                }}
                className={`group relative flex flex-col justify-between text-left transition-colors min-h-[62px] sm:min-h-[132px] lg:min-h-[146px] p-1.5 sm:p-2 cursor-pointer focus-visible:outline-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-[#2563EB] ${cellBg} ${
                  isSelected
                    ? 'z-10 ring-2 ring-inset ring-[#2563EB]'
                    : isToday
                    ? 'z-[5] ring-2 ring-inset ring-[#2563EB]/80'
                    : ''
                }`}
                aria-label={`${formatReadableDate(cell.dateKey)}${
                  uniqueCount > 0 ? `, ${uniqueCount} unique leads` : ''
                }${bucket?.totalOutstanding ? `, ${bucket.totalOutstanding} outstanding` : ''}`}
              >
                {/* Top Row: Date number + TODAY + Unique Leads badge */}
                <div className="flex items-start justify-between gap-1 w-full">
                  <div className="flex items-center gap-1 flex-wrap min-w-0">
                    <span
                      className={`text-xs sm:text-sm font-bold leading-none tabular-nums ${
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
                      <span className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-[#2563EB] text-white">
                        Today
                      </span>
                    )}
                  </div>

                  {uniqueCount > 0 && cell.isCurrentMonth && (
                    <span
                      className="hidden sm:inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-bold bg-[#0F172A] text-white tabular-nums shrink-0"
                      title={`${uniqueCount} unique participating lead(s) on this date`}
                    >
                      {uniqueCount}
                    </span>
                  )}
                </div>

                {/* Desktop: Up to 4 non-zero Current Stage rows + "+N more" + subtle status chips */}
                {hasAny && (
                  <div className="hidden sm:flex flex-col gap-1 mt-1.5 w-full flex-1">
                    {visibleStages.map((st) => {
                      const style = STAGE_COLORS[st.stageCode] || STAGE_COLORS.CONNECTED;
                      return (
                        <button
                          key={st.stageCode}
                          type="button"
                          onClick={(e) =>
                            handleChipClick(e, cell.dateKey, {
                              status: 'ALL_RECORDS',
                              tab: 'leads',
                              stageCode: st.stageCode,
                            })
                          }
                          className={`w-full flex items-center justify-between gap-1 px-1.5 py-0.5 rounded text-[9.5px] font-semibold leading-tight cursor-pointer hover:brightness-95 transition-all ${style.badgeCls}`}
                        >
                          <span className="truncate">{style.shortLabel}</span>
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
                            tab: 'stages',
                          })
                        }
                        className="text-left px-1 text-[9.5px] font-bold text-[#2563EB] hover:underline cursor-pointer"
                      >
                        +{extraStageCount} more
                      </button>
                    )}

                    {/* Subtle Operational Status Strip */}
                    {(hasPending || hasToday || hasFuture || hasCompleted) && (
                      <div className="mt-auto pt-1 flex items-center gap-1 flex-wrap">
                        {hasPending && (
                          <button
                            type="button"
                            onClick={(e) =>
                              handleChipClick(e, cell.dateKey, { status: 'PENDING', tab: 'leads' })
                            }
                            title={`${bucket!.pending} Pending`}
                            className="px-1 py-0.2 rounded text-[8.5px] font-bold bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA] tabular-nums cursor-pointer"
                          >
                            P:{bucket!.pending}
                          </button>
                        )}
                        {hasToday && (
                          <button
                            type="button"
                            onClick={(e) =>
                              handleChipClick(e, cell.dateKey, { status: 'TODAY', tab: 'leads' })
                            }
                            title={`${bucket!.today} Today's`}
                            className="px-1 py-0.2 rounded text-[8.5px] font-bold bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE] tabular-nums cursor-pointer"
                          >
                            T:{bucket!.today}
                          </button>
                        )}
                        {hasFuture && (
                          <button
                            type="button"
                            onClick={(e) =>
                              handleChipClick(e, cell.dateKey, { status: 'FUTURE', tab: 'leads' })
                            }
                            title={`${bucket!.future} Future`}
                            className="px-1 py-0.2 rounded text-[8.5px] font-bold bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] tabular-nums cursor-pointer"
                          >
                            F:{bucket!.future}
                          </button>
                        )}
                        {hasCompleted && (
                          <button
                            type="button"
                            onClick={(e) =>
                              handleChipClick(e, cell.dateKey, {
                                status: 'ALL_RECORDS',
                                tab: 'completed',
                              })
                            }
                            title={`${bucket!.completed} Completed Follow-ups`}
                            className="px-1 py-0.2 rounded text-[8.5px] font-bold bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1] tabular-nums cursor-pointer"
                          >
                            Done:{bucket!.completed}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Compact Mobile Dots */}
                {hasAny && (
                  <div className="flex sm:hidden flex-col items-center gap-1 mt-1 w-full">
                    {uniqueCount > 0 && (
                      <span className="text-[10px] font-bold text-[#0F172A] tabular-nums leading-none">
                        {uniqueCount}
                      </span>
                    )}
                    <div className="flex items-center justify-center gap-0.5 flex-wrap">
                      {sortedStages.slice(0, 4).map((st) => {
                        const style = STAGE_COLORS[st.stageCode] || STAGE_COLORS.CONNECTED;
                        return (
                          <span
                            key={st.stageCode}
                            className={`h-1.5 w-1.5 rounded-full ${style.dotCls}`}
                            title={st.label}
                          />
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Compact Legend */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 sm:px-4 py-2.5 border-t border-[#E2E8F0] bg-[#F8FAFC] text-[10.5px] font-medium text-[#475569]">
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#DC2626]" />P: Pending</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#2563EB]" />T: Today&apos;s</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#15803D]" />F: Future</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#64748B]" />Done: Completed</span>
          <span className="hidden md:inline-flex items-center gap-1 ml-auto text-[10px] text-slate-500">
            Top-right dark badge = unique participating leads on that date
          </span>
        </div>
      </div>

      {/* Mobile Selected Date Summary Card */}
      <div className="sm:hidden bg-white border border-[#E2E8F0] rounded-xl p-3.5 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#0F172A] truncate">
              {formatReadableDate(selectedDate)}
            </p>
            <p className="text-[11px] text-[#475569] mt-0.5">
              {selectedBucket?.uniqueLeads || 0} unique lead
              {(selectedBucket?.uniqueLeads || 0) === 1 ? '' : 's'} •{' '}
              {selectedBucket?.completed || 0} completed
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenDateDetails(selectedDate, { tab: 'stages' })}
            className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold shrink-0 cursor-pointer"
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
                      tab: 'leads',
                      stageCode: st.stageCode,
                    })
                  }
                  className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold cursor-pointer ${style.badgeCls}`}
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
