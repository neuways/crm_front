/**
 * Nueways CRM - New Lead Enquiry Modal Component
 *
 * Provides a responsive, accessible dialog for sales agents to register
 * new prospect enquiries with real-time validation, duplicate detection
 * handling (HTTP 409), and explicit demonstration mode isolation.
 */

import React, { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  X,
  Plus,
  AlertTriangle,
  CheckCircle2,
  Phone,
  Mail,
  User,
  Building,
  MapPin,
  Clock,
  FileText,
  ShieldAlert,
  Users,
  Flag,
  Loader2,
} from "lucide-react";
import { Button } from "../../../components/ui/Button.js";
import { BudgetAmountInput } from "../../../components/ui/BudgetAmountInput.js";
import {
  CatalogueOption,
  SearchableCatalogueSelect,
} from "../../../components/ui/SearchableCatalogueSelect.js";
import {
  formatBudgetRangeINR,
  validateBudgetRange,
} from "../../../utils/budgetFormatter.js";
import { enquiryService } from "../../../services/enquiry.service.js";
import { userService } from "../../../services/user.service.js";
import {
  DEFAULT_PROJECT_OPTIONS,
  DEFAULT_UNIT_TYPE_OPTIONS,
  propertyMappingService,
} from "../../../services/property-mapping.service.js";
import { marketingManagerService } from "../../../services/marketing-manager.service.js";
import { useAuth } from "../../../context/AuthContext.js";
import {
  ApiResponse,
  CreateEnquiryData,
  CreateEnquiryInput,
  DEFAULT_LEAD_SOURCE,
  DuplicateLeadSummary,
  DuplicateResponseCode,
  IEnquiry,
  DuplicateType,
  LEAD_SOURCE_OPTIONS,
  MatchedEnquirySummary,
  PendingDuplicateSummary,
  PreferredContactMethod,
  PreviousEnquirySummary,
  formatLeadSourceLabel,
} from "../../../types/enquiry.types.js";
import {
  showActiveLeadSweetAlert,
  showDealDoneSweetAlert,
  showDncSweetAlert,
  showDuplicateAddedSuccessToast,
  showIdentityConflictSweetAlert,
  showInactiveLeadSweetAlert,
  showPendingDuplicateExistsSweetAlert,
} from "../../../utils/duplicateSweetAlert.js";
import {
  ProjectOptionItem,
  UnitTypeOptionItem,
} from "../../../types/property-mapping.types.js";
import { EmployeeProfile } from "../../../types/user.types.js";
import { NewLeadItem } from "../types/dashboard.types.js";
import { maskPhoneNumber } from "../../../utils/phone.js";

export interface NewEnquiryModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDemoMode?: boolean;
  onEnquiryCreated: (lead: NewLeadItem, rawEnquiry?: IEnquiry) => void;
  initialData?:
    | Partial<FormState>
    | (Partial<IEnquiry> & { name?: string; mobile?: string })
    | null;
}

export const PREFERRED_TIMING_OPTIONS = [
  "Morning (9 AM – 12 PM)",
  "Afternoon (12 PM – 3 PM)",
  "Evening (3 PM – 6 PM)",
  "Evening (6 PM – 9 PM)",
  "Anytime",
] as const;

export const OTHER_TIMING_OPTION = "Other (Enter Manually)";

export const matchPredefinedTiming = (timing?: string | null): string | null => {
  if (!timing) return null;
  const normalized = timing.replace(/[-–—]/g, "–").trim().toLowerCase();
  for (const opt of PREFERRED_TIMING_OPTIONS) {
    if (opt.replace(/[-–—]/g, "–").trim().toLowerCase() === normalized) {
      return opt;
    }
  }
  return null;
};

interface FormState {
  name: string;
  mobile: string;
  email: string;
  projectName: string;
  unitType: string;
  preferredLocation: string;
  requirement: string;
  budgetMin: string;
  budgetMax: string;
  source: string;
  preferredContactMethod: "" | PreferredContactMethod;
  preferredContactTiming: string;
  remark: string;
  description: string;
}

const initialFormState: FormState = {
  name: "",
  mobile: "",
  email: "",
  projectName: "",
  unitType: "",
  preferredLocation: "",
  requirement: "",
  budgetMin: "",
  budgetMax: "",
  source: DEFAULT_LEAD_SOURCE,
  preferredContactMethod: "CALL",
  preferredContactTiming: "Morning (9 AM – 12 PM)",
  remark: "",
  description: "",
};

const buildFormStateFromInitialData = (
  initialData?: NewEnquiryModalProps["initialData"],
): FormState => {
  if (!initialData) return initialFormState;
  return {
    name: initialData.name || "",
    mobile: initialData.mobile || "",
    email: initialData.email || "",
    projectName: initialData.projectName || "",
    unitType: (initialData as any).unitType || "",
    preferredLocation: initialData.preferredLocation || "",
    requirement: initialData.requirement || "",
    budgetMin:
      initialData.budgetMin !== undefined && initialData.budgetMin !== null
        ? String(initialData.budgetMin)
        : "",
    budgetMax:
      initialData.budgetMax !== undefined && initialData.budgetMax !== null
        ? String(initialData.budgetMax)
        : "",
    source: initialData.source || DEFAULT_LEAD_SOURCE,
    preferredContactMethod:
      (initialData.preferredContactMethod as any) || "CALL",
    preferredContactTiming:
      initialData.preferredContactTiming || "Morning (9 AM – 12 PM)",
    remark: (initialData as any).remark || "",
    description: initialData.description || "",
  };
};

export const NewEnquiryModal: React.FC<NewEnquiryModalProps> = ({
  isOpen,
  onClose,
  onEnquiryCreated,
  initialData,
}) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const role = user?.role || "SALES";

  const [formData, setFormData] = useState<FormState>(() =>
    buildFormStateFromInitialData(initialData),
  );
  const [selectedTimingOption, setSelectedTimingOption] = useState<string>(() => {
    const matched = matchPredefinedTiming(initialFormState.preferredContactTiming);
    return matched || initialFormState.preferredContactTiming || PREFERRED_TIMING_OPTIONS[0];
  });
  const [manualTimingValue, setManualTimingValue] = useState<string>("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [budgetInvalidErrors, setBudgetInvalidErrors] = useState<{
    budgetMin?: string;
    budgetMax?: string;
  }>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  // Assignment states based on user role
  const [adminAssignOption, setAdminAssignOption] = useState<
    "ROUND_ROBIN" | "MANUAL"
  >("ROUND_ROBIN");
  const [adminSelectedEmployeeId, setAdminSelectedEmployeeId] =
    useState<string>("");
  const [managerAssignOption, setManagerAssignOption] = useState<
    "SELF" | "TEAM_MEMBER"
  >("SELF");
  const [managerSelectedAgentId, setManagerSelectedAgentId] =
    useState<string>("");

  const [eligibleEmployees, setEligibleEmployees] = useState<EmployeeProfile[]>(
    [],
  );
  const [managerTeamAgents, setManagerTeamAgents] = useState<
    { id: string; name: string; email: string; role?: string }[]
  >([]);
  const [projectOptions, setProjectOptions] = useState<CatalogueOption[]>(() =>
    DEFAULT_PROJECT_OPTIONS.map((name, idx) => ({
      id: `default-${idx + 1}`,
      label: name,
      isDefault: true,
    })),
  );
  const [isLoadingProjects, setIsLoadingProjects] = useState<boolean>(false);
  const [projectsError, setProjectsError] = useState<string | null>(null);
  const [unitTypeOptions, setUnitTypeOptions] = useState<CatalogueOption[]>(() =>
    DEFAULT_UNIT_TYPE_OPTIONS.map((label, idx) => ({
      id: `default-unit-${idx + 1}`,
      label,
      isDefault: true,
    })),
  );
  const [isLoadingUnits, setIsLoadingUnits] = useState<boolean>(false);
  const [unitsError, setUnitsError] = useState<string | null>(null);

  const loadProjectOptions = useCallback(async () => {
    setIsLoadingProjects(true);
    setProjectsError(null);
    try {
      const res = await propertyMappingService.listProjectOptions();
      if (res.success && Array.isArray(res.data?.options)) {
        setProjectOptions(
          res.data.options.map((p: ProjectOptionItem) => ({
            id: p.id,
            label: p.propertyName,
            isDefault: p.isDefault,
          })),
        );
      } else {
        setProjectsError(res.message || "Unable to load project options.");
      }
    } catch (err: unknown) {
      setProjectsError(
        err instanceof Error ? err.message : "Unable to load project options.",
      );
    } finally {
      setIsLoadingProjects(false);
    }
  }, []);

  const loadUnitTypeOptions = useCallback(async () => {
    setIsLoadingUnits(true);
    setUnitsError(null);
    try {
      const res = await propertyMappingService.listUnitTypeOptions();
      if (res.success && Array.isArray(res.data?.options)) {
        setUnitTypeOptions(
          res.data.options.map((u: UnitTypeOptionItem) => ({
            id: u.id,
            label: u.label,
            isDefault: u.isDefault,
          })),
        );
      } else {
        setUnitsError(res.message || "Unable to load unit types.");
      }
    } catch (err: unknown) {
      setUnitsError(
        err instanceof Error ? err.message : "Unable to load unit types.",
      );
    } finally {
      setIsLoadingUnits(false);
    }
  }, []);

  const handleCreateCustomProject = useCallback(async (rawName: string) => {
    const res = await propertyMappingService.createProjectOption(rawName);
    if (!res.success || !res.data?.option) {
      return { success: false, message: res.message || "Failed to save custom project." };
    }
    const saved = res.data.option;
    setProjectOptions((prev) => {
      const norm = saved.propertyName.trim().replace(/\s+/g, " ").toLowerCase();
      if (prev.some((o) => o.label.trim().replace(/\s+/g, " ").toLowerCase() === norm)) {
        return prev;
      }
      return [...prev, { id: saved.id, label: saved.propertyName, isDefault: saved.isDefault }];
    });
    return { success: true, value: saved.propertyName, message: res.message };
  }, []);

  const handleCreateCustomUnitType = useCallback(async (rawLabel: string) => {
    const res = await propertyMappingService.createUnitTypeOption(rawLabel);
    if (!res.success || !res.data?.option) {
      return { success: false, message: res.message || "Failed to save custom unit type." };
    }
    const saved = res.data.option;
    setUnitTypeOptions((prev) => {
      const norm = saved.label.trim().replace(/\s+/g, " ").toLowerCase();
      if (prev.some((o) => o.label.trim().replace(/\s+/g, " ").toLowerCase() === norm)) {
        return prev;
      }
      return [...prev, { id: saved.id, label: saved.label, isDefault: saved.isDefault }];
    });
    return { success: true, value: saved.label, message: res.message };
  }, []);

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<boolean>(false);
  const [createdSummary, setCreatedSummary] = useState<{
    name: string;
    ref: string;
    isUnassigned?: boolean;
    assigneeName?: string;
  } | null>(null);

  // Fetch sanitized project & unit options for ALL 5 roles + role-relevant assignment pools
  useEffect(() => {
    if (!isOpen) return;

    void loadProjectOptions();
    void loadUnitTypeOptions();

    if (role === "MARKETING_MANAGER") {
      marketingManagerService
        .getHierarchyOptions()
        .then((res) => {
          if (res.success && res.data) {
            const combined = [
              ...(res.data.managers || []),
              ...(res.data.teamLeaders || []),
              ...(res.data.salesAgents || []),
            ].map((e) => ({
              id: e.id,
              name: e.name,
              email: "",
              role: e.role,
              isActive: e.isActive !== false,
              mustChangePassword: false,
              hasGoogleLinked: false,
              createdAt: "",
            })) as EmployeeProfile[];
            setEligibleEmployees(combined);
          }
        })
        .catch(() => {});
      return;
    }

    if (role === "ADMIN") {
      userService
        .listEmployees()
        .then((res) => {
          if (res.success && res.data) {
            const activeEmployees = res.data.filter(
              (e) =>
                e.isActive &&
                (e.role === "SALES" ||
                  e.role === "TEAM_LEADER" ||
                  e.role === "MANAGER"),
            );
            setEligibleEmployees(activeEmployees);
          }
        })
        .catch(() => {});
    } else if (role === "MANAGER" || role === "TEAM_LEADER") {
      enquiryService
        .getTeamRoster()
        .then((res) => {
          if (res.success && res.data) {
            const rawAgents = (res.data.agents || [])
              .filter(
                (a) =>
                  a.isAssignedToCurrentManager &&
                  a.isActive !== false &&
                  a.isTeamActive !== false,
              )
              .map((a) => ({
                id: a.id,
                name: a.name,
                email: a.email,
                role: a.role || "SALES",
              }));
            const rawTeamLeaders =
              role === "MANAGER"
                ? (res.data.teamLeaders || [])
                    .filter(
                      (tl) =>
                        tl.isAssignedToCurrentManager &&
                        tl.isActive !== false &&
                        tl.isTeamActive !== false,
                    )
                    .map((tl) => ({
                      id: tl.id,
                      name: tl.name,
                      email: tl.email,
                      role: tl.role || "TEAM_LEADER",
                    }))
                : [];
            const deduped = new Map<
              string,
              { id: string; name: string; email: string; role?: string }
            >();
            for (const item of [...rawTeamLeaders, ...rawAgents]) {
              if (item.id && !deduped.has(item.id)) {
                deduped.set(item.id, item);
              }
            }
            setManagerTeamAgents(Array.from(deduped.values()));
          }
        })
        .catch(() => {});
    }
  }, [isOpen, role]);

  // Synchronize timing dropdown & manual input when modal opens or initialData changes
  useEffect(() => {
    if (!isOpen) return;

    if (initialData) {
      setFormData(buildFormStateFromInitialData(initialData));
      const timing = initialData.preferredContactTiming;
      if (timing) {
        const matched = matchPredefinedTiming(timing);
        if (matched) {
          setSelectedTimingOption(matched);
          setManualTimingValue("");
        } else {
          setSelectedTimingOption(OTHER_TIMING_OPTION);
          setManualTimingValue(timing);
        }
      } else {
        setSelectedTimingOption(PREFERRED_TIMING_OPTIONS[0]);
        setManualTimingValue("");
      }
    } else if (formData.preferredContactTiming) {
      const matched = matchPredefinedTiming(formData.preferredContactTiming);
      if (matched) {
        setSelectedTimingOption(matched);
      } else {
        setSelectedTimingOption(OTHER_TIMING_OPTION);
        setManualTimingValue(formData.preferredContactTiming);
      }
    }
  }, [isOpen, initialData]);

  // Duplicate conflict state & debounced live pre-check guards
  const [isCheckingDuplicate, setIsCheckingDuplicate] = useState<boolean>(false);
  const [duplicateConflict, setDuplicateConflict] = useState<{
    type: DuplicateType;
    responseCode?: DuplicateResponseCode;
    message: string;
    matches: MatchedEnquirySummary[];
    isRedFlag?: boolean;
    hasActiveLead?: boolean;
    isDncRestricted?: boolean;
    previousEnquiry?: PreviousEnquirySummary;
    leadSummary?: DuplicateLeadSummary;
    pendingDuplicate?: PendingDuplicateSummary;
  } | null>(null);

  const dupCheckSeqRef = useRef<number>(0);
  const dupCheckAbortRef = useRef<AbortController | null>(null);
  const lastCheckedContactKeyRef = useRef<string>("");
  const lastPopupContactKeyRef = useRef<string>("");

  const handleResetAndClose = useCallback(() => {
    if (dupCheckAbortRef.current) {
      dupCheckAbortRef.current.abort();
      dupCheckAbortRef.current = null;
    }
    dupCheckSeqRef.current += 1;
    lastCheckedContactKeyRef.current = "";
    lastPopupContactKeyRef.current = "";
    setIsCheckingDuplicate(false);
    setFormData(initialFormState);
    setSelectedTimingOption(PREFERRED_TIMING_OPTIONS[0]);
    setManualTimingValue("");
    setErrors({});
    setBudgetInvalidErrors({});
    setTouched({});
    setSubmitError(null);
    setSubmitSuccess(false);
    setDuplicateConflict(null);
    setCreatedSummary(null);
    setAdminAssignOption("ROUND_ROBIN");
    setAdminSelectedEmployeeId("");
    setManagerAssignOption("SELF");
    setManagerSelectedAgentId("");
    onClose();
  }, [onClose]);

  // Close modal cleanly when Escape key is pressed (unless submitting)
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSubmitting) {
        handleResetAndClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isSubmitting, handleResetAndClose]);

  const handleTimingSelectChange = (
    e: React.ChangeEvent<HTMLSelectElement>,
  ) => {
    const value = e.target.value;
    setSelectedTimingOption(value);
    if (value === OTHER_TIMING_OPTION) {
      handleFieldChange("preferredContactTiming", manualTimingValue);
    } else {
      handleFieldChange("preferredContactTiming", value);
    }
  };

  const handleManualTimingChange = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const value = e.target.value;
    setManualTimingValue(value);
    handleFieldChange("preferredContactTiming", value);
  };

  const handleFieldChange = (field: keyof FormState, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));

    // Live mobile validation after field is touched
    if (field === "mobile" && touched.mobile) {
      const error = validateField(field, value);

      setErrors((prev) => {
        const next = { ...prev };

        if (error) {
          next[field] = error;
        } else {
          delete next[field];
        }

        return next;
      });
    } else if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }

    // Clear global alerts on edit without losing form values
    if (submitError) setSubmitError(null);
    if (duplicateConflict) setDuplicateConflict(null);
    if (field === "mobile" || field === "email") {
      lastCheckedContactKeyRef.current = "";
      lastPopupContactKeyRef.current = "";
    }
  };

  const buildCurrentConfirmPayload = useCallback((): CreateEnquiryInput => {
    const minNum = formData.budgetMin.trim()
      ? Number(formData.budgetMin)
      : undefined;
    const maxNum = formData.budgetMax.trim()
      ? Number(formData.budgetMax)
      : undefined;

    let assignedToId: string | null | undefined = undefined;
    let assignmentMethod: "ROUND_ROBIN" | "MANUAL" | undefined = undefined;
    if (role === "SALES") {
      assignedToId = user?.id;
    } else if (role === "MANAGER" || role === "TEAM_LEADER") {
      assignedToId =
        managerAssignOption === "SELF"
          ? user?.id
          : managerSelectedAgentId || user?.id;
    } else if (role === "ADMIN" || role === "MARKETING_MANAGER") {
      if (adminAssignOption === "ROUND_ROBIN") {
        assignmentMethod = "ROUND_ROBIN";
      } else {
        assignmentMethod = "MANUAL";
        assignedToId = adminSelectedEmployeeId || undefined;
      }
    }

    return {
      name: formData.name.trim() || "Returning Customer",
      mobile: formData.mobile.trim(),
      email: formData.email.trim() ? formData.email.trim() : undefined,
      projectName: formData.projectName.trim()
        ? formData.projectName.trim()
        : undefined,
      unitType: formData.unitType.trim()
        ? formData.unitType.trim()
        : undefined,
      preferredLocation: formData.preferredLocation.trim()
        ? formData.preferredLocation.trim()
        : undefined,
      requirement: formData.requirement.trim()
        ? formData.requirement.trim()
        : undefined,
      budgetMin: minNum,
      budgetMax: maxNum,
      source: formData.source.trim() ? formData.source.trim() : undefined,
      preferredContactMethod: formData.preferredContactMethod || undefined,
      preferredContactTiming: formData.preferredContactTiming.trim()
        ? formData.preferredContactTiming.trim()
        : undefined,
      remark: formData.remark.trim() ? formData.remark.trim() : undefined,
      description: formData.description.trim()
        ? formData.description.trim()
        : undefined,
      assignedToId,
      assignmentMethod,
      confirmAddToDuplicateData: true,
    };
  }, [
    formData,
    role,
    user?.id,
    managerAssignOption,
    managerSelectedAgentId,
    adminAssignOption,
    adminSelectedEmployeeId,
  ]);

  const presentDuplicateSweetAlert = useCallback(
    async (res: ApiResponse<CreateEnquiryData>) => {
      const responseCode =
        res.responseCode || res.data?.responseCode || undefined;
      const leadSummary = res.leadSummary || res.data?.leadSummary;
      const pendingDuplicate =
        res.pendingDuplicate || res.data?.pendingDuplicate;
      const isDncRestricted = Boolean(
        res.isDncRestricted || res.data?.isDncRestricted,
      );
      const requiresConfirmation = Boolean(
        res.requiresConfirmation || res.data?.requiresConfirmation,
      );
      const crossFieldMatches =
        res.crossFieldMatches || res.data?.crossFieldMatches;

      let popupRes: {
        action:
          | "close"
          | "cancel"
          | "confirm_add"
          | "view_lead"
          | "view_duplicate";
        destination?: string;
      } = { action: "close" };

      if (responseCode === "IDENTITY_CONFLICT") {
        popupRes = await showIdentityConflictSweetAlert({
          message:
            res.message ||
            "Submitted contact details conflict with existing records.",
          mobileSummary: crossFieldMatches?.mobileSummary,
          emailSummary: crossFieldMatches?.emailSummary,
        });
      } else if (responseCode === "PENDING_DUPLICATE_EXISTS" && pendingDuplicate) {
        popupRes = await showPendingDuplicateExistsSweetAlert({
          pendingDuplicate,
        });
      } else if (responseCode === "DNC_RESTRICTED" || isDncRestricted) {
        popupRes = await showDncSweetAlert({
          summary: leadSummary,
          requiresConfirmation,
          message: res.message,
        });
      } else if (responseCode === "ACTIVE_LEAD_EXISTS" && leadSummary) {
        popupRes = await showActiveLeadSweetAlert({
          summary: leadSummary,
          message: res.message,
        });
      } else if (
        responseCode === "PREVIOUS_DEAL_COMPLETED" &&
        leadSummary
      ) {
        popupRes = await showDealDoneSweetAlert({
          summary: leadSummary,
        });
      } else if (leadSummary) {
        popupRes = await showInactiveLeadSweetAlert({
          summary: leadSummary,
          message: res.message,
        });
      }

      if (
        popupRes.action === "view_lead" &&
        leadSummary?.canViewExistingLead === true &&
        !leadSummary?.isRestrictedCrossTeam &&
        popupRes.destination
      ) {
        handleResetAndClose();
        navigate(popupRes.destination);
        return;
      }

      if (
        popupRes.action === "view_duplicate" &&
        pendingDuplicate?.canViewDuplicateRecord === true &&
        popupRes.destination
      ) {
        handleResetAndClose();
        navigate(popupRes.destination);
        return;
      }

      if (popupRes.action === "confirm_add") {
        if (!isValidMobileNumber(formData.mobile)) {
          setSubmitError(
            "Enter a valid 10-digit mobile number before adding to Duplicate Data.",
          );
          return;
        }
        setIsSubmitting(true);
        try {
          const confirmPayload = buildCurrentConfirmPayload();
          const confirmRes =
            await enquiryService.confirmAddToDuplicateData(confirmPayload);

          if (
            confirmRes.success &&
            confirmRes.data?.responseCode === "DUPLICATE_ADDED"
          ) {
            await showDuplicateAddedSuccessToast();
            window.dispatchEvent(new CustomEvent("nueways:duplicate-updated"));
            window.dispatchEvent(new CustomEvent("crm:notification-refresh"));
          } else if (
            confirmRes.responseCode === "PENDING_DUPLICATE_EXISTS" ||
            confirmRes.data?.responseCode === "PENDING_DUPLICATE_EXISTS"
          ) {
            const pDup =
              confirmRes.pendingDuplicate || confirmRes.data?.pendingDuplicate;
            if (pDup) {
              const dupChoice = await showPendingDuplicateExistsSweetAlert({
                pendingDuplicate: pDup,
              });
              if (
                pDup.canViewDuplicateRecord === true &&
                dupChoice.action === "view_duplicate" &&
                dupChoice.destination
              ) {
                handleResetAndClose();
                navigate(dupChoice.destination);
              }
            }
          } else if (
            confirmRes.responseCode === "ACTIVE_LEAD_EXISTS" &&
            (confirmRes.leadSummary || confirmRes.data?.leadSummary)
          ) {
            const activeSummary = (confirmRes.leadSummary ||
              confirmRes.data?.leadSummary)!;
            const actChoice = await showActiveLeadSweetAlert({
              summary: activeSummary,
              message: confirmRes.message,
            });
            if (
              activeSummary.canViewExistingLead === true &&
              !activeSummary.isRestrictedCrossTeam &&
              actChoice.action === "view_lead" &&
              actChoice.destination
            ) {
              handleResetAndClose();
              navigate(actChoice.destination);
            }
          } else if (!confirmRes.success) {
            setSubmitError(
              confirmRes.message ||
                "Unable to add duplicate record. Please try again.",
            );
          }
        } finally {
          setIsSubmitting(false);
        }
      }
    },
    [
      buildCurrentConfirmPayload,
      formData.mobile,
      handleResetAndClose,
      navigate,
    ],
  );

  const runDuplicatePreCheck = useCallback(
    async (
      mobileValue: string,
      emailValue: string,
      opts?: { showPopup?: boolean },
    ) => {
      if (!isOpen) {
        return;
      }

      const trimmedMob = mobileValue.trim();
      const trimmedEmail = emailValue.trim();
      const validMob = Boolean(trimmedMob && isValidMobileNumber(trimmedMob));
      const validEmail = Boolean(
        trimmedEmail && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail),
      );

      if (!validMob && !validEmail) {
        return;
      }

      const normDigits = validMob ? trimmedMob.replace(/\D/g, "").slice(-10) : "";
      const normEm = validEmail ? trimmedEmail.toLowerCase() : "";
      const contactKey = `${normDigits}::${normEm}`;

      if (lastCheckedContactKeyRef.current === contactKey) {
        return;
      }

      if (dupCheckAbortRef.current) {
        dupCheckAbortRef.current.abort();
      }
      const abortController = new AbortController();
      dupCheckAbortRef.current = abortController;
      const reqSeq = ++dupCheckSeqRef.current;

      setIsCheckingDuplicate(true);
      try {
        if (role === "MARKETING_MANAGER") {
          // Marketing Manager duplicate check runs strictly server-side on submit with sanitized responses
          setIsCheckingDuplicate(false);
          return;
        }
        const res = await enquiryService.checkDuplicates(
          {
            ...(validMob ? { mobile: trimmedMob } : {}),
            ...(validEmail ? { email: trimmedEmail } : {}),
          },
          { signal: abortController.signal },
        );

        // Ignore stale or aborted responses for older inputs
        if (
          abortController.signal.aborted ||
          reqSeq !== dupCheckSeqRef.current
        ) {
          return;
        }

        lastCheckedContactKeyRef.current = contactKey;

        if (res.isDuplicate) {
          const matchesList: MatchedEnquirySummary[] =
            res.data?.matchedEnquiries &&
            Array.isArray(res.data.matchedEnquiries)
              ? res.data.matchedEnquiries
              : [];
          setDuplicateConflict({
            type: res.duplicateType || "MOBILE_MATCH",
            responseCode: res.responseCode || res.data?.responseCode,
            message:
              res.message ||
              "An existing enquiry matching these contact details was found.",
            matches: matchesList,
            isRedFlag: Boolean(res.isRedFlag || res.data?.isRedFlag),
            hasActiveLead: Boolean(res.hasActiveLead || res.data?.hasActiveLead),
            isDncRestricted: Boolean(
              res.isDncRestricted || res.data?.isDncRestricted,
            ),
            previousEnquiry:
              res.previousEnquiry || res.data?.previousEnquiry,
            leadSummary: res.leadSummary || res.data?.leadSummary,
            pendingDuplicate:
              res.pendingDuplicate || res.data?.pendingDuplicate,
          });

          if (
            opts?.showPopup !== false &&
            lastPopupContactKeyRef.current !== contactKey
          ) {
            lastPopupContactKeyRef.current = contactKey;
            await presentDuplicateSweetAlert(res);
          }
        } else if (res.isDncRestricted) {
          lastPopupContactKeyRef.current = contactKey;
          await showDncSweetAlert({
            requiresConfirmation: false,
            message: res.message,
          });
        } else {
          setDuplicateConflict(null);
        }
      } catch {
        // Ignore network aborts from rapid input changes
      } finally {
        if (reqSeq === dupCheckSeqRef.current) {
          setIsCheckingDuplicate(false);
        }
      }
    },
    [isOpen, presentDuplicateSweetAlert],
  );

  // Debounced live duplicate check for complete valid mobile or email (never per keystroke)
  useEffect(() => {
    if (!isOpen || submitSuccess) {
      if (!isOpen) {
        if (dupCheckAbortRef.current) {
          dupCheckAbortRef.current.abort();
          dupCheckAbortRef.current = null;
        }
        dupCheckSeqRef.current += 1;
        setIsCheckingDuplicate(false);
      }
      return;
    }
    const trimmedMob = formData.mobile.trim();
    const trimmedEmail = formData.email.trim();
    const validMob = Boolean(trimmedMob && isValidMobileNumber(trimmedMob));
    const validEmail = Boolean(
      trimmedEmail && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail),
    );
    if (!validMob && !validEmail) return;

    const timer = window.setTimeout(() => {
      void runDuplicatePreCheck(trimmedMob, trimmedEmail, { showPopup: true });
    }, 650);

    return () => window.clearTimeout(timer);
  }, [
    isOpen,
    submitSuccess,
    formData.mobile,
    formData.email,
    runDuplicatePreCheck,
  ]);

  const handleBlur = (field: keyof FormState) => {
    setTouched((prev) => ({ ...prev, [field]: true }));

    const error = validateField(field, formData[field]);

    setErrors((prev) => {
      const next = { ...prev };

      if (error) {
        next[field] = error;
      } else {
        delete next[field];
      }

      return next;
    });

    if (!error && (field === "mobile" || field === "email")) {
      void runDuplicatePreCheck(formData.mobile, formData.email, {
        showPopup: true,
      });
    }
  };
  const isValidMobileNumber = (value: string): boolean => {
    const digits = value.replace(/\D/g, "");

    // Remove Indian country code (91)
    const mobile =
      digits.startsWith("91") && digits.length === 12
        ? digits.slice(2)
        : digits;

    return /^[6-9]\d{9}$/.test(mobile);
  };

  const validateField = (
    field: keyof FormState,
    value: string,
  ): string | null => {
    let error: string | null = null;

    switch (field) {
      case "name":
        if (!value.trim()) {
          error = "Prospect name is required.";
        }
        break;

      case "mobile":
        if (!value.trim()) {
          error = "Mobile number is required.";
        } else if (!isValidMobileNumber(value)) {
          error = "Enter a valid 10-digit Indian mobile number.";
        }
        break;

      case "email":
        if (value.trim()) {
          const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
          if (!emailRegex.test(value.trim())) {
            error = "Enter a valid email address.";
          }
        }
        break;

      case "budgetMin":
      case "budgetMax": {
        if (field === "budgetMin" && budgetInvalidErrors.budgetMin) {
          error = budgetInvalidErrors.budgetMin;
          break;
        }
        if (field === "budgetMax" && budgetInvalidErrors.budgetMax) {
          error = budgetInvalidErrors.budgetMax;
          break;
        }
        const minVal = formData.budgetMin ? Number(formData.budgetMin) : null;
        const maxVal = formData.budgetMax ? Number(formData.budgetMax) : null;

        if (minVal !== null && (isNaN(minVal) || minVal < 0)) {
          error = "Budget must be a non-negative number.";
        }
        if (maxVal !== null && (isNaN(maxVal) || maxVal < 0)) {
          error = "Budget must be a non-negative number.";
        }
        const rangeError = validateBudgetRange(minVal, maxVal);
        if (rangeError && field === "budgetMax") {
          error = rangeError;
        } else if (rangeError && !errors.budgetMax) {
          error = rangeError;
        }
        break;
      }

      default:
        break;
    }

    setErrors((prev) => {
      const next = { ...prev };
      if (error) {
        next[field] = error;
      } else {
        delete next[field];
      }
      return next;
    });

    return error;
  };

  const validateAll = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.name.trim()) {
      newErrors.name = "Prospect name is required.";
    }

    if (!formData.mobile.trim()) {
      newErrors.mobile = "Mobile number is required.";
    } else if (!isValidMobileNumber(formData.mobile)) {
      newErrors.mobile =
        "Enter a valid 10-digit Indian number or international E.164 number (+...).";
    }

    if (formData.email.trim()) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(formData.email.trim())) {
        newErrors.email = "Enter a valid email address.";
      }
    }

    const min = formData.budgetMin.trim()
      ? Number(formData.budgetMin)
      : undefined;
    const max = formData.budgetMax.trim()
      ? Number(formData.budgetMax)
      : undefined;

    if (budgetInvalidErrors.budgetMin) {
      newErrors.budgetMin = budgetInvalidErrors.budgetMin;
    } else if (min !== undefined && (isNaN(min) || min < 0)) {
      newErrors.budgetMin = "Minimum budget cannot be negative.";
    }
    if (budgetInvalidErrors.budgetMax) {
      newErrors.budgetMax = budgetInvalidErrors.budgetMax;
    } else if (max !== undefined && (isNaN(max) || max < 0)) {
      newErrors.budgetMax = "Maximum budget cannot be negative.";
    }
    const rangeErr = validateBudgetRange(min ?? null, max ?? null);
    if (rangeErr && !newErrors.budgetMin && !newErrors.budgetMax) {
      newErrors.budgetMax = rangeErr;
    }

    if (
      (role === "ADMIN" || role === "MARKETING_MANAGER") &&
      adminAssignOption === "MANUAL" &&
      !adminSelectedEmployeeId
    ) {
      newErrors.adminSelectedEmployeeId =
        "Please select an employee for manual assignment.";
    }
    if (
      (role === "MANAGER" || role === "TEAM_LEADER") &&
      managerAssignOption === "TEAM_MEMBER" &&
      !managerSelectedAgentId
    ) {
      newErrors.managerSelectedAgentId = "Please select a team member.";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const executeSubmit = async (allowReEnquiry = false) => {
    // Prevent accidental double clicks and block while duplicate validation is pending
    if (isSubmitting || isCheckingDuplicate) return;

    // Run client validation
    if (!validateAll()) {
      setSubmitError(
        "Please correct the highlighted validation errors before submitting.",
      );
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);
    if (!allowReEnquiry) {
      setDuplicateConflict(null);
    }

    const minNum = formData.budgetMin.trim()
      ? Number(formData.budgetMin)
      : undefined;
    const maxNum = formData.budgetMax.trim()
      ? Number(formData.budgetMax)
      : undefined;

    // Format indicated budget for UI cards
    const priceDisplay = formatBudgetRangeINR(minNum, maxNum, "Price on Request");

    const initials =
      formData.name
        .split(" ")
        .map((n) => n[0])
        .filter(Boolean)
        .join("")
        .substring(0, 2)
        .toUpperCase() || "EN";

    // ------------------------------------------------------------------
    // Live Backend Integration (POST /api/v1/enquiries)
    // ------------------------------------------------------------------
    try {
      let assignedToId: string | null | undefined = undefined;
      let assignmentMethod: "ROUND_ROBIN" | "MANUAL" | undefined = undefined;

      if (role === "SALES") {
        assignedToId = user?.id;
      } else if (role === "MANAGER" || role === "TEAM_LEADER") {
        if (managerAssignOption === "SELF") {
          assignedToId = user?.id;
        } else {
          assignedToId = managerSelectedAgentId || user?.id;
        }
      } else if (role === "ADMIN" || role === "MARKETING_MANAGER") {
        if (adminAssignOption === "ROUND_ROBIN") {
          assignmentMethod = "ROUND_ROBIN";
          assignedToId = undefined;
        } else {
          assignmentMethod = "MANUAL";
          assignedToId = adminSelectedEmployeeId || undefined;
        }
      }

      const payload: CreateEnquiryInput = {
        name: formData.name.trim(),
        mobile: formData.mobile.trim(),
        email: formData.email.trim() ? formData.email.trim() : undefined,
        projectName: formData.projectName.trim()
          ? formData.projectName.trim()
          : undefined,
        unitType: formData.unitType.trim()
          ? formData.unitType.trim()
          : undefined,
        preferredLocation: formData.preferredLocation.trim()
          ? formData.preferredLocation.trim()
          : undefined,
        requirement: formData.requirement.trim()
          ? formData.requirement.trim()
          : undefined,
        budgetMin: minNum,
        budgetMax: maxNum,
        source: formData.source.trim() ? formData.source.trim() : undefined,
        preferredContactMethod: formData.preferredContactMethod || undefined,
        preferredContactTiming: formData.preferredContactTiming.trim()
          ? formData.preferredContactTiming.trim()
          : undefined,
        remark: formData.remark.trim() ? formData.remark.trim() : undefined,
        description: formData.description.trim()
          ? formData.description.trim()
          : undefined,
        assignedToId,
        assignmentMethod,
        allowReEnquiry,
        previousEnquiryId: duplicateConflict?.previousEnquiry?.id,
      };

      if (role === "MARKETING_MANAGER") {
        const mmRes = await marketingManagerService.createLead({
          name: payload.name,
          mobile: payload.mobile,
          email: payload.email,
          projectName: payload.projectName,
          unitType: payload.unitType,
          preferredLocation: payload.preferredLocation,
          requirement: payload.requirement,
          budgetMin: payload.budgetMin,
          budgetMax: payload.budgetMax,
          remark: payload.remark,
          description: payload.description,
          source: payload.source,
          preferredContactMethod: payload.preferredContactMethod,
          preferredContactTiming: payload.preferredContactTiming,
          assignmentMethod: payload.assignmentMethod,
          assignedToId: payload.assignedToId,
        });

        if (mmRes.statusCode === 409 || (mmRes as any).duplicate) {
          setSubmitError(
            mmRes.message ||
              "A lead with matching contact details already exists in the CRM.",
          );
          setIsSubmitting(false);
          return;
        }

        if (!mmRes.success || !mmRes.data) {
          setSubmitError(
            mmRes.message || "Failed to create lead. Please try again.",
          );
          setIsSubmitting(false);
          return;
        }

        const createdMm = mmRes.data;
        // Clear all sensitive customer form values immediately after submission
        setFormData(initialFormState);
        setSelectedTimingOption(PREFERRED_TIMING_OPTIONS[0]);
        setManualTimingValue("");
        setAdminSelectedEmployeeId("");
        setAdminAssignOption("ROUND_ROBIN");

        const liveLead: NewLeadItem = {
          id: createdMm.id || createdMm.leadId || `lead-${Date.now()}`,
          srNo: "01",
          name: createdMm.customerName || payload.name,
          initials,
          avatarColor: "bg-blue-100 text-brand-primary",
          mobile: "**********",
          price: priceDisplay,
          remark: "Active prospective enquiry",
          isMockData: false,
          createdAt: createdMm.createdAt,
          assignedTo: createdMm.assigneeName
            ? { id: "assigned", name: createdMm.assigneeName, role: "SALES" }
            : null,
          status: "ACTIVE",
        };
        onEnquiryCreated(liveLead);
        setCreatedSummary({
          name: createdMm.customerName || payload.name,
          ref: createdMm.leadId || createdMm.id || "",
          isUnassigned: Boolean(createdMm.isUnassigned),
          assigneeName: createdMm.assigneeName || undefined,
        });
        setSubmitSuccess(true);
        setIsSubmitting(false);
        return;
      }

      const res = await enquiryService.createEnquiry(payload);

      // Handle Duplicate / Conflict / Confirmation Required (HTTP 409)
      if (res.statusCode === 409 || res.isDuplicate) {
        const matchesList: MatchedEnquirySummary[] =
          res.data?.matchedEnquiries && Array.isArray(res.data.matchedEnquiries)
            ? res.data.matchedEnquiries
            : [];

        const isRedFlag = Boolean(
          res.isRedFlag || (res as any)?.data?.isRedFlag,
        );
        const previousEnquiry =
          res.previousEnquiry || (res as any)?.data?.previousEnquiry;

        setDuplicateConflict({
          type: res.duplicateType || "MOBILE_MATCH",
          responseCode: res.responseCode || res.data?.responseCode,
          message:
            res.message ||
            "An existing enquiry matching these contact details already exists.",
          matches: matchesList,
          isRedFlag,
          hasActiveLead: Boolean(res.hasActiveLead || res.data?.hasActiveLead),
          isDncRestricted: Boolean(
            res.isDncRestricted || res.data?.isDncRestricted,
          ),
          previousEnquiry,
          leadSummary: res.leadSummary || res.data?.leadSummary,
          pendingDuplicate:
            res.pendingDuplicate || res.data?.pendingDuplicate,
        });
        setIsSubmitting(false);
        await presentDuplicateSweetAlert(res);
        return;
      }

      // Handle Validation Error (HTTP 400)
      if (res.statusCode === 400) {
        setSubmitError(
          res.message ||
            "Validation error: Please verify entered enquiry information.",
        );
        setIsSubmitting(false);
        return;
      }

      // Handle Authentication Error (HTTP 401)
      if (res.statusCode === 401) {
        setSubmitError(
          "Authentication required (HTTP 401). Your session has expired. Please log in again.",
        );
        setIsSubmitting(false);
        return;
      }

      // Handle Forbidden Error (HTTP 403)
      if (res.statusCode === 403) {
        setSubmitError(
          "Access forbidden (HTTP 403). Your account role is not permitted to create enquiries.",
        );
        setIsSubmitting(false);
        return;
      }

      // Handle Generic Non-Success
      if (!res.success || !res.data?.enquiry) {
        setSubmitError(
          res.message ||
            "Failed to create enquiry on backend. Please try again.",
        );
        setIsSubmitting(false);
        return;
      }

      // Successful Creation (HTTP 201)
      const created = res.data.enquiry;
      const assignedObj = created.assignedTo as any;
      const liveLead: NewLeadItem = {
        id: created.id || created._id || `lead-${Date.now()}`,
        srNo: "01",
        name: created.name,
        initials,
        avatarColor: "bg-blue-100 text-brand-primary",
        mobile: maskPhoneNumber(created.mobile),
        price: priceDisplay,
        remark:
          created.remark ||
          created.requirement ||
          created.projectName ||
          "Active prospective enquiry",
        enquiryRemark: created.remark,
        isMockData: false,
        createdAt: created.createdAt,
        assignedTo: assignedObj
          ? {
              id: (assignedObj._id || assignedObj.id || assignedObj).toString(),
              name: assignedObj.name || "Sales Agent",
              role: assignedObj.role || "SALES",
            }
          : null,
        status: created.status || "ACTIVE",
      };

      const isUnassigned = !created.assignedTo;
      onEnquiryCreated(liveLead, created);
      window.dispatchEvent(new CustomEvent("crm:notification-refresh"));
      setCreatedSummary({
        name: liveLead.name,
        ref: liveLead.id,
        isUnassigned,
        assigneeName: liveLead.assignedTo?.name,
      });
      setSubmitSuccess(true);
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Unable to connect to the backend server. Please verify network connectivity.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeSubmit(false);
  };

  const formatDuplicateBadge = (type: DuplicateType) => {
    switch (type) {
      case "MOBILE_MATCH":
        return "Mobile Number Conflict";
      case "EMAIL_MATCH":
        return "Email Address Conflict";
      case "BOTH_FIELDS_MATCH":
        return "Mobile & Email Match";
      case "CROSS_FIELD_MATCH":
        return "Cross-Field Collision (Mobile & Email belong to separate leads)";
      case "CONCURRENT_COLLISION":
        return "Concurrent Write Collision";
      default:
        return "Duplicate Record Detected";
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/50 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-enquiry-modal-title"
    >
      <div className="bg-surface-card border border-edge rounded-card shadow-dropdown max-w-2xl w-full my-auto sm:my-8 p-4 sm:p-6 animate-in fade-in zoom-in-95 duration-150 max-h-[92vh] flex flex-col">
        {/* Top Header */}
        <div className="flex items-start justify-between border-b border-edge pb-4 mb-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-50 text-brand-primary rounded-xl shrink-0">
              <Plus className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="new-enquiry-modal-title"
                className="text-lg font-bold text-content-primary"
              >
                New Lead Enquiry
              </h2>
              <p className="text-xs text-content-secondary mt-0.5">
                Register a new prospect inquiry into the sales pipeline.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetAndClose}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center p-1.5 rounded-lg text-content-subtle hover:text-content-primary hover:bg-surface-subtle transition-colors shrink-0"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body Container */}
        <div className="flex-1 overflow-y-auto pr-1">
          {/* Success State */}
          {submitSuccess && createdSummary && (
            <div className="py-8 px-4 flex flex-col items-center text-center animate-in fade-in duration-200">
              <div className="h-14 w-14 rounded-full bg-emerald-100 text-status-success flex items-center justify-center mb-4">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <h3 className="text-base font-bold text-content-primary mb-1">
                Enquiry Registered Successfully!
              </h3>
              {createdSummary.isUnassigned ? (
                <div className="mt-2 mb-4 p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 max-w-md text-left">
                  <div className="flex items-center gap-1.5 font-bold mb-1">
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                    <span>Saved in Unassigned Queue</span>
                  </div>
                  <p className="text-[11px] text-amber-800">
                    No active Sales Agents are currently mapped to this
                    property. The lead has been safely saved in the Unassigned
                    Queue (Ref: #{createdSummary.ref.slice(-6).toUpperCase()}),
                    and an in-app system alert has been logged for
                    administrators.
                  </p>
                </div>
              ) : (
                <p className="text-xs text-content-secondary max-w-sm mb-4">
                  Prospect{" "}
                  <strong className="text-content-primary">
                    {createdSummary.name}
                  </strong>{" "}
                  has been enrolled into the active sales pipeline (Ref: #
                  {createdSummary.ref.slice(-6).toUpperCase()})
                  {createdSummary.assigneeName ? (
                    <>
                      {" "}
                      assigned to <strong>{createdSummary.assigneeName}</strong>
                      .
                    </>
                  ) : (
                    "."
                  )}
                </p>
              )}
              <div className="flex items-center gap-2.5">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setFormData(initialFormState);
                    setSelectedTimingOption(PREFERRED_TIMING_OPTIONS[0]);
                    setManualTimingValue("");
                    setSubmitSuccess(false);
                    setCreatedSummary(null);
                  }}
                >
                  Create Another Enquiry
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={handleResetAndClose}
                >
                  Done & View Dashboard
                </Button>
              </div>
            </div>
          )}

          {/* Form Content */}
          {!submitSuccess && (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {/* Duplicate Conflict / Red Flag Banner */}
              {duplicateConflict &&
                (duplicateConflict.isRedFlag &&
                duplicateConflict.previousEnquiry ? (
                  /* Red Flag Banner for Closed / Rejected Customer Re-Enquiry */
                  <div className="p-4 bg-red-50/95 border-2 border-red-500 rounded-xl text-xs text-red-950 shadow-sm animate-in fade-in space-y-3">
                    <div className="flex items-start gap-2.5">
                      <div className="p-1.5 bg-red-600 text-white rounded-lg shrink-0 mt-0.5 shadow-xs">
                        <Flag className="h-5 w-5 fill-current" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className="font-extrabold text-sm text-red-900 tracking-tight">
                            RED FLAG — Returning Customer Detected
                          </span>
                          <span className="text-[10px] font-bold uppercase tracking-wider bg-red-200 text-red-900 px-2.5 py-0.5 rounded-full border border-red-300">
                            Previous{" "}
                            {duplicateConflict.previousEnquiry.previousStatus}
                          </span>
                        </div>
                        <p className="text-red-800 text-xs leading-relaxed">
                          This customer previously had an enquiry that was
                          marked{" "}
                          <strong>
                            {duplicateConflict.previousEnquiry.previousStatus}
                          </strong>
                          . You may review historical details, update customer
                          information in the fields below, and create a new lead
                          for this returning customer.
                        </p>
                      </div>
                    </div>

                    {/* Previous Enquiry Details Grid */}
                    <div className="bg-white/95 p-3.5 rounded-lg border border-red-200 text-[11px] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <span className="text-slate-500 block text-[10px] font-semibold uppercase">
                          Customer Name
                        </span>
                        <span className="font-bold text-slate-900">
                          {duplicateConflict.previousEnquiry.customerName}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px] font-semibold uppercase">
                          Mobile Number
                        </span>
                        <span className="font-bold text-slate-900">
                          {duplicateConflict.previousEnquiry.mobile}
                        </span>
                      </div>
                      {duplicateConflict.previousEnquiry.email && (
                        <div>
                          <span className="text-slate-500 block text-[10px] font-semibold uppercase">
                            Email
                          </span>
                          <span className="font-medium text-slate-800">
                            {duplicateConflict.previousEnquiry.email}
                          </span>
                        </div>
                      )}
                      <div>
                        <span className="text-slate-500 block text-[10px] font-semibold uppercase">
                          Previous Project / Property
                        </span>
                        <span className="font-medium text-slate-800">
                          {duplicateConflict.previousEnquiry.previousProject ||
                            "N/A"}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px] font-semibold uppercase">
                          Previous Assigned Sales Agent
                        </span>
                        <span className="font-medium text-slate-800">
                          {duplicateConflict.previousEnquiry
                            .previousAssignedAgent || "Unassigned"}
                        </span>
                      </div>
                      {duplicateConflict.previousEnquiry.previousTeamLeader && (
                        <div>
                          <span className="text-slate-500 block text-[10px] font-semibold uppercase">
                            Previous Team Leader
                          </span>
                          <span className="font-medium text-amber-800">
                            {duplicateConflict.previousEnquiry.previousTeamLeader}
                          </span>
                        </div>
                      )}
                      {duplicateConflict.previousEnquiry.previousManager && (
                        <div>
                          <span className="text-slate-500 block text-[10px] font-semibold uppercase">
                            Previous Manager
                          </span>
                          <span className="font-medium text-slate-800">
                            {duplicateConflict.previousEnquiry.previousManager}
                          </span>
                        </div>
                      )}
                      <div>
                        <span className="text-slate-500 block text-[10px] font-semibold uppercase">
                          Previous Status
                        </span>
                        <span
                          className={`inline-block font-bold px-2 py-0.5 rounded text-[10px] ${
                            duplicateConflict.previousEnquiry.previousStatus ===
                            "Deal Done"
                              ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                              : "bg-red-100 text-red-800 border border-red-200"
                          }`}
                        >
                          {duplicateConflict.previousEnquiry.previousStatus}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px] font-semibold uppercase">
                          Previous Budget
                        </span>
                        <span className="font-medium text-slate-800">
                          {duplicateConflict.previousEnquiry.previousBudget ||
                            "N/A"}
                        </span>
                      </div>
                      {duplicateConflict.previousEnquiry
                        .previousEnquiryDate && (
                        <div>
                          <span className="text-slate-500 block text-[10px] font-semibold uppercase">
                            Previous Enquiry Date
                          </span>
                          <span className="font-medium text-slate-800">
                            {new Date(
                              duplicateConflict.previousEnquiry
                                .previousEnquiryDate,
                            ).toLocaleDateString("en-IN", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </span>
                        </div>
                      )}
                      {duplicateConflict.previousEnquiry.previousRemarks && (
                        <div className="sm:col-span-2">
                          <span className="text-slate-500 block text-[10px] font-semibold uppercase">
                            Previous Remarks
                          </span>
                          <span className="font-medium text-slate-800 italic">
                            "{duplicateConflict.previousEnquiry.previousRemarks}
                            "
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Action to proceed with Re-Enquiry or Confirm Duplicate Data */}
                    <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-red-200">
                      <span className="text-[11px] text-red-800 font-medium">
                        Historical records remain preserved. Confirm below to
                        review details or add to Duplicate Data.
                      </span>
                      <button
                        type="button"
                        disabled={isSubmitting || isCheckingDuplicate}
                        onClick={() =>
                          void presentDuplicateSweetAlert({
                            success: false,
                            isDuplicate: true,
                            responseCode:
                              duplicateConflict.responseCode ||
                              "INACTIVE_LEAD_FOUND",
                            requiresConfirmation: true,
                            isDncRestricted: duplicateConflict.isDncRestricted,
                            hasActiveLead: duplicateConflict.hasActiveLead,
                            isRedFlag: duplicateConflict.isRedFlag,
                            duplicateType: duplicateConflict.type,
                            message: duplicateConflict.message,
                            leadSummary: duplicateConflict.leadSummary,
                            pendingDuplicate: duplicateConflict.pendingDuplicate,
                            previousEnquiry: duplicateConflict.previousEnquiry,
                          })
                        }
                        className="w-full sm:w-auto px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-lg transition-colors flex items-center justify-center gap-1.5 shadow-xs shrink-0 disabled:opacity-50"
                      >
                        <Plus className="h-4 w-4" />
                        <span>Review & Add to Duplicate Data</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Standard Amber Duplicate Banner for active duplicates */
                  <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-950 animate-in fade-in">
                    <div className="flex items-start gap-2.5 mb-2.5">
                      <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-bold text-sm text-amber-900">
                            Duplicate Enquiry Detected
                          </span>
                          <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-200 text-amber-900 px-2 py-0.5 rounded-full">
                            {formatDuplicateBadge(duplicateConflict.type)}
                          </span>
                        </div>
                        <p className="text-amber-800 leading-relaxed">
                          {duplicateConflict.message}
                        </p>
                      </div>
                    </div>

                    {duplicateConflict.matches.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-amber-200 space-y-2">
                        <span className="text-[11px] font-semibold text-amber-900 uppercase tracking-wider block">
                          Existing Lead Records Found:
                        </span>
                        {duplicateConflict.matches.map((match) => (
                          <div
                            key={match.id}
                            className="bg-white/90 p-2.5 rounded-lg border border-amber-200 text-[11px] flex items-center justify-between gap-2"
                          >
                            <div>
                              <span className="font-bold text-slate-800">
                                {match.name}
                              </span>
                              <span className="text-slate-500 ml-2">
                                Status:{" "}
                                <strong className="text-slate-700">
                                  {match.status}
                                </strong>
                              </span>
                              {match.assignedTo && (
                                <span className="text-slate-500 ml-2">
                                  Assigned to:{" "}
                                  <strong>{match.assignedTo.name}</strong>
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] font-mono text-slate-400">
                              Ref: #{match.id.slice(-6).toUpperCase()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <p className="mt-3 text-[11px] text-amber-800 font-medium">
                      Policy: Existing active enquiries cannot be duplicated or
                      automatically merged. Please coordinate with the assigned
                      agent.
                    </p>
                  </div>
                ))}

              {/* General / Validation Error Banner */}
              {submitError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-status-danger flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* Section 1: Contact Information */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-content-muted mb-3 flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 text-brand-primary" />
                  Prospect Contact Details
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {/* Prospect Name (Required) */}
                  <div>
                    <label
                      htmlFor="enquiry-name"
                      className="block text-xs font-semibold text-content-primary mb-1"
                    >
                      Full Name <span className="text-status-danger">*</span>
                    </label>
                    <input
                      id="enquiry-name"
                      type="text"
                      required
                      value={formData.name}
                      onChange={(e) =>
                        handleFieldChange("name", e.target.value)
                      }
                      onBlur={() => handleBlur("name")}
                      placeholder="e.g. Vikram Malhotra"
                      className={`w-full px-3 py-2 text-xs bg-surface-card border rounded-lg text-content-primary placeholder:text-content-muted focus:outline-none transition-colors ${
                        touched.name && errors.name
                          ? "border-status-danger ring-1 ring-status-danger"
                          : "border-edge focus:border-brand-primary focus:ring-1 focus:ring-brand-primary"
                      }`}
                    />
                    {touched.name && errors.name && (
                      <p className="text-[11px] text-status-danger mt-1">
                        {errors.name}
                      </p>
                    )}
                  </div>

                  {/* Mobile Number (Required) */}
                  <div>
                    <label
                      htmlFor="enquiry-mobile"
                      className="block text-xs font-semibold text-content-primary mb-1"
                    >
                      Mobile Phone <span className="text-status-danger">*</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-content-subtle">
                        <Phone className="h-3.5 w-3.5" />
                      </div>
                      <input
                        id="enquiry-mobile"
                        type="tel"
                        required
                        value={formData.mobile}
                        onChange={(e) =>
                          handleFieldChange("mobile", e.target.value)
                        }
                        onBlur={() => handleBlur("mobile")}
                        placeholder="e.g. 9876543210 or +91 98765 43210"
                        className={`w-full pl-8 pr-3 py-2 text-xs bg-surface-card border rounded-lg text-content-primary placeholder:text-content-muted focus:outline-none transition-colors ${
                          touched.mobile && errors.mobile
                            ? "border-status-danger ring-1 ring-status-danger"
                            : "border-edge focus:border-brand-primary focus:ring-1 focus:ring-brand-primary"
                        }`}
                      />
                    </div>
                    {touched.mobile && errors.mobile ? (
                      <p className="text-[11px] text-status-danger mt-1">
                        {errors.mobile}
                      </p>
                    ) : isCheckingDuplicate ? (
                      <p className="text-[10px] text-brand-primary mt-1 flex items-center gap-1">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Checking for existing customer records...
                      </p>
                    ) : (
                      <p className="text-[10px] text-content-subtle mt-1">
                        10-digit Indian number or international with country
                        code
                      </p>
                    )}
                  </div>

                  {/* Email (Optional) */}
                  <div>
                    <label
                      htmlFor="enquiry-email"
                      className="block text-xs font-semibold text-content-primary mb-1"
                    >
                      Email Address{" "}
                      <span className="text-content-subtle font-normal">
                        (Optional)
                      </span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-content-subtle">
                        <Mail className="h-3.5 w-3.5" />
                      </div>
                      <input
                        id="enquiry-email"
                        type="email"
                        value={formData.email}
                        onChange={(e) =>
                          handleFieldChange("email", e.target.value)
                        }
                        onBlur={() => handleBlur("email")}
                        placeholder="e.g. vikram@example.com"
                        className={`w-full pl-8 pr-3 py-2 text-xs bg-surface-card border rounded-lg text-content-primary placeholder:text-content-muted focus:outline-none transition-colors ${
                          touched.email && errors.email
                            ? "border-status-danger ring-1 ring-status-danger"
                            : "border-edge focus:border-brand-primary focus:ring-1 focus:ring-brand-primary"
                        }`}
                      />
                    </div>
                    {touched.email && errors.email && (
                      <p className="text-[11px] text-status-danger mt-1">
                        {errors.email}
                      </p>
                    )}
                  </div>

                  {/* Preferred Contact Method (Optional enum) */}
                  <div>
                    <label
                      htmlFor="enquiry-contact-method"
                      className="block text-xs font-semibold text-content-primary mb-1"
                    >
                      Preferred Contact Method
                    </label>
                    <select
                      id="enquiry-contact-method"
                      value={formData.preferredContactMethod}
                      onChange={(e) =>
                        handleFieldChange(
                          "preferredContactMethod",
                          e.target.value as PreferredContactMethod,
                        )
                      }
                      className="w-full px-3 py-2 text-xs bg-surface-card border border-edge rounded-lg text-content-primary focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary"
                    >
                      <option value="CALL">Phone Call</option>
                      <option value="WHATSAPP">WhatsApp</option>
                      <option value="EMAIL">Email</option>
                    </select>
                  </div>

                  {/* Remark (Optional) */}
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="enquiry-remark"
                      className="block text-xs font-semibold text-content-primary mb-1"
                    >
                      Remark{" "}
                      <span className="text-content-subtle font-normal">
                        (Optional)
                      </span>
                    </label>
                    <textarea
                      id="enquiry-remark"
                      rows={2}
                      value={formData.remark}
                      onChange={(e) =>
                        handleFieldChange("remark", e.target.value)
                      }
                      placeholder="Enter any additional remarks or important information about this lead..."
                      className="w-full px-3 py-2 text-xs bg-surface-card border border-edge rounded-lg text-content-primary placeholder:text-content-muted focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary resize-y"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: Property & Budget Requirements */}
              <div className="pt-2 border-t border-edge">
                <h3 className="text-xs font-bold uppercase tracking-wider text-content-muted mb-3 flex items-center gap-1.5">
                  <Building className="h-3.5 w-3.5 text-brand-primary" />
                  Property & Budget Specification
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {/* Interested Project (Searchable + Persistent Custom Project) */}
                  <SearchableCatalogueSelect
                    id="enquiry-project"
                    dataTestId="enquiry-project-select"
                    label="Interested Project"
                    placeholder="Search or select project"
                    searchPlaceholder="Search project..."
                    value={formData.projectName}
                    onChange={(val) => handleFieldChange("projectName", val)}
                    options={projectOptions}
                    isLoading={isLoadingProjects}
                    loadError={projectsError}
                    onRetryLoad={() => void loadProjectOptions()}
                    onCreateCustom={handleCreateCustomProject}
                    addActionLabel="+ Add Custom Project"
                    customInputLabel="Project Name"
                    customInputPlaceholder="Enter project name"
                    saveButtonLabel="Save Project"
                    emptyText="No matching projects found"
                  />

                  {/* Unit Type (Searchable + Persistent Custom Unit Type) */}
                  <SearchableCatalogueSelect
                    id="enquiry-unit-type"
                    dataTestId="enquiry-unit-type-select"
                    label="Unit Type"
                    placeholder="Select unit type"
                    searchPlaceholder="Search unit type..."
                    value={formData.unitType}
                    onChange={(val) => handleFieldChange("unitType", val)}
                    options={unitTypeOptions}
                    isLoading={isLoadingUnits}
                    loadError={unitsError}
                    onRetryLoad={() => void loadUnitTypeOptions()}
                    onCreateCustom={handleCreateCustomUnitType}
                    addActionLabel="+ Add Custom Unit Type"
                    customInputLabel="Unit Type"
                    customInputPlaceholder="e.g. Penthouse / Duplex"
                    saveButtonLabel="Save Unit Type"
                    emptyText="No matching unit types found"
                  />

                  {/* Preferred Location */}
                  <div>
                    <label
                      htmlFor="enquiry-location"
                      className="block text-xs font-semibold text-content-primary mb-1"
                    >
                      Preferred Location
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-content-subtle">
                        <MapPin className="h-3.5 w-3.5" />
                      </div>
                      <input
                        id="enquiry-location"
                        type="text"
                        value={formData.preferredLocation}
                        onChange={(e) =>
                          handleFieldChange("preferredLocation", e.target.value)
                        }
                        placeholder="e.g. Noida Extension"
                        className="w-full pl-8 pr-3 py-2 text-xs bg-surface-card border border-edge rounded-lg text-content-primary placeholder:text-content-muted focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary"
                      />
                    </div>
                  </div>

                  {/* Additional Requirement / Spec (preserved separately from Unit Type) */}
                  <div>
                    <label
                      htmlFor="enquiry-requirement"
                      className="block text-xs font-semibold text-content-primary mb-1"
                    >
                      Requirement / Spec
                    </label>
                    <input
                      id="enquiry-requirement"
                      type="text"
                      value={formData.requirement}
                      onChange={(e) =>
                        handleFieldChange("requirement", e.target.value)
                      }
                      placeholder="e.g. Higher floor, park facing"
                      className="w-full px-3 py-2 text-xs bg-surface-card border border-edge rounded-lg text-content-primary placeholder:text-content-muted focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary"
                    />
                  </div>

                  {/* Budget Min */}
                  <BudgetAmountInput
                    id="enquiry-budget-min"
                    label="Budget Min (₹)"
                    resetKey={`${isOpen ? "open" : "closed"}_${initialData?.mobile || ""}_${initialData?.budgetMin ?? ""}`}
                    value={formData.budgetMin.trim() ? Number(formData.budgetMin) : null}
                    onChange={(rupees, meta) => {
                      const nextStr = rupees !== null ? String(rupees) : "";
                      setFormData((prev) => ({ ...prev, budgetMin: nextStr }));
                      setBudgetInvalidErrors((prev) => ({
                        ...prev,
                        budgetMin: meta.isValid ? undefined : meta.error || "Invalid budget value.",
                      }));
                      const maxNum = formData.budgetMax.trim() ? Number(formData.budgetMax) : null;
                      const rangeErr = meta.isValid ? validateBudgetRange(rupees, maxNum) : null;
                      setErrors((prev) => {
                        const next = { ...prev };
                        if (!meta.isValid) next.budgetMin = meta.error || "Invalid budget value.";
                        else delete next.budgetMin;
                        if (rangeErr) next.budgetMax = rangeErr;
                        else if (next.budgetMax?.includes("Maximum budget must be greater")) delete next.budgetMax;
                        return next;
                      });
                      if (submitError) setSubmitError(null);
                      if (duplicateConflict) setDuplicateConflict(null);
                    }}
                    onBlur={() => handleBlur("budgetMin")}
                    error={errors.budgetMin}
                    unitAriaLabel="Budget Min unit"
                  />

                  {/* Budget Max */}
                  <BudgetAmountInput
                    id="enquiry-budget-max"
                    label="Budget Max (₹)"
                    resetKey={`${isOpen ? "open" : "closed"}_${initialData?.mobile || ""}_${initialData?.budgetMax ?? ""}`}
                    value={formData.budgetMax.trim() ? Number(formData.budgetMax) : null}
                    onChange={(rupees, meta) => {
                      const nextStr = rupees !== null ? String(rupees) : "";
                      setFormData((prev) => ({ ...prev, budgetMax: nextStr }));
                      setBudgetInvalidErrors((prev) => ({
                        ...prev,
                        budgetMax: meta.isValid ? undefined : meta.error || "Invalid budget value.",
                      }));
                      const minNum = formData.budgetMin.trim() ? Number(formData.budgetMin) : null;
                      const rangeErr = meta.isValid ? validateBudgetRange(minNum, rupees) : null;
                      setErrors((prev) => {
                        const next = { ...prev };
                        if (!meta.isValid) next.budgetMax = meta.error || "Invalid budget value.";
                        else if (rangeErr) next.budgetMax = rangeErr;
                        else delete next.budgetMax;
                        if (next.budgetMin?.includes("Maximum budget must be greater")) delete next.budgetMin;
                        return next;
                      });
                      if (submitError) setSubmitError(null);
                      if (duplicateConflict) setDuplicateConflict(null);
                    }}
                    onBlur={() => handleBlur("budgetMax")}
                    error={errors.budgetMax}
                    unitAriaLabel="Budget Max unit"
                  />

                  {/* Lead Source */}
                  <div>
                    <label
                      htmlFor="enquiry-source"
                      className="block text-xs font-semibold text-content-primary mb-1"
                    >
                      Lead Source
                    </label>
                    <select
                      id="enquiry-source"
                      value={formData.source}
                      onChange={(e) =>
                        handleFieldChange("source", e.target.value)
                      }
                      className="w-full px-3 py-2 text-xs bg-surface-card border border-edge rounded-lg text-content-primary focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary"
                    >
                      {LEAD_SOURCE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                      {formData.source &&
                        !LEAD_SOURCE_OPTIONS.some(
                          (opt) => opt.value === formData.source,
                        ) && (
                          <option value={formData.source}>
                            {formatLeadSourceLabel(formData.source)}
                          </option>
                        )}
                    </select>
                  </div>

                  {/* Preferred Timing */}
                  <div>
                    <label
                      htmlFor="enquiry-timing"
                      className="block text-xs font-semibold text-content-primary mb-1"
                    >
                      Preferred Contact Timing
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-content-subtle">
                        <Clock className="h-3.5 w-3.5" />
                      </div>
                      <select
                        id="enquiry-timing"
                        value={selectedTimingOption}
                        onChange={handleTimingSelectChange}
                        className="w-full pl-8 pr-3 py-2 text-xs bg-surface-card border border-edge rounded-lg text-content-primary focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary"
                      >
                        {PREFERRED_TIMING_OPTIONS.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                        <option value={OTHER_TIMING_OPTION}>
                          {OTHER_TIMING_OPTION}
                        </option>
                      </select>
                    </div>

                    {selectedTimingOption === OTHER_TIMING_OPTION && (
                      <div className="mt-2">
                        <input
                          id="enquiry-timing-manual"
                          type="text"
                          value={manualTimingValue}
                          onChange={handleManualTimingChange}
                          placeholder="Enter your preferred contact timing..."
                          className="w-full px-3 py-2 text-xs bg-surface-card border border-edge rounded-lg text-content-primary placeholder:text-content-muted focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary"
                          autoFocus
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Section 3: Lead Assignment & Ownership */}
              <div className="pt-2 border-t border-edge">
                <h3 className="text-xs font-bold uppercase tracking-wider text-content-muted mb-3 flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-brand-primary" />
                  Lead Assignment & Ownership
                </h3>

                {role === "SALES" && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-content-primary">
                        Automatic Self-Assignment
                      </span>
                      <p className="text-content-muted text-[11px] mt-0.5">
                        This lead will be automatically assigned to your
                        operational queue ({user?.name}).
                      </p>
                    </div>
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-brand-primary border border-blue-200">
                      Assigned to You
                    </span>
                  </div>
                )}

                {(role === "MANAGER" || role === "TEAM_LEADER") && (
                  <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                    <span className="text-xs font-semibold text-content-primary block">
                      Choose Lead Assignment:
                    </span>
                    <div className="flex flex-col sm:flex-row gap-3">
                      <label
                        className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs cursor-pointer flex-1 transition-colors ${
                          managerAssignOption === "SELF"
                            ? "bg-blue-50/70 border-brand-primary text-brand-primary font-medium"
                            : "bg-white border-edge text-content-primary hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="radio"
                          name="managerAssignOption"
                          value="SELF"
                          checked={managerAssignOption === "SELF"}
                          onChange={() => setManagerAssignOption("SELF")}
                          className="text-brand-primary focus:ring-brand-primary h-3.5 w-3.5"
                        />
                        <div>
                          <span className="block font-medium">
                            Keep Assigned to Myself
                          </span>
                          <span className="text-[10px] text-content-muted">
                            Assign to your own queue ({user?.name})
                          </span>
                        </div>
                      </label>

                      <label
                        className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs cursor-pointer flex-1 transition-colors ${
                          managerAssignOption === "TEAM_MEMBER"
                            ? "bg-blue-50/70 border-brand-primary text-brand-primary font-medium"
                            : "bg-white border-edge text-content-primary hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="radio"
                          name="managerAssignOption"
                          value="TEAM_MEMBER"
                          checked={managerAssignOption === "TEAM_MEMBER"}
                          onChange={() => setManagerAssignOption("TEAM_MEMBER")}
                          className="text-brand-primary focus:ring-brand-primary h-3.5 w-3.5"
                        />
                        <div>
                          <span className="block font-medium">
                            Assign to Team Member
                          </span>
                          <span className="text-[10px] text-content-muted">
                            {role === "MANAGER"
                              ? "Select an active Team Leader or Sales Agent from your team"
                              : "Select an active Sales Agent from your team"}
                          </span>
                        </div>
                      </label>
                    </div>

                    {managerAssignOption === "TEAM_MEMBER" && (
                      <div className="pt-2">
                        <label
                          htmlFor="manager-select-agent"
                          className="block text-xs font-semibold text-content-primary mb-1"
                        >
                          Select Team Member{" "}
                          <span className="text-status-danger">*</span>
                        </label>
                        <select
                          id="manager-select-agent"
                          value={managerSelectedAgentId}
                          onChange={(e) => {
                            setManagerSelectedAgentId(e.target.value);
                            if (errors.managerSelectedAgentId) {
                              setErrors((prev) => {
                                const n = { ...prev };
                                delete n.managerSelectedAgentId;
                                return n;
                              });
                            }
                          }}
                          className={`w-full px-3 py-2 text-xs bg-surface-card border rounded-lg text-content-primary focus:outline-none transition-colors ${
                            errors.managerSelectedAgentId
                              ? "border-status-danger ring-1 ring-status-danger"
                              : "border-edge focus:border-brand-primary"
                          }`}
                        >
                          <option value="">
                            {role === "MANAGER"
                              ? "-- Choose active Team Leader or Sales Agent --"
                              : "-- Choose active team agent --"}
                          </option>
                          {managerTeamAgents.map((agent) => (
                            <option key={agent.id} value={agent.id}>
                              {agent.name}
                              {agent.role === "TEAM_LEADER"
                                ? " (Team Leader"
                                : " (Sales Agent"}{" "}
                              - {agent.email})
                            </option>
                          ))}
                        </select>
                        {errors.managerSelectedAgentId && (
                          <p className="text-[11px] text-status-danger mt-1">
                            {errors.managerSelectedAgentId}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {(role === "ADMIN" || role === "MARKETING_MANAGER") && (
                  <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                    <span className="text-xs font-semibold text-content-primary block">
                      Distribution & Assignment Mode:
                    </span>
                    <div className="flex flex-col sm:flex-row gap-3">
                      <label
                        className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs cursor-pointer flex-1 transition-colors ${
                          adminAssignOption === "ROUND_ROBIN"
                            ? "bg-blue-50/70 border-brand-primary text-brand-primary font-medium"
                            : "bg-white border-edge text-content-primary hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="radio"
                          name="adminAssignOption"
                          value="ROUND_ROBIN"
                          checked={adminAssignOption === "ROUND_ROBIN"}
                          onChange={() => setAdminAssignOption("ROUND_ROBIN")}
                          className="text-brand-primary focus:ring-brand-primary h-3.5 w-3.5"
                        />
                        <div>
                          <span className="block font-medium">
                            Round Robin (Property-Wise)
                          </span>
                          <span className="text-[10px] text-content-muted">
                            Assigns sequentially to mapped agents
                          </span>
                        </div>
                      </label>

                      <label
                        className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs cursor-pointer flex-1 transition-colors ${
                          adminAssignOption === "MANUAL"
                            ? "bg-blue-50/70 border-brand-primary text-brand-primary font-medium"
                            : "bg-white border-edge text-content-primary hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="radio"
                          name="adminAssignOption"
                          value="MANUAL"
                          checked={adminAssignOption === "MANUAL"}
                          onChange={() => setAdminAssignOption("MANUAL")}
                          className="text-brand-primary focus:ring-brand-primary h-3.5 w-3.5"
                        />
                        <div>
                          <span className="block font-medium">
                            Manual Assignment
                          </span>
                          <span className="text-[10px] text-content-muted">
                            Directly select any active staff
                          </span>
                        </div>
                      </label>
                    </div>

                    {adminAssignOption === "ROUND_ROBIN" ? (
                      <p className="text-[11px] text-content-muted bg-white p-2.5 rounded-lg border border-edge">
                        Lead will be assigned to the next eligible active Sales
                        Agent mapped to{" "}
                        <strong>
                          {formData.projectName.trim() ||
                            "the specified property"}
                        </strong>
                        . If no active mapped agent exists, the lead will safely
                        enter the Unassigned Queue and alert administrators.
                      </p>
                    ) : (
                      <div className="pt-2">
                        <label
                          htmlFor="admin-select-employee"
                          className="block text-xs font-semibold text-content-primary mb-1"
                        >
                          Select Employee (Manager, Team Leader or Sales Agent){" "}
                          <span className="text-status-danger">*</span>
                        </label>
                        <select
                          id="admin-select-employee"
                          value={adminSelectedEmployeeId}
                          onChange={(e) => {
                            setAdminSelectedEmployeeId(e.target.value);
                            if (errors.adminSelectedEmployeeId) {
                              setErrors((prev) => {
                                const n = { ...prev };
                                delete n.adminSelectedEmployeeId;
                                return n;
                              });
                            }
                          }}
                          className={`w-full px-3 py-2 text-xs bg-surface-card border rounded-lg text-content-primary focus:outline-none transition-colors ${
                            errors.adminSelectedEmployeeId
                              ? "border-status-danger ring-1 ring-status-danger"
                              : "border-edge focus:border-brand-primary"
                          }`}
                        >
                          <option value="">
                            -- Choose active staff member --
                          </option>
                          {eligibleEmployees.map((emp) => (
                            <option key={emp.id} value={emp.id}>
                              {role === "MARKETING_MANAGER"
                                ? `${emp.name} (${emp.role})`
                                : `${emp.name} (${emp.role} - ${emp.email})`}
                            </option>
                          ))}
                        </select>
                        {errors.adminSelectedEmployeeId && (
                          <p className="text-[11px] text-status-danger mt-1">
                            {errors.adminSelectedEmployeeId}
                          </p>
                        )}
                        <p className="text-[10px] text-content-muted mt-1">
                          Manual assignment does not alter or advance the
                          property's Round Robin sequence pointer.
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Section 4: Notes / Description */}
              <div className="pt-2 border-t border-edge">
                <label
                  htmlFor="enquiry-description"
                  className="block text-xs font-semibold text-content-primary mb-1 flex items-center gap-1.5"
                >
                  <FileText className="h-3.5 w-3.5 text-brand-primary" />
                  Initial Notes / Requirement Description
                </label>
                <textarea
                  id="enquiry-description"
                  rows={2}
                  value={formData.description}
                  onChange={(e) =>
                    handleFieldChange("description", e.target.value)
                  }
                  placeholder="Record client specific preferences, timeline to purchase, or site visit intentions..."
                  className="w-full px-3 py-2 text-xs bg-surface-card border border-edge rounded-lg text-content-primary placeholder:text-content-muted focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary resize-none"
                />
              </div>

              {/* Action Buttons */}
              <div className="pt-4 border-t border-edge flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleResetAndClose}
                  disabled={isSubmitting}
                  className="w-full sm:w-auto min-h-[40px]"
                >
                  Cancel
                </Button>

                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  isLoading={isSubmitting || isCheckingDuplicate}
                  disabled={isSubmitting || isCheckingDuplicate}
                  icon={<Plus className="h-4 w-4" />}
                  className="w-full sm:w-auto min-h-[40px] shadow-sm shadow-blue-500/20"
                >
                  {isCheckingDuplicate
                    ? "Validating Contact..."
                    : isSubmitting
                      ? "Registering Enquiry..."
                      : "Register Enquiry"}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
