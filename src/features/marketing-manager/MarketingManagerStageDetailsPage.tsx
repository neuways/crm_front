import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { Card } from '../../components/ui/Card.js';
import { Button } from '../../components/ui/Button.js';
import { LoadingState } from '../../components/ui/LoadingState.js';
import { ErrorState } from '../../components/ui/ErrorState.js';
import { subscribeToFollowUpSyncEvents } from '../sales-dashboard/hooks/useLeadQualificationOverview.js';
import {
  marketingManagerService,
  MmDatePreset,
  MmStageDrilldownResponse,
} from '../../services/marketing-manager.service.js';

const REJECTED_STAGE_CODES = new Set([
  'REJECTED',
  'JUNK',
  'NOT_INTERESTED',
  'DEAL_LOST',
  'BOOKED_OTHER',
  'BOOKED_BY_SOMEONE',
  'BOOKED_OUTER_SIDE',
  'BOOKED_OUTSIDE',
]);

const MM_STAGE_LABELS: Record<string, string> = {
  NEW_LEAD: 'New',
  NEW_NO_INTERACTION: 'New',
  CONNECTED: 'Connected & Discussed',
  DETAILS_SHARED: 'Details Shared',
  MEETING_PLAN: 'Meeting Planned',
  MEETING_SCHEDULED: 'Meeting Planned',
  SITE_VISIT_PLAN: 'Site Visit Planned',
  SITE_VISIT_PLANNED: 'Site Visit Planned',
  MEETING_DONE: 'Meeting Done',
  SITE_VISIT_COMPLETED: 'Site Visit Done',
  NEGOTIATION: 'Negotiation',
  DEAL_DONE: 'Deal Done',
  REJECTED: 'Rejected',
  JUNK: 'Junk',
  NOT_INTERESTED: 'Not Interested',
  DEAL_LOST: 'Deal Lost',
  BOOKED_OTHER: 'Booked Other',
  BOOKED_BY_SOMEONE: 'Booked by Someone',
  BOOKED_OUTER_SIDE: 'Booked Other',
  DNC: 'Do Not Contact',
};

const formatStageLabel = (stage: string, explicitLabel?: string): string => {
  if (explicitLabel && explicitLabel.trim()) return explicitLabel.trim();
  const key = String(stage || '').trim().toUpperCase().replace(/\s+/g, '_');
  return MM_STAGE_LABELS[key] || String(stage || '').replace(/_/g, ' ') || '—';
};

const getStageBadgeClasses = (stage: string, isRejectedFlag?: boolean): string => {
  const key = String(stage || '').trim().toUpperCase().replace(/\s+/g, '_');
  if (isRejectedFlag || REJECTED_STAGE_CODES.has(key)) {
    return 'bg-red-50 text-red-700 border border-red-200';
  }
  return 'bg-blue-50 text-brand-primary border border-blue-200';
};

const formatIst = (iso: string | null) => {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

export const MarketingManagerStageDetailsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const employeeId = searchParams.get('employeeId') || '';
  const metric = searchParams.get('metric') || '';
  const period = (searchParams.get('period') as MmDatePreset) || 'all';
  const startDate = searchParams.get('startDate') || undefined;
  const endDate = searchParams.get('endDate') || undefined;
  const managerId = searchParams.get('managerId') || undefined;
  const teamLeaderId = searchParams.get('teamLeaderId') || undefined;
  const salesAgentId = searchParams.get('salesAgentId') || undefined;
  const search = searchParams.get('search') || undefined;

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState<10 | 25 | 50>(10);
  const [data, setData] = useState<MmStageDrilldownResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reqIdRef = useRef(0);
  const activeFgCountRef = useRef(0);

  const loadData = useCallback(async (opts?: { silent?: boolean }) => {
    const reqId = ++reqIdRef.current;
    if (!employeeId || !metric) {
      setError('Missing employee or metric selection.');
      setIsLoading(false);
      return;
    }
    const isForeground = !opts?.silent;
    if (isForeground) {
      activeFgCountRef.current += 1;
      setIsLoading(true);
      setError(null);
    }
    try {
      const res = await marketingManagerService.getStageDetails({
        employeeId,
        metric,
        period,
        startDate,
        endDate,
        managerId,
        teamLeaderId,
        salesAgentId,
        search,
        page,
        limit,
      });
      if (reqId !== reqIdRef.current) return;
      if (!res.success || !res.data) {
        if (!opts?.silent) {
          setData(null);
          setError(res.message || 'Failed to load stage details.');
        }
        return;
      }
      setData(res.data);
      setError(null);
    } catch (err: unknown) {
      if (reqId !== reqIdRef.current) return;
      if (!opts?.silent) {
        setData(null);
        setError(err instanceof Error ? err.message : 'Unable to fetch records.');
      }
    } finally {
      if (isForeground) {
        activeFgCountRef.current = Math.max(0, activeFgCountRef.current - 1);
        if (activeFgCountRef.current === 0) setIsLoading(false);
      }
    }
  }, [employeeId, metric, period, startDate, endDate, managerId, teamLeaderId, salesAgentId, search, page, limit]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    return subscribeToFollowUpSyncEvents(() => {
      void loadData({ silent: true });
    });
  }, [loadData]);

  return (
    <div className="space-y-4 w-full max-w-full min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-edge">
        <div>
          <Button
            variant="outline"
            size="sm"
            icon={<ArrowLeft className="h-3.5 w-3.5" />}
            onClick={() => navigate('/marketing-manager/team-performance')}
            className="mb-2"
          >
            Back to Team Performance
          </Button>
          <h1 className="text-xl sm:text-2xl font-black text-content-primary tracking-tight">
            {data
              ? `${data.employee.name} — ${data.metricLabel} (${data.total})`
              : 'Restricted Stage Details'}
          </h1>
          <p className="text-xs text-content-muted mt-0.5 flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            Read-only confidential view. Customer mobile numbers and email addresses are masked at the server.
          </p>
          {data?.isOutcomeDrilldown && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1 mt-1.5 inline-block">
              Historical interaction logs recorded in the selected period. Current Stage reflects each lead&apos;s live operational state.
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-content-muted">Rows per page:</span>
          <select
            aria-label="Rows per page"
            value={limit}
            onChange={(e) => {
              setLimit(Number(e.target.value) as 10 | 25 | 50);
              setPage(1);
            }}
            className="px-2.5 py-1.5 border border-edge rounded-lg bg-surface-card text-xs"
          >
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
          </select>
        </div>
      </div>

      {isLoading ? (
        <LoadingState message="Loading restricted stage records..." />
      ) : error ? (
        <ErrorState title="Unable to Load Stage Details" message={error} onRetry={() => void loadData()} />
      ) : (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-slate-100 border-b border-edge text-[11px] font-bold uppercase text-content-primary">
                <tr>
                  <th className="px-3 py-3 text-center">Sr. No.</th>
                  <th className="px-3 py-3">Lead ID</th>
                  <th className="px-3 py-3">Customer Name</th>
                  <th className="px-3 py-3">Mobile Number</th>
                  <th className="px-3 py-3">Email Address</th>
                  <th className="px-3 py-3">Current Stage</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Assigned Date</th>
                  <th className="px-3 py-3">Follow-up Date &amp; Time</th>
                  {data?.isOutcomeDrilldown ? (
                    <>
                      <th className="px-3 py-3">Selected Outcome</th>
                      <th className="px-3 py-3">Interaction Time</th>
                    </>
                  ) : (
                    <>
                      <th className="px-3 py-3">Latest Interaction</th>
                      <th className="px-3 py-3">Last Interaction Date &amp; Time</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-edge-subtle">
                {!data?.rows.length ? (
                  <tr>
                    <td
                      colSpan={11}
                      className="px-4 py-8 text-center text-content-muted"
                    >
                      No matching records found.
                    </td>
                  </tr>
                ) : (
                  data.rows.map((r) => (
                    <tr key={`${r.srNo}-${r.id}`} className="hover:bg-surface-subtle/50">
                      <td className="px-3 py-2.5 text-center tabular-nums text-content-muted">{r.srNo}</td>
                      <td className="px-3 py-2.5 font-mono font-semibold text-content-primary">{r.leadId}</td>
                      <td className="px-3 py-2.5 font-medium text-content-primary">{r.customerName}</td>
                      <td className="px-3 py-2.5 font-mono text-content-muted">**********</td>
                      <td className="px-3 py-2.5 font-mono text-content-muted">****</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold ${getStageBadgeClasses(
                            r.currentStage,
                            r.isRejected
                          )}`}
                        >
                          {formatStageLabel(r.currentStage, r.currentStageLabel)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {r.statusLabel === 'Rejected' || r.isRejected ? (
                          <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                            {r.statusLabel || 'Rejected'}
                          </span>
                        ) : (
                          r.statusLabel || r.leadStatus
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">{formatIst(r.assignedDate)}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">{r.followUpDateTime || '—'}</td>
                      {data.isOutcomeDrilldown ? (
                        <>
                          <td className="px-3 py-2.5 font-semibold text-brand-primary">
                            {r.interactionOutcome || data.metricLabel}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">{formatIst(r.interactionAt)}</td>
                        </>
                      ) : (
                        <>
                          <td className="px-3 py-2.5 font-medium text-content-primary">
                            {r.lastFollowUpOutcome || r.interactionOutcome || '—'}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            {formatIst(r.lastFollowUpAt || r.interactionAt)}
                          </td>
                        </>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {data && data.total > 0 && (
            <div className="px-4 py-3 border-t border-edge flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-content-muted">
                Showing {data.rows.length} of {data.total} record(s) — Page {data.page} of {data.totalPages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= data.totalPages}
                  onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
};
