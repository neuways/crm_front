/**
 * Neuways CRM - Complete 4-Role Mobile Responsiveness Tests
 *
 * Verifies:
 * 1. Shared AppSidebar, AppHeader, and AppLayout use 768px (md) mobile drawer / desktop sidebar breakpoints,
 *    max-w-[85vw] mobile drawer bounds, min-h-[40px] touch targets, and viewport overflow clipping.
 * 2. CompletedDealsPage and CompletedDealDetailPage render mobile deal cards (<768px),
 *    preserved desktop table (>=768px), w-full md:w-80 search, 2-col Refresh/Sales Dashboard toolbar,
 *    tel: links, and full-width View Details button.
 * 3. LeadWorkflowPage, CustomerJourneyBreadcrumb, FollowUpUpdateForm, PreviousFollowUpHistorySection,
 *    and LeadHierarchyDisplay provide responsive profile header, vertical/2-col mobile + md+ horizontal
 *    7-milestone progression, min-h-[40px] form controls, and wrapping history items.
 * 4. Shared tables, dashboards, and modals across Admin, Manager, Team Leader, and Sales Agent include
 *    responsive card/scroll containment and viewport-safe dialog heights.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { AppSidebar } from '../src/components/layout/AppSidebar.js';
import { AppHeader } from '../src/components/layout/AppHeader.js';
import type { UserProfile } from '../src/types/auth.types.js';

const CLIENT_SRC = path.resolve(import.meta.dirname, '../src');

function readClientSrc(rel: string): string {
  return fs.readFileSync(path.join(CLIENT_SRC, rel), 'utf8');
}

const ROLE_USERS: Array<{ label: string; user: UserProfile; route: string }> = [
  {
    label: 'ADMIN',
    route: '/admin/dashboard',
    user: { id: 'u-admin', name: 'Admin User', email: 'admin@nueways.local', role: 'ADMIN', isActive: true },
  },
  {
    label: 'MANAGER',
    route: '/manager/dashboard',
    user: { id: 'u-mgr', name: 'Manager User', email: 'mgr@nueways.local', role: 'MANAGER', isActive: true },
  },
  {
    label: 'TEAM_LEADER',
    route: '/team-leader/dashboard',
    user: { id: 'u-tl', name: 'Team Leader', email: 'tl@nueways.local', role: 'TEAM_LEADER', isActive: true },
  },
  {
    label: 'SALES',
    route: '/sales/dashboard',
    user: { id: 'u-sales', name: 'Sales Agent', email: 'sales@nueways.local', role: 'SALES', isActive: true },
  },
];

test('Shared Sidebar & Layout: 768px (md) breakpoint, min-h-[40px] targets, and role-scoped SSR links', () => {
  const sidebarSrc = readClientSrc('components/layout/AppSidebar.tsx');
  const headerSrc = readClientSrc('components/layout/AppHeader.tsx');
  const layoutSrc = readClientSrc('components/layout/AppLayout.tsx');
  const cssSrc = readClientSrc('styles/globals.css');

  assert.ok(sidebarSrc.includes('md:hidden') && sidebarSrc.includes('md:translate-x-0'), 'AppSidebar transitions at md (768px)');
  assert.ok(sidebarSrc.includes('md:transition-none'), 'AppSidebar snaps cleanly without lag across 768px breakpoint');
  assert.ok(sidebarSrc.includes('max-w-[85vw]'), 'Mobile drawer constrains width on narrow viewports');
  assert.ok(sidebarSrc.includes('min-h-[40px]'), 'AppSidebar uses touch-friendly >=40px links/buttons');
  assert.ok(headerSrc.includes('md:hidden') && headerSrc.includes('lg:hidden'), 'AppHeader hamburger collapses at md (768px) and search collapses cleanly below lg (1024px)');
  assert.ok(layoutSrc.includes('md:pl-64'), 'AppLayout offsets main content at md (768px)');
  assert.ok(cssSrc.includes('overflow-x: clip'), 'globals.css guards horizontal overflow without breaking sticky header');

  for (const { label, user, route } of ROLE_USERS) {
    const html = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: [route] },
        React.createElement(AppSidebar, {
          currentUser: user,
          isOpenMobile: true,
          onCloseMobile: () => {},
          onRequestLogout: () => {},
        })
      )
    );
    assert.ok(html.includes('aria-label="Close sidebar"'), `${label}: renders mobile drawer close button`);
    assert.ok(html.includes('min-h-[40px]'), `${label}: renders >=40px nav targets`);

    const headerHtml = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: [route] },
        React.createElement(AppHeader, {
          currentUser: user,
          onOpenMobileMenu: () => {},
        })
      )
    );
    assert.ok(headerHtml.includes('aria-label="Open navigation sidebar"'), `${label}: header renders hamburger trigger`);
  }
});

test('CompletedDealsPage & Detail: Responsive cards (<768px), desktop table (>=768px), and 2-col mobile toolbar', () => {
  const dealsSrc = readClientSrc('features/sales-dashboard/CompletedDealsPage.tsx');
  const detailSrc = readClientSrc('features/sales-dashboard/CompletedDealDetailPage.tsx');

  assert.ok(dealsSrc.includes('data-testid="completed-deals-mobile-cards"'), 'Renders dedicated mobile cards container');
  assert.ok(dealsSrc.includes('md:hidden p-4 flex flex-col gap-3'), 'Mobile cards use p-4 and gap-3 below md');
  assert.ok(dealsSrc.includes('hidden md:block overflow-x-auto custom-scrollbar'), 'Desktop table preserved at md+');
  assert.ok(dealsSrc.includes('w-full md:w-80'), 'Search input spans w-full on mobile and md:w-80 on desktop');
  assert.ok(dealsSrc.includes('grid grid-cols-2 sm:flex'), 'Refresh and Sales Dashboard sit in 2-col mobile grid');
  assert.ok(dealsSrc.includes('Confirmed Deal'), 'Mobile cards show Confirmed Deal badge');
  assert.ok(dealsSrc.includes('href={`tel:${deal.mobile}`}'), 'Mobile cards expose clickable tel: links');
  assert.ok(dealsSrc.includes('w-full min-h-[40px] justify-center'), 'Mobile cards expose full-width >=40px View Details button');
  assert.ok(detailSrc.includes('grid grid-cols-2 sm:flex'), 'Detail page header actions stack in 2-col grid on mobile');
  assert.ok(detailSrc.includes('break-all'), 'Detail page wraps long emails safely');
});

test('LeadWorkflowPage & Child Components: Responsive Profile Header, Journey Progress, Follow-up Form, and History', () => {
  const workflowSrc = readClientSrc('features/sales-dashboard/LeadWorkflowPage.tsx');
  const journeySrc = readClientSrc('features/sales-dashboard/components/CustomerJourneyBreadcrumb.tsx');
  const formSrc = readClientSrc('features/sales-dashboard/components/FollowUpUpdateForm.tsx');
  const historySrc = readClientSrc('features/sales-dashboard/components/PreviousFollowUpHistorySection.tsx');
  const hierarchySrc = readClientSrc('components/ui/LeadHierarchyDisplay.tsx');

  assert.ok(workflowSrc.includes('flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'), 'Lead information header stacks on mobile and aligns inline on sm+');
  assert.ok(workflowSrc.includes('grid grid-cols-2 sm:flex sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto'), 'Lead action buttons sit in a balanced 2-column mobile grid');
  assert.ok(workflowSrc.includes('whitespace-normal text-center leading-tight'), 'Longer lead action button labels wrap instead of clipping');
  assert.ok(workflowSrc.includes('flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between'), 'Profile header stacks on mobile and aligns inline on sm+');
  assert.ok(workflowSrc.includes('overflow-x-hidden'), 'LeadWorkflowPage prevents horizontal page overflow');
  assert.ok(workflowSrc.includes('max-h-[92vh] overflow-y-auto'), 'Workflow modals are viewport-height bounded');
  assert.ok(hierarchySrc.includes('flex flex-wrap items-center gap-1.5 min-w-0 max-w-full'), 'Reporting hierarchy pills wrap cleanly on mobile');

  assert.ok(journeySrc.includes('grid-cols-1 sm:grid-cols-2 md:grid-cols-7 lg:grid-cols-7'), 'Journey progress stacks cleanly on mobile and displays 7 horizontal columns at md+');
  assert.ok(journeySrc.includes('w-full h-2.5 rounded-full overflow-hidden bg-slate-100'), 'Journey progress bar track has explicit height and rounded overflow containment');

  assert.ok(formSrc.includes('grid grid-cols-3 gap-2'), 'Channel buttons use 3-column layout');
  assert.ok(formSrc.includes('grid grid-cols-2 sm:grid-cols-3 gap-2'), 'Outcome buttons use 2-col mobile grid');
  assert.ok(formSrc.includes('whitespace-normal break-words leading-snug'), 'Outcome labels wrap cleanly without truncation clipping on mobile');
  assert.ok(!formSrc.includes('<span className="truncate">{meta.popupLabel}</span>'), 'Outcome labels must not truncate with ellipsis on small viewports');
  assert.ok(formSrc.includes('grid grid-cols-1 sm:grid-cols-2 gap-3'), 'Next Follow-up Date/Time inputs stack 1-col on mobile and 2-col on sm+');
  assert.ok(formSrc.includes('w-full sm:w-auto min-h-[40px] justify-center'), 'Update Follow-up submit button is full-width on mobile with >=40px target');

  assert.ok(historySrc.includes('whitespace-pre-wrap break-words'), 'History notes wrap cleanly without horizontal scroll');
  assert.ok(historySrc.includes('break-all sm:break-words'), 'History uppercase/snake_case badges wrap safely on narrow screens');
});

test('All-Role Tables, Dashboards & Modals: Overflow containment, mobile cards, and >=40px tap targets', () => {
  const checkedPages = [
    'features/admin/AdminDashboardPage.tsx',
    'features/sales-dashboard/SalesDashboardPage.tsx',
    'features/follow-ups/PendingFollowUpsPage.tsx',
    'features/manager/ManagerPendingFollowUpsPage.tsx',
    'features/follow-ups/FutureFollowUpsPage.tsx',
    'features/manager/ManagerTeamPage.tsx',
    'features/admin/EmployeeManagementPage.tsx',
    'features/admin/AddEmployeePage.tsx',
    'features/duplicate-data/DuplicateDataPage.tsx',
    'features/activities/ActivitiesTimelinePage.tsx',
    'features/notifications/NotificationsPage.tsx',
  ];

  for (const rel of checkedPages) {
    const src = readClientSrc(rel);
    assert.ok(src.includes('overflow-x-hidden'), `${rel} applies overflow-x-hidden containment`);
  }

  for (const tableFile of [
    'features/leads/components/UnassignedLeadTable.tsx',
    'features/leads/components/RejectedLeadTable.tsx',
    'features/manager/ManagerTeamPage.tsx',
    'features/manager/components/TeamStrengthPanel.tsx',
    'features/admin/EmployeeManagementPage.tsx',
    'features/duplicate-data/DuplicateDataPage.tsx',
    'features/follow-ups/components/FutureFollowUpLeadsModal.tsx',
  ]) {
    const src = readClientSrc(tableFile);
    assert.ok(src.includes('md:hidden') && src.includes('hidden md:block'), `${tableFile} renders mobile card view below 768px and preserves desktop table`);
  }

  for (const modalFile of [
    'features/manager/components/AssignAgentModal.tsx',
    'features/manager/components/ReassignAgentLeadsModal.tsx',
    'features/manager/components/ReassignLeadModal.tsx',
    'features/manager/components/RemoveTeamAgentModal.tsx',
    'features/leads/components/AssignLeadModal.tsx',
    'features/sales-dashboard/components/QuickCallLogModal.tsx',
    'components/auth/ChangePasswordModal.tsx',
  ]) {
    const src = readClientSrc(modalFile);
    assert.ok(src.includes('max-h-[92vh]'), `${modalFile} bounds dialog height inside mobile viewports`);
  }
});
