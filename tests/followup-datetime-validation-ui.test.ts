/**
 * Neuways CRM - Mandatory Follow-up Date & Time Validation UI Regression Tests
 */

import assert from "node:assert";
import { test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  FOLLOW_UP_ALERT_COPY,
  formatIstDateTimeDisplay,
  getAutoRetryFollowUpParts,
  getIstNowParts,
  validateDealCompletionDateTimeClient,
  validateManualNextFollowUp,
} from "../src/utils/followUpValidation.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_SRC = path.join(__dirname, "../src");

test("Client validator: rejects missing date, missing time, and past next follow-up; accepts future", () => {
  const now = new Date("2026-12-23T09:00:00.000Z"); // 14:30 IST
  const ist = getIstNowParts(now);
  assert.strictEqual(ist.dateKey, "2026-12-23");
  assert.strictEqual(ist.time24, "14:30");

  assert.deepStrictEqual(validateManualNextFollowUp("", "", now), {
    ok: false,
    kind: "MISSING_NEXT",
    field: "date",
  });
  assert.deepStrictEqual(validateManualNextFollowUp("2026-12-24", "", now), {
    ok: false,
    kind: "MISSING_NEXT",
    field: "time",
  });
  assert.deepStrictEqual(validateManualNextFollowUp("", "16:00", now), {
    ok: false,
    kind: "MISSING_NEXT",
    field: "date",
  });
  assert.deepStrictEqual(validateManualNextFollowUp("2026-12-22", "18:00", now), {
    ok: false,
    kind: "PAST_NEXT",
    field: "date",
  });
  assert.deepStrictEqual(validateManualNextFollowUp("2026-12-23", "14:30", now), {
    ok: false,
    kind: "PAST_NEXT",
    field: "time",
  });
  assert.deepStrictEqual(validateManualNextFollowUp("2026-12-23", "14:31", now), {
    ok: true,
  });
  assert.deepStrictEqual(validateManualNextFollowUp("2026-12-24", "10:00", now), {
    ok: true,
  });
});

test("Client validator: Deal Done allows past/current IST timestamps and rejects missing or future", () => {
  const now = new Date("2026-12-23T09:00:00.000Z"); // 14:30 IST
  assert.deepStrictEqual(validateDealCompletionDateTimeClient("", "", now), {
    ok: false,
    kind: "MISSING_DEAL",
    field: "date",
  });
  assert.deepStrictEqual(validateDealCompletionDateTimeClient("2026-12-23", "", now), {
    ok: false,
    kind: "MISSING_DEAL",
    field: "time",
  });
  assert.deepStrictEqual(validateDealCompletionDateTimeClient("2026-12-23", "14:31", now), {
    ok: false,
    kind: "FUTURE_DEAL",
    field: "time",
  });
  assert.deepStrictEqual(validateDealCompletionDateTimeClient("2026-12-24", "09:00", now), {
    ok: false,
    kind: "FUTURE_DEAL",
    field: "date",
  });
  assert.deepStrictEqual(validateDealCompletionDateTimeClient("2026-12-23", "14:30", now), {
    ok: true,
  });
  assert.deepStrictEqual(validateDealCompletionDateTimeClient("2026-12-22", "11:15", now), {
    ok: true,
  });
  const formatted = formatIstDateTimeDisplay("2026-12-23T09:00:00.000Z");
  assert.ok(formatted.includes("23") && formatted.toLowerCase().includes("pm"), `IST format includes date and PM: ${formatted}`);
});

test("SweetAlert2 exact validation copy and modal z-index override configured", () => {
  assert.strictEqual(FOLLOW_UP_ALERT_COPY.MISSING_NEXT.title, "Date & Time Required");
  assert.strictEqual(
    FOLLOW_UP_ALERT_COPY.MISSING_NEXT.text,
    "Please select the next follow-up date and time before submitting this update.",
  );
  assert.strictEqual(FOLLOW_UP_ALERT_COPY.MISSING_NEXT.confirmButtonText, "OK, Got It");
  assert.strictEqual(FOLLOW_UP_ALERT_COPY.PAST_NEXT.title, "Invalid Follow-up Date & Time");
  assert.strictEqual(
    FOLLOW_UP_ALERT_COPY.PAST_NEXT.text,
    "Please select a future date and time for the next follow-up.",
  );
  assert.strictEqual(FOLLOW_UP_ALERT_COPY.MISSING_DEAL.title, "Deal Completion Date & Time Required");
  assert.strictEqual(
    FOLLOW_UP_ALERT_COPY.MISSING_DEAL.text,
    "Please enter the actual date and time when the deal was completed.",
  );
  assert.strictEqual(FOLLOW_UP_ALERT_COPY.FUTURE_DEAL.title, "Invalid Deal Completion Date");
  assert.strictEqual(
    FOLLOW_UP_ALERT_COPY.FUTURE_DEAL.text,
    "Deal completion date and time cannot be in the future.",
  );

  const globalsCss = fs.readFileSync(path.join(CLIENT_SRC, "styles/globals.css"), "utf-8");
  assert.ok(
    globalsCss.includes(".swal2-container") && globalsCss.includes("z-index: 9999 !important"),
    "globals.css raises SweetAlert2 container z-index above modals",
  );
});

test("FollowUpUpdateForm & FollowUpModal enforce no silent defaults, clear stale dates on outcome switch, and require Deal Completion fields", () => {
  const formSrc = fs.readFileSync(
    path.join(CLIENT_SRC, "features/sales-dashboard/components/FollowUpUpdateForm.tsx"),
    "utf-8",
  );
  assert.ok(formSrc.includes("<form noValidate onSubmit={handleSubmit}"), "FollowUpUpdateForm uses noValidate so SweetAlert fires");
  assert.ok(formSrc.includes("validateManualNextFollowUp"), "FollowUpUpdateForm validates manual future next follow-up");
  assert.ok(formSrc.includes("validateDealCompletionDateTimeClient"), "FollowUpUpdateForm validates Deal Done timestamp");
  assert.ok(formSrc.includes("showFollowUpValidationAlert"), "FollowUpUpdateForm uses SweetAlert2 validation helper");
  assert.ok(formSrc.includes("Deal Completion Date"), "FollowUpUpdateForm renders Deal Completion Date");
  assert.ok(formSrc.includes("Deal Completion Time"), "FollowUpUpdateForm renders Deal Completion Time");
  assert.ok(formSrc.includes("auto-current-timestamp-notice"), "FollowUpUpdateForm displays automatic IST timestamp notice for NO_ANSWER / SWITCHED_OFF");
  assert.ok(formSrc.includes("auto-closure-timestamp-info"), "FollowUpUpdateForm displays automatic IST timestamp notice for closures");
  assert.ok(formSrc.includes("if (isChangingOutcome)"), "FollowUpUpdateForm clears stale date/time values when switching outcomes");
  assert.ok(!formSrc.includes("setNextFollowUpTime('10:30')") && !formSrc.includes("useState<string>('10:30')"), "No silent default nextFollowUpTime");
  assert.ok(!formSrc.includes("setNextFollowUpDate(tomorrow"), "No silent tomorrow default for CALL_BACK_REQUESTED");

  const modalSrc = fs.readFileSync(
    path.join(CLIENT_SRC, "features/sales-dashboard/components/FollowUpModal.tsx"),
    "utf-8",
  );
  assert.ok(modalSrc.includes("modal-deal-completion-date"), "FollowUpModal Step 4 includes Deal Completion Date input");
  assert.ok(modalSrc.includes("modal-deal-completion-time"), "FollowUpModal Step 4 includes Deal Completion Time input");
  assert.ok(modalSrc.includes("validateManualNextFollowUp"), "FollowUpModal validates manual future date/time");
  assert.ok(modalSrc.includes("validateDealCompletionDateTimeClient"), "FollowUpModal validates Deal Completion date/time");
  assert.ok(!modalSrc.includes("useState<string>('10:00')"), "FollowUpModal has no silent default nextFollowUpTime");
});

test("Authorized views display Deal Completion timestamp in IST and respect hierarchy restrictions", () => {
  const leadPage = fs.readFileSync(
    path.join(CLIENT_SRC, "features/sales-dashboard/LeadWorkflowPage.tsx"),
    "utf-8",
  );
  const historyComp = fs.readFileSync(
    path.join(CLIENT_SRC, "features/sales-dashboard/components/PreviousFollowUpHistorySection.tsx"),
    "utf-8",
  );
  const completedDeals = fs.readFileSync(
    path.join(CLIENT_SRC, "features/sales-dashboard/CompletedDealsPage.tsx"),
    "utf-8",
  );
  const dealDetail = fs.readFileSync(
    path.join(CLIENT_SRC, "features/sales-dashboard/CompletedDealDetailPage.tsx"),
    "utf-8",
  );
  const drilldown = fs.readFileSync(
    path.join(CLIENT_SRC, "features/team-performance/components/EmployeeLeadDrilldownSection.tsx"),
    "utf-8",
  );

  assert.ok(leadPage.includes("lead-deal-completion-time"), "LeadWorkflowPage renders Deal Completion Date & Time (IST)");
  assert.ok(historyComp.includes("history-deal-completion-time"), "PreviousFollowUpHistorySection renders Deal Completed (IST)");
  assert.ok(completedDeals.includes("formatIstDateTimeDisplay"), "CompletedDealsPage formats completion timestamp in IST");
  assert.ok(dealDetail.includes("Deal Completion Date &amp; Time (IST)"), "CompletedDealDetailPage shows Deal Completion Date & Time (IST)");
  assert.ok(
    drilldown.includes("!row.isAccessRestricted && row.dealCompletionAt"),
    "Team Performance drilldown gates Deal Completion Time on !isAccessRestricted",
  );
});

test("Auto +1h retry helper supports IST 24/7 midnight, month, and year rollovers and UI shows read-only fields + exact message", () => {
  // Normal daytime: 2026-12-24 14:30 IST (09:00Z) -> 2026-12-24 15:30 IST
  const day = getAutoRetryFollowUpParts(new Date("2026-12-24T09:00:00.000Z"));
  assert.strictEqual(day.dateKey, "2026-12-24");
  assert.strictEqual(day.time24, "15:30");

  // Midnight rollover: 2026-12-24 23:30 IST (18:00Z) -> 2026-12-25 00:30 IST
  const midnight = getAutoRetryFollowUpParts(new Date("2026-12-24T18:00:00.000Z"));
  assert.strictEqual(midnight.dateKey, "2026-12-25");
  assert.strictEqual(midnight.time24, "00:30");

  // Month & Year rollover: 2026-12-31 23:30 IST (18:00Z) -> 2027-01-01 00:30 IST
  const yearRoll = getAutoRetryFollowUpParts(new Date("2026-12-31T18:00:00.000Z"));
  assert.strictEqual(yearRoll.dateKey, "2027-01-01");
  assert.strictEqual(yearRoll.time24, "00:30");

  const formSrc = fs.readFileSync(
    path.join(CLIENT_SRC, "features/sales-dashboard/components/FollowUpUpdateForm.tsx"),
    "utf-8",
  );
  assert.ok(
    formSrc.includes("Next follow-up will be automatically scheduled 1 hour after submission."),
    "FollowUpUpdateForm renders exact +1 hour auto-schedule message",
  );
  assert.ok(
    formSrc.includes("readOnly={isAutoCurrentOutcome}"),
    "FollowUpUpdateForm makes auto-calculated date and time fields read-only",
  );

  const modalSrc = fs.readFileSync(
    path.join(CLIENT_SRC, "features/sales-dashboard/components/FollowUpModal.tsx"),
    "utf-8",
  );
  assert.ok(
    modalSrc.includes("Next follow-up will be automatically scheduled 1 hour after submission."),
    "FollowUpModal renders exact +1 hour auto-schedule message",
  );
  assert.ok(
    modalSrc.includes("readOnly={isModalAutoRetry}"),
    "FollowUpModal makes auto-calculated date and time fields read-only",
  );
});
