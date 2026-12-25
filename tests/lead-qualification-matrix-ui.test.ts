/**
 * Neuways CRM - Lead Qualification Matrix Real-Data UI Tests
 *
 * Verifies:
 * 1. Exact 9 horizontal percentage column headers (0%, 5%, 10%, 20%, 30%, 40%, 50%, 60%, 80%)
 *    and 3 rows (Hot Leads, Warm Leads, Cold Leads) + separate clickable Total Completed Deals.
 * 2. Zero fake/static fallback data: empty/default render shows genuine 0 counts across every cell
 *    and never includes hardcoded employee names or inflated mock totals.
 * 3. Real API overview payload (matrixHotRow / matrixWarmRow / matrixColdRow / completedDealsCount)
 *    drives all cell counts and clickable totals cleanly.
 * 4. Explicit loading and error states render clearly without masking failures with fake numbers.
 * 5. Clicking/selecting a cell or category total displays real matching leads & reporting hierarchy,
 *    and wires LeadMobileContactActions.
 * 6. All dashboards mount LeadQualificationMatrix with live role-scoped qualificationOverview props.
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  extractCountsFromOverview,
  filterQualificationMatrixLeads,
  getQualificationMatrixCounts,
  mapOverviewProspectToMatrixLead,
  QUALIFICATION_PERCENTAGES,
  type QualificationMatrixLeadItem,
} from "../src/features/sales-dashboard/utils/qualificationMatrix.js";
import { LeadQualificationMatrix } from "../src/features/sales-dashboard/components/LeadQualificationMatrix.js";
import { deriveStageWiseOutcomeState } from "../src/utils/followUpOutcome.js";
import type { LeadQualificationOverviewData } from "../src/types/enquiry.types.js";

const CLIENT_ROOT = path.resolve(import.meta.dirname, "..");

function readClientFile(relativePath: string): string {
  return fs.readFileSync(path.join(CLIENT_ROOT, relativePath), "utf8");
}

function buildOverviewFixture(
  hotValues: number[],
  warmValues: number[],
  coldValues: number[],
  completedDealsCount: number = 0,
): LeadQualificationOverviewData {
  const matrixHotCount = hotValues.reduce((s, n) => s + n, 0);
  const matrixWarmCount = warmValues.reduce((s, n) => s + n, 0);
  const matrixColdCount = coldValues.reduce((s, n) => s + n, 0);
  return {
    businessTimezone: "Asia/Kolkata",
    evaluatedAt: "2026-12-07T10:00:00.000Z",
    isPopulated:
      matrixHotCount + matrixWarmCount + matrixColdCount + completedDealsCount >
      0,
    percentages: ["10%", "20%", "30%", "40%", "50%", "60%", "80%", "100%"],
    stages: [],
    hotRow: { values: [0, 0, 0, 0, 0, 0, 0, 0] },
    possRow: { values: [0, 0, 0, 0, 0, 0, 0, 0] },
    matrixPercentages: [
      "0%",
      "5%",
      "10%",
      "20%",
      "30%",
      "40%",
      "50%",
      "60%",
      "80%",
    ],
    matrixPercentValues: [0, 5, 10, 20, 30, 40, 50, 60, 80],
    matrixHotRow: { values: hotValues },
    matrixWarmRow: { values: warmValues },
    matrixColdRow: { values: coldValues },
    matrixPossRow: {
      values: warmValues.map((v, i) => v + (coldValues[i] || 0)),
    },
    matrixHotCount,
    matrixWarmCount,
    matrixColdCount,
    matrixPossCount: matrixWarmCount + matrixColdCount,
    completedDealsCount,
    matrixTotalLeads: matrixHotCount + matrixWarmCount + matrixColdCount,
    totalActiveLeads: 5,
    progressedLeadsCount: matrixHotCount + matrixWarmCount + matrixColdCount,
    bantQualifiedCount: 1,
    hotCount: matrixHotCount,
    possCount: matrixWarmCount + matrixColdCount,
    activeLeadOptions: [],
    prospects: [],
    pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
  };
}

test("No Fake Fallback: Empty/default render displays real 0 counts and zero fake names", () => {
  assert.deepEqual(
    [...QUALIFICATION_PERCENTAGES],
    [0, 5, 10, 20, 30, 40, 50, 60, 80],
  );

  const html = renderToStaticMarkup(
    React.createElement(LeadQualificationMatrix, { overview: null }),
  );
  assert.ok(
    !html.includes("Prakash Tiwari"),
    "Must never include fake employee names",
  );
  assert.ok(
    !html.includes("Rakesh Nair"),
    "Must never include fake agent names",
  );
  assert.ok(!html.includes(">50<"), "Must never include static mock total 50");
  assert.ok(!html.includes(">36<"), "Must never include static mock total 36");
  assert.ok(html.includes("Total Hot Leads"));
  assert.ok(html.includes("Total Warm Leads"));
  assert.ok(html.includes("Total Cold Leads"));
  assert.ok(html.includes("Total Completed Deals"));

  const zeroOverview = buildOverviewFixture(
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    0,
  );
  const counts = extractCountsFromOverview(zeroOverview);
  assert.equal(counts.totalHot, 0);
  assert.equal(counts.totalWarm, 0);
  assert.equal(counts.totalCold, 0);
  assert.equal(counts.totalCompletedDeals, 0);
  for (const pct of QUALIFICATION_PERCENTAGES) {
    assert.equal(counts.byCell.HOT[pct], 0);
    assert.equal(counts.byCell.WARM[pct], 0);
    assert.equal(counts.byCell.COLD[pct], 0);
  }
});

test("Live Overview Counts: Extracts exact 9-column Hot/Warm/Cold rows & separate Completed Deals", () => {
  const tlOverview = buildOverviewFixture(
    [0, 0, 0, 0, 0, 2, 0, 1, 1], // Hot: 40%->2, 60%->1, 80%->1 (total 4)
    [0, 0, 0, 1, 2, 0, 1, 0, 0], // Warm: 20%->1, 30%->2, 50%->1 (total 4)
    [3, 1, 2, 0, 0, 0, 0, 0, 0], // Cold: 0%->3, 5%->1, 10%->2 (total 6)
    2, // Completed Deals (100%) separate
  );
  const html = renderToStaticMarkup(
    React.createElement(LeadQualificationMatrix, { overview: tlOverview }),
  );

  assert.ok(html.includes('data-testid="qualification-matrix-grid"'));
  assert.ok(html.includes('data-testid="qualification-matrix-mobile"'));
  assert.ok(html.includes('data-testid="matrix-row-hot"'));
  assert.ok(html.includes('data-testid="matrix-row-warm"'));
  assert.ok(html.includes('data-testid="matrix-row-cold"'));
  assert.ok(html.includes('data-testid="matrix-summary-hot"'));
  assert.ok(html.includes('data-testid="matrix-summary-warm"'));
  assert.ok(html.includes('data-testid="matrix-summary-cold"'));
  assert.ok(html.includes('data-testid="matrix-summary-completed"'));

  for (const pct of QUALIFICATION_PERCENTAGES) {
    assert.ok(html.includes(`data-testid="matrix-col-header-${pct}"`));
    assert.ok(html.includes(`data-testid="matrix-cell-hot-${pct}"`));
    assert.ok(html.includes(`data-testid="matrix-cell-warm-${pct}"`));
    assert.ok(html.includes(`data-testid="matrix-cell-cold-${pct}"`));
    assert.ok(html.includes(`data-testid="matrix-mobile-cell-hot-${pct}"`));
    assert.ok(html.includes(`data-testid="matrix-mobile-cell-warm-${pct}"`));
    assert.ok(html.includes(`data-testid="matrix-mobile-cell-cold-${pct}"`));
  }

  const extracted = extractCountsFromOverview(tlOverview);
  assert.equal(extracted.totalHot, 4);
  assert.equal(extracted.totalWarm, 4);
  assert.equal(extracted.totalCold, 6);
  assert.equal(extracted.totalCompletedDeals, 2);
  assert.equal(extracted.byCell.HOT[40], 2);
  assert.equal(extracted.byCell.HOT[80], 1);
  assert.equal(extracted.byCell.WARM[50], 1);
  assert.equal(extracted.byCell.COLD[0], 3);
  assert.equal(extracted.byCell.COLD[5], 1);
});

test("Error & Loading States: Renders explicit status banners without fake numbers", () => {
  const errHtml = renderToStaticMarkup(
    React.createElement(LeadQualificationMatrix, {
      overview: null,
      error: "Database temporarily unreachable",
      onRetry: () => undefined,
    }),
  );
  assert.ok(errHtml.includes('data-testid="qualification-matrix-error"'));
  assert.ok(errHtml.includes("Database temporarily unreachable"));

  const loadingHtml = renderToStaticMarkup(
    React.createElement(LeadQualificationMatrix, {
      overview: null,
      isLoading: true,
    }),
  );
  assert.ok(loadingHtml.includes('data-testid="qualification-matrix-loading"'));
});

test("Selected Cell, Category Totals & Real Reporting Hierarchy: Renders scoped leads cleanly", () => {
  const mappedHot80 = mapOverviewProspectToMatrixLead({
    enquiryId: "6b1644880000000000000001",
    customerName: "Munna Sharma",
    mobile: "+91 9811100001",
    projectName: "Neuways Residency",
    requirement: "3 BHK",
    currentStage: "FOLLOW_UP",
    currentStageLabel: "Follow-up",
    assignedAgentName: "santosh kumar",
    assignedAgentRole: "TEAM_LEADER",
    teamLeaderName: "santosh kumar",
    reportingManagerName: "Muskan Verma",
    reportingHierarchy: {
      assignedUserRole: "TEAM_LEADER",
      salesAgent: null,
      teamLeader: { id: "tl1", name: "santosh kumar", role: "TEAM_LEADER" },
      manager: { id: "m1", name: "Muskan Verma", role: "MANAGER" },
    },
    currentInteractionOutcomeLabel: "Negotiation",
    journeyProgress: 80,
    journeyProgressLabel: "80%",
    journeyProgressStage: "Negotiation",
    matrixPercentage: 80,
    matrixPercentageLabel: "80%",
    qualificationCategory: "HOT",
    priority: "HOT",
    isBantQualified: false,
  });

  const mappedWarm20 = mapOverviewProspectToMatrixLead({
    enquiryId: "6b1644880000000000000002",
    customerName: "Mohan Das",
    mobile: "+91 9811100002",
    projectName: "Skyline Towers",
    requirement: "2 BHK",
    currentStage: "FOLLOW_UP",
    currentStageLabel: "Follow-up",
    assignedAgentName: "vijay",
    assignedAgentRole: "SALES",
    teamLeaderName: "santosh kumar",
    reportingManagerName: "Muskan Verma",
    reportingHierarchy: {
      assignedUserRole: "SALES",
      salesAgent: { id: "s1", name: "vijay", role: "SALES" },
      teamLeader: { id: "tl1", name: "santosh kumar", role: "TEAM_LEADER" },
      manager: { id: "m1", name: "Muskan Verma", role: "MANAGER" },
    },
    currentInteractionOutcomeLabel: "Details Shared",
    journeyProgress: 20,
    journeyProgressLabel: "20%",
    journeyProgressStage: "Details Shared",
    matrixPercentage: 20,
    matrixPercentageLabel: "20%",
    qualificationCategory: "WARM",
    priority: "POSSIBLE",
    isBantQualified: false,
  });

  const mappedCold0 = mapOverviewProspectToMatrixLead({
    enquiryId: "6b1644880000000000000003",
    customerName: "Kiran Verma",
    mobile: "+91 9811100003",
    projectName: "Emerald Greens",
    requirement: "Plot",
    currentStage: "FOLLOW_UP",
    currentStageLabel: "Follow-up",
    assignedAgentName: "vijay",
    assignedAgentRole: "SALES",
    currentInteractionOutcomeLabel: "No Answer",
    journeyProgress: 0,
    journeyProgressLabel: "0%",
    journeyProgressStage: "No Answer",
    matrixPercentage: 0,
    matrixPercentageLabel: "0%",
    qualificationCategory: "COLD",
    priority: "POSSIBLE",
    isBantQualified: false,
  });

  const mappedCompleted = mapOverviewProspectToMatrixLead({
    enquiryId: "6b1644880000000000000004",
    customerName: "Suresh Nair",
    mobile: "+91 9811100004",
    projectName: "Royal Oak",
    requirement: "4 BHK",
    currentStage: "DEAL_DONE",
    currentStageLabel: "04. Deal Done",
    assignedAgentName: "vijay",
    assignedAgentRole: "SALES",
    currentInteractionOutcomeLabel: "Deal Done",
    journeyProgress: 100,
    journeyProgressLabel: "100%",
    journeyProgressStage: "Deal Done",
    matrixPercentage: 100,
    matrixPercentageLabel: "100%",
    qualificationCategory: "COMPLETED",
    priority: "HOT",
    isBantQualified: false,
  });

  const scopedLeads: QualificationMatrixLeadItem[] = [
    mappedHot80,
    mappedWarm20,
    mappedCold0,
    mappedCompleted,
  ];
  const counts = getQualificationMatrixCounts(scopedLeads);
  assert.equal(counts.totalHot, 1);
  assert.equal(counts.totalWarm, 1);
  assert.equal(counts.totalCold, 1);
  assert.equal(counts.totalCompletedDeals, 1);
  assert.equal(counts.byCell.COLD[0], 1);
  assert.equal(
    filterQualificationMatrixLeads(scopedLeads, "HOT", 80).length,
    1,
  );
  assert.equal(
    filterQualificationMatrixLeads(scopedLeads, "COLD", 0).length,
    1,
  );
  assert.equal(
    filterQualificationMatrixLeads(scopedLeads, "COMPLETED").length,
    1,
  );

  const hot80Html = renderToStaticMarkup(
    React.createElement(LeadQualificationMatrix, {
      leads: scopedLeads,
      defaultSelectedCell: { category: "HOT", percentage: 80 },
    }),
  );
  assert.ok(
    hot80Html.includes('data-testid="matrix-cell-hot-80" data-selected="true"'),
  );
  assert.ok(
    hot80Html.includes('data-testid="qualification-matrix-filtered-panel"'),
  );
  assert.ok(hot80Html.includes("Munna Sharma"));
  assert.ok(hot80Html.includes("TL: santosh kumar · Manager: Muskan Verma"));
  assert.ok(hot80Html.includes('data-testid="lead-mobile-contact-trigger"'));
  assert.ok(
    !hot80Html.includes("Mohan Das"),
    "Other cell lead must not leak into HOT 80% panel",
  );

  const cold0Html = renderToStaticMarkup(
    React.createElement(LeadQualificationMatrix, {
      leads: scopedLeads,
      defaultSelectedCell: { category: "COLD", percentage: 0 },
    }),
  );
  assert.ok(
    cold0Html.includes('data-testid="matrix-cell-cold-0" data-selected="true"'),
  );
  assert.ok(cold0Html.includes("Kiran Verma"));
  assert.ok(!cold0Html.includes("Munna Sharma"));

  const completedHtml = renderToStaticMarkup(
    React.createElement(LeadQualificationMatrix, {
      leads: scopedLeads,
      defaultSelectedCell: { category: "COMPLETED" },
    }),
  );
  assert.ok(
    completedHtml.includes(
      'data-testid="matrix-summary-completed" data-selected="true"',
    ),
  );
  assert.ok(completedHtml.includes("Suresh Nair"));
  assert.ok(!completedHtml.includes("Munna Sharma"));
});

test("Dashboard Integration & No Charts: LeadQualificationMatrix mounted across Admin, Manager/TL & Sales", () => {
  const componentSrc = readClientFile(
    "src/features/sales-dashboard/components/LeadQualificationMatrix.tsx",
  );
  assert.ok(
    !componentSrc.includes("Recharts") && !componentSrc.includes("<canvas"),
    "Contains zero charts",
  );
  assert.ok(
    !componentSrc.includes("mockQualificationMatrix"),
    "Never imports mockQualificationMatrix",
  );

  for (const dashboardFile of [
    "src/features/sales-dashboard/SalesDashboardPage.tsx",
    "src/features/manager/ManagerDashboardPage.tsx",
    "src/features/admin/AdminDashboardPage.tsx",
  ]) {
    const src = readClientFile(dashboardFile);
    assert.ok(
      src.includes("<LeadQualificationMatrix"),
      `${dashboardFile} mounts LeadQualificationMatrix`,
    );
    assert.ok(
      src.includes("useLeadQualificationOverview"),
      `${dashboardFile} loads live overview via hook`,
    );
  }

  const dealDoneState = deriveStageWiseOutcomeState({
    currentStage: "DEAL_DONE",
    journeyProgress: 100,
    journeyMilestones: [],
  });
  assert.equal(dealDoneState.isDealDoneCompleted, true);
  assert.equal(dealDoneState.completedRecordsMap.has("DEAL_DONE"), true);
  assert.equal(
    dealDoneState.completedRecordsMap.has("SITE_VISIT_PLANNED"),
    false,
  );

  const managerDashSrc = readClientFile(
    "src/features/manager/ManagerDashboardPage.tsx",
  );
  assert.ok(
    managerDashSrc.includes("subscribeToFollowUpSyncEvents"),
    "ManagerDashboardPage subscribes to follow-up window/storage/focus sync events",
  );
  assert.ok(
    managerDashSrc.includes("onParentRefresh={handleRefreshAll}"),
    "ManagerDashboardPage passes handleRefreshAll to WorkloadRecordsDrilldown",
  );
});
