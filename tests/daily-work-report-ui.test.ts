/**
 * Neuways CRM - Daily Work Report UI, Sidebar, Routing & Mobile Responsiveness Tests
 *
 * Verifies:
 *  1. AppSidebar adds "Daily Work Report" with ClipboardList icon for ADMIN, MANAGER, TEAM_LEADER & SALES
 *  2. AppHeader registers "Daily Work Report" breadcrumb
 *  3. AppRoutes registers lazy protected routes for all 4 roles
 *  4. Role-scoped tabs (SALES only sees My Report & Report History; ADMIN/MANAGER/TL see Team Reports too)
 *  5. My Report form fields, auto metrics, safe connection rate, buttons & validation messages
 *  6. Team Reports summary cards, filters, pagination, Excel export & mobile cards (zero overflow)
 */

import assert from 'node:assert';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_SRC = path.join(__dirname, '../src');

const readSrc = (rel: string) => fs.readFileSync(path.join(CLIENT_SRC, rel), 'utf-8');

test('Sidebar, Breadcrumbs & Protected Lazy Routes configured for all 4 roles', () => {
  const sidebar = readSrc('components/layout/AppSidebar.tsx');
  const header = readSrc('components/layout/AppHeader.tsx');
  const routes = readSrc('routes/AppRoutes.tsx');

  assert.ok(sidebar.includes('ClipboardList'), 'AppSidebar uses ClipboardList icon');
  for (const expectedPath of [
    '/sales/daily-work-report',
    '/admin/daily-work-report',
    '/manager/daily-work-report',
    '/team-leader/daily-work-report',
  ]) {
    assert.ok(sidebar.includes(expectedPath), `AppSidebar includes ${expectedPath}`);
  }
  assert.ok(sidebar.includes('name: "Daily Work Report"'), 'AppSidebar defines Daily Work Report');

  assert.ok(
    header.includes('"daily-work-report": ["Daily Work Report"]'),
    'AppHeader maps Daily Work Report breadcrumb',
  );

  assert.ok(
    routes.includes("lazyNamed(() => import('../features/daily-work-report/DailyWorkReportPage.js'), 'DailyWorkReportPage')"),
    'AppRoutes lazy-loads DailyWorkReportPage',
  );
  for (const r of [
    'path="daily-work-report"',
    'path="sales/daily-work-report"',
    'path="admin/daily-work-report"',
    'path="manager/daily-work-report"',
    'path="team-leader/daily-work-report"',
  ]) {
    assert.ok(routes.includes(r), `AppRoutes registers ${r}`);
  }
});

test('DailyWorkReportPage enforces role-scoped tabs and mobile-safe layout', () => {
  const page = readSrc('features/daily-work-report/DailyWorkReportPage.tsx');
  assert.ok(
    page.includes('Track daily calls, fresh leads, meetings, site visits and successful closures.'),
    'Page renders exact subtitle',
  );
  assert.ok(page.includes('overflow-x-hidden'), 'Page prevents horizontal overflow');
  assert.ok(
    page.includes("user?.role === 'ADMIN' || user?.role === 'MANAGER' || user?.role === 'TEAM_LEADER'"),
    'Team Reports tab restricted to ADMIN, MANAGER, TEAM_LEADER',
  );
  assert.ok(page.includes("label: 'My Report'"), 'Includes My Report tab');
  assert.ok(page.includes("label: 'Team Reports'"), 'Includes Team Reports tab');
  assert.ok(page.includes("label: 'Report History'"), 'Includes Report History tab');
});

test('MyReportTab includes all required fields, safe connection rate & action buttons', () => {
  const myReport = readSrc('features/daily-work-report/components/MyReportTab.tsx');
  for (const needle of [
    'inputMode="numeric"',
    'maxLength={1000}',
    'Refresh CRM Data',
    'Save Draft',
    'Submit Report',
    'Update Report',
    'Fresh Leads',
    'Created via Data Calling',
    'subscribeToDailyWorkReportSync',
    'Site Visits Done',
    'Meetings Done',
    'Closures Done',
    'Connection Rate',
    'metricsUnavailable',
  ]) {
    assert.ok(myReport.includes(needle), `MyReportTab includes ${needle}`);
  }
});

test('TeamReportsTab & ReportHistoryTab include summary cards, filters, pagination, Excel export & responsive mobile cards', () => {
  const teamTab = readSrc('features/daily-work-report/components/TeamReportsTab.tsx');
  const historyTab = readSrc('features/daily-work-report/components/ReportHistoryTab.tsx');
  const modal = readSrc('features/daily-work-report/components/EmployeeReportDetailsModal.tsx');

  for (const needle of [
    'Total Employees',
    'Reports Submitted',
    'Reports Pending',
    'Total Calls',
    'Calls Connected',
    'Overall Connection Rate',
    'Export Excel',
    'Reset Filters',
    'md:hidden',
    'hidden md:block',
    'Previous',
    'Next',
  ]) {
    assert.ok(teamTab.includes(needle), `TeamReportsTab includes ${needle}`);
  }

  assert.ok(historyTab.includes('weeklyTotals'), 'ReportHistoryTab shows weekly totals');
  assert.ok(historyTab.includes('monthlyTotals'), 'ReportHistoryTab shows monthly totals');
  assert.ok(historyTab.includes('md:hidden'), 'ReportHistoryTab includes mobile responsive cards');
  assert.ok(modal.includes('detail-drilldown-'), 'EmployeeReportDetailsModal includes clickable metric drill-downs');
  assert.ok(modal.includes('formatLeadSourceLabel'), 'EmployeeReportDetailsModal formats Lead Source labels');
  assert.ok(modal.includes('item.leadStatus'), 'EmployeeReportDetailsModal displays Current Lead Status');
});
