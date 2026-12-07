/**
 * Neuways CRM - Future Follow-ups 7-Stage Card Layout & Drilldown UI Tests
 *
 * Verifies:
 * 1. Replaces the matrix table with 7 compact horizontal stage cards in exact journey order:
 *    Connected, Details Shared, Meeting Planned, Meeting Done, Site Visit Planned, Site Visit Done, Deal Done.
 * 2. Matches Future Leads card design (emerald accent border, rounded-xl cards, lg:grid-cols-7, responsive grid).
 * 3. Every numeric count cell (including 0) renders as a clickable <button type="button"> mapped to the exact next-activity filter.
 * 4. FutureFollowUpLeadsModal renders Empty (0-count) and Populated states showing Current Stage, Next Activity, Scheduled Date/Time & Hierarchy.
 * 5. Role routes & sidebar links remain intact across ADMIN, MANAGER, TEAM_LEADER, and SALES.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import {
  DEFAULT_FUTURE_STAGE_MATRIX,
  FutureFollowUpMatrixTable,
} from '../src/features/follow-ups/components/FutureFollowUpMatrixTable.js';
import { FutureFollowUpLeadsModal } from '../src/features/follow-ups/components/FutureFollowUpLeadsModal.js';
import { enquiryService } from '../src/services/enquiry.service.js';
import { api } from '../src/services/api.js';
import { FutureFollowUpMatrixRow, SalesFollowUpItem } from '../src/types/enquiry.types.js';

const CLIENT_ROOT = path.resolve(import.meta.dirname, '..');

function readClientFile(relativePath: string): string {
  return fs.readFileSync(path.join(CLIENT_ROOT, relativePath), 'utf8');
}

test('FutureFollowUpMatrixTable: renders 7 compact stage cards horizontally (not a large matrix table) matching Future Leads design', () => {
  const rows: FutureFollowUpMatrixRow[] = DEFAULT_FUTURE_STAGE_MATRIX.map((r) => ({
    ...r,
    ...(r.stageKey === 'CONNECTED' ? { detailsShared: 3, total: 3 } : {}),
    ...(r.stageKey === 'MEETING_SCHEDULED' ? { meetingDone: 2, total: 2 } : {}),
  }));

  const html = renderToStaticMarkup(
    React.createElement(FutureFollowUpMatrixTable, {
      rows,
      totalFutureCount: 5,
      businessTimezone: 'Asia/Kolkata',
      isLoading: false,
      onCellClick: () => {},
    })
  );

  // Must NOT render an HTML table; uses responsive 7-card horizontal layout
  assert.ok(!html.includes('<table'), 'Matrix table replaced with 7-card layout');
  assert.ok(
    html.includes('grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5'),
    'Uses exact responsive 7-card horizontal grid classes'
  );
  assert.ok(html.includes('border-l-4 border-l-emerald-600'), 'Preserves Future Leads emerald card border');

  // All 7 cards appear in canonical sequence
  const stages = [
    'Connected',
    'Details Shared',
    'Meeting Planned',
    'Meeting Done',
    'Site Visit Planned',
    'Site Visit Done',
    'Deal Done',
  ];
  let prevIdx = -1;
  for (const label of stages) {
    const idx = html.indexOf(`>${label}<`);
    assert.ok(idx > prevIdx, `Card ${label} rendered in exact journey order`);
    prevIdx = idx;
  }

  // Every card count (including 0) renders as a clickable button mapped to its expected next-activity key
  const expectedButtons = [
    { id: 'future-matrix-cell-connected-details_shared', count: '>3<' },
    { id: 'future-matrix-cell-details_shared-meeting_scheduled', count: '>0<' },
    { id: 'future-matrix-cell-meeting_scheduled-meeting_done', count: '>2<' },
    { id: 'future-matrix-cell-meeting_done-site_visit_planned', count: '>0<' },
    { id: 'future-matrix-cell-site_visit_planned-site_visit_completed', count: '>0<' },
    { id: 'future-matrix-cell-site_visit_completed-deal_done', count: '>0<' },
    { id: 'future-matrix-cell-deal_done-deal_done', count: '>0<' },
  ];
  for (const btn of expectedButtons) {
    assert.ok(
      html.includes(`<button type="button" data-testid="${btn.id}"`) && html.includes(btn.count),
      `Card button ${btn.id} renders clickable count ${btn.count}`
    );
  }
  assert.ok(!html.includes('disabled=""'), 'All 7 stage card buttons remain clickable (including 0)');

  // Zero-total state renders empty-state banner below the 7 cards
  const zeroHtml = renderToStaticMarkup(
    React.createElement(FutureFollowUpMatrixTable, {
      rows: [...DEFAULT_FUTURE_STAGE_MATRIX],
      totalFutureCount: 0,
      businessTimezone: 'Asia/Kolkata',
      isLoading: false,
      onCellClick: () => {},
    })
  );
  assert.ok(zeroHtml.includes('data-testid="future-empty-state"'), 'Renders zero-total empty state below cards');
});

test('FutureFollowUpLeadsModal: displays Current Stage, Next Activity, Scheduled Date/Time & Hierarchy', () => {
  const sampleSelection = {
    stageKey: 'CONNECTED' as const,
    stageLabel: 'Connected',
    activityKey: 'DETAILS_SHARED' as const,
    activityLabel: 'Details Shared',
    count: 1,
  };

  const emptyHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(FutureFollowUpLeadsModal, {
        selection: { ...sampleSelection, count: 0 },
        items: [],
        isLoading: false,
        error: null,
        onClose: () => {},
        onRetry: () => {},
        onUpdateFollowUp: () => {},
      })
    )
  );
  assert.ok(
    emptyHtml.includes('No future follow-ups scheduled for Connected — Details Shared'),
    'Empty modal displays accurate stage and next activity'
  );

  const sampleItem: SalesFollowUpItem = {
    enquiryId: 'enq-501',
    taskId: 'task-601',
    customerName: 'Karan Malhotra',
    mobile: '9000000619',
    projectName: 'Aspire The Hive',
    followUpDate: '2026-12-10',
    followUpTime: '10:30',
    scheduledAt: '2026-12-10T05:00:00.000Z',
    bucket: 'FUTURE',
    stageKey: 'CONNECTED',
    activityKey: 'DETAILS_SHARED',
    futureStageKey: 'CONNECTED',
    futureStageLabel: 'Connected',
    futureNextActivityLabel: 'Details Shared',
    purpose: 'CALL',
    taskStatus: 'PENDING',
    currentStage: 'FOLLOW_UP',
    assignedAgentId: 'u-vijay',
    assignedAgentName: 'Vijay',
    assignedAgentRole: 'SALES',
    teamLeaderId: 'u-santosh',
    teamLeaderName: 'Santosh Kumar',
    reportingManagerId: 'u-muskan',
    reportingManagerName: 'Muskan Verma',
    previousRemark: 'Client wants 3BHK details',
    nextScheduledAction: 'Follow-up Call • 2026-12-10 10:30',
  };

  const listHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(FutureFollowUpLeadsModal, {
        selection: sampleSelection,
        items: [sampleItem],
        viewerRole: 'TEAM_LEADER',
        isLoading: false,
        error: null,
        onClose: () => {},
        onRetry: () => {},
        onUpdateFollowUp: () => {},
      })
    )
  );

  for (const token of [
    'Karan Malhotra',
    '9000000619',
    'Connected',
    'Details Shared',
    '2026-12-10',
    '10:30',
    'Vijay',
    'Santosh Kumar',
    'Muskan Verma',
    'Assigned Employee',
    'Next Activity &amp; Remarks',
  ]) {
    assert.ok(listHtml.includes(token), `Populated modal missing expected text: ${token}`);
  }
});

test('Service & Role Routes: getFollowUpSchedule forwards stage-to-activity params across all 4 roles', async () => {
  const origGet = api.get.bind(api);
  const endpoints: string[] = [];
  (api as any).get = async (ep: string) => {
    endpoints.push(ep);
    return { success: true, data: {} };
  };

  try {
    await enquiryService.getFollowUpSchedule({
      bucket: 'FUTURE',
      stageKey: 'CONNECTED',
      activityKey: 'DETAILS_SHARED',
      classificationMode: 'manager_activity',
    });
    assert.ok(endpoints[0].includes('bucket=FUTURE'));
    assert.ok(endpoints[0].includes('stageKey=CONNECTED'));
    assert.ok(endpoints[0].includes('activityKey=DETAILS_SHARED'));
  } finally {
    (api as any).get = origGet;
  }

  const sidebar = readClientFile('src/components/layout/AppSidebar.tsx');
  const routes = readClientFile('src/routes/AppRoutes.tsx');
  const page = readClientFile('src/features/follow-ups/FutureFollowUpsPage.tsx');

  for (const navPath of [
    '"/admin/follow-ups/future"',
    '"/manager/follow-ups/future"',
    '"/team-leader/follow-ups/future"',
    '"/follow-ups/future"',
  ]) {
    assert.ok(sidebar.includes(navPath), `AppSidebar must include Future Follow-ups link ${navPath}`);
  }
  for (const routePath of [
    'path="admin/follow-ups/future"',
    'path="manager/follow-ups/future"',
    'path="team-leader/follow-ups/future"',
    'path="follow-ups/future"',
  ]) {
    assert.ok(routes.includes(routePath), `AppRoutes must register Future Follow-ups route ${routePath}`);
  }
  assert.ok(page.includes('futureMatrixTotal'), 'FutureFollowUpsPage reconciles header total with futureMatrixTotal');
});
