/**
 * Neuways CRM — Three-Dashboard Hierarchy Filter & Admin-Only Lead Details Assignment UI Tests
 */

import assert from "node:assert";
import { test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_SRC = path.join(__dirname, "../src");

test("Shared HierarchyLeadFilter component handles ADMIN, MANAGER, TEAM_LEADER, and hides for SALES", () => {
  const src = fs.readFileSync(
    path.join(CLIENT_SRC, "components/ui/HierarchyLeadFilter.tsx"),
    "utf8",
  );
  assert.ok(src.includes("getHierarchyFilterOptions()"), "Must load real employee directory");
  assert.ok(src.includes("All Managers"));
  assert.ok(src.includes("All Team Leaders"));
  assert.ok(src.includes("All Sales Agents"));
  assert.ok(src.includes('if (role === "SALES")'), "Must hide for SALES");
  assert.ok(src.includes("teamLeaderId: \"ALL\""), "Changing Manager must reset TL");
  assert.ok(src.includes("salesAgentId: \"ALL\""), "Changing parent must reset Sales Agent");
});

test("AdminDashboardPage integrates HierarchyLeadFilter with persistence, pagination reset, and export parity", () => {
  const src = fs.readFileSync(
    path.join(CLIENT_SRC, "features/admin/AdminDashboardPage.tsx"),
    "utf8",
  );
  assert.ok(src.includes('<HierarchyLeadFilter'));
  assert.ok(src.includes('role="ADMIN"'));
  assert.ok(src.includes("admin_dashboard_hierarchy_filter"));
  assert.ok(src.includes("teamLeaderId:"));
  assert.ok(src.includes("hierarchyFilter.managerId"));
  assert.ok(src.includes("hierarchyFilter.salesAgentId"));
  assert.ok(src.includes("setLeadsPage(1)"));
});

test("ManagerDashboardPage integrates HierarchyLeadFilter for both MANAGER and TEAM_LEADER dashboards", () => {
  const src = fs.readFileSync(
    path.join(CLIENT_SRC, "features/manager/ManagerDashboardPage.tsx"),
    "utf8",
  );
  assert.ok(src.includes('<HierarchyLeadFilter'));
  assert.ok(src.includes('isTeamLeader ? "TEAM_LEADER" : "MANAGER"'));
  assert.ok(src.includes("tl_dashboard_hierarchy_filter"));
  assert.ok(src.includes("manager_dashboard_hierarchy_filter"));
  assert.ok(src.includes("!isTeamLeader && hierarchyFilter.teamLeaderId !== \"ALL\""));
  assert.ok(src.includes("hierarchyFilter.salesAgentId"));
});

test("LeadWorkflowPage Assign/Reassign button is strictly ADMIN ONLY", () => {
  const src = fs.readFileSync(
    path.join(CLIENT_SRC, "features/sales-dashboard/LeadWorkflowPage.tsx"),
    "utf8",
  );
  const btnIdx = src.indexOf('data-testid="admin-lead-details-assign-btn"');
  assert.ok(btnIdx !== -1, "Admin Assign/Reassign button must exist on Lead Details");
  const guardBefore = src.slice(Math.max(0, btnIdx - 180), btnIdx);
  assert.ok(guardBefore.includes('user?.role === "ADMIN"'), "Button must be guarded by ADMIN only");
  assert.ok(src.includes('{user?.role === "ADMIN" && isAdminAssignModalOpen && lead && ('));
});

test("LeadsPage Organization Assigned Pipeline renders full cascading Admin/Manager/TL hierarchy filters without Admin-as-Manager trap", () => {
  const src = fs.readFileSync(
    path.join(CLIENT_SRC, "features/leads/LeadsPage.tsx"),
    "utf8",
  );
  assert.ok(src.includes("getHierarchyFilterOptions()"), "Must fetch authoritative hierarchy directory");
  assert.ok(src.includes('data-testid="pipeline-org-root-btn"'), "Admin org root button must be present");
  assert.ok(src.includes('data-testid="pipeline-manager-select"'), "Manager dropdown must be present for Admin");
  assert.ok(src.includes('data-testid="pipeline-team-leader-select"'), "Team Leader dropdown must be present for Admin/Manager");
  assert.ok(src.includes('data-testid="pipeline-sales-agent-select"'), "Sales Agent dropdown must be present");
  assert.ok(src.includes("teamLeaderId:"), "Must send teamLeaderId filter to backend");
  assert.ok(src.includes("assignedManagerFilter !== currentUser.id"), "Must never filter directory/leads solely by managerId=Admin");
  assert.strictEqual(src.includes("m.role === 'MANAGER' || m.role === 'ADMIN'"), false, "Must not mix ADMIN into Managers dropdown");
});

test("LeadsPage Organization Assigned Pipeline includes Reset Filters button beside To Date with full state reset and persistence clearing", () => {
  const src = fs.readFileSync(
    path.join(CLIENT_SRC, "features/leads/LeadsPage.tsx"),
    "utf8",
  );
  assert.ok(src.includes("RotateCcw"), "Reset Filters button must use Lucide RotateCcw icon");
  assert.ok(src.includes('data-testid="pipeline-reset-filters-btn"'), "Reset Filters button test id missing");
  assert.ok(src.includes("disabled={!hasActiveAssignedFilters}"), "Button must be disabled when all filters are default");
  assert.ok(src.includes("handleResetAssignedFilters"), "Dedicated batched reset handler must exist");
  assert.ok(src.includes("savePageViewState(currentUser.id ?? null, tableStateKey"), "Must clear persisted table view state");
  assert.ok(src.includes("setSortMode('UPLOAD_ORDER')"), "Must reset sort mode to default");
  assert.ok(src.includes("setDateFieldFilter('createdAt')"), "Must reset date field to Upload Date");
  assert.ok(src.includes("setStartDateFilter('')"), "Must clear From Date");
  assert.ok(src.includes("setEndDateFilter('')"), "Must clear To Date");
  assert.ok(src.includes("setAssignedManagerFilter('ALL')"), "Must reset Manager");
  assert.ok(src.includes("setAssignedTeamLeaderFilter('ALL')"), "Must reset Team Leader");
  assert.ok(src.includes("setAssignedAgentFilter('ALL')"), "Must reset Sales Agent");
  assert.ok(src.includes("setAssignedPage(1)"), "Must reset pagination to page 1");
  assert.ok(src.includes("assignedTableResetNonce"), "Must clear internal table search/filters on reset");
});

test("SalesDashboardPage remains untouched (no HierarchyLeadFilter)", () => {
  const src = fs.readFileSync(
    path.join(CLIENT_SRC, "features/sales-dashboard/SalesDashboardPage.tsx"),
    "utf8",
  );
  assert.strictEqual(src.includes("HierarchyLeadFilter"), false);
});
