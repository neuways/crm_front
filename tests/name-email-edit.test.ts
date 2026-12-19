/**
 * Neuways CRM - Lead Workflow Customer Name & Email Edit UI Tests
 *
 * Verifies:
 * 1. LeadWorkflowPage exposes inline Edit for Name & Email Address via existing renderDetail/Pencil pattern.
 * 2. Customer Name validation rejects empty/whitespace-only values and trims valid names.
 * 3. Email Address validation rejects malformed formats, trims valid emails, and clears blank emails to null.
 * 4. Partial updates never overwrite sibling fields and Phone Number stays non-editable.
 * 5. Lead Details heading (`<h1>{lead.name}</h1>`), Cancel behavior, Not provided fallback,
 *    and 4-column desktop / responsive mobile layout remain intact.
 * 6. enquiryService.updateEnquiry emits listing/dashboard refresh sync signals on success.
 */

import assert from "node:assert";
import { test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildDetailUpdate,
  detailLabels,
} from "../src/features/sales-dashboard/utils/leadDetailEdit.js";
import { enquiryService } from "../src/services/enquiry.service.js";
import { api } from "../src/services/api.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const pagePath = path.join(
  __dirname,
  "../src/features/sales-dashboard/LeadWorkflowPage.tsx",
);
const pageSource = fs.readFileSync(pagePath, "utf-8");

test("Detail labels and inline edit wiring exist for Name and Email Address", () => {
  assert.strictEqual(detailLabels.name, "Name");
  assert.strictEqual(detailLabels.email, "Email Address");
  assert.ok(
    /renderDetail\(\s*"name"/.test(pageSource),
    "Name uses shared renderDetail inline edit wrapper",
  );
  assert.ok(
    /renderDetail\(\s*"email"/.test(pageSource),
    "Email Address uses shared renderDetail inline edit wrapper",
  );
  assert.ok(
    /{lead\.name}<\/h1>/.test(pageSource) || /<h1[^>]*>\s*\{lead\.name\}/.test(pageSource),
    "Lead Details page heading renders reactive lead.name",
  );
});

test("Customer Name validation trims valid names and rejects empty/whitespace", () => {
  assert.deepStrictEqual(
    buildDetailUpdate({ field: "name", value: "  Rahul Kumar  ", maximum: "" }),
    { name: "Rahul Kumar" },
  );
  assert.deepStrictEqual(
    buildDetailUpdate({
      field: "name",
      value: "  María José O'Connor  ",
      maximum: "",
    }),
    { name: "María José O'Connor" },
  );

  assert.throws(
    () => buildDetailUpdate({ field: "name", value: "", maximum: "" }),
    /Customer name is required/,
  );
  assert.throws(
    () => buildDetailUpdate({ field: "name", value: "   \t  ", maximum: "" }),
    /Customer name is required/,
  );
});

test("Email validation handles add, update, clear to null, and invalid rejection", () => {
  assert.deepStrictEqual(
    buildDetailUpdate({
      field: "email",
      value: "  rahul@example.com  ",
      maximum: "",
    }),
    { email: "rahul@example.com" },
  );

  // Clearing optional email sends null so backend unsets email & normalizedEmail
  assert.deepStrictEqual(
    buildDetailUpdate({ field: "email", value: "", maximum: "" }),
    { email: null },
  );
  assert.deepStrictEqual(
    buildDetailUpdate({ field: "email", value: "   ", maximum: "" }),
    { email: null },
  );

  for (const invalid of ["invalid", "a@b", "user name@example.com", "@test.com"]) {
    assert.throws(
      () => buildDetailUpdate({ field: "email", value: invalid, maximum: "" }),
      /valid email address/i,
      `Expected invalid email rejection for "${invalid}"`,
    );
  }
});

test("Phone number remains non-editable and responsive 4-column layout is preserved", () => {
  // Confirm phone number section is not wrapped in renderDetail
  assert.ok(!("mobile" in detailLabels), "Phone/mobile is not in editable detailLabels");
  assert.ok(
    !pageSource.includes('renderDetail("mobile"') &&
      !pageSource.includes('renderDetail(\n              "mobile"'),
    "Phone number must not use inline renderDetail",
  );
  assert.ok(
    pageSource.includes("grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"),
    "Preserves 4-column desktop and responsive mobile Enquiry Profile layout",
  );
  assert.ok(
    pageSource.includes("Not provided"),
    "Preserves 'Not provided' fallback for cleared/empty email",
  );
  assert.ok(
    pageSource.includes("setDetailDraft(null);\n                    setDetailError(\"\");") ||
      pageSource.includes("setDetailDraft(null);"),
    "Cancel action closes draft cleanly without saving",
  );
});

test("enquiryService.updateEnquiry emits listing/dashboard sync signal on success", async () => {
  const originalPatch = api.patch;
  const originalWindow = (globalThis as any).window;
  const dispatchedEvents: string[] = [];
  const storageWrites = new Map<string, string>();

  (globalThis as any).window = {
    localStorage: {
      setItem: (k: string, v: string) => storageWrites.set(k, v),
      getItem: (k: string) => storageWrites.get(k) ?? null,
    },
    dispatchEvent: (ev: { type: string }) => {
      dispatchedEvents.push(ev.type);
      return true;
    },
  };
  (globalThis as any).CustomEvent = class MockCustomEvent {
    type: string;
    detail: any;
    constructor(type: string, init?: { detail?: any }) {
      this.type = type;
      this.detail = init?.detail;
    }
  };

  (api as any).patch = async (_url: string, body: any) => ({
    success: true,
    data: {
      enquiry: {
        id: "lead-123",
        name: body.name ?? "Rahul Kumar",
        email: body.email ?? undefined,
      },
    },
  });

  try {
    const res = await enquiryService.updateEnquiry("lead-123", {
      name: "Rahul Kumar",
    });
    assert.strictEqual(res.success, true);
    assert.ok(
      dispatchedEvents.includes("nueways:followup-updated"),
      "Dispatches followup/lead sync event so dashboards and listings refresh updated lead",
    );
    assert.ok(
      storageWrites.has("nueways:followup-qualification-sync"),
      "Writes cross-tab sync timestamp",
    );
  } finally {
    (api as any).patch = originalPatch;
    (globalThis as any).window = originalWindow;
  }
});
