import assert from 'node:assert';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { WorkloadRecordsDrilldown } from '../src/features/manager/components/WorkloadRecordsDrilldown.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test('Sales Team Workload Snapshot: Exact 8-column order with Today Leads and all 5 clickable counts including 0', () => {
  const managerDashPath = path.join(__dirname, '../src/features/manager/ManagerDashboardPage.tsx');
  const content = fs.readFileSync(managerDashPath, 'utf-8');

  assert.ok(
    content.includes('Sales Team Workload Snapshot'),
    'Preserves exact card heading Sales Team Workload Snapshot'
  );

  // Verify exact 8-column header order
  const colTokens = [
    '<th className="py-3 px-6">Agent Name</th>',
    '<th className="py-3 px-3">Status</th>',
    '<th className="py-3 px-3 text-center">Active Leads</th>',
    "<th className=\"py-3 px-3 text-center\">Today&apos;s Leads</th>",
    '<th className="py-3 px-3 text-center">Pending Tasks</th>',
    '<th className="py-3 px-3 text-center">Future Tasks</th>',
    '<th className="py-3 px-3 text-center">Completed Deals</th>',
    '<th className="py-3 px-6 text-right">Action</th>'
  ];

  let prevIdx = -1;
  for (const token of colTokens) {
    const idx = content.indexOf(token);
    assert.ok(idx !== -1, `Expected table header present: ${token}`);
    assert.ok(idx > prevIdx, `Expected table header in exact sequential order: ${token}`);
    prevIdx = idx;
  }

  // Verify all 5 count cells are clickable <button type="button"> elements with cursor-pointer and NEVER disabled on 0
  const expectedCategories = [
    'ACTIVE_LEADS',
    'TODAY_LEADS',
    'PENDING_TASKS',
    'FUTURE_TASKS',
    'COMPLETED_DEALS'
  ];

  for (const category of expectedCategories) {
    assert.ok(
      content.includes(`handleSelectWorkloadCount(member, '${category}')`),
      `Numerical count triggers handleSelectWorkloadCount for ${category}`
    );
  }

  // Verify cursor-pointer and hover affordance on count buttons
  assert.ok(
    content.includes('cursor-pointer hover:bg-blue-50'),
    'Active Leads count button includes pointer cursor & hover styling'
  );
  assert.ok(
    content.includes('cursor-pointer underline-offset-2 hover:underline'),
    'Today/Pending count buttons include pointer cursor & hover underline affordance'
  );

  // Verify URL query sync for drilldown and Back navigation restoration
  assert.ok(
    content.includes("searchParams.get('workloadAgent')") &&
      content.includes("searchParams.get('workloadCategory')"),
    'Syncs selected agent and category in URL search params cleanly'
  );
  assert.ok(
    content.includes('<WorkloadRecordsDrilldown'),
    'Renders WorkloadRecordsDrilldown inside existing Sales Team Workload Snapshot Card'
  );
});

test('WorkloadRecordsDrilldown: Renders Back button, category header, search, filters, pagination, and zero-count support via SSR', () => {
  const drilldownPath = path.join(
    __dirname,
    '../src/features/manager/components/WorkloadRecordsDrilldown.tsx'
  );
  const src = fs.readFileSync(drilldownPath, 'utf-8');

  // Verify all required UI behaviors are implemented
  assert.ok(
    src.includes('Back to Sales Team Workload Snapshot'),
    'Drilldown includes explicit Back button to Sales Team Workload Snapshot'
  );
  assert.ok(src.includes('unfilteredTotal === 0'), 'Dedicated zero-count empty state is handled');
  assert.ok(src.includes('Reset Filters'), 'Filtered-out empty state offers Reset Filters action');
  assert.ok(src.includes('pagination.totalPages'), 'Server pagination controls are present');
  assert.ok(src.includes('/manager/leads/${item.enquiryId}/workflow'), 'Opens lead workflow view');
  assert.ok(src.includes('/manager/completed-deals/${item.enquiryId}'), 'Opens completed deal view');

  // Verify SSR rendering across initial load state without crashing
  const html = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(WorkloadRecordsDrilldown, {
        agentId: '507f1f77bcf86cd799439011',
        agentName: 'Rahul Sharma',
        category: 'TODAY_LEADS',
        onBack: () => {},
        onNavigate: () => {}
      })
    )
  );

  assert.ok(html.includes('Rahul Sharma'), 'SSR output renders selected agent name');
  assert.ok(html.includes("Today&#x27;s Leads") || html.includes("Today's Leads"), 'SSR output renders Today Leads badge');
  assert.ok(html.includes('Back to Sales Team Workload Snapshot'), 'SSR output renders Back button');
  assert.ok(html.includes('Search workload records'), 'SSR output renders search input');
});

test('Strict Scope Check: Other dashboards and unrelated lead pages remain clean of workload drilldown coupling', () => {
  const untouchedFiles = [
    '../src/features/admin/AdminDashboardPage.tsx',
    '../src/features/sales-dashboard/SalesDashboardPage.tsx',
    '../src/features/sales-dashboard/CompletedDealsPage.tsx',
    '../src/features/leads/LeadsPage.tsx',
    '../src/features/manager/ManagerPendingFollowUpsPage.tsx',
    '../src/features/follow-ups/FutureFollowUpsPage.tsx'
  ];

  for (const relPath of untouchedFiles) {
    const absPath = path.join(__dirname, relPath);
    assert.ok(fs.existsSync(absPath), `Expected existing file present: ${relPath}`);
    const fileContent = fs.readFileSync(absPath, 'utf-8');
    assert.ok(
      !fileContent.includes('WorkloadRecordsDrilldown'),
      `${relPath} must not be modified or coupled to WorkloadRecordsDrilldown`
    );
  }

  const drilldownSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/manager/components/WorkloadRecordsDrilldown.tsx'),
    'utf-8'
  );
  for (const stageKey of [
    'NO_ANSWER',
    'CALL_BACK_REQUESTED',
    'CONNECTED',
    'DETAILS_SHARED',
    'MEETING_SCHEDULED',
    'MEETING_DONE',
    'SITE_VISIT_PLANNED',
    'SITE_VISIT_COMPLETED',
    'NEGOTIATION',
    'DEAL_DONE',
  ]) {
    assert.ok(drilldownSrc.includes(`value: '${stageKey}'`), `WorkloadRecordsDrilldown exposes Today filter ${stageKey}`);
  }

  const managerDashSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/manager/ManagerDashboardPage.tsx'),
    'utf-8'
  );
  assert.ok(
    managerDashSrc.includes('followUpSchedule.outcomeStageCounts?.totals?.pending'),
    'ManagerDashboardPage derives overdue badge count from 9-category outcomeStageCounts totals'
  );
});
