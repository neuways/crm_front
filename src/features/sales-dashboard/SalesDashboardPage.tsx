import React from "react";
import { useOutletContext, useNavigate } from "react-router-dom";
import {
  Search,
  Plus,
  Download,
  RefreshCw,
  X,
  FileSpreadsheet,
} from "lucide-react";
import { UserProfile } from "../../types/auth.types.js";
import { PeriodSelector } from "../../components/ui/PeriodSelector.js";
import { Button } from "../../components/ui/Button.js";
import { NewLeadTable } from "./components/NewLeadTable.js";
import { SalesFollowUpManager } from "./components/SalesFollowUpManager.js";
import { LeadQualificationMatrix } from "./components/LeadQualificationMatrix.js";
import { useLeadQualificationOverview } from "./hooks/useLeadQualificationOverview.js";
import { NewEnquiryModal } from "./components/NewEnquiryModal.js";
import { QuickCallLogModal } from "./components/QuickCallLogModal.js";
import { useSalesDashboard } from "./hooks/useSalesDashboard.js";
import { NewLeadItem } from "./types/dashboard.types.js";
import { isWithinPeriod, matchesDatePeriod, matchesGlobalFilter } from "./utils/dashboardFilters.js";
import { downloadNewLeadsCsv } from "../../utils/leadCsvExport.js";

interface OutletContextType {
  currentUser: UserProfile;
  onShowPlaceholderNotice: (featureName: string) => void;
}

export const SalesDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { currentUser, onShowPlaceholderNotice } =
    useOutletContext<OutletContextType>();
  const [isNewEnquiryModalOpen, setIsNewEnquiryModalOpen] =
    React.useState<boolean>(false);
  const [quickFollowUpLead, setQuickFollowUpLead] =
    React.useState<NewLeadItem | null>(null);
  const [globalFilterText, setGlobalFilterText] = React.useState<string>("");

  const {
    selectedPeriod,
    setSelectedPeriod,
    newLeads,
    followUpSchedule,
    isLoadingLeads,
    leadsError,
    isDemoMode,
    refreshLeads: refreshSalesDashboardLeads,
  } = useSalesDashboard({
    includeSummary: false,
    includeFollowUpSchedule: true,
    scheduleCountsOnly: true,
    includeQualification: false,
    classificationMode: "activity",
  });

  const {
    overview: qualificationOverview,
    isLoading: isLoadingQualification,
    error: qualificationError,
    refresh: refreshQualification,
  } = useLeadQualificationOverview({ enabled: !isDemoMode, isDemoMode });

  const refreshLeads = () => {
    refreshSalesDashboardLeads();
    void refreshQualification();
  };

  // 1. Filter leads by the selected date range period (Today, This Week, This Month)
  const periodFilteredLeads = React.useMemo(() => {
    return newLeads.filter(
      (lead) =>
        matchesDatePeriod(lead, selectedPeriod) ||
        isWithinPeriod(lead.updatedAt, selectedPeriod)
    );
  }, [newLeads, selectedPeriod]);

  // 2. Filter leads by Global Filter text across supported lead fields
  const filteredDashboardLeads = React.useMemo(() => {
    return periodFilteredLeads.filter((lead) =>
      matchesGlobalFilter(lead, globalFilterText)
    );
  }, [periodFilteredLeads, globalFilterText]);

  const handleOpenLeadDetails = (lead: NewLeadItem) => {
    navigate(`/sales/leads/${lead.id}/workflow`);
  };

  const handleExportSalesSummary = (rowsToExport: NewLeadItem[] = filteredDashboardLeads) => {
    if (rowsToExport.length === 0) {
      onShowPlaceholderNotice("No leads match the current view to export.");
      return;
    }
    downloadNewLeadsCsv(rowsToExport, "sales-leads");
    onShowPlaceholderNotice(
      `Exported ${rowsToExport.length} lead${rowsToExport.length === 1 ? "" : "s"} to CSV.`
    );
  };

  return (
    <div className="space-y-6 w-full max-w-full min-w-0 overflow-x-hidden">
      {/* -------------------------------------------------------------
       * Top Dashboard Header & Actions
       * ------------------------------------------------------------- */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-2">
        {/* Left: Titles & Subtitle */}
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-brand-primary uppercase mb-1">
            <span>Neuways CRM</span>
            <span className="text-slate-300">/</span>
            <span>Sales Dashboard</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-content-primary tracking-tight">
            Sales Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-content-muted mt-1 max-w-2xl leading-relaxed">
            Welcome back,{" "}
            <span className="font-semibold text-content-secondary">
              {currentUser.name}
            </span>
            . Here's your daily enquiry activity, pending follow-ups, and lead
            pipeline overview.
          </p>
        </div>

        {/* Right: Controls & Actions */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 w-full lg:w-auto">
          {/* Period Selector (Today / Week / Month) */}
          <PeriodSelector
            selectedPeriod={selectedPeriod}
            onPeriodChange={setSelectedPeriod}
          />

          {/* Quick Filter Input */}
          <div className="relative flex items-center w-full sm:w-auto">
            <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-content-subtle">
              <Search className="h-3.5 w-3.5" />
            </div>
            <input
              type="text"
              value={globalFilterText}
              onChange={(e) => setGlobalFilterText(e.target.value)}
              placeholder="Filter current view..."
              className="min-h-[40px] pl-8 pr-7 py-2 bg-surface-card border border-edge rounded-lg text-xs text-content-primary placeholder:text-content-muted hover:bg-surface-subtle focus:outline-hidden focus:ring-1 focus:ring-brand-primary transition-colors w-full sm:w-52"
              aria-label="Filter current dashboard view"
            />
            {globalFilterText && (
              <button
                type="button"
                onClick={() => setGlobalFilterText("")}
                className="absolute inset-y-0 right-0 pr-2 flex items-center text-content-muted hover:text-content-primary transition-colors"
                aria-label="Clear filter"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2 w-full sm:w-auto">
            {/* Refresh Action */}
            <Button
              size="sm"
              variant="outline"
              icon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={refreshLeads}
              disabled={isLoadingLeads}
              className="min-h-[40px] w-full sm:w-auto justify-center"
            >
              Refresh
            </Button>

            {/* Export Summary Action */}
            <Button
              size="sm"
              variant="outline"
              icon={<Download className="h-3.5 w-3.5" />}
              onClick={() => handleExportSalesSummary(filteredDashboardLeads)}
              className="min-h-[40px] w-full sm:w-auto justify-center"
            >
              Export Summary
            </Button>

            {/* Bulk Data Upload */}
            <Button
              size="sm"
              variant="outline"
              icon={<FileSpreadsheet className="h-4 w-4 text-emerald-600" />}
              onClick={() => navigate("/bulk-upload")}
              title="Bulk Data Upload (Excel / CSV)"
              className="min-h-[40px] w-full sm:w-auto justify-center hover:border-emerald-500 hover:text-emerald-700 font-medium"
            >
              <span>Bulk Data Upload</span>
              <span className="hidden sm:inline-block text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                Excel / CSV
              </span>
            </Button>

            {/* Primary Action Button: New Lead Enquiry */}
            <Button
              size="sm"
              variant="primary"
              icon={<Plus className="h-4 w-4" />}
              onClick={() => setIsNewEnquiryModalOpen(true)}
              className="min-h-[40px] w-full sm:w-auto justify-center shadow-sm shadow-blue-500/20"
            >
              New Lead Enquiry
            </Button>
          </div>
        </div>
      </div>

      {/* -------------------------------------------------------------
       * 1. New Leads Table (Sequential Workflow)
       * ------------------------------------------------------------- */}
      <NewLeadTable
        title="New Leads"
        leads={filteredDashboardLeads}
        isLoading={isLoadingLeads}
        error={leadsError}
        isDemoMode={isDemoMode}
        selectedPeriod={selectedPeriod}
        onPeriodChange={setSelectedPeriod}
        onRetry={refreshLeads}
        onLeadClick={handleOpenLeadDetails}
        onFollowUpClick={(lead) => setQuickFollowUpLead(lead)}
        onExport={(filters) => {
          void filters;
          handleExportSalesSummary(filteredDashboardLeads);
        }}
        onShowNotice={onShowPlaceholderNotice}
        hideAgentFilter={true}
      />

      {/* -------------------------------------------------------------
       * 2. Pending Leads | 3. Today's Leads | 4. Future Leads
       * ------------------------------------------------------------- */}
      <SalesFollowUpManager
        schedule={followUpSchedule}
        isLoading={isLoadingLeads}
        isDemoMode={isDemoMode}
        searchQuery={globalFilterText}
        viewerRole="SALES"
        classificationMode="activity"
        onRefresh={refreshLeads}
      />

      {/* -------------------------------------------------------------
       * 4B. Focused Lead Qualification Matrix (0%–80% | Hot, Warm, Cold & Completed Deals)
       * ------------------------------------------------------------- */}
      <LeadQualificationMatrix
        overview={qualificationOverview}
        isLoading={isLoadingQualification}
        error={qualificationError}
        onRetry={() => void refreshQualification()}
        onLeadClick={(id) => navigate(`/sales/leads/${id}/workflow`)}
        className="mb-0"
      />

      {/* -------------------------------------------------------------
       * Section: Quick Follow-up Update Modal (No Call Log buttons)
       * ------------------------------------------------------------- */}
      <QuickCallLogModal
        lead={quickFollowUpLead}
        isOpen={Boolean(quickFollowUpLead)}
        onClose={() => setQuickFollowUpLead(null)}
        onLogged={refreshLeads}
      />

      {/* -------------------------------------------------------------
       * Section: New Lead Enquiry Form Modal Dialog
       * ------------------------------------------------------------- */}
      <NewEnquiryModal
        isOpen={isNewEnquiryModalOpen}
        onClose={() => setIsNewEnquiryModalOpen(false)}
        isDemoMode={isDemoMode}
        onEnquiryCreated={(lead, rawEnquiry) => {
          refreshLeads();
          const assignedId =
            lead.assignedTo?.id ||
            (rawEnquiry?.assignedTo as any)?._id?.toString() ||
            (rawEnquiry?.assignedTo as any)?.id?.toString() ||
            (typeof rawEnquiry?.assignedTo === 'string' ? rawEnquiry.assignedTo : null);

          // If current user is a SALES agent and the lead was assigned to a peer agent via Round Robin:
          if (currentUser.role === 'SALES' && assignedId && assignedId !== currentUser.id) {
            onShowPlaceholderNotice(
              `Lead "${lead.name}" created and assigned to ${lead.assignedTo?.name || 'peer agent'} via Round Robin.`
            );
          }
        }}
      />
    </div>
  );
};
