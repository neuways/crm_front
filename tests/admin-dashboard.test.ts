/**
 * Neuways CRM - Admin Dashboard Client Test Suite
 *
 * Verifies:
 * 1. AdminDashboardPage component exports and displays all 8 required organization-wide metrics:
 *    - Active employee count
 *    - Manager count
 *    - Active Sales agent count
 *    - Active lead count
 *    - Leads grouped by workflow stage (Follow-up, 02. Meeting Plan, 03. Site Visit Plan, 04. Deal Done)
 *    - Pending follow-up count
 *    - Future follow-up count
 *    - Completed deal count
 * 2. EditEmployeeModal exists and provides editing of name, role, manager assignment, and temp password reset.
 * 3. AddEmployeeModal provides manager assignment dropdown for Sales agents.
 * 4. AppSidebar defines the 5 Admin-specific sidebar sections:
 *    - Overview (/admin/dashboard)
 *    - Employee Management (/admin/employees)
 *    - Leads / Enquiries (/leads)
 *    - Completed Deals (/sales/completed-deals)
 *    - Activities / Timeline (/activities)
 * 5. AppRoutes registers and protects all Admin routes.
 */

import assert from "node:assert";
import { test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { SalesFollowUpManager } from "../src/features/sales-dashboard/components/SalesFollowUpManager.js";
import { TeamActivityAccountabilityPanel } from "../src/features/reporting/components/TeamActivityAccountabilityPanel.js";
import {
  EmployeeWorkSummary,
  SalesFollowUpScheduleData,
} from "../src/types/enquiry.types.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test("Admin Dashboard Page: Component exists and exports AdminDashboardPage", () => {
  const pagePath = path.join(
    __dirname,
    "../src/features/admin/AdminDashboardPage.tsx",
  );
  assert.ok(fs.existsSync(pagePath), "AdminDashboardPage.tsx must exist");

  const content = fs.readFileSync(pagePath, "utf-8");
  assert.ok(
    content.includes("export const AdminDashboardPage"),
    "Exports AdminDashboardPage component",
  );
});

test("Admin Dashboard Page: Displays all 8 required organization-wide metrics", () => {
  const pagePath = path.join(
    __dirname,
    "../src/features/admin/AdminDashboardPage.tsx",
  );
  const content = fs.readFileSync(pagePath, "utf-8");

  // 1. Active employee count
  assert.ok(
    content.includes("Active Employees"),
    "Metric 1: Active Employees is present",
  );
  assert.ok(
    content.includes("activeEmployeeCount"),
    "Calculates active employee count",
  );

  // 2. Manager count
  assert.ok(content.includes("Managers"), "Metric 2: Managers is present");
  assert.ok(content.includes("managerCount"), "Calculates manager count");

  // 3. Active Sales agent count
  assert.ok(
    content.includes("Sales Agents"),
    "Metric 3: Sales Agents is present",
  );
  assert.ok(
    content.includes("activeSalesCount"),
    "Calculates active sales agent count",
  );

  // 4. Compact 6-card KPI Summary (Total Leads, New Leads, Today's Follow-ups, Pending Follow-ups, Future Follow-ups, Deals Done)
  for (const kpiTestId of [
    'testId: "admin-kpi-total-leads"',
    'testId: "admin-kpi-new-leads"',
    'testId: "admin-kpi-todays-leads"',
    'testId: "admin-kpi-pending-followups"',
    'testId: "admin-kpi-future-followups"',
    'testId: "admin-kpi-deals-done"',
  ]) {
    assert.ok(
      content.includes(kpiTestId),
      `Upper KPI summary includes ${kpiTestId}`,
    );
  }
  assert.ok(
    content.indexOf('admin-kpi-total-leads') <
      content.indexOf('admin-kpi-new-leads') &&
      content.indexOf('admin-kpi-new-leads') <
        content.indexOf('admin-kpi-todays-leads') &&
      content.indexOf('admin-kpi-todays-leads') <
        content.indexOf('admin-kpi-pending-followups') &&
      content.indexOf('admin-kpi-pending-followups') <
        content.indexOf('admin-kpi-future-followups') &&
      content.indexOf('admin-kpi-future-followups') <
        content.indexOf('admin-kpi-deals-done'),
    "Upper KPI cards render in the exact approved 6-card order",
  );
  assert.ok(
    content.includes("New Leads") && content.includes("value: leadsTotal"),
    "New Leads KPI uses full server-filtered leadsTotal count",
  );
  assert.ok(
    content.includes("Total Leads") && content.includes("totalLeadsCount"),
    "KPI 1: Total Leads uses dedicated all-time totalLeadsCount",
  );
  assert.ok(
    content.includes("/leads?tab=active&scope=all"),
    "Total Leads KPI drills down to all-scope Leads listing",
  );
  assert.ok(
    content.includes("activeLeadCount"),
    "Calculates active pipeline count separately from all-time totalLeadsCount",
  );
  assert.ok(
    content.includes('label: "Today\'s Follow-ups"') &&
      !content.includes('label: "Today\'s Leads"'),
    "KPI 2: Today's Follow-ups label is present (obsolete Today's Leads label removed)",
  );
  assert.ok(
    content.includes("Follow-ups scheduled for today and awaiting completion"),
    "KPI 2: Today's Follow-ups describes remaining scheduled follow-ups awaiting completion",
  );
  assert.ok(
    content.includes("todaysLeadCount"),
    "Uses followUpSchedule.counts.today for Today's Follow-ups",
  );

  // 5. Leads grouped by canonical journey stage (Compact Lead Pipeline Overview - exact 10 items, no Booked in Outer Side)
  assert.ok(
    content.includes("Lead Pipeline Overview"),
    "Metric 5: Lead Pipeline Overview title is present",
  );
  for (const stageTestId of [
    'testId: "pipeline-stage-follow-up"',
    'testId: "pipeline-stage-connected"',
    'testId: "pipeline-stage-details-shared"',
    'testId: "pipeline-stage-meeting-plan"',
    'testId: "pipeline-stage-site-visit-plan"',
    'testId: "pipeline-stage-negotiation"',
    'testId: "pipeline-stage-deal-done"',
    'testId: "pipeline-stage-deal-lost"',
    'testId: "pipeline-stage-rejected"',
    'testId: "pipeline-stage-overdue-followups"',
  ]) {
    assert.ok(
      content.includes(stageTestId),
      `Lead Pipeline Overview includes ${stageTestId}`,
    );
  }
  assert.ok(
    content.indexOf("pipeline-stage-follow-up") <
      content.indexOf("pipeline-stage-connected") &&
      content.indexOf("pipeline-stage-connected") <
        content.indexOf("pipeline-stage-details-shared") &&
      content.indexOf("pipeline-stage-details-shared") <
        content.indexOf("pipeline-stage-meeting-plan") &&
      content.indexOf("pipeline-stage-meeting-plan") <
        content.indexOf("pipeline-stage-site-visit-plan") &&
      content.indexOf("pipeline-stage-site-visit-plan") <
        content.indexOf("pipeline-stage-negotiation") &&
      content.indexOf("pipeline-stage-negotiation") <
        content.indexOf("pipeline-stage-deal-done") &&
      content.indexOf("pipeline-stage-deal-done") <
        content.indexOf("pipeline-stage-deal-lost") &&
      content.indexOf("pipeline-stage-deal-lost") <
        content.indexOf("pipeline-stage-rejected") &&
      content.indexOf("pipeline-stage-rejected") <
        content.indexOf("pipeline-stage-overdue-followups"),
    "Lead Pipeline Overview renders all 10 items in exact approved order",
  );
  assert.ok(
    !content.includes("Booked in Outer Side") &&
      !content.includes("bookedOuterSideCount"),
    "Booked in Outer Side is removed from Admin Dashboard pipeline display only",
  );
  assert.ok(
    content.includes("/leads?tab=active&stage=CONNECTED") &&
      content.includes("/leads?tab=active&stage=DETAILS_SHARED"),
    "Connected & Discussed and Details Shared drill down to matching stage filters",
  );
  assert.ok(
    content.includes("Follow-up"),
    "Stage 1: Follow-up is present",
  );
  assert.ok(
    content.includes("Meeting Plan"),
    "Stage 2: Meeting Plan is present",
  );
  assert.ok(
    content.includes("Site Visit Plan"),
    "Stage 3: Site Visit Plan is present",
  );
  assert.ok(
    content.includes("Deal Done"),
    "Stage 4: Deal Done is present",
  );

  // 6. Pending follow-up count
  assert.ok(
    content.includes("Pending Follow-ups"),
    "Metric 6: Pending Follow-ups is present",
  );
  assert.ok(
    content.includes("pendingFollowUpCount"),
    "Calculates pending follow-up count",
  );

  // 7. Future follow-up count
  assert.ok(
    content.includes("Future Follow-ups"),
    "Metric 7: Future Follow-ups is present",
  );
  assert.ok(
    content.includes("futureFollowUpCount"),
    "Calculates future follow-up count",
  );

  // 8. Completed deal count
  assert.ok(
    content.includes("Deals Done"),
    "Metric 8: Deals Done is present",
  );
  assert.ok(
    content.includes("completedDealCount"),
    "Calculates completed deal count",
  );
});

test("Employee Management: EditEmployeeModal exists and supports editing details", () => {
  const editModalPath = path.join(
    __dirname,
    "../src/features/admin/components/EditEmployeeModal.tsx",
  );
  assert.ok(fs.existsSync(editModalPath), "EditEmployeeModal.tsx must exist");

  const content = fs.readFileSync(editModalPath, "utf-8");
  assert.ok(
    content.includes("export const EditEmployeeModal"),
    "Exports EditEmployeeModal",
  );
  assert.ok(
    content.includes("userService.updateEmployee"),
    "Calls userService.updateEmployee",
  );
  assert.ok(
    content.includes("Assign to Manager"),
    "Supports assigning Sales agents to Managers",
  );
  assert.ok(
    content.includes("Reset Password"),
    "Supports resetting temporary password",
  );
});

test("Employee Management: AddEmployeeModal supports manager assignment for Sales agents", () => {
  const addModalPath = path.join(
    __dirname,
    "../src/features/admin/components/AddEmployeeModal.tsx",
  );
  const content = fs.readFileSync(addModalPath, "utf-8");
  assert.ok(
    content.includes("Assign to Manager"),
    "AddEmployeeModal supports assigning to manager",
  );
  assert.ok(
    content.includes("managerId"),
    "Passes managerId in creation payload",
  );
});

test("Sidebar Navigation: AppSidebar defines the 5 Admin-specific sections", () => {
  const sidebarPath = path.join(
    __dirname,
    "../src/components/layout/AppSidebar.tsx",
  );
  const content = fs.readFileSync(sidebarPath, "utf-8");

  assert.ok(content.includes('name: "Overview"'), "Admin sidebar has Overview");
  assert.ok(
    content.includes('path: "/admin/dashboard"'),
    "Overview links to /admin/dashboard",
  );
  assert.ok(
    content.includes('name: "Employee Management"'),
    "Admin sidebar has Employee Management",
  );
  assert.ok(
    content.includes('path: "/admin/employees"'),
    "Employee Management links to /admin/employees",
  );
  assert.ok(
    content.includes(
      'currentUser.role === "ADMIN" ? adminNavItems : salesNavItems',
    ),
    "Switches nav items dynamically for ADMIN",
  );
});

test("AppRoutes: Registers and protects Admin dashboard and sub-routes", () => {
  const routesPath = path.join(__dirname, "../src/routes/AppRoutes.tsx");
  const content = fs.readFileSync(routesPath, "utf-8");

  assert.ok(
    content.includes('path="admin/dashboard"'),
    "Registers /admin/dashboard",
  );
  assert.ok(
    content.includes('path="admin/overview"'),
    "Registers /admin/overview",
  );
  assert.ok(
    content.includes('path="admin/employees"'),
    "Registers /admin/employees",
  );
  assert.ok(content.includes('path="admin/leads"'), "Registers /admin/leads");
  assert.ok(
    content.includes('path="admin/completed-deals"'),
    "Registers /admin/completed-deals",
  );
  assert.ok(
    content.includes('path="admin/activities"'),
    "Registers /admin/activities",
  );
  assert.ok(
    content.includes('path="admin/employees/new"'),
    "Registers /admin/employees/new dedicated page",
  );
  assert.ok(
    content.includes("allowedRoles={['ADMIN']}"),
    "Enforces allowedRoles={['ADMIN']}",
  );
});

test("Dedicated Add Employee Page: AddEmployeePage component exists with all required fields and actions", () => {
  const pagePath = path.join(
    __dirname,
    "../src/features/admin/AddEmployeePage.tsx",
  );
  assert.ok(fs.existsSync(pagePath), "AddEmployeePage.tsx must exist");

  const content = fs.readFileSync(pagePath, "utf-8");
  assert.ok(
    content.includes("export const AddEmployeePage"),
    "Exports AddEmployeePage component",
  );
  assert.ok(
    content.includes("BackButton") &&
      content.includes('fallbackPath="/admin/employees"'),
    "Has smart BackButton falling back to /admin/employees",
  );
  assert.ok(content.includes("Full Name"), "Has Full Name field");
  assert.ok(content.includes("Email Address"), "Has Email Address field");
  assert.ok(content.includes("Role Selection"), "Has Role Selection cards");
  assert.ok(
    content.includes("Assign to Manager"),
    "Has Manager assignment for Sales agents",
  );
  assert.ok(
    content.includes("Initial Temporary Password"),
    "Has Temporary Password field",
  );
  assert.ok(content.includes("Generate"), "Has Password Generator");
  assert.ok(
    content.includes("userService.createEmployee"),
    "Calls userService.createEmployee",
  );
  assert.ok(
    content.includes("handleFinishAndReturn"),
    "Navigates back to /admin/employees on finish",
  );
});

test("Employee Management Page: Navigates to /admin/employees/new dedicated page", () => {
  const empPagePath = path.join(
    __dirname,
    "../src/features/admin/EmployeeManagementPage.tsx",
  );
  const content = fs.readFileSync(empPagePath, "utf-8");
  assert.ok(
    content.includes("navigate('/admin/employees/new')"),
    "Add button navigates to /admin/employees/new",
  );
});

test("Clickable Dashboard KPI Cards & URL Query Filter Sync", () => {
  const metricCardPath = path.join(
    __dirname,
    "../src/components/ui/MetricCard.tsx",
  );
  const metricCardContent = fs.readFileSync(metricCardPath, "utf-8");
  assert.ok(
    metricCardContent.includes("onClick?: () => void"),
    "MetricCard supports onClick",
  );
  assert.ok(
    metricCardContent.includes("ArrowUpRight"),
    "MetricCard renders hover ArrowUpRight affordance",
  );
  assert.ok(
    metricCardContent.includes("tabIndex={isInteractive ? 0 : undefined}"),
    "MetricCard supports keyboard focus",
  );

  const routesContent = fs.readFileSync(
    path.join(__dirname, "../src/routes/AppRoutes.tsx"),
    "utf-8",
  );
  assert.ok(
    routesContent.includes('path="completed-deals"'),
    "AppRoutes registers /completed-deals alias",
  );
  assert.ok(
    routesContent.includes('path="completed-deals/:dealId"'),
    "AppRoutes registers /completed-deals/:dealId alias",
  );

  const adminContent = fs.readFileSync(
    path.join(__dirname, "../src/features/admin/AdminDashboardPage.tsx"),
    "utf-8",
  );
  for (const route of [
    "/admin/employees?status=active",
    "/admin/employees?role=MANAGER",
    "/admin/employees?role=SALES&status=active",
    "/admin/employees",
    "/leads?tab=active",
    "/follow-ups/pending",
    "/follow-ups/future",
    "/completed-deals",
    "/admin/leads?tab=rejected",
    "/leads?tab=active&stage=FOLLOW_UP",
    "/leads?tab=active&stage=MEETING_PLAN",
    "/leads?tab=active&stage=SITE_VISIT_PLAN",
  ]) {
    assert.ok(
      adminContent.includes(route),
      `AdminDashboardPage wires card route: ${route}`,
    );
  }

  const managerContent = fs.readFileSync(
    path.join(__dirname, "../src/features/manager/ManagerDashboardPage.tsx"),
    "utf-8",
  );
  for (const route of [
    "/manager/team",
    "/manager/leads",
    "/follow-ups/pending",
    "/completed-deals",
    "/leads?tab=active&outcome=NEGOTIATION",
    "/leads?tab=rejected&closureType=DEAL_LOST",
    "/leads?tab=rejected&closureType=BOOKED_OUTER_SIDE",
    "/leads?tab=active&stage=FOLLOW_UP",
    "/leads?tab=active&stage=MEETING_PLAN",
    "/leads?tab=active&stage=SITE_VISIT_PLAN",
  ]) {
    assert.ok(
      managerContent.includes(route),
      `ManagerDashboardPage wires preserved route: ${route}`,
    );
  }
  assert.ok(
    !managerContent.includes("/leads?tab=unassigned"),
    "ManagerDashboardPage removed Unassigned Leads KPI card route",
  );

  const salesKpiPath = path.join(
    __dirname,
    "../src/features/sales-dashboard/components/SalesKpiCards.tsx",
  );
  const scorecardPath = path.join(
    __dirname,
    "../src/features/sales-dashboard/components/MyDailyActivityScorecard.tsx",
  );
  assert.ok(
    !fs.existsSync(salesKpiPath),
    "SalesKpiCards.tsx removed from Sales Dashboard",
  );
  assert.ok(
    !fs.existsSync(scorecardPath),
    "MyDailyActivityScorecard.tsx removed from Sales Dashboard",
  );

  const salesPageContent = fs.readFileSync(
    path.join(
      __dirname,
      "../src/features/sales-dashboard/SalesDashboardPage.tsx",
    ),
    "utf-8",
  );
  assert.ok(
    !salesPageContent.includes("Meetings / Site Visits"),
    "SalesDashboardPage removed Meetings / Site Visits card",
  );
  assert.ok(
    !salesPageContent.includes("Closed & Finalized"),
    "SalesDashboardPage removed Closed & Finalized card",
  );
  assert.ok(
    !salesPageContent.includes("Closed & Disqualified"),
    "SalesDashboardPage removed Closed & Disqualified card",
  );
  assert.ok(
    !salesPageContent.includes("SalesKpiCards"),
    "SalesDashboardPage removed SalesKpiCards",
  );
  assert.ok(
    !salesPageContent.includes("MyDailyActivityScorecard"),
    "SalesDashboardPage removed MyDailyActivityScorecard",
  );
  assert.ok(
    salesPageContent.includes("SalesFollowUpManager"),
    "SalesDashboardPage mounts simplified SalesFollowUpManager",
  );
  assert.ok(
    salesPageContent.includes("includeSummary: false"),
    "SalesDashboardPage skips unnecessary summary endpoint",
  );
  assert.ok(
    salesPageContent.includes("includeFollowUpSchedule: true"),
    "SalesDashboardPage fetches simplified follow-up schedule",
  );

  const managerUiContent = fs.readFileSync(
    path.join(
      __dirname,
      "../src/features/sales-dashboard/components/SalesFollowUpManager.tsx",
    ),
    "utf-8",
  );
  for (const label of [
    "Pending Follow-ups",
    "Today's Follow-ups",
    "Future Follow-ups",
  ]) {
    assert.ok(
      managerUiContent.includes(label),
      `SalesFollowUpManager renders category: ${label}`,
    );
  }
  assert.ok(
    managerUiContent.includes("/sales/leads/${item.enquiryId}/workflow"),
    "SalesFollowUpManager wires direct workflow navigation route",
  );

  const empContent = fs.readFileSync(
    path.join(__dirname, "../src/features/admin/EmployeeManagementPage.tsx"),
    "utf-8",
  );
  assert.ok(
    empContent.includes("useSearchParams"),
    "EmployeeManagementPage uses useSearchParams",
  );
  assert.ok(
    empContent.includes("searchParams.get('role')"),
    "EmployeeManagementPage reads ?role=",
  );
  assert.ok(
    empContent.includes("searchParams.get('status')"),
    "EmployeeManagementPage reads ?status=",
  );

  const leadsContent = fs.readFileSync(
    path.join(__dirname, "../src/features/leads/LeadsPage.tsx"),
    "utf-8",
  );
  assert.ok(
    leadsContent.includes("searchParams.get('stage')"),
    "LeadsPage reads ?stage=",
  );
  assert.ok(
    leadsContent.includes("initialStageFilter={stageFilter}"),
    "LeadsPage passes initialStageFilter to NewLeadTable",
  );

  const leadTableContent = fs.readFileSync(
    path.join(
      __dirname,
      "../src/features/sales-dashboard/components/NewLeadTable.tsx",
    ),
    "utf-8",
  );
  assert.ok(
    leadTableContent.includes("initialStageFilter?: string"),
    "NewLeadTable accepts initialStageFilter",
  );
});

test("Admin Dashboard Layout: Lead Qualification appears directly below Future Leads (SalesFollowUpManager) and above Team Work & Call Accountability", () => {
  const adminContent = fs.readFileSync(
    path.join(__dirname, "../src/features/admin/AdminDashboardPage.tsx"),
    "utf-8",
  );

  const followUpMgrPos = adminContent.indexOf("<SalesFollowUpManager");
  const qualificationPos = adminContent.indexOf("<LeadQualificationMatrix");
  const accountabilityPos = adminContent.indexOf(
    "<TeamActivityAccountabilityPanel",
  );

  assert.ok(
    followUpMgrPos !== -1,
    "AdminDashboardPage renders SalesFollowUpManager",
  );
  assert.ok(
    qualificationPos !== -1,
    "AdminDashboardPage renders LeadQualificationMatrix",
  );
  assert.ok(
    accountabilityPos !== -1,
    "AdminDashboardPage renders TeamActivityAccountabilityPanel",
  );
  assert.ok(
    followUpMgrPos < qualificationPos && qualificationPos < accountabilityPos,
    "Lead Qualification must be positioned directly below SalesFollowUpManager (Future Leads) and before TeamActivityAccountabilityPanel",
  );
  assert.strictEqual(
    adminContent.indexOf("<LeadQualificationMatrix", qualificationPos + 1),
    -1,
    "LeadQualificationTable must appear only once in AdminDashboardPage",
  );
});

test("Admin Dashboard Follow-up Sections: Displays all 7 lead journey stages across Pending, Today's, and Future Leads", () => {
  const adminContent = fs.readFileSync(
    path.join(__dirname, "../src/features/admin/AdminDashboardPage.tsx"),
    "utf-8",
  );
  assert.ok(
    adminContent.includes('classificationMode: "manager_activity"') &&
      adminContent.includes('classificationMode="manager_activity"'),
    "AdminDashboardPage wires classificationMode manager_activity to getFollowUpSchedule and SalesFollowUpManager",
  );
  assert.ok(
    adminContent.includes("sevenStageCounts"),
    "AdminDashboardPage initializes sevenStageCounts in DEFAULT_ADMIN_SCHEDULE",
  );

  const schedule: SalesFollowUpScheduleData = {
    businessTimezone: "Asia/Kolkata",
    evaluatedAt: "2026-12-07T05:00:00.000Z",
    counts: { pending: 7, today: 14, future: 7 },
    sevenStageCounts: {
      pending: {
        connected: 1,
        detailsShared: 1,
        meetingPlanned: 1,
        meetingDone: 1,
        siteVisitPlanned: 1,
        siteVisitDone: 1,
        dealDone: 1,
      },
      today: {
        connected: 2,
        detailsShared: 2,
        meetingPlanned: 2,
        meetingDone: 2,
        siteVisitPlanned: 2,
        siteVisitDone: 2,
        dealDone: 2,
      },
      future: {
        connected: 1,
        detailsShared: 1,
        meetingPlanned: 1,
        meetingDone: 1,
        siteVisitPlanned: 1,
        siteVisitDone: 1,
        dealDone: 1,
      },
    },
    pending: [],
    today: [],
    future: [],
  };

  const html = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(SalesFollowUpManager, {
        schedule,
        viewerRole: "ADMIN",
        classificationMode: "manager_activity",
        isLoading: false,
        onRefresh: () => {},
      }),
    ),
  );

  const stageKeys = [
    "connected",
    "details_shared",
    "meeting_scheduled",
    "meeting_done",
    "site_visit_planned",
    "site_visit_completed",
    "deal_done",
  ];
  for (const bucket of ["pending", "today", "future"]) {
    for (const key of stageKeys) {
      assert.ok(
        html.includes(`data-testid="followup-count-${bucket}-${key}"`),
        `Admin SalesFollowUpManager renders ${bucket} stage ${key}`,
      );
    }
  }
  for (const label of [
    "Connected",
    "Details Shared",
    "Meeting Planned",
    "Meeting Done",
    "Site Visit Planned",
    "Site Visit Done",
    "Deal Done",
  ]) {
    assert.ok(
      html.includes(`>${label}<`),
      `Admin SalesFollowUpManager displays stage label ${label}`,
    );
  }
});

test("Admin Dashboard Team Work & Call Accountability: Initially displays max 5-6 employees with pagination while preserving ranking and summary metrics", () => {
  const buildEmployee = (idx: number): EmployeeWorkSummary => ({
    employeeId: `emp-${idx}`,
    name: `Agent ${String(idx).padStart(2, "0")}`,
    email: `agent${idx}@neuways.com`,
    role: "SALES",
    isActive: true,
    managerId: null,
    managerName: null,
    totalCallsLogged: 20 - idx,
    connectedCount: 5,
    noAnswerBusyCount: 2,
    switchedOffCount: 1,
    callbackRequestedCount: 1,
    meetingAgreedCount: 1,
    notInterestedCount: 0,
    meetingsScheduledCount: 1,
    meetingsCompletedCount: 1,
    meetingsCount: 2,
    siteVisitsCompletedCount: 1,
    dealsClosedCount: 1,
    totalDealValue: 500000,
    pendingOverdueCount: 0,
    pendingTodayCount: 1,
    totalActivitiesCount: 25 - idx,
    lastActiveAt: "2026-12-07T04:00:00.000Z",
    activityStatus: "ACTIVE_TODAY",
  });

  const twelveEmployees = Array.from({ length: 12 }, (_, i) =>
    buildEmployee(i + 1),
  );

  const html = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(TeamActivityAccountabilityPanel, {
        viewerRole: "ADMIN",
        initialReportData: {
          employees: twelveEmployees,
          managers: [],
          summary: {
            totalCallsLogged: 162,
            connectedCount: 60,
            unansweredCount: 36,
            callbackRequestedCount: 12,
            meetingsCount: 24,
            siteVisitsCompletedCount: 12,
            dealsClosedCount: 12,
            totalDealValue: 6000000,
            pendingOverdueCount: 0,
            activeEmployeesCount: 12,
            lowActivityEmployeesCount: 0,
            inactiveEmployeesCount: 0,
          },
        },
      }),
    ),
  );

  // Extract rendered employee rows in tbody
  const tbodyMatch = /<tbody[^>]*>([\s\S]*?)<\/tbody>/.exec(html);
  assert.ok(tbodyMatch, "Accountability table tbody must render");
  const rowMatches = tbodyMatch![1].match(/<tr\b/g) || [];
  assert.ok(
    rowMatches.length >= 1 && rowMatches.length <= 6,
    `Must initially render max 5-6 employees (rendered ${rowMatches.length})`,
  );
  assert.strictEqual(
    rowMatches.length,
    5,
    "Initial display limits to 5 employees per page",
  );

  // Top 5 ranked employees appear; employee 6+ does not appear on page 1
  for (let i = 1; i <= 5; i++) {
    assert.ok(
      html.includes(`Agent ${String(i).padStart(2, "0")}`),
      `Page 1 includes Agent 0${i}`,
    );
  }
  for (let i = 6; i <= 12; i++) {
    assert.ok(
      !html.includes(`Agent ${String(i).padStart(2, "0")}`),
      `Page 1 excludes Agent ${i}`,
    );
  }

  // Header active summary reflects all 12 employees; 6-metric strip above table is removed
  assert.ok(
    html.includes("12 Active / 0 Idle"),
    "Header summary reflects all 12 employees",
  );
  assert.ok(
    !html.includes("Unanswered / Busy") &&
      !html.includes("Callbacks Set") &&
      !html.includes("Deals Closed") &&
      !html.includes("Overdue Tasks"),
    "6-metric summary strip above employee table is removed",
  );
  assert.ok(
    html.includes('data-testid="team-accountability-pagination"'),
    "Renders pagination footer",
  );
  assert.ok(
    html.includes("12</strong> employees"),
    "Pagination shows total 12 employees",
  );

  // Small list (3 employees) renders all 3 without pagination footer
  const smallHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(TeamActivityAccountabilityPanel, {
        viewerRole: "ADMIN",
        initialReportData: {
          employees: twelveEmployees.slice(0, 3),
          managers: [],
          summary: null,
        },
      }),
    ),
  );
  const smallRows =
    /<tbody[^>]*>([\s\S]*?)<\/tbody>/.exec(smallHtml)![1].match(/<tr\b/g) || [];
  assert.strictEqual(
    smallRows.length,
    3,
    "When <= 5 employees exist, renders all of them",
  );
  assert.ok(
    !smallHtml.includes('data-testid="team-accountability-pagination"'),
    "No pagination needed for <= 5 employees",
  );
});

test("Team Work & Call Accountability: Clickable employee names, assigned leads column, clickable positive counts, muted zeros, and stale-response guard", () => {
  const panelSource = fs.readFileSync(
    path.join(
      __dirname,
      "../src/features/reporting/components/TeamActivityAccountabilityPanel.tsx",
    ),
    "utf-8",
  );
  assert.ok(
    panelSource.includes("reqSeqRef") && panelSource.includes("drawerReqSeqRef"),
    "Guards both report and drawer fetches against stale async overwrites",
  );
  assert.ok(
    panelSource.includes("/admin/team-performance/"),
    "Routes clickable employee names to existing EmployeePerformanceDetailsPage",
  );
  assert.ok(
    !panelSource.includes("navigate(`/sales/leads/${act.enquiry.id}/workflow`)"),
    "Activity drawer Open Lead button uses role-aware lead route prefix",
  );

  const sampleEmployees: EmployeeWorkSummary[] = [
    {
      employeeId: "emp-mgr-1",
      name: "Priya Manager",
      email: "priya@neuways.com",
      role: "MANAGER",
      isActive: true,
      managerId: null,
      managerName: null,
      assignedLeadsCount: 14,
      totalCallsLogged: 8,
      connectedCount: 3,
      noAnswerBusyCount: 0,
      switchedOffCount: 0,
      callbackRequestedCount: 1,
      meetingAgreedCount: 0,
      notInterestedCount: 0,
      meetingsScheduledCount: 1,
      meetingsCompletedCount: 0,
      meetingsCount: 1,
      siteVisitsCompletedCount: 0,
      dealsClosedCount: 0,
      totalDealValue: 0,
      pendingOverdueCount: 2,
      pendingTodayCount: 0,
      totalActivitiesCount: 10,
      lastActiveAt: "2026-12-07T05:00:00.000Z",
      activityStatus: "ACTIVE_TODAY",
    },
  ];

  const html = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(TeamActivityAccountabilityPanel, {
        viewerRole: "ADMIN",
        initialReportData: {
          employees: sampleEmployees,
          managers: [{ id: "emp-mgr-1", name: "Priya Manager" }],
          summary: {
            totalCallsLogged: 8,
            connectedCount: 3,
            unansweredCount: 0,
            callbackRequestedCount: 1,
            meetingsCount: 1,
            siteVisitsCompletedCount: 0,
            dealsClosedCount: 0,
            totalDealValue: 0,
            pendingOverdueCount: 2,
            totalAssignedLeads: 14,
            activeEmployeesCount: 1,
            lowActivityEmployeesCount: 0,
            inactiveEmployeesCount: 0,
          },
        },
      }),
    ),
  );

  assert.ok(
    html.includes('data-testid="employee-name-link-emp-mgr-1"'),
    "Renders clickable employee name button for Managers/TLs/Sales",
  );
  assert.ok(
    html.includes('data-testid="employee-assigned-leads-emp-mgr-1"'),
    "Renders clickable Assigned Leads count",
  );
  assert.ok(
    html.includes('aria-label="View Calls logged for Priya Manager (8)"'),
    "Renders clickable positive Calls count button",
  );
  assert.ok(
    html.includes('aria-label="View overdue follow-ups for Priya Manager (2)"'),
    "Renders clickable positive Overdue count button",
  );
  assert.ok(
    html.includes("text-slate-400 font-normal tabular-nums cursor-default"),
    "Visually mutes zero counts as non-interactive",
  );
});
