/**
 * Neuways CRM - Manager Dashboard & Team Management UI Tests
 *
 * Verifies:
 * 1. AppSidebar configures all 8 manager sections + notifications as implemented: true
 * 2. Role header displays 'Team Management' and 'Manager Navigation' for MANAGER
 * 3. AppRoutes routes MANAGER directly to /manager/dashboard from root
 * 4. AppRoutes registers protected /manager/* routes with allowedRoles={['MANAGER']}
 * 5. Manager pages exist, export components, and enforce read-only employee boundaries
 * 6. Enquiry service provides getTeamPerformance and assignLead methods
 */

import assert from "node:assert";
import { test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test("Manager Navigation: AppSidebar defines all 8 manager items + notifications as implemented", () => {
  const sidebarPath = path.join(__dirname, "../src/components/layout/AppSidebar.tsx");
  assert.ok(fs.existsSync(sidebarPath), "AppSidebar.tsx must exist");
  const content = fs.readFileSync(sidebarPath, "utf-8");

  // Verify managerNavItems contains Team Performance (Sales Team consolidated & removed)
  const requiredItems = [
    { name: "Overview", path: "/manager/dashboard" },
    { name: "Team Performance", path: "/manager/team-performance" },
    { name: "Leads / Enquiries", path: "/manager/leads" },
    { name: "Pending Follow-ups", path: "/manager/follow-ups/pending" },
    { name: "Future Follow-ups", path: "/manager/follow-ups/future" },
    { name: "Completed Deals", path: "/manager/completed-deals" },
    { name: "Rejected / Lost", path: "/manager/rejected-deals" },
    { name: "Activities / Timeline", path: "/manager/activities" },
    { name: "Notifications", path: "/notifications" },
  ];

  for (const item of requiredItems) {
    assert.ok(content.includes(`"${item.name}"`), `AppSidebar defines manager item: ${item.name}`);
    assert.ok(content.includes(`"${item.path}"`), `AppSidebar defines manager route: ${item.path}`);
  }
  assert.ok(!content.includes('path: "/manager/team"'), "AppSidebar removes legacy /manager/team");

  // Verify manager role handling in AppSidebar
  assert.ok(
    content.includes("currentUser.role === \"MANAGER\"") ||
    content.includes("currentUser.role === 'MANAGER'"),
    "AppSidebar checks currentUser.role === 'MANAGER'"
  );
  assert.ok(
    content.includes("Team Management"),
    "AppSidebar displays 'Team Management' subtitle for Manager"
  );
  assert.ok(
    content.includes("Manager Navigation"),
    "AppSidebar displays 'Manager Navigation' header for Manager"
  );
});

test("Manager Routing: AppRoutes configures manager root destination and protected routes", () => {
  const routesPath = path.join(__dirname, "../src/routes/AppRoutes.tsx");
  assert.ok(fs.existsSync(routesPath), "AppRoutes.tsx must exist");
  const content = fs.readFileSync(routesPath, "utf-8");

  // Manager root redirect
  assert.ok(
    content.includes("user?.role === 'MANAGER'") && content.includes("return '/manager/dashboard'"),
    "Manager root destination redirects to /manager/dashboard"
  );

  // Protected manager routes
  const managerRoutes = [
    "manager/dashboard",
    "manager/overview",
    "manager/team-performance",
    "manager/team-performance/:employeeId",
    "manager/leads",
    "manager/leads/:leadId/workflow",
    "manager/follow-ups/pending",
    "manager/follow-ups/future",
    "manager/completed-deals",
    "manager/completed-deals/:dealId",
    "manager/rejected-deals",
    "manager/activities",
  ];

  for (const route of managerRoutes) {
    assert.ok(content.includes(`path="${route}"`), `AppRoutes registers route: ${route}`);
  }
  assert.ok(content.includes('<Navigate to="/manager/team-performance" replace />'), "AppRoutes redirects legacy manager/team to /manager/team-performance");

  // Check role protection
  assert.ok(
    content.includes("allowedRoles={['MANAGER']}"),
    "Manager routes are protected with allowedRoles={['MANAGER']}"
  );
});

test("Manager Components: ManagerDashboardPage and ManagerTeamPage exist and export valid components", () => {
  const dashboardPath = path.join(__dirname, "../src/features/manager/ManagerDashboardPage.tsx");
  assert.ok(fs.existsSync(dashboardPath), "ManagerDashboardPage.tsx must exist");
  const dashboardContent = fs.readFileSync(dashboardPath, "utf-8");
  assert.ok(dashboardContent.includes("export const ManagerDashboardPage"), "ManagerDashboardPage is exported");

  // Verify simplified Manager Overview: removes legacy KPI cards & old tables, preserves pipeline, workload, qualification & follow-up sections
  for (const removed of [
    "Team Roster",
    "Pipeline Portfolio",
    "Needs Agent Assignment",
    "Due / Overdue",
    "Scheduled Calls",
    "Deals Won",
    "Dropped Leads",
    "PendingFollowUpTable",
    "FutureFollowUpTable",
    "TeamActivityAccountabilityPanel",
  ]) {
    assert.ok(!dashboardContent.includes(removed), `ManagerDashboardPage removes ${removed}`);
  }
  assert.ok(
    dashboardContent.includes("Lead Pipeline Overview") &&
      dashboardContent.includes('testId: "pipeline-stage-connected"') &&
      dashboardContent.includes('testId: "pipeline-stage-not-interested"'),
    "Overview includes 10-card Lead Pipeline Overview"
  );
  assert.ok(dashboardContent.includes("Sales Team Workload Snapshot"), "Overview includes Sales Team Workload Snapshot");
  assert.ok(dashboardContent.includes("<NewLeadTable"), "Overview includes dedicated team NewLeadTable");
  assert.ok(dashboardContent.includes("onLeadClick={handleOpenLeadDetails}"), "Manager NewLeadTable opens lead details on customer name click");
  assert.ok(!dashboardContent.includes("Log Call"), "ManagerDashboardPage contains no Log Call action inside New Leads");
  assert.ok(dashboardContent.includes("LeadQualificationMatrix"), "Overview includes LeadQualificationMatrix");
  assert.ok(dashboardContent.includes("SalesFollowUpManager"), "Overview includes simplified SalesFollowUpManager");
  assert.ok(dashboardContent.includes("New Lead"), "Overview includes + New Lead button");
  assert.ok(
    dashboardContent.indexOf("<NewLeadTable") < dashboardContent.indexOf("<SalesFollowUpManager") &&
      dashboardContent.indexOf("<SalesFollowUpManager") < dashboardContent.indexOf("<LeadQualificationMatrix"),
    "ManagerDashboardPage places New Leads Table immediately above Pending/Today/Future Follow-up sections and Lead Qualification"
  );

  const teamPerfPath = path.join(__dirname, "../src/features/team-performance/TeamPerformancePage.tsx");
  assert.ok(fs.existsSync(teamPerfPath), "TeamPerformancePage.tsx must exist");
  const teamPerfContent = fs.readFileSync(teamPerfPath, "utf-8");
  assert.ok(teamPerfContent.includes("export const TeamPerformancePage"), "TeamPerformancePage is exported");
  assert.ok(teamPerfContent.includes("AssignAgentModal"), "TeamPerformancePage integrates AssignAgentModal");
  assert.ok(teamPerfContent.includes("RemoveTeamAgentModal"), "TeamPerformancePage integrates RemoveTeamAgentModal");
  assert.ok(teamPerfContent.includes("Assign Sales Agent"), "TeamPerformancePage provides Assign Sales Agent action");
  assert.ok(teamPerfContent.includes("Assign Leads"), "TeamPerformancePage provides Assign Leads action");
  assert.ok(teamPerfContent.includes("View Team Leads"), "TeamPerformancePage provides View Team Leads action");
  assert.ok(!teamPerfContent.includes("userService.createEmployee"), "TeamPerformancePage does not create employees");
  assert.ok(!teamPerfContent.includes("userService.deleteEmployee"), "TeamPerformancePage does not delete employees");
});

test("Reassignment Modal: ReassignLeadModal exists and calls assignLead", () => {
  const modalPath = path.join(__dirname, "../src/features/manager/components/ReassignLeadModal.tsx");
  assert.ok(fs.existsSync(modalPath), "ReassignLeadModal.tsx must exist");
  const modalContent = fs.readFileSync(modalPath, "utf-8");

  assert.ok(modalContent.includes("export const ReassignLeadModal"), "ReassignLeadModal is exported");
  assert.ok(modalContent.includes("enquiryService.assignLead"), "ReassignLeadModal invokes enquiryService.assignLead");
  assert.ok(modalContent.includes("Select New Assigned Sales Agent"), "ReassignLeadModal includes agent selector");
});

test("Enquiry Service: getTeamPerformance and assignLead methods exist", () => {
  const servicePath = path.join(__dirname, "../src/services/enquiry.service.ts");
  assert.ok(fs.existsSync(servicePath), "enquiry.service.ts must exist");
  const serviceContent = fs.readFileSync(servicePath, "utf-8");

  assert.ok(serviceContent.includes("async getTeamPerformance("), "enquiryService.getTeamPerformance exists");
  assert.ok(serviceContent.includes("/enquiries/team"), "getTeamPerformance queries /enquiries/team");
  assert.ok(serviceContent.includes("async assignLead("), "enquiryService.assignLead exists");
  assert.ok(serviceContent.includes("/assign"), "assignLead queries /enquiries/:id/assign");
  assert.ok(serviceContent.includes("async getTeamRoster()"), "enquiryService.getTeamRoster exists");
  assert.ok(serviceContent.includes("/enquiries/team/roster"), "getTeamRoster queries /enquiries/team/roster");
  assert.ok(serviceContent.includes("async assignAgentToTeam("), "enquiryService.assignAgentToTeam exists");
  assert.ok(serviceContent.includes("/enquiries/team/assign"), "assignAgentToTeam posts to /enquiries/team/assign");
  assert.ok(serviceContent.includes("async updateTeamMemberStatus("), "enquiryService.updateTeamMemberStatus exists");
  assert.ok(serviceContent.includes("/enquiries/team/members/"), "updateTeamMemberStatus patches membership status");
});

test("Team Membership & Assignment Modal: AssignAgentModal exists and provides membership controls", () => {
  const modalPath = path.join(__dirname, "../src/features/manager/components/AssignAgentModal.tsx");
  assert.ok(fs.existsSync(modalPath), "AssignAgentModal.tsx must exist");
  const modalContent = fs.readFileSync(modalPath, "utf-8");

  assert.ok(modalContent.includes("export const AssignAgentModal"), "AssignAgentModal is exported");
  assert.ok(modalContent.includes("enquiryService.getTeamRoster"), "AssignAgentModal calls getTeamRoster");
  assert.ok(modalContent.includes("enquiryService.assignAgentToTeam"), "AssignAgentModal calls assignAgentToTeam");
  assert.ok(modalContent.includes("enquiryService.updateTeamMemberStatus"), "AssignAgentModal calls updateTeamMemberStatus");
  assert.ok(modalContent.includes("Assign to My Team"), "AssignAgentModal provides Assign to My Team button");
  assert.ok(modalContent.includes("Deactivate"), "AssignAgentModal provides Deactivate membership button");
  assert.ok(modalContent.includes("Activate"), "AssignAgentModal provides Activate membership button");
  assert.ok(!modalContent.includes("Admin Transfer Required"), "AssignAgentModal eliminates confusing Admin Transfer Required label to prevent cross-team exposure");
});

test("Team Membership & Management Controls: Migrated to TeamPerformancePage", () => {
  const teamPerfPath = path.join(__dirname, "../src/features/team-performance/TeamPerformancePage.tsx");
  const teamPerfContent = fs.readFileSync(teamPerfPath, "utf-8");

  assert.ok(teamPerfContent.includes("AssignAgentModal"), "TeamPerformancePage renders AssignAgentModal");
  assert.ok(teamPerfContent.includes("RemoveTeamAgentModal"), "TeamPerformancePage renders RemoveTeamAgentModal");
  assert.ok(teamPerfContent.includes("Assign Sales Agent"), "TeamPerformancePage has Assign Sales Agent button");
  assert.ok(teamPerfContent.includes("Remove"), "TeamPerformancePage has Remove team member control");
});

test("Manager Lead Assignment Enhancements: ReassignLeadModal, AssignLeadsPage & Team Onboarding", () => {
  // 1. ReassignLeadModal excludes target agent leads, shows real owner, filters & multi-select
  const reassignPath = path.join(__dirname, "../src/features/manager/components/ReassignLeadModal.tsx");
  const reassignContent = fs.readFileSync(reassignPath, "utf-8");
  assert.ok(
    reassignContent.includes("if (isLeadHeldBySalesAgent(item, effectiveManagerId)) return false") &&
      (reassignContent.includes("getLeadAssigneeId(item) === selectedAgentId") ||
        reassignContent.includes("getLeadAssigneeId(item) !== selectedAgentId")),
    "ReassignLeadModal strictly excludes sales-agent-held leads and any lead assigned to selectedAgentId"
  );
  assert.ok(
    reassignContent.includes("SELECT LEAD TO REASSIGN (") && reassignContent.includes("AVAILABLE)"),
    "ReassignLeadModal displays dynamic available lead count"
  );
  assert.ok(
    !reassignContent.includes('"Current: Assigned to You"') &&
      !reassignContent.includes("'Current: Assigned to You'") &&
      reassignContent.includes("Assigned to You (Manager)"),
    "ReassignLeadModal shows explicit 'Assigned to You (Manager)' owner label for manager-held leads"
  );
  assert.ok(reassignContent.includes("My Assigned Leads"), "ReassignLeadModal includes My Assigned Leads filter pill");
  assert.ok(reassignContent.includes("Unassigned Only"), "ReassignLeadModal includes Unassigned Only filter pill");
  assert.ok(
    !reassignContent.includes("From Other Agents"),
    "ReassignLeadModal removes 'From Other Agents' filter so managers cannot reassign sales-held leads"
  );
  assert.ok(
    reassignContent.includes("isLeadHeldBySalesAgent") &&
      reassignContent.includes("assignedTo: effectiveManagerId || 'me'"),
    "ReassignLeadModal queries manager-held leads and strictly excludes leads already held by sales agents"
  );
  assert.ok(reassignContent.includes('type="checkbox"'), "ReassignLeadModal supports multi-select checkboxes");
  assert.ok(reassignContent.includes("bulkAssignLeads"), "ReassignLeadModal supports bulk assignment");

  // 2. Standalone Assign Leads nav item removed & consolidated into LeadsPage tabs
  const sidebarContent = fs.readFileSync(
    path.join(__dirname, "../src/components/layout/AppSidebar.tsx"),
    "utf-8"
  );
  assert.ok(!sidebarContent.includes('name: "Assign Leads"'), "AppSidebar removes standalone Assign Leads nav item");
  assert.ok(!sidebarContent.includes('path: "/manager/assign-leads"'), "AppSidebar removes /manager/assign-leads path");

  const routesContent = fs.readFileSync(
    path.join(__dirname, "../src/routes/AppRoutes.tsx"),
    "utf-8"
  );
  assert.ok(routesContent.includes('path="manager/assign-leads"'), "AppRoutes keeps manager/assign-leads fallback redirect");
  assert.ok(routesContent.includes('<Navigate to="/leads" replace />'), "AppRoutes redirects /manager/assign-leads to /leads");

  const leadsPagePath = path.join(__dirname, "../src/features/leads/LeadsPage.tsx");
  assert.ok(fs.existsSync(leadsPagePath), "LeadsPage.tsx exists");
  const leadsPageContent = fs.readFileSync(leadsPagePath, "utf-8");
  assert.ok(!leadsPageContent.includes("'/manager/assign-leads'"), "LeadsPage removes standalone Assign Leads header button");
  assert.ok(
    leadsPageContent.indexOf("<span>{canAccessUnassigned ? 'Assigned Leads' : 'Active Pipeline'}</span>") <
      leadsPageContent.indexOf("<span>Unassigned Leads</span>"),
    "LeadsPage renders Assigned Leads as the first tab before Unassigned Leads"
  );
  assert.ok(leadsPageContent.includes("assignedOnly: true"), "LeadsPage fetches assigned queue with assignedOnly: true");
  assert.ok(leadsPageContent.includes("unassigned: false"), "LeadsPage enforces unassigned: false on Assigned Leads");
  assert.ok(leadsPageContent.includes("unassigned: true"), "LeadsPage fetches unassigned queue with unassigned: true");
  assert.ok(leadsPageContent.includes("assignedOnly: false"), "LeadsPage enforces assignedOnly: false on Unassigned Leads");
  assert.ok(leadsPageContent.includes("hasValidAssignedUser"), "LeadsPage applies defensive assignedTo user guard on Assigned Leads");
  assert.ok(leadsPageContent.includes("fetchTabBadgeCounts"), "LeadsPage fetches independent limit=1 tab badge counts");
  assert.ok((leadsPageContent.includes("unassignedCounts") || leadsPageContent.includes("unassignedTotalCount")) && leadsPageContent.includes("assignedTotalCount"), "LeadsPage tracks independent unassigned and assigned badge totals");
  assert.ok(leadsPageContent.includes("serverPagination"), "LeadsPage wires server pagination for Unassigned & Assigned queues");
  assert.ok(!leadsPageContent.includes("ReassignLeadModal"), "LeadsPage removes ReassignLeadModal from Assigned Leads tab");
  assert.ok(!leadsPageContent.includes("onBulkReassignClick"), "LeadsPage removes bulk reassign from Assigned Leads tab");
  assert.ok(leadsPageContent.includes("QuickCallLogModal") && leadsPageContent.includes("onFollowUpClick={handleOpenUnassignedFollowUp}"), "LeadsPage supports Log Call and Follow-up directly on Unassigned Leads");

  const newLeadTableContent = fs.readFileSync(
    path.join(__dirname, "../src/features/sales-dashboard/components/NewLeadTable.tsx"),
    "utf-8"
  );
  assert.ok(
    !newLeadTableContent.includes("onReassignClick") &&
      !newLeadTableContent.includes("onBulkReassignClick") &&
      !newLeadTableContent.includes("Log Call"),
    "NewLeadTable keeps legacy Reassign bar & Log Call removed"
  );
  assert.ok(
    newLeadTableContent.includes("onFollowUpClick") &&
      newLeadTableContent.includes("Follow-up") &&
      newLeadTableContent.includes("canAssignLeads") &&
      newLeadTableContent.includes("Assign Lead") &&
      newLeadTableContent.includes("handleLeadOpen"),
    "NewLeadTable restores Follow-up button, adds role-scoped Assign Lead action, and links customer name to lead details"
  );

  const mgrDashContent = fs.readFileSync(
    path.join(__dirname, "../src/features/manager/ManagerDashboardPage.tsx"),
    "utf-8"
  );
  assert.ok(
    mgrDashContent.includes("onFollowUpClick") &&
      mgrDashContent.includes("onAssignLeadClick={handleOpenAssignFromNewLead}") &&
      mgrDashContent.includes("QuickCallLogModal") &&
      mgrDashContent.includes("AssignLeadModal"),
    "ManagerDashboardPage wires both Follow-up (QuickCallLogModal) and Assign Lead (AssignLeadModal) on New Leads"
  );

  const unassignedTableContent = fs.readFileSync(
    path.join(__dirname, "../src/features/leads/components/UnassignedLeadTable.tsx"),
    "utf-8"
  );
  assert.ok(
    unassignedTableContent.includes("onLogCallClick") && unassignedTableContent.includes("Log Call") &&
    unassignedTableContent.includes("onFollowUpClick") && unassignedTableContent.includes("Follow-up") &&
    unassignedTableContent.includes("paginatedLeads.length > 0 && (totalCount > 0 || totalPages > 1)"),
    "UnassignedLeadTable displays Log Call and Follow-up actions alongside Assign and hides pagination on 0 rows"
  );

  // 3. AssignAgentModal & ManagerTeamPage support Assign Initial Leads Now during team onboarding
  const assignAgentContent = fs.readFileSync(
    path.join(__dirname, "../src/features/manager/components/AssignAgentModal.tsx"),
    "utf-8"
  );
  assert.ok(
    assignAgentContent.includes("Assign Initial Leads Now"),
    "AssignAgentModal includes optional Assign Initial Leads Now section"
  );
  assert.ok(
    assignAgentContent.includes("selectedLeadIds"),
    "AssignAgentModal supports multi-selecting initial leads"
  );
  assert.ok(
    assignAgentContent.includes("enquiryService.assignAgentToTeam"),
    "AssignAgentModal submits initial leads alongside assignAgentToTeam"
  );
});
