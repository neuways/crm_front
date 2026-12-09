import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const readSrc = (rel: string) => fs.readFileSync(path.join(__dirname, "../src", rel), "utf-8");

test("AdminDashboardPage renders period-filtered NewLeadTable, accountability refreshToken, URL sync, and avoids fake zeros on error", () => {
  const adminContent = readSrc("features/admin/AdminDashboardPage.tsx");

  // 1. New Leads wiring
  assert.ok(adminContent.includes("<NewLeadTable"), "AdminDashboardPage mounts NewLeadTable");
  assert.ok(adminContent.includes("newLeadsOnly: true"), "Admin fetches newLeadsOnly: true");
  assert.ok(adminContent.includes('dateField: "createdAt"'), "Admin New Leads filters by createdAt");
  assert.ok(adminContent.includes("period: selectedPeriod"), "Admin passes selectedPeriod to API");
  assert.ok(adminContent.includes("selectedPeriod={selectedPeriod}"), "Admin wires selectedPeriod to child sections");

  // 2. Refresh & URL sync
  assert.ok(
    adminContent.includes("refreshToken={accountabilityRefreshToken}"),
    "Admin Dashboard Refresh updates TeamActivityAccountabilityPanel"
  );
  assert.ok(
    adminContent.includes("urlPeriod !== selectedPeriod"),
    "Admin syncs external URL ?period= changes"
  );

  // 3. No fake zeros rendered below ErrorState when initial fetch fails
  const errorBranchPos = adminContent.indexOf(") : error && !summary ? (");
  const newLeadPos = adminContent.indexOf("<NewLeadTable");
  const followUpMgrPos = adminContent.indexOf("<SalesFollowUpManager");
  assert.ok(errorBranchPos !== -1 && newLeadPos > errorBranchPos && followUpMgrPos > newLeadPos);
  const section4APos = adminContent.indexOf("Section 4A:");
  assert.ok(
    section4APos > errorBranchPos,
    "Section 4A outcome cards, NewLeadTable, and SalesFollowUpManager stay gated behind error && !summary check"
  );
});

test("ManagerDashboardPage includes self + team in New Leads, supports URL sync, and prevents fake zeros", () => {
  const mgrContent = readSrc("features/manager/ManagerDashboardPage.tsx");

  assert.ok(mgrContent.includes("includeSelf: true"), "Manager & TL dashboard New Leads requests includeSelf: true");
  assert.ok(mgrContent.includes('dateField: "createdAt"'), "Manager & TL New Leads filters by createdAt");
  assert.ok(mgrContent.includes("resetPeriodScopedState()"), "Clears period-scoped state when switching periods");
  assert.ok(mgrContent.includes("isTeamLeader ? \"Team Leader Dashboard\" : \"Manager Dashboard\""), "Supports both Manager and TL headers");
});

test("Admin, Manager, and TL headers follow SalesDashboardPage layout parity without compressing desktop description", () => {
  const salesContent = readSrc("features/sales-dashboard/SalesDashboardPage.tsx");
  const adminContent = readSrc("features/admin/AdminDashboardPage.tsx");
  const mgrContent = readSrc("features/manager/ManagerDashboardPage.tsx");

  // Verify reference SalesDashboardPage header structure
  assert.ok(salesContent.includes("<span>Neuways CRM</span>"));
  assert.ok(salesContent.includes("<PeriodSelector"));

  for (const [name, content] of [
    ["AdminDashboardPage", adminContent],
    ["ManagerDashboardPage", mgrContent],
  ] as const) {
    assert.ok(content.includes("<span>Neuways CRM</span>"), `${name} includes CRM breadcrumb`);
    assert.ok(content.includes("xl:flex-1 xl:min-w-[400px]"), `${name} prevents desktop welcome description compression`);
    assert.ok(content.includes("max-w-2xl leading-relaxed"), `${name} matches Sales Dashboard subtitle styling`);
    assert.ok(content.includes("xl:flex-col xl:items-end 2xl:flex-row 2xl:items-center"), `${name} aligns period filters & buttons without compressing left column`);
    assert.ok(
      !content.includes('className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 w-full lg:w-auto shrink-0"'),
      `${name} removes shrink-0 from right controls wrapper`
    );
    assert.ok(
      content.includes("grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2 w-full sm:w-auto"),
      `${name} uses balanced 2-column mobile grid & flex desktop controls matching SalesDashboardPage`
    );
    assert.ok(content.includes("<PeriodSelector"), `${name} includes PeriodSelector`);
    assert.ok(content.includes("Refresh"), `${name} includes Refresh button`);
  }

  assert.ok(!mgrContent.includes("sm:whitespace-nowrap"), "ManagerDashboardPage h1 avoids forced nowrap overflow");
  assert.ok(!mgrContent.includes("col-span-3"), "ManagerDashboardPage removes asymmetric col-span-3 grid rule");
});

test("TeamActivityAccountabilityPanel clears stale metrics on error and supports refreshToken", () => {
  const panelContent = readSrc("features/reporting/components/TeamActivityAccountabilityPanel.tsx");
  assert.ok(panelContent.includes("refreshToken?: number;"), "Panel accepts refreshToken prop");
  assert.ok(panelContent.includes("[loadReport, refreshToken]"), "Reloads when refreshToken increments");
  assert.ok(panelContent.includes("setEmployees([]);"), "Clears stale employees on API failure");
  assert.ok(panelContent.includes("setSummary(null);"), "Clears stale summary on API failure");
});

test("Client enquiryService forwards includeSelf param for Manager/TL dashboard New Leads", () => {
  const svcContent = readSrc("services/enquiry.service.ts");
  assert.ok(svcContent.includes("includeSelf?: boolean;"), "Client EnquiryService query interface accepts includeSelf");
  assert.ok(svcContent.includes('searchParams.set("includeSelf"'), "Client EnquiryService serializes includeSelf");
});

test("useSalesDashboard paginates remaining pages when totalPages > 1 without silent 100-record truncation", () => {
  const hookContent = readSrc("features/sales-dashboard/hooks/useSalesDashboard.ts");
  assert.ok(hookContent.includes("if (totalPages > 1)"), "Detects multi-page Sales lead pipelines");
  assert.ok(hookContent.includes("page: pageNum"), "Fetches remaining pages cleanly beyond limit=100");
});
