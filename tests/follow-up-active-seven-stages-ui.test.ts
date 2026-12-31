import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import {
  ALL_ACTIVE_CURRENT_STAGES,
  PendingStageAgentBreakdown,
} from '../src/features/manager/components/PendingStageAgentBreakdown.js';
import {
  FUTURE_STAGE_CARD_DEFINITIONS,
  FutureFollowUpMatrixTable,
} from '../src/features/follow-ups/components/FutureFollowUpMatrixTable.js';
import { SalesFollowUpManager } from '../src/features/sales-dashboard/components/SalesFollowUpManager.js';
import type { ManagerPendingStageGroup, SalesFollowUpScheduleData } from '../src/types/enquiry.types.js';

const CLIENT_ROOT = path.resolve(import.meta.dirname, '..');
const readSrc = (rel: string) => fs.readFileSync(path.join(CLIENT_ROOT, 'src', rel), 'utf8');

test('PendingStageAgentBreakdown renders exact 7 Current Stage cards in 4+3 desktop grid', () => {
  const stages: ManagerPendingStageGroup[] = ALL_ACTIVE_CURRENT_STAGES.map((def, idx) => ({
    ...def,
    totalPending: idx + 1,
    agents: [{ agentId: 'a1', agentName: 'Agent One', pendingCount: idx + 1 }],
  }));

  const html = renderToStaticMarkup(
    React.createElement(PendingStageAgentBreakdown, {
      totalOverdueCount: 28,
      stages,
      agentBreakdown: stages.map((s) => ({
        stageKey: s.stageKey,
        stageLabel: s.stageLabel,
        stageCategory: s.stageCategory,
        agentId: 'a1',
        agentName: 'Agent One',
        pendingCount: s.totalPending,
      })),
      onSelectFilter: () => {},
    })
  );

  assert.ok(html.includes('Pending Follow-ups — Current Stage Breakdown'));
  assert.ok(html.includes('Overdue leads grouped by current sales stage and assigned employee.'));
  assert.ok(html.includes('Pending Follow-up Summary Across 7 Current Stages'));
  assert.ok(html.includes('grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3'));

  const expectedLabels = [
    'Connected &amp; Discussed',
    'Details Shared',
    'Meeting Planned',
    'Meeting Done',
    'Site Visit Planned',
    'Site Visit Done',
    'Negotiation',
  ];
  let prevIdx = -1;
  for (const label of expectedLabels) {
    const idx = html.indexOf(label);
    assert.ok(idx > prevIdx, `Expected stage card in order: ${label}`);
    prevIdx = idx;
  }

  for (const forbidden of [
    'pending-stage-summary-NO_ANSWER',
    'pending-stage-summary-CALL_BACK_REQUESTED',
    'pending-stage-summary-SWITCHED_OFF',
    'pending-stage-summary-NEW_LEAD',
    'pending-stage-summary-DEAL_DONE',
    'pending-stage-summary-REJECTED',
    'latest relevant interaction stage',
  ]) {
    assert.ok(!html.includes(forbidden), `Forbidden element must not render: ${forbidden}`);
  }
});

test('PendingStageAgentBreakdown surfaces missing API breakdown instead of fabricating fake zeros', () => {
  const html = renderToStaticMarkup(
    React.createElement(PendingStageAgentBreakdown, {
      totalOverdueCount: 5,
      stages: [],
      agentBreakdown: [],
      isLoading: false,
      onSelectFilter: () => {},
    })
  );
  assert.ok(html.includes('Stage-wise breakdown data is unavailable from the server response'));
  assert.ok(html.includes('>—<'));
});

test('FutureFollowUpMatrixTable renders exact 7 Current Stage cards in 4+3 desktop grid', () => {
  assert.equal(FUTURE_STAGE_CARD_DEFINITIONS.length, 7);
  const html = renderToStaticMarkup(
    React.createElement(FutureFollowUpMatrixTable, {
      counts: {
        noAnswer: 0,
        callBackRequested: 0,
        connected: 2,
        detailsShared: 1,
        meetingPlanned: 3,
        meetingDone: 0,
        siteVisitPlanned: 1,
        siteVisitDone: 0,
        negotiation: 4,
      },
      totalFutureCount: 11,
      businessTimezone: 'Asia/Kolkata',
      onCellClick: () => {},
    })
  );

  assert.ok(html.includes('Future Follow-ups — Current Stage Breakdown'));
  assert.ok(html.includes('grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3'));
  for (const forbidden of ['future-stage-card-no_answer', 'future-stage-card-call_back_requested', 'future-stage-card-new_lead', 'future-stage-card-deal_done']) {
    assert.ok(!html.includes(forbidden), `Forbidden future card must not render: ${forbidden}`);
  }
});

test('SalesFollowUpManager renders exact 7 Current Stage cards for Pending, Today, and Future across all roles', () => {
  const empty7 = {
    connected: 1,
    detailsShared: 0,
    meetingPlanned: 2,
    meetingDone: 0,
    siteVisitPlanned: 0,
    siteVisitDone: 0,
    negotiation: 1,
  };
  const schedule: SalesFollowUpScheduleData = {
    businessTimezone: 'Asia/Kolkata',
    evaluatedAt: '2026-12-31T06:30:00.000Z',
    counts: { pending: 4, today: 4, future: 4 },
    activeCurrentStageCounts: {
      pending: empty7,
      today: empty7,
      future: empty7,
      totals: { pending: 4, today: 4, future: 4 },
    },
    pending: [],
    today: [],
    future: [],
  };

  for (const role of ['ADMIN', 'MANAGER', 'TEAM_LEADER', 'SALES'] as const) {
    const html = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(SalesFollowUpManager, {
          schedule,
          viewerRole: role,
          onRefresh: () => {},
        })
      )
    );
    assert.ok(html.includes('grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5'), `${role} uses 4+3 grid`);
    for (const forbidden of ['no_answer', 'call_back_requested', 'deal_done']) {
      assert.ok(!html.includes(`followup-count-pending-${forbidden}`), `${role} pending excludes ${forbidden}`);
      assert.ok(!html.includes(`followup-count-today-${forbidden}`), `${role} today excludes ${forbidden}`);
      assert.ok(!html.includes(`followup-count-future-${forbidden}`), `${role} future excludes ${forbidden}`);
    }
  }
});

test('Pending follow-up pages use All 7 Stages dropdown and display Current Stage and Latest Interaction separately', () => {
  for (const file of [
    'features/follow-ups/PendingFollowUpsPage.tsx',
    'features/manager/ManagerPendingFollowUpsPage.tsx',
  ]) {
    const src = readSrc(file);
    assert.ok(src.includes('<option value="">All 7 Stages</option>'), `${file} uses All 7 Stages`);
    assert.ok(!src.includes('<option value="NO_ANSWER">'), `${file} removes NO_ANSWER stage option`);
    assert.ok(!src.includes('<option value="CALL_BACK_REQUESTED">'), `${file} removes CALL_BACK_REQUESTED stage option`);
    assert.ok(src.includes('Current Stage:'), `${file} renders Current Stage label separately`);
    assert.ok(src.includes('Latest Interaction:'), `${file} renders Latest Interaction label separately`);
  }
});
