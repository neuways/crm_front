/**
 * Neuways CRM - Smart Back Navigation & Clickable CRM Branding Regression Tests
 *
 * Covers:
 * 1. Admin Overview -> Team Performance -> Employee Details -> Lead Details -> Back step-by-step
 * 2. Manager Overview -> Pending Follow-ups -> Lead Details -> Back to Pending Follow-ups
 * 3. TL Overview -> Team Performance -> Sales Agent Details -> Lead Details -> Back step-by-step
 * 4. Sales Overview -> Leads page 3 -> Lead Details -> Back to page 3 with filters preserved
 * 5. Notifications -> Lead Details -> Back to Notifications
 * 6. Duplicate Data -> Existing Lead -> Back to Duplicate Data
 * 7. Direct URL -> Lead Details -> Back to authorized Overview (all 4 roles)
 * 8. External URL, /login, cross-role route blocking & duplicate/loop prevention
 * 9. Logout / user switch wipes previous user's history and saved page view state
 * 10. Scroll position capture and restoration
 * 11. Page coverage: BackButton present on all non-overview pages, absent on Overview/Login
 * 12. Clickable Neuways CRM branding in AppSidebar covers all 4 roles & closes mobile sidebar
 * 13. Hardcoded "Back to ... Dashboard" redirects removed from LeadWorkflowPage & CompletedDealDetailPage
 */

import assert from 'node:assert';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  NavigationStack,
  StorageLike,
  clearAllNavigationData,
  getOverviewRouteForRole,
  isInternalCrmPath,
  isOverviewRoute,
  isRouteAuthorizedForRole,
  loadPageViewState,
  savePageViewState,
} from '../src/utils/navigationHistory.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_SRC = path.join(__dirname, '../src');

const readSrc = (rel: string) => fs.readFileSync(path.join(CLIENT_SRC, rel), 'utf-8');

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
}

test('Overview & role authorization mapping matches AppRoutes exactly', () => {
  assert.strictEqual(getOverviewRouteForRole('ADMIN'), '/admin/dashboard');
  assert.strictEqual(getOverviewRouteForRole('MANAGER'), '/manager/dashboard');
  assert.strictEqual(getOverviewRouteForRole('TEAM_LEADER'), '/team-leader/dashboard');
  assert.strictEqual(getOverviewRouteForRole('SALES'), '/sales/dashboard');

  assert.strictEqual(isOverviewRoute('/admin/dashboard'), true);
  assert.strictEqual(isOverviewRoute('/manager/overview'), true);
  assert.strictEqual(isOverviewRoute('/team-leader/dashboard'), true);
  assert.strictEqual(isOverviewRoute('/sales/dashboard'), true);
  assert.strictEqual(isOverviewRoute('/leads'), false);
  assert.strictEqual(isOverviewRoute('/admin/leads/123/workflow'), false);

  // External & unsafe paths blocked
  assert.strictEqual(isInternalCrmPath('https://evil.com'), false);
  assert.strictEqual(isInternalCrmPath('//evil.com/path'), false);
  assert.strictEqual(isInternalCrmPath('/\\evil.com'), false);
  assert.strictEqual(isInternalCrmPath('javascript:alert(1)'), false);
  assert.strictEqual(isInternalCrmPath('/leads?tab=active'), true);

  // Login and cross-role routes rejected
  assert.strictEqual(isRouteAuthorizedForRole('/login', 'ADMIN'), false);
  assert.strictEqual(isRouteAuthorizedForRole('/authorized-landing', 'MANAGER'), false);
  assert.strictEqual(isRouteAuthorizedForRole('/admin/employees', 'SALES'), false);
  assert.strictEqual(isRouteAuthorizedForRole('/admin/employees', 'MANAGER'), false);
  assert.strictEqual(isRouteAuthorizedForRole('/manager/team-performance', 'TEAM_LEADER'), false);
  assert.strictEqual(isRouteAuthorizedForRole('/team-leader/team-performance', 'MANAGER'), false);
  assert.strictEqual(isRouteAuthorizedForRole('/sales/my-performance', 'ADMIN'), false);
  assert.strictEqual(isRouteAuthorizedForRole('/admin/employees', 'ADMIN'), true);
  assert.strictEqual(isRouteAuthorizedForRole('/manager/team-performance', 'MANAGER'), true);
  assert.strictEqual(isRouteAuthorizedForRole('/team-leader/team-performance', 'TEAM_LEADER'), true);
  assert.strictEqual(isRouteAuthorizedForRole('/sales/my-performance', 'SALES'), true);
});

test('Journey 1: Admin Overview -> Team Performance -> Employee Details -> Lead Details -> step-by-step Back', () => {
  const storage = createMemoryStorage();
  const stack = new NavigationStack(storage);
  const user = { userId: 'admin-1', role: 'ADMIN' as const };

  stack.record({ pathname: '/admin/dashboard' }, { navigationType: 'PUSH', ...user });
  stack.record(
    { pathname: '/admin/team-performance', search: '?period=month&search=priya&page=2' },
    { navigationType: 'PUSH', ...user }
  );
  stack.saveScroll('/admin/team-performance', 420);
  stack.record(
    { pathname: '/admin/team-performance/emp-9', search: '?period=month&listQuery=period%3Dmonth%26search%3Dpriya%26page%3D2' },
    { navigationType: 'PUSH', ...user }
  );
  stack.saveScroll('/admin/team-performance/emp-9', 680);
  stack.record({ pathname: '/admin/leads/lead-55/workflow' }, { navigationType: 'PUSH', ...user });

  // Step 1 Back: Lead Details -> Employee Details
  const back1 = stack.popToBackTarget('/admin/leads/lead-55/workflow', 'ADMIN');
  assert.strictEqual(back1.isFallback, false);
  assert.strictEqual(
    back1.target,
    '/admin/team-performance/emp-9?period=month&listQuery=period%3Dmonth%26search%3Dpriya%26page%3D2'
  );
  assert.strictEqual(back1.scrollY, 680);
  // Simulated router re-entry after goBack must not re-push
  stack.record(
    { pathname: '/admin/team-performance/emp-9', search: '?period=month&listQuery=period%3Dmonth%26search%3Dpriya%26page%3D2' },
    { navigationType: 'REPLACE', ...user }
  );

  // Step 2 Back: Employee Details -> Team Performance with query params intact
  const back2 = stack.popToBackTarget('/admin/team-performance/emp-9', 'ADMIN');
  assert.strictEqual(back2.isFallback, false);
  assert.strictEqual(back2.target, '/admin/team-performance?period=month&search=priya&page=2');
  assert.strictEqual(back2.scrollY, 420);
  stack.record(
    { pathname: '/admin/team-performance', search: '?period=month&search=priya&page=2' },
    { navigationType: 'REPLACE', ...user }
  );

  // Step 3 Back: Team Performance -> Admin Overview
  const back3 = stack.popToBackTarget('/admin/team-performance', 'ADMIN');
  assert.strictEqual(back3.isFallback, false);
  assert.strictEqual(back3.target, '/admin/dashboard');
});

test('Journey 2: Manager Overview -> Pending Follow-ups -> Lead Details -> Back to Pending Follow-ups', () => {
  const stack = new NavigationStack(createMemoryStorage());
  const user = { userId: 'mgr-1', role: 'MANAGER' as const };

  stack.record({ pathname: '/manager/dashboard' }, { navigationType: 'PUSH', ...user });
  stack.record({ pathname: '/manager/follow-ups/pending' }, { navigationType: 'PUSH', ...user });
  stack.record({ pathname: '/manager/leads/lead-10/workflow' }, { navigationType: 'PUSH', ...user });

  const back = stack.popToBackTarget('/manager/leads/lead-10/workflow', 'MANAGER');
  assert.strictEqual(back.isFallback, false);
  assert.strictEqual(back.target, '/manager/follow-ups/pending');
});

test('Journey 3: TL Overview -> Team Performance -> Sales Agent Details -> Lead Details -> step-by-step Back', () => {
  const stack = new NavigationStack(createMemoryStorage());
  const user = { userId: 'tl-1', role: 'TEAM_LEADER' as const };

  stack.record({ pathname: '/team-leader/dashboard' }, { navigationType: 'PUSH', ...user });
  stack.record(
    { pathname: '/team-leader/team-performance', search: '?period=week' },
    { navigationType: 'PUSH', ...user }
  );
  stack.record(
    { pathname: '/team-leader/team-performance/agent-7', search: '?period=week' },
    { navigationType: 'PUSH', ...user }
  );
  stack.record(
    { pathname: '/team-leader/leads/lead-99/workflow' },
    { navigationType: 'PUSH', ...user }
  );

  const b1 = stack.popToBackTarget('/team-leader/leads/lead-99/workflow', 'TEAM_LEADER');
  assert.strictEqual(b1.target, '/team-leader/team-performance/agent-7?period=week');
  stack.record(
    { pathname: '/team-leader/team-performance/agent-7', search: '?period=week' },
    { navigationType: 'REPLACE', ...user }
  );

  const b2 = stack.popToBackTarget('/team-leader/team-performance/agent-7', 'TEAM_LEADER');
  assert.strictEqual(b2.target, '/team-leader/team-performance?period=week');
  stack.record(
    { pathname: '/team-leader/team-performance', search: '?period=week' },
    { navigationType: 'REPLACE', ...user }
  );

  const b3 = stack.popToBackTarget('/team-leader/team-performance', 'TEAM_LEADER');
  assert.strictEqual(b3.target, '/team-leader/dashboard');
});

test('Journey 4: Sales Leads page 3 & filter view state preservation without duplicate history entries', () => {
  const storage = createMemoryStorage();
  const stack = new NavigationStack(storage);
  const user = { userId: 'sales-1', role: 'SALES' as const };

  stack.record({ pathname: '/sales/dashboard' }, { navigationType: 'PUSH', ...user });
  stack.record({ pathname: '/leads' }, { navigationType: 'PUSH', ...user });
  // Query param filter update on same base path must NOT push a duplicate entry
  stack.record({ pathname: '/leads', search: '?stage=FOLLOW_UP' }, { navigationType: 'PUSH', ...user });
  assert.strictEqual(stack.getEntries().length, 2, 'Same basePath query update replaces top entry');

  savePageViewState('sales-1', 'leads-table:/leads:ACTIVE', {
    currentPage: 3,
    isFilterPanelOpen: true,
    stageFilter: 'FOLLOW_UP',
    outcomeFilter: 'CONNECTED',
  }, storage);

  stack.saveScroll('/leads', 310);
  stack.record({ pathname: '/sales/leads/lead-33/workflow' }, { navigationType: 'PUSH', ...user });

  const back = stack.popToBackTarget('/sales/leads/lead-33/workflow', 'SALES');
  assert.strictEqual(back.target, '/leads?stage=FOLLOW_UP');
  assert.strictEqual(back.scrollY, 310);

  const restored = loadPageViewState<{
    currentPage: number;
    stageFilter: string;
    outcomeFilter: string;
  }>('sales-1', 'leads-table:/leads:ACTIVE', storage);
  assert.deepStrictEqual(restored, {
    currentPage: 3,
    isFilterPanelOpen: true,
    stageFilter: 'FOLLOW_UP',
    outcomeFilter: 'CONNECTED',
  });
});

test('Journeys 5 & 6: Notifications -> Lead Details and Duplicate Data -> Existing Lead', () => {
  const stack = new NavigationStack(createMemoryStorage());
  const user = { userId: 'admin-2', role: 'ADMIN' as const };

  stack.record({ pathname: '/notifications' }, { navigationType: 'PUSH', ...user });
  stack.record({ pathname: '/admin/leads/lead-1/workflow' }, { navigationType: 'PUSH', ...user });
  assert.strictEqual(stack.popToBackTarget('/admin/leads/lead-1/workflow', 'ADMIN').target, '/notifications');
  stack.record({ pathname: '/notifications' }, { navigationType: 'REPLACE', ...user });

  stack.record({ pathname: '/duplicate-data' }, { navigationType: 'PUSH', ...user });
  stack.record({ pathname: '/admin/leads/lead-2/workflow' }, { navigationType: 'PUSH', ...user });
  assert.strictEqual(stack.popToBackTarget('/admin/leads/lead-2/workflow', 'ADMIN').target, '/duplicate-data');
});

test('Journey 7: Direct URL / new tab / deep link falls back to authorized Overview', () => {
  const roles = ['ADMIN', 'MANAGER', 'TEAM_LEADER', 'SALES'] as const;
  for (const role of roles) {
    const stack = new NavigationStack(createMemoryStorage());
    stack.record({ pathname: '/sales/leads/lead-77/workflow' }, {
      navigationType: 'POP',
      userId: `user-${role}`,
      role,
    });
    const res = stack.popToBackTarget('/sales/leads/lead-77/workflow', role);
    assert.strictEqual(res.isFallback, true);
    assert.strictEqual(res.target, getOverviewRouteForRole(role));
  }
});

test('Journey 9 & 10: Refresh preserves same user history; logout / user switch wipes previous user history', () => {
  const storage = createMemoryStorage();
  const stackA = new NavigationStack(storage);
  stackA.record({ pathname: '/admin/dashboard' }, { navigationType: 'PUSH', userId: 'user-A', role: 'ADMIN' });
  stackA.record({ pathname: '/admin/employees' }, { navigationType: 'PUSH', userId: 'user-A', role: 'ADMIN' });
  savePageViewState('user-A', 'employee-management', { searchQuery: 'rahul' }, storage);

  // Simulated browser refresh for same user A hydrates history
  const refreshedA = new NavigationStack(storage);
  refreshedA.bindUser('user-A', 'ADMIN');
  assert.strictEqual(refreshedA.resolveBackTarget('/admin/employees', 'ADMIN').target, '/admin/dashboard');

  // Logout & login as User B wipes User A's history and saved state
  clearAllNavigationData('user-A', storage);
  refreshedA.bindUser('user-B', 'SALES');
  assert.strictEqual(refreshedA.getEntries().length, 0);
  assert.strictEqual(loadPageViewState('user-A', 'employee-management', storage), null);
  assert.strictEqual(
    refreshedA.resolveBackTarget('/sales/leads/lead-1/workflow', 'SALES').target,
    '/sales/dashboard'
  );
});

test('UI Integration: BackButton coverage on non-overview pages & branding links intact', () => {
  // Pages that MUST use BackButton
  const requiredBackPages = [
    'features/sales-dashboard/LeadWorkflowPage.tsx',
    'features/sales-dashboard/CompletedDealDetailPage.tsx',
    'features/sales-dashboard/CompletedDealsPage.tsx',
    'features/leads/LeadsPage.tsx',
    'features/admin/EmployeeManagementPage.tsx',
    'features/admin/AddEmployeePage.tsx',
    'features/team-performance/TeamPerformancePage.tsx',
    'features/team-performance/EmployeePerformanceDetailsPage.tsx',
    'features/daily-work-report/DailyWorkReportPage.tsx',
    'features/follow-ups/PendingFollowUpsPage.tsx',
    'features/manager/ManagerPendingFollowUpsPage.tsx',
    'features/follow-ups/FutureFollowUpsPage.tsx',
    'features/duplicate-data/DuplicateDataPage.tsx',
    'features/activities/ActivitiesTimelinePage.tsx',
    'features/bulk-upload/BulkUploadPage.tsx',
    'features/reminders/PersonalRemindersPage.tsx',
    'features/notifications/NotificationsPage.tsx',
  ];

  for (const rel of requiredBackPages) {
    const content = readSrc(rel);
    assert.ok(content.includes('<BackButton'), `${rel} must render reusable <BackButton />`);
  }

  // Pages that MUST NOT render BackButton
  const excludedPages = [
    'features/admin/AdminDashboardPage.tsx',
    'features/manager/ManagerDashboardPage.tsx',
    'features/sales-dashboard/SalesDashboardPage.tsx',
    'features/auth/LoginPage.tsx',
  ];
  for (const rel of excludedPages) {
    const content = readSrc(rel);
    assert.ok(!content.includes('<BackButton'), `${rel} must NOT render a BackButton`);
  }

  // Hardcoded dashboard back buttons removed
  const workflowSrc = readSrc('features/sales-dashboard/LeadWorkflowPage.tsx');
  for (const bad of [
    'Back to Admin Dashboard',
    'Back to Manager Dashboard',
    'Back to Sales Dashboard',
    'Back to Team Leader Dashboard',
    'Back to Leads Dashboard',
  ]) {
    assert.ok(!workflowSrc.includes(bad), `LeadWorkflowPage must not contain hardcoded "${bad}"`);
  }

  const dealDetailSrc = readSrc('features/sales-dashboard/CompletedDealDetailPage.tsx');
  assert.ok(!dealDetailSrc.includes('Back to Completed Deals'), 'CompletedDealDetailPage replaces hardcoded back label');
  assert.ok(!dealDetailSrc.includes('navigate("/sales/dashboard")'), 'CompletedDealDetailPage removes hardcoded Sales Dashboard button');

  const dealsListSrc = readSrc('features/sales-dashboard/CompletedDealsPage.tsx');
  assert.ok(!dealsListSrc.includes("navigate('/sales/dashboard')"), 'CompletedDealsPage removes hardcoded Sales Dashboard button');

  // App.tsx wires NavigationHistoryProvider inside BrowserRouter & AuthProvider
  const appSrc = readSrc('App.tsx');
  assert.ok(appSrc.includes('<NavigationHistoryProvider>'), 'App.tsx mounts NavigationHistoryProvider');
  assert.ok(
    appSrc.indexOf('<AuthProvider>') < appSrc.indexOf('<NavigationHistoryProvider>'),
    'NavigationHistoryProvider is mounted inside AuthProvider'
  );

  // BackButton label is strictly "Back"
  const backBtnSrc = readSrc('components/ui/BackButton.tsx');
  assert.ok(backBtnSrc.includes('<span>Back</span>'), 'BackButton displays concise "Back" label');
  assert.ok(backBtnSrc.includes('ArrowLeft'), 'BackButton displays left arrow icon');
  assert.ok(backBtnSrc.includes('aria-label="Go back"'), 'BackButton has accessible aria-label');

  // Sidebar branding covers all 4 roles and closes mobile sidebar
  const sidebarSrc = readSrc('components/layout/AppSidebar.tsx');
  assert.ok(sidebarSrc.includes('to={getHomeRoute()}'), 'Branding links via getHomeRoute()');
  assert.ok(sidebarSrc.includes('onClick={onCloseMobile}'), 'Branding closes mobile sidebar');
  assert.ok(sidebarSrc.includes('"/admin/dashboard"'), 'Branding handles ADMIN');
  assert.ok(sidebarSrc.includes('"/manager/dashboard"'), 'Branding handles MANAGER');
  assert.ok(sidebarSrc.includes('"/team-leader/dashboard"'), 'Branding handles TEAM_LEADER');
  assert.ok(sidebarSrc.includes('"/sales/dashboard"'), 'Branding handles SALES');
  assert.ok(sidebarSrc.includes('cursor-pointer'), 'Branding shows cursor-pointer');
  assert.ok(sidebarSrc.includes('replace={isOnHomeRoute}'), 'Branding avoids duplicate history entry on home route');
});
