import assert from 'node:assert';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test('Sales & Admin PendingFollowUpsPage: Matches Manager reference design with role-scoped visibility and zero 5 KPI cards', () => {
  const pendingPagePath = path.join(__dirname, '../src/features/follow-ups/PendingFollowUpsPage.tsx');
  const modalPath = path.join(__dirname, '../src/features/manager/components/FilteredPendingLeadsModal.tsx');
  const breakdownPath = path.join(__dirname, '../src/features/manager/components/PendingStageAgentBreakdown.tsx');
  const sidebarPath = path.join(__dirname, '../src/components/layout/AppSidebar.tsx');
  const routesPath = path.join(__dirname, '../src/routes/AppRoutes.tsx');
  const servicePath = path.join(__dirname, '../src/services/enquiry.service.ts');

  const pendingPage = fs.readFileSync(pendingPagePath, 'utf-8');
  const modal = fs.readFileSync(modalPath, 'utf-8');
  const breakdown = fs.readFileSync(breakdownPath, 'utf-8');
  const sidebar = fs.readFileSync(sidebarPath, 'utf-8');
  const routes = fs.readFileSync(routesPath, 'utf-8');
  const service = fs.readFileSync(servicePath, 'utf-8');

  // Top 5 KPI cards & legacy summary calls completely removed
  for (const removed of [
    'taskStatusCounts',
    'useSalesDashboard',
    'getDashboardSummary',
    'PendingFollowUpTable',
    'In Progress',
    'Rescheduled',
  ]) {
    assert.ok(!pendingPage.includes(removed), `PendingFollowUpsPage must not reference ${removed}`);
  }

  // Reuses shared pending-overdue endpoint, breakdown component, filtered modal, and QuickCallLogModal
  assert.ok(service.includes('/enquiries/follow-ups/pending-overdue'), 'enquiryService exposes shared pending-overdue endpoint');
  assert.ok(pendingPage.includes('getPendingOverdueFollowUps'), 'PendingFollowUpsPage uses shared pending-overdue endpoint');
  assert.ok(pendingPage.includes('<PendingStageAgentBreakdown'), 'Reuses PendingStageAgentBreakdown component');
  assert.ok(pendingPage.includes('<FilteredPendingLeadsModal'), 'Reuses FilteredPendingLeadsModal component');
  assert.ok(pendingPage.includes('<QuickCallLogModal'), 'Reuses QuickCallLogModal component');
  assert.ok(modal.includes('fetchOverdueLeads'), 'FilteredPendingLeadsModal accepts shared fetchOverdueLeads loader');
  assert.ok(breakdown.includes('emptyMessage'), 'PendingStageAgentBreakdown accepts role-specific empty message');

  // Section ordering matches Manager page directly
  const breakdownPos = pendingPage.indexOf('<PendingStageAgentBreakdown');
  const activePos = pendingPage.indexOf('Active Pipeline Leads Requiring Action');
  assert.ok(
    breakdownPos !== -1 && activePos !== -1 && breakdownPos < activePos,
    'Starts directly with Stage-wise Breakdown followed by Active Pipeline Leads Requiring Action'
  );

  // All 6 stage options present + required lead fields and actions
  for (const token of [
    'Connected &amp; Discussed',
    'Details Shared',
    'Meeting Planned',
    'Meeting Done',
    'Site Visit Planned',
    'Site Visit Done',
    'lead.customerName',
    'lead.assignedAgentName',
    'lead.projectName',
    'lead.scheduledDate',
    'lead.scheduledTime',
    'lead.overdueSinceLabel',
    'Update Follow-up',
    'Open Lead',
    '/admin/leads/${enquiryId}/workflow',
    '/sales/leads/${enquiryId}/workflow',
  ]) {
    assert.ok(pendingPage.includes(token), `PendingFollowUpsPage includes required element: ${token}`);
  }

  // Sidebar & routes wired cleanly for both Admin and Sales Agent
  const adminNav = sidebar.split('const adminNavItems = [')[1]?.split('];')[0] || '';
  assert.ok(adminNav.includes('/admin/follow-ups/pending'), 'Admin sidebar links to /admin/follow-ups/pending');
  assert.ok(routes.includes('path="admin/follow-ups/pending"'), 'AppRoutes registers /admin/follow-ups/pending');
  assert.ok(routes.includes('path="sales/follow-ups/pending"'), 'AppRoutes registers /sales/follow-ups/pending');
  assert.ok(routes.includes('path="follow-ups/pending" element={<PendingFollowUpsPage />}'), 'AppRoutes preserves /follow-ups/pending');
});
