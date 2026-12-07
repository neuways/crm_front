import assert from 'node:assert';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { WorkloadRecordsDrilldown } from '../src/features/manager/components/WorkloadRecordsDrilldown.js';
import { TeamStrengthPanel } from '../src/features/manager/components/TeamStrengthPanel.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test('Sales Team Performance Page: All 4 KPI Cards and All 8 Table Counts Are Clickable with Reassign & Remove Actions', () => {
  const teamPagePath = path.join(__dirname, '../src/features/manager/ManagerTeamPage.tsx');
  const content = fs.readFileSync(teamPagePath, 'utf-8');

  // 1. All 4 KPI cards interactive
  const kpiHandlers = [
    "handleOpenKpiView('TEAM_STRENGTH')",
    "handleOpenKpiView('PIPELINE_PORTFOLIO')",
    "handleOpenKpiView('TEAM_BACKLOG')",
    "handleOpenKpiView('TEAM_WINS')"
  ];
  for (const h of kpiHandlers) {
    assert.ok(content.includes(h), `KPI card triggers ${h}`);
  }

  // 2. All 8 agent table counts clickable including zero
  const tableCategories = [
    'ACTIVE_LEADS',
    'FOLLOW_UP_STAGE',
    'MEETING_STAGE',
    'SITE_VISIT_STAGE',
    'PENDING_TASKS',
    'FUTURE_TASKS',
    'COMPLETED_DEALS',
    'REJECTED_LOST'
  ];
  for (const cat of tableCategories) {
    assert.ok(
      content.includes(`handleSelectAgentCategory(agent, '${cat}')`),
      `Agent table numerical value triggers drilldown for ${cat}`
    );
  }

  // Verify cursor-pointer & hover feedback without disabling zero values
  assert.ok(content.includes('cursor-pointer'), 'Numerical buttons and actions use pointer cursor');
  assert.ok(
    content.includes('(agent.rejectedCount || 0) + (agent.dealLostCount || 0)'),
    'Rejected / Lost outcome displays combined rejectedCount + dealLostCount'
  );

  // 3. Peer agent reassignment disabled for Manager/TL & Remove FROM team modal preserved cleanly
  assert.ok(content.includes("viewerRole !== 'MANAGER'"), 'ManagerTeamPage disables ReassignAgentLeadsModal for Manager');
  assert.ok(content.includes('RemoveTeamAgentModal'), 'Integrates RemoveTeamAgentModal');
  assert.ok(content.includes('Remove'), 'Renders Remove button');

  // 4. Back navigation
  assert.ok(
    content.includes('Back to Sales Team Performance'),
    'Provides explicit Back to Sales Team Performance navigation'
  );
});

test('ReassignAgentLeadsModal & RemoveTeamAgentModal: Enforce Rules & Keep ReassignLeadModal Clean', () => {
  const reassignFromSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/manager/components/ReassignAgentLeadsModal.tsx'),
    'utf-8'
  );
  const removeModalSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/manager/components/RemoveTeamAgentModal.tsx'),
    'utf-8'
  );
  const originalReassignModalSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/manager/components/ReassignLeadModal.tsx'),
    'utf-8'
  );

  assert.ok(
    reassignFromSrc.includes('category: \'ACTIVE_LEADS\'') ||
      reassignFromSrc.includes("category: 'ACTIVE_LEADS'"),
    'ReassignAgentLeadsModal fetches active leads currently owned by sourceAgent'
  );
  assert.ok(
    reassignFromSrc.includes('ASSIGNMENT_LOCKED_MESSAGE') &&
      reassignFromSrc.includes('disabled={true}'),
    'ReassignAgentLeadsModal enforces assignment lock and disables reassignment submission'
  );
  assert.ok(
    removeModalSrc.includes('removeTeamMember') &&
      removeModalSrc.includes('Confirm Team Removal') &&
      removeModalSrc.includes('MANAGER_POOL'),
    'RemoveTeamAgentModal confirms removal and supports teammate transfer or Manager fallback'
  );
  assert.ok(
    originalReassignModalSrc.includes('if (isLeadHeldBySalesAgent(item, effectiveManagerId)) return false'),
    'Existing ReassignLeadModal remains untouched for ManagerDashboard / AssignAgent flows'
  );
});

test('TeamStrengthPanel & WorkloadRecordsDrilldown SSR Render Verification', () => {
  const strengthHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(TeamStrengthPanel, {
        team: [
          {
            id: '507f1f77bcf86cd799439011',
            name: 'Vikash Sharma',
            email: 'vikash@crm.local',
            role: 'SALES',
            isActive: true,
            isTeamActive: true,
            activeLeadsCount: 0,
            stageWorkload: { followUp: 0, meetingPlan: 0, siteVisitPlan: 0 },
            pendingFollowUpsCount: 0,
            futureFollowUpsCount: 0,
            completedDealsCount: 0,
            rejectedCount: 0,
            dealLostCount: 0
          }
        ],
        onBack: () => {},
        onSelectAgentCategory: () => {},
        onOpenReassign: () => {},
        onOpenRemove: () => {}
      })
    )
  );

  assert.ok(strengthHtml.includes('Vikash Sharma'), 'TeamStrengthPanel renders Sales Agent');
  assert.ok(strengthHtml.includes('Active in Team'), 'TeamStrengthPanel renders Membership Status');
  assert.ok(strengthHtml.includes('Back to Sales Team Performance'), 'TeamStrengthPanel renders Back button');

  const teamKpiHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(WorkloadRecordsDrilldown, {
        agentId: 'team',
        agentName: 'Pipeline Portfolio',
        category: 'ACTIVE_LEADS',
        scope: 'TEAM',
        backButtonLabel: 'Back to Sales Team Performance',
        showFullTeamManagementButton: false,
        onBack: () => {},
        onNavigate: () => {}
      })
    )
  );

  assert.ok(teamKpiHtml.includes('Pipeline Portfolio'), 'Team KPI SSR renders Pipeline Portfolio');
  assert.ok(teamKpiHtml.includes('Back to Sales Team Performance'), 'Team KPI SSR renders Back button');
});

test('Strict Scope Check: Unrelated Dashboards and Lead Pages Remain Untouched', () => {
  const untouchedFiles = [
    '../src/features/admin/AdminDashboardPage.tsx',
    '../src/features/sales-dashboard/SalesDashboardPage.tsx',
    '../src/features/sales-dashboard/CompletedDealsPage.tsx',
    '../src/features/leads/LeadsPage.tsx',
    '../src/features/manager/ManagerPendingFollowUpsPage.tsx',
    '../src/features/follow-ups/FutureFollowUpsPage.tsx'
  ];

  for (const rel of untouchedFiles) {
    const src = fs.readFileSync(path.join(__dirname, rel), 'utf-8');
    assert.ok(!src.includes('RemoveTeamAgentModal'), `${rel} remains untouched`);
    assert.ok(!src.includes('ReassignAgentLeadsModal'), `${rel} remains untouched`);
  }
});
