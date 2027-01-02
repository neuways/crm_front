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
  scopeLabel?: string;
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
  accentBarCls: string;
}

// Exactly five equal-width cards in the approved order & colour system
const CARD_DEFS: CardDef[] = [
  {
    status: 'OUTSTANDING',
    label: 'Total Outstanding',
    shortLabel: 'Total',
    valueKey: 'totalOutstanding',
    icon: CalendarClock,
    containerCls: 'bg-white border-[#CBD5E1] hover:border-slate-400',
    activeCls: 'ring-2 ring-[#0F172A] border-[#0F172A]',
    valueCls: 'text-[#0F172A]',
    iconWrapCls: 'bg-[#0F172A] text-white',
    accentBarCls: 'bg-[#0F172A]',
  },
  {
    status: 'NEW_LEAD',
    label: 'New Leads',
    shortLabel: 'New Leads',
    valueKey: 'newLeads',
    icon: UserPlus,
    containerCls: 'bg-[#F5F3FF] border-[#DDD6FE] hover:border-violet-300',
    activeCls: 'ring-2 ring-[#7C3AED] border-[#7C3AED]',
    valueCls: 'text-[#7C3AED]',
    iconWrapCls: 'bg-white text-[#7C3AED] border border-[#DDD6FE]',
    accentBarCls: 'bg-[#7C3AED]',
  },
  {
    status: 'PENDING',
    label: 'Pending Follow-ups',
    shortLabel: 'Pending',
    valueKey: 'pending',
    icon: AlertCircle,
    containerCls: 'bg-[#FEF2F2] border-[#FECACA] hover:border-red-300',
    activeCls: 'ring-2 ring-[#DC2626] border-[#DC2626]',
    valueCls: 'text-[#DC2626]',
    iconWrapCls: 'bg-white text-[#DC2626] border border-[#FECACA]',
    accentBarCls: 'bg-[#DC2626]',
  },
  {
    status: 'TODAY',
    label: "Today's Follow-ups",
    shortLabel: "Today's",
    valueKey: 'today',
    icon: CalendarCheck,
    containerCls: 'bg-[#EFF6FF] border-[#BFDBFE] hover:border-blue-300',
    activeCls: 'ring-2 ring-[#2563EB] border-[#2563EB]',
    valueCls: 'text-[#2563EB]',
    iconWrapCls: 'bg-white text-[#2563EB] border border-[#BFDBFE]',
    accentBarCls: 'bg-[#2563EB]',
  },
  {
    status: 'FUTURE',
    label: 'Future Follow-ups',
    shortLabel: 'Future',
    valueKey: 'future',
    icon: CalendarPlus,
    containerCls: 'bg-[#F0FDF4] border-[#BBF7D0] hover:border-green-300',
    activeCls: 'ring-2 ring-[#15803D] border-[#15803D]',
    valueCls: 'text-[#15803D]',
    iconWrapCls: 'bg-white text-[#15803D] border border-[#BBF7D0]',
    accentBarCls: 'bg-[#15803D]',
  },
];

export const CalendarSummaryCards: React.FC<CalendarSummaryCardsProps> = ({
  counts,
  activeStatus,
  onSelectStatus,
  scopeLabel,
}) => {
  return (
    <div
      className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1 lg:mx-0 lg:px-0 lg:grid lg:grid-cols-5 lg:gap-3 lg:overflow-visible"
      aria-label="Follow-up calendar summary metrics"
    >
      {CARD_DEFS.map((card) => {
        const Icon = card.icon;
        const isActive = activeStatus === card.status;
        const value = counts[card.valueKey] ?? 0;

        return (
          <button
            key={card.status}
            type="button"
            onClick={() => onSelectStatus(card.status)}
            data-testid={`calendar-kpi-${card.status.toLowerCase()}`}
            className={`relative shrink-0 min-w-[150px] sm:min-w-[168px] lg:min-w-0 h-[104px] flex flex-col justify-between text-left rounded-xl border p-3.5 transition-all shadow-xs overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${card.containerCls} ${
              isActive ? card.activeCls : ''
            }`}
          >
            <div className="flex items-start justify-between gap-2 w-full">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#475569] leading-tight truncate lg:hidden">
                  {card.shortLabel}
                </p>
                <p className="hidden lg:block text-xs font-semibold text-[#475569] leading-tight">
                  {card.label}
                </p>
              </div>
              <span
                className={`h-8 w-8 rounded-lg inline-flex items-center justify-center shrink-0 ${card.iconWrapCls}`}
              >
                <Icon className="h-4 w-4" />
              </span>
            </div>

            <div className="flex items-baseline justify-between gap-2 w-full">
              <span className={`text-2xl font-bold tracking-tight tabular-nums ${card.valueCls}`}>
                {value}
              </span>
              {scopeLabel && card.status === 'OUTSTANDING' && (
                <span className="text-[10px] font-semibold uppercase tracking-wide text-[#475569] bg-slate-100 px-1.5 py-0.5 rounded">
                  {scopeLabel}
                </span>
              )}
              {card.status === 'NEW_LEAD' && (
                <span className="text-[10px] font-semibold text-[#7C3AED]">
                  Untouched
                </span>
              )}
            </div>

            {isActive && (
              <span
                className={`absolute bottom-0 left-0 right-0 h-1 ${card.accentBarCls}`}
                aria-hidden="true"
              />
            )}
          </button>
        );
      })}
    </div>
  );
};
