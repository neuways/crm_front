/**
 * Neuways CRM — Manual vs Automation Unassigned Lead Separation UI Tests
 */

import assert from "node:assert";
import { test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  formatAutomationProviderLabel,
  formatLeadSourceBadgeText,
  isAutomationEnquiry,
  resolveAutomationLocationDisplay,
} from "../src/types/enquiry.types.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_SRC = path.join(__dirname, "../src");

test("Origin helpers format Google Maps / Google Search badges and safely handle missing metadata", () => {
  assert.strictEqual(isAutomationEnquiry({ source: "Website Enquiry" }), false);
  assert.strictEqual(isAutomationEnquiry({ source: "SerpApi" }), true);
  assert.strictEqual(isAutomationEnquiry({ unassignedReason: "Lead automation — pending manual Admin assignment" }), true);
  assert.strictEqual(isAutomationEnquiry({ leadOrigin: "AUTOMATION", source: "Custom" }), true);
  assert.strictEqual(isAutomationEnquiry(null), false);

  assert.strictEqual(formatAutomationProviderLabel("serpapi"), "SerpApi");
  assert.strictEqual(formatAutomationProviderLabel("outscraper"), "Outscraper");
  assert.strictEqual(formatAutomationProviderLabel("apify"), "Apify");

  assert.strictEqual(
    formatLeadSourceBadgeText({
      leadOrigin: "AUTOMATION",
      source: "SerpApi",
      automationMetadata: { provider: "serpapi", searchEngine: "Google Maps" },
    }),
    "SerpApi · Google Maps",
  );
  assert.strictEqual(
    formatLeadSourceBadgeText({
      leadOrigin: "AUTOMATION",
      source: "SerpApi",
      automationMetadata: { provider: "serpapi", searchEngine: "Google Search" },
    }),
    "SerpApi · Google Search",
  );
  assert.strictEqual(formatLeadSourceBadgeText({ source: "Walk-in" }), "Walk-in Customer");
  assert.strictEqual(formatLeadSourceBadgeText(undefined), "");

  const loc = resolveAutomationLocationDisplay({
    provider: "serpapi",
    searchEngine: "Google Maps",
    city: "Delhi",
    requestedLocation: "Chandni Chowk, Delhi",
  });
  assert.strictEqual(loc.city, "Delhi");
  assert.strictEqual(loc.locality, "Chandni Chowk");
  assert.strictEqual(loc.combined, "Chandni Chowk, Delhi");
  assert.deepStrictEqual(resolveAutomationLocationDisplay(undefined), {
    city: "",
    locality: "",
    combined: "",
  });
});

test("LeadsPage adds Manual Leads & Automation Leads sub-tabs inside Unassigned Leads with independent state & Back restoration", () => {
  const page = fs.readFileSync(path.join(CLIENT_SRC, "features/leads/LeadsPage.tsx"), "utf8");
  assert.ok(page.includes('data-testid="unassigned-subtab-manual"'));
  assert.ok(page.includes('data-testid="unassigned-subtab-automation"'));
  assert.ok(page.includes("Manual Leads"));
  assert.ok(page.includes("Automation Leads"));
  assert.ok(page.includes("UserRound"));
  assert.ok(page.includes("Bot"));
  assert.ok(page.includes("leadOrigin: 'MANUAL'"));
  assert.ok(page.includes("leadOrigin: 'AUTOMATION'"));
  assert.ok(page.includes("unassignedCounts"));
  assert.ok(page.includes("origin: nextSub.toLowerCase()"));
  assert.ok(page.includes("AutomationUnassignedLeadTable"));
  assert.ok(page.includes("AssignLeadModal"));
});

test("AutomationUnassignedLeadTable and AutomationBusinessDetailsModal follow 9-col layout, separate mobile column, clickable business name, and zero fabrication rules", () => {
  const table = fs.readFileSync(
    path.join(CLIENT_SRC, "features/leads/components/AutomationUnassignedLeadTable.tsx"),
    "utf8",
  );
  const modal = fs.readFileSync(
    path.join(CLIENT_SRC, "features/leads/components/AutomationBusinessDetailsModal.tsx"),
    "utf8",
  );
  const page = fs.readFileSync(
    path.join(CLIENT_SRC, "features/leads/LeadsPage.tsx"),
    "utf8",
  );

  for (const col of [
    "Business Name",
    "Mobile Number",
    "Business Category",
    "Location",
    "Source &amp; Platform",
    "Fetched Date &amp; Time",
    "Assignment Status",
    "Actions",
  ]) {
    assert.ok(table.includes(col), `Automation table column missing: ${col}`);
  }
  assert.ok(table.includes('automation-business-name-link-'), "Business Name must be clickable link");
  assert.ok(table.includes('copy-mobile-btn-'), "Mobile column must include copy button");
  assert.ok(table.includes('tel:'), "Mobile column must include click-to-call tel: link");
  assert.ok(table.includes('e.stopPropagation()'), "Row links/actions must stop event propagation");
  assert.ok(table.includes('onOpenLeadDetails'), "Clickable Business Name must call onOpenLeadDetails");
  for (const action of ["View Details", "Log Call", "Follow-up", "Assign", "Reset Filters"]) {
    assert.ok(table.includes(action), `Automation table action missing: ${action}`);
  }
  assert.strictEqual(table.includes("Property / Project"), false);
  assert.strictEqual(table.includes("Budget &amp; Requirement"), false);

  // Unified authoritative counts & Admin-only Export Excel dropdown
  assert.ok(page.includes("unassignedCountsSeqRef"), "Counts must be sequence-guarded against stale responses");
  assert.ok(page.includes("renderUnassignedBadgeValue"), "Badges must distinguish loading, 0, and error");
  assert.ok(page.includes("unassignedScrollY"), "Scroll position must be persisted on Lead Details navigation");
  assert.ok(page.includes('data-testid="unassigned-export-excel-btn"'), "Export Excel button missing");
  assert.ok(page.includes('data-testid="export-option-all"'));
  assert.ok(page.includes('data-testid="export-option-manual"'));
  assert.ok(page.includes('data-testid="export-option-automation"'));
  assert.ok(page.includes('data-testid="export-option-filtered"'));
  assert.ok(page.includes('data-testid="export-option-selected"'));
  assert.ok(page.includes("No Leads Available"));
  assert.ok(page.includes("There are no unassigned leads available for export."));

  // Modal sections A, B, C & safe fallback
  assert.ok(modal.includes("Section A — Business Information"));
  assert.ok(modal.includes("Section B — Source Information"));
  assert.ok(modal.includes("Section C — Verification Information"));
  assert.ok(modal.includes("Not Available"));
  assert.ok(modal.includes("isAdmin"));
  assert.ok(modal.includes("CRM Imported Date &amp; Time"));
  assert.ok(modal.includes("Fetched Date &amp; Time"));
  assert.ok(modal.includes("do not assume owner or buyer"));
});

test("Source badge is preserved across NewLeadTable, LeadWorkflowPage, CompletedDealDetailPage, and LeadAutomationPage UI polish", () => {
  const newTable = fs.readFileSync(
    path.join(CLIENT_SRC, "features/sales-dashboard/components/NewLeadTable.tsx"),
    "utf8",
  );
  const workflow = fs.readFileSync(
    path.join(CLIENT_SRC, "features/sales-dashboard/LeadWorkflowPage.tsx"),
    "utf8",
  );
  const dealDetail = fs.readFileSync(
    path.join(CLIENT_SRC, "features/sales-dashboard/CompletedDealDetailPage.tsx"),
    "utf8",
  );
  const autoPage = fs.readFileSync(
    path.join(CLIENT_SRC, "features/lead-automation/LeadAutomationPage.tsx"),
    "utf8",
  );

  assert.ok(newTable.includes("AutomationSourceBadge"));
  assert.ok(workflow.includes("AutomationSourceBadge"));
  assert.ok(workflow.includes('data-testid="lead-details-automation-info"'));
  assert.ok(dealDetail.includes("AutomationSourceBadge"));

  // Small UI improvements in LeadAutomationPage
  assert.ok(autoPage.includes("sm:w-[152px]"), "Find Leads button must be compact on desktop");
  assert.ok(autoPage.includes("h-[40px]"), "Find Leads button must align to 40px height");
  assert.ok(autoPage.includes("View CRM Lead"), "Imported records must include View CRM Lead action");
  assert.ok(autoPage.includes("/admin/leads/${row.crmLeadId}/workflow"));
});
