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
  CalendarDateScheduleGroup,
  CalendarLeadRecord,
  CalendarTimeGroup,
} from '../../../types/calendar.types.js';
import { CALENDAR_COLORS, STAGE_COLORS, formatReadableDate, formatShortDate } from '../calendarUtils.js';
import { FollowUpCountdownBadge } from './FollowUpCountdownBadge.js';

export interface CalendarTimeScheduleViewProps {
  groups: CalendarTimeGroup[];
  dateGroups?: CalendarDateScheduleGroup[];
  unscheduledLeads?: CalendarLeadRecord[];
  selectedDate: string;
  todayKey: string;
  nowMinuteOfDay?: number;
  currentTimeLabel?: string;
  onViewLeadDetails: (lead: CalendarLeadRecord) => void;
  onOpenFollowUp: (lead: CalendarLeadRecord) => void;
  isContactMasked: boolean;
}

function getLeftBorderCls(lead: CalendarLeadRecord): string {
  if (lead.followUpStatus === 'PENDING') return 'border-l-[#DC2626]';
  if (lead.followUpStatus === 'TODAY') return 'border-l-[#2563EB]';
  if (lead.followUpStatus === 'FUTURE') return 'border-l-[#15803D]';
  if (lead.followUpStatus === 'COMPLETED') return 'border-l-slate-400';
  return 'border-l-slate-300';
}

interface LeadScheduleCardProps {
  lead: CalendarLeadRecord;
  isContactMasked: boolean;
  onViewLeadDetails: (lead: CalendarLeadRecord) => void;
  onOpenFollowUp: (lead: CalendarLeadRecord) => void;
}

/**
 * Memoized follow-up card so the live countdown badge ticks independently inside it
 * without re-rendering the entire card, list, or Calendar page.
 */
const LeadScheduleCard: React.FC<LeadScheduleCardProps> = React.memo(
  ({ lead, isContactMasked, onViewLeadDetails, onOpenFollowUp }) => {
    const [showFullRemark, setShowFullRemark] = useState(false);
    const hasRemark = Boolean(lead.latestRemark && lead.latestRemark !== '—');
    const isLongRemark = hasRemark && lead.latestRemark.length > 90;
    const stageStyle = STAGE_COLORS[lead.currentStageCode] || STAGE_COLORS.CONNECTED;

    return (
      <article
        className={`border-l-[3px] ${getLeftBorderCls(lead)} p-3 sm:p-3.5 hover:bg-[#F8FAFC]/70 transition-colors`}
      >
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-2.5">
          <div className="min-w-0 flex-1 space-y-2">
            {/* Row 1: Scheduled Time + Live Countdown Timer */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 tabular-nums">
                <Clock className="h-3 w-3 text-slate-400 shrink-0" />
                <span>
                  {formatShortDate(lead.scheduledDate)} · {lead.scheduledTime}
                </span>
              </span>

              <FollowUpCountdownBadge
                scheduledDate={lead.scheduledDate}
                scheduledTime={lead.scheduledTime}
                isAnytime={lead.isAnytime}
                followUpStatus={lead.followUpStatus}
                taskStatus={lead.taskStatus}
                actualActivityTime={lead.actualActivityTime}
              />
            </div>

            {/* Row 2: Customer Name + Current Stage */}
            <div className="flex items-start justify-between gap-2 flex-wrap">
              <h4 className="text-sm font-bold text-[#0F172A] leading-snug min-w-0 break-words">
                {lead.customerName}
              </h4>
              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-semibold shrink-0 ${stageStyle.badgeCls}`}>
                {lead.currentStageLabel}
              </span>
            </div>

            {/* Row 3: Latest Interaction */}
            <p className="text-[11px] text-slate-600">
              Latest Interaction:{' '}
              <strong className="font-semibold text-[#0F172A]">
                {lead.latestInteractionLabel}
              </strong>
            </p>

            {/* Row 4: Compact Details Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-x-4 gap-y-1 text-[11.5px] text-slate-600">
              <div className="flex items-center gap-1.5 min-w-0">
                <PhoneCall className="h-3 w-3 text-slate-400 shrink-0" />
                <span className="font-semibold text-[#0F172A] tabular-nums truncate">
                  {lead.mobile}
                </span>
              </div>
              <div className="flex items-center gap-1.5 min-w-0">
                <Building2 className="h-3 w-3 text-slate-400 shrink-0" />
                <span className="truncate">{lead.projectName}</span>
              </div>
              <div className="flex items-center gap-1.5 min-w-0">
                <Wallet className="h-3 w-3 text-slate-400 shrink-0" />
                <span className="truncate">{lead.budget}</span>
              </div>
            </div>

            {/* Row 5: Owner & Reporting Hierarchy */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1">
                <User className="h-3 w-3 text-slate-400" />
                <strong className="text-[#0F172A] font-semibold">{lead.assignedToName}</strong>
              </span>
              {lead.teamLeaderName !== '—' && (
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3 w-3 text-slate-400" />
                  TL: {lead.teamLeaderName}
                </span>
              )}
              {lead.managerName !== '—' && (
                <span>Mgr: {lead.managerName}</span>
              )}
            </div>

            {/* Row 6: Compact 2-line Remark Preview with Show More */}
            {hasRemark && (
              <div className="text-[11.5px] text-slate-600 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5">
                <p className={showFullRemark ? '' : 'line-clamp-2'}>
                  {lead.latestRemark}
                </p>
                {isLongRemark && (
                  <button
                    type="button"
                    onClick={() => setShowFullRemark((p) => !p)}
                    className="mt-1 text-[10.5px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    {showFullRemark ? 'Show less' : 'Show more'}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Bottom / Right Authorized Actions */}
          <div className="flex items-center gap-2 shrink-0 pt-0.5 lg:pt-0">
            {lead.canViewLeadDetails && !isContactMasked && (
              <button
                type="button"
                onClick={() => onViewLeadDetails(lead)}
                className="flex-1 lg:flex-initial min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#0F172A] cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>View Details</span>
              </button>
            )}
            {lead.canEditFollowUp && !isContactMasked && (
              <button
                type="button"
                onClick={() => onOpenFollowUp(lead)}
                className="flex-1 lg:flex-initial min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-xs font-semibold text-white cursor-pointer"
              >
                <PhoneCall className="h-3.5 w-3.5" />
                <span>Follow-up</span>
              </button>
            )}
            {isContactMasked && (
              <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-100 text-slate-600 border border-[#E2E8F0]">
                Read-only
              </span>
            )}
          </div>
        </div>
      </article>
    );
  },
);

LeadScheduleCard.displayName = 'LeadScheduleCard';

export const CalendarTimeScheduleView: React.FC<CalendarTimeScheduleViewProps> = ({
  groups,
  dateGroups,
  unscheduledLeads = [],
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
  const hasMultiDate = Array.isArray(dateGroups) && dateGroups.length > 0;
  const hasUnscheduled = unscheduledLeads.length > 0;

  const toggleGroup = (key: string) => {
    setCollapsedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  if (groups.length === 0 && !hasMultiDate && !hasUnscheduled) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center">
        <Clock className="h-8 w-8 text-slate-300 mx-auto mb-2.5" />
        <p className="text-sm font-semibold text-[#0F172A]">
          No follow-ups scheduled for this selection
        </p>
        <p className="text-xs text-slate-600 mt-1">
          Try selecting another date or clearing active filters.
        </p>
      </div>
    );
  }

  const renderTimeGroups = (groupList: CalendarTimeGroup[], showNowMarker: boolean, keyPrefix = '') => {
    const timedGroups = groupList.filter((g) => !g.isAnytime);
    const anytimeGroup = groupList.find((g) => g.isAnytime) || null;
    let markerInserted = false;

    const renderGroup = (group: CalendarTimeGroup) => {
      const collapseKey = `${keyPrefix}${group.timeKey}`;
      const isExpanded = !collapsedKeys.has(collapseKey);

      return (
        <div
          key={collapseKey}
          className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden"
        >
          <button
            type="button"
            onClick={() => toggleGroup(collapseKey)}
            aria-expanded={isExpanded}
            className="w-full px-3 py-2.5 flex items-center justify-between gap-2 bg-[#F8FAFC] hover:bg-slate-100/80 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-bold border ${
                  group.isAnytime
                    ? 'bg-slate-100 text-[#0F172A] border-[#E2E8F0]'
                    : group.counts.pending > 0
                    ? CALENDAR_COLORS.pending.pillCls
                    : group.counts.today > 0
                    ? CALENDAR_COLORS.today.pillCls
                    : CALENDAR_COLORS.future.pillCls
                }`}
              >
                <Clock className="h-3 w-3" />
                <span>{group.label}</span>
              </span>

              <span className="text-xs font-bold text-[#0F172A] tabular-nums">
                {group.counts.totalOutstanding} lead{group.counts.totalOutstanding === 1 ? '' : 's'}
              </span>

              {group.counts.pending > 0 && (
                <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${CALENDAR_COLORS.pending.pillCls}`}>
                  {group.counts.pending} Pending
                </span>
              )}
              {group.counts.today > 0 && (
                <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${CALENDAR_COLORS.today.pillCls}`}>
                  {group.counts.today} Today
                </span>
              )}
              {group.counts.future > 0 && (
                <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${CALENDAR_COLORS.future.pillCls}`}>
                  {group.counts.future} Future
                </span>
              )}
            </div>

            <span className="text-slate-600 shrink-0">
              {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </span>
          </button>

          {isExpanded && (
            <div className="divide-y divide-[#E2E8F0]">
              {group.leads.map((lead) => (
                <LeadScheduleCard
                  key={lead.enquiryId}
                  lead={lead}
                  isContactMasked={isContactMasked}
                  onViewLeadDetails={onViewLeadDetails}
                  onOpenFollowUp={onOpenFollowUp}
                />
              ))}
            </div>
          )}
        </div>
      );
    };

    return (
      <div className="space-y-2.5">
        {timedGroups.map((group) => {
          const shouldRenderMarkerBefore =
            showNowMarker &&
            !markerInserted &&
            typeof nowMinuteOfDay === 'number' &&
            group.sortMinutes >= nowMinuteOfDay;
          if (shouldRenderMarkerBefore) markerInserted = true;

          return (
            <React.Fragment key={`${keyPrefix}${group.timeKey}`}>
              {shouldRenderMarkerBefore && (
                <div className="flex items-center gap-2 py-0.5" role="separator">
                  <span className="h-2 w-2 rounded-full bg-[#2563EB] shrink-0" />
                  <span className="text-[11px] font-bold text-[#2563EB] whitespace-nowrap">
                    Current Time · {currentTimeLabel || 'Now'} IST
                  </span>
                  <div className="h-px bg-[#2563EB] flex-1 opacity-40" />
                </div>
              )}
              {renderGroup(group)}
            </React.Fragment>
          );
        })}

        {showNowMarker && !markerInserted && typeof nowMinuteOfDay === 'number' && (
          <div className="flex items-center gap-2 py-0.5" role="separator">
            <span className="h-2 w-2 rounded-full bg-[#2563EB] shrink-0" />
            <span className="text-[11px] font-bold text-[#2563EB] whitespace-nowrap">
              Current Time · {currentTimeLabel || 'Now'} IST
            </span>
            <div className="h-px bg-[#2563EB] flex-1 opacity-40" />
          </div>
        )}

        {anytimeGroup && (
          <div className="pt-1.5 space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600 px-1">
              Anytime Follow-ups
            </p>
            {renderGroup(anytimeGroup)}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {hasMultiDate ? (
        dateGroups!.map((dg) => (
          <div key={dg.dateKey} className="space-y-2">
            <div className="flex items-center justify-between gap-2 px-1 pb-1 border-b border-[#E2E8F0]">
              <h4 className="text-xs sm:text-[13px] font-bold text-[#0F172A]">
                {formatReadableDate(dg.dateKey)}
              </h4>
              <span className="text-[11px] font-semibold text-slate-600 tabular-nums">
                {dg.totalCount} scheduled lead{dg.totalCount === 1 ? '' : 's'}
              </span>
            </div>
            {renderTimeGroups(dg.groups, dg.dateKey === todayKey, `${dg.dateKey}__`)}
          </div>
        ))
      ) : (
        groups.length > 0 && renderTimeGroups(groups, isToday, '')
      )}

      {hasUnscheduled && (
        <div className="pt-1 space-y-2" data-testid="calendar-unscheduled-group">
          <div className="flex items-center justify-between gap-2 px-1 pb-1 border-b border-[#E2E8F0]">
            <h4 className="text-xs sm:text-[13px] font-bold text-[#0F172A]">
              Unscheduled
            </h4>
            <span className="text-[11px] font-semibold text-slate-600 tabular-nums">
              {unscheduledLeads.length} lead{unscheduledLeads.length === 1 ? '' : 's'}
            </span>
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden divide-y divide-[#E2E8F0]">
            {unscheduledLeads.map((lead) => (
              <LeadScheduleCard
                key={lead.enquiryId}
                lead={{ ...lead, scheduledTime: lead.isNewLead ? 'Unscheduled' : lead.scheduledTime }}
                isContactMasked={isContactMasked}
                onViewLeadDetails={onViewLeadDetails}
                onOpenFollowUp={onOpenFollowUp}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
