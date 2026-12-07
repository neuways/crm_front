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

const EXPECTED_SEVEN_STAGE_ORDER = [
  { key: 'connected', label: 'Connected' },
  { key: 'details_shared', label: 'Details Shared' },
  { key: 'meeting_scheduled', label: 'Meeting Planned' },
  { key: 'meeting_done', label: 'Meeting Done' },
  { key: 'site_visit_planned', label: 'Site Visit Planned' },
  { key: 'site_visit_completed', label: 'Site Visit Done' },
  { key: 'deal_done', label: 'Deal Done' },
] as const;

const SAMPLE_SCHEDULE: SalesFollowUpScheduleData = {
  counts: { pending: 10, today: 12, future: 9 },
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
  pending: [],
  today: [],
  future: [],
};

test('UI Render: Admin, Manager, and Sales Dashboards render identical 7 stages in exact order across Pending, Today, and Future', () => {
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
        })
      )
    );

  const managerHtml = renderFor('MANAGER', 'manager_activity');
  const salesHtml = renderFor('SALES', 'activity');
  const adminHtml = renderFor('ADMIN', 'manager_activity');

  // Manager and Sales Agent produce identical follow-up sections HTML structure
  assert.equal(
    managerHtml,
    salesHtml,
    'Manager and Sales Agent follow-up sections must render identical layout, stage labels, spacing, and badges'
  );
  assert.equal(
    adminHtml,
    managerHtml,
    'Admin Dashboard follow-up sections must render identical 7-stage layout, stage labels, spacing, and badges'
  );

  // Check all 3 sections and all 7 stages in exact order across Admin, Manager, and Sales Agent
  for (const [roleName, html] of [
    ['Admin Dashboard', adminHtml],
    ['Manager Dashboard', managerHtml],
    ['Sales Agent Dashboard', salesHtml],
  ] as const) {
    assert.ok(html.includes('Pending Leads'), `${roleName}: missing Pending Leads section`);
    assert.ok(html.includes("Today&#x27;s Leads") || html.includes("Today's Leads"), `${roleName}: missing Today's Leads section`);
    assert.ok(html.includes('Future Leads'), `${roleName}: missing Future Leads section`);

    // Responsive 7-stage grid classes: desktop 7-col, tablet 4-col, mobile 2-col
    assert.ok(
      html.includes('grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5'),
      `${roleName}: missing responsive 7-stage grid layout`
    );

    const expectedCountsByBucket: Record<'pending' | 'today' | 'future', number[]> = {
      pending: [2, 1, 2, 1, 1, 2, 1],
      today: [1, 2, 1, 3, 2, 0, 3],
      future: [1, 1, 2, 0, 1, 3, 1],
    };

    for (const bucket of ['pending', 'today', 'future'] as const) {
      let lastPos = -1;
      EXPECTED_SEVEN_STAGE_ORDER.forEach((stage, idx) => {
        const testId = `data-testid="followup-count-${bucket}-${stage.key}"`;
        const pos = html.indexOf(testId);
        assert.ok(pos > lastPos, `${roleName}: ${bucket}/${stage.label} (${testId}) missing or out of order`);
        lastPos = pos;

        // Verify stage label precedes the button in the stage card & no disabled attribute even on 0-count stages
        const cardSlice = html.slice(Math.max(0, pos - 400), pos + 450);
        assert.ok(
          cardSlice.includes(`>${stage.label}<`),
          `${roleName}: missing exact stage label "${stage.label}" for ${bucket}`
        );
        const btnTagEnd = html.indexOf('>', pos);
        const btnTag = html.slice(pos - 60, btnTagEnd + 1);
        assert.ok(!btnTag.includes('disabled'), `${roleName}: stage count button ${testId} must stay clickable even at 0`);
        assert.ok(
          html.slice(btnTagEnd + 1, btnTagEnd + 20).startsWith(`${expectedCountsByBucket[bucket][idx]}</button>`),
          `${roleName}: ${bucket}/${stage.label} count mismatch`
        );
      });
    }
  }
});

test('Dashboard Integration: AdminDashboardPage, ManagerDashboardPage, and SalesDashboardPage mount 7-stage modes', () => {
  const managerPage = readClientFile('src/features/manager/ManagerDashboardPage.tsx');
  const salesPage = readClientFile('src/features/sales-dashboard/SalesDashboardPage.tsx');
  const salesHook = readClientFile('src/features/sales-dashboard/hooks/useSalesDashboard.ts');
  const adminPage = readClientFile('src/features/admin/AdminDashboardPage.tsx');
  const followUpMgr = readClientFile('src/features/sales-dashboard/components/SalesFollowUpManager.tsx');

  // Manager Dashboard wiring
  assert.ok(managerPage.includes("classificationMode: 'manager_activity'"), 'ManagerDashboardPage must fetch schedule with manager_activity');
  assert.ok(managerPage.includes('viewerRole="MANAGER"'), 'ManagerDashboardPage must pass viewerRole="MANAGER"');
  assert.ok(managerPage.includes('classificationMode="manager_activity"'), 'ManagerDashboardPage must pass classificationMode="manager_activity"');
  assert.ok(managerPage.includes('sevenStageCounts'), 'ManagerDashboardPage default schedule must initialize sevenStageCounts');

  // Sales Agent Dashboard wiring
  assert.ok(
    salesPage.includes('classificationMode: "activity"') || salesPage.includes("classificationMode: 'activity'"),
    'SalesDashboardPage must fetch schedule with activity mode'
  );
  assert.ok(
    salesPage.includes('viewerRole="SALES"') || salesPage.includes("viewerRole='SALES'"),
    'SalesDashboardPage must pass viewerRole="SALES"'
  );
  assert.ok(salesHook.includes('sevenStageCounts'), 'useSalesDashboard default schedule must initialize sevenStageCounts');

  // Admin Dashboard 7-stage wiring
  assert.ok(adminPage.includes('viewerRole="ADMIN"'), 'AdminDashboardPage must pass viewerRole="ADMIN"');
  assert.ok(
    adminPage.includes('classificationMode: "manager_activity"') ||
      adminPage.includes("classificationMode: 'manager_activity'"),
    'AdminDashboardPage must fetch schedule with manager_activity'
  );
  assert.ok(
    adminPage.includes('classificationMode="manager_activity"'),
    'AdminDashboardPage must pass classificationMode="manager_activity" to SalesFollowUpManager'
  );
  assert.ok(adminPage.includes('sevenStageCounts'), 'AdminDashboardPage default schedule must initialize sevenStageCounts');

  // Click handler passes bucket, stageKey, and classificationMode dynamically
  assert.ok(
    followUpMgr.includes("classificationMode !== 'default' ? { classificationMode } : {}"),
    'SalesFollowUpManager modal fetch must preserve manager_activity vs activity scoping'
  );
  assert.ok(
    followUpMgr.includes('stageKey ? { stageKey }'),
    'SalesFollowUpManager modal fetch must filter by clicked stageKey'
  );
});

test('Service Client: enquiryService.getFollowUpSchedule forwards bucket, stageKey, countsOnly, and classificationMode query params', async () => {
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
      stageKey: 'SITE_VISIT_COMPLETED',
      classificationMode: 'manager_activity',
    });

    await enquiryService.getFollowUpSchedule({
      bucket: 'TODAY',
      stageKey: 'DEAL_DONE',
      classificationMode: 'activity',
    });

    assert.equal(recordedEndpoints.length, 3);
    assert.ok(recordedEndpoints[0].includes('countsOnly=true'));
    assert.ok(recordedEndpoints[0].includes('includeQualification=true'));
    assert.ok(recordedEndpoints[0].includes('classificationMode=manager_activity'));

    assert.ok(recordedEndpoints[1].includes('bucket=PENDING'));
    assert.ok(recordedEndpoints[1].includes('stageKey=SITE_VISIT_COMPLETED'));
    assert.ok(recordedEndpoints[1].includes('classificationMode=manager_activity'));

    assert.ok(recordedEndpoints[2].includes('bucket=TODAY'));
    assert.ok(recordedEndpoints[2].includes('stageKey=DEAL_DONE'));
    assert.ok(recordedEndpoints[2].includes('classificationMode=activity'));
  } finally {
    (api as any).get = originalGet;
  }
});
