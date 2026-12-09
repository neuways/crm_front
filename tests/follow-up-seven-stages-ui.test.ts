import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { SalesFollowUpManager } from '../src/features/sales-dashboard/components/SalesFollowUpManager.js';
import { enquiryService } from '../src/services/enquiry.service.js';
import { api } from '../src/services/api.js';
import { SalesFollowUpScheduleData } from '../src/types/enquiry.types.js';

const CLIENT_ROOT = path.resolve(import.meta.dirname, '..');

function readClientFile(relativePath: string): string {
  return fs.readFileSync(path.join(CLIENT_ROOT, relativePath), 'utf8');
}

const EXPECTED_NINE_CATEGORY_ORDER = [
  { key: 'no_answer', field: 'noAnswer', label: 'No Answer' },
  { key: 'call_back_requested', field: 'callBackRequested', label: 'Call Back Requested' },
  { key: 'connected', field: 'connected', label: 'Connected & Discussed' },
  { key: 'details_shared', field: 'detailsShared', label: 'Details Shared' },
  { key: 'meeting_scheduled', field: 'meetingPlanned', label: 'Meeting Planned' },
  { key: 'meeting_done', field: 'meetingDone', label: 'Meeting Done' },
  { key: 'site_visit_planned', field: 'siteVisitPlanned', label: 'Site Visit Planned' },
  { key: 'site_visit_completed', field: 'siteVisitDone', label: 'Site Visit Done' },
  { key: 'negotiation', field: 'negotiation', label: 'Negotiation' },
] as const;

const EXPECTED_TEN_CATEGORY_ORDER = [
  ...EXPECTED_NINE_CATEGORY_ORDER,
  { key: 'deal_done', field: 'dealDone', label: 'Deal Done' },
] as const;

const EXPECTED_ADMIN_SEVEN_STAGE_ORDER = [
  { key: 'connected', label: 'Connected' },
  { key: 'details_shared', label: 'Details Shared' },
  { key: 'meeting_scheduled', label: 'Meeting Planned' },
  { key: 'meeting_done', label: 'Meeting Done' },
  { key: 'site_visit_planned', label: 'Site Visit Planned' },
  { key: 'site_visit_completed', label: 'Site Visit Done' },
  { key: 'deal_done', label: 'Deal Done' },
] as const;

const SAMPLE_SCHEDULE: SalesFollowUpScheduleData = {
  counts: { pending: 10, today: 14, future: 9 },
  stageCounts: {
    pending: { connected: 2, details: 1, meeting: 3, siteVisitPlanned: 4 },
    today: { connected: 1, details: 2, meeting: 4, siteVisitPlanned: 5 },
    future: { connected: 1, details: 1, meeting: 3, siteVisitPlanned: 4 },
  },
  sevenStageCounts: {
    pending: {
      connected: 2,
      detailsShared: 1,
      meetingPlanned: 2,
      meetingDone: 1,
      siteVisitPlanned: 1,
      siteVisitDone: 2,
      dealDone: 1,
    },
    today: {
      connected: 1,
      detailsShared: 2,
      meetingPlanned: 1,
      meetingDone: 3,
      siteVisitPlanned: 2,
      siteVisitDone: 0,
      dealDone: 3,
    },
    future: {
      connected: 1,
      detailsShared: 1,
      meetingPlanned: 2,
      meetingDone: 0,
      siteVisitPlanned: 1,
      siteVisitDone: 3,
      dealDone: 1,
    },
  },
  outcomeStageCounts: {
    pending: {
      noAnswer: 3,
      callBackRequested: 2,
      connected: 4,
      detailsShared: 1,
      meetingPlanned: 2,
      meetingDone: 1,
      siteVisitPlanned: 1,
      siteVisitDone: 2,
      negotiation: 5,
    },
    today: {
      noAnswer: 1,
      callBackRequested: 4,
      connected: 2,
      detailsShared: 3,
      meetingPlanned: 1,
      meetingDone: 2,
      siteVisitPlanned: 1,
      siteVisitDone: 0,
      negotiation: 2,
      dealDone: 3,
    },
    future: {
      noAnswer: 2,
      callBackRequested: 1,
      connected: 3,
      detailsShared: 1,
      meetingPlanned: 2,
      meetingDone: 0,
      siteVisitPlanned: 4,
      siteVisitDone: 2,
      negotiation: 1,
    },
    totals: {
      pending: 21,
      today: 19,
      future: 16,
    },
  },
  pending: [],
  today: [],
  future: [],
};

test('UI Render: Sales & Manager Dashboards render 9 Pending (no Deal Done), 10 Today (with Deal Done), 9 Future (no Deal Done), while Admin preserves 7 stages', () => {
  const renderFor = (role: 'MANAGER' | 'SALES' | 'ADMIN', mode: 'manager_activity' | 'activity' | 'default') =>
    renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(SalesFollowUpManager, {
          schedule: SAMPLE_SCHEDULE,
          viewerRole: role,
          classificationMode: mode,
          isLoading: false,
          onRefresh: () => {},
        })
      )
    );

  const managerHtml = renderFor('MANAGER', 'manager_activity');
  const salesHtml = renderFor('SALES', 'activity');
  const adminHtml = renderFor('ADMIN', 'manager_activity');

  assert.equal(
    managerHtml,
    salesHtml,
    'Manager and Sales Agent follow-up sections must render identical layout, categories, and spacing'
  );

  // Admin preserves unchanged 7-stage layout
  assert.ok(adminHtml.includes('grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5'));
  for (const stage of EXPECTED_ADMIN_SEVEN_STAGE_ORDER) {
    assert.ok(adminHtml.includes(`data-testid="followup-count-pending-${stage.key}"`));
    assert.ok(adminHtml.includes(`data-testid="followup-count-today-${stage.key}"`));
    assert.ok(adminHtml.includes(`data-testid="followup-count-future-${stage.key}"`));
  }

  // Sales & Manager render 9 Pending (no Deal Done), 10 Today (with Deal Done), 9 Future (no Deal Done)
  for (const [roleName, html] of [
    ['Manager Dashboard', managerHtml],
    ['Sales Agent Dashboard', salesHtml],
  ] as const) {
    const pendingIdx = html.indexOf('Pending Leads');
    const todayIdx = html.indexOf("Today&#x27;s Leads") !== -1 ? html.indexOf("Today&#x27;s Leads") : html.indexOf("Today's Leads");
    const futureIdx = html.indexOf('Future Leads');
    assert.ok(pendingIdx !== -1 && todayIdx > pendingIdx && futureIdx > todayIdx);

    const pendingHtml = html.slice(pendingIdx, todayIdx);
    const todayHtml = html.slice(todayIdx, futureIdx);
    const futureHtml = html.slice(futureIdx);

    assert.ok(!pendingHtml.includes('Deal Done'), `${roleName}: Pending must NEVER display Deal Done`);
    assert.ok(!pendingHtml.includes('followup-count-pending-deal_done'), `${roleName}: Pending must have no deal_done testid`);
    assert.ok(!futureHtml.includes('Deal Done'), `${roleName}: Future must NEVER display Deal Done`);
    assert.ok(!futureHtml.includes('followup-count-future-deal_done'), `${roleName}: Future must have no deal_done testid`);
    assert.ok(todayHtml.includes('Deal Done') && todayHtml.includes('followup-count-today-deal_done'), `${roleName}: Today must display Deal Done`);

    const checks: Array<{ slice: string; bucket: 'pending' | 'today' | 'future'; defs: readonly any[] }> = [
      { slice: pendingHtml, bucket: 'pending', defs: EXPECTED_NINE_CATEGORY_ORDER },
      { slice: todayHtml, bucket: 'today', defs: EXPECTED_TEN_CATEGORY_ORDER },
      { slice: futureHtml, bucket: 'future', defs: EXPECTED_NINE_CATEGORY_ORDER },
    ];

    for (const { slice, bucket, defs } of checks) {
      let lastPos = -1;
      for (const def of defs) {
        const testId = `data-testid="followup-count-${bucket}-${def.key}"`;
        const pos = slice.indexOf(testId);
        assert.ok(pos > lastPos, `${roleName}: ${bucket}/${def.label} missing or out of order`);
        lastPos = pos;

        const expectedCount = (SAMPLE_SCHEDULE.outcomeStageCounts![bucket] as any)[def.field];
        const btnTagEnd = slice.indexOf('>', pos);
        assert.ok(
          slice.slice(btnTagEnd + 1, btnTagEnd + 20).startsWith(`${expectedCount}</button>`),
          `${roleName}: ${bucket}/${def.label} expected count ${expectedCount}`
        );
      }
    }
  }

  // Raw fallback guard: even if old dirty arrays contain DEAL_DONE in pending/future, it is excluded on Sales/Manager
  const dirtySchedule: SalesFollowUpScheduleData = {
    businessTimezone: 'Asia/Kolkata',
    evaluatedAt: '2026-12-09T10:00:00.000Z',
    counts: { pending: 2, today: 1, future: 2 },
    pending: [
      {
        enquiryId: '1',
        customerName: 'Legacy Pending Deal',
        mobile: '9999990001',
        followUpDate: '2026-12-01',
        followUpTime: '10:00 AM',
        scheduledAt: '2026-12-01T04:30:00.000Z',
        bucket: 'PENDING',
        purpose: 'CALL',
        taskStatus: 'PENDING',
        currentStage: 'DEAL_DONE',
        lastFollowUpOutcome: 'DEAL_DONE',
        previousRemark: 'Old',
        nextScheduledAction: 'Call',
      },
      {
        enquiryId: '2',
        customerName: 'Real Overdue No Answer',
        mobile: '9999990002',
        followUpDate: '2026-12-01',
        followUpTime: '11:00 AM',
        scheduledAt: '2026-12-01T05:30:00.000Z',
        bucket: 'PENDING',
        purpose: 'CALL',
        taskStatus: 'PENDING',
        currentStage: 'FOLLOW_UP',
        lastFollowUpOutcome: 'NO_ANSWER',
        previousRemark: 'No answer',
        nextScheduledAction: 'Call',
      },
    ],
    today: [],
    future: [],
  };
  const dirtyHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(SalesFollowUpManager, {
        schedule: dirtySchedule,
        viewerRole: 'SALES',
        classificationMode: 'activity',
        isLoading: false,
        onRefresh: () => {},
      })
    )
  );
  assert.ok(dirtyHtml.includes('followup-bucket-pending'));
  const pendingTotalPos = dirtyHtml.indexOf('followup-bucket-pending');
  const pendingTotalEnd = dirtyHtml.indexOf('>', pendingTotalPos);
  assert.ok(dirtyHtml.slice(pendingTotalEnd + 1, pendingTotalEnd + 15).startsWith('1</button>'));
});

test('Dashboard Integration: Admin untouched while Manager and Sales Dashboards forward category filters cleanly', () => {
  const managerPage = readClientFile('src/features/manager/ManagerDashboardPage.tsx');
  const salesPage = readClientFile('src/features/sales-dashboard/SalesDashboardPage.tsx');
  const salesHook = readClientFile('src/features/sales-dashboard/hooks/useSalesDashboard.ts');
  const adminPage = readClientFile('src/features/admin/AdminDashboardPage.tsx');
  const followUpMgr = readClientFile('src/features/sales-dashboard/components/SalesFollowUpManager.tsx');

  assert.ok(managerPage.includes("classificationMode: 'manager_activity'"));
  assert.ok(managerPage.includes('viewerRole="MANAGER"'));
  assert.ok(managerPage.includes('outcomeStageCounts'));

  assert.ok(salesPage.includes('classificationMode: "activity"'));
  assert.ok(salesPage.includes('viewerRole="SALES"'));
  assert.ok(salesHook.includes('outcomeStageCounts'));

  assert.ok(adminPage.includes('viewerRole="ADMIN"'));
  assert.ok(adminPage.includes('sevenStageCounts'));

  assert.ok(followUpMgr.includes("classificationMode !== 'default' ? { classificationMode } : {}"));
  assert.ok(followUpMgr.includes("stageMode: 'categories'"));
  assert.ok(followUpMgr.includes('outcomeStageKey'));
});

test('Service Client: enquiryService.getFollowUpSchedule forwards bucket, stageMode, outcomeStageKey, and classificationMode query params', async () => {
  const originalGet = api.get.bind(api);
  const recordedEndpoints: string[] = [];

  (api as any).get = async (endpoint: string) => {
    recordedEndpoints.push(endpoint);
    return { success: true, data: SAMPLE_SCHEDULE };
  };

  try {
    await enquiryService.getFollowUpSchedule({
      countsOnly: true,
      includeQualification: true,
      classificationMode: 'manager_activity',
    });

    await enquiryService.getFollowUpSchedule({
      bucket: 'PENDING',
      stageMode: 'categories',
      outcomeStageKey: 'NO_ANSWER',
      classificationMode: 'manager_activity',
    });

    await enquiryService.getFollowUpSchedule({
      bucket: 'TODAY',
      stageMode: 'categories',
      outcomeStageKey: 'DEAL_DONE',
      classificationMode: 'activity',
    });

    assert.equal(recordedEndpoints.length, 3);
    assert.ok(recordedEndpoints[0].includes('countsOnly=true'));
    assert.ok(recordedEndpoints[0].includes('classificationMode=manager_activity'));

    assert.ok(recordedEndpoints[1].includes('bucket=PENDING'));
    assert.ok(recordedEndpoints[1].includes('stageMode=categories'));
    assert.ok(recordedEndpoints[1].includes('outcomeStageKey=NO_ANSWER'));
    assert.ok(recordedEndpoints[1].includes('classificationMode=manager_activity'));

    assert.ok(recordedEndpoints[2].includes('bucket=TODAY'));
    assert.ok(recordedEndpoints[2].includes('stageMode=categories'));
    assert.ok(recordedEndpoints[2].includes('outcomeStageKey=DEAL_DONE'));
    assert.ok(recordedEndpoints[2].includes('classificationMode=activity'));
  } finally {
    (api as any).get = originalGet;
  }
});
