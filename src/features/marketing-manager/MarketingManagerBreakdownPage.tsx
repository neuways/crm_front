import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Eye } from 'lucide-react';
import { Card } from '../../components/ui/Card.js';
import { Button } from '../../components/ui/Button.js';
import { BackButton } from '../../components/ui/BackButton.js';
import { LoadingState } from '../../components/ui/LoadingState.js';
import { ErrorState } from '../../components/ui/ErrorState.js';
import {
  marketingManagerService,
  MmDashboardBreakdownResponse,
  MmDashboardMetric,
  MmDatePreset,
} from '../../services/marketing-manager.service.js';

const formatRole = (role: string) =>
  role === 'TEAM_LEADER'
    ? 'Team Leader'
    : role === 'SALES'
      ? 'Sales Agent'
      : role === 'MANAGER'
        ? 'Manager'
        : 'Unassigned';

export const MarketingManagerBreakdownPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const metric = (searchParams.get('metric') || 'NEW_LEADS') as MmDashboardMetric;
  const outcome = searchParams.get('outcome') || undefined;
  const qualCategory = searchParams.get('qualCategory') || undefined;
  const qualPct = searchParams.get('qualPct') || undefined;
  const period = (searchParams.get('period') as MmDatePreset) || 'month';
  const dateFrom = searchParams.get('dateFrom') || undefined;
  const dateTo = searchParams.get('dateTo') || undefined;
  const managerId = searchParams.get('managerId') || undefined;
  const teamLeaderId = searchParams.get('teamLeaderId') || undefined;
  const assignedTo = searchParams.get('assignedTo') || undefined;

  const [data, setData] = useState<MmDashboardBreakdownResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadBreakdown = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await marketingManagerService.getDashboardBreakdown({
        metric,
        outcome,
        qualCategory,
        qualPct,
        period,
        dateFrom,
        dateTo,
        managerId,
        teamLeaderId,
        assignedTo,
      });
      if (!res.success || !res.data) {
        setData(null);
        setError(res.message || 'Failed to load employee breakdown.');
        return;
      }
      setData(res.data);
    } catch (err: unknown) {
      setData(null);
      setError(err instanceof Error ? err.message : 'Unable to fetch employee breakdown.');
    } finally {
      setIsLoading(false);
    }
  }, [metric, outcome, qualCategory, qualPct, period, dateFrom, dateTo, managerId, teamLeaderId, assignedTo]);

  useEffect(() => {
    void loadBreakdown();
  }, [loadBreakdown]);

  const openEmployeeLeads = (employeeId: string, count: number) => {
    if (count <= 0) return;
    const sp = new URLSearchParams(searchParams);
    sp.set('employeeId', employeeId);
    sp.set('page', '1');
    sp.set('limit', '10');
    navigate(`/marketing-manager/dashboard/leads?${sp.toString()}`);
  };

  return (
    <div className="space-y-4 w-full max-w-full min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-edge">
        <div>
          <BackButton fallbackPath="/marketing-manager/dashboard" className="mb-2" />
          <h1 className="text-xl sm:text-2xl font-black text-content-primary tracking-tight">
            {data
              ? `${data.metricLabel} — ${data.filterLabel} (${data.total})`
              : 'Employee-Wise Breakdown'}
          </h1>
        </div>
      </div>

      {isLoading ? (
        <LoadingState message="Loading employee-wise breakdown..." />
      ) : error ? (
        <ErrorState
          title="Unable to Load Breakdown"
          message={error}
          onRetry={() => void loadBreakdown()}
        />
      ) : (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-slate-50 border-b border-edge text-[11px] font-bold uppercase text-content-primary">
                <tr>
                  <th className="px-4 py-3 text-center w-[64px]">Sr. No.</th>
                  <th className="px-4 py-3">Employee Name</th>
                  <th className="px-4 py-3">Employee Role</th>
                  <th className="px-4 py-3">Reporting Manager</th>
                  <th className="px-4 py-3">Reporting Team Leader</th>
                  <th className="px-4 py-3 text-center">Matching Count</th>
                  <th className="px-4 py-3 text-right">View Leads</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-edge-subtle bg-white">
                {!data?.rows.length ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-content-muted">
                      No matching employee records found.
                    </td>
                  </tr>
                ) : (
                  data.rows.map((r) => (
                    <tr
                      key={r.employeeId}
                      className={r.isUnassigned ? 'bg-amber-50/40 hover:bg-amber-50/70' : 'hover:bg-slate-50/70'}
                    >
                      <td className="px-4 py-2.5 text-center tabular-nums text-content-muted">
                        {r.srNo}
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-content-primary">
                        {r.employeeName}
                      </td>
                      <td className="px-4 py-2.5 text-content-secondary">
                        {formatRole(r.employeeRole)}
                      </td>
                      <td className="px-4 py-2.5 text-content-secondary">
                        {r.reportingManager || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-content-secondary">
                        {r.reportingTeamLeader || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => openEmployeeLeads(r.employeeId, r.matchingCount)}
                          className="inline-flex items-center justify-center min-w-[32px] px-2.5 py-0.5 rounded font-bold tabular-nums text-brand-primary bg-blue-50 hover:bg-blue-100 hover:underline cursor-pointer"
                        >
                          {r.matchingCount.toLocaleString('en-IN')}
                        </button>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          icon={<Eye className="h-3.5 w-3.5" />}
                          onClick={() => openEmployeeLeads(r.employeeId, r.matchingCount)}
                        >
                          View Leads
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {data && data.rows.length > 0 && (
                <tfoot className="bg-slate-100 border-t-2 border-edge text-xs font-bold">
                  <tr>
                    <td colSpan={5} className="px-4 py-3 text-right uppercase tracking-wide text-content-primary">
                      Total
                    </td>
                    <td className="px-4 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => openEmployeeLeads('ALL', data.total)}
                        className="inline-flex items-center justify-center min-w-[36px] px-2.5 py-0.5 rounded font-bold tabular-nums text-brand-primary hover:underline cursor-pointer"
                      >
                        {data.total.toLocaleString('en-IN')}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEmployeeLeads('ALL', data.total)}
                      >
                        View All
                      </Button>
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </Card>
      )}
    </div>
  );
};
