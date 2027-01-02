import React from "react";
import { useOutletContext, useNavigate } from "react-router-dom";
import {
  Search,
  Plus,
  RefreshCw,
  X,
  FileSpreadsheet,
  UserPlus,
  ClockAlert,
  Calendar,
  CalendarCheck,
  CalendarClock,
  MapPin,
} from "lucide-react";
import { UserProfile } from "../../types/auth.types.js";
import { PeriodSelector } from "../../components/ui/PeriodSelector.js";
import { Button } from "../../components/ui/Button.js";
import { NewLeadTable } from "./components/NewLeadTable.js";
import { SalesFollowUpManager } from "./components/SalesFollowUpManager.js";
import { LeadQualificationMatrix } from "./components/LeadQualificationMatrix.js";
import { useLeadQualificationOverview } from "./hooks/useLeadQualificationOverview.js";
import { useIstMidnightRefresh } from "../../hooks/useIstMidnightRefresh.js";
import { NewEnquiryModal } from "./components/NewEnquiryModal.js";
import { QuickCallLogModal } from "./components/QuickCallLogModal.js";
import { useSalesDashboard } from "./hooks/useSalesDashboard.js";
import { NewLeadItem } from "./types/dashboard.types.js";
import {
  matchesDatePeriod,
  matchesGlobalFilter,
} from "./utils/dashboardFilters.js";
import { extractCountsFromOverview } from "./utils/qualificationMatrix.js";
import type { FollowUpBucket } from "../../types/enquiry.types.js";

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
  const [kpiOpenRequest, setKpiOpenRequest] = React.useState<{
    bucket: FollowUpBucket;
    seq: number;
  } | null>(null);
  const kpiSeqRef = React.useRef(0);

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
    newLeadsOnly: true,
    classificationMode: "activity",
  });

  const {
    overview: qualificationOverview,
    isLoading: isLoadingQualification,
    error: qualificationError,
    refresh: refreshQualification,
  } = useLeadQualificationOverview({
    enabled: !isDemoMode,
    isDemoMode,
    newLeadsPeriod: selectedPeriod,
  });

  const refreshLeads = () => {
    refreshSalesDashboardLeads();
    void refreshQualification();
  };

  useIstMidnightRefresh(
    () => {
      refreshSalesDashboardLeads();
      void refreshQualification();
    },
    {
      enabled: !isDemoMode,
      nextTransitionAt: followUpSchedule.nextTransitionAt,
    },
  );

  // 1. Filter leads by the selected date range period (Today, This Week, This Month)
  // Do NOT match on updatedAt: logging a follow-up updates updatedAt and must never keep a processed lead in New Leads.
  const periodFilteredLeads = React.useMemo(() => {
    return newLeads.filter((lead) => matchesDatePeriod(lead, selectedPeriod));
  }, [newLeads, selectedPeriod]);

  // 2. Filter leads by Global Filter text across supported lead fields
  const filteredDashboardLeads = React.useMemo(() => {
    return periodFilteredLeads.filter((lead) =>
      matchesGlobalFilter(lead, globalFilterText),
    );
  }, [periodFilteredLeads, globalFilterText]);

  const handleOpenLeadDetails = (lead: NewLeadItem) => {
    navigate(`/sales/leads/${lead.id}/workflow`);
  };

  const handleKpiClick = (
    target: "NEW" | FollowUpBucket | "MEETING_PLAN" | "SITE_VISIT_PLAN",
  ) => {
    if (target === "NEW") {
      const el = document.getElementById("sales-new-leads-section");
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (target === "MEETING_PLAN" || target === "SITE_VISIT_PLAN") {
      navigate(`/sales/leads?stage=${target}`);
      return;
    }
    kpiSeqRef.current += 1;
    setKpiOpenRequest({ bucket: target, seq: kpiSeqRef.current });
  };

  const hasScheduleError = Boolean(leadsError);
  const activeScheduleTotals =
    followUpSchedule.activeCurrentStageCounts?.totals;
  const qualCounts = React.useMemo(
    () => extractCountsFromOverview(qualificationOverview),
    [qualificationOverview],
  );
  const meetingPlannedCount = qualCounts.byCell.WARM[30] ?? 0;
  const siteVisitPlannedCount = qualCounts.byCell.WARM[50] ?? 0;
  const isQualInitialLoading =
    isLoadingQualification && !qualificationOverview?.evaluatedAt;

  const salesKpiCards: Array<{
    key: "NEW" | FollowUpBucket | "MEETING_PLAN" | "SITE_VISIT_PLAN";
    label: string;
    value: string;
    icon: React.ComponentType<{ className?: string }>;
    cardCls: string;
    iconCls: string;
    valueCls: string;
    hint: string;
    title: string;
  }> = [
    {
      key: "NEW",
      label: "New Leads",
      value: leadsError
        ? "—"
        : isLoadingLeads && !newLeads.length
          ? "..."
          : filteredDashboardLeads.length.toLocaleString("en-IN"),
      icon: UserPlus,
      cardCls:
        "bg-purple-50/70 border-purple-200 hover:bg-purple-100/70 hover:border-purple-300",
      iconCls: "bg-purple-100 text-purple-700",
      valueCls: "text-purple-900",
      hint: "Untouched eligible leads",
      title: "View untouched eligible New Leads",
    },
    {
      key: "PENDING",
      label: "Pending Follow-ups",
      value: hasScheduleError
        ? "—"
        : isLoadingLeads && !activeScheduleTotals && !followUpSchedule.counts
          ? "..."
          : (
              activeScheduleTotals?.pending ??
              followUpSchedule.counts?.pending ??
              0
            ).toLocaleString("en-IN"),
      icon: ClockAlert,
      cardCls:
        "bg-rose-50/70 border-rose-200 hover:bg-rose-100/70 hover:border-rose-300",
      iconCls: "bg-rose-100 text-rose-700",
      valueCls: "text-rose-900",
      hint: "Overdue unresolved tasks",
      title: "View overdue Pending Follow-ups",
    },
    {
      key: "TODAY",
      label: "Today's Follow-ups",
      value: hasScheduleError
        ? "—"
        : isLoadingLeads && !activeScheduleTotals && !followUpSchedule.counts
          ? "..."
          : (
              activeScheduleTotals?.today ??
              followUpSchedule.counts?.today ??
              0
            ).toLocaleString("en-IN"),
      icon: Calendar,
      cardCls:
        "bg-blue-50/70 border-blue-200 hover:bg-blue-100/70 hover:border-blue-300",
      iconCls: "bg-blue-100 text-brand-primary",
      valueCls: "text-blue-950",
      hint: "Due today (IST)",
      title: "View Today's Follow-ups (IST)",
    },
    {
      key: "FUTURE",
      label: "Future Follow-ups",
      value: hasScheduleError
        ? "—"
        : isLoadingLeads && !activeScheduleTotals && !followUpSchedule.counts
          ? "..."
          : (
              activeScheduleTotals?.future ??
              followUpSchedule.counts?.future ??
              0
            ).toLocaleString("en-IN"),
      icon: CalendarCheck,
      cardCls:
        "bg-emerald-50/70 border-emerald-200 hover:bg-emerald-100/70 hover:border-emerald-300",
      iconCls: "bg-emerald-100 text-emerald-700",
      valueCls: "text-emerald-900",
      hint: "Scheduled upcoming",
      title: "View Future scheduled Follow-ups",
    },
    {
      key: "MEETING_PLAN",
      label: "Meeting Planned",
      value: qualificationError
        ? "—"
        : isQualInitialLoading
          ? "..."
          : meetingPlannedCount.toLocaleString("en-IN"),
      icon: CalendarClock,
      cardCls:
        "bg-amber-50/70 border-amber-200 hover:bg-amber-100/70 hover:border-amber-300",
      iconCls: "bg-amber-100 text-amber-700",
      valueCls: "text-amber-900",
      hint: "Meetings scheduled",
      title:
        "Current Stage metric: unique assigned leads in Meeting Planned (may overlap Pending/Today/Future)",
    },
    {
      key: "SITE_VISIT_PLAN",
      label: "Site Visit Planned",
      value: qualificationError
        ? "—"
        : isQualInitialLoading
          ? "..."
          : siteVisitPlannedCount.toLocaleString("en-IN"),
      icon: MapPin,
      cardCls:
        "bg-teal-50/70 border-teal-200 hover:bg-teal-100/70 hover:border-teal-300",
      iconCls: "bg-teal-100 text-teal-700",
      valueCls: "text-teal-900",
      hint: "Site visits scheduled",
      title:
        "Current Stage metric: unique assigned leads in Site Visit Planned (may overlap Pending/Today/Future)",
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-5 w-full max-w-full min-w-0">
      {/* -------------------------------------------------------------
       * Responsive Two-Row Header (Desktop) / Four-Row Header (Mobile)
       * Global AppHeader already provides breadcrumbs & CRM identity.
       * ------------------------------------------------------------- */}
      <header className="space-y-3 pb-3 border-b border-edge-subtle">
        {/* ROW 1: Heading (left) + Action Buttons (right) */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5">
          <div className="flex items-center justify-between gap-3 min-w-0">
            <h1 className="text-2xl sm:text-[26px] font-bold text-content-primary tracking-tight whitespace-nowrap truncate">
              Sales Dashboard
            </h1>
            {/* Mobile-only compact icon-only Refresh aligned with heading */}
            <Button
              size="sm"
              variant="outline"
              icon={<RefreshCw className={`h-4 w-4 ${isLoadingLeads ? "animate-spin" : ""}`} />}
              onClick={refreshLeads}
              disabled={isLoadingLeads}
              aria-label="Refresh dashboard"
              className="md:hidden h-[38px] w-[38px] p-0 shrink-0 justify-center rounded-lg"
            />
          </div>

          {/* Desktop/Tablet: Refresh | Bulk Data Upload | + New Lead Enquiry
           * Mobile Row 2: Bulk Upload | + New Lead */}
          <div className="grid grid-cols-2 md:flex md:flex-wrap md:items-center gap-2 md:justify-end shrink-0">
            {/* Desktop/Tablet Refresh */}
            <Button
              size="sm"
              variant="outline"
              icon={<RefreshCw className={`h-3.5 w-3.5 ${isLoadingLeads ? "animate-spin" : ""}`} />}
              onClick={refreshLeads}
              disabled={isLoadingLeads}
              className="hidden md:inline-flex h-[40px] px-3.5 whitespace-nowrap shrink-0 rounded-lg"
            >
              Refresh
            </Button>

            {/* Bulk Data Upload */}
            <Button
              size="sm"
              variant="outline"
              icon={<FileSpreadsheet className="h-4 w-4 text-emerald-600 shrink-0" />}
              onClick={() => navigate("/bulk-upload")}
              title="Bulk Data Upload (Excel / CSV)"
              className="h-[40px] w-full md:w-auto px-3 justify-center whitespace-nowrap shrink-0 rounded-lg hover:border-emerald-500 hover:text-emerald-700 font-medium"
            >
              <span className="sm:hidden">Bulk Upload</span>
              <span className="hidden sm:inline">Bulk Data Upload</span>
              <span className="hidden xl:inline-block ml-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                Excel / CSV
              </span>
            </Button>

            {/* Primary Action Button: New Lead Enquiry */}
            <Button
              size="sm"
              variant="primary"
              icon={<Plus className="h-4 w-4 shrink-0" />}
              onClick={() => setIsNewEnquiryModalOpen(true)}
              className="h-[40px] w-full md:w-auto px-3.5 justify-center whitespace-nowrap shrink-0 rounded-lg shadow-sm shadow-blue-500/20"
            >
              <span className="sm:hidden">New Lead</span>
              <span className="hidden sm:inline">New Lead Enquiry</span>
            </Button>
          </div>
        </div>

        {/* ROW 2 (Desktop) / ROWS 3-4 (Mobile): Period Selector (left) + Search (right) */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5">
          <div className="w-full md:w-auto shrink-0">
            <PeriodSelector
              selectedPeriod={selectedPeriod}
              onPeriodChange={setSelectedPeriod}
            />
          </div>

          <div className="relative flex items-center w-full md:w-64 lg:w-80 xl:w-96 min-w-0">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-content-subtle">
              <Search className="h-3.5 w-3.5" />
            </div>
            <input
              type="text"
              value={globalFilterText}
              onChange={(e) => setGlobalFilterText(e.target.value)}
              placeholder="Filter current view..."
              className="h-[40px] pl-9 pr-8 py-2 bg-surface-card border border-edge rounded-lg text-xs text-content-primary placeholder:text-content-muted hover:bg-surface-subtle focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary transition-colors w-full"
              aria-label="Filter current dashboard view"
            />
            {globalFilterText && (
              <button
                type="button"
                onClick={() => setGlobalFilterText("")}
                className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-content-muted hover:text-content-primary transition-colors cursor-pointer"
                aria-label="Clear filter"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* -------------------------------------------------------------
       * 0. Six Clickable KPI Cards (SALES DASHBOARD ONLY)
       *    1-4: Workload (New, Pending, Today's, Future)
       *    5-6: Current Stage (Meeting Planned, Site Visit Planned — separate from follow-up totals)
       * ------------------------------------------------------------- */}
      <section
        aria-label="Sales workload and pipeline summary"
        data-testid="sales-kpi-cards"
        className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5 sm:gap-3"
      >
        {salesKpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.key}
              type="button"
              title={card.title}
              data-testid={`sales-kpi-${card.key}`}
              onClick={() => handleKpiClick(card.key)}
              className={`group flex flex-col justify-between min-h-[82px] sm:min-h-[88px] p-3 sm:p-3.5 rounded-xl border text-left transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-primary/40 ${card.cardCls}`}
            >
              <div className="flex items-start justify-between gap-2 w-full">
                <span className="text-[11px] font-bold uppercase tracking-wide text-content-secondary leading-snug">
                  {card.label}
                </span>
                <span
                  className={`inline-flex items-center justify-center h-7 w-7 sm:h-8 sm:w-8 rounded-lg shrink-0 ${card.iconCls}`}
                >
                  <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                </span>
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-1.5 w-full min-w-0">
                <span
                  className={`text-2xl sm:text-[26px] font-black tabular-nums leading-none ${card.valueCls}`}
                >
                  {card.value}
                </span>
                <span className="text-[10px] font-medium text-content-muted leading-tight text-right hidden lg:inline">
                  {card.hint}
                </span>
              </div>
            </button>
          );
        })}
      </section>

      {/* -------------------------------------------------------------
       * 1. New Leads Table (Sequential Workflow)
       * ------------------------------------------------------------- */}
      <div id="sales-new-leads-section" className="scroll-mt-4">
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
          onShowNotice={onShowPlaceholderNotice}
          hideAgentFilter={true}
        />
      </div>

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
        externalOpenBucketRequest={kpiOpenRequest}
        onRefresh={refreshLeads}
      />

      {/* -------------------------------------------------------------
       * 4B. Focused Lead Qualification Matrix (0%–80% | Hot, Warm, Cold & Completed Deals)
       * ------------------------------------------------------------- */}
      <LeadQualificationMatrix
        overview={qualificationOverview}
        newLeadsPeriod={selectedPeriod}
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
            (typeof rawEnquiry?.assignedTo === "string"
              ? rawEnquiry.assignedTo
              : null);

          // If current user is a SALES agent and the lead was assigned to a peer agent via Round Robin:
          if (
            currentUser.role === "SALES" &&
            assignedId &&
            assignedId !== currentUser.id
          ) {
            onShowPlaceholderNotice(
              `Lead "${lead.name}" created and assigned to ${lead.assignedTo?.name || "peer agent"} via Round Robin.`,
            );
          }
        }}
      />
    </div>
  );
};
