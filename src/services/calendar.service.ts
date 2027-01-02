import { api } from './api.js';
import {
  CalendarBundleResponse,
  CalendarCompletedResponse,
  CalendarEmployeesResponse,
  CalendarLeadsResponse,
  CalendarQueryParams,
  CalendarScheduleResponse,
  CalendarStagesResponse,
  CalendarSummaryResponse,
} from '../types/calendar.types.js';

function buildQueryString(params: CalendarQueryParams): string {
  const sp = new URLSearchParams();
  sp.set('scope', params.scope);
  if (params.stageMode) sp.set('stageMode', params.stageMode);
  if (params.startDate) sp.set('startDate', params.startDate);
  if (params.endDate) sp.set('endDate', params.endDate);
  if (params.selectedDate) sp.set('selectedDate', params.selectedDate);
  if (params.managerId) sp.set('managerId', params.managerId);
  if (params.teamLeaderId) sp.set('teamLeaderId', params.teamLeaderId);
  if (params.employeeId) sp.set('employeeId', params.employeeId);
  if (params.currentStage && params.currentStage !== 'ALL') {
    sp.set('currentStage', params.currentStage);
  }
  if (params.rejectionReason && params.rejectionReason !== 'ALL') {
    sp.set('rejectionReason', params.rejectionReason);
  }
  if (params.status && params.status !== 'ALL_RECORDS') {
    sp.set('status', params.status);
  }
  if (params.search && params.search.trim()) {
    sp.set('search', params.search.trim());
  }
  if (params.page) sp.set('page', String(params.page));
  if (params.limit) sp.set('limit', String(params.limit));
  if (params.tab) sp.set('tab', params.tab);
  return sp.toString();
}

export const calendarService = {
  async getSummary(params: CalendarQueryParams, signal?: AbortSignal) {
    const qs = buildQueryString(params);
    return api.get<CalendarSummaryResponse>(`/calendar/summary?${qs}`, { signal });
  },

  async getBundle<T = any>(params: CalendarQueryParams, signal?: AbortSignal) {
    const qs = buildQueryString(params);
    return api.get<CalendarBundleResponse<T>>(`/calendar/bundle?${qs}`, { signal });
  },

  async getSchedule(params: CalendarQueryParams, signal?: AbortSignal) {
    const qs = buildQueryString(params);
    return api.get<CalendarScheduleResponse>(`/calendar/schedule?${qs}`, { signal });
  },

  async getEmployees(params: CalendarQueryParams, signal?: AbortSignal) {
    const qs = buildQueryString(params);
    return api.get<CalendarEmployeesResponse>(`/calendar/employees?${qs}`, { signal });
  },

  async getLeads(params: CalendarQueryParams, signal?: AbortSignal) {
    const qs = buildQueryString(params);
    return api.get<CalendarLeadsResponse>(`/calendar/leads?${qs}`, { signal });
  },

  async getStages(params: CalendarQueryParams, signal?: AbortSignal) {
    const qs = buildQueryString(params);
    return api.get<CalendarStagesResponse>(`/calendar/stages?${qs}`, { signal });
  },

  async getCompleted(params: CalendarQueryParams, signal?: AbortSignal) {
    const qs = buildQueryString(params);
    return api.get<CalendarCompletedResponse>(`/calendar/completed?${qs}`, { signal });
  },

  async exportExcel(
    params: CalendarQueryParams,
  ): Promise<{ exportedCount: number; filename: string }> {
    const qs = buildQueryString(params);
    const response = await api.authorizedFetch(`/calendar/export?${qs}`);

    if (!response.ok) {
      let msg = 'Failed to export calendar Excel report. Please try again.';
      try {
        const errBody = await response.json();
        if (errBody?.message) msg = errBody.message;
      } catch {
        if (response.status === 403) msg = 'You are not authorized to export this calendar scope.';
        else if (response.status === 401) msg = 'Your session has expired. Please sign in again.';
      }
      throw new Error(msg);
    }

    const blob = await response.blob();
    if (!blob || blob.size === 0) {
      throw new Error('Received an empty Excel file from the server.');
    }

    const headerCount = Number(response.headers.get('X-Export-Count'));
    const exportedCount = Number.isFinite(headerCount) && headerCount >= 0 ? headerCount : 0;
    const disposition = response.headers.get('Content-Disposition') || '';
    const filenameMatch = /filename="?([^";]+)"?/i.exec(disposition);
    const headerFilename = response.headers.get('X-Export-Filename') || '';
    const filename =
      (filenameMatch?.[1] || headerFilename || '').trim() ||
      `Neuways_Calendar_${params.scope}.xlsx`;

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);

    return { exportedCount, filename };
  },
};
