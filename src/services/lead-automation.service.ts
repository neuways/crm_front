import { api } from "./api.js";
import type { ApiResponse } from "../types/enquiry.types.js";
import type {
  AutomationLeadType,
  AutomationProspectRecord,
  AutomationRunRecord,
  AutomationVerificationStatus,
  BacklogAutoImportProgress,
  CallingPoolCountResponse,
  CallingPoolListResponse,
  CallingPoolPrintResponse,
  LeadAutomationConfig,
  LeadAutomationProviderStatus,
  LeadAutomationSearchEngineKey,
  LeadAutomationSummary,
  LeadAutomationTransparency,
  LiveAutomationStatusSnapshot,
  PaginatedResponse,
  ProspectSortMode,
  ToggleAutoImportResult,
} from "../types/lead-automation.types.js";

function toQuery(params: Record<string, unknown>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "" || v === "ALL") continue;
    qs.set(k, String(v));
  }
  const s = qs.toString();
  return s ? `?${s}` : "";
}

export const leadAutomationService = {
  getSummary(): Promise<ApiResponse<LeadAutomationSummary>> {
    return api.get<LeadAutomationSummary>("/lead-automation/summary");
  },

  getTransparency(): Promise<ApiResponse<LeadAutomationTransparency>> {
    return api.get<LeadAutomationTransparency>("/lead-automation/transparency");
  },

  fetchMultiLocations(payload: {
    locations: string[];
    discoveryCategory?: AutomationLeadType;
    searchEngine?: LeadAutomationSearchEngineKey;
    keyword?: string;
    confirmed: true;
    dryRun?: boolean;
  }): Promise<ApiResponse<{ results: Array<{ location: string; status: string; executed: boolean }> }>> {
    return api.post("/lead-automation/fetch-multi", payload);
  },

  getLiveStatus(): Promise<ApiResponse<LiveAutomationStatusSnapshot>> {
    return api.get<LiveAutomationStatusSnapshot>("/lead-automation/live-status");
  },

  getProviderStatus(refresh = false): Promise<ApiResponse<LeadAutomationProviderStatus>> {
    return api.get<LeadAutomationProviderStatus>(
      `/lead-automation/provider-status${refresh ? "?refresh=true" : ""}`,
    );
  },

  testConnection(): Promise<ApiResponse<LeadAutomationProviderStatus>> {
    return api.post<LeadAutomationProviderStatus, Record<string, never>>(
      "/lead-automation/test-connection",
      {},
    );
  },

  getConfig(): Promise<ApiResponse<LeadAutomationConfig>> {
    return api.get<LeadAutomationConfig>("/lead-automation/config");
  },

  updateConfig(
    payload: Partial<LeadAutomationConfig>,
  ): Promise<ApiResponse<LeadAutomationConfig>> {
    return api.patch<LeadAutomationConfig, Partial<LeadAutomationConfig>>(
      "/lead-automation/config",
      payload,
    );
  },

  toggleAutoImport(enabled: boolean): Promise<ApiResponse<ToggleAutoImportResult>> {
    return api.post<ToggleAutoImportResult, { enabled: boolean }>(
      "/lead-automation/auto-import",
      { enabled },
    );
  },

  getAutoImportStatus(): Promise<
    ApiResponse<{
      autoImportEnabled: boolean;
      backlogImport: BacklogAutoImportProgress;
      summary: LeadAutomationSummary;
    }>
  > {
    return api.get("/lead-automation/auto-import/status");
  },

  previewLeads(payload?: {
    searchEngine?: LeadAutomationSearchEngineKey;
    discoveryCategory?: AutomationLeadType;
    keyword?: string;
    location?: string;
  }): Promise<ApiResponse<Record<string, unknown>>> {
    return api.post<Record<string, unknown>, typeof payload>(
      "/lead-automation/preview",
      payload || {},
    );
  },

  fetchNow(payload?: {
    searchEngine?: LeadAutomationSearchEngineKey;
    discoveryCategory?: AutomationLeadType;
    keyword?: string;
    location?: string;
    dryRun?: boolean;
    autoImport?: boolean;
  }): Promise<ApiResponse<Record<string, unknown>>> {
    return api.post<Record<string, unknown>, typeof payload>(
      "/lead-automation/fetch-now",
      payload || {},
    );
  },

  importSelected(prospectIds: string[]): Promise<ApiResponse<{
    attempted: number;
    imported: number;
    duplicates: number;
    dncBlocked: number;
    reviewRequired: number;
    failed: number;
    skipped: number;
  }>> {
    return api.post("/lead-automation/import-selected", { prospectIds });
  },

  startAutomation(): Promise<
    ApiResponse<{ config: LeadAutomationConfig; liveStatus: LiveAutomationStatusSnapshot }>
  > {
    return api.post("/lead-automation/start", {});
  },

  pauseAutomation(): Promise<
    ApiResponse<{ config: LeadAutomationConfig; liveStatus: LiveAutomationStatusSnapshot }>
  > {
    return api.post("/lead-automation/pause", {});
  },

  resumeAutomation(): Promise<
    ApiResponse<{ config: LeadAutomationConfig; liveStatus: LiveAutomationStatusSnapshot }>
  > {
    return api.post("/lead-automation/resume", {});
  },

  verifyProspect(
    id: string,
    payload: { verificationStatus: AutomationVerificationStatus; reason?: string },
  ): Promise<ApiResponse<AutomationProspectRecord>> {
    return api.patch(`/lead-automation/prospects/${id}/verification`, payload);
  },

  getProspectById(id: string): Promise<ApiResponse<AutomationProspectRecord>> {
    return api.get<AutomationProspectRecord>(`/lead-automation/prospects/${id}`);
  },

  listProspects(params: {
    search?: string;
    status?: string;
    leadType?: string;
    verificationStatus?: string;
    propertyType?: string;
    requirementType?: string;
    hasWebsite?: boolean;
    hasExpansionEvidence?: boolean;
    location?: string;
    category?: string;
    provider?: string;
    searchEngine?: string;
    dateFrom?: string;
    dateTo?: string;
    sortMode?: ProspectSortMode;
    mixSeed?: string;
    snapshotAt?: string;
    preferredPerCategory?: number;
    maxPerCategory?: number;
    page?: number;
    limit?: number;
  }): Promise<ApiResponse<PaginatedResponse<AutomationProspectRecord>>> {
    return api.get<PaginatedResponse<AutomationProspectRecord>>(
      `/lead-automation/prospects${toQuery(params)}`,
    );
  },

  listRuns(params: {
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<ApiResponse<PaginatedResponse<AutomationRunRecord>>> {
    return api.get<PaginatedResponse<AutomationRunRecord>>(
      `/lead-automation/runs${toQuery(params)}`,
    );
  },

  listCallingPool(params: {
    search?: string;
    category?: string;
    location?: string;
    provider?: string;
    searchEngine?: string;
    verificationStatus?: string;
    conversionStatus?: "UNCONVERTED" | "CONVERTED" | "ALL";
    dateFrom?: string;
    dateTo?: string;
    poolDateFrom?: string;
    poolDateTo?: string;
    sortMode?: ProspectSortMode;
    page?: number;
    limit?: number;
  }): Promise<ApiResponse<CallingPoolListResponse>> {
    return api.get<CallingPoolListResponse>(
      `/lead-automation/pool${toQuery(params)}`,
    );
  },

  getCallingPoolCount(): Promise<ApiResponse<CallingPoolCountResponse>> {
    return api.get<CallingPoolCountResponse>("/lead-automation/pool/count");
  },

  async exportCallingPoolExcel(payload: {
    scope: "all" | "filtered" | "selected";
    selectedIds?: string[];
    filters?: {
      search?: string;
      category?: string;
      location?: string;
      provider?: string;
      searchEngine?: string;
      verificationStatus?: string;
      dateFrom?: string;
      dateTo?: string;
      poolDateFrom?: string;
      poolDateTo?: string;
    };
  }): Promise<{ exportedCount: number; filename: string; empty: boolean }> {
    const response = await api.authorizedFetch("/lead-automation/pool/export", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      let message = "Failed to export automation contacts.";
      try {
        const errJson = (await response.json()) as { message?: string };
        if (errJson?.message) message = errJson.message;
      } catch {
        // Ignore parse error
      }
      throw new Error(message);
    }
    const exportedCount = Number(response.headers.get("X-Export-Count") || "0");
    const filename =
      response.headers.get("X-Export-Filename") ||
      `neuways-automation-contacts-${payload.scope}.xlsx`;
    if (exportedCount === 0) {
      return { exportedCount: 0, filename, empty: true };
    }
    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
    return { exportedCount, filename, empty: false };
  },

  getCallingPoolPrintData(payload: {
    scope: "filtered" | "selected";
    selectedIds?: string[];
    filters?: {
      search?: string;
      category?: string;
      location?: string;
      provider?: string;
      searchEngine?: string;
      verificationStatus?: string;
      dateFrom?: string;
      dateTo?: string;
      poolDateFrom?: string;
      poolDateTo?: string;
    };
  }): Promise<ApiResponse<CallingPoolPrintResponse>> {
    return api.post<CallingPoolPrintResponse, typeof payload>(
      "/lead-automation/pool/print",
      payload,
    );
  },
};
