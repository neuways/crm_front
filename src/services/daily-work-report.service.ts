import { api } from './api.js';
import type { ApiResponse } from '../types/enquiry.types.js';
import type {
  DailyWorkReportView,
  DrilldownMetricKey,
  EmployeeDrilldownResponse,
  EmployeeReportDetailsResponse,
  MyReportHistoryResponse,
  TeamReportsListResponse,
  TeamReportsQuery,
  WriteDailyReportPayload,
} from '../types/daily-work-report.types.js';

function buildQueryString(params: Record<string, unknown>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '' || v === 'ALL') continue;
    qs.set(k, String(v));
  }
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export const dailyWorkReportService = {
  async getMyReport(
    date?: string,
    signal?: AbortSignal,
  ): Promise<ApiResponse<DailyWorkReportView>> {
    const qs = buildQueryString({ date });
    return api.get<DailyWorkReportView>(`/daily-work-reports/me${qs}`, { signal });
  },

  async refreshMyMetrics(date?: string): Promise<ApiResponse<DailyWorkReportView>> {
    return api.post<DailyWorkReportView, { date?: string }>(
      '/daily-work-reports/me/refresh',
      date ? { date } : {},
    );
  },

  async saveDraft(
    payload: WriteDailyReportPayload,
  ): Promise<ApiResponse<DailyWorkReportView>> {
    return api.post<DailyWorkReportView, WriteDailyReportPayload>(
      '/daily-work-reports/me/draft',
      payload,
    );
  },

  async submitReport(
    payload: WriteDailyReportPayload,
  ): Promise<ApiResponse<DailyWorkReportView> & { isFirstSubmission?: boolean }> {
    return api.post<DailyWorkReportView, WriteDailyReportPayload>(
      '/daily-work-reports/me/submit',
      payload,
    ) as Promise<ApiResponse<DailyWorkReportView> & { isFirstSubmission?: boolean }>;
  },

  async updateReport(
    payload: WriteDailyReportPayload,
  ): Promise<ApiResponse<DailyWorkReportView>> {
    return api.patch<DailyWorkReportView, WriteDailyReportPayload>(
      '/daily-work-reports/me/update',
      payload,
    );
  },

  async getMyHistory(
    params: {
      preset?: string;
      startDate?: string;
      endDate?: string;
      page?: number;
      limit?: number;
    } = {},
    signal?: AbortSignal,
  ): Promise<ApiResponse<MyReportHistoryResponse>> {
    const qs = buildQueryString(params);
    return api.get<MyReportHistoryResponse>(`/daily-work-reports/me/history${qs}`, {
      signal,
    });
  },

  async getTeamReports(
    params: TeamReportsQuery = {},
    signal?: AbortSignal,
  ): Promise<ApiResponse<TeamReportsListResponse>> {
    const qs = buildQueryString(params as Record<string, unknown>);
    return api.get<TeamReportsListResponse>(`/daily-work-reports/team${qs}`, {
      signal,
    });
  },

  async getEmployeeDetails(
    employeeId: string,
    date?: string,
    signal?: AbortSignal,
  ): Promise<ApiResponse<EmployeeReportDetailsResponse>> {
    const qs = buildQueryString({ date });
    return api.get<EmployeeReportDetailsResponse>(
      `/daily-work-reports/employees/${encodeURIComponent(employeeId)}${qs}`,
      { signal },
    );
  },

  async getEmployeeDrilldown(
    employeeId: string,
    params: {
      date?: string;
      metric: DrilldownMetricKey;
      page?: number;
      limit?: number;
    },
    signal?: AbortSignal,
  ): Promise<ApiResponse<EmployeeDrilldownResponse>> {
    const qs = buildQueryString(params as Record<string, unknown>);
    return api.get<EmployeeDrilldownResponse>(
      `/daily-work-reports/employees/${encodeURIComponent(employeeId)}/drilldown${qs}`,
      { signal },
    );
  },

  async exportTeamExcel(params: TeamReportsQuery = {}): Promise<void> {
    const qs = buildQueryString(params as Record<string, unknown>);
    const response = await api.authorizedFetch(`/daily-work-reports/team/export${qs}`);
    if (!response.ok) {
      let msg = 'Failed to export Daily Work Reports.';
      try {
        const errBody = await response.json();
        if (errBody?.message) msg = errBody.message;
      } catch {
        // ignore JSON parse failure
      }
      throw new Error(msg);
    }

    const blob = await response.blob();
    const disposition = response.headers.get('Content-Disposition') || '';
    const filenameMatch = /filename="?([^";]+)"?/i.exec(disposition);
    const filename = filenameMatch?.[1] || `daily-work-reports-${new Date().toISOString().slice(0, 10)}.xlsx`;

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  },
};
