import React, { useState, useEffect, useCallback, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  PhoneCall,
  MessageSquare,
  Mail,
  Calendar,
  CheckCircle2,
  AlertCircle,
  Clock,
  User,
  Building,
  IndianRupee,
  MapPin,
  Lock,
  RefreshCw,
  ShieldAlert,
  Tag,
  Briefcase,
  XCircle,
  Trash2,
  AlertTriangle,
  Pencil,
  MessageCircle,
} from "lucide-react";
import { Button } from "../../components/ui/Button.js";
import { BackButton } from "../../components/ui/BackButton.js";
import { BudgetAmountInput } from "../../components/ui/BudgetAmountInput.js";
import {
  CatalogueOption,
  SearchableCatalogueSelect,
} from "../../components/ui/SearchableCatalogueSelect.js";
import {
  DEFAULT_PROJECT_OPTIONS,
  DEFAULT_UNIT_TYPE_OPTIONS,
  propertyMappingService,
} from "../../services/property-mapping.service.js";
import {
  formatBudgetINR,
  validateBudgetRange,
} from "../../utils/budgetFormatter.js";
import { enquiryService } from "../../services/enquiry.service.js";
import { useAuth } from "../../context/AuthContext.js";
import type { SweetAlertOptions, SweetAlertResult } from "sweetalert2";

const fireSwal = async (
  options: SweetAlertOptions,
): Promise<SweetAlertResult<unknown>> => {
  const { default: Swal } = await import("sweetalert2");
  return Swal.fire(options);
};
import { FollowUpUpdateForm } from "./components/FollowUpUpdateForm.js";
import { PreviousFollowUpHistorySection } from "./components/PreviousFollowUpHistorySection.js";
import { CustomerJourneyBreadcrumb } from "./components/CustomerJourneyBreadcrumb.js";
import { AssignLeadModal } from "../leads/components/AssignLeadModal.js";
import { mapEnquiryToNewLeadItem } from "./hooks/useSalesDashboard.js";
import { resolveLeadHierarchyDisplay } from "../../utils/leadHierarchy.js";
import { LeadHierarchyDisplay } from "../../components/ui/LeadHierarchyDisplay.js";
import { formatIstDateTimeDisplay } from "../../utils/followUpValidation.js";
import { resolveLeadContactLinks } from "../../utils/phone.js";
import {
  IEnquiry,
  ActiveManagerSummary,
  LEAD_SOURCE_OPTIONS,
  PREDEFINED_REJECTION_REASONS,
  DEAL_LOST_REASONS,
  DNC_ACTIVATION_REASONS,
  DNC_ACTIVATION_REASON_LABELS,
  DNC_REVOCATION_REASONS,
  DNC_REVOCATION_REASON_LABELS,
  DncActivationReason,
  DncDetails,
  formatLeadSourceLabel,
  formatLeadSourceBadgeText,
  isAutomationEnquiry,
  resolveAutomationLocationDisplay,
} from "../../types/enquiry.types.js";
import { AutomationSourceBadge } from "../../components/ui/AutomationSourceBadge.js";
import {
  getFollowUpOutcomeMeta,
  formatFollowUpScheduleLabel,
  resolveLeadDisplayStageMeta,
  deriveStageWiseOutcomeState,
} from "../../utils/followUpOutcome.js";

import {
  buildDetailUpdate,
  detailLabels,
  hasDetailChanges,
  type DetailDraft,
  type DetailKey,
} from "./utils/leadDetailEdit";
import {
  sanitizeProfileErrorMessage,
  showProfileUpdateError,
  showProfileUpdateSuccess,
} from "../../utils/profileAlerts.js";
export const LeadWorkflowPage: React.FC = () => {
  const { leadId } = useParams<{ leadId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [isAdminAssignModalOpen, setIsAdminAssignModalOpen] =
    useState<boolean>(false);

  // Data State
  const [lead, setLead] = useState<IEnquiry | null>(null);
  const [managers, setManagers] = useState<ActiveManagerSummary[]>([]);
  const [historyList, setHistoryList] = useState<any[]>([]);
  const [activityList, setActivityList] = useState<any[]>([]);
  const [activityPage, setActivityPage] = useState<number>(1);
  const [activityTotal, setActivityTotal] = useState<number>(0);
  const [isLoadingMoreActivities, setIsLoadingMoreActivities] =
    useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  //Calling and massaging
  const [showPhoneOptions, setShowPhoneOptions] = useState(false);

  const contactLinks = resolveLeadContactLinks(
    lead?.normalizedMobile,
    lead?.mobile,
  );
  // ---------------------------------------------------------------------------
  // Lead Rejection, Deal Lost, DNC & Delete Dialog State
  // ---------------------------------------------------------------------------
  const [isRejectDialogOpen, setIsRejectDialogOpen] = useState<boolean>(false);
  const [rejectionReason, setRejectionReason] = useState<string>(
    PREDEFINED_REJECTION_REASONS[0],
  );
  const [rejectionRemarks, setRejectionRemarks] = useState<string>("");
  const [isRejectionConfirmed, setIsRejectionConfirmed] =
    useState<boolean>(false);
  const [rejectError, setRejectError] = useState<string | null>(null);

  // REQ-36: Deal Lost Dialog State
  const [isDealLostDialogOpen, setIsDealLostDialogOpen] =
    useState<boolean>(false);
  const [dealLostReason, setDealLostReason] = useState<string>(
    DEAL_LOST_REASONS[0],
  );
  const [dealLostRemarks, setDealLostRemarks] = useState<string>("");
  const [isDealLostConfirmed, setIsDealLostConfirmed] =
    useState<boolean>(false);
  const [dealLostError, setDealLostError] = useState<string | null>(null);

  // REQ-38: Do Not Contact (DNC) Dialog States
  const [isDncDialogOpen, setIsDncDialogOpen] = useState<boolean>(false);
  const [dncReason, setDncReason] = useState<string>(DNC_ACTIVATION_REASONS[0]);
  const [dncRemarks, setDncRemarks] = useState<string>("");
  const [dncError, setDncError] = useState<string | null>(null);

  const [isRevokeDncDialogOpen, setIsRevokeDncDialogOpen] =
    useState<boolean>(false);
  const [revokeDncReason, setRevokeDncReason] = useState<string>(
    DNC_REVOCATION_REASONS[0],
  );
  const [revokeDncRemarks, setRevokeDncRemarks] = useState<string>("");
  const [revokeDncError, setRevokeDncError] = useState<string | null>(null);
  const [dncDetails, setDncDetails] = useState<DncDetails | null>(null);

  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState<boolean>(false);
  const [isDeletingLead, setIsDeletingLead] = useState<boolean>(false);

  const [isEditingRemark, setIsEditingRemark] = useState<boolean>(false);
  const [remarkDraft, setRemarkDraft] = useState<string>("");
  const [isSavingRemark, setIsSavingRemark] = useState<boolean>(false);
  const [remarkEditError, setRemarkEditError] = useState<string | null>(null);
  const [projectOptions, setProjectOptions] = useState<CatalogueOption[]>(() =>
    DEFAULT_PROJECT_OPTIONS.map((name, idx) => ({
      id: `default-${idx + 1}`,
      label: name,
      isDefault: true,
    })),
  );
  const [unitTypeOptions, setUnitTypeOptions] = useState<CatalogueOption[]>(() =>
    DEFAULT_UNIT_TYPE_OPTIONS.map((label, idx) => ({
      id: `default-unit-${idx + 1}`,
      label,
      isDefault: true,
    })),
  );

  const loadCatalogueOptions = useCallback(async () => {
    try {
      const [projRes, unitRes] = await Promise.all([
        propertyMappingService.listProjectOptions(),
        propertyMappingService.listUnitTypeOptions(),
      ]);
      if (projRes.success && Array.isArray(projRes.data?.options)) {
        setProjectOptions(
          projRes.data.options.map((p) => ({
            id: p.id,
            label: p.propertyName,
            isDefault: p.isDefault,
          })),
        );
      }
      if (unitRes.success && Array.isArray(unitRes.data?.options)) {
        setUnitTypeOptions(
          unitRes.data.options.map((u) => ({
            id: u.id,
            label: u.label,
            isDefault: u.isDefault,
          })),
        );
      }
    } catch {
      // Keep default options visible silently if catalogue fetch fails
    }
  }, []);

  useEffect(() => {
    void loadCatalogueOptions();
  }, [loadCatalogueOptions]);

  const handleCreateCustomProjectOption = useCallback(async (rawName: string) => {
    const res = await propertyMappingService.createProjectOption(rawName);
    if (!res.success || !res.data?.option) {
      return { success: false, message: res.message || "Failed to save custom project." };
    }
    const saved = res.data.option;
    setProjectOptions((prev) => {
      const norm = saved.propertyName.trim().replace(/\s+/g, " ").toLowerCase();
      if (prev.some((o) => o.label.trim().replace(/\s+/g, " ").toLowerCase() === norm)) return prev;
      return [...prev, { id: saved.id, label: saved.propertyName, isDefault: saved.isDefault }];
    });
    return { success: true, value: saved.propertyName, message: res.message };
  }, []);

  const handleCreateCustomUnitOption = useCallback(async (rawLabel: string) => {
    const res = await propertyMappingService.createUnitTypeOption(rawLabel);
    if (!res.success || !res.data?.option) {
      return { success: false, message: res.message || "Failed to save custom unit type." };
    }
    const saved = res.data.option;
    setUnitTypeOptions((prev) => {
      const norm = saved.label.trim().replace(/\s+/g, " ").toLowerCase();
      if (prev.some((o) => o.label.trim().replace(/\s+/g, " ").toLowerCase() === norm)) return prev;
      return [...prev, { id: saved.id, label: saved.label, isDefault: saved.isDefault }];
    });
    return { success: true, value: saved.label, message: res.message };
  }, []);

  const showWarningPopup = useCallback(
    (message: string, elementId?: string) => {
      void fireSwal({
        icon: "warning",
        title: "Required Field Missing",
        text: message,
        confirmButtonText: "Got it",
        confirmButtonColor: "#2563eb",
        didClose: () => {
          if (elementId) {
            const el = document.getElementById(elementId);
            el?.focus();
            el?.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        },
      }).then(() => {
        if (elementId) {
          const el = document.getElementById(elementId);
          el?.focus();
          el?.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      });
    },
    [],
  );

  const showSuccessPopup = useCallback((message: string) => {
    return fireSwal({
      icon: "success",
      title: "Success!",
      text: message,
      confirmButtonText: "OK",
      confirmButtonColor: "#2563eb",
    });
  }, []);

  const showErrorPopup = useCallback((message: string) => {
    return fireSwal({
      icon: "error",
      title: "Error",
      text: message,
      confirmButtonText: "OK",
      confirmButtonColor: "#2563eb",
    });
  }, []);

  // ---------------------------------------------------------------------------
  // Fetch Lead & Related Data
  // ---------------------------------------------------------------------------
  const loadLeadData = useCallback(
    async (isInitialLoad: boolean = false) => {
      if (!leadId) return;

      if (isInitialLoad) {
        setIsLoading(true);
      }
      setError(null);

      try {
        const [leadRes, mgrRes, followUpsRes, actsRes] = await Promise.all([
          enquiryService.getEnquiryById(leadId),
          enquiryService.getActiveManagers(),
          enquiryService.getFollowUps(leadId),
          enquiryService.getActivities(leadId, { page: 1, limit: 20 }),
        ]);

        if (leadRes.statusCode === 403 || leadRes.error === "Forbidden") {
          setError(
            "Access Denied: You do not have permission to access or manage this enquiry.",
          );
          setIsLoading(false);
          return;
        }

        if (
          leadRes.statusCode === 404 ||
          !leadRes.success ||
          !leadRes.data?.enquiry
        ) {
          setError("Enquiry not found or could not be loaded from database.");
          setIsLoading(false);
          return;
        }

        const e = leadRes.data.enquiry;
        setLead(e);
        setRemarkDraft(e.remark || "");

        // REQ-38: Load Do Not Contact details if lead is DNC restricted
        if (e.isDoNotContact) {
          try {
            const dncRes = await enquiryService.getDoNotContactStatus(leadId);
            if (dncRes.success && dncRes.data?.details) {
              setDncDetails(dncRes.data.details);
            }
          } catch {
            // Ignore failure to load additional DNC metadata
          }
        } else {
          setDncDetails(null);
        }

        if (mgrRes.success && mgrRes.data?.managers) {
          setManagers(mgrRes.data.managers);
        }

        if (followUpsRes.success && followUpsRes.data?.followUps) {
          setHistoryList(followUpsRes.data.followUps);
        } else {
          setHistoryList([]);
        }

        if (actsRes.success && actsRes.data?.activities) {
          setActivityList(actsRes.data.activities);
          setActivityPage(1);
          setActivityTotal(
            actsRes.data.pagination?.total ?? actsRes.data.activities.length,
          );
        } else {
          setActivityList([]);
          setActivityPage(1);
          setActivityTotal(0);
        }
      } catch (err: unknown) {
        setError(
          "A network error occurred while retrieving lead data from the backend.",
        );
      } finally {
        setIsLoading(false);
      }
    },
    [leadId],
  );

  useEffect(() => {
    loadLeadData(true);
  }, [loadLeadData]);

  const step1OutcomeMeta = getFollowUpOutcomeMeta(lead?.lastFollowUpOutcome);
  const ACTIVE_FOLLOW_UP_STATUSES = new Set([
    "PENDING",
    "IN_PROGRESS",
    "RESCHEDULED",
  ]);
  const nextPendingFollowUp =
    historyList.find(
      (t: any) =>
        ACTIVE_FOLLOW_UP_STATUSES.has(String(t?.status || "").toUpperCase()) &&
        !t.isInitialTask,
    ) ||
    historyList.find((t: any) =>
      ACTIVE_FOLLOW_UP_STATUSES.has(String(t?.status || "").toUpperCase()),
    ) ||
    null;

  const nextScheduleBadgeText = formatFollowUpScheduleLabel(
    lead?.nextFollowUpDate || nextPendingFollowUp?.followUpDate,
    lead?.nextFollowUpTime || nextPendingFollowUp?.followUpTime,
  );
  const isRejectedLead = Boolean(
    lead?.status === "CLOSED" && lead?.rejection?.reason,
  );
  const stageWiseOutcomeState = deriveStageWiseOutcomeState(lead);
  const isDealDoneCompleted = stageWiseOutcomeState.isDealDoneCompleted;

  const handleLoadMoreActivities = async () => {
    if (
      !leadId ||
      isLoadingMoreActivities ||
      activityList.length >= activityTotal
    )
      return;
    setIsLoadingMoreActivities(true);
    try {
      const nextPage = activityPage + 1;
      const actsRes = await enquiryService.getActivities(leadId, {
        page: nextPage,
        limit: 20,
      });
      if (actsRes.success && actsRes.data?.activities) {
        setActivityList((prev) => {
          const seen = new Set(prev.map((a) => String(a._id || a.id || "")));
          const nextItems = actsRes.data!.activities.filter((a: any) => {
            const key = String(a._id || a.id || "");
            return !key || !seen.has(key);
          });
          return [...prev, ...nextItems];
        });
        setActivityPage(nextPage);
        if (typeof actsRes.data.pagination?.total === "number") {
          setActivityTotal(actsRes.data.pagination.total);
        }
      }
    } finally {
      setIsLoadingMoreActivities(false);
    }
  };

  const handleRejectLead = async () => {
    if (!lead || !leadId || isSaving) return;

    if (!rejectionReason) {
      setRejectError("Please select a rejection reason.");
      showWarningPopup("Please select a rejection reason.", "reject-reason");
      return;
    }

    if (!rejectionRemarks.trim()) {
      setRejectError(
        "Mandatory remarks are required when closing a lead as rejected.",
      );
      showWarningPopup(
        "Mandatory remarks are required when closing a lead as rejected.",
        "reject-remarks",
      );
      return;
    }

    if (!isRejectionConfirmed) {
      setRejectError("Please confirm the rejection before final submission.");
      showWarningPopup(
        "Please confirm the rejection before final submission.",
        "reject-confirmed",
      );
      return;
    }

    setIsSaving(true);
    setRejectError(null);

    try {
      const res = await enquiryService.rejectLead(leadId, {
        reason: rejectionReason,
        remarks: rejectionRemarks.trim(),
      });

      if (!res.success) {
        const errorMsg = res.message || "Failed to reject lead.";
        setRejectError(errorMsg);
        showErrorPopup(errorMsg);
        setIsSaving(false);
        return;
      }

      setIsRejectDialogOpen(false);
      showSuccessPopup(
        `Lead "${lead.name}" has been marked as Rejected / Lost.`,
      );
      window.dispatchEvent(new CustomEvent("crm:notification-refresh"));
      await loadLeadData(false);
    } catch (err: unknown) {
      const errorMsg =
        err instanceof Error ? err.message : "Failed to reject lead.";
      setRejectError(errorMsg);
      showErrorPopup(errorMsg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDealLost = async () => {
    if (!lead || !leadId || isSaving) return;

    if (!dealLostReason) {
      setDealLostError("Please select a deal lost reason.");
      showWarningPopup("Please select a deal lost reason.", "deal-lost-reason");
      return;
    }

    if (!dealLostRemarks.trim()) {
      setDealLostError(
        "Mandatory remarks are required when marking a deal as lost.",
      );
      showWarningPopup(
        "Mandatory remarks are required when marking a deal as lost.",
        "deal-lost-remarks",
      );
      return;
    }

    if (!isDealLostConfirmed) {
      setDealLostError(
        "Please confirm the deal lost action before final submission.",
      );
      showWarningPopup(
        "Please confirm the deal lost action before final submission.",
        "deal-lost-confirmed",
      );
      return;
    }

    setIsSaving(true);
    setDealLostError(null);

    try {
      const res = await enquiryService.markDealLost(leadId, {
        reason: dealLostReason,
        remarks: dealLostRemarks.trim(),
      });

      if (!res.success) {
        const errorMsg = res.message || "Failed to mark deal as lost.";
        setDealLostError(errorMsg);
        showErrorPopup(errorMsg);
        setIsSaving(false);
        return;
      }

      setIsDealLostDialogOpen(false);
      showSuccessPopup(
        `Opportunity "${lead.name}" has been marked as Deal Lost.`,
      );
      window.dispatchEvent(new CustomEvent("crm:notification-refresh"));
      await loadLeadData(false);
    } catch (err: unknown) {
      const errorMsg =
        err instanceof Error ? err.message : "Failed to mark deal as lost.";
      setDealLostError(errorMsg);
      showErrorPopup(errorMsg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteLead = async () => {
    if (!lead) return;
    setIsDeletingLead(true);
    try {
      const res = await enquiryService.deleteEnquiry(lead.id);
      if (res.success) {
        navigate("/leads");
      } else {
        setError(res.message || "Failed to delete lead.");
        setIsDeleteDialogOpen(false);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error deleting lead.");
      setIsDeleteDialogOpen(false);
    } finally {
      setIsDeletingLead(false);
    }
  };

  // ---------------------------------------------------------------------------
  // REQ-38: Do Not Contact (DNC) Handlers
  // ---------------------------------------------------------------------------
  const handleEnableDnc = async () => {
    if (!lead || !leadId || isSaving) return;
    if (!dncReason) {
      setDncError("Please select a Do Not Contact reason.");
      return;
    }
    if (!dncRemarks.trim()) {
      setDncError(
        "Mandatory remarks are required when enabling Do Not Contact.",
      );
      return;
    }
    setDncError(null);
    setIsSaving(true);
    try {
      const res = await enquiryService.enableDoNotContact(leadId, {
        reason: dncReason,
        remarks: dncRemarks.trim(),
      });
      if (!res.success) {
        setDncError(res.message || "Failed to enable Do Not Contact.");
        setIsSaving(false);
        return;
      }
      setIsDncDialogOpen(false);
      setSuccessMessage(
        "Do Not Contact restriction enabled successfully. All active follow-up tasks have been cancelled.",
      );
      await loadLeadData(false);
    } catch (err: unknown) {
      setDncError(
        err instanceof Error ? err.message : "Failed to enable Do Not Contact.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleRevokeDnc = async () => {
    if (!lead || !leadId || isSaving) return;
    if (!revokeDncReason) {
      setRevokeDncError("Please select a revocation reason.");
      return;
    }
    if (!revokeDncRemarks.trim()) {
      setRevokeDncError(
        "Mandatory remarks are required when revoking Do Not Contact.",
      );
      return;
    }
    setRevokeDncError(null);
    setIsSaving(true);
    try {
      const res = await enquiryService.revokeDoNotContact(leadId, {
        reason: revokeDncReason,
        remarks: revokeDncRemarks.trim(),
      });
      if (!res.success) {
        setRevokeDncError(res.message || "Failed to revoke Do Not Contact.");
        setIsSaving(false);
        return;
      }
      setIsRevokeDncDialogOpen(false);
      setSuccessMessage("Do Not Contact restriction revoked successfully.");
      await loadLeadData(false);
    } catch (err: unknown) {
      setRevokeDncError(
        err instanceof Error ? err.message : "Failed to revoke Do Not Contact.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const [detailDraft, setDetailDraft] = useState<DetailDraft | null>(null);
  const [detailError, setDetailError] = useState("");
  const [savingDetail, setSavingDetail] = useState(false);
  const savingDetailRef = useRef<boolean>(false);
  const savingRemarkRef = useRef<boolean>(false);

  useEffect(() => {
    setDetailDraft(null);
    setDetailError("");
  }, [leadId]);

  const saveDetail = async (event: React.FormEvent) => {
    event.preventDefault();
    if (
      !leadId ||
      !lead ||
      lead.id !== leadId ||
      !detailDraft ||
      savingDetailRef.current ||
      savingDetail ||
      savingRemarkRef.current ||
      isSavingRemark
    ) {
      return;
    }

    let changes: ReturnType<typeof buildDetailUpdate>;
    try {
      changes = buildDetailUpdate(detailDraft);
    } catch (err) {
      const friendlyError = sanitizeProfileErrorMessage(err);
      setDetailError(friendlyError);
      void showProfileUpdateError(friendlyError);
      return;
    }

    if (!hasDetailChanges(lead, changes)) {
      setDetailError("");
      setDetailDraft(null);
      return;
    }

    savingDetailRef.current = true;
    setDetailError("");
    setSuccessMessage(null);
    setSavingDetail(true);
    try {
      const res = await enquiryService.updateEnquiry(leadId, changes);
      if (!res.success) {
        throw new Error(res.message || "Unable to save changes.");
      }
      const matches = (record: IEnquiry | undefined | null) =>
        !!record &&
        record.id === leadId &&
        Object.entries(changes).every(
          ([key, value]) => (record[key as keyof IEnquiry] ?? null) === value,
        );
      let saved = res.data?.enquiry;
      if (!matches(saved)) {
        const latest = await enquiryService.getEnquiryById(leadId);
        if (!latest.success) {
          throw new Error(latest.message || "Could not verify the saved lead.");
        }
        saved = latest.data?.enquiry;
      }
      if (!saved || !matches(saved)) {
        throw new Error(
          "The saved lead still has a different value. Your draft is available to retry.",
        );
      }
      const updated = saved;
      const updatedFieldLabel = detailLabels[detailDraft.field];
      // Keep the follow-up form's reset key stable during a profile correction.
      setLead((current) => {
        if (!current || current.id !== leadId) return current;
        const next = { ...current };
        for (const key of Object.keys(changes)) {
          Object.assign(next, { [key]: updated[key as keyof IEnquiry] });
        }
        return next;
      });
      setDetailDraft(null);
      void showProfileUpdateSuccess(updatedFieldLabel);
    } catch (err) {
      const friendlyError = sanitizeProfileErrorMessage(err);
      setDetailError(friendlyError);
      void showProfileUpdateError(friendlyError);
    } finally {
      savingDetailRef.current = false;
      setSavingDetail(false);
    }
  };

  const handleSaveRemarkEdit = async () => {
    if (
      !leadId ||
      !lead ||
      lead.id !== leadId ||
      savingRemarkRef.current ||
      isSavingRemark ||
      savingDetailRef.current ||
      savingDetail
    ) {
      return;
    }

    const trimmedRemark = remarkDraft.trim();
    if (trimmedRemark.length > 2000) {
      const validationMsg = "Remark cannot exceed 2000 characters.";
      setRemarkEditError(validationMsg);
      void showProfileUpdateError(validationMsg);
      return;
    }

    const nextRemark = trimmedRemark || null;
    const currentRemark = (lead.remark || "").trim() || null;
    if (nextRemark === currentRemark) {
      setRemarkEditError(null);
      setIsEditingRemark(false);
      return;
    }

    savingRemarkRef.current = true;
    setRemarkEditError(null);
    setSuccessMessage(null);
    setIsSavingRemark(true);
    try {
      const res = await enquiryService.updateEnquiry(leadId, {
        remark: nextRemark,
      });
      if (!res.success || !res.data?.enquiry) {
        throw new Error(res.message || "Failed to update remark.");
      }
      setLead(res.data.enquiry);
      setRemarkDraft(res.data.enquiry.remark || "");
      setIsEditingRemark(false);
      void showProfileUpdateSuccess("Remark");
    } catch (err: unknown) {
      const friendlyError = sanitizeProfileErrorMessage(err);
      setRemarkEditError(friendlyError);
      void showProfileUpdateError(friendlyError);
    } finally {
      savingRemarkRef.current = false;
      setIsSavingRemark(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Loading & Error Views
  // ---------------------------------------------------------------------------
  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <RefreshCw className="w-8 h-8 animate-spin text-brand-primary" />
        <p className="text-sm font-medium text-content-secondary">
          Loading enquiry and workflow data from Atlas...
        </p>
      </div>
    );
  }

  if (error && !lead) {
    return (
      <div className="max-w-2xl mx-auto my-12 p-6 bg-red-50 border border-red-200 rounded-xl">
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <h2 className="text-base font-bold text-red-900 mb-1">
              Access or Loading Error
            </h2>
            <p className="text-sm text-red-700 leading-relaxed mb-4">{error}</p>
            <BackButton />
          </div>
        </div>
      </div>
    );
  }

  if (!lead) return null;

  // Currency Formatter Helper
  const canEditDetails =
    user && ["ADMIN", "MANAGER", "TEAM_LEADER", "SALES"].includes(user.role);
  const renderDetail = (field: DetailKey, display: React.ReactNode) => {
    const label = detailLabels[field];
    const editing = detailDraft?.field === field;
    const inputClass =
      "w-full min-w-0 rounded-lg border border-edge bg-surface-card px-2.5 py-2 text-sm text-content-primary focus:border-brand-primary";
    return (
      <div className="min-w-0 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-content-muted uppercase tracking-wider text-[10px]">
            {label}
          </span>
          {canEditDetails && !editing && (
            <button
              type="button"
              aria-label={`Edit ${label}`}
              disabled={
                !!detailDraft ||
                isEditingRemark ||
                isSaving ||
                savingDetail ||
                lead.id !== leadId
              }
              className="inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-brand-primary hover:underline disabled:opacity-40"
              onClick={() => {
                setDetailError("");
                setSuccessMessage(null);
                setDetailDraft({
                  field,
                  value:
                    field === "budget"
                      ? String(lead.budgetMin ?? "")
                      : (lead[field] ?? ""),
                  maximum: String(lead.budgetMax ?? ""),
                });
              }}
            >
              <Pencil className="h-3 w-3" /> Edit
            </button>
          )}
        </div>
        {editing && detailDraft ? (
          <form onSubmit={saveDetail} className="space-y-2" aria-label={label}>
            <fieldset disabled={savingDetail} className="min-w-0 space-y-2">
              {field === "budget" ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <BudgetAmountInput
                    id="workflow-budget-min"
                    label="Budget Min (₹)"
                    compact
                    autoFocus
                    resetKey={`${lead.id}_min_${editing ? "edit" : "view"}`}
                    value={
                      detailDraft.value.trim()
                        ? Number(detailDraft.value)
                        : null
                    }
                    onChange={(rupees, meta) => {
                      const nextVal = rupees !== null ? String(rupees) : "";
                      setDetailError("");
                      setDetailDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              value: nextVal,
                              valueError: meta.isValid
                                ? undefined
                                : meta.error || "Invalid budget value.",
                            }
                          : prev,
                      );
                    }}
                    error={detailDraft.valueError}
                    unitAriaLabel="Budget Min unit"
                  />
                  <BudgetAmountInput
                    id="workflow-budget-max"
                    label="Budget Max (₹)"
                    compact
                    resetKey={`${lead.id}_max_${editing ? "edit" : "view"}`}
                    value={
                      detailDraft.maximum.trim()
                        ? Number(detailDraft.maximum)
                        : null
                    }
                    onChange={(rupees, meta) => {
                      const nextMax = rupees !== null ? String(rupees) : "";
                      setDetailError("");
                      setDetailDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              maximum: nextMax,
                              maximumError: meta.isValid
                                ? undefined
                                : meta.error || "Invalid budget value.",
                            }
                          : prev,
                      );
                    }}
                    error={
                      detailDraft.maximumError ||
                      validateBudgetRange(
                        detailDraft.value.trim()
                          ? Number(detailDraft.value)
                          : null,
                        detailDraft.maximum.trim()
                          ? Number(detailDraft.maximum)
                          : null,
                      ) ||
                      undefined
                    }
                    unitAriaLabel="Budget Max unit"
                  />
                </div>
              ) : field === "projectName" ? (
                <SearchableCatalogueSelect
                  id="workflow-edit-project"
                  dataTestId="workflow-project-select"
                  label=""
                  placeholder="Search or select project"
                  searchPlaceholder="Search project..."
                  value={detailDraft.value}
                  onChange={(val) => {
                    setDetailError("");
                    setDetailDraft({ ...detailDraft, value: val });
                  }}
                  options={projectOptions}
                  onRetryLoad={() => void loadCatalogueOptions()}
                  onCreateCustom={handleCreateCustomProjectOption}
                  addActionLabel="+ Add Custom Project"
                  customInputLabel="Project Name"
                  customInputPlaceholder="Enter project name"
                  saveButtonLabel="Save Project"
                  emptyText="No matching projects found"
                />
              ) : field === "unitType" ? (
                <SearchableCatalogueSelect
                  id="workflow-edit-unit-type"
                  dataTestId="workflow-unit-type-select"
                  label=""
                  placeholder="Select unit type"
                  searchPlaceholder="Search unit type..."
                  value={detailDraft.value}
                  onChange={(val) => {
                    setDetailError("");
                    setDetailDraft({ ...detailDraft, value: val });
                  }}
                  options={unitTypeOptions}
                  onRetryLoad={() => void loadCatalogueOptions()}
                  onCreateCustom={handleCreateCustomUnitOption}
                  addActionLabel="+ Add Custom Unit Type"
                  customInputLabel="Unit Type"
                  customInputPlaceholder="e.g. Penthouse / Duplex"
                  saveButtonLabel="Save Unit Type"
                  emptyText="No matching unit types found"
                />
              ) : field === "source" ? (
                <select
                  autoFocus
                  aria-label={label}
                  className={inputClass}
                  value={detailDraft.value}
                  onChange={(e) =>
                    setDetailDraft({ ...detailDraft, value: e.target.value })
                  }
                >
                  <option value="">Not provided</option>
                  {LEAD_SOURCE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                  {detailDraft.value &&
                    !LEAD_SOURCE_OPTIONS.some(
                      (opt) => opt.value === detailDraft.value,
                    ) && (
                      <option value={detailDraft.value}>
                        {formatLeadSourceLabel(detailDraft.value)}
                      </option>
                    )}
                </select>
              ) : field === "name" || field === "email" ? (
                <input
                  autoFocus
                  type={field === "email" ? "email" : "text"}
                  aria-label={label}
                  maxLength={field === "email" ? 254 : 200}
                  placeholder={
                    field === "email"
                      ? "Enter email address (leave blank to clear)"
                      : "Enter customer name"
                  }
                  className={inputClass}
                  value={detailDraft.value}
                  onChange={(e) => {
                    setDetailError("");
                    setDetailDraft({ ...detailDraft, value: e.target.value });
                  }}
                />
              ) : (
                <textarea
                  autoFocus
                  aria-label={label}
                  rows={field === "requirement" ? 3 : 1}
                  className={inputClass}
                  value={detailDraft.value}
                  onChange={(e) => {
                    setDetailError("");
                    setDetailDraft({ ...detailDraft, value: e.target.value });
                  }}
                />
              )}
              {detailError && (
                <p role="alert" className="text-xs text-status-danger">
                  {detailError}
                </p>
              )}
              <div className="flex gap-3">
                <Button
                  type="submit"
                  size="sm"
                  variant="primary"
                  isLoading={savingDetail}
                >
                  Save
                </Button>
                <button
                  type="button"
                  className="text-xs font-semibold text-content-muted"
                  onClick={() => {
                    setDetailDraft(null);
                    setDetailError("");
                  }}
                >
                  Cancel
                </button>
              </div>
            </fieldset>
          </form>
        ) : (
          display
        )}
      </div>
    );
  };

  const formatCurrency = (val?: number) => {
    return formatBudgetINR(val) || "Not provided";
  };

  const assignedAgentName =
    typeof lead.assignedTo === "object" && lead.assignedTo !== null
      ? lead.assignedTo.name
      : lead.assignedToName ||
        (lead.assignedTo ? "Assigned Sales Agent" : "Unassigned");

  const inlineFollowUpLead = mapEnquiryToNewLeadItem(lead, 0);

  return (
    <div className="space-y-6 w-full max-w-full min-w-0 overflow-x-hidden pb-12">
      {/* -----------------------------------------------------------------------
       * Top Action Header & Breadcrumb
       * --------------------------------------------------------------------- */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 pb-2 border-b border-edge">
        <div className="min-w-0">
          <BackButton className="mb-2" />
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5 min-w-0">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-content-primary tracking-tight break-words min-w-0 max-w-full">
              {lead.name}
            </h1>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider max-w-full break-words ${
                isRejectedLead
                  ? "bg-red-50 text-red-700 border border-red-200"
                  : lead.status === "ACTIVE"
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-slate-100 text-slate-700 border border-slate-300"
              }`}
            >
              {isRejectedLead ? "REJECTED / LOST" : lead.status}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border max-w-full break-words ${
                resolveLeadDisplayStageMeta(lead).cls
              }`}
            >
              Stage: {resolveLeadDisplayStageMeta(lead).label}
            </span>
            {step1OutcomeMeta && (
              <span
                className={`inline-flex flex-wrap items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border max-w-full break-words ${step1OutcomeMeta.badgeCls}`}
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${step1OutcomeMeta.dotCls}`}
                />
                <span>{step1OutcomeMeta.label}</span>
                {nextScheduleBadgeText && (
                  <span className="font-semibold opacity-85">
                    • {nextScheduleBadgeText}
                  </span>
                )}
              </span>
            )}
            {lead.isDoNotContact && (
              <span
                data-testid="dnc-title-badge"
                className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-800 border border-red-300 inline-flex items-center gap-1 max-w-full break-words"
              >
                <ShieldAlert className="w-3 h-3 text-red-600 shrink-0" />
                DO NOT CONTACT (DNC)
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
          <Button
            size="sm"
            variant="outline"
            icon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={() => loadLeadData(false)}
            disabled={isSaving}
            className="min-h-[40px] w-full sm:w-auto justify-center whitespace-normal text-center leading-tight"
          >
            Refresh Data
          </Button>

          {/* REQ-38: Do Not Contact Actions */}
          {!lead.isDoNotContact ? (
            <Button
              size="sm"
              variant="outline"
              icon={<ShieldAlert className="w-3.5 h-3.5 text-purple-600" />}
              onClick={() => {
                setDncError(null);
                setDncRemarks("");
                setDncReason(DNC_ACTIVATION_REASONS[0]);
                setIsDncDialogOpen(true);
              }}
              className="min-h-[40px] w-full sm:w-auto justify-center whitespace-normal text-center leading-tight text-purple-700 border-purple-200 hover:bg-purple-50 font-semibold"
              aria-label="Do Not Contact - Enable DNC"
              data-testid="mark-dnc-btn"
            >
              Do Not Contact
            </Button>
          ) : (
            (user?.role === "ADMIN" || user?.role === "MANAGER") && (
              <Button
                size="sm"
                variant="outline"
                icon={<ShieldAlert className="w-3.5 h-3.5 text-emerald-600" />}
                onClick={() => {
                  setRevokeDncError(null);
                  setRevokeDncRemarks("");
                  setRevokeDncReason(DNC_REVOCATION_REASONS[0]);
                  setIsRevokeDncDialogOpen(true);
                }}
                className="min-h-[40px] w-full sm:w-auto justify-center whitespace-normal text-center leading-tight text-emerald-700 border-emerald-200 hover:bg-emerald-50 font-semibold"
                aria-label="Revoke Do Not Contact"
                data-testid="revoke-dnc-btn"
              >
                Revoke DNC
              </Button>
            )
          )}

          {lead.status === "ACTIVE" && !isRejectedLead && (
            <div
              className="contents sm:flex sm:flex-wrap sm:items-center sm:gap-2"
              title="Mark Rejected / Lost Actions"
            >
              <Button
                size="sm"
                variant="outline"
                icon={<XCircle className="w-3.5 h-3.5 text-red-600" />}
                onClick={() => {
                  setRejectError(null);
                  setIsRejectionConfirmed(false);
                  setIsRejectDialogOpen(true);
                }}
                className="min-h-[40px] w-full sm:w-auto justify-center whitespace-normal text-center leading-tight text-red-700 border-red-200 hover:bg-red-50 font-semibold"
                aria-label="Mark Rejected / Lost - Reject Lead"
              >
                Mark as Rejected
              </Button>
              <Button
                size="sm"
                variant="outline"
                icon={<AlertTriangle className="w-3.5 h-3.5 text-amber-600" />}
                onClick={() => {
                  setDealLostError(null);
                  setIsDealLostConfirmed(false);
                  setIsDealLostDialogOpen(true);
                }}
                className="min-h-[40px] w-full sm:w-auto justify-center whitespace-normal text-center leading-tight text-amber-700 border-amber-200 hover:bg-amber-50 font-semibold"
                aria-label="Mark Rejected / Lost - Deal Lost"
              >
                Mark as Deal Lost
              </Button>
            </div>
          )}

          {user?.role === "ADMIN" &&
            !lead.dealDone &&
            lead.currentStage !== "DEAL_DONE" && (
              <Button
                size="sm"
                variant="outline"
                icon={<Trash2 className="w-3.5 h-3.5 text-red-600" />}
                onClick={() => setIsDeleteDialogOpen(true)}
                className="col-span-2 sm:col-span-1 min-h-[40px] w-full sm:w-auto justify-center whitespace-normal text-center leading-tight text-red-700 border-red-200 hover:bg-red-50 font-semibold"
              >
                Delete Lead
              </Button>
            )}
        </div>
      </div>

      {/* -----------------------------------------------------------------------
       * Global Feedback Messages
       * --------------------------------------------------------------------- */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3 animate-in fade-in">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <p className="text-sm text-red-800 leading-relaxed font-medium">
            {error}
          </p>
        </div>
      )}

      {successMessage && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg flex items-start gap-3 animate-in fade-in">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          <p className="text-sm text-emerald-800 leading-relaxed font-medium">
            {successMessage}
          </p>
        </div>
      )}

      {/* -----------------------------------------------------------------------
       * REQ-38: Do Not Contact (DNC) Active Banner
       * --------------------------------------------------------------------- */}
      {lead.isDoNotContact && (
        <div
          data-testid="dnc-active-banner"
          className="p-4 sm:p-5 rounded-xl space-y-3 border bg-red-50 border-red-300 text-red-900 shadow-xs animate-in fade-in min-w-0"
        >
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-start sm:items-center gap-2 min-w-0">
              <span className="p-1.5 rounded-lg bg-red-100 text-red-700 shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold text-red-900 break-words">
                    DO NOT CONTACT (DNC) RESTRICTION ACTIVE
                  </h3>
                  <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-red-200 text-red-800 border border-red-300">
                    DNC RESTRICTED
                  </span>
                </div>
                <p className="text-xs text-red-700 mt-0.5 break-words">
                  All customer communication channels (Call, WhatsApp, Email,
                  Meeting, Site Visit) and follow-up reminders are strictly
                  prohibited.
                </p>
              </div>
            </div>
            {(user?.role === "ADMIN" || user?.role === "MANAGER") && (
              <Button
                size="sm"
                variant="outline"
                icon={<ShieldAlert className="w-3.5 h-3.5 text-emerald-600" />}
                onClick={() => {
                  setRevokeDncError(null);
                  setRevokeDncRemarks("");
                  setRevokeDncReason(DNC_REVOCATION_REASONS[0]);
                  setIsRevokeDncDialogOpen(true);
                }}
                className="min-h-[40px] w-full sm:w-auto justify-center text-emerald-700 border-emerald-300 hover:bg-emerald-100 font-semibold bg-white"
                data-testid="revoke-dnc-banner-btn"
              >
                Revoke DNC
              </Button>
            )}
          </div>
          {dncDetails && (
            <div className="mt-2 pt-2 border-t border-red-200 text-xs grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
              <div className="min-w-0 break-words">
                <span className="font-semibold text-red-800">Reason: </span>
                <span className="text-red-900">
                  {dncDetails.reason
                    ? DNC_ACTIVATION_REASON_LABELS[
                        dncDetails.reason as DncActivationReason
                      ] || dncDetails.reason
                    : "Customer Requested"}
                </span>
              </div>
              {dncDetails.activatedByName && (
                <div className="min-w-0 break-words">
                  <span className="font-semibold text-red-800">
                    Activated By:{" "}
                  </span>
                  <span className="text-red-900">
                    {dncDetails.activatedByName}
                  </span>
                </div>
              )}
              {dncDetails.remarks && (
                <div className="sm:col-span-2 md:col-span-3 min-w-0 break-words">
                  <span className="font-semibold text-red-800">Remarks: </span>
                  <span className="text-red-900">{dncDetails.remarks}</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* -----------------------------------------------------------------------
       * REQ-36: Rejected vs Deal Lost Information Card
       * --------------------------------------------------------------------- */}
      {isRejectedLead &&
        (() => {
          const isLost = lead.rejection?.closureType === "DEAL_LOST";
          const isExplicitReject = lead.rejection?.closureType === "REJECTED";
          const cardBg = isLost
            ? "bg-amber-50/80 border-amber-200"
            : isExplicitReject
              ? "bg-red-50/70 border-red-200"
              : "bg-slate-50 border-slate-200";
          const iconBg = isLost
            ? "bg-amber-100 text-amber-700"
            : isExplicitReject
              ? "bg-red-100 text-red-700"
              : "bg-slate-100 text-slate-700";
          const badgeBg = isLost
            ? "bg-amber-100 text-amber-800 border-amber-200"
            : isExplicitReject
              ? "bg-red-100 text-red-800 border-red-200"
              : "bg-slate-200 text-slate-800 border-slate-300";
          const titleText = isLost
            ? "Lead Marked as Rejected / Lost — Opportunity Marked as Deal Lost"
            : isExplicitReject
              ? "Lead Marked as Rejected / Lost — Lead Rejected"
              : "Lead Marked as Rejected / Lost";
          const badgeText = isLost
            ? "DEAL LOST"
            : isExplicitReject
              ? "REJECTED"
              : "REJECTED / LOST (Legacy)";
          const reasonLabel = isLost ? "Deal Lost Reason" : "Rejection Reason";

          return (
            <div
              className={`p-4 sm:p-5 rounded-xl space-y-3 border min-w-0 ${cardBg}`}
            >
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className={`p-1.5 rounded-lg shrink-0 ${iconBg}`}>
                    {isLost ? (
                      <AlertTriangle className="w-5 h-5" />
                    ) : (
                      <XCircle className="w-5 h-5" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 break-words">
                      {titleText}
                    </h3>
                    <p className="text-xs text-slate-600 break-words">
                      {isLost
                        ? "This deal has concluded without closing and has been archived from active sales operations."
                        : "This lead has been archived from the active sales pipeline and cannot advance through the deal workflow."}
                    </p>
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold border ${badgeBg}`}
                >
                  {badgeText}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 text-xs border-t border-slate-200/60">
                <div>
                  <span className="font-semibold text-slate-700 uppercase text-[10px] block">
                    {reasonLabel}
                  </span>
                  <span className="font-bold text-slate-900">
                    {lead.rejection?.reason || "Closed / Lost"}
                  </span>
                </div>

                <div>
                  <span className="font-semibold text-slate-700 uppercase text-[10px] block">
                    Previous Workflow Stage
                  </span>
                  <span className="font-bold text-slate-900">
                    {lead.rejection?.previousStage ||
                      lead.currentStage ||
                      "Follow-up"}
                  </span>
                </div>

                <div>
                  <span className="font-semibold text-slate-700 uppercase text-[10px] block">
                    Responsible Sales Agent
                  </span>
                  <span className="font-bold text-slate-900">
                    {lead.rejection?.rejectedByName ||
                      (typeof lead.rejection?.rejectedBy === "object"
                        ? (lead.rejection.rejectedBy as any)?.name
                        : null) ||
                      assignedAgentName}
                  </span>
                </div>

                <div>
                  <span className="font-semibold text-slate-700 uppercase text-[10px] block">
                    Rejection Date &amp; Time
                  </span>
                  <span className="font-bold text-slate-900">
                    {lead.rejection?.rejectedAt
                      ? new Date(lead.rejection.rejectedAt).toLocaleString(
                          "en-IN",
                        )
                      : new Date(lead.updatedAt).toLocaleString("en-IN")}
                  </span>
                </div>
              </div>

              {lead.rejection?.remarks && (
                <div className="pt-2 text-xs border-t border-slate-200/60 min-w-0">
                  <span className="font-semibold text-slate-700 uppercase text-[10px] block mb-0.5">
                    Remarks / Context:
                  </span>
                  <p className="text-slate-900 bg-white/80 p-2.5 rounded-lg border border-slate-200 leading-relaxed font-medium whitespace-pre-wrap break-words">
                    {lead.rejection.remarks}
                  </p>
                </div>
              )}
            </div>
          );
        })()}

      {/* -----------------------------------------------------------------------
       * Section 2: Complete Original Enquiry Card (Displaying All Saved Fields)
       * --------------------------------------------------------------------- */}
      <div className="bg-surface-card border border-edge rounded-card shadow-xs overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 bg-slate-50/80 border-b border-edge flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <Building className="w-4 h-4 text-brand-primary shrink-0" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-content-primary">
              Enquiry Profile
            </h2>
          </div>
          <span className="text-[11px] text-content-muted min-w-0 break-words">
            Created: {new Date(lead.createdAt).toLocaleString("en-IN")}
          </span>
        </div>

        <div className="p-4 sm:p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 text-xs">
            {/* 1. Customer Name */}
            {renderDetail(
              "name",
              <p className="font-bold text-content-primary text-sm flex items-start sm:items-center gap-1.5 min-w-0 break-words">
                <User className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5 sm:mt-0" />
                <span className="min-w-0 break-words">{lead.name}</span>
              </p>,
            )}

            {/* 2. Full Mobile Number (Unmasked for Authorized Employee) */}

            <div className="space-y-1 min-w-0">
              <span className="font-semibold text-content-muted uppercase tracking-wider text-[10px]">
                Phone Number
              </span>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowPhoneOptions((prev) => !prev)}
                  className="flex items-center gap-1.5 min-h-[40px] text-brand-primary font-mono font-bold text-sm"
                  disabled={!contactLinks.isValid}
                >
                  <PhoneCall className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  {lead?.mobile || "No phone number"}
                </button>

                {showPhoneOptions &&
                  contactLinks.isValid &&
                  contactLinks.telHref &&
                  contactLinks.whatsappHref && (
                    <div className="absolute left-0 top-full mt-1 z-50 w-40 rounded-lg border bg-white shadow-lg p-2">
                      {/* Call: Opens native phone dialer */}
                      <a
                        href={contactLinks.telHref}
                        onClick={() => setShowPhoneOptions(false)}
                        className="flex items-center gap-2 min-h-[40px] px-3 rounded-md hover:bg-gray-100 text-sm"
                      >
                        <PhoneCall className="w-4 h-4 text-emerald-600" />
                        Call
                      </a>

                      {/* WhatsApp: Opens WhatsApp chat */}
                      <a
                        href={contactLinks.whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setShowPhoneOptions(false)}
                        className="flex items-center gap-2 min-h-[40px] px-3 rounded-md hover:bg-gray-100 text-sm"
                      >
                        <MessageCircle className="w-4 h-4 text-green-600" />
                        WhatsApp
                      </a>
                    </div>
                  )}
              </div>
            </div>

            {/* 3. Email Address */}
            {renderDetail(
              "email",
              <p className="font-medium text-content-primary flex items-start sm:items-center gap-1.5 min-w-0">
                <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5 sm:mt-0" />
                {lead.email ? (
                  <a
                    href={`mailto:${lead.email}`}
                    className="inline-flex items-center min-h-[36px] sm:min-h-0 text-brand-primary hover:underline break-all min-w-0"
                  >
                    {lead.email}
                  </a>
                ) : (
                  <span className="text-content-muted italic">
                    Not provided
                  </span>
                )}
              </p>,
            )}

            {/* 4. Customer Preferred Contact Method (PROMINENT & LOCKED) */}
            <div className="space-y-1 min-w-0">
              <span className="font-semibold text-content-muted uppercase tracking-wider text-[10px] flex items-center gap-1">
                Customer Preference
                <Lock className="w-3 h-3 text-slate-400 shrink-0" />
              </span>
              <div>
                {lead.preferredContactMethod ? (
                  <span className="inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold bg-blue-50 text-brand-primary border border-blue-200 max-w-full break-words">
                    {lead.preferredContactMethod === "WHATSAPP" && (
                      <MessageSquare className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    )}
                    {lead.preferredContactMethod === "EMAIL" && (
                      <Mail className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    )}
                    {lead.preferredContactMethod === "CALL" && (
                      <PhoneCall className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    )}
                    <span>{lead.preferredContactMethod}</span>
                    <span className="text-[10px] text-slate-500 font-normal ml-0.5">
                      (Original)
                    </span>
                  </span>
                ) : (
                  <span className="text-content-muted italic">
                    Not provided
                  </span>
                )}
              </div>
            </div>

            {/* 5. Project Name */}
            {renderDetail(
              "projectName",
              <p className="font-semibold text-content-primary break-words">
                {lead.projectName || (
                  <span className="text-content-muted italic">
                    Not provided
                  </span>
                )}
              </p>,
            )}

            {/* 5B. Unit Type */}
            {renderDetail(
              "unitType",
              <p className="font-semibold text-content-primary break-words">
                {lead.unitType || (
                  <span className="text-content-muted italic">
                    Not provided
                  </span>
                )}
              </p>,
            )}

            {/* 6. Requirement / Property Type */}
            {renderDetail(
              "requirement",
              <p className="font-semibold text-content-primary break-words">
                {lead.requirement || (
                  <span className="text-content-muted italic">
                    Not provided
                  </span>
                )}
              </p>,
            )}

            {/* 7. Budget Range */}
            {renderDetail(
              "budget",
              <p className="font-semibold text-content-primary flex items-center gap-1 min-w-0 break-words">
                <IndianRupee className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                {lead.budgetMin != null || lead.budgetMax != null ? (
                  <span className="min-w-0 break-words">
                    {formatCurrency(lead.budgetMin)} -{" "}
                    {formatCurrency(lead.budgetMax)}
                  </span>
                ) : (
                  <span className="text-content-muted italic">
                    Not provided
                  </span>
                )}
              </p>,
            )}

            {/* 8. Preferred Timing */}
            {renderDetail(
              "preferredContactTiming",
              <p className="font-medium text-content-primary flex items-center gap-1 min-w-0 break-words">
                <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                {lead.preferredContactTiming ? (
                  <span className="min-w-0 break-words">
                    {lead.preferredContactTiming}
                  </span>
                ) : (
                  <span className="text-content-muted italic">
                    Not provided
                  </span>
                )}
              </p>,
            )}

            {renderDetail(
              "source",
              <span className="flex items-center gap-1.5 flex-wrap break-words">
                <Tag className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                {isAutomationEnquiry(lead) ? (
                  <AutomationSourceBadge lead={lead} />
                ) : (
                  <span className="min-w-0">
                    {lead.source
                      ? formatLeadSourceLabel(lead.source)
                      : "Not provided"}
                  </span>
                )}
              </span>,
            )}

            {isAutomationEnquiry(lead) && lead.automationMetadata && (
              <div
                data-testid="lead-details-automation-info"
                className="sm:col-span-2 lg:col-span-3 rounded-xl border border-indigo-200/70 bg-indigo-50/40 p-3 text-xs flex flex-wrap gap-x-5 gap-y-1.5"
              >
                <span className="text-indigo-900">
                  <strong className="font-semibold">Source:</strong>{" "}
                  {formatLeadSourceBadgeText(lead)}
                </span>
                {lead.automationMetadata.businessCategory && (
                  <span className="text-slate-700">
                    <strong className="font-semibold">Category:</strong>{" "}
                    {lead.automationMetadata.businessCategory}
                  </span>
                )}
                {resolveAutomationLocationDisplay(lead.automationMetadata)
                  .combined && (
                  <span className="text-slate-700">
                    <strong className="font-semibold">
                      Business Location:
                    </strong>{" "}
                    {
                      resolveAutomationLocationDisplay(lead.automationMetadata)
                        .combined
                    }
                  </span>
                )}
                {lead.automationMetadata.fetchedAt && (
                  <span className="text-slate-700">
                    <strong className="font-semibold">Fetched:</strong>{" "}
                    {formatIstDateTimeDisplay(
                      lead.automationMetadata.fetchedAt,
                    )}
                  </span>
                )}
                {lead.automationMetadata.website &&
                  /^https?:\/\//i.test(lead.automationMetadata.website) && (
                    <a
                      href={lead.automationMetadata.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-blue-600 hover:underline"
                    >
                      Website
                    </a>
                  )}
              </div>
            )}

            {/* 10. Assigned Owner & Reporting Hierarchy */}
            <div className="space-y-1 min-w-0">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-semibold text-content-muted uppercase tracking-wider text-[10px]">
                  {resolveLeadHierarchyDisplay(lead).primaryOwnerLabel ||
                    "Assigned Owner"}
                </span>
                {user?.role === "ADMIN" && (
                  <button
                    type="button"
                    data-testid="admin-lead-details-assign-btn"
                    onClick={() => setIsAdminAssignModalOpen(true)}
                    className="inline-flex items-center gap-1 min-h-[30px] px-2 py-0.5 rounded-md border border-blue-200 bg-blue-50 text-[11px] font-semibold text-brand-primary hover:bg-blue-100 transition-colors cursor-pointer shrink-0"
                  >
                    <RefreshCw className="w-3 h-3 shrink-0" />
                    <span>
                      {lead.assignedTo || lead.assignedToName
                        ? "Reassign"
                        : "Assign"}
                    </span>
                  </button>
                )}
              </div>
              <div className="font-semibold flex items-start gap-1.5 min-w-0">
                <Briefcase className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                {lead.assignedTo || lead.assignedToName ? (
                  <LeadHierarchyDisplay lead={lead} variant="badges" />
                ) : (
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                    Unassigned Queue
                  </span>
                )}
              </div>
            </div>

            {/* 11. Remark */}
            <div className="space-y-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-content-muted uppercase tracking-wider text-[10px]">
                  Remark
                </span>
                {!isEditingRemark && (
                  <button
                    type="button"
                    disabled={
                      !!detailDraft ||
                      savingDetail ||
                      isSavingRemark ||
                      isSaving ||
                      lead.id !== leadId
                    }
                    data-testid="edit-lead-remark-btn"
                    onClick={() => {
                      setRemarkDraft(lead.remark || "");
                      setRemarkEditError(null);
                      setSuccessMessage(null);
                      setIsEditingRemark(true);
                    }}
                    className="inline-flex items-center gap-1 min-h-[36px] px-2 -my-1 sm:min-h-0 sm:px-0 sm:my-0 text-[11px] sm:text-[10px] font-semibold text-brand-primary hover:underline cursor-pointer shrink-0 disabled:opacity-40"
                  >
                    <Pencil className="w-3 h-3 shrink-0" />
                    <span>Edit</span>
                  </button>
                )}
              </div>
              {isEditingRemark ? (
                <div className="space-y-2 pt-0.5">
                  <textarea
                    id="lead-profile-remark-input"
                    aria-label="Remark"
                    rows={2}
                    disabled={isSavingRemark}
                    value={remarkDraft}
                    onChange={(e) => {
                      setRemarkEditError(null);
                      setRemarkDraft(e.target.value);
                    }}
                    placeholder="Enter any additional remarks or important information about this lead..."
                    className="w-full px-2.5 py-1.5 text-xs bg-surface-card border border-edge rounded-lg text-content-primary placeholder:text-content-muted focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary resize-y disabled:opacity-60"
                  />
                  {remarkEditError && (
                    <p role="alert" className="text-[11px] text-status-danger">
                      {remarkEditError}
                    </p>
                  )}
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      onClick={handleSaveRemarkEdit}
                      isLoading={isSavingRemark}
                      data-testid="save-lead-remark-btn"
                      className="min-h-[40px] sm:min-h-0 flex-1 sm:flex-initial justify-center"
                    >
                      Save
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isSavingRemark}
                      onClick={() => {
                        setIsEditingRemark(false);
                        setRemarkDraft(lead.remark || "");
                        setRemarkEditError(null);
                      }}
                      className="min-h-[40px] sm:min-h-0 flex-1 sm:flex-initial justify-center"
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <p
                  data-testid="lead-profile-remark-value"
                  className={
                    lead.remark
                      ? "font-medium text-content-primary whitespace-pre-wrap break-words"
                      : "font-medium text-content-muted italic"
                  }
                >
                  {lead.remark || "Not provided"}
                </p>
              )}
            </div>

            {/* 12. Preferred Location */}
            {renderDetail(
              "preferredLocation",
              <p className="font-medium text-content-primary flex items-center gap-1 min-w-0 break-words">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                {lead.preferredLocation ? (
                  <span className="min-w-0 break-words">
                    {lead.preferredLocation}
                  </span>
                ) : (
                  <span className="text-content-muted italic">
                    Not provided
                  </span>
                )}
              </p>,
            )}
          </div>

          {/* Description / Additional Notes */}
          {lead.description && (
            <div className="mt-4 pt-3 border-t border-edge text-xs min-w-0">
              <span className="font-semibold text-content-muted uppercase tracking-wider text-[10px] block mb-1">
                Client Description / Remarks Submitted:
              </span>
              <p className="text-content-secondary leading-relaxed bg-surface-subtle p-2.5 rounded-lg border border-edge whitespace-pre-wrap break-words">
                {lead.description}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* -----------------------------------------------------------------------
       * Section 2A: Permanent Forward-Only Customer Journey Progress Breadcrumb
       * --------------------------------------------------------------------- */}
      <CustomerJourneyBreadcrumb
        lead={lead}
        userRole={user?.role}
        onCorrected={() => {
          void loadLeadData(false);
        }}
      />

      {/* -----------------------------------------------------------------------
       * Section 2B: Follow-up & Next Action (Inline Management Below Customer Details)
       * --------------------------------------------------------------------- */}
      <div
        data-testid="inline-followup-next-action"
        className="bg-surface-card border border-edge rounded-card shadow-xs overflow-hidden"
      >
        <div className="px-4 sm:px-5 py-3.5 bg-slate-50/80 border-b border-edge flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
            <PhoneCall className="w-4 h-4 text-brand-primary shrink-0" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-content-primary">
              Follow-up &amp; Next Action
            </h2>
            {step1OutcomeMeta && (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border max-w-full break-words ${step1OutcomeMeta.badgeCls}`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${step1OutcomeMeta.dotCls}`}
                />
                <span>{step1OutcomeMeta.label}</span>
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] min-w-0 max-w-full">
            {nextScheduleBadgeText ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-50 text-brand-primary border border-blue-200 font-semibold max-w-full break-words">
                <Calendar className="w-3 h-3 shrink-0" />
                <span>Next: {nextScheduleBadgeText}</span>
              </span>
            ) : (
              <span className="text-content-muted font-medium">
                No upcoming follow-up scheduled
              </span>
            )}
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {/* Active Outcome / Meeting / Site Visit Quick Snapshot */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3 text-xs">
            <div className="p-3 rounded-lg bg-surface-subtle border border-edge min-w-0 break-words">
              <span className="text-[10px] font-bold uppercase tracking-wider text-content-muted block mb-1">
                Current Interaction Outcome
              </span>
              <span className="font-bold text-content-primary block break-words">
                {step1OutcomeMeta?.label || "Not Yet Logged"}
              </span>
            </div>

            <div className="p-3 rounded-lg bg-surface-subtle border border-edge min-w-0 break-words">
              <span className="text-[10px] font-bold uppercase tracking-wider text-content-muted block mb-1">
                Active Scheduled Follow-up
              </span>
              <span className="font-bold text-content-primary block break-words">
                {nextScheduleBadgeText || "Not scheduled"}
              </span>
            </div>

            <div className="p-3 rounded-lg bg-surface-subtle border border-edge min-w-0 break-words">
              <span className="text-[10px] font-bold uppercase tracking-wider text-content-muted block mb-1">
                Scheduled Milestone
              </span>
              {lead.siteVisitPlan?.siteVisitDate &&
              !lead.siteVisitPlan?.isCancelled ? (
                <span className="font-semibold text-indigo-800 block">
                  Site Visit: {lead.siteVisitPlan.siteVisitDate}{" "}
                  {lead.siteVisitPlan.siteVisitTime || ""}{" "}
                  {lead.siteVisitPlan.siteVisitAddress
                    ? `(${lead.siteVisitPlan.siteVisitAddress})`
                    : ""}
                </span>
              ) : lead.meetingPlan?.meetingDate &&
                !lead.meetingPlan?.isCancelled ? (
                <span className="font-semibold text-emerald-800 block">
                  Meeting: {lead.meetingPlan.meetingDate}{" "}
                  {lead.meetingPlan.meetingTime || ""}{" "}
                  {lead.meetingPlan.meetingPlace
                    ? `(${lead.meetingPlan.meetingPlace})`
                    : ""}
                </span>
              ) : (
                <span className="text-content-muted italic">
                  No meeting or site visit planned
                </span>
              )}
            </div>
          </div>

          {lead.isDoNotContact ? (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 font-medium">
              Customer is marked Do Not Contact. New follow-up updates are
              disabled.
            </div>
          ) : isRejectedLead || lead.status === "CLOSED" ? (
            <div className="p-3.5 rounded-lg bg-slate-50 border border-edge text-xs text-content-secondary font-medium">
              This lead is closed ({lead.rejection?.closureType || "CLOSED"}).
              New follow-up updates are disabled.
            </div>
          ) : isDealDoneCompleted ? (
            <div
              data-testid="deal-done-completed-banner"
              className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-1.5"
            >
              <div className="flex items-center gap-2 font-bold text-emerald-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Deal Done — Lead Completed (100%)</span>
              </div>
              <p className="text-[11px] text-emerald-800">
                All customer journey stages have been completed and locked. This
                lead now resides in Completed Deals with full interaction
                history preserved below.
              </p>
              {lead.dealDone?.confirmedAt && (
                <p
                  data-testid="lead-deal-completion-time"
                  className="text-[11px] font-semibold text-emerald-900 pt-0.5"
                >
                  Deal Completion Date &amp; Time (IST):{" "}
                  {formatIstDateTimeDisplay(lead.dealDone.confirmedAt)}
                  {lead.dealDone.submittedAt &&
                    formatIstDateTimeDisplay(lead.dealDone.submittedAt) !==
                      formatIstDateTimeDisplay(lead.dealDone.confirmedAt) && (
                      <span className="block font-normal text-emerald-800">
                        Recorded / Submitted (IST):{" "}
                        {formatIstDateTimeDisplay(lead.dealDone.submittedAt)}
                      </span>
                    )}
                </p>
              )}
            </div>
          ) : (
            <FollowUpUpdateForm
              lead={inlineFollowUpLead}
              taskId={nextPendingFollowUp?._id}
              resetKey={`${lead.id}-${lead.updatedAt}-${lead.lastFollowUpOutcome || ""}-${lead.journeyProgress ?? 0}-${nextPendingFollowUp?._id || "none"}`}
              inlineMode={true}
              submitLabel={
                nextPendingFollowUp ? "Update Follow-up" : "Set Follow-up"
              }
              initialChannel={
                lead.preferredContactMethod === "WHATSAPP" ||
                lead.preferredContactMethod === "EMAIL"
                  ? lead.preferredContactMethod
                  : "CALL"
              }
              initialOutcome={
                stageWiseOutcomeState.nextEligibleOutcome || "CONNECTED"
              }
              initialNextFollowUpDate={
                (lead.nextFollowUpDate as string | undefined) ||
                nextPendingFollowUp?.followUpDate
              }
              initialNextFollowUpTime={
                lead.nextFollowUpTime || nextPendingFollowUp?.followUpTime
              }
              initialMeetingDetails={
                lead.meetingPlan && !lead.meetingPlan.isCancelled
                  ? lead.meetingPlan
                  : null
              }
              initialSiteVisitDetails={
                lead.siteVisitPlan && !lead.siteVisitPlan.isCancelled
                  ? lead.siteVisitPlan
                  : null
              }
              availableManagers={managers}
              onLogged={() => {
                void loadLeadData(false);
              }}
            />
          )}
        </div>
      </div>

      {/* -----------------------------------------------------------------------
       * Section 2C: Previous Follow-up History (Immediately Below Follow-up Section)
       * --------------------------------------------------------------------- */}
      <PreviousFollowUpHistorySection
        historyList={historyList}
        activityList={activityList}
        activityTotal={activityTotal}
        isLoadingMoreActivities={isLoadingMoreActivities}
        onLoadMoreActivities={handleLoadMoreActivities}
      />

      {/* -----------------------------------------------------------------------
       * Mark Lead as Rejected / Lost Modal Dialog
       * --------------------------------------------------------------------- */}
      {isRejectDialogOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-edge rounded-card shadow-dropdown max-w-lg w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 animate-in fade-in zoom-in-95 duration-150 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-red-100 text-red-700 rounded-lg shrink-0">
                <XCircle className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-bold text-slate-900">
                  Mark Lead as Rejected / Lost
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Record the customer&apos;s rejection reason for &ldquo;
                  <strong>{lead.name}</strong>&rdquo;. This action will archive
                  the lead and remove it from the active sales pipeline.
                </p>
              </div>
            </div>

            {rejectError && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-700 font-medium">
                {rejectError}
              </div>
            )}

            {/* Current Stage Indicator */}
            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs flex items-center justify-between">
              <span className="text-slate-600 font-medium">
                Current Workflow Stage:
              </span>
              <span className="font-bold text-brand-primary">
                {resolveLeadDisplayStageMeta(lead).label}
              </span>
            </div>

            {/* Predefined Reason Selection */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Mandatory Rejection Reason *
              </label>
              <select
                id="reject-reason"
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-lg text-xs text-slate-900 focus:ring-1 focus:ring-red-500 bg-white"
              >
                {PREDEFINED_REJECTION_REASONS.map((reason) => (
                  <option key={reason} value={reason}>
                    {reason}
                  </option>
                ))}
              </select>
            </div>

            {/* Additional Remarks */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Remarks{" "}
                <span className="text-red-600 font-bold">
                  * Mandatory remarks required (Mandatory for &apos;Other&apos;
                  and all reasons)
                </span>
              </label>
              <textarea
                id="reject-remarks"
                rows={3}
                value={rejectionRemarks}
                onChange={(e) => setRejectionRemarks(e.target.value)}
                placeholder="Please explain the specific reason why this customer decided not to proceed..."
                className="w-full p-2.5 border border-slate-300 rounded-lg text-xs text-slate-900 focus:ring-1 focus:ring-red-500"
              />
            </div>

            {/* Confirmation Checkbox */}
            <div className="p-3 bg-red-50/60 border border-red-200 rounded-lg">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  id="reject-confirmed"
                  type="checkbox"
                  checked={isRejectionConfirmed}
                  onChange={(e) => setIsRejectionConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded-sm border-red-300 text-red-600 focus:ring-red-500"
                />
                <div>
                  <span className="text-xs font-bold text-red-950 block">
                    I confirm that this lead is lost and should be marked as
                    Rejected / Lost *
                  </span>
                  <span className="text-[11px] text-red-700 block mt-0.5">
                    This lead will be excluded from the active sales pipeline
                    and cannot be marked Deal Done without authorized recovery.
                  </span>
                </div>
              </label>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setIsRejectDialogOpen(false);
                  setRejectError(null);
                }}
                disabled={isSaving}
                className="w-full sm:w-auto min-h-[40px]"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                variant="primary"
                onClick={handleRejectLead}
                disabled={
                  isSaving ||
                  !rejectionReason ||
                  !rejectionRemarks.trim() ||
                  !isRejectionConfirmed
                }
                className="w-full sm:w-auto min-h-[40px] bg-red-600 hover:bg-red-700 text-white"
              >
                {isSaving ? "Submitting..." : "Confirm Rejection"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* -----------------------------------------------------------------------
       * REQ-36: Deal Lost Modal Dialog
       * --------------------------------------------------------------------- */}
      {isDealLostDialogOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-edge rounded-card shadow-dropdown max-w-md w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 animate-in fade-in zoom-in-95 duration-150 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-amber-50 text-amber-600 rounded-lg shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-bold text-slate-900">
                  Mark Opportunity as Deal Lost
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Record that deal negotiations for &ldquo;
                  <strong>{lead.name}</strong>&rdquo; have concluded without
                  closure. Associated follow-up tasks will be safely cancelled.
                </p>
              </div>
            </div>

            {dealLostError && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-700 font-medium">
                {dealLostError}
              </div>
            )}

            {/* Current Stage Indicator */}
            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs flex items-center justify-between">
              <span className="text-slate-600 font-medium">
                Current Workflow Stage:
              </span>
              <span className="font-bold text-brand-primary">
                {resolveLeadDisplayStageMeta(lead).label}
              </span>
            </div>

            {/* Predefined Deal Lost Reason Selection */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Mandatory Deal Lost Reason *
              </label>
              <select
                id="deal-lost-reason"
                value={dealLostReason}
                onChange={(e) => setDealLostReason(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-lg text-xs text-slate-900 focus:ring-1 focus:ring-amber-500 bg-white"
              >
                {DEAL_LOST_REASONS.map((reason) => (
                  <option key={reason} value={reason}>
                    {reason}
                  </option>
                ))}
              </select>
            </div>

            {/* Mandatory Remarks */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Remarks{" "}
                <span className="text-amber-700 font-bold">
                  * Mandatory remarks required
                </span>
              </label>
              <textarea
                id="deal-lost-remarks"
                rows={3}
                value={dealLostRemarks}
                onChange={(e) => setDealLostRemarks(e.target.value)}
                placeholder="Explain why the deal was lost (e.g., competitor pricing, loan rejection, customer requirements changed)..."
                className="w-full p-2.5 border border-slate-300 rounded-lg text-xs text-slate-900 focus:ring-1 focus:ring-amber-500"
              />
            </div>

            {/* Confirmation Checkbox */}
            <div className="p-3 bg-amber-50/60 border border-amber-200 rounded-lg">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  id="deal-lost-confirmed"
                  type="checkbox"
                  checked={isDealLostConfirmed}
                  onChange={(e) => setIsDealLostConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded-sm border-amber-300 text-amber-600 focus:ring-amber-500"
                />
                <div>
                  <span className="text-xs font-bold text-amber-950 block">
                    I confirm that this opportunity should be marked as Deal
                    Lost *
                  </span>
                  <span className="text-[11px] text-amber-700 block mt-0.5">
                    This lead will be closed and removed from active pipeline
                    tracking.
                  </span>
                </div>
              </label>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setIsDealLostDialogOpen(false);
                  setDealLostError(null);
                }}
                disabled={isSaving}
                className="w-full sm:w-auto min-h-[40px]"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                variant="primary"
                onClick={handleDealLost}
                disabled={
                  isSaving ||
                  !dealLostReason ||
                  !dealLostRemarks.trim() ||
                  !isDealLostConfirmed
                }
                className="w-full sm:w-auto min-h-[40px] bg-amber-600 hover:bg-amber-700 text-white"
              >
                {isSaving ? "Submitting..." : "Confirm Deal Lost"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Admin Delete Lead Confirmation Dialog */}
      {isDeleteDialogOpen && lead && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-surface-card border border-edge rounded-card shadow-dropdown max-w-sm w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 mb-3">
              <div className="p-2.5 rounded-xl shrink-0 bg-red-50 text-status-danger">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-content-primary">
                  Delete Lead Permanently?
                </h3>
                <span className="text-xs text-content-muted font-mono">
                  {lead.id || lead.name}
                </span>
              </div>
            </div>

            <p className="text-xs text-content-secondary leading-relaxed mb-5">
              Are you sure you want to permanently delete lead{" "}
              <strong className="text-content-primary">{lead.name}</strong>? All
              associated follow-up tasks and activity records will be deleted.
              This action cannot be undone.
            </p>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setIsDeleteDialogOpen(false)}
                disabled={isDeletingLead}
                className="w-full sm:w-auto min-h-[40px]"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                variant="danger"
                isLoading={isDeletingLead}
                onClick={handleDeleteLead}
                className="w-full sm:w-auto min-h-[40px]"
              >
                Confirm Delete
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* -----------------------------------------------------------------------
       * REQ-38: Enable Do Not Contact (DNC) Modal Dialog
       * --------------------------------------------------------------------- */}
      {isDncDialogOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs overflow-y-auto"
          role="dialog"
          aria-modal="true"
          data-testid="enable-dnc-modal"
        >
          <div className="bg-white border border-edge rounded-card shadow-dropdown max-w-md w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 animate-in fade-in zoom-in-95 duration-150 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-red-100 text-red-600 rounded-lg shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-bold text-slate-900">
                  Mark Customer as Do Not Contact (DNC)
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Activating DNC applies at the customer level ({lead?.mobile}).
                  All customer communication channels (Call, WhatsApp, Email,
                  Meeting, Site Visit) and follow-up reminders will be strictly
                  blocked. Active follow-up tasks will be automatically
                  cancelled.
                </p>
              </div>
            </div>

            {dncError && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-700 font-medium">
                {dncError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Predefined DNC Reason <span className="text-red-500">*</span>
              </label>
              <select
                value={dncReason}
                onChange={(e) => setDncReason(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-lg text-xs text-slate-900 focus:ring-1 focus:ring-red-500 bg-white"
                data-testid="dnc-reason-select"
              >
                {DNC_ACTIVATION_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {DNC_ACTIVATION_REASON_LABELS[r] || r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mandatory Remarks <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={3}
                value={dncRemarks}
                onChange={(e) => setDncRemarks(e.target.value)}
                placeholder="Explain the circumstances of the DNC request (e.g., customer called and specifically requested no further sales calls)..."
                className="w-full p-2.5 border border-slate-300 rounded-lg text-xs text-slate-900 focus:ring-1 focus:ring-red-500"
                data-testid="dnc-remarks-input"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setIsDncDialogOpen(false);
                  setDncError(null);
                }}
                disabled={isSaving}
                className="w-full sm:w-auto min-h-[40px]"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                variant="primary"
                onClick={handleEnableDnc}
                disabled={isSaving || !dncReason || !dncRemarks.trim()}
                className="w-full sm:w-auto min-h-[40px] bg-red-600 hover:bg-red-700 text-white"
                data-testid="confirm-enable-dnc-btn"
              >
                {isSaving ? "Submitting..." : "Confirm Do Not Contact"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* -----------------------------------------------------------------------
       * REQ-38: Revoke Do Not Contact (DNC) Modal Dialog
       * --------------------------------------------------------------------- */}
      {isRevokeDncDialogOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs overflow-y-auto"
          role="dialog"
          aria-modal="true"
          data-testid="revoke-dnc-modal"
        >
          <div className="bg-white border border-edge rounded-card shadow-dropdown max-w-md w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 animate-in fade-in zoom-in-95 duration-150 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-emerald-100 text-emerald-600 rounded-lg shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-bold text-slate-900">
                  Revoke Do Not Contact Restriction
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Revoking DNC removes communication blocks for customer (
                  {lead?.mobile}). Previously cancelled tasks will not be
                  reopened; you may schedule fresh follow-ups once revoked.
                  Authorized for Team Leaders, Managers, and Admins only.
                </p>
              </div>
            </div>

            {revokeDncError && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-700 font-medium">
                {revokeDncError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Revocation Reason <span className="text-emerald-600">*</span>
              </label>
              <select
                value={revokeDncReason}
                onChange={(e) => setRevokeDncReason(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-lg text-xs text-slate-900 focus:ring-1 focus:ring-emerald-500 bg-white"
                data-testid="revoke-dnc-reason-select"
              >
                {DNC_REVOCATION_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {DNC_REVOCATION_REASON_LABELS[r] || r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mandatory Remarks <span className="text-emerald-600">*</span>
              </label>
              <textarea
                rows={3}
                value={revokeDncRemarks}
                onChange={(e) => setRevokeDncRemarks(e.target.value)}
                placeholder="Explain the reason for revoking DNC (e.g., customer called back and renewed consent to be contacted)..."
                className="w-full p-2.5 border border-slate-300 rounded-lg text-xs text-slate-900 focus:ring-1 focus:ring-emerald-500"
                data-testid="revoke-dnc-remarks-input"
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setIsRevokeDncDialogOpen(false);
                  setRevokeDncError(null);
                }}
                disabled={isSaving}
                className="w-full sm:w-auto min-h-[40px]"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                variant="primary"
                onClick={handleRevokeDnc}
                disabled={
                  isSaving || !revokeDncReason || !revokeDncRemarks.trim()
                }
                className="w-full sm:w-auto min-h-[40px] bg-emerald-600 hover:bg-emerald-700 text-white"
                data-testid="confirm-revoke-dnc-btn"
              >
                {isSaving ? "Submitting..." : "Confirm Revocation"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {user?.role === "ADMIN" && isAdminAssignModalOpen && lead && (
        <AssignLeadModal
          isOpen={isAdminAssignModalOpen}
          onClose={() => setIsAdminAssignModalOpen(false)}
          selectedLeads={[lead]}
          currentUser={user}
          isReassignment={Boolean(lead.assignedTo || lead.assignedToName)}
          onSuccess={() => {
            setIsAdminAssignModalOpen(false);
            void loadLeadData(false);
            showSuccessPopup("Lead assignment updated successfully.");
          }}
        />
      )}
    </div>
  );
};
