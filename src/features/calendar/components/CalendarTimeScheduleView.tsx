import React, { useState } from 'react';
import {
  Clock,
  ChevronDown,
  ChevronUp,
  Eye,
  PhoneCall,
  Building2,
  Wallet,
  User,
  Users,
} from 'lucide-react';
import {
  CalendarLeadRecord,
  CalendarTimeGroup,
} from '../../../types/calendar.types.js';
import { CALENDAR_COLORS, formatShortDate } from '../calendarUtils.js';

export interface CalendarTimeScheduleViewProps {
  groups: CalendarTimeGroup[];
  selectedDate: string;
  todayKey: string;
  nowMinuteOfDay?: number;
  currentTimeLabel?: string;
  onViewLeadDetails: (lead: CalendarLeadRecord) => void;
  onOpenFollowUp: (lead: CalendarLeadRecord) => void;
  isContactMasked: boolean;
}

function getStatusBadge(status: CalendarLeadRecord['followUpStatus']) {
  if (status === 'PENDING') {
    return { label: 'Pending', cls: CALENDAR_COLORS.pending.pillCls };
  }
  if (status === 'TODAY') {
    return { label: "Today's", cls: CALENDAR_COLORS.today.pillCls };
  }
  return { label: 'Future', cls: CALENDAR_COLORS.future.pillCls };
}

export const CalendarTimeScheduleView: React.FC<CalendarTimeScheduleViewProps> = ({
  groups,
  selectedDate,
  todayKey,
  nowMinuteOfDay,
  currentTimeLabel,
  onViewLeadDetails,
  onOpenFollowUp,
  isContactMasked,
}) => {
  const [collapsedKeys, setCollapsedKeys] = useState<Set<string>>(new Set());
  const isToday = selectedDate === todayKey;

  const toggleGroup = (key: string) => {
    setCollapsedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  if (groups.length === 0) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center">
        <Clock className="h-8 w-8 text-slate-300 mx-auto mb-2.5" />
        <p className="text-sm font-semibold text-[#0F172A]">
          No follow-ups scheduled for {formatShortDate(selectedDate)}
        </p>
        <p className="text-xs text-[#475569] mt-1">
          Try selecting another date or clearing active filters.
        </p>
      </div>
    );
  }

  // Determine where to place the current-time marker line for Today
  const timedGroups = groups.filter((g) => !g.isAnytime);
  const anytimeGroup = groups.find((g) => g.isAnytime) || null;
  let markerInserted = false;

  const renderGroup = (group: CalendarTimeGroup) => {
    const isExpanded = !collapsedKeys.has(group.timeKey);

    return (
      <div
        key={group.timeKey}
        className="bg-white border border-[#E2E8F0] rounded-xl shadow-xs overflow-hidden"
      >
        <button
          type="button"
          onClick={() => toggleGroup(group.timeKey)}
          className="w-full px-4 py-3 flex items-center justify-between gap-3 bg-[#F8FAFC] hover:bg-slate-100/80 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 flex-wrap min-w-0">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border ${
                group.isAnytime
                  ? 'bg-slate-100 text-[#0F172A] border-[#E2E8F0]'
                  : group.counts.pending > 0
                  ? CALENDAR_COLORS.pending.pillCls
                  : group.counts.today > 0
                  ? CALENDAR_COLORS.today.pillCls
                  : CALENDAR_COLORS.future.pillCls
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>{group.label}</span>
            </span>

            <span className="text-xs font-bold text-[#0F172A]">
              {group.counts.totalOutstanding} follow-up
              {group.counts.totalOutstanding === 1 ? '' : 's'}
            </span>

            {group.counts.pending > 0 && (
              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${CALENDAR_COLORS.pending.pillCls}`}>
                {group.counts.pending} Pending
              </span>
            )}
            {group.counts.today > 0 && (
              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${CALENDAR_COLORS.today.pillCls}`}>
                {group.counts.today} Today&apos;s
              </span>
            )}
            {group.counts.future > 0 && (
              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${CALENDAR_COLORS.future.pillCls}`}>
                {group.counts.future} Future
              </span>
            )}
          </div>

          <span className="text-[#475569] shrink-0">
            {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </span>
        </button>

        {isExpanded && (
          <div className="divide-y divide-[#E2E8F0]">
            {group.leads.map((lead) => {
              const badge = getStatusBadge(lead.followUpStatus);
              return (
                <div key={lead.enquiryId} className="p-4 hover:bg-[#F8FAFC]/70 transition-colors">
                  <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-2">
                      {/* Header line */}
                      <div className="flex items-start flex-wrap gap-2">
                        <h4 className="text-sm font-bold text-[#0F172A]">
                          {lead.customerName}
                        </h4>
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${badge.cls}`}>
                          {badge.label}
                          {lead.overdueLabel && lead.followUpStatus === 'PENDING'
                            ? ` • ${lead.overdueLabel}`
                            : ''}
                        </span>
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-[#0F172A] border border-[#E2E8F0]">
                          Stage: {lead.currentStageLabel}
                        </span>
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-white text-[#475569] border border-[#E2E8F0]">
                          Last: {lead.latestInteractionLabel}
                        </span>
                      </div>

                      {/* Metadata grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-x-4 gap-y-1.5 text-xs text-[#475569]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <PhoneCall className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span className="font-medium text-[#0F172A] truncate">
                            {lead.mobile}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Building2 className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{lead.projectName}</span>
                        </div>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Wallet className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{lead.budget}</span>
                        </div>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">
                            {formatShortDate(lead.scheduledDate)} • {lead.scheduledTime}
                          </span>
                        </div>
                      </div>

                      {/* Hierarchy row */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#475569]">
                        <span className="inline-flex items-center gap-1">
                          <User className="h-3 w-3 text-slate-400" />
                          Assigned: <strong className="text-[#0F172A]">{lead.assignedToName}</strong>
                        </span>
                        {lead.teamLeaderName !== '—' && (
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3 w-3 text-slate-400" />
                            TL: <strong className="text-[#0F172A]">{lead.teamLeaderName}</strong>
                          </span>
                        )}
                        {lead.managerName !== '—' && (
                          <span className="inline-flex items-center gap-1">
                            Manager: <strong className="text-[#0F172A]">{lead.managerName}</strong>
                          </span>
                        )}
                      </div>

                      {lead.latestRemark && lead.latestRemark !== '—' && (
                        <p className="text-xs text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-1.5 line-clamp-2">
                          {lead.latestRemark}
                        </p>
                      )}
                    </div>

                    {/* Authorized Actions */}
                    <div className="flex items-center gap-2 shrink-0 pt-1 lg:pt-0">
                      {lead.canViewLeadDetails && !isContactMasked && (
                        <button
                          type="button"
                          onClick={() => onViewLeadDetails(lead)}
                          className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#0F172A] cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>View Details</span>
                        </button>
                      )}
                      {lead.canEditFollowUp && !isContactMasked && (
                        <button
                          type="button"
                          onClick={() => onOpenFollowUp(lead)}
                          className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-xs font-semibold text-white cursor-pointer"
                        >
                          <PhoneCall className="h-3.5 w-3.5" />
                          <span>Follow-up</span>
                        </button>
                      )}
                      {isContactMasked && (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-100 text-[#475569] border border-[#E2E8F0]">
                          Read-only
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {timedGroups.map((group) => {
        const shouldRenderMarkerBefore =
          isToday &&
          !markerInserted &&
          typeof nowMinuteOfDay === 'number' &&
          group.sortMinutes >= nowMinuteOfDay;
        if (shouldRenderMarkerBefore) {
          markerInserted = true;
        }

        return (
          <React.Fragment key={group.timeKey}>
            {shouldRenderMarkerBefore && (
              <div className="flex items-center gap-2 py-1" role="separator">
                <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB] shrink-0" />
                <span className="text-[11px] font-bold text-[#2563EB] whitespace-nowrap">
                  Current Time • {currentTimeLabel || 'Now'} IST
                </span>
                <div className="h-px bg-[#2563EB] flex-1 opacity-50" />
              </div>
            )}
            {renderGroup(group)}
          </React.Fragment>
        );
      })}

      {isToday && !markerInserted && typeof nowMinuteOfDay === 'number' && (
        <div className="flex items-center gap-2 py-1" role="separator">
          <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB] shrink-0" />
          <span className="text-[11px] font-bold text-[#2563EB] whitespace-nowrap">
            Current Time • {currentTimeLabel || 'Now'} IST
          </span>
          <div className="h-px bg-[#2563EB] flex-1 opacity-50" />
        </div>
      )}

      {anytimeGroup && (
        <div className="pt-2 space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#475569] px-1">
            Anytime Follow-ups
          </p>
          {renderGroup(anytimeGroup)}
        </div>
      )}
    </div>
  );
};
