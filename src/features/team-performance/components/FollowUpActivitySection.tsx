import React from 'react';
import { PhoneCall, MessageSquare, Mail, CalendarClock } from 'lucide-react';
import { Card } from '../../../components/ui/Card.js';
import type { FollowUpAndActivityMetrics } from '../../../types/team-performance.types.js';

export interface FollowUpActivitySectionProps {
  metrics: FollowUpAndActivityMetrics;
  activeMetricType?: string;
  onDrilldown: (metricType: string, label: string) => void;
}

interface MetricItem {
  label: string;
  value: number;
  metricType: string;
  note?: string;
}

export const FollowUpActivitySection: React.FC<FollowUpActivitySectionProps> = ({
  metrics,
  activeMetricType,
  onDrilldown,
}) => {
  const headlineItems: MetricItem[] = [
    {
      label: 'Total Follow-up Activities',
      value: metrics.totalFollowUpActivities,
      metricType: 'FOLLOW_UP_ACTIVITIES',
      note: 'All manual logs (excludes SYSTEM)',
    },
    {
      label: 'Unique Leads Followed Up',
      value: metrics.uniqueLeadsFollowedUp,
      metricType: 'UNIQUE_FOLLOWED_UP_LEADS',
      note: 'Distinct leads contacted',
    },
    {
      label: 'Unique Leads Updated',
      value: metrics.leadsUpdated,
      metricType: 'UNIQUE_UPDATED_LEADS',
      note: 'Distinct leads edited manually',
    },
    {
      label: 'Total Update Activities',
      value: metrics.totalUpdateActivities,
      metricType: 'LEAD_UPDATE_ACTIVITIES',
      note: 'All manual edit logs',
    },
  ];

  const scheduleQueueItems: MetricItem[] = [
    { label: 'New Leads Not Contacted', value: metrics.newLeadsNotContacted, metricType: 'NEW_NOT_CONTACTED' },
    { label: 'Pending Follow-ups', value: metrics.pendingFollowUps, metricType: 'CURRENTLY_PENDING_FOLLOWUPS' },
    { label: 'Overdue Follow-ups', value: metrics.overdueFollowUps, metricType: 'CURRENTLY_OVERDUE_FOLLOWUPS' },
    { label: "Today's Follow-ups", value: metrics.todaysFollowUps, metricType: 'CURRENTLY_TODAYS_FOLLOWUPS' },
    { label: 'Future Follow-ups', value: metrics.futureFollowUps, metricType: 'CURRENTLY_FUTURE_FOLLOWUPS' },
    { label: 'Completed Follow-ups', value: metrics.completedFollowUps, metricType: 'COMPLETED_FOLLOWUPS' },
    { label: 'Rescheduled Follow-ups', value: metrics.rescheduledFollowUps, metricType: 'RESCHEDULED_FOLLOWUPS' },
  ];

  const outcomeAndChannelItems: MetricItem[] = [
    { label: 'Connected Calls', value: metrics.connectedCalls, metricType: 'OUTCOME_CONNECTED' },
    { label: 'No Answer', value: metrics.noAnswer, metricType: 'OUTCOME_NO_ANSWER' },
    { label: 'Switched Off', value: metrics.switchedOff, metricType: 'OUTCOME_SWITCHED_OFF' },
    { label: 'Callback Requested', value: metrics.callbackRequested, metricType: 'OUTCOME_CALLBACK' },
    { label: 'Details Shared', value: metrics.detailsShared, metricType: 'OUTCOME_DETAILS_SHARED' },
    { label: 'WhatsApp Activities', value: metrics.whatsappActivities, metricType: 'CHANNEL_WHATSAPP' },
    { label: 'Email Activities', value: metrics.emailActivities, metricType: 'CHANNEL_EMAIL' },
    { label: 'Meeting Scheduled', value: metrics.meetingScheduled, metricType: 'OUTCOME_MEETING_SCHEDULED', note: 'Current outstanding' },
    { label: 'Meeting Completed', value: metrics.meetingCompleted, metricType: 'OUTCOME_MEETING_COMPLETED' },
    { label: 'Site Visit Planned', value: metrics.siteVisitPlanned, metricType: 'OUTCOME_SITE_VISIT_PLANNED', note: 'Current outstanding' },
    { label: 'Site Visit Completed', value: metrics.siteVisitCompleted, metricType: 'OUTCOME_SITE_VISIT_COMPLETED' },
    { label: 'Negotiation', value: metrics.negotiation, metricType: 'OUTCOME_NEGOTIATION' },
    { label: 'Deal Done', value: metrics.dealDone, metricType: 'OUTCOME_DEAL_DONE' },
    { label: 'Deal Lost', value: metrics.dealLost, metricType: 'OUTCOME_DEAL_LOST' },
    { label: 'Not Interested', value: metrics.notInterested, metricType: 'OUTCOME_NOT_INTERESTED' },
    { label: 'Junk Leads', value: metrics.junkLeads, metricType: 'OUTCOME_JUNK' },
    { label: 'Rejected Leads', value: metrics.rejectedLeads, metricType: 'REJECTED_LEADS' },
    { label: 'Booked Outside', value: metrics.bookedOutside, metricType: 'OUTCOME_BOOKED_OUTSIDE' },
    { label: 'Do Not Contact', value: metrics.doNotContact, metricType: 'DO_NOT_CONTACT' },
    { label: 'Other Outcomes', value: metrics.otherOutcomes, metricType: 'OUTCOME_OTHER' },
  ];

  const renderTile = (item: MetricItem, emphasize = false) => {
    const selected = activeMetricType === item.metricType;
    return (
      <button
        key={item.metricType}
        type="button"
        onClick={() => onDrilldown(item.metricType, item.label)}
        className={`min-h-[62px] p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
          selected
            ? 'ring-2 ring-brand-primary border-brand-primary bg-brand-primary/5'
            : emphasize
            ? 'border-blue-200 bg-blue-50/40 hover:bg-blue-50/70'
            : 'border-edge bg-surface-card hover:bg-surface-subtle/70'
        }`}
      >
        <span className="block text-[11px] font-semibold text-content-secondary leading-snug">
          {item.label}
        </span>
        <span className="block text-lg font-extrabold text-content-primary mt-1 leading-none">
          {item.value}
        </span>
        {item.note && (
          <span className="block text-[10px] text-content-muted mt-1 truncate">
            {item.note}
          </span>
        )}
      </button>
    );
  };

  return (
    <Card className="p-4 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-brand-primary/10 text-brand-primary text-xs font-extrabold">
            D
          </span>
          <h2 className="text-base sm:text-lg font-bold text-content-primary">
            Follow-up & Employee Activity Tracking
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-content-muted">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface-subtle border border-edge">
            <PhoneCall className="w-3 h-3 text-brand-primary" />
            Actor-Attributed (`performedBy`)
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface-subtle border border-edge">
            <MessageSquare className="w-3 h-3 text-emerald-600" />
            <Mail className="w-3 h-3 text-sky-600" />
            System Updates Excluded
          </span>
        </div>
      </div>

      {/* Headline Unique vs Total Activity Counts */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {headlineItems.map((item) => renderTile(item, true))}
      </div>

      {/* Follow-up Queue Buckets */}
      <div>
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-content-muted mb-2">
          <CalendarClock className="w-3.5 h-3.5 text-brand-primary" />
          <span>Follow-up Schedule Queue & Execution</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {scheduleQueueItems.map((item) => renderTile(item))}
        </div>
      </div>

      {/* Channel & All Interaction Outcomes */}
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-content-muted mb-2">
          Interaction Outcomes & Channel Activities
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
          {outcomeAndChannelItems.map((item) => renderTile(item))}
        </div>
      </div>
    </Card>
  );
};
