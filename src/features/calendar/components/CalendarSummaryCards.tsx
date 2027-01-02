import React from 'react';
import {
  AlertCircle,
  CalendarClock,
  CalendarCheck,
  CalendarPlus,
  UserPlus,
} from 'lucide-react';
import {
  CalendarStatusFilter,
  CalendarSummaryTotals,
} from '../../../types/calendar.types.js';

export interface CalendarSummaryCardsProps {
  counts: CalendarSummaryTotals;
  activeStatus: CalendarStatusFilter;
  onSelectStatus: (status: CalendarStatusFilter) => void;
}

interface CardDef {
  status: CalendarStatusFilter;
  label: string;
  shortLabel: string;
  valueKey: keyof CalendarSummaryTotals;
  icon: React.FC<{ className?: string }>;
  containerCls: string;
  activeCls: string;
  valueCls: string;
  iconWrapCls: string;
  mobileSpanCls: string;
}

// Exactly five cards:
// - Mobile (<lg): Row 1 = Total Outstanding | New Leads (2 equal), Row 2 = Pending | Today | Future (3 equal) — ZERO horizontal scroll!
// - Desktop (lg+): 5 equal-width cards in one row.
const CARD_DEFS: CardDef[] = [
  {
    status: 'OUTSTANDING',
    label: 'Total Open Follow-ups',
    shortLabel: 'Open F/U',
    valueKey: 'totalOutstanding',
    icon: CalendarClock,
    containerCls: 'bg-white border-slate-200 hover:border-slate-300',
    activeCls: 'ring-1 ring-slate-400 border-slate-400 bg-slate-50/80',
    valueCls: 'text-[#0F172A]',
    iconWrapCls: 'bg-slate-100 text-slate-700 border border-slate-200/80',
    mobileSpanCls: 'col-span-3 lg:col-span-1',
  },
  {
    status: 'NEW_LEAD',
    label: 'New Leads',
    shortLabel: 'New Leads',
    valueKey: 'newLeads',
    icon: UserPlus,
    containerCls: 'bg-[#F5F3FF]/70 border-[#DDD6FE] hover:border-violet-300',
    activeCls: 'ring-1 ring-[#7C3AED]/70 border-[#7C3AED] bg-[#F5F3FF]',
    valueCls: 'text-[#7C3AED]',
    iconWrapCls: 'bg-white text-[#7C3AED] border border-[#DDD6FE]',
    mobileSpanCls: 'col-span-3 lg:col-span-1',
  },
  {
    status: 'PENDING',
    label: 'Pending Follow-ups',
    shortLabel: 'Pending',
    valueKey: 'pending',
    icon: AlertCircle,
    containerCls: 'bg-[#FEF2F2]/70 border-[#FECACA] hover:border-red-300',
    activeCls: 'ring-1 ring-[#DC2626]/70 border-[#DC2626] bg-[#FEF2F2]',
    valueCls: 'text-[#DC2626]',
    iconWrapCls: 'bg-white text-[#DC2626] border border-[#FECACA]',
    mobileSpanCls: 'col-span-2 lg:col-span-1',
  },
  {
    status: 'TODAY',
    label: "Today's Follow-ups",
    shortLabel: 'Today',
    valueKey: 'today',
    icon: CalendarCheck,
    containerCls: 'bg-[#EFF6FF]/70 border-[#BFDBFE] hover:border-blue-300',
    activeCls: 'ring-1 ring-[#2563EB]/70 border-[#2563EB] bg-[#EFF6FF]',
    valueCls: 'text-[#2563EB]',
    iconWrapCls: 'bg-white text-[#2563EB] border border-[#BFDBFE]',
    mobileSpanCls: 'col-span-2 lg:col-span-1',
  },
  {
    status: 'FUTURE',
    label: 'Future Follow-ups',
    shortLabel: 'Future',
    valueKey: 'future',
    icon: CalendarPlus,
    containerCls: 'bg-[#F0FDF4]/70 border-[#BBF7D0] hover:border-green-300',
    activeCls: 'ring-1 ring-[#15803D]/70 border-[#15803D] bg-[#F0FDF4]',
    valueCls: 'text-[#15803D]',
    iconWrapCls: 'bg-white text-[#15803D] border border-[#BBF7D0]',
    mobileSpanCls: 'col-span-2 lg:col-span-1',
  },
];

export const CalendarSummaryCards: React.FC<CalendarSummaryCardsProps> = ({
  counts,
  activeStatus,
  onSelectStatus,
}) => {
  const newEarlier = counts.newLeadsEarlier ?? 0;
  const newInPeriod = counts.newLeadsInPeriod ?? counts.newLeads;
  const newLeadsTooltip =
    newEarlier > 0
      ? `All currently untouched eligible New Leads in scope (${newInPeriod} created in this period, ${newEarlier} carried over from earlier months)`
      : 'All currently untouched eligible New Leads in scope (including any earlier untouched backlog)';

  return (
    <div
      data-testid="calendar-kpi-grid"
      className="grid grid-cols-6 gap-2 lg:grid-cols-5 lg:gap-2.5"
      aria-label="Follow-up calendar summary metrics"
    >
      {CARD_DEFS.map((card) => {
        const Icon = card.icon;
        const isActive = activeStatus === card.status;
        const value = (counts[card.valueKey] as number | undefined) ?? 0;

        return (
          <button
            key={card.status}
            type="button"
            onClick={() => onSelectStatus(card.status)}
            aria-pressed={isActive}
            title={card.status === 'NEW_LEAD' ? newLeadsTooltip : undefined}
            data-testid={`calendar-kpi-${card.status.toLowerCase()}`}
            className={`${card.mobileSpanCls} relative min-w-0 min-h-[68px] lg:h-[84px] flex flex-col justify-between text-left rounded-xl border px-2.5 py-2 lg:px-3 lg:py-2.5 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${card.containerCls} ${
              isActive ? card.activeCls : 'hover:shadow-xs'
            }`}
          >
            <div className="flex items-start justify-between gap-1 w-full">
              <div className="min-w-0">
                <p className="text-[10.5px] sm:text-[11px] font-semibold text-slate-600 leading-tight truncate lg:hidden">
                  {card.shortLabel}
                </p>
                <p className="hidden lg:block text-[11.5px] font-semibold text-slate-600 leading-tight">
                  {card.label}
                </p>
              </div>
              <span
                className={`h-6 w-6 lg:h-7 lg:w-7 rounded-lg inline-flex items-center justify-center shrink-0 ${card.iconWrapCls}`}
              >
                <Icon className="h-3 w-3 lg:h-3.5 lg:w-3.5" />
              </span>
            </div>

            <div className="flex items-baseline justify-between gap-1 w-full">
              <span className={`text-lg sm:text-xl lg:text-[22px] font-bold tracking-tight leading-none tabular-nums ${card.valueCls}`}>
                {value}
              </span>
              {card.status === 'NEW_LEAD' && (
                <span className="text-[9.5px] sm:text-[10px] font-semibold text-[#7C3AED] truncate">
                  {newEarlier > 0 ? `+${newEarlier} earlier` : 'Untouched'}
                </span>
              )}
              {card.status === 'OUTSTANDING' && isActive && (
                <span className="hidden sm:inline text-[10px] font-semibold text-slate-500">Active</span>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
};
