import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  RefreshCw,
  Save,
  Send,
  CheckCircle2,
  AlertCircle,
  Lock,
  PhoneCall,
  Users,
  MapPin,
  Briefcase,
  Award,
  Calendar,
  Clock,
  Info,
} from 'lucide-react';
import { Card } from '../../../components/ui/Card.js';
import { Button } from '../../../components/ui/Button.js';
import { LoadingState } from '../../../components/ui/LoadingState.js';
import { ErrorState } from '../../../components/ui/ErrorState.js';
import { dailyWorkReportService } from '../../../services/daily-work-report.service.js';
import type { DailyWorkReportView } from '../../../types/daily-work-report.types.js';
import { ReportStatusBadge } from './ReportStatusBadge.js';
import { EmployeeReportDetailsModal } from './EmployeeReportDetailsModal.js';
import {
  computeConnectionRateSafe,
  formatIstDateLabel,
  formatIstDateTimeLabel,
  formatRoleLabel,
  getTodayIstDateKey,
  subscribeToDailyWorkReportSync,
} from '../utils/reportFormatters.js';

export interface MyReportTabProps {
  selectedDate?: string;
  onDateChange?: (date: string) => void;
  onReportMutated?: () => void;
}

export const MyReportTab: React.FC<MyReportTabProps> = ({
  selectedDate,
  onDateChange,
  onReportMutated,
}) => {
  const todayIst = getTodayIstDateKey();
  const activeDate = selectedDate && selectedDate <= todayIst ? selectedDate : todayIst;

  const [report, setReport] = useState<DailyWorkReportView | null>(null);
  const [totalCallsInput, setTotalCallsInput] = useState<string>('');
  const [callsConnectedInput, setCallsConnectedInput] = useState<string>('');
  const [remarksInput, setRemarksInput] = useState<string>('');

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshingCrm, setIsRefreshingCrm] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [loadError, setLoadError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [isDrillModalOpen, setIsDrillModalOpen] = useState(false);

  const reqRef = useRef(0);

  const syncFormFromReport = (data: DailyWorkReportView) => {
    setTotalCallsInput(
      data.totalCallsDone !== null && data.totalCallsDone !== undefined
        ? String(data.totalCallsDone)
        : '',
    );
    setCallsConnectedInput(
      data.callsConnected !== null && data.callsConnected !== undefined
        ? String(data.callsConnected)
        : '',
    );
    setRemarksInput(data.remarks || '');
  };

  const fetchMyReport = useCallback(async () => {
    const reqId = ++reqRef.current;
    const controller = new AbortController();
    setIsLoading(true);
    setLoadError(null);
    setValidationError(null);
    try {
      const res = await dailyWorkReportService.getMyReport(activeDate, controller.signal);
      if (reqId !== reqRef.current) return;
      if (res.success && res.data) {
        setReport(res.data);
        syncFormFromReport(res.data);
      } else {
        setLoadError(res.message || 'Unable to load your Daily Work Report.');
      }
    } catch (err) {
      if (reqId !== reqRef.current) return;
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load your Daily Work Report.',
      );
    } finally {
      if (reqId === reqRef.current) setIsLoading(false);
    }
    return () => controller.abort();
  }, [activeDate]);

  useEffect(() => {
    void fetchMyReport();
  }, [fetchMyReport]);

  useEffect(() => {
    return subscribeToDailyWorkReportSync(() => {
      if (activeDate !== todayIst) return;
      void (async () => {
        try {
          const res = await dailyWorkReportService.refreshMyMetrics(activeDate);
          if (res.success && res.data) {
            setReport((prev) =>
              prev
                ? {
                    ...prev,
                    freshLeads: res.data!.freshLeads,
                    siteVisitsDone: res.data!.siteVisitsDone,
                    meetingsDone: res.data!.meetingsDone,
                    closuresDone: res.data!.closuresDone,
                    metricsUpdatedAt: res.data!.metricsUpdatedAt,
                    metricsUnavailable: res.data!.metricsUnavailable,
                  }
                : res.data!,
            );
          }
        } catch {
          // Silent background sync; manual Refresh button surfaces errors
        }
      })();
    });
  }, [activeDate, todayIst]);

  const handleRefreshCrmData = async () => {
    if (!report?.isEditable) return;
    setIsRefreshingCrm(true);
    setValidationError(null);
    setSuccessNotice(null);
    try {
      const res = await dailyWorkReportService.refreshMyMetrics(activeDate);
      if (res.success && res.data) {
        setReport((prev) =>
          prev
            ? {
                ...prev,
                freshLeads: res.data!.freshLeads,
                siteVisitsDone: res.data!.siteVisitsDone,
                meetingsDone: res.data!.meetingsDone,
                closuresDone: res.data!.closuresDone,
                metricsUpdatedAt: res.data!.metricsUpdatedAt,
                metricsUnavailable: res.data!.metricsUnavailable,
              }
            : res.data!,
        );
        setSuccessNotice('Automatic CRM activity metrics refreshed.');
      } else {
        setValidationError(res.message || 'Failed to refresh CRM metrics.');
      }
    } catch (err) {
      setValidationError(
        err instanceof Error ? err.message : 'Failed to refresh CRM metrics.',
      );
    } finally {
      setIsRefreshingCrm(false);
    }
  };

  const parseOptionalNonNegInt = (
    raw: string,
    label: string,
  ): { ok: true; value: number | null } | { ok: false; error: string } => {
    const trimmed = raw.trim();
    if (!trimmed) return { ok: true, value: null };
    if (!/^\d+$/.test(trimmed)) {
      return { ok: false, error: `${label} must be a non-negative whole number.` };
    }
    const n = Number(trimmed);
    if (!Number.isInteger(n) || n < 0) {
      return { ok: false, error: `${label} cannot be negative.` };
    }
    return { ok: true, value: n };
  };

  const validateForAction = (
    requireCalls: boolean,
  ): {
    totalCallsDone: number | null;
    callsConnected: number | null;
    remarks: string;
  } | null => {
    const parsedTotal = parseOptionalNonNegInt(totalCallsInput, 'Total Calls Done');
    if (!parsedTotal.ok) {
      setValidationError(parsedTotal.error);
      return null;
    }
    const parsedConnected = parseOptionalNonNegInt(
      callsConnectedInput,
      'Calls Connected',
    );
    if (!parsedConnected.ok) {
      setValidationError(parsedConnected.error);
      return null;
    }

    if (requireCalls) {
      if (parsedTotal.value === null) {
        setValidationError('Total Calls Done is required for submission.');
        return null;
      }
      if (parsedConnected.value === null) {
        setValidationError('Calls Connected is required for submission.');
        return null;
      }
    }

    if (
      parsedTotal.value !== null &&
      parsedConnected.value !== null &&
      parsedConnected.value > parsedTotal.value
    ) {
      setValidationError('Calls Connected cannot exceed Total Calls Done.');
      return null;
    }

    if (remarksInput.trim().length > 1000) {
      setValidationError('Remarks / Work Summary cannot exceed 1000 characters.');
      return null;
    }

    return {
      totalCallsDone: parsedTotal.value,
      callsConnected: parsedConnected.value,
      remarks: remarksInput.trim(),
    };
  };

  const handleSaveDraft = async () => {
    setValidationError(null);
    setSuccessNotice(null);
    const payload = validateForAction(false);
    if (!payload) return;

    setIsSavingDraft(true);
    try {
      const res = await dailyWorkReportService.saveDraft({
        date: activeDate,
        ...payload,
      });
      if (res.success && res.data) {
        setReport(res.data);
        syncFormFromReport(res.data);
        setSuccessNotice('Draft saved successfully. You can continue and submit before midnight IST.');
        onReportMutated?.();
      } else {
        setValidationError(res.message || 'Unable to save draft.');
      }
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Unable to save draft.');
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleSubmitOrUpdate = async () => {
    setValidationError(null);
    setSuccessNotice(null);
    const payload = validateForAction(true);
    if (!payload) return;

    const isUpdateMode = report?.status === 'SUBMITTED';
    setIsSubmitting(true);
    try {
      const res = isUpdateMode
        ? await dailyWorkReportService.updateReport({ date: activeDate, ...payload })
        : await dailyWorkReportService.submitReport({ date: activeDate, ...payload });

      if (res.success && res.data) {
        setReport(res.data);
        syncFormFromReport(res.data);
        setSuccessNotice(
          isUpdateMode
            ? 'Daily Work Report updated successfully.'
            : 'Daily Work Report submitted successfully!',
        );
        onReportMutated?.();
      } else {
        setValidationError(
          res.message || `Unable to ${isUpdateMode ? 'update' : 'submit'} report.`,
        );
      }
    } catch (err) {
      setValidationError(
        err instanceof Error ? err.message : 'Failed to save Daily Work Report.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const liveTotalParsed = parseOptionalNonNegInt(totalCallsInput, 'Total Calls Done');
  const liveConnectedParsed = parseOptionalNonNegInt(
    callsConnectedInput,
    'Calls Connected',
  );
  const liveConnectionRate =
    liveTotalParsed.ok && liveConnectedParsed.ok
      ? computeConnectionRateSafe(liveConnectedParsed.value, liveTotalParsed.value)
      : 0;

  if (isLoading) {
    return (
      <Card>
        <LoadingState message="Loading your Daily Work Report and live CRM metrics..." rows={6} />
      </Card>
    );
  }

  if (loadError) {
    return (
      <Card>
        <ErrorState message={loadError} onRetry={() => void fetchMyReport()} />
      </Card>
    );
  }

  if (!report) return null;

  const isEditable = report.isEditable;
  const isSubmitted = report.status === 'SUBMITTED';
  const busy = isRefreshingCrm || isSavingDraft || isSubmitting;

  return (
    <div className="space-y-5">
      {/* Employee Metadata Card */}
      <Card className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-edge">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold text-content-primary">
                {report.employeeName}
              </h2>
              <ReportStatusBadge status={report.status} />
              {!isEditable && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                  <Lock className="w-3 h-3" /> Read-Only Historical View
                </span>
              )}
            </div>
            <p className="text-xs text-content-muted">
              {report.employeeCode} • {formatRoleLabel(report.employeeRole)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isEditable && onDateChange && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onDateChange(todayIst)}
              >
                Return to Today&apos;s Report
              </Button>
            )}
            {isEditable && (
              <Button
                size="sm"
                variant="outline"
                icon={<RefreshCw className={`w-3.5 h-3.5 ${isRefreshingCrm ? 'animate-spin' : ''}`} />}
                onClick={() => void handleRefreshCrmData()}
                disabled={busy}
                data-testid="refresh-crm-data-btn"
              >
                Refresh CRM Data
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-surface-subtle/60 border border-edge">
            <span className="text-[10px] font-bold uppercase text-content-muted">
              Reporting Manager / TL
            </span>
            <div className="font-semibold text-content-primary mt-1">
              {report.reportingTeamLeaderName
                ? `TL: ${report.reportingTeamLeaderName}`
                : report.reportingManagerName || 'Direct / Top Level'}
            </div>
            {report.reportingTeamLeaderName && report.reportingManagerName && (
              <div className="text-[11px] text-content-muted mt-0.5">
                Manager: {report.reportingManagerName}
              </div>
            )}
          </div>

          <div className="p-3 rounded-xl bg-surface-subtle/60 border border-edge">
            <span className="text-[10px] font-bold uppercase text-content-muted">
              Report Date (Asia/Kolkata)
            </span>
            <div className="font-semibold text-content-primary mt-1 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-brand-primary" />
              <span>{formatIstDateLabel(report.reportDate)}</span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-surface-subtle/60 border border-edge">
            <span className="text-[10px] font-bold uppercase text-content-muted">
              Submitted Time
            </span>
            <div className="font-semibold text-content-primary mt-1 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-emerald-600" />
              <span>{formatIstDateTimeLabel(report.submittedAt)}</span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-surface-subtle/60 border border-edge">
            <span className="text-[10px] font-bold uppercase text-content-muted">
              Last Updated Time
            </span>
            <div className="font-semibold text-content-primary mt-1 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-500" />
              <span>{formatIstDateTimeLabel(report.lastUpdatedAt)}</span>
            </div>
          </div>
        </div>
      </Card>

      {/* Notifications / Alerts */}
      {validationError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{validationError}</span>
        </div>
      )}

      {successNotice && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-800 flex items-start gap-2.5"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>{successNotice}</span>
        </div>
      )}

      {report.metricsUnavailable && (
        <ErrorState
          title="CRM activity metrics are currently unavailable"
          message={
            report.metricsErrorMessage ||
            'Unable to verify automatic CRM counts. Please retry before submitting.'
          }
          onRetry={() => void fetchMyReport()}
        />
      )}

      {/* Automatic CRM Activity Cards (Read-only, verified on backend) */}
      <Card className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-content-primary">
              Automatic CRM Metrics (Read-Only)
            </h3>
            <p className="text-xs text-content-muted">
              Computed automatically on the server from your real CRM leads, site visits, meetings, and deal closures.
            </p>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setIsDrillModalOpen(true)}
            className="text-brand-primary self-start sm:self-auto"
          >
            Inspect Activity Records →
          </Button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="p-4 rounded-xl border border-blue-100 bg-blue-50/40">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-content-secondary">Fresh Leads</span>
              <Users className="w-4 h-4 text-blue-600" />
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-content-primary mt-2" data-testid="auto-fresh-leads">
              {report.metricsUnavailable ? '--' : report.freshLeads}
            </div>
            <p className="text-[11px] text-content-muted mt-1">Created via Data Calling</p>
          </div>

          <div className="p-4 rounded-xl border border-amber-100 bg-amber-50/40">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-content-secondary">Site Visits Done</span>
              <MapPin className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-content-primary mt-2" data-testid="auto-site-visits">
              {report.metricsUnavailable ? '--' : report.siteVisitsDone}
            </div>
            <p className="text-[11px] text-content-muted mt-1">Completed visits</p>
          </div>

          <div className="p-4 rounded-xl border border-purple-100 bg-purple-50/40">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-content-secondary">Meetings Done</span>
              <Briefcase className="w-4 h-4 text-purple-600" />
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-content-primary mt-2" data-testid="auto-meetings-done">
              {report.metricsUnavailable ? '--' : report.meetingsDone}
            </div>
            <p className="text-[11px] text-content-muted mt-1">Completed meetings</p>
          </div>

          <div className="p-4 rounded-xl border border-emerald-100 bg-emerald-50/40">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-content-secondary">Closures Done</span>
              <Award className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-content-primary mt-2" data-testid="auto-closures-done">
              {report.metricsUnavailable ? '--' : report.closuresDone}
            </div>
            <p className="text-[11px] text-content-muted mt-1">Confirmed deal closures</p>
          </div>
        </div>
      </Card>

      {/* Manual Call Input & Remarks Form */}
      <Card className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-edge">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-content-primary">
              Daily Call & Work Summary
            </h3>
            <p className="text-xs text-content-muted">
              {isEditable
                ? 'You can save a draft anytime and submit or update your report until 11:59 PM IST.'
                : 'Historical reports are locked after midnight IST and cannot be modified.'}
            </p>
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-100 text-xs font-semibold text-brand-primary self-start sm:self-auto">
            Connection Rate: <span data-testid="calculated-connection-rate">{liveConnectionRate}%</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Date Field */}
          <div className="space-y-1.5">
            <label
              htmlFor="dwr-date"
              className="block text-xs font-semibold text-content-secondary"
            >
              Report Date (IST)
            </label>
            <input
              id="dwr-date"
              type="date"
              value={activeDate}
              max={todayIst}
              readOnly
              disabled
              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-edge bg-surface-subtle text-sm text-content-secondary cursor-not-allowed"
            />
          </div>

          {/* Total Calls Done */}
          <div className="space-y-1.5">
            <label
              htmlFor="dwr-total-calls"
              className="block text-xs font-semibold text-content-secondary"
            >
              Total Calls Done <span className="text-red-600">*</span>
            </label>
            <div className="relative">
              <PhoneCall className="w-4 h-4 text-content-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="dwr-total-calls"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                placeholder="e.g. 45"
                value={totalCallsInput}
                disabled={!isEditable || busy}
                onChange={(e) => {
                  setTotalCallsInput(e.target.value);
                  setValidationError(null);
                }}
                className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-lg border border-edge bg-white text-sm text-content-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/30 disabled:bg-surface-subtle disabled:text-content-muted"
              />
            </div>
          </div>

          {/* Calls Connected */}
          <div className="space-y-1.5">
            <label
              htmlFor="dwr-calls-connected"
              className="block text-xs font-semibold text-content-secondary"
            >
              Calls Connected <span className="text-red-600">*</span>
            </label>
            <div className="relative">
              <PhoneCall className="w-4 h-4 text-emerald-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="dwr-calls-connected"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                placeholder="e.g. 20"
                value={callsConnectedInput}
                disabled={!isEditable || busy}
                onChange={(e) => {
                  setCallsConnectedInput(e.target.value);
                  setValidationError(null);
                }}
                className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-lg border border-edge bg-white text-sm text-content-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/30 disabled:bg-surface-subtle disabled:text-content-muted"
              />
            </div>
          </div>
        </div>

        {/* Remarks */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="dwr-remarks"
              className="block text-xs font-semibold text-content-secondary"
            >
              Remarks / Work Summary (Optional)
            </label>
            <span
              className={`text-[11px] font-medium ${
                remarksInput.length > 1000 ? 'text-red-600' : 'text-content-muted'
              }`}
            >
              {remarksInput.length} / 1000
            </span>
          </div>
          <textarea
            id="dwr-remarks"
            rows={4}
            maxLength={1000}
            placeholder="Summarize today's key calls, follow-ups, site visit feedback, or blockers..."
            value={remarksInput}
            disabled={!isEditable || busy}
            onChange={(e) => {
              setRemarksInput(e.target.value);
              setValidationError(null);
            }}
            className="w-full px-3 py-2.5 rounded-lg border border-edge bg-white text-sm text-content-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/30 disabled:bg-surface-subtle disabled:text-content-muted resize-y"
          />
        </div>

        {/* Info Banner */}
        <div className="p-3 rounded-lg bg-slate-50 border border-edge flex items-start gap-2 text-xs text-content-muted">
          <Info className="w-4 h-4 text-brand-primary shrink-0 mt-0.5" />
          <span>
            Automatic CRM counts update throughout the day even after you submit. At midnight IST, today&apos;s report is finalized and locked.
          </span>
        </div>

        {/* Action Buttons */}
        {isEditable && (
          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5 pt-2">
            {!isSubmitted && (
              <Button
                type="button"
                variant="outline"
                icon={<Save className="w-4 h-4" />}
                isLoading={isSavingDraft}
                disabled={busy}
                onClick={() => void handleSaveDraft()}
                className="min-h-[42px] w-full sm:w-auto"
                data-testid="save-draft-btn"
              >
                Save Draft
              </Button>
            )}

            <Button
              type="button"
              variant="primary"
              icon={<Send className="w-4 h-4" />}
              isLoading={isSubmitting}
              disabled={busy || report.metricsUnavailable}
              onClick={() => void handleSubmitOrUpdate()}
              className="min-h-[42px] w-full sm:w-auto"
              data-testid={isSubmitted ? 'update-report-btn' : 'submit-report-btn'}
            >
              {isSubmitted ? 'Update Report' : 'Submit Report'}
            </Button>
          </div>
        )}
      </Card>

      {isDrillModalOpen && (
        <EmployeeReportDetailsModal
          employeeId={report.employeeId}
          reportDate={report.reportDate}
          onClose={() => setIsDrillModalOpen(false)}
        />
      )}
    </div>
  );
};
