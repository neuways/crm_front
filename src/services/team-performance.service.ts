import { api } from './api.js';
import type {
  EmployeeDetailsResponse,
  EmployeeDrilldownResponse,
  EmployeeHistoryResponse,
  PerformancePeriodPreset,
  PerformanceViewMode,
  TeamPerformanceListResponse,
} from '../types/team-performance.types.js';

function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      sp.set(k, String(v));
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export const teamPerformanceService = {
  async listEmployees(params: {
    period?: PerformancePeriodPreset;
    startDate?: string;
    endDate?: string;
    role?: string;
    employeeId?: string;
    search?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
    page?: number;
    limit?: number;
  }) {
    const qs = buildQuery(params);
    return api.get<TeamPerformanceListResponse>(`/team-performance/employees${qs}`);
  },

  async getEmployeeDetails(
    employeeId: string,
    params: {
      period?: PerformancePeriodPreset;
      startDate?: string;
      endDate?: string;
      viewMode?: PerformanceViewMode;
    }
  ) {
    const qs = buildQuery(params);
    return api.get<EmployeeDetailsResponse>(
      `/team-performance/employees/${encodeURIComponent(employeeId)}${qs}`
    );
  },

  async getEmployeeDrilldown(
    employeeId: string,
    params: {
      period?: PerformancePeriodPreset;
      startDate?: string;
      endDate?: string;
      viewMode?: PerformanceViewMode;
      metricType: string;
      filterValue?: string | null;
      search?: string;
      stage?: string;
      page?: number;
      limit?: number;
    }
  ) {
    const qs = buildQuery(params);
    return api.get<EmployeeDrilldownResponse>(
      `/team-performance/employees/${encodeURIComponent(employeeId)}/drilldown${qs}`
    );
  },

  async getEmployeeHistory(
    employeeId: string,
    params: {
      period?: PerformancePeriodPreset;
      startDate?: string;
      endDate?: string;
      viewMode?: PerformanceViewMode;
      type?: 'ALL' | 'ASSIGNMENT' | 'ACTIVITY';
      page?: number;
      limit?: number;
    }
  ) {
    const qs = buildQuery(params);
    return api.get<EmployeeHistoryResponse>(
      `/team-performance/employees/${encodeURIComponent(employeeId)}/history${qs}`
    );
  },
};
