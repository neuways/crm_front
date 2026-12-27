import React, { useMemo, useState } from "react";
import {
  Bot,
  Search,
  Globe,
  MapPin,
  Calendar,
  Eye,
  PhoneCall,
  Phone,
  ArrowRight,
  UserCheck,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Inbox,
  AlertTriangle,
  ExternalLink,
  Copy,
  Check,
  Download,
  Printer,
} from "lucide-react";
import {
  IEnquiry,
  formatAutomationProviderLabel,
  resolveAutomationLocationDisplay,
} from "../../../types/enquiry.types.js";
import { Button } from "../../../components/ui/Button.js";
import { AutomationBusinessDetailsModal } from "./AutomationBusinessDetailsModal.js";

function formatIstDateTimeLines(value?: string | null): { date: string; time: string } | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const date = d.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const time =
    d
      .toLocaleTimeString("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      })
      .toUpperCase() + " IST";
  return { date, time };
}

function isSafeHttpUrl(url?: string | null): boolean {
  return Boolean(url && /^https?:\/\//i.test(url.trim()));
}

function toDialHref(rawPhone?: string | null): string | null {
  if (!rawPhone) return null;
  const cleaned = rawPhone.replace(/[^\d+]/g, "");
  return cleaned.length >= 6 ? `tel:${cleaned}` : null;
}

export interface AutomationFilterState {
  search: string;
  category: string;
  location: string;
  provider: string;
  searchEngine: string;
  verificationStatus: string;
  callingStatus?: "UNCONVERTED" | "CONVERTED" | "ALL";
  fetchedDateFrom: string;
  fetchedDateTo: string;
  importedDateFrom: string;
  importedDateTo: string;
}

export interface AutomationUnassignedLeadTableProps {
  leads: IEnquiry[];
  isLoading: boolean;
  error: string | null;
  isAdmin: boolean;
  /** True when reading from the separated AutomationProspect calling pool (no CRM assign actions). */
  isPoolMode?: boolean;
  isExporting?: boolean;
  isPrinting?: boolean;
  onExportExcel?: (scope: "all" | "filtered" | "selected") => void;
  onPrint?: (scope: "filtered" | "selected") => void;
  onRetry: () => void;
  onOpenLeadDetails: (lead: IEnquiry) => void;
  onAssignClick: (lead: IEnquiry) => void;
  onBulkAssignClick: (selectedLeads: IEnquiry[]) => void;
  onFollowUpClick?: (lead: IEnquiry) => void;
  onLogCallClick?: (lead: IEnquiry) => void;
  selectedIds?: Set<string>;
  onSelectedIdsChange?: (next: Set<string>) => void;
  filters: AutomationFilterState;
  onFiltersChange: (next: AutomationFilterState) => void;
  onResetFilters: () => void;
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  pageSizeOptions?: number[];
  onPageChange: (page: number) => void;
  onPageSizeChange: (limit: number) => void;
}

export const AutomationUnassignedLeadTable: React.FC<
  AutomationUnassignedLeadTableProps
> = ({
  leads,
  isLoading,
  error,
  isAdmin,
  isPoolMode = false,
  isExporting = false,
  isPrinting = false,
  onExportExcel,
  onPrint,
  onRetry,
  onOpenLeadDetails,
  onAssignClick,
  onBulkAssignClick,
  onFollowUpClick,
  onLogCallClick,
  selectedIds,
  onSelectedIdsChange,
  filters,
  onFiltersChange,
  onResetFilters,
  page,
  limit,
  total,
  totalPages,
  pageSizeOptions = [10, 25, 50],
  onPageChange,
  onPageSizeChange,
}) => {
  const [localSelectedIds, setLocalSelectedIds] = useState<Set<string>>(new Set());
  const [detailLead, setDetailLead] = useState<IEnquiry | null>(null);
  const [copiedLeadId, setCopiedLeadId] = useState<string | null>(null);
  const [copyErrorLeadId, setCopyErrorLeadId] = useState<string | null>(null);

  const selectedLeadIds = selectedIds ?? localSelectedIds;
  const setSelectedLeadIds = (next: Set<string>) => {
    if (onSelectedIdsChange) onSelectedIdsChange(next);
    else setLocalSelectedIds(next);
  };

  const hasActiveFilters = useMemo(
    () =>
      Boolean(
        filters.search.trim() ||
          filters.category.trim() ||
          filters.location.trim() ||
          filters.provider !== "ALL" ||
          filters.searchEngine !== "ALL" ||
          filters.verificationStatus !== "ALL" ||
          (isPoolMode && filters.callingStatus && filters.callingStatus !== "UNCONVERTED") ||
          filters.fetchedDateFrom ||
          filters.fetchedDateTo ||
          filters.importedDateFrom ||
          filters.importedDateTo,
      ),
    [filters],
  );

  const selectedLeadObjects = useMemo(
    () => leads.filter((l) => selectedLeadIds.has(l.id || (l as any)._id)),
    [leads, selectedLeadIds],
  );

  const handleCopyPhone = async (e: React.MouseEvent, leadId: string, phone: string) => {
    e.stopPropagation();
    setCopyErrorLeadId(null);
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(phone);
      } else {
        const ta = document.createElement("textarea");
        ta.value = phone;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
      setCopiedLeadId(leadId);
      setTimeout(() => {
        setCopiedLeadId((prev) => (prev === leadId ? null : prev));
      }, 1800);
    } catch {
      setCopyErrorLeadId(leadId);
      setTimeout(() => {
        setCopyErrorLeadId((prev) => (prev === leadId ? null : prev));
      }, 2000);
    }
  };

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = new Set(selectedLeadIds);
    if (e.target.checked) {
      for (const l of leads) {
        const id = l.id || (l as any)._id;
        if (id) next.add(id);
      }
    } else {
      for (const l of leads) {
        const id = l.id || (l as any)._id;
        if (id) next.delete(id);
      }
    }
    setSelectedLeadIds(next);
  };

  const handleToggleSelect = (id: string) => {
    const next = new Set(selectedLeadIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedLeadIds(next);
  };

  const updateFilter = (patch: Partial<AutomationFilterState>) => {
    onFiltersChange({ ...filters, ...patch });
  };

  const renderBusinessNameLink = (lead: IEnquiry, displayName: string, className = "") => {
    const crmId = (lead.id || (lead as any)._id || "").toString().trim();
    if (!crmId) {
      return <span className={`font-bold text-content-primary ${className}`}>{displayName}</span>;
    }
    return (
      <button
        type="button"
        data-testid={`automation-business-name-link-${crmId}`}
        onClick={(e) => {
          e.stopPropagation();
          if (isPoolMode) {
            setDetailLead(lead);
          } else {
            onOpenLeadDetails(lead);
          }
        }}
        className={`font-bold text-brand-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary rounded text-left cursor-pointer ${className}`}
        title={
          isPoolMode
            ? "View business contact details"
            : "Open CRM Lead Details & Follow-up Workflow"
        }
      >
        {displayName}
      </button>
    );
  };

  const renderMobileCell = (lead: IEnquiry, leadId: string) => {
    const displayPhone = lead.mobile || lead.normalizedMobile || "";
    if (!displayPhone) {
      return <span className="text-content-muted italic">Not Available</span>;
    }
    const dialHref = toDialHref(displayPhone);
    const isCopied = copiedLeadId === leadId;
    const isCopyErr = copyErrorLeadId === leadId;

    return (
      <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
        {dialHref ? (
          <a
            href={dialHref}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 font-mono text-xs font-medium text-content-primary hover:text-brand-primary whitespace-nowrap"
            title={`Call ${displayPhone}`}
          >
            <Phone className="w-3 h-3 text-content-muted shrink-0 md:hidden" />
            <span>{displayPhone}</span>
          </a>
        ) : (
          <span className="font-mono text-xs font-medium text-content-primary whitespace-nowrap">
            {displayPhone}
          </span>
        )}
        <button
          type="button"
          data-testid={`copy-mobile-btn-${leadId}`}
          onClick={(e) => void handleCopyPhone(e, leadId, displayPhone)}
          className="inline-flex items-center justify-center p-1 rounded-md border border-edge bg-white hover:bg-surface-subtle text-content-muted hover:text-brand-primary cursor-pointer shrink-0"
          title={isCopied ? "Copied!" : isCopyErr ? "Copy failed" : "Copy mobile number"}
          aria-label={`Copy mobile number ${displayPhone}`}
        >
          {isCopied ? (
            <Check className="w-3 h-3 text-emerald-600" />
          ) : (
            <Copy className="w-3 h-3" />
          )}
        </button>
        {isCopied && (
          <span className="text-[10px] font-semibold text-emerald-600">Copied</span>
        )}
        {isCopyErr && (
          <span className="text-[10px] font-semibold text-rose-600">Failed</span>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4" data-testid="automation-unassigned-table-section">
      {/* Dedicated Automation Filters Bar */}
      <div className="bg-surface-card border border-edge rounded-2xl p-4 shadow-xs space-y-3 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-content-muted" />
            <input
              type="text"
              data-testid="automation-filter-search"
              placeholder="Business name or mobile..."
              value={filters.search}
              onChange={(e) => updateFilter({ search: e.target.value })}
              className="min-h-[38px] w-full pl-8 pr-3 py-1.5 bg-surface-subtle border border-edge rounded-xl focus:outline-none focus:border-brand-primary text-content-primary"
            />
          </div>
          <input
            type="text"
            placeholder="Business category..."
            value={filters.category}
            onChange={(e) => updateFilter({ category: e.target.value })}
            className="min-h-[38px] w-full px-3 py-1.5 bg-surface-subtle border border-edge rounded-xl focus:outline-none focus:border-brand-primary text-content-primary"
          />
          <input
            type="text"
            placeholder="City / locality..."
            value={filters.location}
            onChange={(e) => updateFilter({ location: e.target.value })}
            className="min-h-[38px] w-full px-3 py-1.5 bg-surface-subtle border border-edge rounded-xl focus:outline-none focus:border-brand-primary text-content-primary"
          />
          <select
            aria-label="Filter by API Provider"
            value={filters.provider}
            onChange={(e) => updateFilter({ provider: e.target.value })}
            className="min-h-[38px] w-full px-3 py-1.5 bg-surface-subtle border border-edge rounded-xl focus:outline-none focus:border-brand-primary text-content-primary"
          >
            <option value="ALL">All Providers</option>
            <option value="serpapi">SerpApi</option>
            <option value="outscraper">Outscraper</option>
            <option value="apify">Apify</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter by Search Platform"
            value={filters.searchEngine}
            onChange={(e) => updateFilter({ searchEngine: e.target.value })}
            className="min-h-[36px] px-3 py-1 bg-surface-subtle border border-edge rounded-xl text-content-primary focus:outline-none focus:border-brand-primary"
          >
            <option value="ALL">All Platforms</option>
            <option value="Google Maps">Google Maps</option>
            <option value="Google Search">Google Search</option>
          </select>

          <select
            aria-label="Filter by Verification Status"
            value={filters.verificationStatus}
            onChange={(e) => updateFilter({ verificationStatus: e.target.value })}
            className="min-h-[36px] px-3 py-1 bg-surface-subtle border border-edge rounded-xl text-content-primary focus:outline-none focus:border-brand-primary"
          >
            <option value="ALL">All Verification</option>
            <option value="UNVERIFIED">Unverified</option>
            <option value="REVIEW_REQUIRED">Review Required</option>
            <option value="ADMIN_VERIFIED">Admin Verified</option>
          </select>

          {isPoolMode && (
            <select
              aria-label="Filter by Calling Pool Status"
              data-testid="automation-filter-calling-status"
              value={filters.callingStatus || "UNCONVERTED"}
              onChange={(e) =>
                updateFilter({
                  callingStatus: e.target.value as "UNCONVERTED" | "CONVERTED" | "ALL",
                })
              }
              className="min-h-[36px] px-3 py-1 bg-surface-subtle border border-edge rounded-xl text-content-primary focus:outline-none focus:border-brand-primary"
            >
              <option value="UNCONVERTED">Available for Calling</option>
              <option value="CONVERTED">Converted to CRM</option>
              <option value="ALL">All Pool Contacts</option>
            </select>
          )}

          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-medium text-content-muted">Fetched:</span>
            <input
              type="date"
              aria-label="Fetched from date"
              value={filters.fetchedDateFrom}
              onChange={(e) => updateFilter({ fetchedDateFrom: e.target.value })}
              className="min-h-[36px] px-2 py-1 bg-surface-subtle border border-edge rounded-xl text-content-primary"
            />
            <input
              type="date"
              aria-label="Fetched to date"
              value={filters.fetchedDateTo}
              onChange={(e) => updateFilter({ fetchedDateTo: e.target.value })}
              className="min-h-[36px] px-2 py-1 bg-surface-subtle border border-edge rounded-xl text-content-primary"
            />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-medium text-content-muted">
              {isPoolMode ? "Added to Pool:" : "Imported:"}
            </span>
            <input
              type="date"
              aria-label="Imported from date"
              value={filters.importedDateFrom}
              onChange={(e) => updateFilter({ importedDateFrom: e.target.value })}
              className="min-h-[36px] px-2 py-1 bg-surface-subtle border border-edge rounded-xl text-content-primary"
            />
            <input
              type="date"
              aria-label="Imported to date"
              value={filters.importedDateTo}
              onChange={(e) => updateFilter({ importedDateTo: e.target.value })}
              className="min-h-[36px] px-2 py-1 bg-surface-subtle border border-edge rounded-xl text-content-primary"
            />
          </div>

          <button
            type="button"
            data-testid="automation-reset-filters-btn"
            onClick={onResetFilters}
            disabled={!hasActiveFilters}
            className="ml-auto inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1 rounded-xl border border-edge bg-white text-xs font-semibold text-content-secondary hover:bg-surface-subtle disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Filters</span>
          </button>
        </div>

        {isPoolMode && isAdmin && (onExportExcel || onPrint) && (
          <div className="pt-2 border-t border-edge flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-content-muted">
              Offline calling distribution — exporting or printing never creates CRM enquiries.
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {onExportExcel && (
                <>
                  <button
                    type="button"
                    data-testid="pool-export-all-btn"
                    disabled={isExporting || isPrinting}
                    onClick={() => onExportExcel("all")}
                    className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{isExporting ? "Exporting..." : "Export All Eligible"}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="pool-export-filtered-btn"
                    disabled={isExporting || isPrinting}
                    onClick={() => onExportExcel("filtered")}
                    className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-xl border border-emerald-200 bg-white hover:bg-emerald-50 text-emerald-700 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Filtered</span>
                  </button>
                </>
              )}
              {onPrint && (
                <button
                  type="button"
                  data-testid="pool-print-filtered-btn"
                  disabled={isExporting || isPrinting}
                  onClick={() => onPrint("filtered")}
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{isPrinting ? "Preparing..." : "Print Filtered"}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bulk Action Bar (Pool Export/Print in pool mode, CRM Assign in legacy mode) */}
      {selectedLeadIds.size > 0 && (
        <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs text-indigo-800 font-semibold">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>
              {selectedLeadIds.size} automation contact(s) selected
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedLeadIds(new Set())}
              className="min-h-[36px] px-3 py-1 text-xs text-content-secondary hover:text-content-primary cursor-pointer"
            >
              Clear Selection
            </button>
            {isPoolMode ? (
              <>
                {isAdmin && onExportExcel && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isExporting || isPrinting}
                    onClick={() => onExportExcel("selected")}
                    icon={<Download className="w-3.5 h-3.5" />}
                    className="min-h-[36px]"
                  >
                    Export Selected ({selectedLeadIds.size})
                  </Button>
                )}
                {isAdmin && onPrint && (
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={isExporting || isPrinting}
                    onClick={() => onPrint("selected")}
                    icon={<Printer className="w-3.5 h-3.5" />}
                    className="min-h-[36px]"
                  >
                    Print Selected ({selectedLeadIds.size})
                  </Button>
                )}
              </>
            ) : (
              selectedLeadObjects.length > 0 && (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => onBulkAssignClick(selectedLeadObjects)}
                  icon={<UserCheck className="w-3.5 h-3.5" />}
                  className="min-h-[36px]"
                >
                  Assign Selected on Page ({selectedLeadObjects.length})
                </Button>
              )
            )}
          </div>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <Button size="sm" variant="outline" onClick={onRetry}>
            Retry
          </Button>
        </div>
      )}

      {/* Table Card */}
      <div className="bg-surface-card border border-edge rounded-2xl shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="py-20 text-center text-xs text-content-muted flex flex-col items-center justify-center gap-2">
            <div className="w-7 h-7 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
            <span>Loading automation leads...</span>
          </div>
        ) : leads.length === 0 ? (
          <div className="py-20 text-center text-xs text-content-muted flex flex-col items-center justify-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-indigo-50 text-indigo-500 flex items-center justify-center">
              <Inbox className="w-6 h-6 stroke-[1.5]" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-content-primary">
                No Automation Leads Found
              </h3>
              <p className="text-xs text-content-muted max-w-sm">
                {hasActiveFilters
                  ? "No imported automation leads match your current filters."
                  : "Imported leads from Lead Automation (e.g. SerpApi) will appear here until assigned."}
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="md:hidden p-4 flex flex-col gap-3 bg-surface-subtle/20">
              {leads.map((lead) => {
                const leadId = lead.id || (lead as any)._id || "";
                const isSelected = selectedLeadIds.has(leadId);
                const meta = lead.automationMetadata;
                const displayName = meta?.businessName || lead.name;
                const loc = resolveAutomationLocationDisplay(meta);
                const fetchedParts = formatIstDateTimeLines(meta?.fetchedAt);
                const providerLabel = meta?.provider
                  ? formatAutomationProviderLabel(meta.provider)
                  : lead.source || "Automation";

                return (
                  <div
                    key={leadId}
                    className={`rounded-xl border p-4 shadow-xs space-y-3 ${
                      isSelected
                        ? "bg-indigo-50/50 border-indigo-300"
                        : "bg-surface-card border-edge"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelect(leadId)}
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`Select automation lead ${displayName}`}
                          className="mt-1 h-4 w-4 rounded border-edge text-indigo-600 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          {renderBusinessNameLink(lead, displayName, "text-sm break-words block")}
                          {isSafeHttpUrl(meta?.website) && (
                            <a
                              href={meta!.website}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline mt-0.5"
                            >
                              <Globe className="w-3 h-3" /> Website
                            </a>
                          )}
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold border shrink-0 ${
                          isPoolMode && (lead as any).conversionStatus === "CONVERTED"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : isPoolMode
                              ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                              : "bg-slate-100 text-slate-700 border-slate-200"
                        }`}
                      >
                        {isPoolMode
                          ? (lead as any).conversionStatus === "CONVERTED"
                            ? "Converted"
                            : "Calling Pool"
                          : "Unassigned"}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-2 text-xs pt-2.5 border-t border-edge-subtle">
                      <div>
                        <span className="block text-[10px] font-semibold uppercase text-content-muted">
                          Mobile Number
                        </span>
                        <div className="mt-0.5">{renderMobileCell(lead, leadId)}</div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-xs pt-1">
                      <div>
                        <span className="block text-[10px] font-semibold uppercase text-content-muted">
                          Category
                        </span>
                        <span className="font-medium text-content-primary">
                          {meta?.businessCategory || "Not Available"}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-semibold uppercase text-content-muted">
                          Location
                        </span>
                        <span className="font-medium text-content-primary">
                          {loc.combined || "Not Available"}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-semibold uppercase text-content-muted">
                          Source &amp; Platform
                        </span>
                        <div className="font-semibold text-indigo-700">{providerLabel}</div>
                        <div className="text-[11px] text-content-secondary">
                          {meta?.searchEngine || "Not Available"}
                        </div>
                      </div>
                      <div>
                        <span className="block text-[10px] font-semibold uppercase text-content-muted">
                          Fetched (IST)
                        </span>
                        {fetchedParts ? (
                          <div className="text-[11px] text-content-primary">
                            <div>{fetchedParts.date}</div>
                            <div className="text-content-muted">{fetchedParts.time}</div>
                          </div>
                        ) : (
                          <span className="text-content-muted">Not Available</span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setDetailLead(lead)}
                        className="min-h-[38px] flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-content-primary bg-surface-subtle hover:bg-slate-200/70 border border-edge rounded-xl"
                      >
                        <Eye className="w-3.5 h-3.5" /> View Details
                      </button>
                      {!isPoolMode && onLogCallClick && lead.status !== "CLOSED" && (
                        <button
                          type="button"
                          onClick={() => onLogCallClick(lead)}
                          className="min-h-[38px] flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl"
                        >
                          <PhoneCall className="w-3.5 h-3.5 text-amber-600" /> Log Call
                        </button>
                      )}
                      {!isPoolMode && onFollowUpClick && (
                        <button
                          type="button"
                          onClick={() => onFollowUpClick(lead)}
                          className="min-h-[38px] flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-content-primary bg-surface-subtle border border-edge rounded-xl"
                        >
                          <ArrowRight className="w-3.5 h-3.5 text-brand-primary" /> Follow-up
                        </button>
                      )}
                      {!isPoolMode && (
                        <button
                          type="button"
                          onClick={() => onAssignClick(lead)}
                          className="min-h-[38px] flex-1 inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-semibold text-brand-primary bg-brand-primary/10 border border-brand-primary/30 rounded-xl"
                        >
                          <UserCheck className="w-3.5 h-3.5" /> Assign
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop 9-Column Specialized Automation Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-subtle border-b border-edge text-[11px] font-bold uppercase tracking-wider text-content-secondary">
                  <tr>
                    <th className="py-3.5 px-3 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={
                          leads.length > 0 &&
                          leads.every((l) => selectedLeadIds.has(l.id || (l as any)._id))
                        }
                        onChange={handleSelectAll}
                        aria-label="Select all automation leads on page"
                        className="rounded border-edge text-indigo-600"
                      />
                    </th>
                    <th className="py-3.5 px-3 min-w-[190px]">Business Name</th>
                    <th className="py-3.5 px-3 min-w-[165px] whitespace-nowrap">Mobile Number</th>
                    <th className="py-3.5 px-3 min-w-[130px]">Business Category</th>
                    <th className="py-3.5 px-3 min-w-[130px]">Location</th>
                    <th className="py-3.5 px-3 min-w-[120px]">Source &amp; Platform</th>
                    <th className="py-3.5 px-3 min-w-[130px]">Fetched Date &amp; Time</th>
                    <th className="py-3.5 px-3 whitespace-nowrap">
                      {isPoolMode ? "Pool Status" : "Assignment Status"}
                    </th>
                    <th className="py-3.5 px-3 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-edge">
                  {leads.map((lead) => {
                    const leadId = lead.id || (lead as any)._id;
                    const isSelected = selectedLeadIds.has(leadId);
                    const meta = lead.automationMetadata;
                    const displayName = meta?.businessName || lead.name;
                    const loc = resolveAutomationLocationDisplay(meta);
                    const fetchedParts = formatIstDateTimeLines(meta?.fetchedAt);
                    const providerLabel = meta?.provider
                      ? formatAutomationProviderLabel(meta.provider)
                      : lead.source || "Automation";

                    return (
                      <tr
                        key={leadId}
                        className={`hover:bg-surface-subtle/50 transition-colors ${
                          isSelected ? "bg-indigo-50/40" : ""
                        }`}
                      >
                        {/* 1. Checkbox */}
                        <td className="py-3 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleSelect(leadId)}
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`Select automation lead ${displayName}`}
                            className="rounded border-edge text-indigo-600"
                          />
                        </td>

                        {/* 2. Business Name (Clickable brand-blue link, website below, NO mobile here) */}
                        <td className="py-3 px-3">
                          <div className="flex flex-col items-start gap-0.5">
                            {renderBusinessNameLink(lead, displayName)}
                            {isSafeHttpUrl(meta?.website) && (
                              <a
                                href={meta!.website}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline"
                              >
                                <Globe className="w-3 h-3 shrink-0" />
                                <span className="truncate max-w-[170px]">Website</span>
                                <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                              </a>
                            )}
                          </div>
                        </td>

                        {/* 3. Mobile Number (Separate column with copy + click-to-call) */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          {renderMobileCell(lead, leadId)}
                        </td>

                        {/* 4. Business Category */}
                        <td className="py-3 px-3 text-content-primary font-medium">
                          {meta?.businessCategory || (
                            <span className="text-content-muted italic">Not Available</span>
                          )}
                        </td>

                        {/* 5. Location */}
                        <td className="py-3 px-3 text-content-secondary">
                          {loc.city || loc.locality ? (
                            <div className="flex items-start gap-1">
                              <MapPin className="w-3.5 h-3.5 text-content-muted shrink-0 mt-0.5" />
                              <div>
                                <div className="font-medium text-content-primary">
                                  {loc.city || loc.locality}
                                </div>
                                {loc.locality && loc.city && (
                                  <div className="text-[11px] text-content-muted">
                                    {loc.locality}
                                  </div>
                                )}
                              </div>
                            </div>
                          ) : (
                            <span className="text-content-muted italic">Not Available</span>
                          )}
                        </td>

                        {/* 6. Source & Platform */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1 font-semibold text-indigo-700">
                            <Bot className="w-3 h-3 shrink-0" />
                            <span>{providerLabel}</span>
                          </div>
                          <div className="text-[11px] text-content-secondary mt-0.5">
                            {meta?.searchEngine || "Not Available"}
                          </div>
                        </td>

                        {/* 7. Fetched Date & Time (Actual provider fetchedAt only) */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          {fetchedParts ? (
                            <div className="flex items-start gap-1">
                              <Calendar className="w-3.5 h-3.5 text-content-muted shrink-0 mt-0.5" />
                              <div>
                                <div className="font-medium text-content-primary">
                                  {fetchedParts.date}
                                </div>
                                <div className="text-[11px] text-content-muted">
                                  {fetchedParts.time}
                                </div>
                              </div>
                            </div>
                          ) : (
                            <span className="text-content-muted italic">Not Available</span>
                          )}
                        </td>

                        {/* 8. Assignment / Pool Status */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold border ${
                              isPoolMode && (lead as any).conversionStatus === "CONVERTED"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : isPoolMode
                                  ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                                  : "bg-slate-100 text-slate-700 border-slate-200"
                            }`}
                          >
                            {isPoolMode
                              ? (lead as any).conversionStatus === "CONVERTED"
                                ? "Converted"
                                : "Calling Pool"
                              : "Unassigned"}
                          </span>
                        </td>

                        {/* 9. Actions */}
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDetailLead(lead);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-content-primary bg-white hover:bg-surface-subtle border border-edge rounded-xl cursor-pointer"
                              title="View full business and source details"
                            >
                              <Eye className="w-3 h-3" />
                              <span>View Details</span>
                            </button>
                            {!isPoolMode && onLogCallClick && lead.status !== "CLOSED" && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onLogCallClick(lead);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-xl cursor-pointer"
                                title="Log quick call attempt"
                              >
                                <PhoneCall className="w-3 h-3 text-amber-600" />
                                <span>Log Call</span>
                              </button>
                            )}
                            {!isPoolMode && onFollowUpClick && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onFollowUpClick(lead);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold text-content-primary bg-surface-subtle hover:bg-slate-200/70 border border-edge rounded-xl cursor-pointer"
                                title="Open lead workflow and follow-up details"
                              >
                                <ArrowRight className="w-3 h-3 text-brand-primary" />
                                <span>Follow-up</span>
                              </button>
                            )}
                            {!isPoolMode && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onAssignClick(lead);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-brand-primary bg-brand-primary/10 hover:bg-brand-primary/20 border border-brand-primary/30 rounded-xl cursor-pointer"
                                title="Assign this automation lead to an employee"
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                                <span>Assign</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* Pagination Footer */}
        {leads.length > 0 && (total > 0 || totalPages > 1) && (
          <div className="p-4 border-t border-edge flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-content-muted">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                Showing{" "}
                <strong className="text-content-primary">
                  {total === 0 ? 0 : (page - 1) * limit + 1}
                </strong>{" "}
                to{" "}
                <strong className="text-content-primary">
                  {Math.min(page * limit, total)}
                </strong>{" "}
                of <strong className="text-content-primary">{total}</strong> automation leads
              </div>
              <div className="inline-flex flex-wrap items-center gap-1.5">
                <span>Show:</span>
                {pageSizeOptions.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => onPageSizeChange(opt)}
                    className={`min-h-[32px] min-w-[32px] px-2 py-0.5 rounded border text-[11px] font-semibold cursor-pointer ${
                      limit === opt
                        ? "bg-indigo-600 text-white border-indigo-600"
                        : "bg-surface-subtle text-content-secondary border-edge hover:bg-surface-table-hover"
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
            {totalPages > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1 || isLoading}
                  onClick={() => onPageChange(page - 1)}
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Previous</span>
                </Button>
                <span className="px-2 text-content-primary font-medium">
                  Page {page} of {totalPages}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= totalPages || isLoading}
                  onClick={() => onPageChange(page + 1)}
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      <AutomationBusinessDetailsModal
        lead={detailLead}
        isAdmin={isAdmin}
        onClose={() => setDetailLead(null)}
        onAssignClick={isPoolMode ? undefined : onAssignClick}
        onFollowUpClick={isPoolMode ? undefined : onFollowUpClick}
      />
    </div>
  );
};
