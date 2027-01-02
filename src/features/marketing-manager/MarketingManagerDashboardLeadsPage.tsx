import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Card } from '../../components/ui/Card.js';
import { Button } from '../../components/ui/Button.js';
import { BackButton } from '../../components/ui/BackButton.js';
import { LoadingState } from '../../components/ui/LoadingState.js';
import { ErrorState } from '../../components/ui/ErrorState.js';
import { subscribeToFollowUpSyncEvents } from '../sales-dashboard/hooks/useLeadQualificationOverview.js';
import {
  marketingManagerService,
  MmDashboardLeadsResponse,
  MmDashboardMetric,
  MmDatePreset,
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

const QUAL_STAGE_LABEL_BY_PCT: Record<number, string> = {
  0: 'New Lead',
  10: 'Connected & Discussed',
  20: 'Details Shared',
  30: 'Meeting Planned',
  40: 'Meeting Done',
  50: 'Site Visit Planned',
  60: 'Site Visit Done',
  80: 'Negotiation',
  100: 'Deal Done',
};

const getQualCategoryBadgeClasses = (cat?: string): string => {
  if (cat === 'HOT') return 'bg-orange-50 text-orange-800 border border-orange-200';
  if (cat === 'WARM') return 'bg-amber-50 text-amber-800 border border-amber-200';
  if (cat === 'COLD') return 'bg-sky-50 text-sky-800 border border-sky-200';
  if (cat === 'COMPLETED') return 'bg-emerald-50 text-emerald-800 border border-emerald-200';
  return 'bg-blue-50 text-brand-primary border border-blue-200';
};

const getStageBadgeClasses = (stage: string, qualCategory?: string): string => {
  const key = String(stage || '').trim().toUpperCase().replace(/\s+/g, '_');
  if (REJECTED_STAGE_CODES.has(key)) {
    return 'bg-red-50 text-red-700 border border-red-200';
  }
  if (qualCategory) {
    return getQualCategoryBadgeClasses(qualCategory);
  }
  return 'bg-blue-50 text-brand-primary border border-blue-200';
};

const formatQualificationStageBadge = (row: {
  currentStage?: string;
  currentStageLabel?: string;
  qualPct?: number;
}): string => {
  const rawLabel = String(row.currentStageLabel || '').replace(/^\d+\.\s*/, '').trim();
  const normalized = rawLabel.toLowerCase().replace(/[\s_-]+/g, ' ');
  const isGeneric = !normalized || normalized === 'follow up' || normalized === 'followup';
  const pct = typeof row.qualPct === 'number' ? row.qualPct : undefined;
  const stageText = !isGeneric
    ? rawLabel
    : pct !== undefined && QUAL_STAGE_LABEL_BY_PCT[pct]
      ? QUAL_STAGE_LABEL_BY_PCT[pct]
      : rawLabel || '—';
  return pct !== undefined ? `${pct}% · ${stageText}` : stageText;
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

const formatRole = (role: string) =>
  role === 'TEAM_LEADER'
    ? 'Team Leader'
    : role === 'SALES'
      ? 'Sales Agent'
      : role === 'MANAGER'
        ? 'Manager'
        : 'Unassigned';

export const MarketingManagerDashboardLeadsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const metric = (searchParams.get('metric') || 'NEW_LEADS') as MmDashboardMetric;
  const outcome = searchParams.get('outcome') || undefined;
  const qualCategory = searchParams.get('qualCategory') || undefined;
  const qualPct = searchParams.get('qualPct') || undefined;
  const employeeId = searchParams.get('employeeId') || undefined;
  const period = (searchParams.get('period') as MmDatePreset) || 'all';
  const dateFrom = searchParams.get('dateFrom') || undefined;
  const dateTo = searchParams.get('dateTo') || undefined;
  const managerId = searchParams.get('managerId') || undefined;
  const teamLeaderId = searchParams.get('teamLeaderId') || undefined;
  const assignedTo = searchParams.get('assignedTo') || undefined;
  const page = Math.max(1, Number(searchParams.get('page') || '1') || 1);
  const rawLimit = Number(searchParams.get('limit') || '10');
  const limit: 10 | 25 | 50 = rawLimit === 25 || rawLimit === 50 ? rawLimit : 10;

  const [data, setData] = useState<MmDashboardLeadsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reqIdRef = useRef(0);
  const activeFgCountRef = useRef(0);

  const loadLeads = useCallback(async (opts?: { silent?: boolean }) => {
    const reqId = ++reqIdRef.current;
    const isForeground = !opts?.silent;
    if (isForeground) {
      activeFgCountRef.current += 1;
      setIsLoading(true);
      setError(null);
    }
    try {
      const res = await marketingManagerService.getDashboardLeads({
        metric,
        outcome,
        qualCategory,
        qualPct,
        employeeId,
        period,
        dateFrom,
        dateTo,
        managerId,
        teamLeaderId,
        assignedTo,
        page,
        limit,
      });
      if (reqId !== reqIdRef.current) return;
      if (!res.success || !res.data) {
        if (!opts?.silent) {
          setData(null);
          setError(res.message || 'Failed to load matching leads.');
        }
        return;
      }
      setData(res.data);
      setError(null);
    } catch (err: unknown) {
      if (reqId !== reqIdRef.current) return;
      if (!opts?.silent) {
        setData(null);
        setError(err instanceof Error ? err.message : 'Unable to fetch filtered leads.');
      }
    } finally {
      if (isForeground) {
        activeFgCountRef.current = Math.max(0, activeFgCountRef.current - 1);
        if (activeFgCountRef.current === 0) setIsLoading(false);
      }
    }
  }, [metric, outcome, qualCategory, qualPct, employeeId, period, dateFrom, dateTo, managerId, teamLeaderId, assignedTo, page, limit]);

  useEffect(() => {
    void loadLeads();
  }, [loadLeads]);

  useEffect(() => {
    return subscribeToFollowUpSyncEvents(() => {
      void loadLeads({ silent: true });
    });
  }, [loadLeads]);

  const updateParam = (updates: Record<string, string>) => {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(updates)) next.set(k, v);
    setSearchParams(next, { replace: true });
  };

  const heading = data
    ? data.employeeName
      ? `${data.employeeName} — ${data.metricLabel} — ${data.outcomeLabel} (${data.total})`
      : `${data.metricLabel} — ${data.outcomeLabel} (${data.total})`
    : 'Matching Leads';

  return (
    <div className="space-y-4 w-full max-w-full min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-edge">
        <div>
          <BackButton fallbackPath="/marketing-manager/dashboard/breakdown" className="mb-2" />
          <h1 className="text-xl sm:text-2xl font-black text-content-primary tracking-tight">
            {heading}
          </h1>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-content-muted">Rows per page:</span>
          <select
            aria-label="Rows per page"
            value={limit}
            onChange={(e) => updateParam({ limit: e.target.value, page: '1' })}
            className="px-2.5 py-1.5 border border-edge rounded-lg bg-surface-card text-xs"
          >
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
          </select>
        </div>
      </div>

      {isLoading ? (
        <LoadingState message="Loading matching leads..." />
      ) : error ? (
        <ErrorState title="Unable to Load Leads" message={error} onRetry={() => void loadLeads()} />
      ) : (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1150px] border-collapse text-left text-xs">
              <thead className="bg-slate-50 border-b border-edge text-[11px] font-bold uppercase text-content-primary">
                <tr>
                  <th className="px-3 py-3 text-center">Sr. No.</th>
                  <th className="px-3 py-3">Lead ID</th>
                  <th className="px-3 py-3">Customer / Business Name</th>
                  <th className="px-3 py-3">Masked Mobile Number</th>
                  <th className="px-3 py-3">Masked Email Address</th>
                  <th className="px-3 py-3">Assigned Employee</th>
                  <th className="px-3 py-3">Employee Role</th>
                  <th className="px-3 py-3">Interaction Outcome</th>
                  <th className="px-3 py-3">Current Stage</th>
                  <th className="px-3 py-3">Lead Status</th>
                  <th className="px-3 py-3">Assigned Date</th>
                  <th className="px-3 py-3">Follow-up Date &amp; Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-edge-subtle bg-white">
                {!data?.rows.length ? (
                  <tr>
                    <td colSpan={12} className="px-4 py-8 text-center text-content-muted">
                      No matching leads found for the selected filter.
                    </td>
                  </tr>
                ) : (
                  data.rows.map((r) => (
                    <tr key={`${r.srNo}-${r.id}`} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 text-center tabular-nums text-content-muted">{r.srNo}</td>
                      <td className="px-3 py-2.5 font-mono font-semibold text-content-primary">{r.leadId}</td>
                      <td className="px-3 py-2.5 font-medium text-content-primary">{r.customerName}</td>
                      <td className="px-3 py-2.5 font-mono text-content-muted">**********</td>
                      <td className="px-3 py-2.5 font-mono text-content-muted">****</td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-content-primary">{r.assignedEmployee}</div>
                        {r.performedByName && (
                          <div className="text-[10px] text-content-muted">
                            Action by: {r.performedByName}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-content-secondary">{formatRole(r.employeeRole)}</td>
                      <td className="px-3 py-2.5 font-semibold text-content-primary">{r.interactionOutcomeLabel}</td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold leading-tight whitespace-normal sm:whitespace-nowrap ${getStageBadgeClasses(
                            r.currentStage || r.currentStageLabel,
                            metric === 'QUALIFICATION' ? r.qualCategory : undefined
                          )}`}
                        >
                          {metric === 'QUALIFICATION'
                            ? formatQualificationStageBadge(r)
                            : r.currentStageLabel}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">{r.leadStatus}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">{formatIst(r.assignedDate)}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">{r.followUpDateTime || '—'}</td>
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
                  onClick={() => updateParam({ page: String(Math.max(1, page - 1)) })}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= data.totalPages}
                  onClick={() => updateParam({ page: String(Math.min(data.totalPages, page + 1)) })}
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
