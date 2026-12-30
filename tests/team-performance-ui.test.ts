/**
 * Neuways CRM - Team Performance & Employee Attribution UI Test Suite
 *
 * Verifies:
 *  1. Sidebar & Breadcrumb navigation registered for ADMIN, MANAGER, TEAM_LEADER & SALES
 *  2. AppRoutes exposes protected lazy routes for Team Performance, Employee Details & My Performance
 *  3. Existing ManagerTeamPage & EmployeeManagementPage employee names link cleanly to Employee Details
 *  4. EmployeePerformanceDetailsPage renders Sections A -> B (Breakdown FIRST) -> C -> D -> E -> F -> G
 *  5. Manager/TL Personal Performance & Team Performance toggles are strictly separated
 *  6. TeamPerformancePage renders all 19 required columns, 8 period presets, filters & mobile cards
 *  7. Conversion formula denominator and out-of-hierarchy PII restriction badges exist in UI
 */

import assert from 'node:assert';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { EmployeeLeadDrilldownSection } from '../src/features/team-performance/components/EmployeeLeadDrilldownSection.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_SRC = path.join(__dirname, '../src');

const readSrc = (rel: string) => fs.readFileSync(path.join(CLIENT_SRC, rel), 'utf-8');

test('Navigation & Routing: Team Performance & My Performance routes + breadcrumbs wired for all 4 roles', () => {
  const sidebar = readSrc('components/layout/AppSidebar.tsx');
  const header = readSrc('components/layout/AppHeader.tsx');
  const routes = readSrc('routes/AppRoutes.tsx');

  for (const expectedPath of [
    '/admin/team-performance',
    '/manager/team-performance',
    '/team-leader/team-performance',
    '/sales/my-performance',
  ]) {
    assert.ok(sidebar.includes(expectedPath), `Sidebar missing path ${expectedPath}`);
  }

  assert.ok(header.includes('"team-performance": ["Team Performance"]'), 'Header missing Team Performance breadcrumb');
  assert.ok(header.includes('subSegments[0].toLowerCase() === "team-performance"'), 'Header missing dynamic Employee Details breadcrumb');

  // Verify Manager and Team Leader place Team Performance immediately below Overview
  const managerSection = sidebar.slice(sidebar.indexOf('const managerNavItems'), sidebar.indexOf('const teamLeaderNavItems'));
  const tlSection = sidebar.slice(sidebar.indexOf('const teamLeaderNavItems'), sidebar.indexOf('const navItems'));

  assert.ok(!managerSection.includes('"Sales Team"'), 'Manager sidebar removes legacy Sales Team');
  assert.ok(!tlSection.includes('"Sales Team"'), 'Team Leader sidebar removes legacy Sales Team');
  assert.ok(
    managerSection.indexOf('name: "Overview"') < managerSection.indexOf('name: "Team Performance"') &&
      managerSection.indexOf('name: "Team Performance"') < managerSection.indexOf('name: "Leads / Enquiries"'),
    'Manager sidebar places Team Performance immediately below Overview'
  );
  assert.ok(
    tlSection.indexOf('name: "Overview"') < tlSection.indexOf('name: "Team Performance"') &&
      tlSection.indexOf('name: "Team Performance"') < tlSection.indexOf('name: "Leads / Enquiries"'),
    'Team Leader sidebar places Team Performance immediately below Overview'
  );

  for (const routePath of [
    'admin/team-performance',
    'admin/team-performance/:employeeId',
    'manager/team-performance',
    'manager/team-performance/:employeeId',
    'team-leader/team-performance',
    'team-leader/team-performance/:employeeId',
    'sales/my-performance',
  ]) {
    assert.ok(routes.includes(routePath), `AppRoutes missing route ${routePath}`);
  }
});

test('Existing pages preserve behavior while linking to Team Performance details', () => {
  const managerDash = readSrc('features/manager/ManagerDashboardPage.tsx');
  const adminEmployees = readSrc('features/admin/EmployeeManagementPage.tsx');

  assert.ok(managerDash.includes('/manager/team-performance'), 'ManagerDashboardPage links to Team Performance');
  assert.ok(adminEmployees.includes('/admin/team-performance/'), 'EmployeeManagementPage links to Admin Team Performance details');
});

test('TeamPerformancePage renders 19 columns, 8 period filters, responsive mobile cards & conversion formula', () => {
  const page = readSrc('features/team-performance/TeamPerformancePage.tsx');
  const periodBar = readSrc('features/team-performance/components/PerformancePeriodBar.tsx');

  for (const preset of ['today', 'yesterday', 'week', 'last_week', 'month', 'last_month', 'custom', 'all']) {
    assert.ok(periodBar.includes(`value: '${preset}'`), `Period bar missing ${preset}`);
  }

  for (const colLabel of [
    'Employee Name',
    'Employee ID',
    'Reporting Manager',
    'Reporting TL',
    'Total Assigned',
    'Self-Created',
    'New Leads',
    'Follow-up Leads',
    'Updated Leads',
    'Pending Follow-ups',
    'Meeting Sched.',
    'Site Visit Sched.',
    'Negotiation',
    'Deal Done',
    'Deal Lost',
    'Conv. Rate',
    'Last Activity',
    'View Details',
  ]) {
    assert.ok(page.includes(colLabel), `TeamPerformancePage missing column ${colLabel}`);
  }

  assert.ok(page.includes('lg:hidden'), 'TeamPerformancePage includes mobile/tablet card view');
  assert.ok(page.includes("passthrough.set('listQuery'"), 'TeamPerformancePage preserves list filters in detail navigation');
  assert.ok(page.includes('window.setTimeout'), 'TeamPerformancePage debounces search queries');
});

test('EmployeePerformanceDetailsPage orders Sections A -> B (Breakdown first) -> C -> D -> E -> F -> G & Personal/Team views', () => {
  const stageSection = readSrc('features/team-performance/components/StageBreakdownSection.tsx');
  const detailsPage = readSrc('features/team-performance/EmployeePerformanceDetailsPage.tsx');
  const breakdown = readSrc('features/team-performance/components/AssignmentBreakdownSection.tsx');
  const drilldown = readSrc('features/team-performance/components/EmployeeLeadDrilldownSection.tsx');
  const summary = readSrc('features/team-performance/components/PerformanceSummarySection.tsx');

  // Section E: generic Follow-up removed, Connected / Discuss & Details Shared added in exact order
  assert.ok(!stageSection.includes("label: 'Follow-up'"), 'Section E removes generic Follow-up row');
  assert.ok(!stageSection.includes("metricType: 'STAGE_NOT_INTERESTED'"), 'Section E removes separate Not Interested current-stage row');
  assert.ok(stageSection.includes("bg-red-50 text-red-700 border-red-200"), 'Section E renders Rejected category badge in red');
  const expectedStageLabels = [
    'New Lead (Not Contacted)',
    'Connected / Discuss',
    'Details Shared',
    'Meeting Plan',
    'Meeting Done',
    'Site Visit Plan',
    'Site Visit Completed',
    'Negotiation',
    'Deal Done',
    'Deal Lost',
    'Other Outcomes',
  ];
  let prevIdx = -1;
  for (const label of expectedStageLabels) {
    const curIdx = stageSection.indexOf(`label: '${label}'`);
    assert.ok(curIdx > prevIdx, `Section E places '${label}' in required order`);
    prevIdx = curIdx;
  }

  // Section F: exact 10 per page pagination + range + numbered controls
  assert.ok(detailsPage.includes('limit: 10'), 'EmployeePerformanceDetailsPage requests limit=10');
  assert.ok(
    drilldown.includes('Showing ${startRecord}–${endRecord} of ${total} records'),
    'Section F renders exact record range display'
  );
  assert.ok(
    drilldown.includes('total > limit && totalPages > 1') && drilldown.includes('buildPageNumbers'),
    'Section F hides pagination when <=10 records and renders numbered pages otherwise'
  );

  const idxA = detailsPage.indexOf('SECTION A: Employee Information');
  const idxB = detailsPage.indexOf('SECTION B: Lead Assignment Breakdown');
  const idxC = detailsPage.indexOf('SECTION C: Lead Performance Summary');
  const idxD = detailsPage.indexOf('SECTION D: Follow-up & Activity Tracking');
  const idxE = detailsPage.indexOf('SECTION E: Stage-Wise Lead Breakdown');
  const idxF = detailsPage.indexOf('SECTION F: Detailed Lead List');
  const idxG = detailsPage.indexOf('SECTION G: Assignment & Activity History');

  assert.ok(
    idxA > 0 && idxA < idxB && idxB < idxC && idxC < idxD && idxD < idxE && idxE < idxF && idxF < idxG,
    'Sections strictly ordered A -> B (Assignment Breakdown first) -> C -> D -> E -> F -> G'
  );

  assert.ok(detailsPage.includes('Personal Performance'), 'Personal Performance toggle present');
  assert.ok(detailsPage.includes('Team Performance'), 'Team Performance toggle present');
  assert.ok(detailsPage.includes('backToTeamListPath'), 'Restores listQuery filters when navigating back to team list');
  assert.ok(detailsPage.includes('details.employee.id !== targetEmployeeId'), 'Prevents premature/redundant drilldown API calls before details resolve');
  assert.ok(breakdown.includes('Assigned By') && breakdown.includes('Lead Count') && breakdown.includes('Percentage'), 'Breakdown table headers present');
  assert.ok(summary.includes('Conversion Formula:'), 'Explicit conversion formula visible');
  assert.ok(drilldown.includes('Outside Current Reporting Hierarchy') || drilldown.includes('isAccessRestricted'), 'Out-of-hierarchy PII protection indicator rendered');
});

test('Section F Drill-Down: REJECTED badge renders red, active stages stay blue, CLOSED status stays slate, and stage options include progressed stages', () => {
  const drilldownSrc = readSrc('features/team-performance/components/EmployeeLeadDrilldownSection.tsx');
  const followUpSrc = readSrc('features/team-performance/components/FollowUpActivitySection.tsx');

  for (const stage of ['NEW_LEAD', 'NO_ANSWER', 'SWITCHED_OFF', 'CALL_BACK_REQUESTED', 'CONNECTED', 'DETAILS_SHARED', 'MEETING_PLAN', 'MEETING_DONE', 'SITE_VISIT_PLAN', 'SITE_VISIT_COMPLETED', 'NEGOTIATION', 'REJECTED', 'DNC']) {
    assert.ok(drilldownSrc.includes(`'${stage}'`), `Section F STAGE_OPTIONS missing ${stage}`);
  }
  assert.ok(!drilldownSrc.includes("'NOT_INTERESTED',"), 'Section F STAGE_OPTIONS merges NOT_INTERESTED into REJECTED');
  assert.ok(
    followUpSrc.includes("note: 'Current outstanding'"),
    'FollowUpActivitySection clarifies Meeting Scheduled and Site Visit Planned are current outstanding counts'
  );

  const mkRow = (id: string, currentStage: string, leadStatus: string) => ({
    leadId: id,
    customerName: `Customer ${currentStage}`,
    mobile: '9800000001',
    projectName: 'Skyline',
    leadSource: 'Direct',
    createdById: 'u1',
    createdByName: 'Manager A',
    assignedById: 'u1',
    assignedByName: 'Manager A',
    assignedByRole: 'MANAGER',
    assignmentSource: 'MANAGER',
    assignedToId: 'u2',
    assignedToName: 'Sales A',
    assignmentDate: '2026-12-28T06:00:00.000Z',
    currentStage,
    leadStatus,
    lastFollowUpAt: '2026-12-28T06:00:00.000Z',
    lastFollowUpOutcome: currentStage === 'REJECTED' ? 'NOT_INTERESTED' : 'MEETING_SCHEDULED',
    lastUpdatedByName: 'Sales A',
    nextFollowUpDate: null,
    nextFollowUpTime: null,
    latestRemark: null,
    canViewWorkflow: true,
    isAccessRestricted: false,
  });

  const html = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(EmployeeLeadDrilldownSection, {
        activeLabel: 'Meeting Scheduled',
        metricType: 'OUTCOME_MEETING_SCHEDULED',
        leads: [
          mkRow('64a000000000000000000001', 'REJECTED', 'CLOSED'),
          mkRow('64a000000000000000000002', 'MEETING_PLAN', 'ACTIVE'),
        ],
        total: 2,
        page: 1,
        limit: 10,
        totalPages: 1,
        search: '',
        stageFilter: 'ALL',
        isLoading: false,
        error: null,
        rolePrefix: 'admin',
        onSearchChange: () => {},
        onStageFilterChange: () => {},
        onPageChange: () => {},
        onClearDrilldown: () => {},
        onRetry: () => {},
      })
    )
  );

  // REJECTED badge must render RED in BOTH desktop table and mobile cards (2 occurrences)
  const redMatches = html.match(/bg-red-50 text-red-700 border-red-200[^>]*>Rejected</g) || [];
  assert.strictEqual(redMatches.length, 2, 'REJECTED Current Stage badge must render red on both desktop and mobile');
  assert.ok(!/bg-blue-50[^>]*>Rejected</.test(html), 'REJECTED Current Stage badge must never render blue');

  // Other active stages remain blue with user-friendly labels
  const blueMeetingMatches = html.match(/bg-blue-50 text-brand-primary border-blue-200[^>]*>Meeting Scheduled</g) || [];
  assert.strictEqual(blueMeetingMatches.length, 2, 'MEETING_PLAN badge retains blue styling with friendly label on both desktop and mobile');

  // Separate CLOSED status badge remains slate
  assert.ok(/bg-slate-100 text-slate-700 border-slate-200[^>]*>CLOSED</.test(html), 'CLOSED status badge remains slate');
});

test('Marketing Manager detail pages render REJECTED red badges, sync listeners, stale-response guards & historical note', () => {
  const stagePage = readSrc('features/marketing-manager/MarketingManagerStageDetailsPage.tsx');
  const dashLeadsPage = readSrc('features/marketing-manager/MarketingManagerDashboardLeadsPage.tsx');
  const workloadPage = readSrc('features/marketing-manager/MarketingManagerWorkloadPage.tsx');

  for (const [name, src] of [
    ['MarketingManagerStageDetailsPage', stagePage],
    ['MarketingManagerDashboardLeadsPage', dashLeadsPage],
    ['MarketingManagerWorkloadPage', workloadPage],
  ] as const) {
    assert.ok(src.includes('bg-red-50 text-red-700 border border-red-200'), `${name} renders REJECTED stage badge in red`);
    assert.ok(src.includes('subscribeToFollowUpSyncEvents'), `${name} listens for follow-up sync events`);
  }

  assert.ok(stagePage.includes('reqIdRef'), 'MarketingManagerStageDetailsPage guards against stale responses');
  assert.ok(dashLeadsPage.includes('reqIdRef'), 'MarketingManagerDashboardLeadsPage guards against stale responses');
  assert.ok(
    stagePage.includes('Historical interaction logs recorded in the selected period'),
    'MarketingManagerStageDetailsPage clarifies historical outcome drill-down vs live current stage'
  );

  const matrixPage = readSrc('features/marketing-manager/MarketingManagerTeamPerformancePage.tsx');
  assert.ok(matrixPage.includes('Live Current Operational Stages (Now)'), 'MM matrix renders Live Current Operational Stages section');
  assert.ok(matrixPage.includes('MM_CURRENT_STAGE_COLUMNS'), 'MM matrix uses live current stage columns');
  assert.ok(matrixPage.includes('Historical Activity Logs (Selected Period)'), 'MM matrix clearly distinguishes historical activity columns');
  assert.ok(matrixPage.includes('CURRENT_REJECTED'), 'MM matrix styles/tracks Rejected separately in live stages');
  assert.ok(!matrixPage.includes('CURRENT_NOT_INTERESTED'), 'MM matrix does not render a separate Not Interested current stage counter');
});
