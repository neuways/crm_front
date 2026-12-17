import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Eye,
  Edit3,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import { Card } from '../../../components/ui/Card.js';
import { Button } from '../../../components/ui/Button.js';
import { LoadingState } from '../../../components/ui/LoadingState.js';
import { ErrorState } from '../../../components/ui/ErrorState.js';
import { EmptyState } from '../../../components/ui/EmptyState.js';
import { dailyWorkReportService } from '../../../services/daily-work-report.service.js';
import type {
  DailyWorkReportPreset,
  DailyWorkReportView,
  MyReportHistoryResponse,
} from '../../../types/daily-work-report.types.js';
import { ReportStatusBadge } from './ReportStatusBadge.js';
import { EmployeeReportDetailsModal } from './EmployeeReportDetailsModal.js';
import {
  formatIstDateLabel,
  getTodayIstDateKey,
  subscribeToDailyWorkReportSync,
} from '../utils/reportFormatters.js';

export interface ReportHistoryTabProps {
  refreshToken?: number;
  onEditToday?: () => void;
}

const HISTORY_PRESETS: Array<{ value: DailyWorkReportPreset; label: string }> = [
  { value: 'week', label: 'This Week' },
  { value: 'last_week', label: 'Last Week' },
  { value: 'month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'custom', label: 'Custom Range' },
];

export const ReportHistoryTab: React.FC<ReportHistoryTabProps> = ({
  refreshToken = 0,
  onEditToday,
}) => {
  const todayIst = getTodayIstDateKey();
  const [preset, setPreset] = useState<DailyWorkReportPreset>('month');
  const [startDate, setStartDate] = useState<string>(todayIst);
  const [endDate, setEndDate] = useState<string>(todayIst);
  const [page, setPage] = useState<number>(1);

  const [data, setData] = useState<MyReportHistoryResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [detailReport, setDetailReport] = useState<DailyWorkReportView | null>(null);

  const reqRef = useRef(0);

  const loadHistory = useCallback(async () => {
    const reqId = ++reqRef.current;
    const controller = new AbortController();
    setIsLoading(true);
    setError(null);
    try {
      const res = await dailyWorkReportService.getMyHistory(
        {
          preset,
          startDate: preset === 'custom' ? startDate : undefined,
          endDate: preset === 'custom' ? endDate : undefined,
          page,
          limit: 10,
        },
        controller.signal,
      );
      if (reqId !== reqRef.current) return;
      if (res.success && res.data) {
        setData(res.data);
      } else {
        setError(res.message || 'Failed to load report history.');
      }
    } catch (err) {
      if (reqId !== reqRef.current) return;
      setError(err instanceof Error ? err.message : 'Failed to load report history.');
    } finally {
      if (reqId === reqRef.current) setIsLoading(false);
    }
    return () => controller.abort();
  }, [preset, startDate, endDate, page, refreshToken]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    return subscribeToDailyWorkReportSync(() => {
      void loadHistory();
    });
  }, [loadHistory]);

  return (
    <div className="space-y-5">
      {/* Weekly & Monthly Performance Totals */}
      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-brand-primary" />
                <h3 className="text-sm font-bold text-content-primary">
                  This Week&apos;s Performance
                </h3>
              </div>
              <span className="text-xs font-semibold text-content-muted">
                {data.weeklyTotals.submittedCount} submitted
              </span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-xs">
              <div className="p-2 rounded-lg bg-surface-subtle border border-edge">
                <span className="text-[10px] text-content-muted uppercase font-bold">Calls</span>
                <div className="text-base font-extrabold text-content-primary mt-0.5">
                  {data.weeklyTotals.totalCalls}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-surface-subtle border border-edge">
                <span className="text-[10px] text-content-muted uppercase font-bold">Conn.</span>
                <div className="text-base font-extrabold text-emerald-700 mt-0.5">
                  {data.weeklyTotals.callsConnected}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-surface-subtle border border-edge">
                <span className="text-[10px] text-content-muted uppercase font-bold">Rate</span>
                <div className="text-base font-extrabold text-brand-primary mt-0.5">
                  {data.weeklyTotals.connectionRate}%
                </div>
              </div>
              <div className="p-2 rounded-lg bg-surface-subtle border border-edge">
                <span className="text-[10px] text-content-muted uppercase font-bold">Leads</span>
                <div className="text-base font-extrabold text-blue-700 mt-0.5">
                  {data.weeklyTotals.freshLeads}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-surface-subtle border border-edge">
                <span className="text-[10px] text-content-muted uppercase font-bold">Visits</span>
                <div className="text-base font-extrabold text-amber-700 mt-0.5">
                  {data.weeklyTotals.siteVisitsDone}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-surface-subtle border border-edge">
                <span className="text-[10px] text-content-muted uppercase font-bold">Closures</span>
                <div className="text-base font-extrabold text-emerald-700 mt-0.5">
                  {data.weeklyTotals.closuresDone}
                </div>
              </div>
            </div>
          </Card>

          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-content-primary">
                  This Month&apos;s Performance
                </h3>
              </div>
              <span className="text-xs font-semibold text-content-muted">
                {data.monthlyTotals.submittedCount} submitted
              </span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-xs">
              <div className="p-2 rounded-lg bg-surface-subtle border border-edge">
                <span className="text-[10px] text-content-muted uppercase font-bold">Calls</span>
                <div className="text-base font-extrabold text-content-primary mt-0.5">
                  {data.monthlyTotals.totalCalls}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-surface-subtle border border-edge">
                <span className="text-[10px] text-content-muted uppercase font-bold">Conn.</span>
                <div className="text-base font-extrabold text-emerald-700 mt-0.5">
                  {data.monthlyTotals.callsConnected}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-surface-subtle border border-edge">
                <span className="text-[10px] text-content-muted uppercase font-bold">Rate</span>
                <div className="text-base font-extrabold text-brand-primary mt-0.5">
                  {data.monthlyTotals.connectionRate}%
                </div>
              </div>
              <div className="p-2 rounded-lg bg-surface-subtle border border-edge">
                <span className="text-[10px] text-content-muted uppercase font-bold">Leads</span>
                <div className="text-base font-extrabold text-blue-700 mt-0.5">
                  {data.monthlyTotals.freshLeads}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-surface-subtle border border-edge">
                <span className="text-[10px] text-content-muted uppercase font-bold">Visits</span>
                <div className="text-base font-extrabold text-amber-700 mt-0.5">
                  {data.monthlyTotals.siteVisitsDone}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-surface-subtle border border-edge">
                <span className="text-[10px] text-content-muted uppercase font-bold">Closures</span>
                <div className="text-base font-extrabold text-emerald-700 mt-0.5">
                  {data.monthlyTotals.closuresDone}
                </div>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* History Filter Bar & Table */}
      <Card noPadding>
        <div className="p-4 sm:px-6 border-b border-edge flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-content-primary">My Report History</h3>
            <p className="text-xs text-content-muted mt-0.5">
              Historical daily reports are read-only. Only today&apos;s IST report can be edited.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-1 bg-surface-subtle p-1 rounded-lg border border-edge">
              {HISTORY_PRESETS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setPreset(opt.value);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    preset === opt.value
                      ? 'bg-brand-primary text-white shadow-xs'
                      : 'text-content-secondary hover:text-content-primary'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <Button
              size="sm"
              variant="outline"
              onClick={() => void loadHistory()}
              icon={<RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
            >
              Refresh
            </Button>
          </div>
        </div>

        {preset === 'custom' && (
          <div className="px-4 sm:px-6 py-3 bg-surface-subtle/60 border-b border-edge flex flex-wrap items-center gap-2 text-xs">
            <Calendar className="w-3.5 h-3.5 text-content-muted" />
            <input
              type="date"
              value={startDate}
              max={todayIst}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              className="min-h-[36px] px-2.5 py-1 bg-white border border-edge rounded-lg text-xs"
            />
            <span className="text-content-muted">to</span>
            <input
              type="date"
              value={endDate}
              max={todayIst}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              className="min-h-[36px] px-2.5 py-1 bg-white border border-edge rounded-lg text-xs"
            />
          </div>
        )}

        {isLoading ? (
          <div className="p-6">
            <LoadingState message="Loading your report history..." rows={4} />
          </div>
        ) : error ? (
          <div className="p-6">
            <ErrorState message={error} onRetry={() => void loadHistory()} />
          </div>
        ) : !data || data.reports.length === 0 ? (
          <div className="p-8">
            <EmptyState
              title="No reports found for this period"
              description="Reports saved as draft or submitted in this date range will appear here."
            />
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto custom-scrollbar">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-surface-table-header border-b border-edge text-[10px] font-bold text-content-muted uppercase tracking-wider">
                    <th className="py-3 pl-6 pr-3">Date</th>
                    <th className="py-3 px-2.5 text-center">Total Calls</th>
                    <th className="py-3 px-2.5 text-center">Connected Calls</th>
                    <th className="py-3 px-2.5 text-center">Connection Rate</th>
                    <th className="py-3 px-2.5 text-center">Fresh Leads</th>
                    <th className="py-3 px-2.5 text-center">Site Visits</th>
                    <th className="py-3 px-2.5 text-center">Meetings</th>
                    <th className="py-3 px-2.5 text-center">Closures</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 pl-2.5 pr-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-edge-subtle">
                  {data.reports.map((row) => (
                    <tr key={row.reportDate} className="hover:bg-surface-table-hover">
                      <td className="py-3 pl-6 pr-3 font-semibold text-content-primary">
                        {formatIstDateLabel(row.reportDate)}
                      </td>
                      <td className="py-3 px-2.5 text-center font-semibold">
                        {row.totalCallsDone ?? '--'}
                      </td>
                      <td className="py-3 px-2.5 text-center font-semibold text-emerald-700">
                        {row.callsConnected ?? '--'}
                      </td>
                      <td className="py-3 px-2.5 text-center font-semibold text-brand-primary">
                        {row.totalCallsDone !== null ? `${row.connectionRate}%` : '--'}
                      </td>
                      <td className="py-3 px-2.5 text-center">{row.freshLeads}</td>
                      <td className="py-3 px-2.5 text-center">{row.siteVisitsDone}</td>
                      <td className="py-3 px-2.5 text-center">{row.meetingsDone}</td>
                      <td className="py-3 px-2.5 text-center">{row.closuresDone}</td>
                      <td className="py-3 px-3">
                        <ReportStatusBadge status={row.status} />
                      </td>
                      <td className="py-3 pl-2.5 pr-6 text-right">
                        <div className="inline-flex items-center gap-2">
                          {row.isEditable && onEditToday && (
                            <Button
                              size="sm"
                              variant="primary"
                              icon={<Edit3 className="w-3.5 h-3.5" />}
                              onClick={onEditToday}
                            >
                              Edit
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            icon={<Eye className="w-3.5 h-3.5" />}
                            onClick={() => setDetailReport(row)}
                          >
                            View Details
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-edge">
              {data.reports.map((row) => (
                <div key={row.reportDate} className="p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-content-primary">
                      {formatIstDateLabel(row.reportDate)}
                    </span>
                    <ReportStatusBadge status={row.status} />
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center bg-surface-subtle p-2.5 rounded-lg">
                    <div>
                      <div className="text-[10px] text-content-muted">Calls</div>
                      <div className="font-bold">{row.totalCallsDone ?? '--'}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-content-muted">Conn.</div>
                      <div className="font-bold text-emerald-700">{row.callsConnected ?? '--'}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-content-muted">Rate</div>
                      <div className="font-bold text-brand-primary">
                        {row.totalCallsDone !== null ? `${row.connectionRate}%` : '--'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-content-muted">Leads</div>
                      <div className="font-bold">{row.freshLeads}</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 p-2 rounded-lg">
                    <div>
                      <div className="text-[10px] text-content-muted">Site Visits</div>
                      <div className="font-bold">{row.siteVisitsDone}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-content-muted">Meetings</div>
                      <div className="font-bold">{row.meetingsDone}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-content-muted">Closures</div>
                      <div className="font-bold">{row.closuresDone}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {row.isEditable && onEditToday && (
                      <Button
                        size="sm"
                        variant="primary"
                        className="flex-1 min-h-[38px]"
                        onClick={onEditToday}
                      >
                        Edit Today
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 min-h-[38px]"
                      onClick={() => setDetailReport(row)}
                    >
                      View Details
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination */}
            {data.pagination.total > 0 && (
              <div className="px-4 sm:px-6 py-3 border-t border-edge bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <span className="text-content-muted">
                  Showing{' '}
                  <strong className="text-content-primary">
                    {(data.pagination.page - 1) * data.pagination.limit + 1}
                  </strong>
                  –
                  <strong className="text-content-primary">
                    {Math.min(
                      data.pagination.page * data.pagination.limit,
                      data.pagination.total,
                    )}
                  </strong>{' '}
                  of <strong className="text-content-primary">{data.pagination.total}</strong>{' '}
                  reports
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={data.pagination.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    icon={<ChevronLeft className="w-3.5 h-3.5" />}
                  >
                    Previous
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={data.pagination.page >= data.pagination.totalPages}
                    onClick={() =>
                      setPage((p) => Math.min(data.pagination.totalPages, p + 1))
                    }
                  >
                    Next <ChevronRight className="w-3.5 h-3.5 ml-1" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      {detailReport && (
        <EmployeeReportDetailsModal
          employeeId={detailReport.employeeId}
          reportDate={detailReport.reportDate}
          onClose={() => setDetailReport(null)}
        />
      )}
    </div>
  );
};
