/**
 * Neuways CRM - Follow-up Outcome & Next Follow-up Date/Time Display UI Tests
 *
 * Verifies:
 * 1. New Lead Creation: renders `New Lead` badge, actual MongoDB creation date & time in Asia/Kolkata
 *    (e.g., `Created today`, `09 Dec, 10:30 AM`), zero fake follow-up date, zero hardcoded time,
 *    and never uses last activity as creation date.
 * 2. Updated Lead (no future callback): renders latest saved interaction outcome, Journey Progress %,
 *    and actual `Last activity: DD Mon, hh:mm AM/PM` in Asia/Kolkata (never lead creation date).
 * 3. Scheduled Next Follow-up: renders `Next: DD Mon, hh:mm AM/PM` clearly separated from
 *    `Last activity: DD Mon, hh:mm AM/PM`.
 * 4. Timezone rules: handles today, yesterday, older dates, and 24h -> 12h clock conversion
 *    strictly in Asia/Kolkata across Sales, Manager, Team Leader, and Admin tables.
 */

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { api } from '../src/services/api.js';
import { AuthContext } from '../src/context/AuthContext.js';
import { NewLeadTable } from '../src/features/sales-dashboard/components/NewLeadTable.js';
import type { NewLeadItem } from '../src/features/sales-dashboard/types/dashboard.types.js';
import {
  formatCrmCreatedDisplay,
  formatCrmLastActivityLabel,
  formatCrmNextFollowUpLabel,
  formatCrmTimestampParts,
  getCrmDateKey,
} from '../src/utils/followUpOutcome.js';
import { matchesTableFilters } from '../src/features/sales-dashboard/utils/dashboardFilters.js';

after(() => {
  (api as { authChannel?: BroadcastChannel | null }).authChannel?.close?.();
});

const CLIENT_SRC = path.resolve(import.meta.dirname, '../src');

function readClientFile(relPath: string): string {
  return fs.readFileSync(path.join(CLIENT_SRC, relPath), 'utf8');
}

function makeAuthValue(role: 'ADMIN' | 'MANAGER' | 'TEAM_LEADER' | 'SALES') {
  return {
    user: { id: `user-${role.toLowerCase()}`, name: `${role} User`, email: `${role}@crm.local`, role },
    isAuthenticated: true,
    isLoading: false,
    login: async () => ({ success: true }),
    logout: async () => {},
  };
}

function buildIstIsoFromOffset(daysOffset: number, istHour24: number, istMinute: number): string {
  const todayKey = getCrmDateKey(new Date(), 'Asia/Kolkata')!;
  const [y, m, d] = todayKey.split('-').map((n) => parseInt(n, 10));
  const targetUtcMidnight = Date.UTC(y, m - 1, d + daysOffset, 0, 0, 0, 0);
  // IST is UTC+05:30 (330 minutes ahead)
  const istOffsetMs = (5 * 60 + 30) * 60 * 1000;
  const targetMs = targetUtcMidnight - istOffsetMs + (istHour24 * 60 + istMinute) * 60 * 1000;
  return new Date(targetMs).toISOString();
}

function expectedIstDayMonth(daysOffset: number): string {
  const iso = buildIstIsoFromOffset(daysOffset, 10, 0);
  return formatCrmTimestampParts(iso, 'Asia/Kolkata')!.dayMonthLabel;
}

test('Timezone Formatters: Asia/Kolkata creation, interaction, yesterday/older dates & 12h schedule normalization', () => {
  const createdTodayIso = buildIstIsoFromOffset(0, 10, 30); // 10:30 AM IST today
  const createdToday = formatCrmCreatedDisplay(createdTodayIso);
  assert.ok(createdToday);
  assert.equal(createdToday.statusLabel, 'Created today');
  assert.equal(createdToday.dateTimeLabel, `${expectedIstDayMonth(0)}, 10:30 AM`);

  const createdYesterdayIso = buildIstIsoFromOffset(-1, 16, 15); // 04:15 PM IST yesterday
  const createdYesterday = formatCrmCreatedDisplay(createdYesterdayIso);
  assert.ok(createdYesterday);
  assert.equal(createdYesterday.statusLabel, 'Created yesterday');
  assert.equal(createdYesterday.dateTimeLabel, `${expectedIstDayMonth(-1)}, 04:15 PM`);

  const createdOlderIso = buildIstIsoFromOffset(-5, 9, 5); // 09:05 AM IST 5 days ago
  const createdOlder = formatCrmCreatedDisplay(createdOlderIso);
  assert.ok(createdOlder);
  assert.equal(createdOlder.statusLabel, `Created ${expectedIstDayMonth(-5)}`);
  assert.equal(createdOlder.dateTimeLabel, `${expectedIstDayMonth(-5)}, 09:05 AM`);

  const fixedDec9Morning = '2026-12-09T05:00:00.000Z'; // 10:30 AM IST
  const fixedDec9Update = '2026-12-09T06:15:00.000Z'; // 11:45 AM IST
  assert.equal(formatCrmTimestampParts(fixedDec9Morning)?.dateTimeLabel, '09 Dec, 10:30 AM');
  assert.equal(formatCrmLastActivityLabel(fixedDec9Update), '09 Dec, 11:45 AM');
  assert.equal(formatCrmNextFollowUpLabel('2026-12-10T00:00:00.000Z', '10:30'), '10 Dec, 10:30 AM');
  assert.equal(formatCrmNextFollowUpLabel('2026-12-10', '15:45'), '10 Dec, 03:45 PM');
});

test('NewLeadTable Follow-up Outcome & Next Follow-up Column: All 3 lifecycle cases across Sales, Manager, TL & Admin', () => {
  const createdTodayIso = buildIstIsoFromOffset(0, 10, 30); // Today 10:30 AM IST
  const updatedTodayIso = buildIstIsoFromOffset(0, 11, 45); // Today 11:45 AM IST
  const tomorrowKey = getCrmDateKey(buildIstIsoFromOffset(1, 10, 0), 'Asia/Kolkata')!;
  const todayDayMonth = expectedIstDayMonth(0);
  const tomorrowDayMonth = expectedIstDayMonth(1);

  const sampleRows: NewLeadItem[] = [
    // Case 1: Brand-new lead created today with NO interaction outcome/activity (even if legacy fake date existed)
    {
      id: 'case-1-new',
      srNo: '01',
      name: 'Brand New Lead',
      initials: 'BN',
      avatarColor: 'bg-blue-100 text-brand-primary',
      mobile: '9876500001',
      price: '₹80L',
      remark: 'New inbound inquiry',
      isMockData: false,
      createdAt: createdTodayIso,
      updatedAt: updatedTodayIso,
      status: 'ACTIVE',
      currentStage: 'FOLLOW_UP',
      assignedTo: { id: 'sales-1', name: 'Vikram Singh', role: 'SALES' },
      nextFollowUpDate: createdTodayIso, // Guard test: must NEVER surface fake follow-up on New Lead
      nextFollowUpTime: '06:00 PM',
    },
    // Case 2: Updated today (Connected & Discussed, 10%, NO future callback scheduled)
    {
      id: 'case-2-updated',
      srNo: '02',
      name: 'Updated No Next',
      initials: 'UN',
      avatarColor: 'bg-emerald-100 text-emerald-700',
      mobile: '9876500002',
      price: '₹95L',
      remark: 'Discussed floor plan today',
      isMockData: false,
      createdAt: buildIstIsoFromOffset(-2, 9, 0),
      updatedAt: updatedTodayIso,
      lastFollowUpOutcome: 'CONNECTED',
      lastFollowUpAt: updatedTodayIso,
      journeyProgress: 10,
      journeyProgressStage: 'Connected & Discussed',
      status: 'ACTIVE',
      currentStage: 'FOLLOW_UP',
      assignedTo: { id: 'sales-1', name: 'Vikram Singh', role: 'SALES' },
    },
    // Case 3: Updated today AND scheduled future follow-up tomorrow 10:30 AM
    {
      id: 'case-3-scheduled',
      srNo: '03',
      name: 'Scheduled Callback',
      initials: 'SC',
      avatarColor: 'bg-indigo-100 text-indigo-700',
      mobile: '9876500003',
      price: '₹1.2Cr',
      remark: 'Send revised pricing sheet tomorrow morning',
      isMockData: false,
      createdAt: buildIstIsoFromOffset(-3, 9, 0),
      updatedAt: updatedTodayIso,
      lastFollowUpOutcome: 'CONNECTED',
      lastFollowUpAt: updatedTodayIso,
      nextFollowUpDate: `${tomorrowKey}T00:00:00.000Z`,
      nextFollowUpTime: '10:30',
      journeyProgress: 10,
      journeyProgressStage: 'Connected & Discussed',
      status: 'ACTIVE',
      currentStage: 'FOLLOW_UP',
      assignedTo: { id: 'sales-1', name: 'Vikram Singh', role: 'SALES' },
    },
  ];

  for (const role of ['SALES', 'MANAGER', 'TEAM_LEADER', 'ADMIN'] as const) {
    const html = renderToStaticMarkup(
      React.createElement(
        AuthContext.Provider,
        { value: makeAuthValue(role) as any },
        React.createElement(NewLeadTable, {
          title: 'New Leads',
          leads: sampleRows,
          hideAgentFilter: role === 'SALES',
          onFollowUpClick: () => {},
          onAssignLeadClick: role === 'SALES' ? undefined : () => {},
          onShowNotice: () => {},
        })
      )
    );

    // Case 1 assertions
    assert.ok(html.includes('>New Lead<'), `${role}: renders New Lead badge`);
    assert.ok(html.includes('Created today'), `${role}: renders Created today label`);
    assert.ok(html.includes(`${todayDayMonth}, 10:30 AM`), `${role}: renders actual creation time in Asia/Kolkata`);
    assert.equal(html.includes('06:00 PM'), false, `${role}: never displays hardcoded 06:00 PM initial task time`);

    // Case 2 assertions
    assert.ok(html.includes('Connected &amp; Discussed') || html.includes('Connected & Discussed'));
    assert.ok(html.includes('Journey 10% · Connected &amp; Discussed') || html.includes('Journey 10% · Connected & Discussed'));
    assert.ok(html.includes(`Last activity: ${todayDayMonth}, 11:45 AM`), `${role}: renders Last activity with timestamp`);

    // Case 3 assertions
    assert.ok(html.includes(`Next: ${tomorrowDayMonth}, 10:30 AM`), `${role}: renders explicit Next scheduled date & time`);
  }
});

test('Timezone & Filter Consistency: Overdue check uses Asia/Kolkata date key cleanly', () => {
  const yesterdayKey = getCrmDateKey(buildIstIsoFromOffset(-1, 10, 0), 'Asia/Kolkata')!;
  const todayKey = getCrmDateKey(buildIstIsoFromOffset(0, 10, 0), 'Asia/Kolkata')!;

  const overdueLead: NewLeadItem = {
    id: 'l-overdue',
    srNo: '01',
    name: 'Overdue',
    initials: 'OV',
    avatarColor: '',
    mobile: '9876543210',
    price: '',
    remark: '',
    isMockData: false,
    nextFollowUpDate: `${yesterdayKey}T00:00:00.000Z`,
  };
  const todayLead: NewLeadItem = {
    ...overdueLead,
    id: 'l-today',
    nextFollowUpDate: `${todayKey}T00:00:00.000Z`,
  };

  const overdueFilter = { stage: 'ALL', status: 'ALL', agent: 'ALL', followUp: 'OVERDUE', outcome: 'ALL' };
  assert.equal(matchesTableFilters(overdueLead, overdueFilter), true);
  assert.equal(matchesTableFilters(todayLead, overdueFilter), false);

  const formSrc = readClientFile('features/sales-dashboard/components/FollowUpUpdateForm.tsx');
  assert.ok(
    formSrc.includes('nextFollowUpDate: updatedLead.nextFollowUpDate ?? undefined'),
    'Clears stale nextFollowUpDate in snapshot when follow-up completes without rescheduling'
  );
  const unassignedSrc = readClientFile('features/leads/components/UnassignedLeadTable.tsx');
  assert.ok(unassignedSrc.includes('formatCrmTimestampParts'), 'UnassignedLeadTable formats creation date/time in Asia/Kolkata');
  const leadsPageSrc = readClientFile('features/leads/LeadsPage.tsx');
  assert.ok(leadsPageSrc.includes('formatCrmNextFollowUpLabel'), 'LeadsPage CSV export uses Asia/Kolkata CRM formatter');
});
