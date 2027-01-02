import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CALENDAR_COLORS,
  buildMonthGrid,
  getMonthRange,
  getWeekRangeMondayToSunday,
  shiftMonth,
} from '../src/features/calendar/calendarUtils.js';
import { resolveHeaderBreadcrumb } from '../src/components/layout/AppHeader.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test('Calendar Sidebar: Exactly one Calendar item per role using CalendarDays icon', () => {
  const sidebar = fs.readFileSync(
    path.join(__dirname, '../src/components/layout/AppSidebar.tsx'),
    'utf-8',
  );
  assert.ok(sidebar.includes('CalendarDays'), 'Imports CalendarDays icon');
  const expectedPaths = [
    '/sales/calendar',
    '/admin/calendar',
    '/manager/calendar',
    '/team-leader/calendar',
    '/marketing-manager/calendar',
  ];
  for (const p of expectedPaths) {
    const matches = sidebar.match(new RegExp(`path: "${p}"`, 'g')) || [];
    assert.equal(matches.length, 1, `Expected exactly 1 sidebar item for ${p}`);
  }
});

test('Calendar Routes & Breadcrumbs: All 5 protected routes registered and resolved', () => {
  const routes = fs.readFileSync(
    path.join(__dirname, '../src/routes/AppRoutes.tsx'),
    'utf-8',
  );
  const expected = [
    { route: 'admin/calendar', url: '/admin/calendar', root: 'Admin' },
    { route: 'manager/calendar', url: '/manager/calendar', root: 'Sales' },
    { route: 'team-leader/calendar', url: '/team-leader/calendar', root: 'Sales' },
    { route: 'sales/calendar', url: '/sales/calendar', root: 'Sales' },
    { route: 'marketing-manager/calendar', url: '/marketing-manager/calendar', root: 'Marketing Manager' },
  ];
  for (const item of expected) {
    assert.ok(routes.includes(`path="${item.route}"`), `Route ${item.route} registered`);
    assert.deepEqual(resolveHeaderBreadcrumb(item.url), [item.root, 'Calendar']);
  }
});

test('Calendar Date Math: Leap years, 28/29/30/31-day months, Dec-Jan transition, Mon-Sun alignment', () => {
  assert.equal(getMonthRange(2024, 2).daysInMonth, 29);
  assert.equal(getMonthRange(2026, 2).daysInMonth, 28);
  assert.equal(getMonthRange(2026, 4).daysInMonth, 30);
  assert.equal(getMonthRange(2026, 12).daysInMonth, 31);

  assert.deepEqual(shiftMonth(2026, 12, 1), { year: 2027, month: 1 });
  assert.deepEqual(shiftMonth(2027, 1, -1), { year: 2026, month: 12 });

  const decGrid = buildMonthGrid(2026, 12);
  assert.equal(decGrid.length % 7, 0);
  assert.equal(decGrid[0].weekdayIndex, 0); // Monday
  assert.equal(decGrid[decGrid.length - 1].weekdayIndex, 6); // Sunday
  assert.equal(decGrid.filter((c) => c.isCurrentMonth).length, 31);

  const febLeapGrid = buildMonthGrid(2024, 2);
  assert.equal(febLeapGrid.filter((c) => c.isCurrentMonth).length, 29);

  const wk = getWeekRangeMondayToSunday('2026-12-31'); // Thu
  assert.equal(wk.startDate, '2026-12-28'); // Mon
  assert.equal(wk.endDate, '2027-01-03'); // Sun
  assert.equal(wk.days.length, 7);
});

test('Calendar Mandatory Colours & 5 KPI Cards: New Leads Purple, Future GREEN, no Meeting/Site Visit KPI cards', () => {
  assert.equal(CALENDAR_COLORS.newLeads.text, '#7C3AED');
  assert.equal(CALENDAR_COLORS.newLeads.bg, '#F5F3FF');
  assert.equal(CALENDAR_COLORS.newLeads.border, '#DDD6FE');

  assert.equal(CALENDAR_COLORS.pending.text, '#DC2626');
  assert.equal(CALENDAR_COLORS.pending.bg, '#FEF2F2');
  assert.equal(CALENDAR_COLORS.pending.border, '#FECACA');

  assert.equal(CALENDAR_COLORS.today.text, '#2563EB');
  assert.equal(CALENDAR_COLORS.today.bg, '#EFF6FF');
  assert.equal(CALENDAR_COLORS.today.border, '#BFDBFE');

  assert.equal(CALENDAR_COLORS.future.text, '#15803D');
  assert.equal(CALENDAR_COLORS.future.bg, '#F0FDF4');
  assert.equal(CALENDAR_COLORS.future.border, '#BBF7D0');

  assert.equal(CALENDAR_COLORS.completed.text, '#475569');
  assert.equal(CALENDAR_COLORS.completed.bg, '#F1F5F9');
  assert.equal(CALENDAR_COLORS.completed.border, '#CBD5E1');

  const kpiSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/calendar/components/CalendarSummaryCards.tsx'),
    'utf-8',
  );
  assert.ok(kpiSrc.includes('lg:grid-cols-5'), '5 equal-width KPI cards on desktop');
  assert.ok(kpiSrc.includes("label: 'New Leads'"), 'Has New Leads KPI card');
  assert.ok(kpiSrc.includes('UserPlus'), 'Uses UserPlus icon for New Leads');
  assert.ok(!kpiSrc.includes('Meetings Planned'), 'Removed standalone Meetings Planned KPI card');
  assert.ok(!kpiSrc.includes('Site Visits Planned'), 'Removed standalone Site Visits Planned KPI card');
});

test('Calendar Manual Refresh Only: No polling, setInterval, focus, visibilitychange, or socket auto-refetch', () => {
  const pageSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/calendar/FollowUpCalendarPage.tsx'),
    'utf-8',
  );
  assert.ok(!pageSrc.includes('setInterval'), 'No setInterval polling');
  assert.ok(!pageSrc.includes('addEventListener("focus"'), 'No window focus refetch');
  assert.ok(!pageSrc.includes("addEventListener('focus'"), 'No window focus refetch');
  assert.ok(!pageSrc.includes('visibilitychange'), 'No visibilitychange refetch');
  assert.ok(!pageSrc.includes('crm:notification-refresh'), 'No notification auto-refetch');
  assert.ok(!pageSrc.includes('nueways:reconnected'), 'No reconnect auto-refetch');
  assert.ok(pageSrc.includes('data-testid="calendar-scope-team"'), 'Has All Team tab');
  assert.ok(pageSrc.includes('data-testid="calendar-scope-my"'), 'Has My tab');
  assert.ok(pageSrc.includes('CalendarCurrentStageOverview'), 'Includes Current Stage Overview');
  assert.ok(pageSrc.includes("'ALL_RECORDS'"), 'Defaults to All Records');
});

test('Calendar Current Stage Overview: 10 stages, 5x2 grid, Current/Historical toggle, 4-row cell cap', () => {
  const ovSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/calendar/components/CalendarCurrentStageOverview.tsx'),
    'utf-8',
  );
  assert.ok(ovSrc.includes('lg:grid-cols-5'), '5-column 2-row stage overview grid');
  assert.ok(ovSrc.includes('calendar-stage-mode-current'), 'Has Current Stage toggle');
  assert.ok(ovSrc.includes('calendar-stage-mode-historical'), 'Has Historical Stage toggle');
  assert.ok(ovSrc.includes('Rejection Reasons'), 'Has Rejected sub-reason drill-down');

  const gridSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/calendar/components/CalendarMonthGrid.tsx'),
    'utf-8',
  );
  assert.ok(gridSrc.includes('sortedStages.slice(0, 4)'), 'Caps visible stage rows to 4');
  assert.ok(gridSrc.includes('+{extraStageCount} more'), 'Shows clickable +N more link');
});
