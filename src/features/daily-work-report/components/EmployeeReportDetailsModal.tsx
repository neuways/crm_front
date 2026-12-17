import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  X,
  User,
  Calendar,
  PhoneCall,
  Users,
  MapPin,
  Briefcase,
  Award,
  Clock,
  Lock,
  ExternalLink,
  RefreshCw,
  History,
  FileText,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { Button } from '../../../components/ui/Button.js';
import { LoadingState } from '../../../components/ui/LoadingState.js';
import { ErrorState } from '../../../components/ui/ErrorState.js';
import { EmptyState } from '../../../components/ui/EmptyState.js';
import { dailyWorkReportService } from '../../../services/daily-work-report.service.js';
import type {
  DailyWorkReportView,
  DrilldownMetricKey,
  DrilldownRecordItem,
} from '../../../types/daily-work-report.types.js';
import { useAuth } from '../../../context/AuthContext.js';
import { formatLeadSourceLabel } from '../../../types/enquiry.types.js';
import { ReportStatusBadge } from './ReportStatusBadge.js';
import {
  formatIstDateLabel,
  formatIstDateTimeLabel,
  formatRoleLabel,
  getWorkflowBasePathForRole,
  subscribeToDailyWorkReportSync,
} from '../utils/reportFormatters.js';

export interface EmployeeReportDetailsModalProps {
  employeeId: string;
  reportDate: string;
  onClose: () => void;
  onSelectDate?: (nextDate: string) => void;
}

const METRIC_LABELS: Record<DrilldownMetricKey, string> = {
  freshLeads: 'Fresh Leads Created',
  siteVisitsDone: 'Completed Site Visits',
  meetingsDone: 'Completed Meetings',
  closuresDone: 'Successful Deal Closures',
};

export const EmployeeReportDetailsModal: React.FC<EmployeeReportDetailsModalProps> = ({
  employeeId,
  reportDate,
  onClose,
  onSelectDate,
}) => {
  const { user } = useAuth();
  const [selectedDate, setSelectedDate] = useState(reportDate);
  const [report, setReport] = useState<DailyWorkReportView | null>(null);
  const [recentHistory, setRecentHistory] = useState<DailyWorkReportView[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeMetric, setActiveMetric] = useState<DrilldownMetricKey | null>(null);
  const [drilldownItems, setDrilldownItems] = useState<DrilldownRecordItem[]>([]);
  const [drilldownPage, setDrilldownPage] = useState(1);
  const [drilldownTotal, setDrilldownTotal] = useState(0);
  const [drilldownTotalPages, setDrilldownTotalPages] = useState(1);
  const [isLoadingDrilldown, setIsLoadingDrilldown] = useState(false);
  const [drilldownError, setDrilldownError] = useState<string | null>(null);

  const detailReqRef = useRef(0);
  const drillReqRef = useRef(0);

  useEffect(() => {
    setSelectedDate(reportDate);
  }, [reportDate]);

  const loadDetails = useCallback(async () => {
    const reqId = ++detailReqRef.current;
    const controller = new AbortController();
    setIsLoading(true);
    setError(null);
    try {
      const res = await dailyWorkReportService.getEmployeeDetails(
        employeeId,
        selectedDate,
        controller.signal,
      );
      if (reqId !== detailReqRef.current) return;
      if (res.success && res.data) {
        setReport(res.data.report);
        setRecentHistory(res.data.recentHistory || []);
      } else {
        setError(res.message || 'Unable to load employee report details.');
      }
    } catch (err) {
      if (reqId !== detailReqRef.current) return;
      setError(err instanceof Error ? err.message : 'Unable to load report details.');
    } finally {
      if (reqId === detailReqRef.current) setIsLoading(false);
    }
    return () => controller.abort();
  }, [employeeId, selectedDate]);

  useEffect(() => {
    void loadDetails();
    setActiveMetric(null);
    setDrilldownItems([]);
  }, [loadDetails]);

  const loadDrilldown = useCallback(
    async (metric: DrilldownMetricKey, page: number) => {
      const reqId = ++drillReqRef.current;
      const controller = new AbortController();
      setActiveMetric(metric);
      setDrilldownPage(page);
      setIsLoadingDrilldown(true);
      setDrilldownError(null);
      try {
        const res = await dailyWorkReportService.getEmployeeDrilldown(
          employeeId,
          { date: selectedDate, metric, page, limit: 10 },
          controller.signal,
        );
        if (reqId !== drillReqRef.current) return;
        if (res.success && res.data) {
          setDrilldownItems(res.data.records || []);
          setDrilldownTotal(res.data.pagination?.total || 0);
          setDrilldownTotalPages(res.data.pagination?.totalPages || 1);
        } else {
          setDrilldownError(res.message || 'Failed to load drill-down records.');
        }
      } catch (err) {
        if (reqId !== drillReqRef.current) return;
        setDrilldownError(
          err instanceof Error ? err.message : 'Failed to load drill-down records.',
        );
      } finally {
        if (reqId === drillReqRef.current) setIsLoadingDrilldown(false);
      }
    },
    [employeeId, selectedDate],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    return subscribeToDailyWorkReportSync(() => {
      void loadDetails();
      if (activeMetric) {
        void loadDrilldown(activeMetric, drilldownPage);
      }
    });
  }, [loadDetails, loadDrilldown, activeMetric, drilldownPage]);

  const workflowBase = getWorkflowBasePathForRole(user?.role);

  const handleHistoryRowClick = (dateKey: string) => {
    setSelectedDate(dateKey);
    onSelectDate?.(dateKey);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Employee Daily Work Report Details"
    >
      <div className="bg-surface-card border border-edge rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-edge bg-surface-subtle/60 flex items-center justify-between gap-3">
          <div className="min-w-0 flex items-center gap-3">
            <div className="p-2 rounded-xl bg-blue-50 text-brand-primary border border-blue-100 shrink-0">
              <User className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-content-primary truncate">
                  {report?.employeeName || 'Employee Daily Work Report'}
                </h2>
                {report && <ReportStatusBadge status={report.status} />}
              </div>
              <p className="text-xs text-content-muted mt-0.5 truncate">
                {report
                  ? `${report.employeeCode} • ${formatRoleLabel(report.employeeRole)} • ${formatIstDateLabel(report.reportDate)}`
                  : `Report Date: ${formatIstDateLabel(selectedDate)}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close report details"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-content-subtle hover:text-content-primary hover:bg-slate-200/70 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 custom-scrollbar">
          {isLoading ? (
            <LoadingState message="Loading employee work report details..." rows={5} />
          ) : error ? (
            <ErrorState message={error} onRetry={() => void loadDetails()} />
          ) : report ? (
            <>
              {/* Profile & Timestamps Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-surface-subtle/70 border border-edge">
                  <span className="text-[10px] font-bold uppercase text-content-muted">
                    Reporting Hierarchy
                  </span>
                  <div className="font-semibold text-content-primary mt-1">
                    {report.reportingTeamLeaderName
                      ? `TL: ${report.reportingTeamLeaderName}`
                      : report.reportingManagerName
                        ? `Mgr: ${report.reportingManagerName}`
                        : 'Direct / Top Level'}
                  </div>
                  {report.reportingTeamLeaderName && report.reportingManagerName && (
                    <div className="text-[11px] text-content-muted mt-0.5">
                      Manager: {report.reportingManagerName}
                    </div>
                  )}
                </div>

                <div className="p-3 rounded-xl bg-surface-subtle/70 border border-edge">
                  <span className="text-[10px] font-bold uppercase text-content-muted">
                    Report Date (IST)
                  </span>
                  <div className="font-semibold text-content-primary mt-1 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-brand-primary" />
                    {formatIstDateLabel(report.reportDate)}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-surface-subtle/70 border border-edge">
                  <span className="text-[10px] font-bold uppercase text-content-muted">
                    Submitted Time
                  </span>
                  <div className="font-semibold text-content-primary mt-1 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-emerald-600" />
                    {formatIstDateTimeLabel(report.submittedAt)}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-surface-subtle/70 border border-edge">
                  <span className="text-[10px] font-bold uppercase text-content-muted">
                    Last Updated
                  </span>
                  <div className="font-semibold text-content-primary mt-1 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-500" />
                    {formatIstDateTimeLabel(report.lastUpdatedAt)}
                  </div>
                </div>
              </div>

              {/* Manual Call Statistics */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-content-muted">
                  Manual Call Statistics
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-4 rounded-xl bg-white border border-edge">
                    <div className="flex items-center justify-between text-xs text-content-muted font-medium">
                      <span>Total Calls Done</span>
                      <PhoneCall className="w-4 h-4 text-brand-primary" />
                    </div>
                    <div className="text-2xl font-bold text-content-primary mt-1">
                      {report.totalCallsDone !== null ? report.totalCallsDone : '--'}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-white border border-edge">
                    <div className="flex items-center justify-between text-xs text-content-muted font-medium">
                      <span>Calls Connected</span>
                      <PhoneCall className="w-4 h-4 text-emerald-600" />
                    </div>
                    <div className="text-2xl font-bold text-emerald-700 mt-1">
                      {report.callsConnected !== null ? report.callsConnected : '--'}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-white border border-edge">
                    <div className="flex items-center justify-between text-xs text-content-muted font-medium">
                      <span>Call Connection Rate</span>
                      <Award className="w-4 h-4 text-blue-600" />
                    </div>
                    <div className="text-2xl font-bold text-brand-primary mt-1">
                      {report.totalCallsDone !== null ? `${report.connectionRate}%` : '--'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Automatic CRM Metrics (Clickable Drill-Down) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-content-muted">
                    Automatic CRM Activity Metrics (Click any card to inspect records)
                  </h3>
                  {report.metricsUnavailable && (
                    <span className="text-[11px] font-semibold text-red-600">
                      CRM metrics temporarily unavailable
                    </span>
                  )}
                </div>

                {report.metricsUnavailable ? (
                  <ErrorState
                    title="CRM metrics unavailable"
                    message={
                      report.metricsErrorMessage ||
                      'Unable to verify automatic CRM activity counts.'
                    }
                    onRetry={() => void loadDetails()}
                  />
                ) : (
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    {(
                      [
                        {
                          key: 'freshLeads' as DrilldownMetricKey,
                          label: 'Fresh Leads',
                          value: report.freshLeads,
                          icon: <Users className="w-4 h-4 text-blue-600" />,
                          accent: 'border-blue-200 bg-blue-50/40',
                        },
                        {
                          key: 'siteVisitsDone' as DrilldownMetricKey,
                          label: 'Site Visits Done',
                          value: report.siteVisitsDone,
                          icon: <MapPin className="w-4 h-4 text-amber-600" />,
                          accent: 'border-amber-200 bg-amber-50/40',
                        },
                        {
                          key: 'meetingsDone' as DrilldownMetricKey,
                          label: 'Meetings Done',
                          value: report.meetingsDone,
                          icon: <Briefcase className="w-4 h-4 text-purple-600" />,
                          accent: 'border-purple-200 bg-purple-50/40',
                        },
                        {
                          key: 'closuresDone' as DrilldownMetricKey,
                          label: 'Closures Done',
                          value: report.closuresDone,
                          icon: <Award className="w-4 h-4 text-emerald-600" />,
                          accent: 'border-emerald-200 bg-emerald-50/40',
                        },
                      ]
                    ).map((card) => {
                      const isActive = activeMetric === card.key;
                      return (
                        <button
                          key={card.key}
                          type="button"
                          onClick={() => void loadDrilldown(card.key, 1)}
                          data-testid={`detail-drilldown-${card.key}`}
                          className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer hover:shadow-sm focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-primary ${
                            isActive
                              ? 'border-brand-primary ring-2 ring-brand-primary/20 bg-blue-50/60'
                              : card.accent
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-content-secondary">
                              {card.label}
                            </span>
                            {card.icon}
                          </div>
                          <div className="text-2xl font-extrabold text-content-primary mt-1.5">
                            {card.value}
                          </div>
                          <div className="text-[11px] font-semibold text-brand-primary mt-1">
                            View records →
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Drill-down Panel */}
              {activeMetric && (
                <div
                  className="p-4 rounded-xl border border-edge bg-surface-subtle/50 space-y-3"
                  data-testid="report-drilldown-panel"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h4 className="text-sm font-bold text-content-primary">
                      {METRIC_LABELS[activeMetric]} ({drilldownTotal})
                    </h4>
                    <button
                      type="button"
                      onClick={() => setActiveMetric(null)}
                      className="text-xs font-semibold text-content-muted hover:text-content-primary cursor-pointer"
                    >
                      Close list
                    </button>
                  </div>

                  {isLoadingDrilldown ? (
                    <LoadingState message="Fetching matching CRM records..." rows={3} />
                  ) : drilldownError ? (
                    <ErrorState
                      message={drilldownError}
                      onRetry={() => void loadDrilldown(activeMetric, drilldownPage)}
                    />
                  ) : drilldownItems.length === 0 ? (
                    <EmptyState
                      title="No matching records"
                      description={`No ${METRIC_LABELS[activeMetric].toLowerCase()} found on ${formatIstDateLabel(selectedDate)}.`}
                    />
                  ) : (
                    <>
                      <div className="space-y-2">
                        {drilldownItems.map((item) => (
                          <div
                            key={item.id}
                            className="p-3 rounded-lg bg-white border border-edge flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-content-primary">
                                  {item.customerName}
                                </span>
                                {item.source && (
                                  <span className="text-[11px] px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-medium">
                                    {formatLeadSourceLabel(item.source)}
                                  </span>
                                )}
                                {item.leadStatus && (
                                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-content-secondary border border-edge">
                                    {item.leadStatus}
                                  </span>
                                )}
                                {item.projectName && (
                                  <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-content-secondary">
                                    {item.projectName}
                                  </span>
                                )}
                                {item.isAccessRestricted && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                                    <Lock className="w-3 h-3" /> Restricted Lead
                                  </span>
                                )}
                              </div>
                              <p className="text-content-secondary">{item.summary}</p>
                              <div className="text-[11px] text-content-muted flex flex-wrap items-center gap-3">
                                <span>{formatIstDateTimeLabel(item.timestamp)}</span>
                                {item.mobile && <span>Mobile: {item.mobile}</span>}
                                {typeof item.dealValue === 'number' && item.dealValue > 0 && (
                                  <span className="font-semibold text-emerald-700">
                                    Deal: ₹{item.dealValue.toLocaleString('en-IN')}
                                  </span>
                                )}
                              </div>
                            </div>

                            {item.canViewWorkflow && item.enquiryId && (
                              <Link
                                to={`${workflowBase}/${item.enquiryId}/workflow`}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-primary hover:underline shrink-0"
                              >
                                Open Lead <ExternalLink className="w-3.5 h-3.5" />
                              </Link>
                            )}
                          </div>
                        ))}
                      </div>

                      {drilldownTotal > 10 && drilldownTotalPages > 1 && (
                        <div className="flex items-center justify-between pt-2 border-t border-edge text-xs">
                          <span className="text-content-muted">
                            Page {drilldownPage} of {drilldownTotalPages} ({drilldownTotal} records)
                          </span>
                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={drilldownPage <= 1}
                              onClick={() =>
                                void loadDrilldown(activeMetric, drilldownPage - 1)
                              }
                              icon={<ChevronLeft className="w-3.5 h-3.5" />}
                            >
                              Previous
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={drilldownPage >= drilldownTotalPages}
                              onClick={() =>
                                void loadDrilldown(activeMetric, drilldownPage + 1)
                              }
                            >
                              Next <ChevronRight className="w-3.5 h-3.5 ml-1" />
                            </Button>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Remarks / Work Summary */}
              <div className="space-y-1.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-content-muted flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" />
                  Remarks / Work Summary
                </h3>
                <div className="p-3.5 rounded-xl bg-surface-subtle/60 border border-edge text-sm text-content-primary whitespace-pre-wrap">
                  {report.remarks?.trim() ? (
                    report.remarks
                  ) : (
                    <span className="text-content-muted italic text-xs">
                      No remarks provided.
                    </span>
                  )}
                </div>
              </div>

              {/* Revision History */}
              {report.revisionHistory && report.revisionHistory.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-content-muted flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5" />
                    Report Change Log ({report.revisionHistory.length})
                  </h3>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
                    {[...report.revisionHistory].reverse().map((rev, idx) => (
                      <div
                        key={`${rev.updatedAt}-${idx}`}
                        className="p-2.5 rounded-lg border border-edge bg-white text-xs flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-bold text-content-primary">
                            {rev.action.replace(/_/g, ' ')}
                          </span>{' '}
                          <span className="text-content-muted">by {rev.updatedByName}</span>
                          {rev.newValues && (
                            <span className="text-content-secondary ml-2">
                              (Calls: {String(rev.newValues.totalCallsDone ?? '--')}, Connected:{' '}
                              {String(rev.newValues.callsConnected ?? '--')})
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-content-muted">
                          {formatIstDateTimeLabel(rev.updatedAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Recent History */}
              {recentHistory.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-content-muted flex items-center gap-1.5">
                    <RefreshCw className="w-3.5 h-3.5" />
                    Recent Report History
                  </h3>
                  <div className="overflow-x-auto border border-edge rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-surface-table-header border-b border-edge text-[10px] font-bold text-content-muted uppercase">
                          <th className="py-2.5 px-3">Date</th>
                          <th className="py-2.5 px-2.5 text-center">Calls</th>
                          <th className="py-2.5 px-2.5 text-center">Connected</th>
                          <th className="py-2.5 px-2.5 text-center">Rate</th>
                          <th className="py-2.5 px-2.5 text-center">Leads</th>
                          <th className="py-2.5 px-2.5 text-center">Visits</th>
                          <th className="py-2.5 px-2.5 text-center">Meetings</th>
                          <th className="py-2.5 px-2.5 text-center">Closures</th>
                          <th className="py-2.5 px-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-edge-subtle">
                        {recentHistory.map((hist) => (
                          <tr
                            key={hist.reportDate}
                            onClick={() => handleHistoryRowClick(hist.reportDate)}
                            className={`cursor-pointer hover:bg-surface-table-hover ${
                              hist.reportDate === report.reportDate ? 'bg-blue-50/50' : ''
                            }`}
                          >
                            <td className="py-2 px-3 font-semibold text-brand-primary">
                              {formatIstDateLabel(hist.reportDate)}
                            </td>
                            <td className="py-2 px-2.5 text-center">
                              {hist.totalCallsDone ?? '--'}
                            </td>
                            <td className="py-2 px-2.5 text-center">
                              {hist.callsConnected ?? '--'}
                            </td>
                            <td className="py-2 px-2.5 text-center">
                              {hist.totalCallsDone !== null ? `${hist.connectionRate}%` : '--'}
                            </td>
                            <td className="py-2 px-2.5 text-center">{hist.freshLeads}</td>
                            <td className="py-2 px-2.5 text-center">{hist.siteVisitsDone}</td>
                            <td className="py-2 px-2.5 text-center">{hist.meetingsDone}</td>
                            <td className="py-2 px-2.5 text-center">{hist.closuresDone}</td>
                            <td className="py-2 px-3">
                              <ReportStatusBadge status={hist.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 border-t border-edge bg-surface-subtle/50 flex justify-end">
          <Button variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
};
