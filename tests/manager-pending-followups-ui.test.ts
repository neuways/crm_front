import assert from 'node:assert';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test('ManagerPendingFollowUpsPage: Removes 5 KPI summary cards and starts directly with 6-stage breakdown and overdue leads', () => {
  const mgrPagePath = path.join(__dirname, '../src/features/manager/ManagerPendingFollowUpsPage.tsx');
  const breakdownPath = path.join(__dirname, '../src/features/manager/components/PendingStageAgentBreakdown.tsx');
  const modalPath = path.join(__dirname, '../src/features/manager/components/FilteredPendingLeadsModal.tsx');
  const routesPath = path.join(__dirname, '../src/routes/AppRoutes.tsx');
  const sharedPendingPath = path.join(__dirname, '../src/features/follow-ups/PendingFollowUpsPage.tsx');

  assert.ok(fs.existsSync(mgrPagePath), 'ManagerPendingFollowUpsPage.tsx must exist');
  assert.ok(fs.existsSync(breakdownPath), 'PendingStageAgentBreakdown.tsx must exist');
  assert.ok(fs.existsSync(modalPath), 'FilteredPendingLeadsModal.tsx must exist');

  const mgrPage = fs.readFileSync(mgrPagePath, 'utf-8');
  const breakdown = fs.readFileSync(breakdownPath, 'utf-8');
  const modal = fs.readFileSync(modalPath, 'utf-8');
  const routes = fs.readFileSync(routesPath, 'utf-8');
  const sharedPending = fs.readFileSync(sharedPendingPath, 'utf-8');

  // Top 5 KPI summary cards and taskStatusCounts request completely absent from Manager page
  assert.ok(!mgrPage.includes('taskStatusCounts'), 'ManagerPendingFollowUpsPage removes taskStatusCounts 5-card KPI section');
  assert.ok(!mgrPage.includes('getDashboardSummary'), 'ManagerPendingFollowUpsPage removes exclusive dashboard summary request');
  assert.ok(!mgrPage.includes('newLeads'), 'ManagerPendingFollowUpsPage does not display entire unfiltered NewLeads list');
  assert.ok(mgrPage.includes('getManagerPendingFollowUps'), 'ManagerPendingFollowUpsPage queries dedicated manager-pending endpoint');

  // Direct ordering: Page Header -> PendingStageAgentBreakdown -> Active Pipeline Leads Requiring Action
  const breakdownPos = mgrPage.indexOf('<PendingStageAgentBreakdown');
  const overdueSectionPos = mgrPage.indexOf('Active Pipeline Leads Requiring Action');
  assert.ok(
    breakdownPos !== -1 && overdueSectionPos !== -1 && breakdownPos < overdueSectionPos,
    'Starts directly with Stage-wise Breakdown followed by Active Pipeline Leads Requiring Action'
  );

  // Overdue lead details & actions
  for (const token of [
    'item.customerName',
    'item.assignedAgentName',
    'item.projectName',
    'item.scheduledDate',
    'item.scheduledTime',
    'item.overdueSinceLabel',
    'Update Follow-up',
    'Open Lead',
    '/manager/leads/${item.enquiryId}/workflow',
  ]) {
    assert.ok(mgrPage.includes(token), `ManagerPendingFollowUpsPage displays required overdue field/action: ${token}`);
  }

  // All 6 stages supported cleanly
  for (const stageLabel of [
    'Connected &amp; Discussed',
    'Details Shared',
    'Meeting Planned',
    'Meeting Done',
    'Site Visit Planned',
    'Site Visit Done',
  ]) {
    assert.ok(mgrPage.includes(stageLabel), `ManagerPendingFollowUpsPage supports stage option: ${stageLabel}`);
  }

  // Breakdown clickable counts + Sales Agent + Filtered modal details
  assert.ok(breakdown.includes('Pending Leads'), 'Breakdown table renders Pending Leads column');
  assert.ok(breakdown.includes('Sales Agent'), 'Breakdown table renders Sales Agent column');
  assert.ok(breakdown.includes('stage-agent-count-btn-'), 'Stage-agent pending counts are clickable buttons');

  for (const token of [
    'item.customerName',
    'item.mobile',
    'item.assignedAgentName',
    'item.projectName',
    'item.overdueSinceLabel',
    'Update Follow-up',
    'Open Lead',
  ]) {
    assert.ok(modal.includes(token), `FilteredPendingLeadsModal displays filtered lead field/action: ${token}`);
  }

  // Routing preserved cleanly without altering Sales or Admin dashboards
  assert.ok(
    routes.includes('<Route\n          path="manager/follow-ups/pending"\n          element={\n            <ProtectedRoute allowedRoles={[\'MANAGER\']}>\n              <ManagerPendingFollowUpsPage />') ||
      routes.includes('<ManagerPendingFollowUpsPage />'),
    'AppRoutes routes manager/follow-ups/pending to ManagerPendingFollowUpsPage'
  );
  assert.ok(sharedPending.includes("user?.role === 'MANAGER'") || sharedPending.includes('user?.role === "MANAGER"'), 'PendingFollowUpsPage cleanly delegates Manager role while keeping Sales intact');
});
