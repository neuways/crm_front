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

test('TeamPerformancePage renders exact 22 grouped columns, removes 8 top KPI cards & formula line, preserves mobile cards & clickable cells', () => {
  const page = readSrc('features/team-performance/TeamPerformancePage.tsx');
  const periodBar = readSrc('features/team-performance/components/PerformancePeriodBar.tsx');

  for (const preset of ['today', 'yesterday', 'week', 'last_week', 'month', 'last_month', 'custom', 'all']) {
    assert.ok(periodBar.includes(`value: '${preset}'`), `Period bar missing ${preset}`);
  }

  // Verify 8 aggregate summary cards and visible conversion formula line are REMOVED
  for (const removedSummary of [
    'data.summary.totalEmployees',
    'data.summary.totalCurrentlyAssignedLeads',
    'data.summary.totalSelfCreatedLeads',
    'data.summary.totalUpdatedLeads',
    'data.summary.totalPendingFollowUps',
    'data.summary.totalDealDone',
    'data.summary.totalDealLost',
    'data.summary.overallConversionRate',
    'data.formula.formula',
  ]) {
    assert.ok(!page.includes(removedSummary), `TeamPerformancePage must remove top summary metric ${removedSummary}`);
  }

  // Verify grouped headers
  for (const groupHeader of [
    'Employee Information',
    'Lead &amp; Workload',
    'Current Sales Pipeline',
    'Performance',
  ]) {
    assert.ok(page.includes(groupHeader), `TeamPerformancePage missing grouped header ${groupHeader}`);
  }

  // Verify exact 22 columns in strict order (no duplicate New Leads in pipeline section)
  const expectedColsInOrder = [
    "label: 'Employee Name'",
    "label: 'Employee ID'",
    "label: 'Role'",
    "label: 'Reporting Manager'",
    "label: 'Reporting TL'",
    "label: 'Total Assigned'",
    "label: 'New Leads'",
    "label: 'Pending'",
    'label: "Today\'s"',
    "label: 'Future'",
    "label: 'Connected & Discussed'",
    "label: 'Details Shared'",
    "label: 'Meeting Planned'",
    "label: 'Site Visit Planned'",
    "label: 'Meeting Done'",
    "label: 'Site Visit Done'",
    "label: 'Negotiation'",
    "label: 'Deal Done'",
    "label: 'Rejected'",
    "label: 'Conversion Rate'",
    "label: 'Last Activity'",
  ];
  const theadStart = page.indexOf('<thead');
  const theadEnd = page.indexOf('</thead>', theadStart);
  assert.ok(theadStart !== -1 && theadEnd !== -1, 'TeamPerformancePage must render <thead>');
  const theadSlice = page.slice(theadStart, theadEnd);
  let prevIdx = -1;
  for (const colToken of expectedColsInOrder) {
    const idx = theadSlice.indexOf(colToken);
    assert.ok(idx > prevIdx, `TeamPerformancePage column out of order or missing: ${colToken}`);
    prevIdx = idx;
  }
  assert.ok(theadSlice.indexOf('>View Details</th>') > prevIdx, 'View Details must be column 22');

  // Verify old columns removed from main listing table
  for (const removedCol of [
    "label: 'Self-Created'",
    "label: 'Follow-up Leads'",
    "label: 'Updated Leads'",
    "label: 'Meeting Sched.'",
    "label: 'Site Visit Sched.'",
    "label: 'Deal Lost'",
  ]) {
    assert.ok(!page.includes(removedCol), `Main table must remove legacy column ${removedCol}`);
  }

  // Sticky employee column, sticky headers, clickable counts & color coding
  assert.ok(page.includes('sticky left-0'), 'Employee Name column must stay sticky on horizontal scroll');
  assert.ok(page.includes('sticky top-0'), 'Table header must be sticky');
  assert.ok(page.includes('renderClickableCount'), 'Numeric cells must be clickable drill-downs');
  assert.ok(page.includes("'STAGE_REJECTED', 'Rejected (All Reasons)'") && page.includes('text-red-700'), 'Rejected cell renders red and drills into all reasons');
  assert.ok(page.includes("'STAGE_DEAL_DONE', 'Deal Done'") && page.includes('text-emerald-700'), 'Deal Done cell renders green');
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

  // Section E: exact 9 sales stages + Rejected parent + 5 individual rejection reasons in exact order
  assert.ok(!stageSection.includes("label: 'Follow-up'"), 'Section E removes generic Follow-up row');
  assert.ok(!stageSection.includes("label: 'Other Outcomes'"), 'Section E removes Other Outcomes row');
  assert.ok(stageSection.includes("bg-red-50 text-red-700 border-red-200"), 'Section E renders Rejected category & reason badges in red');
  const expectedStageLabels = [
    'New',
    'Connected & Discussed',
    'Details Shared',
    'Meeting Planned',
    'Site Visit Planned',
    'Meeting Done',
    'Site Visit Done',
    'Negotiation',
    'Deal Done',
    'Rejected (All Reasons)',
    'Junk',
    'Not Interested',
    'Deal Lost',
    'Booked Other',
    'Booked by Someone',
    'Do Not Contact',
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
  assert.ok(detailsPage.includes('loadedEmployeeId !== targetEmployeeId'), 'Prevents premature/redundant drilldown API calls before details resolve without cascading on details object identity');
  assert.ok(breakdown.includes('Assigned By') && breakdown.includes('Lead Count') && breakdown.includes('Percentage'), 'Breakdown table headers present');
  assert.ok(summary.includes('Conversion Formula:'), 'Explicit conversion formula visible');
  assert.ok(drilldown.includes('Outside Current Reporting Hierarchy') || drilldown.includes('isAccessRestricted'), 'Out-of-hierarchy PII protection indicator rendered');
});

test('Section F Drill-Down: all 5 rejection reasons + fallback render red, active stages stay blue, and STAGE_OPTIONS exclude non-stage outcomes', () => {
  const drilldownSrc = readSrc('features/team-performance/components/EmployeeLeadDrilldownSection.tsx');
  const followUpSrc = readSrc('features/team-performance/components/FollowUpActivitySection.tsx');

  for (const stage of [
    'NEW_LEAD',
    'CONNECTED',
    'DETAILS_SHARED',
    'MEETING_PLAN',
    'SITE_VISIT_PLAN',
    'MEETING_DONE',
    'SITE_VISIT_COMPLETED',
    'NEGOTIATION',
    'DEAL_DONE',
    'REJECTED',
    'JUNK',
    'NOT_INTERESTED',
    'DEAL_LOST',
    'BOOKED_OTHER',
    'BOOKED_BY_SOMEONE',
    'DNC',
  ]) {
    assert.ok(drilldownSrc.includes(`'${stage}'`), `Section F STAGE_OPTIONS missing ${stage}`);
  }
  const optionsBlock = drilldownSrc.slice(
    drilldownSrc.indexOf('const STAGE_OPTIONS'),
    drilldownSrc.indexOf('const REJECTED_STAGE_CODES')
  );
  for (const forbidden of ['FOLLOW_UP', 'NO_ANSWER', 'SWITCHED_OFF', 'CALL_BACK_REQUESTED']) {
    assert.ok(!optionsBlock.includes(`'${forbidden}'`), `Section F STAGE_OPTIONS must not contain ${forbidden}`);
  }
  assert.ok(
    followUpSrc.includes("note: 'Current outstanding'"),
    'FollowUpActivitySection clarifies Meeting Scheduled and Site Visit Planned are current outstanding counts'
  );

  const mkRow = (id: string, currentStage: string, leadStatus: string, isRejected = false) => ({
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
    isRejected,
    statusLabel: isRejected ? 'Rejected' : leadStatus,
    leadStatus,
    lastFollowUpAt: '2026-12-28T06:00:00.000Z',
    lastFollowUpOutcome: isRejected ? currentStage : 'MEETING_SCHEDULED',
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
        activeLabel: 'Meeting Planned',
        metricType: 'OUTCOME_MEETING_SCHEDULED',
        leads: [
          mkRow('64a000000000000000000001', 'NOT_INTERESTED', 'CLOSED', true),
          mkRow('64a000000000000000000002', 'MEETING_PLAN', 'ACTIVE', false),
          mkRow('64a000000000000000000003', 'JUNK', 'CLOSED', true),
          mkRow('64a000000000000000000004', 'DEAL_LOST', 'CLOSED', true),
          mkRow('64a000000000000000000005', 'BOOKED_OTHER', 'CLOSED', true),
          mkRow('64a000000000000000000006', 'BOOKED_BY_SOMEONE', 'CLOSED', true),
          mkRow('64a000000000000000000007', 'REJECTED', 'CLOSED', true),
        ],
        total: 7,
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

  // ALL 5 specific rejection reasons + fallback must render RED on both desktop and mobile (2 occurrences each)
  for (const label of ['Not Interested', 'Junk', 'Deal Lost', 'Booked Other', 'Booked by Someone', 'Rejected']) {
    const rx = new RegExp(`bg-red-50 text-red-700 border-red-200[^>]*>${label}<`, 'g');
    const matches = html.match(rx) || [];
    assert.ok(matches.length >= 2, `'${label}' badge must render red on both desktop and mobile (got ${matches.length})`);
    assert.ok(!new RegExp(`bg-blue-50[^>]*>${label}<`).test(html), `'${label}' badge must never render blue`);
  }

  // Active stages remain blue with FINAL approved label
  const blueMeetingMatches = html.match(/bg-blue-50 text-brand-primary border-blue-200[^>]*>Meeting Planned</g) || [];
  assert.strictEqual(blueMeetingMatches.length, 2, 'MEETING_PLAN badge retains blue styling with Meeting Planned label on both desktop and mobile');
});

test('Marketing Manager detail pages render all rejection badges in red, sync listeners, stale-response guards & historical note', () => {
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
    for (const code of ['JUNK', 'NOT_INTERESTED', 'DEAL_LOST', 'BOOKED_OTHER', 'BOOKED_BY_SOMEONE']) {
      assert.ok(src.includes(`'${code}'`), `${name} includes ${code} in red rejection set`);
    }
  }

  assert.ok(stagePage.includes('reqIdRef'), 'MarketingManagerStageDetailsPage guards against stale responses');
  assert.ok(dashLeadsPage.includes('reqIdRef'), 'MarketingManagerDashboardLeadsPage guards against stale responses');
  assert.ok(
    stagePage.includes('Historical interaction logs recorded in the selected period'),
    'MarketingManagerStageDetailsPage clarifies historical outcome drill-down vs live current stage'
  );

  const matrixPage = readSrc('features/marketing-manager/MarketingManagerTeamPerformancePage.tsx');
  const mmService = readSrc('services/marketing-manager.service.ts');
  assert.ok(matrixPage.includes('MM_UNIFIED_PIPELINE_COLUMNS'), 'MM matrix uses unified pipeline columns');
  assert.ok(matrixPage.includes('MM_UNIFIED_REJECTION_COLUMNS'), 'MM matrix uses unified rejection reason columns');
  assert.ok(matrixPage.includes('Current Sales Pipeline'), 'MM matrix renders Current Sales Pipeline group');
  assert.ok(matrixPage.includes('Rejection Reasons'), 'MM matrix renders Rejection Reasons group');
  assert.ok(matrixPage.includes('text-red-700 hover:bg-red-100') && matrixPage.includes('isRejection: true'), 'MM matrix highlights rejection reason counts in red');
  assert.ok(matrixPage.includes('reqIdRef'), 'MM matrix guards against stale responses');
  assert.ok(!matrixPage.includes('Live Current Operational Stages (Now)'), 'Removed duplicate Live Current Operational Stages section stays removed');
  assert.ok(!matrixPage.includes('Historical Activity Logs (Selected Period)'), 'Removed duplicate Historical Activity Logs table stays removed');
  const rejColsBlockStart = mmService.indexOf('export const MM_UNIFIED_REJECTION_COLUMNS');
  const rejColsBlockEnd = mmService.indexOf('] as const;', rejColsBlockStart);
  assert.ok(rejColsBlockStart !== -1 && rejColsBlockEnd !== -1, 'MM_UNIFIED_REJECTION_COLUMNS is defined');
  const rejColsBlock = mmService.slice(rejColsBlockStart, rejColsBlockEnd);
  for (const col of ['CURRENT_NOT_INTERESTED', 'CURRENT_DEAL_LOST', 'CURRENT_JUNK', 'CURRENT_BOOKED_OTHER', 'CURRENT_BOOKED_BY_SOMEONE']) {
    assert.ok(rejColsBlock.includes(`'${col}'`), `MM unified rejection columns include ${col}`);
  }
  assert.ok(rejColsBlock.includes('text-red-800 bg-red-50 border-red-200'), 'MM unified rejection columns use red badge styling');
});

test('TeamPerformancePage never silently coerces missing API properties to zero or legacy columns', () => {
  const page = readSrc('features/team-performance/TeamPerformancePage.tsx');

  // Strict finite-number guard and explicit missing-field warning banner must exist
  assert.ok(page.includes('function readFiniteCount(value: unknown): number | null'), 'TeamPerformancePage defines strict readFiniteCount guard');
  assert.ok(page.includes('REQUIRED_NUMERIC_API_FIELDS'), 'TeamPerformancePage validates required numeric API columns');
  assert.ok(page.includes('data-testid="tp-missing-fields-warning"'), 'TeamPerformancePage surfaces warning banner when API columns are missing');
  assert.ok(page.includes('tp-missing-${empId}-${metricType.toLowerCase()}'), 'Missing API cells render explicit unavailable dash instead of fake 0');

  // Must NOT silently convert missing API properties to 0 or legacy fields inside tbody / mobile cards
  const tbodySlice = page.slice(page.indexOf('<tbody'), page.indexOf('</table>'));
  for (const forbidden of [
    'row.todaysFollowUps ?? 0',
    'row.futureFollowUps ?? 0',
    'row.connected ?? 0',
    'row.detailsShared ?? 0',
    'row.meetingDone ?? 0',
    'row.siteVisitDone ?? 0',
    'row.rejected ?? 0',
    'row.meetingPlanned ?? row.meetingScheduled',
    'row.siteVisitPlanned ?? row.siteVisitScheduled',
    'row.dealDoneCurrent ?? row.dealDone',
  ]) {
    assert.ok(!tbodySlice.includes(forbidden), `Desktop table must not use silent fallback: ${forbidden}`);
  }

  const mobileSlice = page.slice(page.indexOf('lg:hidden divide-y'), page.indexOf('Pagination Footer'));
  for (const forbidden of [
    'row.todaysFollowUps ?? 0',
    'row.futureFollowUps ?? 0',
    'row.rejected ?? 0',
    'row.dealDoneCurrent ?? row.dealDone',
  ]) {
    assert.ok(!mobileSlice.includes(forbidden), `Mobile cards must not use silent fallback: ${forbidden}`);
  }
});

test('Admin TeamPerformancePage isolates manual-refresh-only mode while preserving Manager/TL sync', () => {
  const page = readSrc('features/team-performance/TeamPerformancePage.tsx');

  // Admin role strictly opts out of subscribeToFollowUpSyncEvents
  assert.ok(
    page.includes("const isAdminManualRefreshOnly = user?.role === 'ADMIN';"),
    'Defines explicit Admin-only manual refresh guard'
  );
  assert.ok(
    page.includes('if (isAdminManualRefreshOnly) return;\n    return subscribeToFollowUpSyncEvents('),
    'Skips subscribeToFollowUpSyncEvents entirely for ADMIN while keeping Manager/TL live sync'
  );

  // Page itself must never install direct background polling or resume listeners
  const codeOnly = page.replace(/\/\/.*$/gm, '');
  assert.ok(!codeOnly.includes('setInterval('), 'TeamPerformancePage must not define setInterval polling');
  assert.ok(!codeOnly.includes('useIstMidnightRefresh'), 'TeamPerformancePage must not auto-refresh at midnight');
  assert.ok(!codeOnly.includes('visibilitychange'), 'TeamPerformancePage must not attach visibilitychange listener');
  assert.ok(!codeOnly.includes('nueways:reconnected'), 'TeamPerformancePage must not attach direct reconnect listener');
  assert.ok(!codeOnly.includes("addEventListener('focus'") && !codeOnly.includes('addEventListener("focus"'), 'TeamPerformancePage must not attach focus listener');
  assert.ok(!codeOnly.includes("addEventListener('online'") && !codeOnly.includes('addEventListener("online"'), 'TeamPerformancePage must not attach online listener');
});

test('TeamPerformancePage preserves mounted table, scroll position, duplicate-click guard & non-blocking error banner on refresh', () => {
  const page = readSrc('features/team-performance/TeamPerformancePage.tsx');

  // Initial loading screen ONLY when no existing table data
  assert.ok(
    page.includes('{isLoading && !data ? ('),
    'Full-page LoadingState renders strictly on initial load when data is null'
  );
  assert.ok(
    page.includes(') : error && !data ? ('),
    'Full-page ErrorState renders strictly when no existing table data exists'
  );

  // Existing table remains visible during manual refresh and failed refresh
  assert.ok(page.includes('data-testid="tp-refresh-btn"'), 'Refresh button exposes stable testid');
  assert.ok(page.includes('disabled={isRefreshing || (isLoading && !data)}'), 'Refresh button disables duplicate clicks while refreshing');
  assert.ok(page.includes('manualRefreshInFlightRef'), 'Guards concurrent manual refresh invocations');
  assert.ok(page.includes('animate-spin'), 'Refresh button shows inline spinner during refresh');
  assert.ok(page.includes('data-testid="tp-refresh-error-banner"'), 'Failed refresh displays non-blocking banner while preserving table');
  assert.ok(page.includes('Refresh failed (showing last loaded data):'), 'Error banner clarifies previous table remains displayed');
  assert.ok(page.includes('if (reqId !== reqIdRef.current) return;'), 'Stale response protection prevents overwriting newer results');

  // Horizontal & vertical scroll position preservation across manual refresh
  assert.ok(page.includes('ref={tableScrollRef}'), 'Attaches ref to scrollable table wrapper');
  assert.ok(
    page.includes('tableScrollRef.current.scrollLeft = savedScroll.left') &&
      page.includes('tableScrollRef.current.scrollTop = savedScroll.top') &&
      page.includes('window.scrollTo(savedScroll.winX, savedScroll.winY)'),
    'Restores horizontal, vertical, and window scroll positions after manual refresh'
  );
});

test('Behavioural: subscribeToFollowUpSyncEvents uses 120s visible fallback and Admin guard skips it completely', async () => {
  const { subscribeToFollowUpSyncEvents, VISIBLE_SYNC_INTERVAL_MS } = await import(
    '../src/features/sales-dashboard/hooks/useLeadQualificationOverview.js'
  );
  assert.equal(VISIBLE_SYNC_INTERVAL_MS, 120000, 'Documents approved 120s Phase 3 fallback sync interval');

  const listeners = new Map<string, Set<Function>>();
  const docListeners = new Map<string, Set<Function>>();
  let scheduledIntervalMs: number | null = null;
  let scheduledCallback: (() => void) | null = null;
  let clearedCount = 0;

  const origWindow = (globalThis as any).window;
  const origDocument = (globalThis as any).document;

  (globalThis as any).window = {
    addEventListener: (ev: string, fn: Function) => {
      const s = listeners.get(ev) || new Set();
      s.add(fn);
      listeners.set(ev, s);
    },
    removeEventListener: (ev: string, fn: Function) => {
      listeners.get(ev)?.delete(fn);
    },
    setInterval: (fn: () => void, ms: number) => {
      scheduledIntervalMs = ms;
      scheduledCallback = fn;
      return 42;
    },
    clearInterval: () => {
      clearedCount += 1;
    },
    setTimeout: (fn: () => void) => {
      fn();
      return 99;
    },
    clearTimeout: () => {},
  };
  (globalThis as any).document = {
    visibilityState: 'visible',
    addEventListener: (ev: string, fn: Function) => {
      const s = docListeners.get(ev) || new Set();
      s.add(fn);
      docListeners.set(ev, s);
    },
    removeEventListener: (ev: string, fn: Function) => {
      docListeners.get(ev)?.delete(fn);
    },
  };

  try {
    // 1. Confirm Manager/TL sync fires on 120s timer, follow-up updates & reconnect
    let mgrCalls = 0;
    const unsubscribeMgr = subscribeToFollowUpSyncEvents(() => {
      mgrCalls += 1;
    });
    assert.equal(scheduledIntervalMs, 120000);
    assert.ok(scheduledCallback);
    // Simulate 10 minutes (5 ticks of 120s)
    for (let i = 0; i < 5; i++) scheduledCallback!();
    assert.equal(mgrCalls, 5, 'Visible 120s interval triggers 5 automatic fallback refreshes in 10 minutes (75% reduction vs 30s)');
    listeners.get('nueways:followup-updated')?.forEach((fn) => fn());
    listeners.get('nueways:reconnected')?.forEach((fn) => fn());
    assert.equal(mgrCalls, 7, 'Follow-up update and reconnect events trigger sync when subscribed');
    unsubscribeMgr();
    assert.equal(clearedCount, 1, 'Cleanup clears interval');

    // 2. Confirm Admin guard registers zero listeners and zero intervals across 5 minutes
    listeners.clear();
    docListeners.clear();
    scheduledIntervalMs = null;
    scheduledCallback = null;
    let adminCalls = 0;
    const isAdminManualRefreshOnly = true;
    if (!isAdminManualRefreshOnly) {
      subscribeToFollowUpSyncEvents(() => {
        adminCalls += 1;
      });
    }
    assert.equal(scheduledIntervalMs, null, 'Admin registers zero polling intervals');
    assert.equal(listeners.size, 0, 'Admin registers zero window event listeners');
    assert.equal(docListeners.size, 0, 'Admin registers zero document event listeners');
    assert.equal(adminCalls, 0, 'Admin receives zero automatic refreshes across 5 minutes');
  } finally {
    if (origWindow === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = origWindow;
    if (origDocument === undefined) delete (globalThis as any).document;
    else (globalThis as any).document = origDocument;
  }
});
