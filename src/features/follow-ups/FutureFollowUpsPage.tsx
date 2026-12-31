import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Info } from "lucide-react";
import { Button } from "../../components/ui/Button.js";
import { BackButton } from "../../components/ui/BackButton.js";
import { useAuth } from "../../context/AuthContext.js";
import { enquiryService } from "../../services/enquiry.service.js";
import {
  SalesFollowUpNineStageCounts,
  SalesFollowUpItem,
} from "../../types/enquiry.types.js";
import {
  FutureFollowUpCellSelection,
  FutureFollowUpMatrixTable,
} from "./components/FutureFollowUpMatrixTable.js";
import { FutureFollowUpLeadsModal } from "./components/FutureFollowUpLeadsModal.js";
import { QuickCallLogModal } from "../sales-dashboard/components/QuickCallLogModal.js";
import { toQuickActionLeadItem } from "../sales-dashboard/components/SalesFollowUpManager.js";

export const FutureFollowUpsPage: React.FC = () => {
  const { user } = useAuth();
  const viewerRole = user?.role || "SALES";

  const classificationMode =
    viewerRole === "SALES"
      ? ("activity" as const)
      : ("manager_activity" as const);

  const [stageCounts, setStageCounts] = useState<
    SalesFollowUpNineStageCounts | undefined
  >(undefined);

  const [totalFutureCount, setTotalFutureCount] = useState<number>(0);
  const [businessTimezone, setBusinessTimezone] =
    useState<string>("Asia/Kolkata");

  const [isLoadingMatrix, setIsLoadingMatrix] = useState<boolean>(true);

  const [matrixError, setMatrixError] = useState<string | null>(null);

  const [selectedCell, setSelectedCell] =
    useState<FutureFollowUpCellSelection | null>(null);

  const [modalItems, setModalItems] = useState<SalesFollowUpItem[]>([]);

  const [isLoadingModal, setIsLoadingModal] = useState<boolean>(false);

  const [modalError, setModalError] = useState<string | null>(null);

  const [quickFollowUpItem, setQuickFollowUpItem] =
    useState<SalesFollowUpItem | null>(null);

  const roleScopeCopy = useMemo(() => {
    switch (viewerRole) {
      case "ADMIN":
        return "Review organization-wide scheduled calls, emails, meetings, and site visits across 7 current sales stages.";

      case "MANAGER":
        return "Review upcoming scheduled pipeline activities for your own leads, Team Leaders, and Sales Agents across 7 current sales stages.";

      case "TEAM_LEADER":
        return "Review upcoming scheduled pipeline activities for your own leads and your direct Sales Agents across 7 current sales stages.";

      case "SALES":
      default:
        return "Review and plan your upcoming scheduled calls, emails, meetings, and site visits across 7 current sales stages.";
    }
  }, [viewerRole]);

  // Load actual nine-stage future follow-up counts
  const loadMatrix = useCallback(async () => {
    setIsLoadingMatrix(true);
    setMatrixError(null);

    try {
      const res = await enquiryService.getFollowUpSchedule({
        bucket: "FUTURE",
        countsOnly: true,
        stageMode: "categories",
        classificationMode,
      });

      if (!res.success || !res.data) {
        setMatrixError(res.message || "Failed to load future follow-ups.");
        return;
      }

      const summary = res.data.outcomeStageCounts;

      if (!summary?.future) {
        setMatrixError("Future stage counts are unavailable.");
        return;
      }

      setStageCounts(summary.future);
      setTotalFutureCount(summary.totals.future);

      if (res.data.businessTimezone) {
        setBusinessTimezone(res.data.businessTimezone);
      }
    } catch (err: unknown) {
      setMatrixError(
        err instanceof Error
          ? err.message
          : "Unable to load future follow-up schedule.",
      );
    } finally {
      setIsLoadingMatrix(false);
    }
  }, [classificationMode]);

  // Load actual leads matching the selected outcome stage
  const loadFilteredLeads = useCallback(
    async (cell: FutureFollowUpCellSelection) => {
      setIsLoadingModal(true);
      setModalError(null);
      setModalItems([]);

      try {
        const res = await enquiryService.getFollowUpSchedule({
          bucket: "FUTURE",
          stageMode: "categories",
          outcomeStageKey: cell.stageKey,
          classificationMode,
        });

        if (!res.success || !res.data) {
          setModalError(
            res.message || "Failed to load scheduled future leads.",
          );
          return;
        }

        setModalItems(res.data.future || []);

        const summary = res.data.outcomeStageCounts;

        if (summary?.future) {
          setStageCounts(summary.future);
          setTotalFutureCount(summary.totals.future);
        }

        if (res.data.businessTimezone) {
          setBusinessTimezone(res.data.businessTimezone);
        }
      } catch (err: unknown) {
        setModalError(
          err instanceof Error
            ? err.message
            : "Unable to retrieve scheduled future leads.",
        );

        setModalItems([]);
      } finally {
        setIsLoadingModal(false);
      }
    },
    [classificationMode],
  );

  // Initial data loading
  useEffect(() => {
    void loadMatrix();
  }, [loadMatrix]);

  // Open stage-wise future leads
  const handleCellClick = (cell: FutureFollowUpCellSelection) => {
    setSelectedCell(cell);
    void loadFilteredLeads(cell);
  };

  const quickActionLead = useMemo(
    () =>
      quickFollowUpItem ? toQuickActionLeadItem(quickFollowUpItem, 0) : null,
    [quickFollowUpItem],
  );

  return (
    <div className="space-y-6 w-full max-w-full min-w-0 overflow-x-hidden">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <BackButton className="mb-2" />
          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-brand-primary uppercase mb-1">
            <span>Neuways CRM</span>
            <span className="text-slate-300">/</span>
            <span>Follow-up Pipeline</span>
            <span className="text-slate-300">/</span>
            <span>Future Follow-ups</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-content-primary tracking-tight">
            Future Follow-ups
          </h1>

          <p className="text-xs sm:text-sm text-content-muted mt-1">
            {roleScopeCopy}
          </p>
        </div>

        <Button
          size="sm"
          variant="outline"
          icon={<RefreshCw className="h-3.5 w-3.5" />}
          onClick={() => void loadMatrix()}
          disabled={isLoadingMatrix}
          className="min-h-[40px] w-full sm:w-auto justify-center"
        >
          Refresh
        </Button>
      </div>

      {/* Info Banner */}
      <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80 text-xs text-emerald-900">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />

        <span className="leading-relaxed">
          All counts reflect active follow-ups scheduled for{" "}
          <strong>tomorrow onwards ({businessTimezone})</strong> across 7
          current sales stages. Untouched New Leads remain in the New Leads
          section. Click any count—including <strong>0</strong>—to inspect the
          matching lead list.
        </span>
      </div>

      {/* Error State */}
      {matrixError && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 font-medium">
          {matrixError}
        </div>
      )}

      {/* 9-Stage Interactive Future Follow-up Summary */}
      <FutureFollowUpMatrixTable
        counts={stageCounts}
        totalFutureCount={totalFutureCount}
        businessTimezone={businessTimezone}
        isLoading={isLoadingMatrix}
        selectedCell={selectedCell}
        onCellClick={handleCellClick}
      />

      {/* Drilldown Modal for Selected Outcome Stage */}
      <FutureFollowUpLeadsModal
        selection={selectedCell}
        items={modalItems}
        businessTimezone={businessTimezone}
        viewerRole={viewerRole === 'MARKETING_MANAGER' ? undefined : viewerRole}
        isLoading={isLoadingModal}
        error={modalError}
        onClose={() => {
          setSelectedCell(null);
          setModalItems([]);
          setModalError(null);
        }}
        onRetry={() => {
          if (selectedCell) {
            void loadFilteredLeads(selectedCell);
          }
        }}
        onUpdateFollowUp={(item) => setQuickFollowUpItem(item)}
      />

      {/* Quick Follow-up Update Modal */}
      <QuickCallLogModal
        lead={quickActionLead}
        taskId={quickFollowUpItem?.taskId}
        isOpen={Boolean(quickFollowUpItem)}
        onClose={() => setQuickFollowUpItem(null)}
        onLogged={() => {
          setQuickFollowUpItem(null);

          void loadMatrix();

          if (selectedCell) {
            void loadFilteredLeads(selectedCell);
          }
        }}
      />
    </div>
  );
};
