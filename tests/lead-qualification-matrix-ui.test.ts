/**
 * Neuways CRM - Lead Qualification Matrix Real-Data UI Tests
 *
 * Verifies:
 * 1. Exact 8 horizontal percentage column headers (10%, 20%, 30%, 40%, 50%, 60%, 80%, 100%).
 * 2. Zero fake/static fallback data: empty/default render shows genuine 0 counts across every cell
 *    and never includes hardcoded employee names or inflated mock totals.
 * 3. Real API overview payload (matrixHotRow / matrixPossRow) drives all cell counts and totals cleanly.
 * 4. Explicit loading and error states render clearly without masking failures with fake numbers.
 * 5. Clicking/selecting a cell highlights it cleanly, displays real matching leads & reporting hierarchy,
 *    and wires LeadMobileContactActions.
 * 6. All dashboards mount LeadQualificationMatrix with live role-scoped qualificationOverview props.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  extractCountsFromOverview,
  filterQualificationMatrixLeads,
  getQualificationMatrixCounts,
  mapOverviewProspectToMatrixLead,
  QUALIFICATION_PERCENTAGES,
  type QualificationMatrixLeadItem,
} from '../src/features/sales-dashboard/utils/qualificationMatrix.js';
import { LeadQualificationMatrix } from '../src/features/sales-dashboard/components/LeadQualificationMatrix.js';
import type { LeadQualificationOverviewData } from '../src/types/enquiry.types.js';

const CLIENT_ROOT = path.resolve(import.meta.dirname, '..');

function readClientFile(relativePath: string): string {
  return fs.readFileSync(path.join(CLIENT_ROOT, relativePath), 'utf8');
}

function buildOverviewFixture(hotValues: number[], possValues: number[]): LeadQualificationOverviewData {
  const matrixHotCount = hotValues.reduce((s, n) => s + n, 0);
  const matrixPossCount = possValues.reduce((s, n) => s + n, 0);
  return {
    businessTimezone: 'Asia/Kolkata',
    evaluatedAt: '2026-12-07T10:00:00.000Z',
    isPopulated: matrixHotCount + matrixPossCount > 0,
    percentages: ['10%', '20%', '30%', '40%', '60%', '100%'],
    stages: [],
    hotRow: { values: [hotValues[0], hotValues[1], hotValues[2], hotValues[3], hotValues[5], hotValues[7]] },
    possRow: { values: [possValues[0], possValues[1], possValues[2], possValues[3], possValues[5], possValues[7]] },
    matrixPercentages: ['10%', '20%', '30%', '40%', '50%', '60%', '80%', '100%'],
    matrixPercentValues: [10, 20, 30, 40, 50, 60, 80, 100],
    matrixHotRow: { values: hotValues },
    matrixPossRow: { values: possValues },
    matrixHotCount,
    matrixPossCount,
    matrixTotalLeads: matrixHotCount + matrixPossCount,
    totalActiveLeads: 3,
    progressedLeadsCount: 1,
    bantQualifiedCount: 1,
    hotCount: 0,
    possCount: 1,
    activeLeadOptions: [],
    prospects: [],
    pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
  };
}

test('No Fake Fallback: Empty/default render displays real 0 counts and zero fake names', () => {
  assert.deepEqual([...QUALIFICATION_PERCENTAGES], [10, 20, 30, 40, 50, 60, 80, 100]);

  const html = renderToStaticMarkup(React.createElement(LeadQualificationMatrix, { overview: null }));
  assert.ok(!html.includes('Prakash Tiwari'), 'Must never include fake employee names');
  assert.ok(!html.includes('Rakesh Nair'), 'Must never include fake agent names');
  assert.ok(!html.includes('>50<'), 'Must never include static mock total 50');
  assert.ok(!html.includes('>36<'), 'Must never include static mock total 36');
  assert.ok(html.includes('Total Hot Leads'));
  assert.ok(html.includes('Total Poss Leads'));

  const zeroOverview = buildOverviewFixture([0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0]);
  const counts = extractCountsFromOverview(zeroOverview);
  assert.equal(counts.totalHot, 0);
  assert.equal(counts.totalPoss, 0);
  for (const pct of QUALIFICATION_PERCENTAGES) {
    assert.equal(counts.byCell.HOT[pct], 0);
    assert.equal(counts.byCell.POSS[pct], 0);
  }
});

test('Live Overview Counts: Extracts exact 8-column matrixHotRow and matrixPossRow totals', () => {
  const tlOverview = buildOverviewFixture([0, 0, 0, 0, 0, 0, 0, 1], [0, 1, 0, 0, 0, 0, 0, 0]);
  const html = renderToStaticMarkup(
    React.createElement(LeadQualificationMatrix, { overview: tlOverview })
  );

  assert.ok(html.includes('data-testid="qualification-matrix-grid"'));
  assert.ok(html.includes('data-testid="qualification-matrix-mobile"'));
  assert.ok(html.includes('data-testid="matrix-row-hot"'));
  assert.ok(html.includes('data-testid="matrix-row-poss"'));

  for (const pct of QUALIFICATION_PERCENTAGES) {
    assert.ok(html.includes(`data-testid="matrix-col-header-${pct}"`));
    assert.ok(html.includes(`data-testid="matrix-cell-hot-${pct}"`));
    assert.ok(html.includes(`data-testid="matrix-cell-poss-${pct}"`));
    assert.ok(html.includes(`data-testid="matrix-mobile-cell-hot-${pct}"`));
    assert.ok(html.includes(`data-testid="matrix-mobile-cell-poss-${pct}"`));
  }

  const extracted = extractCountsFromOverview(tlOverview);
  assert.equal(extracted.totalHot, 1);
  assert.equal(extracted.totalPoss, 1);
  assert.equal(extracted.byCell.HOT[100], 1);
  assert.equal(extracted.byCell.POSS[20], 1);
  assert.equal(extracted.byCell.HOT[10], 0);
});

test('Error & Loading States: Renders explicit status banners without fake numbers', () => {
  const errHtml = renderToStaticMarkup(
    React.createElement(LeadQualificationMatrix, {
      overview: null,
      error: 'Database temporarily unreachable',
      onRetry: () => undefined,
    })
  );
  assert.ok(errHtml.includes('data-testid="qualification-matrix-error"'));
  assert.ok(errHtml.includes('Database temporarily unreachable'));

  const loadingHtml = renderToStaticMarkup(
    React.createElement(LeadQualificationMatrix, {
      overview: null,
      isLoading: true,
    })
  );
  assert.ok(loadingHtml.includes('data-testid="qualification-matrix-loading"'));
});

test('Selected Cell & Real Reporting Hierarchy: Renders scoped lead items cleanly', () => {
  const mappedHot = mapOverviewProspectToMatrixLead({
    enquiryId: '6b1644880000000000000001',
    customerName: 'Munna Sharma',
    mobile: '+91 9811100001',
    projectName: 'Neuways Residency',
    requirement: '3 BHK',
    currentStage: 'FOLLOW_UP',
    currentStageLabel: '01. Follow-up',
    assignedAgentName: 'santosh kumar',
    assignedAgentRole: 'TEAM_LEADER',
    teamLeaderName: 'santosh kumar',
    reportingManagerName: 'Muskan Verma',
    reportingHierarchy: {
      assignedUserRole: 'TEAM_LEADER',
      salesAgent: null,
      teamLeader: { id: 'tl1', name: 'santosh kumar', role: 'TEAM_LEADER' },
      manager: { id: 'm1', name: 'Muskan Verma', role: 'MANAGER' },
    },
    currentInteractionOutcomeLabel: 'Connected',
    journeyProgress: 0,
    journeyProgressLabel: '10%',
    journeyProgressStage: '',
    matrixPercentage: 100,
    matrixPercentageLabel: '100%',
    priority: 'HOT',
    isBantQualified: true,
    calculatedScore: 100,
  });

  const mappedPoss = mapOverviewProspectToMatrixLead({
    enquiryId: '6b1644880000000000000002',
    customerName: 'Mohan Das',
    mobile: '+91 9811100002',
    projectName: 'Skyline Towers',
    requirement: '2 BHK',
    currentStage: 'FOLLOW_UP',
    currentStageLabel: '01. Follow-up',
    assignedAgentName: 'vijay',
    assignedAgentRole: 'SALES',
    teamLeaderName: 'santosh kumar',
    reportingManagerName: 'Muskan Verma',
    reportingHierarchy: {
      assignedUserRole: 'SALES',
      salesAgent: { id: 's1', name: 'vijay', role: 'SALES' },
      teamLeader: { id: 'tl1', name: 'santosh kumar', role: 'TEAM_LEADER' },
      manager: { id: 'm1', name: 'Muskan Verma', role: 'MANAGER' },
    },
    currentInteractionOutcomeLabel: 'Details Shared',
    journeyProgress: 20,
    journeyProgressLabel: '20%',
    journeyProgressStage: '02. Details Shared',
    matrixPercentage: 20,
    matrixPercentageLabel: '20%',
    priority: 'POSSIBLE',
    isBantQualified: false,
  });

  const scopedLeads: QualificationMatrixLeadItem[] = [mappedHot, mappedPoss];
  const counts = getQualificationMatrixCounts(scopedLeads);
  assert.equal(counts.totalHot, 1);
  assert.equal(counts.totalPoss, 1);
  assert.equal(filterQualificationMatrixLeads(scopedLeads, 'HOT', 100).length, 1);

  const hot100Html = renderToStaticMarkup(
    React.createElement(LeadQualificationMatrix, {
      leads: scopedLeads,
      defaultSelectedCell: { category: 'HOT', percentage: 100 },
    })
  );
  assert.ok(hot100Html.includes('data-testid="matrix-cell-hot-100" data-selected="true"'));
  assert.ok(hot100Html.includes('data-testid="qualification-matrix-filtered-panel"'));
  assert.ok(hot100Html.includes('Munna Sharma'));
  assert.ok(hot100Html.includes('TL: santosh kumar · Manager: Muskan Verma'));
  assert.ok(hot100Html.includes('data-testid="lead-mobile-contact-trigger"'));
  assert.ok(!hot100Html.includes('Mohan Das'), 'Other cell lead must not leak into HOT 100% panel');

  const poss20Html = renderToStaticMarkup(
    React.createElement(LeadQualificationMatrix, {
      leads: scopedLeads,
      defaultSelectedCell: { category: 'POSS', percentage: 20 },
    })
  );
  assert.ok(poss20Html.includes('data-testid="matrix-cell-poss-20" data-selected="true"'));
  assert.ok(poss20Html.includes('Mohan Das'));
  assert.ok(poss20Html.includes('Sales: vijay · TL: santosh kumar · Manager: Muskan Verma'));
  assert.ok(poss20Html.includes('from-blue-600 via-indigo-600 to-purple-600'));
});

test('Dashboard Integration & No Charts: Top LeadQualificationMatrix mounted and bottom LeadQualificationTable removed', () => {
  const componentSrc = readClientFile('src/features/sales-dashboard/components/LeadQualificationMatrix.tsx');
  assert.ok(!componentSrc.includes('Recharts') && !componentSrc.includes('<canvas'), 'Contains zero charts');
  assert.ok(!componentSrc.includes('mockQualificationMatrix'), 'Never imports mockQualificationMatrix');

  for (const dashboardFile of [
    'src/features/sales-dashboard/SalesDashboardPage.tsx',
    'src/features/manager/ManagerDashboardPage.tsx',
    'src/features/admin/AdminDashboardPage.tsx',
  ]) {
    const src = readClientFile(dashboardFile);
    assert.ok(
      src.includes('<LeadQualificationMatrix'),
      `${dashboardFile} mounts top LeadQualificationMatrix`
    );
    assert.ok(
      src.includes('overview={qualificationOverview}'),
      `${dashboardFile} passes live qualificationOverview into LeadQualificationMatrix`
    );
    assert.ok(
      !src.includes('<LeadQualificationTable'),
      `${dashboardFile} must not render removed bottom LeadQualificationTable section`
    );
  }
});
