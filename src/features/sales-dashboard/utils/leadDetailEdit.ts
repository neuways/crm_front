import type { IEnquiry, UpdateEnquiryInput } from "../../../types/enquiry.types.js";
import { validateBudgetRange } from "../../../utils/budgetFormatter.js";

export const detailLabels = {
  name: "Name",
  email: "Email Address",
  source: "Lead Source",
  projectName: "Interested Project",
  unitType: "Unit Type",
  requirement: "Requirement / Spec",
  budget: "Indicated Budget",
  preferredContactTiming: "Preferred Contact Timing",
  preferredLocation: "Preferred Location",
};

export const EMAIL_VALIDATION_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export type DetailKey = keyof typeof detailLabels;
export type DetailDraft = {
  field: DetailKey;
  value: string;
  maximum: string;
  valueError?: string;
  maximumError?: string;
};

export function buildDetailUpdate({
  field,
  value,
  maximum,
  valueError,
  maximumError,
}: DetailDraft): UpdateEnquiryInput {
  if (field === "name") {
    const trimmed = value.trim();
    if (!trimmed) {
      throw new Error("Customer name is required.");
    }
    if (trimmed.length > 200) {
      throw new Error("Customer name cannot exceed 200 characters.");
    }
    return { name: trimmed };
  }
  if (field === "email") {
    const trimmed = value.trim();
    if (!trimmed) {
      return { email: null };
    }
    if (trimmed.length > 254 || !EMAIL_VALIDATION_REGEX.test(trimmed)) {
      throw new Error("Please enter a valid email address.");
    }
    return { email: trimmed };
  }
  if (field !== "budget") return { [field]: value.trim() || null };
  if (valueError) throw new Error(valueError);
  if (maximumError) throw new Error(maximumError);
  const budgetMin = value.trim() ? Number(value) : null;
  const budgetMax = maximum.trim() ? Number(maximum) : null;
  for (const amount of [budgetMin, budgetMax]) {
    if (amount !== null && (!Number.isFinite(amount) || amount < 0)) {
      throw new Error("Enter a valid non-negative budget.");
    }
  }
  const rangeError = validateBudgetRange(budgetMin, budgetMax);
  if (rangeError) {
    throw new Error(rangeError);
  }
  return { budgetMin, budgetMax };
}

/**
 * Returns true when the prepared update payload modifies at least one field on the current lead.
 */
export function hasDetailChanges(
  lead: Pick<
    IEnquiry,
    | "name"
    | "email"
    | "source"
    | "projectName"
    | "unitType"
    | "requirement"
    | "budgetMin"
    | "budgetMax"
    | "preferredContactTiming"
    | "preferredLocation"
  >,
  changes: UpdateEnquiryInput,
): boolean {
  return Object.entries(changes).some(([key, value]) => {
    if (key === "budgetMin" || key === "budgetMax") {
      return (lead[key] ?? null) !== (value ?? null);
    }
    if (key === "name") {
      return (
        (lead.name ?? "").trim() !==
        (typeof value === "string" ? value.trim() : "")
      );
    }
    const typedKey = key as Exclude<DetailKey, "budget">;
    const rawCurrent = lead[typedKey];
    const currentVal =
      typeof rawCurrent === "string" ? rawCurrent.trim() || null : null;
    const nextVal =
      typeof value === "string" ? value.trim() || null : (value ?? null);
    return currentVal !== nextVal;
  });
}
