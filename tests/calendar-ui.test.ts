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
import {
  computeFollowUpCountdownState,
  formatCountdownDuration,
  formatIstDigitalClockParts,
  parseIstScheduledUtcMs,
} from '../src/features/calendar/hooks/useCalendarClock.js';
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
  assert.ok(ovSrc.includes('calendar-stage-clear-btn'), 'Has Clear Selection filter badge');

  const gridSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/calendar/components/CalendarMonthGrid.tsx'),
    'utf-8',
  );
  assert.ok(gridSrc.includes('sortedStages.slice(0, 4)'), 'Caps visible stage rows to 4');
  assert.ok(gridSrc.includes('+{extraStageCount} more'), 'Shows clickable +N more link');
  assert.ok(gridSrc.includes('Badge = unique leads'), 'Legend & tooltip clarify unique leads vs tasks');
  assert.ok(gridSrc.includes('sticky top-0'), 'Weekday header stays sticky while scrolling');
  assert.ok(!gridSrc.includes('P:{bucket'), 'Replaced cryptic P: abbreviation');
  assert.ok(!gridSrc.includes('Done:{bucket'), 'Replaced cryptic Done: abbreviation');
});

test('Calendar UX Redesign: Drawer, single-pass bundle, completed Excel export, no 01-10 numbering, accessible buttons', () => {
  const pageSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/calendar/FollowUpCalendarPage.tsx'),
    'utf-8',
  );
  assert.ok(pageSrc.includes('calendar-date-drawer'), 'Includes desktop right-side date drawer');
  assert.ok(pageSrc.includes('calendar-drawer-close'), 'Includes drawer close button');
  assert.ok(pageSrc.includes("e.key === 'Escape'"), 'Drawer closes on Escape');
  assert.ok(pageSrc.includes('calendarService.getBundle'), 'Uses single-pass /calendar/bundle');
  assert.ok(!pageSrc.includes("statusFilter !== 'COMPLETED'"), 'No longer strips COMPLETED from Excel export');

  const ovSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/calendar/components/CalendarCurrentStageOverview.tsx'),
    'utf-8',
  );
  assert.ok(!ovSrc.includes("padStart(2, '0')"), 'Removed unnecessary 01-10 numbering');

  const kpiSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/calendar/components/CalendarSummaryCards.tsx'),
    'utf-8',
  );
  assert.ok(!kpiSrc.includes('ring-[#0F172A]'), 'Removed heavy black selected border');
  assert.ok(kpiSrc.includes('aria-pressed={isActive}'), 'KPI cards expose accessible selected state');

  const stageBdSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/calendar/components/CalendarStageBreakdownView.tsx'),
    'utf-8',
  );
  assert.ok(!stageBdSrc.includes('role="button"'), 'Replaced nested role=button spans with native buttons');
});

test('Calendar IST Digital Clock & Live Follow-up Countdown Timer: Exact math, boundaries, and zero negative values', () => {
  // 2027-01-02 14:41:35 IST = 2027-01-02T09:11:35.000Z
  const nowMs = Date.parse('2027-01-02T09:11:35.000Z');
  const parts = formatIstDigitalClockParts(nowMs);
  assert.equal(parts.hh, '02');
  assert.equal(parts.mm, '41');
  assert.equal(parts.ss, '35');
  assert.equal(parts.ampm, 'PM');
  assert.equal(parts.dateKey, '2027-01-02');
  assert.ok(parts.dateLine.includes('Saturday'));
  assert.ok(parts.dateLine.includes('2027'));

  // IST scheduled time parser
  assert.equal(
    parseIstScheduledUtcMs('2027-01-02', '02:45 PM', false),
    Date.parse('2027-01-02T09:15:00.000Z'),
  );
  assert.equal(parseIstScheduledUtcMs('2027-01-02', 'Anytime', false), null);
  assert.equal(parseIstScheduledUtcMs('2027-01-02', '02:45 PM', true), null);
  assert.equal(parseIstScheduledUtcMs('2027-01-02', '—', false), null);

  // OVERDUE: scheduled 12:09:20 PM IST vs 02:41:35 PM IST
  const overdue = computeFollowUpCountdownState({
    scheduledDate: '2027-01-02', scheduledTime: '12:09 PM', followUpStatus: 'PENDING', nowMs,
  });
  assert.equal(overdue.kind, 'OVERDUE');
  assert.equal(overdue.label, 'Overdue by 02:32:35');

  // DUE_SOON: <= 5 minutes remaining (02:45 PM = 03m 25s away)
  const dueSoon = computeFollowUpCountdownState({
    scheduledDate: '2027-01-02', scheduledTime: '02:45 PM', followUpStatus: 'TODAY', nowMs,
  });
  assert.equal(dueSoon.kind, 'DUE_SOON');
  assert.equal(dueSoon.label, 'Due in 00:03:25');

  // TODAY: > 5 minutes remaining on same IST day (04:07 PM)
  const today = computeFollowUpCountdownState({
    scheduledDate: '2027-01-02', scheduledTime: '04:07 PM', followUpStatus: 'TODAY', nowMs,
  });
  assert.equal(today.kind, 'TODAY');
  assert.equal(today.label, 'Due in 01:25:25');

  // FUTURE: multi-day countdown includes days (2027-01-04 06:56 PM)
  const future = computeFollowUpCountdownState({
    scheduledDate: '2027-01-04', scheduledTime: '06:56 PM', followUpStatus: 'FUTURE', nowMs,
  });
  assert.equal(future.kind, 'FUTURE');
  assert.equal(future.label, 'Due in 02d 04:14:25');

  // COMPLETED: stops countdown & preserves completion time
  const completed = computeFollowUpCountdownState({
    scheduledDate: '2027-01-02', scheduledTime: '10:00 AM', followUpStatus: 'COMPLETED',
    actualActivityTime: '10:12 AM', nowMs,
  });
  assert.equal(completed.kind, 'COMPLETED');
  assert.equal(completed.label, 'Completed · 10:12 AM');

  // ANYTIME & CANCELLED/SUPERSEDED
  assert.equal(
    computeFollowUpCountdownState({ scheduledDate: '2027-01-02', scheduledTime: 'Anytime', isAnytime: true, followUpStatus: 'TODAY', nowMs }).kind,
    'ANYTIME',
  );
  assert.equal(
    computeFollowUpCountdownState({ scheduledDate: '2027-01-02', scheduledTime: '04:00 PM', followUpStatus: 'TODAY', taskStatus: 'CANCELLED', nowMs }).kind,
    'NONE',
  );
  assert.equal(formatCountdownDuration(-999), '00:00:00', 'Never outputs negative durations');
});

test('Calendar Mobile UX Redesign: 2+3 KPI grid, shared clock store, 5-col Day tabs, aria-live off, no per-card interval', () => {
  const kpiSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/calendar/components/CalendarSummaryCards.tsx'),
    'utf-8',
  );
  assert.ok(kpiSrc.includes('grid-cols-6'), 'Mobile 2+3 grid (zero horizontal scrolling)');
  assert.ok(kpiSrc.includes('col-span-3 lg:col-span-1'), 'First row 2 equal cards on mobile');
  assert.ok(kpiSrc.includes('col-span-2 lg:col-span-1'), 'Second row 3 equal cards on mobile');
  assert.ok(!kpiSrc.includes('overflow-x-auto'), 'Removed horizontal scroll on KPI cards');

  const clockSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/calendar/components/CalendarDigitalClock.tsx'),
    'utf-8',
  );
  assert.ok(clockSrc.includes('aria-live="off"'), 'Clock silent to screen readers');
  assert.ok(clockSrc.includes('React.memo'), 'Clock isolated via React.memo');

  const badgeSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/calendar/components/FollowUpCountdownBadge.tsx'),
    'utf-8',
  );
  assert.ok(badgeSrc.includes('aria-live="off"'), 'Countdown silent to screen readers');
  assert.ok(!badgeSrc.includes('setInterval'), 'Zero per-card setInterval timers');

  const pageSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/calendar/FollowUpCalendarPage.tsx'),
    'utf-8',
  );
  assert.ok(pageSrc.includes('CalendarDigitalClock'), 'Renders digital clock');
  assert.ok(pageSrc.includes('grid-cols-5'), '5-column unclipped mobile Day-view tabs');
  assert.ok(pageSrc.includes('order-6 lg:order-5'), 'Stage Overview placed below Month Grid on mobile');

  const ovSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/calendar/components/CalendarCurrentStageOverview.tsx'),
    'utf-8',
  );
  assert.ok(ovSrc.includes('window.innerWidth < 1024'), 'Stage Overview collapsed by default on mobile/tablet');
});

test('Calendar Toolbar Clock, Total Open Follow-ups KPI, 10-card Overview & Back Navigation', () => {
  const kpiSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/calendar/components/CalendarSummaryCards.tsx'),
    'utf-8',
  );
  assert.ok(kpiSrc.includes("label: 'Total Open Follow-ups'"), 'Renamed Total Outstanding to Total Open Follow-ups');
  assert.ok(!kpiSrc.includes("label: 'Deal Lost'"), 'No Deal Lost top KPI card');
  assert.ok(!kpiSrc.includes("label: 'Rejected'"), 'No Rejected top KPI card');

  const clockSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/calendar/components/CalendarDigitalClock.tsx'),
    'utf-8',
  );
  assert.ok(!clockSrc.includes('dateLine'), 'Removed redundant date line from compact toolbar clock');
  assert.ok(clockSrc.includes('h-9'), 'Compact 36px toolbar clock height');

  const pageSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/calendar/FollowUpCalendarPage.tsx'),
    'utf-8',
  );
  assert.ok(pageSrc.includes('lg:grid-cols-[1fr_auto_1fr]'), 'Toolbar puts compact clock in center column');
  assert.ok(!pageSrc.includes('<CalendarDigitalClock className="order-2" />'), 'Removed full-width clock bar');
  assert.ok(pageSrc.includes('calendar-back-to-calendar-btn'), 'Top-level Back to Calendar button in drill-down');
  assert.ok(pageSrc.includes('calendar-clear-selection-btn'), 'Clear Selection button in drill-down');
  assert.ok(pageSrc.includes('calendar-drawer-back-btn'), 'Back button in Date Details Drawer');
  assert.ok(pageSrc.includes("{ key: 'DEAL_LOST', label: 'Deal Lost' }"), 'Deal Lost in 10-card overview');
  assert.ok(pageSrc.includes("{ key: 'NOT_INTERESTED', label: 'Not Interested' }"), 'Not Interested in 10-card overview');
  assert.ok(pageSrc.includes("useState<CalendarDetailTab>('time')"), 'Defaults detail tab to Time-wise Schedule');
  assert.ok(pageSrc.includes('Time-wise Schedule'), 'Explicitly labels Time-wise Schedule tab');

  const ovSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/calendar/components/CalendarCurrentStageOverview.tsx'),
    'utf-8',
  );
  assert.ok(ovSrc.includes('APPROVED_OVERVIEW_ORDER'), 'Defensively enforces exact 10 approved stage cards');
  assert.ok(ovSrc.includes('hasLegacyApiResponse'), 'Detects stale backend stage response instead of showing fake zeros');

  const schedSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/calendar/components/CalendarTimeScheduleView.tsx'),
    'utf-8',
  );
  assert.ok(schedSrc.includes('calendar-unscheduled-group'), 'Renders separate Unscheduled group');
});
