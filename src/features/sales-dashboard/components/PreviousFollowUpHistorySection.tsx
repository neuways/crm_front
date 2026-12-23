import React, { useMemo } from 'react';
import { Calendar, Clock, History, CheckCircle2, AlertCircle, CalendarClock, XCircle } from 'lucide-react';
import { getFollowUpOutcomeMeta } from '../../../utils/followUpOutcome.js';
import { formatIstDateTimeDisplay } from '../../../utils/followUpValidation.js';
import { Button } from '../../../components/ui/Button.js';

export interface PreviousFollowUpHistorySectionProps {
  historyList: any[];
  activityList: any[];
  activityTotal: number;
  isLoadingMoreActivities: boolean;
  onLoadMoreActivities: () => void;
}

type TimelineCategory = 'COMPLETED' | 'PENDING' | 'UPCOMING' | 'CANCELLED' | 'RESCHEDULED';

interface TimelineEntry {
  id: string;
  kind: 'TASK' | 'ACTIVITY';
  category: TimelineCategory;
  isOverdue?: boolean;
  sortMs: number;
  titleBadge: string;
  channelOrPurpose: string;
  outcome?: string;
  performedByName?: string;
  scheduleDateStr?: string;
  scheduleTimeStr?: string;
  timestampStr: string;
  dealCompletionStr?: string;
  note: string;
  callDurationSeconds?: number;
}

function classifyActiveScheduleState(dateRaw?: string, timeRaw?: string): 'PENDING' | 'UPCOMING' {
  if (!dateRaw) return 'PENDING';
  const baseDate = new Date(dateRaw);
  if (isNaN(baseDate.getTime())) return 'PENDING';

  const dateKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(baseDate);
  const nowKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  if (dateKey > nowKey) return 'UPCOMING';
  if (dateKey < nowKey) return 'PENDING';

  if (timeRaw) {
    const trimmed = timeRaw.trim();
    const apMatch = /^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i.exec(trimmed);
    const tfMatch = /^(\d{1,2}):(\d{2})/.exec(trimmed);
    let mins = 18 * 60;
    if (apMatch) {
      let h = parseInt(apMatch[1], 10);
      const m = apMatch[2] ? parseInt(apMatch[2], 10) : 0;
      if (apMatch[3].toUpperCase() === 'AM' && h === 12) h = 0;
      if (apMatch[3].toUpperCase() === 'PM' && h !== 12) h += 12;
      mins = h * 60 + m;
    } else if (tfMatch) {
      mins = parseInt(tfMatch[1], 10) * 60 + parseInt(tfMatch[2], 10);
    }

    const nowParts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date());
    const hNow = parseInt(nowParts.find((p) => p.type === 'hour')?.value || '0', 10) % 24;
    const mNow = parseInt(nowParts.find((p) => p.type === 'minute')?.value || '0', 10);
    if (mins > hNow * 60 + mNow) return 'UPCOMING';
  }
  return 'PENDING';
}

export const PreviousFollowUpHistorySection: React.FC<PreviousFollowUpHistorySectionProps> = ({
  historyList,
  activityList,
  activityTotal,
  isLoadingMoreActivities,
  onLoadMoreActivities,
}) => {
  const { entries, counts } = useMemo(() => {
    const items: TimelineEntry[] = [];
    const tally = { completed: 0, pending: 0, upcoming: 0 };

    for (const task of historyList || []) {
      const rawStatus = String(task.status || 'PENDING').toUpperCase();
      let category: TimelineCategory = 'PENDING';
      let isOverdue = false;

      if (rawStatus === 'COMPLETED') {
        category = 'COMPLETED';
        tally.completed++;
      } else if (rawStatus === 'CANCELLED') {
        category = 'CANCELLED';
      } else if (rawStatus === 'RESCHEDULED') {
        const schedState = classifyActiveScheduleState(task.followUpDate, task.followUpTime);
        category = schedState === 'UPCOMING' ? 'UPCOMING' : 'RESCHEDULED';
        if (schedState === 'UPCOMING') tally.upcoming++;
        else tally.pending++;
      } else {
        const schedState = classifyActiveScheduleState(task.followUpDate, task.followUpTime);
        category = schedState;
        if (schedState === 'UPCOMING') tally.upcoming++;
        else {
          tally.pending++;
          isOverdue = true;
        }
      }

      const sortDate = task.followUpDate || task.updatedAt || task.createdAt;
      const sortMs = sortDate && !isNaN(new Date(sortDate).getTime()) ? new Date(sortDate).getTime() : 0;

      items.push({
        id: `task-${task._id || task.id || sortMs}`,
        kind: 'TASK',
        category,
        isOverdue,
        sortMs,
        titleBadge:
          category === 'UPCOMING'
            ? 'Upcoming Scheduled'
            : category === 'PENDING'
            ? 'Pending Follow-up'
            : category === 'COMPLETED'
            ? 'Completed Task'
            : category === 'RESCHEDULED'
            ? 'Rescheduled'
            : 'Cancelled',
        channelOrPurpose: task.purpose || 'FOLLOW_UP',
        outcome: task.outcome,
        performedByName: task.assignedTo?.name,
        scheduleDateStr: task.followUpDate
          ? new Date(task.followUpDate).toLocaleDateString('en-IN', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
            })
          : undefined,
        scheduleTimeStr: task.followUpTime || undefined,
        timestampStr: task.completedAt
          ? `Completed ${new Date(task.completedAt).toLocaleString('en-IN')}`
          : task.followUpDate
          ? `Scheduled for ${new Date(task.followUpDate).toLocaleDateString('en-IN')} ${task.followUpTime || ''}`
          : 'Scheduled Follow-up',
        note:
          task.cancellationReason
            ? `${task.notes ? `${task.notes} — ` : ''}Cancelled: ${task.cancellationReason}`
            : task.notes || 'Scheduled follow-up action',
      });
    }

    for (const act of activityList || []) {
      const createdAtMs =
        act.createdAt && !isNaN(new Date(act.createdAt).getTime())
          ? new Date(act.createdAt).getTime()
          : 0;
      tally.completed++;
      items.push({
        id: `act-${act._id || act.id || createdAtMs}`,
        kind: 'ACTIVITY',
        category: 'COMPLETED',
        sortMs: createdAtMs,
        titleBadge: act.type || 'Interaction',
        channelOrPurpose: act.purpose || 'LOG',
        outcome: act.outcome,
        performedByName: act.performedByName,
        scheduleDateStr: act.nextFollowUpDate
          ? new Date(act.nextFollowUpDate).toLocaleDateString('en-IN', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
            })
          : undefined,
        scheduleTimeStr: act.nextFollowUpTime || undefined,
        timestampStr: act.createdAt ? formatIstDateTimeDisplay(act.createdAt) : '',
        dealCompletionStr:
          act.metadata?.dealCompletionAt
            ? formatIstDateTimeDisplay(act.metadata.dealCompletionAt)
            : undefined,
        note: act.note || 'Interaction recorded.',
        callDurationSeconds: typeof act.callDurationSeconds === 'number' ? act.callDurationSeconds : undefined,
      });
    }

    // Sort active upcoming/pending scheduled actions first by urgency, then latest interactions chronologically
    items.sort((a, b) => b.sortMs - a.sortMs);
    return { entries: items, counts: tally };
  }, [historyList, activityList]);

  return (
    <div
      data-testid="inline-previous-followup-history"
      className="bg-surface-card border border-edge rounded-card shadow-xs overflow-hidden"
    >
      <div className="px-4 sm:px-5 py-3.5 bg-slate-50/80 border-b border-edge flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <History className="w-4 h-4 text-brand-primary shrink-0" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-content-primary break-words">
            Previous Follow-up History ({entries.length})
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3" />
            Completed: {counts.completed}
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
            <AlertCircle className="w-3 h-3" />
            Pending: {counts.pending}
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-brand-primary border border-blue-200">
            <CalendarClock className="w-3 h-3" />
            Upcoming: {counts.upcoming}
          </span>
        </div>
      </div>

      <div className="p-4 sm:p-5">
        {entries.length === 0 ? (
          <div className="text-center py-6 text-content-muted text-xs">
            No follow-up history or interactions recorded yet for this customer.
          </div>
        ) : (
          <div className="space-y-3">
            {entries.map((entry) => {
              const outcomeMeta = getFollowUpOutcomeMeta(entry.outcome);
              const statusPillCls =
                entry.category === 'COMPLETED'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : entry.category === 'UPCOMING'
                  ? 'bg-blue-50 text-brand-primary border-blue-200'
                  : entry.category === 'CANCELLED'
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : entry.category === 'RESCHEDULED'
                  ? 'bg-purple-50 text-purple-700 border-purple-200'
                  : entry.isOverdue
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200';

              return (
                <div
                  key={entry.id}
                  className="p-3.5 bg-surface-subtle/60 border border-edge rounded-xl text-xs space-y-1.5 min-w-0"
                >
                  <div className="flex items-start sm:items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap min-w-0 max-w-full">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border max-w-full break-all sm:break-words ${statusPillCls}`}
                      >
                        {entry.category === 'COMPLETED' && <CheckCircle2 className="w-3 h-3 shrink-0" />}
                        {entry.category === 'UPCOMING' && <CalendarClock className="w-3 h-3 shrink-0" />}
                        {entry.category === 'PENDING' && <Clock className="w-3 h-3 shrink-0" />}
                        {entry.category === 'CANCELLED' && <XCircle className="w-3 h-3 shrink-0" />}
                        <span className="min-w-0">{entry.titleBadge}</span>
                      </span>

                      <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded font-mono text-[10px] font-semibold max-w-full break-all sm:break-words">
                        {entry.channelOrPurpose}
                      </span>

                      {outcomeMeta && (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border max-w-full break-words ${outcomeMeta.badgeCls}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${outcomeMeta.dotCls}`} />
                          <span>{outcomeMeta.label}</span>
                        </span>
                      )}

                      {entry.performedByName && (
                        <span className="text-[11px] font-semibold text-content-primary break-words">
                          {entry.performedByName}
                        </span>
                      )}

                      {typeof entry.callDurationSeconds === 'number' && entry.callDurationSeconds > 0 && (
                        <span className="text-[10px] text-content-muted">
                          ({entry.callDurationSeconds}s)
                        </span>
                      )}
                    </div>

                    <span className="text-[11px] text-content-muted flex items-start sm:items-center gap-1 min-w-0 max-w-full break-words">
                      <Calendar className="w-3 h-3 shrink-0 mt-0.5 sm:mt-0" />
                      <span className="min-w-0 break-words">{entry.timestampStr}</span>
                    </span>
                  </div>

                  <p className="text-content-secondary leading-relaxed whitespace-pre-wrap break-words">{entry.note}</p>

                  {entry.dealCompletionStr && (
                    <div
                      data-testid="history-deal-completion-time"
                      className="text-[11px] text-emerald-700 font-semibold flex items-start sm:items-center gap-1 pt-0.5 min-w-0"
                    >
                      <CheckCircle2 className="w-3 h-3 shrink-0 mt-0.5 sm:mt-0" />
                      <span className="min-w-0 break-words">
                        Deal Completed (IST): {entry.dealCompletionStr}
                      </span>
                    </div>
                  )}

                  {entry.kind === 'ACTIVITY' && entry.scheduleDateStr && (
                    <div className="text-[11px] text-brand-primary font-medium flex items-start sm:items-center gap-1 pt-0.5 min-w-0">
                      <CalendarClock className="w-3 h-3 shrink-0 mt-0.5 sm:mt-0" />
                      <span className="min-w-0 break-words">
                        Next Scheduled: {entry.scheduleDateStr}
                        {entry.scheduleTimeStr ? ` at ${entry.scheduleTimeStr}` : ''}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}

            {activityTotal > activityList.length && (
              <div className="pt-2 flex justify-center">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={onLoadMoreActivities}
                  disabled={isLoadingMoreActivities}
                  className="w-full sm:w-auto min-h-[40px] justify-center"
                >
                  {isLoadingMoreActivities
                    ? 'Loading...'
                    : `Load More History (${activityTotal - activityList.length} remaining)`}
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
