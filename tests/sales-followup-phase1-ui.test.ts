/**
 * Neuways CRM - Phase 1: Sales Dashboard Overview Removal & Simplified Follow-up Management UI Tests
 */

import assert from "node:assert";
import { test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_SRC = path.join(__dirname, "../src");

test("Phase 1 Overview Removal: Top KPI overview cards and exclusive components removed from Sales Dashboard", () => {
  const salesPage = fs.readFileSync(
    path.join(CLIENT_SRC, "features/sales-dashboard/SalesDashboardPage.tsx"),
    "utf-8",
  );

  for (const removedToken of [
    "SalesKpiCards",
    "MyDailyActivityScorecard",
    "Meetings / Site Visits",
    "Closed & Finalized",
    "Closed & Disqualified",
    "PendingFollowUpTable",
    "FutureFollowUpTable",
    "scorecardRefreshKey",
  ]) {
    assert.ok(
      !salesPage.includes(removedToken),
      `SalesDashboardPage must NOT reference removed overview item: ${removedToken}`,
    );
  }

  assert.ok(
    !fs.existsSync(
      path.join(
        CLIENT_SRC,
        "features/sales-dashboard/components/SalesKpiCards.tsx",
      ),
    ),
    "SalesKpiCards.tsx deleted",
  );
  assert.ok(
    !fs.existsSync(
      path.join(
        CLIENT_SRC,
        "features/sales-dashboard/components/MyDailyActivityScorecard.tsx",
      ),
    ),
    "MyDailyActivityScorecard.tsx deleted",
  );

  assert.ok(
    salesPage.includes("includeSummary: false") &&
      salesPage.includes("includeFollowUpSchedule: true") &&
      salesPage.includes("scheduleCountsOnly: true"),
    "SalesDashboardPage skips dashboard-summary and uses countsOnly initial follow-up schedule fetch",
  );

  // Verify exact top-to-bottom 5-block vertical structure:
  // New Leads -> Pending Leads / Today's Leads / Future Leads (SalesFollowUpManager) -> Lead Qualification
  const newLeadPos = salesPage.indexOf("<NewLeadTable");
  const followUpMgrPos = salesPage.indexOf("<SalesFollowUpManager");
  const qualificationPos = salesPage.indexOf("<LeadQualificationMatrix");
  assert.ok(
    newLeadPos !== -1 &&
      followUpMgrPos !== -1 &&
      qualificationPos !== -1 &&
      newLeadPos < followUpMgrPos &&
      followUpMgrPos < qualificationPos,
    "SalesDashboardPage orders sections top-to-bottom: New Leads -> Follow-up Sections -> Lead Qualification",
  );
});

test("Phase 1 Shared Preservation: Admin retains overview & accountability components while Manager uses simplified dashboard", () => {
  const adminDash = fs.readFileSync(
    path.join(CLIENT_SRC, "features/admin/AdminDashboardPage.tsx"),
    "utf-8",
  );
  const mgrDash = fs.readFileSync(
    path.join(CLIENT_SRC, "features/manager/ManagerDashboardPage.tsx"),
    "utf-8",
  );
  const panel = fs.readFileSync(
    path.join(
      CLIENT_SRC,
      "features/reporting/components/TeamActivityAccountabilityPanel.tsx",
    ),
    "utf-8",
  );

  assert.ok(
    adminDash.includes("getDashboardSummary"),
    "AdminDashboardPage preserves getDashboardSummary",
  );
  assert.ok(
    adminDash.includes("TeamActivityAccountabilityPanel"),
    "AdminDashboardPage preserves TeamActivityAccountabilityPanel",
  );
  assert.ok(
    mgrDash.includes("getDashboardSummary"),
    "ManagerDashboardPage preserves getDashboardSummary for 4-stage pipeline",
  );
  assert.ok(
    !mgrDash.includes("TeamActivityAccountabilityPanel"),
    "ManagerDashboardPage removes TeamActivityAccountabilityPanel",
  );
  assert.ok(
    panel.includes("getTeamActivityReport"),
    "TeamActivityAccountabilityPanel still consumes getTeamActivityReport for Admin",
  );
});

test("Phase 1 UI: SalesFollowUpManager renders 3 stage-wise summary cards, 12 clickable stage counts, empty states, and filtered modal", () => {
  const mgrComp = fs.readFileSync(
    path.join(
      CLIENT_SRC,
      "features/sales-dashboard/components/SalesFollowUpManager.tsx",
    ),
    "utf-8",
  );

  for (const requiredText of [
    "Pending Leads",
    'title: "Today\'s Follow-ups"',
    "Future Leads",
    "Pending Follow-ups",
    "Today's Follow-ups",
    "Future Follow-ups",
    "Scheduled date/time has passed without completion.",
    "Follow-ups scheduled for today and awaiting completion.",
    "Upcoming follow-ups scheduled for future dates.",
    "No Pending Follow-ups for Today",
    "Follow-ups scheduled for today will appear here automatically.",
    "No Future Follow-ups Scheduled",
    "Schedule a next follow-up after speaking with a customer.",
    "border-l-rose-500",
    "border-l-brand-primary",
    "border-l-emerald-600",
    "crm-timezone-badge",
    "Connected",
    "Details",
    "Meeting",
    "Site Visit Planned",
    "followup-count-${cfg.key.toLowerCase()}-${col.key.toLowerCase()}",
    "disabled={!isClickable}",
    "followup-stage-modal",
    "enquiryService.getFollowUpSchedule",
    "Customer Name",
    "Mobile Number",
    "Interested Project",
    "Current Lead Stage",
    "Follow-up Date",
    "Follow-up Time",
    "Last Remark",
    "Assigned Sales Agent",
    "Update Follow-up",
    "Open Lead",
    "QuickCallLogModal",
    "/sales/leads/${item.enquiryId}/workflow",
  ]) {
    assert.ok(
      mgrComp.includes(requiredText),
      `SalesFollowUpManager includes required redesign UI element: ${requiredText}`,
    );
  }

  assert.ok(
    !mgrComp.includes('title: "Today\'s Leads"'),
    "SalesFollowUpManager must not use obsolete Today's Leads section title",
  );
  const pPos = mgrComp.indexOf("key: 'PENDING'");
  const tPos = mgrComp.indexOf("key: 'TODAY'");
  const fPos = mgrComp.indexOf("key: 'FUTURE'");
  assert.ok(
    pPos !== -1 && tPos !== -1 && fPos !== -1 && pPos < tPos && tPos < fPos,
    "SalesFollowUpManager orders stacked follow-up sections: PENDING -> TODAY -> FUTURE",
  );
});

test("Phase 1 UI: QuickCallLogModal & FollowUpModal support explicit completion, flexible next scheduling, and stage preservation", () => {
  const quickModal = fs.readFileSync(
    path.join(
      CLIENT_SRC,
      "features/sales-dashboard/components/QuickCallLogModal.tsx",
    ),
    "utf-8",
  );
  const sharedForm = fs.readFileSync(
    path.join(
      CLIENT_SRC,
      "features/sales-dashboard/components/FollowUpUpdateForm.tsx",
    ),
    "utf-8",
  );
  const combinedQuick = `${quickModal}\n${sharedForm}`;
  assert.ok(
    combinedQuick.includes("markCompleted"),
    "QuickCallLogModal supports explicit completion toggle",
  );
  assert.ok(
    combinedQuick.includes("taskId"),
    "QuickCallLogModal forwards target taskId",
  );
  assert.ok(
    combinedQuick.includes("Lead Stage remains unchanged"),
    "QuickCallLogModal clarifies Lead Stage stays unchanged",
  );

  const followUpModal = fs.readFileSync(
    path.join(
      CLIENT_SRC,
      "features/sales-dashboard/components/FollowUpModal.tsx",
    ),
    "utf-8",
  );
  assert.ok(
    followUpModal.includes("outcome !== 'NOT_INTERESTED'") ||
      (followUpModal.includes("MANUAL_NEXT_FOLLOWUP_OUTCOMES.has(outcome)") &&
        followUpModal.includes("outcome === 'NOT_INTERESTED'")),
    "FollowUpModal allows next follow-up date/time scheduling for connected/responsive outcomes",
  );
});

test("Phase 2-7 UI: QuickCallLogModal supports all 15 outcomes, Negotiation fields, Closure reasons, Deal Done, Journey Progress & Manager/Admin visibility", () => {
  const quickModal = fs.readFileSync(
    path.join(
      CLIENT_SRC,
      "features/sales-dashboard/components/QuickCallLogModal.tsx",
    ),
    "utf-8",
  );
  const sharedForm = fs.readFileSync(
    path.join(
      CLIENT_SRC,
      "features/sales-dashboard/components/FollowUpUpdateForm.tsx",
    ),
    "utf-8",
  );
  const combinedQuick = `${quickModal}\n${sharedForm}`;
  const outcomeUtil = fs.readFileSync(
    path.join(CLIENT_SRC, "utils/followUpOutcome.ts"),
    "utf-8",
  );

  for (const outcomeKey of [
    "NO_ANSWER",
    "SWITCHED_OFF",
    "CALL_BACK_REQUESTED",
    "CONNECTED",
    "DETAILS_SHARED",
    "MEETING_SCHEDULED",
    "SITE_VISIT_PLANNED",
    "MEETING_DONE",
    "SITE_VISIT_COMPLETED",
    "NOT_INTERESTED",
    "JUNK",
    "DEAL_LOST",
    "NEGOTIATION",
    "DEAL_DONE",
    "BOOKED_OUTER_SIDE",
  ]) {
    assert.ok(
      outcomeUtil.includes(`'${outcomeKey}'`) ||
        outcomeUtil.includes(`"${outcomeKey}"`),
      `QUICK_ACTIVITY_OUTCOMES / FOLLOW_UP_OUTCOME_META includes ${outcomeKey}`,
    );
  }

  assert.ok(
    combinedQuick.includes("Negotiation Commercial Details") &&
      combinedQuick.includes("Quoted Price") &&
      combinedQuick.includes("Customer Offered Price") &&
      combinedQuick.includes("Final Negotiated Amount") &&
      combinedQuick.includes("Payment Terms") &&
      combinedQuick.includes("Negotiation Remarks"),
    "QuickCallLogModal renders all 5 commercial Negotiation fields",
  );

  assert.ok(
    combinedQuick.includes("Deal Done Confirmation") &&
      combinedQuick.includes("BOOKED_OUTER_SIDE_REASONS") &&
      combinedQuick.includes("JUNK_REASONS") &&
      combinedQuick.includes("DEAL_LOST_REASONS"),
    "QuickCallLogModal renders conditional Closure Reason dropdowns and Deal Done confirmation fields",
  );

  const mgrDash = fs.readFileSync(
    path.join(CLIENT_SRC, "features/manager/ManagerDashboardPage.tsx"),
    "utf-8",
  );
  const adminDash = fs.readFileSync(
    path.join(CLIENT_SRC, "features/admin/AdminDashboardPage.tsx"),
    "utf-8",
  );
  assert.ok(
    mgrDash.includes("SalesFollowUpManager") &&
      mgrDash.includes("Booked in Outer Side") &&
      mgrDash.includes("In Negotiation"),
    "ManagerDashboardPage integrates simplified follow-up and outcome visibility",
  );
  assert.ok(
    adminDash.includes("SalesFollowUpManager") &&
      adminDash.includes("Connected & Discussed") &&
      adminDash.includes("/leads?tab=active&pipelineStage=CONNECTED") &&
      adminDash.includes("Details Shared") &&
      adminDash.includes("/leads?tab=active&pipelineStage=DETAILS_SHARED") &&
      adminDash.includes('label: "Negotiation"') &&
      adminDash.includes("/leads?tab=active&pipelineStage=NEGOTIATION") &&
      adminDash.includes('label: "Deal Lost"') &&
      adminDash.includes("/leads?tab=rejected&pipelineStage=DEAL_LOST&rejectionReason=DEAL_LOST") &&
      adminDash.includes('label: "Not Interested"') &&
      adminDash.includes("/leads?tab=rejected&pipelineStage=NOT_INTERESTED&rejectionReason=NOT_INTERESTED") &&
      !adminDash.includes('testId: "pipeline-stage-rejected"') &&
      !adminDash.includes("Booked in Outer Side"),
    "AdminDashboardPage integrates simplified organization follow-up, Connected & Discussed, Details Shared, Negotiation, separate Deal Lost/Not Interested cards without generic Rejected, and removes Booked in Outer Side from pipeline display only",
  );
});

test("Quick Update Modal Replacement: Initials avatar, Call-only duration options, sticky footer, and in-place Follow-up triggers", () => {
  const quickModal = fs.readFileSync(
    path.join(
      CLIENT_SRC,
      "features/sales-dashboard/components/QuickCallLogModal.tsx",
    ),
    "utf-8",
  );
  const sharedForm = fs.readFileSync(
    path.join(
      CLIENT_SRC,
      "features/sales-dashboard/components/FollowUpUpdateForm.tsx",
    ),
    "utf-8",
  );
  const combinedQuickUi = `${quickModal}\n${sharedForm}`;

  for (const requiredToken of [
    "Log Call / Quick Update",
    "lead.initials",
    "Less than 1 minute",
    "1–3 minutes",
    "3–10 minutes",
    "10+ minutes",
    "purpose === 'CALL'",
    "setDurationSeconds(undefined)",
    "Lead Stage remains unchanged unless updated in lead workflow.",
    "Next Follow-up Date",
    "Next Follow-up Time",
    "Customer Remarks / Interaction Note",
    "Follow-up updated successfully.",
    "Save / Update",
    "shrink-0",
  ]) {
    assert.ok(
      combinedQuickUi.includes(requiredToken),
      `QuickCallLogModal/FollowUpUpdateForm includes required Quick Update element: ${requiredToken}`,
    );
  }

  const salesDash = fs.readFileSync(
    path.join(CLIENT_SRC, "features/sales-dashboard/SalesDashboardPage.tsx"),
    "utf-8",
  );
  const pendingPage = fs.readFileSync(
    path.join(CLIENT_SRC, "features/follow-ups/PendingFollowUpsPage.tsx"),
    "utf-8",
  );
  const leadsPage = fs.readFileSync(
    path.join(CLIENT_SRC, "features/leads/LeadsPage.tsx"),
    "utf-8",
  );
  const workflowPage = fs.readFileSync(
    path.join(CLIENT_SRC, "features/sales-dashboard/LeadWorkflowPage.tsx"),
    "utf-8",
  );

  assert.ok(
    salesDash.includes("onLeadClick={handleOpenLeadDetails}") &&
      salesDash.includes("/sales/leads/${lead.id}/workflow"),
    "SalesDashboardPage opens full Lead Details view when clicking a customer name in New Leads",
  );
  assert.ok(
    pendingPage.includes("QuickCallLogModal") &&
      pendingPage.includes("Update Follow-up"),
    "PendingFollowUpsPage keeps in-place QuickCallLogModal Update Follow-up action",
  );
  assert.ok(
    leadsPage.includes("onLeadClick={handleFollowUpClick}") &&
      leadsPage.includes("setQuickLogUnassignedLead(mapEnquiryToNewLeadItem"),
    "LeadsPage supports role-aware Lead Details redirect on Assigned Leads and QuickCallLogModal in-place for unassigned Follow-up stage leads",
  );
  assert.ok(
    !workflowPage.includes("QuickCallLogModal") &&
      !workflowPage.includes("Log Call / Quick Update"),
    "LeadWorkflowPage Lead Details avoids duplicate Call Log modal cleanly",
  );
});

test("Manager Dashboard Simplification: Removes KPI cards & accountability panel, removes Lead Details Call Log, adds + New Lead, Lead Qualification, and manager_activity classification", () => {
  const mgrDash = fs.readFileSync(
    path.join(CLIENT_SRC, "features/manager/ManagerDashboardPage.tsx"),
    "utf-8",
  );
  const qualTable = fs.readFileSync(
    path.join(
      CLIENT_SRC,
      "features/sales-dashboard/components/LeadQualificationTable.tsx",
    ),
    "utf-8",
  );

  for (const removedToken of [
    "MetricCard",
    "Team Roster",
    "Pipeline Portfolio",
    "Needs Agent Assignment",
    "Due / Overdue",
    "Scheduled Calls",
    "Deals Won",
    "Dropped Leads",
    "TeamActivityAccountabilityPanel",
    "PendingFollowUpTable",
    "FutureFollowUpTable",
    "unassigned: true",
  ]) {
    assert.ok(
      !mgrDash.includes(removedToken),
      `ManagerDashboardPage removes deprecated element/request: ${removedToken}`,
    );
  }
  assert.ok(
    mgrDash.includes("PeriodSelector"),
    "ManagerDashboardPage includes PeriodSelector filter control",
  );

  for (const requiredToken of [
    "New Lead",
    "NewEnquiryModal",
    "Lead Pipeline Overview",
    "Sales Team Workload Snapshot",
    "In Negotiation",
    "Deal Lost",
    "Booked in Outer Side",
    "Overdue Follow-ups",
    "SalesFollowUpManager",
    'classificationMode: "manager_activity"',
    'classificationMode="manager_activity"',
    "LeadQualificationMatrix",
    "useLeadQualificationOverview",
    "newLeadsOnly: true",
    "excludeCompletedDeals: true",
  ]) {
    assert.ok(
      mgrDash.includes(requiredToken),
      `ManagerDashboardPage includes required simplified element: ${requiredToken}`,
    );
  }
  assert.ok(
    !mgrDash.includes("completedDeals: true"),
    "ManagerDashboardPage New Leads strictly excludes completed/Deal Done leads",
  );

  assert.ok(
    qualTable.includes("Journey {journeyProgress}%"),
    "LeadQualificationTable displays customer journey progress alongside BANT scoring",
  );
});

test("Scope Update UI: Shared classification, Meeting/Site Visit scheduling, no Feature modal, no New Leads Call Log buttons, and inline Lead Details Follow-up section", () => {
  const salesPage = fs.readFileSync(
    path.join(CLIENT_SRC, "features/sales-dashboard/SalesDashboardPage.tsx"),
    "utf-8",
  );
  const sharedFormContent = fs.readFileSync(
    path.join(
      CLIENT_SRC,
      "features/sales-dashboard/components/FollowUpUpdateForm.tsx",
    ),
    "utf-8",
  );
  const newLeadTable = fs.readFileSync(
    path.join(
      CLIENT_SRC,
      "features/sales-dashboard/components/NewLeadTable.tsx",
    ),
    "utf-8",
  );
  const mgrDash = fs.readFileSync(
    path.join(CLIENT_SRC, "features/manager/ManagerDashboardPage.tsx"),
    "utf-8",
  );
  const appLayout = fs.readFileSync(
    path.join(CLIENT_SRC, "components/layout/AppLayout.tsx"),
    "utf-8",
  );
  const leadsPage = fs.readFileSync(
    path.join(CLIENT_SRC, "features/leads/LeadsPage.tsx"),
    "utf-8",
  );
  const workflowPage = fs.readFileSync(
    path.join(CLIENT_SRC, "features/sales-dashboard/LeadWorkflowPage.tsx"),
    "utf-8",
  );
  const historyComp = fs.readFileSync(
    path.join(
      CLIENT_SRC,
      "features/sales-dashboard/components/PreviousFollowUpHistorySection.tsx",
    ),
    "utf-8",
  );

  // 1. Sales Dashboard uses activity classification mode and opens Lead Details from Customer Name
  assert.ok(
    salesPage.includes('classificationMode: "activity"') &&
      salesPage.includes('classificationMode="activity"') &&
      salesPage.includes("onLeadClick={handleOpenLeadDetails}"),
    "SalesDashboardPage passes activity classification mode and links customer name click to Lead Details",
  );

  // 2. FollowUpUpdateForm supports Meeting/Site Visit scheduling, simple success toast, and cross-dashboard event sync
  for (const modalToken of [
    "Meeting Schedule Details",
    "Meeting Date",
    "Meeting Time",
    "Preferred Meeting Type",
    "Meeting Location",
    "meetingDetails",
    "Site Visit Schedule Details",
    "Visit Date",
    "Visit Time",
    "Visit Arrangement",
    "'WITH_MANAGER'",
    "With Manager",
    "Select Manager",
    "Visit Location",
    "siteVisitDetails",
    "getActiveManagers",
    "Follow-up updated successfully.",
    "nueways:followup-updated",
  ]) {
    assert.ok(
      sharedFormContent.includes(modalToken),
      `FollowUpUpdateForm supports scheduling/toast/sync token: ${modalToken}`,
    );
  }

  // 3. Feature In Development modal removed from AppLayout and LeadsPage
  assert.ok(
    !appLayout.includes("Feature In Development") &&
      !appLayout.includes("Understood") &&
      !appLayout.includes("CRM roadmap"),
    "AppLayout removes Feature In Development modal and Understood popup logic",
  );
  assert.ok(
    !leadsPage.includes(
      "onShowPlaceholderNotice('Follow-up activity saved successfully.')",
    ),
    "LeadsPage removes placeholder notice after saving follow-up",
  );

  // 4. NewLeadTable restores Follow-up + role-scoped Assign Lead while keeping zero Call Log buttons and preserving columns/filters/export/pagination
  for (const removedTableToken of [
    "Log Call",
    "QuickCallLogModal",
    "onLogCall",
  ]) {
    assert.ok(
      !newLeadTable.includes(removedTableToken),
      `NewLeadTable keeps Call Log buttons/dependencies removed: ${removedTableToken}`,
    );
  }
  for (const restoredActionToken of [
    "Follow-up",
    "onFollowUpClick",
    "Assign Lead",
    "onAssignLeadClick",
    "auth?.user?.role !== 'SALES'",
    "canAssignLeads",
  ]) {
    restoredActionToken === "auth?.user?.role !== 'SALES'"
      ? assert.ok(
          newLeadTable.includes("auth?.user?.role !== 'SALES'") ||
            newLeadTable.includes('auth?.user?.role !== "SALES"'),
          `NewLeadTable includes restored/role-scoped action control: ${restoredActionToken}`,
        )
      : assert.ok(
          newLeadTable.includes(restoredActionToken),
          `NewLeadTable includes restored/role-scoped action control: ${restoredActionToken}`,
        );
  }
  const salesDashContent = fs.readFileSync(
    path.join(CLIENT_SRC, "features/sales-dashboard/SalesDashboardPage.tsx"),
    "utf-8",
  );
  assert.ok(
    salesDashContent.includes(
      "onFollowUpClick={(lead) => setQuickFollowUpLead(lead)}",
    ) &&
      salesDashContent.includes("<QuickCallLogModal") &&
      salesDashContent.includes("onLogged={refreshLeads}") &&
      !salesDashContent.includes("onAssignLeadClick") &&
      !salesDashContent.includes("AssignLeadModal"),
    "SalesDashboardPage wires Follow-up Quick Update modal and never exposes Assign Lead to Sales Agents",
  );
  assert.ok(
    leadsPage.includes("onFollowUpClick={handleOpenQuickFollowUp}") &&
      leadsPage.includes(
        "onAssignLeadClick={canAccessUnassigned ? handleOpenAssignedLeadAssign : undefined}",
      ) &&
      leadsPage.includes("isReassignment={isAssignReassignment}"),
    "LeadsPage exposes Follow-up to all roles and Assign Lead exclusively to Admin and Manager",
  );
  for (const preservedToken of [
    "Lead Details",
    "Mobile",
    "Current Stage",
    "Status",
    "Follow-up Outcome",
    "handleLeadOpen",
    "Filter",
    "Export",
  ]) {
    assert.ok(
      newLeadTable.includes(preservedToken),
      `NewLeadTable preserves column/control: ${preservedToken}`,
    );
  }

  // 5. Manager Dashboard New Leads table ordering & navigation without Log Call (Admin-only Excel export preserved)
  assert.ok(
    mgrDash.includes("<NewLeadTable") &&
      mgrDash.includes("onLeadClick={handleOpenLeadDetails}") &&
      !mgrDash.includes("Log Call") &&
      mgrDash.includes("/manager/leads/"),
    "ManagerDashboardPage renders NewLeadTable with clickable customer names and zero Log Call actions",
  );

  const pipelinePos = mgrDash.indexOf("Lead Pipeline Overview");
  const outcomesPos = mgrDash.indexOf("Overdue Follow-ups");
  const tablePos = mgrDash.indexOf("<NewLeadTable");
  const followUpMgrPos = mgrDash.indexOf("<SalesFollowUpManager");
  const snapshotPos = mgrDash.indexOf("Sales Team Workload Snapshot");
  const qualificationPos = mgrDash.indexOf("<LeadQualificationMatrix");
  assert.ok(
    pipelinePos !== -1 &&
      outcomesPos !== -1 &&
      tablePos !== -1 &&
      followUpMgrPos !== -1 &&
      snapshotPos !== -1 &&
      qualificationPos !== -1 &&
      pipelinePos < outcomesPos &&
      outcomesPos < tablePos &&
      tablePos < followUpMgrPos &&
      followUpMgrPos < snapshotPos &&
      snapshotPos < qualificationPos,
    "ManagerDashboardPage orders sections top-to-bottom: Pipeline -> Outcome Cards -> New Leads Table -> Follow-up Sections -> Team Snapshot -> Lead Qualification",
  );

  // 6. LeadWorkflowPage layout order: Enquiry Profile -> Follow-up & Next Action -> Previous Follow-up History (with Sequential Workflow Pipeline removed)
  const customerDetailsPos = workflowPage.indexOf("Enquiry Profile");
  const followUpSectionPos = workflowPage.indexOf(
    "Follow-up &amp; Next Action",
  );
  const prevHistoryPos = workflowPage.indexOf(
    "<PreviousFollowUpHistorySection",
  );
  assert.ok(
    customerDetailsPos !== -1 &&
      followUpSectionPos !== -1 &&
      prevHistoryPos !== -1 &&
      customerDetailsPos < followUpSectionPos &&
      followUpSectionPos < prevHistoryPos,
    "LeadWorkflowPage renders Enquiry Profile -> Follow-up & Next Action -> Previous Follow-up History in order",
  );
  assert.ok(
    !workflowPage.includes("Sequential Workflow Pipeline") &&
      !workflowPage.includes("Update Requirement Specs") &&
      !workflowPage.includes("Buyer Readiness Qualification") &&
      !workflowPage.includes("Follow-Up Tasks & Status Tracking"),
    "LeadWorkflowPage removes the Sequential Workflow Pipeline and Activity & Interaction History tabs section",
  );
  assert.ok(
    workflowPage.includes("<FollowUpUpdateForm") &&
      workflowPage.includes("Set Follow-up") &&
      workflowPage.includes("Update Follow-up"),
    "LeadWorkflowPage embeds FollowUpUpdateForm with clear Set Follow-up / Update Follow-up trigger",
  );
  assert.ok(
    historyComp.includes("Previous Follow-up History") &&
      historyComp.includes("Completed") &&
      historyComp.includes("Pending") &&
      historyComp.includes("Upcoming"),
    "PreviousFollowUpHistorySection clearly distinguishes Completed, Pending, and Upcoming activities",
  );
});
