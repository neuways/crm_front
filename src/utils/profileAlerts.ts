import type { SweetAlertOptions, SweetAlertResult } from "sweetalert2";

const CRM_PRIMARY_BLUE = "#2563eb";
const CRM_SUCCESS_GREEN = "#16a34a";
const CRM_ERROR_RED = "#dc2626";
const CRM_TEXT_PRIMARY = "#0f172a";

const PROFILE_FIELD_SUCCESS_LABELS: Record<string, string> = {
  name: "Customer name",
  "customer name": "Customer name",
  "email address": "Email address",
  "interested project": "Interested project",
  "requirement / spec": "Requirement / spec",
  "indicated budget": "Indicated budget",
  "preferred contact timing": "Preferred contact timing",
  "lead source": "Lead source",
  "preferred location": "Preferred location",
  remark: "Remark",
  "lead remark": "Remark",
};

const TECHNICAL_ERROR_PATTERNS: RegExp[] = [
  /failed to fetch/i,
  /networkerror/i,
  /load failed/i,
  /unexpected token/i,
  /syntaxerror/i,
  /typeerror/i,
  /referenceerror/i,
  /mongoservererror/i,
  /mongoerror/i,
  /econnrefused/i,
  /enotfound/i,
  /etimedout/i,
  /e11000/i,
  /cast to objectid/i,
  /internal server error/i,
  /\n\s*at\s+/i,
];

const DEFAULT_FRIENDLY_ERROR =
  "Unable to save changes. Please verify your input and try again.";
const NETWORK_FRIENDLY_ERROR =
  "Unable to reach the server. Please check your connection and try again.";

export interface SwalLike {
  fire: (options: SweetAlertOptions) => Promise<SweetAlertResult<unknown>>;
  isVisible?: () => boolean;
  close?: () => void;
}

const defaultSwalLoader = async (): Promise<SwalLike> => {
  const { default: Swal } = await import("sweetalert2");
  return Swal as unknown as SwalLike;
};

/**
 * Normalizes a profile field label into a user-friendly sentence-cased success message.
 */
export function formatProfileSuccessMessage(fieldLabel: string): string {
  const trimmed = typeof fieldLabel === "string" ? fieldLabel.trim() : "";
  if (!trimmed) {
    return "Profile detail has been updated successfully.";
  }

  const mapped = PROFILE_FIELD_SUCCESS_LABELS[trimmed.toLowerCase()];
  if (mapped) {
    return `${mapped} has been updated successfully.`;
  }

  const sentenceCased =
    trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
  return `${sentenceCased} has been updated successfully.`;
}

/**
 * Converts raw errors or server exceptions into safe, user-friendly feedback messages.
 */
export function sanitizeProfileErrorMessage(error: unknown): string {
  const raw =
    typeof error === "string"
      ? error
      : error instanceof Error
        ? error.message
        : "";
  const trimmed = raw.trim();

  if (!trimmed) {
    return DEFAULT_FRIENDLY_ERROR;
  }

  if (
    /failed to fetch|networkerror|load failed|unable to connect|econnrefused|etimedout/i.test(
      trimmed,
    )
  ) {
    return NETWORK_FRIENDLY_ERROR;
  }

  if (TECHNICAL_ERROR_PATTERNS.some((pattern) => pattern.test(trimmed))) {
    return DEFAULT_FRIENDLY_ERROR;
  }

  return trimmed;
}

async function fireSingleProfileSwal(
  options: SweetAlertOptions,
  swalLoader: () => Promise<SwalLike> = defaultSwalLoader,
): Promise<SweetAlertResult<unknown>> {
  const Swal = await swalLoader();
  if (typeof Swal.isVisible === "function" && Swal.isVisible()) {
    Swal.close?.();
  }
  return Swal.fire(options);
}

/**
 * Builds SweetAlert2 configuration for successful Enquiry Profile field updates.
 */
export function buildProfileUpdateSuccessOptions(
  fieldLabel: string,
): SweetAlertOptions {
  return {
    icon: "success",
    title: "Updated Successfully!",
    text: formatProfileSuccessMessage(fieldLabel),
    position: "center",
    timer: 1500,
    timerProgressBar: true,
    showConfirmButton: false,
    background: "#ffffff",
    color: CRM_TEXT_PRIMARY,
    iconColor: CRM_SUCCESS_GREEN,
    customClass: {
      popup:
        "rounded-2xl shadow-xl border border-slate-200 max-w-[92vw] w-[26rem] p-5 sm:p-6",
      title: "text-base sm:text-lg font-bold text-slate-900",
      htmlContainer: "text-xs sm:text-sm text-slate-600",
    },
  };
}

/**
 * Builds SweetAlert2 configuration for failed Enquiry Profile field updates.
 */
export function buildProfileUpdateErrorOptions(
  message: unknown,
): SweetAlertOptions {
  return {
    icon: "error",
    title: "Update Failed!",
    text: sanitizeProfileErrorMessage(message),
    position: "center",
    showConfirmButton: true,
    confirmButtonText: "OK",
    confirmButtonColor: CRM_PRIMARY_BLUE,
    background: "#ffffff",
    color: CRM_TEXT_PRIMARY,
    iconColor: CRM_ERROR_RED,
    customClass: {
      popup:
        "rounded-2xl shadow-xl border border-slate-200 max-w-[92vw] w-[26rem] p-5 sm:p-6",
      title: "text-base sm:text-lg font-bold text-slate-900",
      htmlContainer: "text-xs sm:text-sm text-slate-600",
      confirmButton: "rounded-lg font-semibold px-5 py-2 text-sm",
    },
  };
}

/**
 * Displays the standardized SweetAlert2 success popup after confirmed profile field persistence.
 */
export function showProfileUpdateSuccess(
  fieldLabel: string,
  swalLoader: () => Promise<SwalLike> = defaultSwalLoader,
): Promise<SweetAlertResult<unknown>> {
  return fireSingleProfileSwal(
    buildProfileUpdateSuccessOptions(fieldLabel),
    swalLoader,
  );
}

/**
 * Displays the standardized SweetAlert2 error popup without auto-closing so the user can retry.
 */
export function showProfileUpdateError(
  message: unknown,
  swalLoader: () => Promise<SwalLike> = defaultSwalLoader,
): Promise<SweetAlertResult<unknown>> {
  return fireSingleProfileSwal(
    buildProfileUpdateErrorOptions(message),
    swalLoader,
  );
}
