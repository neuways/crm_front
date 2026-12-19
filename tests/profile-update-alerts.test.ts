/**
 * Neuways CRM - Lead Enquiry Profile SweetAlert2 Feedback Tests
 *
 * Verifies:
 * 1. Dynamic field-specific success messages for all editable Enquiry Profile fields.
 * 2. Success and error SweetAlert2 options (timer, position, colors, non-auto-close error).
 * 3. Technical/raw server error sanitization.
 * 4. Duplicate alert prevention via mocked Swal loader.
 * 5. Unchanged value detection for detail fields.
 * 6. LeadWorkflowPage wiring for double-submit prevention and error state preservation.
 */

import assert from "node:assert";
import { test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildProfileUpdateErrorOptions,
  buildProfileUpdateSuccessOptions,
  formatProfileSuccessMessage,
  sanitizeProfileErrorMessage,
  showProfileUpdateError,
  showProfileUpdateSuccess,
  type SwalLike,
} from "../src/utils/profileAlerts.js";
import {
  buildDetailUpdate,
  detailLabels,
  hasDetailChanges,
} from "../src/features/sales-dashboard/utils/leadDetailEdit.js";
import type { IEnquiry } from "../src/types/enquiry.types.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test("Profile Alerts: Formats dynamic success messages for all editable fields", () => {
  assert.strictEqual(
    formatProfileSuccessMessage(detailLabels.name),
    "Customer name has been updated successfully.",
  );
  assert.strictEqual(
    formatProfileSuccessMessage(detailLabels.email),
    "Email address has been updated successfully.",
  );
  assert.strictEqual(
    formatProfileSuccessMessage(detailLabels.projectName),
    "Interested project has been updated successfully.",
  );
  assert.strictEqual(
    formatProfileSuccessMessage(detailLabels.requirement),
    "Requirement / spec has been updated successfully.",
  );
  assert.strictEqual(
    formatProfileSuccessMessage(detailLabels.budget),
    "Indicated budget has been updated successfully.",
  );
  assert.strictEqual(
    formatProfileSuccessMessage(detailLabels.preferredContactTiming),
    "Preferred contact timing has been updated successfully.",
  );
  assert.strictEqual(
    formatProfileSuccessMessage(detailLabels.source),
    "Lead source has been updated successfully.",
  );
  assert.strictEqual(
    formatProfileSuccessMessage(detailLabels.preferredLocation),
    "Preferred location has been updated successfully.",
  );
  assert.strictEqual(
    formatProfileSuccessMessage("Remark"),
    "Remark has been updated successfully.",
  );
});

test("Profile Alerts: Builds compliant success and error SweetAlert2 configurations", () => {
  const successOpts = buildProfileUpdateSuccessOptions("Email Address");
  assert.strictEqual(successOpts.icon, "success");
  assert.strictEqual(successOpts.title, "Updated Successfully!");
  assert.strictEqual(
    successOpts.text,
    "Email address has been updated successfully.",
  );
  assert.strictEqual(successOpts.position, "center");
  assert.strictEqual(successOpts.timer, 1500);
  assert.strictEqual(successOpts.timerProgressBar, true);
  assert.strictEqual(successOpts.showConfirmButton, false);
  assert.strictEqual(successOpts.background, "#ffffff");

  const errorOpts = buildProfileUpdateErrorOptions(
    "Another active lead already uses this email address.",
  );
  assert.strictEqual(errorOpts.icon, "error");
  assert.strictEqual(errorOpts.title, "Update Failed!");
  assert.strictEqual(
    errorOpts.text,
    "Another active lead already uses this email address.",
  );
  assert.strictEqual(errorOpts.timer, undefined);
  assert.strictEqual(errorOpts.confirmButtonText, "OK");
  assert.strictEqual(errorOpts.confirmButtonColor, "#2563eb");
  assert.strictEqual(errorOpts.background, "#ffffff");
});

test("Profile Alerts: Sanitizes raw network, DB, and stack trace errors", () => {
  assert.strictEqual(
    sanitizeProfileErrorMessage(new TypeError("Failed to fetch")),
    "Unable to reach the server. Please check your connection and try again.",
  );
  assert.strictEqual(
    sanitizeProfileErrorMessage(
      "MongoServerError: E11000 duplicate key error\n    at Collection.insertOne (/app/node_modules/mongodb/lib/collection.js:12:34)",
    ),
    "Unable to save changes. Please verify your input and try again.",
  );
  assert.strictEqual(
    sanitizeProfileErrorMessage("Internal Server Error"),
    "Unable to save changes. Please verify your input and try again.",
  );
  assert.strictEqual(
    sanitizeProfileErrorMessage("Please enter a valid email address."),
    "Please enter a valid email address.",
  );
});

test("Profile Alerts: Prevents stacked duplicate alerts when firing success and error popups", async () => {
  const fired: Array<Record<string, unknown>> = [];
  let visible = true;
  let closedCount = 0;

  const mockSwal: SwalLike = {
    isVisible: () => visible,
    close: () => {
      closedCount++;
      visible = false;
    },
    fire: async (opts) => {
      fired.push(opts as Record<string, unknown>);
      visible = true;
      return { isConfirmed: true, isDenied: false, isDismissed: false };
    },
  };

  await showProfileUpdateSuccess("Name", async () => mockSwal);
  await showProfileUpdateError("Customer name is required.", async () => mockSwal);

  assert.strictEqual(closedCount, 2);
  assert.strictEqual(fired.length, 2);
  assert.strictEqual(fired[0].icon, "success");
  assert.strictEqual(fired[1].icon, "error");
});

test("Lead Detail Edit Helpers: Detects unchanged values and validates inputs", () => {
  const lead = {
    id: "lead-1",
    name: "Naman Vohra",
    mobile: "9876543210",
    normalizedMobile: "+919876543210",
    email: "naman@example.com",
    projectName: "Skyline Palms",
    requirement: "3 BHK",
    budgetMin: 5000000,
    budgetMax: undefined,
    source: "Website Enquiry",
    preferredContactTiming: "Morning",
    preferredLocation: "Whitefield",
    status: "ACTIVE",
    isActive: true,
    createdAt: "",
    updatedAt: "",
  } as IEnquiry;

  assert.strictEqual(
    hasDetailChanges(
      lead,
      buildDetailUpdate({ field: "name", value: "  Naman Vohra  ", maximum: "" }),
    ),
    false,
  );
  assert.strictEqual(
    hasDetailChanges(
      lead,
      buildDetailUpdate({ field: "name", value: "Naman Kumar", maximum: "" }),
    ),
    true,
  );
  assert.strictEqual(
    hasDetailChanges(
      lead,
      buildDetailUpdate({ field: "budget", value: "5000000", maximum: "" }),
    ),
    false,
  );
  assert.strictEqual(
    hasDetailChanges(
      lead,
      buildDetailUpdate({ field: "email", value: "", maximum: "" }),
    ),
    true,
  );
  assert.throws(
    () => buildDetailUpdate({ field: "email", value: "bad-email", maximum: "" }),
    /valid email/i,
  );
  assert.throws(
    () => buildDetailUpdate({ field: "name", value: "   ", maximum: "" }),
    /required/i,
  );
});

test("LeadWorkflowPage: Wires SweetAlert2 profile feedback, double-submit guards, and no duplicate success banner", () => {
  const pageSrc = fs.readFileSync(
    path.join(__dirname, "../src/features/sales-dashboard/LeadWorkflowPage.tsx"),
    "utf-8",
  );

  assert.ok(
    pageSrc.includes("showProfileUpdateSuccess") &&
      pageSrc.includes("showProfileUpdateError"),
    "LeadWorkflowPage imports and uses shared profile SweetAlert helpers",
  );
  assert.ok(
    pageSrc.includes("savingDetailRef") && pageSrc.includes("savingRemarkRef"),
    "LeadWorkflowPage guards detail and remark saves with synchronous refs",
  );
  assert.ok(
    pageSrc.includes("hasDetailChanges(lead, changes)"),
    "LeadWorkflowPage skips API call and success alert when profile detail is unchanged",
  );
  assert.ok(
    !pageSrc.includes('setSuccessMessage(\n        detailLabels[detailDraft.field] + " updated successfully."') &&
      !pageSrc.includes('setSuccessMessage("Lead remark updated successfully.")'),
    "LeadWorkflowPage avoids duplicate inline success banner alongside SweetAlert popup",
  );
});
