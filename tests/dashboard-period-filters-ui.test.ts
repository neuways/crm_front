import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { api } from '../src/services/api.js';
import { AuthContext } from '../src/context/AuthContext.js';
import { enquiryService } from '../src/services/enquiry.service.js';
import { PeriodSelector } from '../src/components/ui/PeriodSelector.js';
import { AdminDashboardPage } from '../src/features/admin/AdminDashboardPage.js';
import { ManagerDashboardPage } from '../src/features/manager/ManagerDashboardPage.js';
import { SalesFollowUpManager } from '../src/features/sales-dashboard/components/SalesFollowUpManager.js';
import { getCrmPeriodDateKeyRange, isWithinPeriod } from '../src/features/sales-dashboard/utils/dashboardFilters.js';
import type { SalesFollowUpScheduleData } from '../src/types/enquiry.types.js';
import type { AuthContextType, UserProfile } from '../src/types/auth.types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_SRC = path.resolve(__dirname, '../src');

const readSrc = (rel: string): string => fs.readFileSync(path.join(CLIENT_SRC, rel), 'utf8');

after(() => {
  (api as any).authChannel?.close?.();
});

const SAMPLE_SCHEDULE: SalesFollowUpScheduleData = {
  businessTimezone: 'Asia/Kolkata',
  counts: { pending: 2, today: 4, future: 3 },
  sevenStageCounts: {
    pending: { connected: 1, detailsShared: 1, meetingPlanned: 0, meetingDone: 0, siteVisitPlanned: 0, siteVisitDone: 0, dealDone: 0 },
    today: { connected: 2, detailsShared: 1, meetingPlanned: 1, meetingDone: 0, siteVisitPlanned: 0, siteVisitDone: 0, dealDone: 0 },
    future: { connected: 1, detailsShared: 1, meetingPlanned: 1, meetingDone: 0, siteVisitPlanned: 0, siteVisitDone: 0, dealDone: 0 },
  },
  outcomeStageCounts: {
    pending: { noAnswer: 0, callBackRequested: 1, connected: 1, detailsShared: 0, meetingPlanned: 0, meetingDone: 0, siteVisitPlanned: 0, siteVisitDone: 0, negotiation: 0 },
    today: { noAnswer: 1, callBackRequested: 0, connected: 1, detailsShared: 1, meetingPlanned: 1, meetingDone: 0, siteVisitPlanned: 0, siteVisitDone: 0, negotiation: 0, dealDone: 0 },
    future: { noAnswer: 0, callBackRequested: 0, connected: 1, detailsShared: 1, meetingPlanned: 1, meetingDone: 0, siteVisitPlanned: 0, siteVisitDone: 0, negotiation: 0 },
    totals: { pending: 2, today: 4, future: 3 },
  },
  pending: [],
  today: [],
  future: [],
};

test('CRM Timezone Date Boundaries: getCrmPeriodDateKeyRange computes Today, Mon-Sun Week, and Calendar Month in Asia/Kolkata', () => {
  // Wed Dec 9, 2026 17:00 IST
  const refWed = new Date('2026-12-09T11:30:00.000Z');
  assert.deepEqual(getCrmPeriodDateKeyRange('today', refWed), {
    todayKey: '2026-12-09',
    startKey: '2026-12-09',
    endKey: '2026-12-09',
  });
  assert.deepEqual(getCrmPeriodDateKeyRange('week', refWed), {
    todayKey: '2026-12-09',
    startKey: '2026-12-07',
    endKey: '2026-12-13',
  });
  assert.deepEqual(getCrmPeriodDateKeyRange('month', refWed), {
    todayKey: '2026-12-09',
    startKey: '2026-12-01',
    endKey: '2026-12-31',
  });

  // 01:30 AM IST Dec 9 (which is Dec 8 20:00 UTC) must still resolve to Dec 9 in Asia/Kolkata
  const earlyIst = new Date('2026-12-08T20:00:00.000Z');
  assert.equal(getCrmPeriodDateKeyRange('today', earlyIst).todayKey, '2026-12-09');
  assert.equal(isWithinPeriod(undefined, 'today'), false);
});

test('PeriodSelector & SalesFollowUpManager SSR: Renders Today, This Week, This Month options and active period feedback', () => {
  const selectorHtml = renderToStaticMarkup(
    React.createElement(PeriodSelector, {
      selectedPeriod: 'week',
      onPeriodChange: () => {},
    })
  );
  assert.ok(selectorHtml.includes('Today'));
  assert.ok(selectorHtml.includes('This Week'));
  assert.ok(selectorHtml.includes('This Month'));
  assert.ok(selectorHtml.includes('w-full sm:w-auto'), 'PeriodSelector maintains mobile responsive sizing');

  const followUpHtmlWeek = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(SalesFollowUpManager, {
        schedule: SAMPLE_SCHEDULE,
        selectedPeriod: 'week',
        viewerRole: 'MANAGER',
        classificationMode: 'manager_activity',
        mobileStagePills: true,
        onRefresh: () => {},
      })
    )
  );
  assert.ok(followUpHtmlWeek.includes('data-testid="followup-active-period-badge"'));
  assert.ok(followUpHtmlWeek.includes('>This Week<'));
  assert.ok(followUpHtmlWeek.includes('Actual interactions and deals completed this week.'));
});

test('EnquiryService Client: Propagates period query param across summary, team, schedule, qualification, leads, and drilldown', async () => {
  const originalGet = api.get.bind(api);
  const calledPaths: string[] = [];
  (api as any).get = async (url: string) => {
    calledPaths.push(url);
    return { success: true, statusCode: 200, data: {} };
  };

  try {
    await enquiryService.getDashboardSummary({ period: 'week' });
    await enquiryService.getTeamPerformance({ period: 'month' });
    await enquiryService.getFollowUpSchedule({ countsOnly: true, classificationMode: 'manager_activity', period: 'week' });
    await enquiryService.getLeadQualificationOverview({ period: 'month' });
    await enquiryService.getEnquiries({ newLeadsOnly: true, dateField: 'createdAt', period: 'week' });
    await enquiryService.getTeamWorkloadRecords({ category: 'TODAY_LEADS', period: 'week' });
    await enquiryService.getTeamMemberWorkloadRecords('agent-1', { category: 'COMPLETED_DEALS', period: 'month' });

    assert.equal(calledPaths[0], '/enquiries/dashboard-summary?period=week');
    assert.equal(calledPaths[1], '/enquiries/team?period=month');
    assert.ok(calledPaths[2].includes('/enquiries/follow-ups/schedule?') && calledPaths[2].includes('period=week'));
    assert.ok(calledPaths[3].includes('/enquiries/qualification/journey-overview?') && calledPaths[3].includes('period=month'));
    assert.ok(calledPaths[4].includes('/enquiries?') && calledPaths[4].includes('period=week'));
    assert.ok(calledPaths[5].includes('/enquiries/team/workload-records?') && calledPaths[5].includes('period=week'));
    assert.ok(calledPaths[6].includes('/enquiries/team/agent-1/workload-records?') && calledPaths[6].includes('period=month'));
  } finally {
    (api as any).get = originalGet;
  }
});

test('Dashboards Wiring & Scope: Admin, Manager, and Team Leader dashboards integrate PeriodSelector near Refresh cleanly', () => {
  const adminDash = readSrc('features/admin/AdminDashboardPage.tsx');
  const mgrDash = readSrc('features/manager/ManagerDashboardPage.tsx');
  const appRoutes = readSrc('routes/AppRoutes.tsx');
  const accountability = readSrc('features/reporting/components/TeamActivityAccountabilityPanel.tsx');
  const qualHook = readSrc('features/sales-dashboard/hooks/useLeadQualificationOverview.ts');

  // Admin Dashboard checks
  assert.ok(adminDash.includes('<PeriodSelector'), 'AdminDashboardPage mounts shared PeriodSelector');
  assert.ok(
    adminDash.indexOf('<PeriodSelector') !== -1 &&
      adminDash.indexOf('<PeriodSelector') < adminDash.lastIndexOf('Refresh'),
    'AdminDashboardPage places PeriodSelector directly next to Refresh button'
  );
  assert.ok(adminDash.includes('getDashboardSummary({ period: selectedPeriod })'));
  assert.ok(adminDash.includes('period: selectedPeriod') && adminDash.includes('useLeadQualificationOverview'));
  assert.ok(adminDash.includes('externalPeriod={selectedPeriod}'), 'Admin syncs TeamActivityAccountabilityPanel with selectedPeriod');
  assert.ok(adminDash.includes('useSearchParams'), 'AdminDashboardPage preserves selectedPeriod across browser refresh via URL params');
  assert.ok(adminDash.includes('shouldFetchEmployees ? userService.listEmployees() : Promise.resolve(null)'), 'Admin skips redundant employee directory fetch on filter toggles while Refresh forces reload');

  // Manager & Team Leader Dashboard checks
  assert.ok(appRoutes.includes('path="team-leader/dashboard"') && appRoutes.includes('<ManagerDashboardPage />'), 'Team Leader dashboard reuses ManagerDashboardPage');
  assert.ok(mgrDash.includes('<PeriodSelector'), 'Manager/TL Dashboard mounts shared PeriodSelector');
  assert.ok(
    mgrDash.indexOf('<PeriodSelector') < mgrDash.indexOf('data-testid="manager-action-buttons"'),
    'Manager/TL places PeriodSelector beside header action buttons & Refresh'
  );
  assert.ok(mgrDash.includes('grid grid-cols-3 gap-2 sm:flex'), 'Preserves mobile 3-column action row layout');
  assert.ok(mgrDash.includes('col-span-3 w-full sm:w-auto min-h-[40px]'), 'Preserves full-width mobile New Lead CTA');
  assert.ok(mgrDash.includes('getDashboardSummary({ period: selectedPeriod })'));
  assert.ok(mgrDash.includes('getTeamPerformance({ period: selectedPeriod })'));
  assert.ok(mgrDash.includes('period={selectedPeriod}') && mgrDash.includes('<WorkloadRecordsDrilldown'));
  assert.ok(mgrDash.includes('selectedPeriod={selectedPeriod}') && mgrDash.includes('onPeriodChange={handlePeriodChange}'));

  // Shared panel & hook support
  assert.ok(accountability.includes("value: 'week', label: 'This Week'"), 'TeamActivityAccountabilityPanel supports This Week');
  assert.ok(qualHook.includes('period?: DashboardPeriod'), 'useLeadQualificationOverview accepts period');

  // Stale period prevention & error state hardening
  assert.ok(mgrDash.includes('resetPeriodScopedState'), 'Manager/TL Dashboard resets stale state across period switches');
  assert.ok(mgrDash.includes('setSummary(null)') && mgrDash.includes('setManagerNewLeads([])'), 'Manager/TL Dashboard clears stale metrics on period failure');
  assert.ok(mgrDash.includes('period={selectedPeriod}') && mgrDash.includes('<LeadQualificationMatrix'), 'Manager/TL forwards selectedPeriod into LeadQualificationMatrix drilldown');
  assert.ok(qualHook.includes('setOverview(null)'), 'useLeadQualificationOverview clears stale matrix overview on period change or error');
});

const makeAuthContextValue = (user: UserProfile): AuthContextType => ({
  user,
  token: 'test-token',
  isAuthenticated: true,
  isLoading: false,
  isDemoMode: false,
  enterDemoMode: () => {},
  exitDemoMode: () => {},
  login: async () => {},
  loginWithGoogle: async () => {},
  logout: () => {},
  updateUser: () => {},
});

test('Header UI Parity & SSR: Admin, Manager, and TL headers match Sales Dashboard layout, welcome text, controls & responsive classes', () => {
  const adminSrc = readSrc('features/admin/AdminDashboardPage.tsx');
  const mgrSrc = readSrc('features/manager/ManagerDashboardPage.tsx');
  const salesSrc = readSrc('features/sales-dashboard/SalesDashboardPage.tsx');

  // Consistent outer header and title classes across Sales, Admin, Manager & TL
  const expectedHeaderLayout = 'flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-2';
  const expectedTitleClass = 'text-2xl sm:text-3xl font-extrabold text-content-primary tracking-tight';
  const expectedControlsClass = 'flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 w-full lg:w-auto';

  for (const [label, src] of [
    ['SalesDashboardPage', salesSrc],
    ['AdminDashboardPage', adminSrc],
    ['ManagerDashboardPage', mgrSrc],
  ] as const) {
    assert.ok(src.includes(expectedHeaderLayout), `${label} uses uniform responsive header row layout`);
    assert.ok(src.includes(expectedTitleClass), `${label} uses uniform Dashboard H1 typography`);
    assert.ok(src.includes(expectedControlsClass), `${label} uses uniform responsive PeriodSelector + Action toolbar wrapper`);
    assert.ok(src.includes('Welcome back,'), `${label} renders personalized Welcome back message`);
  }

  // Admin SSR Header Verification
  const adminHtml = renderToStaticMarkup(
    React.createElement(
      AuthContext.Provider,
      {
        value: makeAuthContextValue({
          id: 'admin-1',
          name: 'Aarav Mehta',
          email: 'admin@nueways.local',
          role: 'ADMIN',
          isActive: true,
        }),
      },
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/admin/dashboard'] },
        React.createElement(AdminDashboardPage)
      )
    )
  );
  assert.ok(adminHtml.includes('Neuways CRM') && adminHtml.includes('>Admin Dashboard<'));
  assert.ok(adminHtml.includes('Welcome back') && adminHtml.includes('Aarav Mehta'));
  assert.ok(adminHtml.includes('>Today<') && adminHtml.includes('>This Week<') && adminHtml.includes('>This Month<'));
  assert.ok(adminHtml.includes('Property Mappings') && adminHtml.includes('Bulk Data Upload') && adminHtml.includes('New Lead Enquiry'));
  assert.ok(adminHtml.includes('grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2 w-full sm:w-auto'));

  // Manager SSR Header Verification
  const renderManagerRoute = (user: UserProfile, route: string) =>
    renderToStaticMarkup(
      React.createElement(
        AuthContext.Provider,
        { value: makeAuthContextValue(user) },
        React.createElement(
          MemoryRouter,
          { initialEntries: [route] },
          React.createElement(
            Routes,
            null,
            React.createElement(
              Route,
              {
                element: React.createElement(Outlet, {
                  context: { currentUser: user, onShowPlaceholderNotice: () => {} },
                }),
              },
              React.createElement(Route, { path: '*', element: React.createElement(ManagerDashboardPage) })
            )
          )
        )
      )
    );

  const mgrHtml = renderManagerRoute(
    { id: 'mgr-1', name: 'Riya Kapoor', email: 'riya@nueways.local', role: 'MANAGER', isActive: true },
    '/manager/dashboard'
  );
  assert.ok(mgrHtml.includes('Neuways CRM') && mgrHtml.includes('>Manager Dashboard<'));
  assert.ok(mgrHtml.includes('Welcome back') && mgrHtml.includes('Riya Kapoor'));
  assert.ok(mgrHtml.includes('>Today<') && mgrHtml.includes('>This Week<') && mgrHtml.includes('>This Month<'));
  assert.ok(mgrHtml.includes('Refresh') && mgrHtml.includes('Sales Team') && mgrHtml.includes('New Lead'));

  // Team Leader SSR Header Verification
  const tlHtml = renderManagerRoute(
    { id: 'tl-1', name: 'Kabir Sen', email: 'kabir@nueways.local', role: 'TEAM_LEADER', isActive: true },
    '/team-leader/dashboard'
  );
  assert.ok(tlHtml.includes('Neuways CRM') && tlHtml.includes('>Team Leader Dashboard<'));
  assert.ok(tlHtml.includes('Welcome back') && tlHtml.includes('Kabir Sen'));
  assert.ok(tlHtml.includes('>Today<') && tlHtml.includes('>This Week<') && tlHtml.includes('>This Month<'));
  assert.ok(tlHtml.includes('Refresh') && tlHtml.includes('Sales Team') && tlHtml.includes('New Lead'));
});

test('All Time default: getCrmPeriodDateKeyRange and isWithinPeriod impose no date restriction for all', () => {
  const ref = new Date('2026-12-09T11:30:00.000Z');
  assert.deepEqual(getCrmPeriodDateKeyRange('all', ref), {
    todayKey: '2026-12-09',
    startKey: '',
    endKey: '',
  });
  assert.equal(isWithinPeriod('2020-01-01T00:00:00.000Z', 'all'), true);
  assert.equal(isWithinPeriod(undefined, 'all'), true);
});

test('All Time default: SalesFollowUpManager does not show a false This Month badge when period is all', () => {
  const followUpHtmlAll = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(SalesFollowUpManager, {
        schedule: SAMPLE_SCHEDULE,
        selectedPeriod: 'all',
        viewerRole: 'ADMIN',
        classificationMode: 'manager_activity',
        mobileStagePills: true,
        onRefresh: () => {},
      })
    )
  );
  assert.ok(!followUpHtmlAll.includes('data-testid="followup-active-period-badge"'));
  assert.ok(!followUpHtmlAll.includes('>This Month<'));
});

test('All Time default: all applicable pages and hooks default to all, reset to all, and version persisted view keys', () => {
  const adminDash = readSrc('features/admin/AdminDashboardPage.tsx');
  assert.ok(adminDash.includes('if (raw === "today" || raw === "week" || raw === "month" || raw === "all") return raw;'));
  assert.ok(adminDash.includes('return "all";'));
  assert.ok(adminDash.includes('if (nextPeriod === "all") {\n            next.delete("period");'));

  const mgrDash = readSrc('features/manager/ManagerDashboardPage.tsx');
  assert.ok(mgrDash.includes('return "all";'));
  assert.ok(mgrDash.includes('if (nextPeriod === "all") {\n            next.delete("period");'));

  const salesHook = readSrc('features/sales-dashboard/hooks/useSalesDashboard.ts');
  assert.ok(salesHook.includes('useState<DashboardPeriod>("all")'));

  const mmDash = readSrc('features/marketing-manager/MarketingManagerDashboardPage.tsx');
  assert.ok(mmDash.includes("const VIEW_STATE_KEY = 'mm-admin-style-dashboard-v2';"));
  assert.ok(mmDash.includes("useState<MmDatePreset>(restored.period || 'all')"));
  assert.ok(mmDash.includes("setPeriod('all');"));

  const mmPerf = readSrc('features/marketing-manager/MarketingManagerTeamPerformancePage.tsx');
  assert.ok(mmPerf.includes('const VIEW_STATE_KEY = "mm-team-performance-matrix-v2";'));
  assert.ok(mmPerf.includes('restored.period || "all"'));
  assert.ok(mmPerf.includes('setPeriod("all");'));

  const mmWorkload = readSrc('features/marketing-manager/MarketingManagerWorkloadPage.tsx');
  assert.ok(mmWorkload.includes("lower === 'all' ||"));
  assert.ok(mmWorkload.includes("return 'all';"));
  assert.ok(mmWorkload.includes("next.set('period', 'all');"));

  const mmBreakdown = readSrc('features/marketing-manager/MarketingManagerBreakdownPage.tsx');
  assert.ok(mmBreakdown.includes("const period = (searchParams.get('period') as MmDatePreset) || 'all';"));

  const mmLeads = readSrc('features/marketing-manager/MarketingManagerDashboardLeadsPage.tsx');
  assert.ok(mmLeads.includes("const period = (searchParams.get('period') as MmDatePreset) || 'all';"));

  const mmNewLeads = readSrc('features/marketing-manager/MarketingManagerNewLeadsPage.tsx');
  assert.ok(mmNewLeads.includes("{ key: 'all', label: 'All Time' }"));
  assert.ok(mmNewLeads.includes("const period = ((searchParams.get('period') as MmDatePreset) || 'all');"));
  assert.ok(mmNewLeads.includes("next.set('period', 'all');"));

  const mmStage = readSrc('features/marketing-manager/MarketingManagerStageDetailsPage.tsx');
  assert.ok(mmStage.includes("const period = (searchParams.get('period') as MmDatePreset) || 'all';"));

  const teamPerf = readSrc('features/team-performance/TeamPerformancePage.tsx');
  assert.ok(teamPerf.includes("const period = (searchParams.get('period') as PerformancePeriodPreset) || 'all';"));
  assert.ok(teamPerf.includes("period: 'all'"));

  const empPerf = readSrc('features/team-performance/EmployeePerformanceDetailsPage.tsx');
  assert.ok(empPerf.includes("const period = (searchParams.get('period') as PerformancePeriodPreset) || 'all';"));

  const activities = readSrc('features/activities/ActivitiesTimelinePage.tsx');
  assert.ok(activities.includes('activities-timeline-v2:'));
  assert.ok(activities.includes("(searchParams.get('period') as ReportPeriod) || restored?.period || 'all'"));
  assert.ok(activities.includes("setPeriod('all');"));
});
