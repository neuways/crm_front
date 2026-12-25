/**
 * Neuways CRM — Lead Automation Admin UI & Confidentiality Checks
 */

import assert from "node:assert";
import { test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SERPAPI_LEAD_SOURCE, formatLeadSourceLabel } from "../src/types/enquiry.types.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_SRC = path.join(__dirname, "../src");

test("SERPAPI_LEAD_SOURCE is registered separately from DATA_CALLING", () => {
  assert.strictEqual(SERPAPI_LEAD_SOURCE, "SerpApi");
  assert.strictEqual(formatLeadSourceLabel("SerpApi"), "SerpApi");
  assert.strictEqual(formatLeadSourceLabel("DATA_CALLING"), "Data Calling");
});

test("Lead Automation nav item is strictly ADMIN-only in AppSidebar", () => {
  const sidebar = fs.readFileSync(path.join(CLIENT_SRC, "components/layout/AppSidebar.tsx"), "utf8");
  const matches = sidebar.match(/Lead Automation/g) || [];
  assert.strictEqual(matches.length, 1, "Lead Automation must appear ONLY in adminNavItems");
  assert.ok(sidebar.includes('path: "/admin/lead-automation"'));
});

test("Lead Automation route is protected strictly for ADMIN in AppRoutes", () => {
  const routes = fs.readFileSync(path.join(CLIENT_SRC, "routes/AppRoutes.tsx"), "utf8");
  const idx = routes.indexOf('path="admin/lead-automation"');
  assert.ok(idx !== -1, "Route admin/lead-automation must be registered");
  const snippet = routes.slice(idx, idx + 220);
  assert.ok(snippet.includes("allowedRoles={['ADMIN']}"), "Route must allow ADMIN only");
});

test("LeadAutomationPage implements simplified 5-section non-technical UI, preserves Advanced Settings, and protects secrets", () => {
  const page = fs.readFileSync(
    path.join(CLIENT_SRC, "features/lead-automation/LeadAutomationPage.tsx"),
    "utf8",
  );
  const service = fs.readFileSync(
    path.join(CLIENT_SRC, "services/lead-automation.service.ts"),
    "utf8",
  );

  // 1. Clean horizontal Automation Status Header + single contextual button
  assert.ok(page.includes('data-testid="automation-status-header"'));
  assert.ok(page.includes('data-testid="automation-live-status-badge"'));
  assert.ok(page.includes("Automation Running"));
  assert.ok(page.includes("Automation Paused"));
  assert.ok(page.includes("Finding Leads"));
  assert.ok(page.includes("Connection Problem"));
  assert.ok(page.includes("Credits Exhausted"));
  for (const label of [
    "Retry Connection",
    "Pause Automation",
    "Start Automation",
    "Resume Automation",
  ]) {
    assert.ok(page.includes(label), `Contextual status control missing: ${label}`);
  }
  assert.ok(page.includes("getLiveStatus"));
  assert.ok(page.includes("STATUS_UNAVAILABLE"));
  assert.ok(page.includes("lastSeenFetchAtRef"), "Dashboard must auto-refresh when a background fetch completes");
  assert.ok(page.includes("new business contact"), "Dashboard must show toast notification with saved new contact count");
  assert.ok(page.includes("30_000"), "Live status polling must run every 30 seconds");

  // 2. Exactly 5 primary clickable Summary Cards
  for (const label of [
    "Total Business Contacts",
    "Today's New Contacts",
    "Ready for Review",
    "Imported Leads",
    "Remaining API Credits",
  ]) {
    assert.ok(page.includes(label), `Primary summary card missing: ${label}`);
  }

  // 3. Simple Business Search: "Find Business Leads"
  assert.ok(page.includes("Find Business Leads"));
  assert.ok(page.includes('data-testid="simple-category-select"'));
  assert.ok(page.includes('data-testid="simple-location-select"'));
  assert.ok(page.includes('data-testid="find-leads-btn"'));
  assert.ok(page.includes("All Business Categories"));
  assert.ok(page.includes("All Delhi NCR"));
  assert.ok(page.includes("<optgroup"));

  // 4. Simplified 7-column Business Leads table + Details modal (no empty property/budget columns)
  for (const col of [
    "Business Name",
    "Mobile Number",
    "Business Category",
    "Location",
    "Status",
    "Actions",
  ]) {
    assert.ok(page.includes(col), `Table column missing: ${col}`);
  }
  for (const action of ["View Details", "Import to CRM", "Skip"]) {
    assert.ok(page.includes(action), `Row action missing: ${action}`);
  }
  assert.ok(page.includes("Has Official Website"));
  assert.ok(page.includes("Has Expansion Evidence"));
  assert.ok(page.includes("Business Contact — Property Interest Unverified"));
  assert.ok(page.includes("Mark Verified"));
  assert.ok(page.includes("formatCleanLocationLabel"));
  assert.strictEqual(page.includes(">Budget<"), false, "Default table must not show empty Budget column");
  assert.strictEqual(page.includes(">Required Area<"), false, "Default table must not show empty Required Area column");
  assert.strictEqual(page.includes(">UNKNOWN<"), false, "Default table must not spam UNKNOWN values");

  // 5. Collapsible Advanced Settings panel preserving all technical controls
  assert.ok(page.includes('data-testid="toggle-advanced-settings-btn"'));
  assert.ok(page.includes('data-testid="advanced-settings-panel"'));
  assert.ok(page.includes("useState(false)"), "Advanced Settings must start collapsed by default");

  // 6. Mixed distribution Sort/View dropdown, Category/Location filters, LAST SEARCH vs NEXT SEARCH, and new-contacts banner
  assert.ok(page.includes('data-testid="prospect-sort-select"'));
  for (const opt of [
    "Mixed Leads — Default",
    "Latest First",
    "Oldest First",
    "Business Category",
    "Location Wise",
  ]) {
    assert.ok(page.includes(opt), `Sort / View option missing: ${opt}`);
  }
  assert.ok(page.includes('data-testid="prospect-category-filter"'));
  assert.ok(page.includes('data-testid="prospect-location-filter"'));
  assert.ok(page.includes('data-testid="last-search-panel"'));
  assert.ok(page.includes('data-testid="next-search-panel"'));
  assert.ok(page.includes("LAST SEARCH"));
  assert.ok(page.includes("NEXT SEARCH"));
  assert.ok(page.includes("New business contacts available"));
  assert.ok(page.includes("nw_lead_automation_ui_state_v1"));
  for (const adv of [
    "Advanced Settings",
    "API Provider Status",
    "Test Connection",
    "Worker Heartbeat",
    "Search Mode",
    "Search Engine",
    "Execution Interval (Hours)",
    "Multi-Location Search Mode",
    "Auto-Import (Disabled by default)",
    "Property Type Configuration",
    "Business Categories",
    "Delhi NCR Markets",
    "Buyer Requirement Keywords",
    "Expansion Keywords",
    "Custom Keywords",
    "Search Rotation",
    "Location Coverage",
    "Automation History",
  ]) {
    assert.ok(page.includes(adv), `Advanced Settings section missing: ${adv}`);
  }

  // Navigation, security & UX safeguards
  assert.ok(page.includes("BackButton"), "Existing BackButton component must be used");
  assert.ok(page.includes('rel="noopener noreferrer"'), "External links must use rel=noopener noreferrer");
  assert.ok(page.includes("Swal.fire"), "Confirmations must use SweetAlert2");
  assert.ok(page.includes("overflow-x-auto"), "Tables must support mobile horizontal scroll");

  // Zero secret exposure in frontend code
  assert.strictEqual(page.includes("SERPAPI_API_KEY"), false);
  assert.strictEqual(page.includes("VITE_SERPAPI"), false);
  assert.strictEqual(service.includes("SERPAPI_API_KEY"), false);
  assert.strictEqual(service.includes("VITE_SERPAPI"), false);

  // Custom search limit inputs remain removed
  assert.strictEqual(page.includes("Daily Limit"), false);
  assert.strictEqual(page.includes("Monthly Cap"), false);
  assert.strictEqual(page.includes("dailySearchLimit"), false);
  assert.strictEqual(page.includes("config.monthlySearchLimit"), false);
  assert.strictEqual(page.includes("hourlySearchLimit"), false);
  assert.strictEqual(page.includes("reservedCredits"), false);

  // Mixed Hourly Run Summary & Pool/Multi-Search Credit Controls
  assert.ok(page.includes('data-testid="run-summary-panel"'));
  assert.ok(page.includes("LATEST HOURLY CYCLE SUMMARY"));
  assert.ok(page.includes("Pool Backlog Eligible:"));
  assert.ok(page.includes("Process Shared Eligible Contact Pool"));
  assert.ok(page.includes("Approve Multi-Search per Hourly Run"));

  const leadsPage = fs.readFileSync(
    path.join(CLIENT_SRC, "features/leads/LeadsPage.tsx"),
    "utf8",
  );
  assert.ok(
    leadsPage.includes("sortMode:\n          sortMode !== 'RECENTLY_UPDATED' && !autoFilters.category.trim()\n            ? 'MIXED'\n            : undefined") ||
      leadsPage.includes("sortMode !== 'RECENTLY_UPDATED' && !autoFilters.category.trim()"),
    "Automation unassigned leads must default to MIXED ordering when no explicit single category is filtered",
  );

  // Interactive Auto Import ON/OFF Toggle, Confirmation, Progress & Mode Synchronization
  assert.ok(page.includes('data-testid="auto-import-toggle"'));
  assert.ok(page.includes('role="switch"'));
  assert.ok(page.includes('data-testid="automation-mode-badge"'));
  assert.ok(page.includes("Mode: Automatic Fetch +"));
  assert.ok(page.includes("Enable Auto Import?"));
  assert.ok(
    page.includes(
      "eligible business contacts are currently available. Eligible contacts will automatically be imported into Unassigned Automation Leads, including future eligible contacts.",
    ),
  );
  assert.ok(
    page.includes(
      "Auto Import disabled. Business lead fetching will continue for manual review.",
    ),
  );
  assert.ok(page.includes('data-testid="auto-import-progress-banner"'));
  assert.ok(page.includes("Importing eligible contacts..."));
  assert.ok(
    page.includes("setConfig(prevConfig)") && page.includes("setLiveStatus(prevLive)"),
    "Failed Auto Import toggle must restore previous confirmed state",
  );
  assert.ok(service.includes("/lead-automation/auto-import"));
  assert.ok(service.includes("/lead-automation/auto-import/status"));
});
