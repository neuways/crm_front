/**
 * Neuways CRM - Manager Dashboard, Leads Page & Shared Header Mobile Responsiveness Tests
 *
 * Verifies:
 * 1. Shared AppHeader dynamic route breadcrumb resolver (Manager, Team Leader, Admin, Sales, detail & fallback routes).
 * 2. AppHeader mobile navbar order (Menu -> Dynamic Breadcrumb -> Mobile Search Icon -> NotificationBell -> Avatar).
 * 3. Root AppLayout flex/grid min-w-0 containment & globals.css .no-scrollbar utility.
 * 4. ManagerDashboardPage responsiveness (overflow-x-hidden, 4 actions grid/stack, 4-stage pipeline + top-right Inspect Leads,
 *    secondary status cards, mobileStagePills on SalesFollowUpManager, Agent Workload desktop table + mobile cards).
 * 5. LeadQualificationMatrix mobile summary grid-cols-2 & 8-bucket grid-cols-4 layouts.
 * 6. LeadsPage mobile Date Filter row alignment (Upload Date selector full-width above side-by-side From/To inputs).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { AppHeader, resolveHeaderBreadcrumb } from '../src/components/layout/AppHeader.js';
import { SalesFollowUpManager } from '../src/features/sales-dashboard/components/SalesFollowUpManager.js';
import type { SalesFollowUpScheduleData } from '../src/types/enquiry.types.js';
import type { UserProfile } from '../src/types/auth.types.js';

const CLIENT_SRC = path.resolve(import.meta.dirname, '../src');

function readClientSrc(rel: string): string {
  return fs.readFileSync(path.join(CLIENT_SRC, rel), 'utf8');
}

const MANAGER_USER: UserProfile = {
  id: '6ae312ecd398257866ecd710',
  name: 'Muskan Verma',
  email: 'muskan@nueways.local',
  role: 'MANAGER',
  isActive: true,
};

const EMPTY_SCHEDULE: SalesFollowUpScheduleData = {
  businessTimezone: 'Asia/Kolkata',
  counts: { pending: 2, today: 1, future: 3 },
  sevenStageCounts: {
    pending: { connected: 1, detailsShared: 1, meetingPlanned: 0, meetingDone: 0, siteVisitPlanned: 0, siteVisitDone: 0, dealDone: 0 },
    today: { connected: 0, detailsShared: 1, meetingPlanned: 0, meetingDone: 0, siteVisitPlanned: 0, siteVisitDone: 0, dealDone: 0 },
    future: { connected: 1, detailsShared: 0, meetingPlanned: 1, meetingDone: 0, siteVisitPlanned: 1, siteVisitDone: 0, dealDone: 0 },
  },
  pending: [],
  today: [],
  future: [],
};

test('resolveHeaderBreadcrumb: Maps Manager routes, dynamic details, trailing slashes, and fallbacks', () => {
  assert.deepEqual(resolveHeaderBreadcrumb('/manager/dashboard'), ['Sales', 'Dashboard']);
  assert.deepEqual(resolveHeaderBreadcrumb('/manager/dashboard/'), ['Sales', 'Dashboard']);
  assert.deepEqual(resolveHeaderBreadcrumb('/manager/leads'), ['Sales', 'Leads']);
  assert.deepEqual(resolveHeaderBreadcrumb('/manager/leads/'), ['Sales', 'Leads']);
  assert.deepEqual(resolveHeaderBreadcrumb('/manager/activities'), ['Sales', 'Activities']);
  assert.deepEqual(resolveHeaderBreadcrumb('/manager/team'), ['Sales', 'Sales Team']);
  assert.deepEqual(resolveHeaderBreadcrumb('/manager/sales-team'), ['Sales', 'Sales Team']);
  assert.deepEqual(resolveHeaderBreadcrumb('/manager/bulk-upload'), ['Sales', 'Bulk Upload']);
  assert.deepEqual(resolveHeaderBreadcrumb('/bulk-upload'), ['Sales', 'Bulk Upload']);
  assert.deepEqual(resolveHeaderBreadcrumb('/manager/leads/6ae312ecd398257866ecd710'), ['Sales', 'Leads', 'Lead Details']);
  assert.deepEqual(resolveHeaderBreadcrumb('/manager/leads/6ae312ecd398257866ecd710/workflow'), ['Sales', 'Leads', 'Lead Details']);
  assert.deepEqual(resolveHeaderBreadcrumb('/manager/follow-ups/pending'), ['Sales', 'Pending Follow-ups']);
  assert.deepEqual(resolveHeaderBreadcrumb('/manager/follow-ups/future'), ['Sales', 'Future Follow-ups']);
  assert.deepEqual(resolveHeaderBreadcrumb('/manager/completed-deals'), ['Sales', 'Completed Deals']);
  assert.deepEqual(resolveHeaderBreadcrumb('/manager/completed-deals/abc123'), ['Sales', 'Completed Deals', 'Deal Details']);
  assert.deepEqual(resolveHeaderBreadcrumb('/manager/rejected-deals'), ['Sales', 'Rejected Deals']);
  assert.deepEqual(resolveHeaderBreadcrumb('/manager/custom%20quarterly-report/'), ['Sales', 'Custom Quarterly Report']);
  assert.deepEqual(resolveHeaderBreadcrumb('/team-leader/leads'), ['Sales', 'Leads']);
});

test('AppHeader SSR: Renders dynamic breadcrumb in correct mobile order without overflowing controls', () => {
  const html = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: ['/manager/leads'] },
      React.createElement(AppHeader, {
        currentUser: MANAGER_USER,
        onOpenMobileMenu: () => {},
      })
    )
  );

  assert.ok(html.includes('data-testid="header-breadcrumb"'));
  assert.ok(html.includes('>Sales<') && html.includes('>Leads<'));

  const menuIdx = html.indexOf('aria-label="Open navigation sidebar"');
  const crumbIdx = html.indexOf('data-testid="header-breadcrumb"');
  const searchToggleIdx = html.indexOf('aria-label="Toggle search"');
  const bellIdx = html.indexOf('aria-label="View notifications');
  const avatarIdx = html.indexOf('>MV<');
  assert.ok(
    menuIdx !== -1 &&
      menuIdx < crumbIdx &&
      crumbIdx < searchToggleIdx &&
      searchToggleIdx < bellIdx &&
      bellIdx < avatarIdx,
    'Mobile navbar preserves exact visual order: Menu -> Breadcrumb -> Search -> Notification Bell -> Profile Avatar'
  );
  assert.ok(html.includes('min-h-[40px] min-w-[40px]'), 'Interactive navbar icons meet >= 40px tap target');
});

test('AppLayout & globals.css: Containment prevents flex horizontal overflow and defines no-scrollbar', () => {
  const appLayout = readClientSrc('components/layout/AppLayout.tsx');
  const globals = readClientSrc('styles/globals.css');

  assert.ok(appLayout.includes('flex-1 flex flex-col min-w-0 w-full'), 'AppLayout main wrapper applies min-w-0 w-full');
  assert.ok(appLayout.includes('max-w-7xl w-full min-w-0 mx-auto'), 'AppLayout main element applies min-w-0');
  assert.ok(globals.includes('.no-scrollbar'), 'globals.css defines .no-scrollbar utility');
});

test('ManagerDashboardPage & SalesFollowUpManager: Responsive mobile layout, cards, pills, and desktop table preserved', () => {
  const mgrDash = readClientSrc('features/manager/ManagerDashboardPage.tsx');

  assert.ok(mgrDash.includes('w-full max-w-full min-w-0 overflow-x-hidden space-y-6'), 'ManagerDashboardPage root has overflow-x-hidden + min-w-0');
  assert.ok(mgrDash.includes('grid grid-cols-3 gap-2 sm:flex'), '4 action buttons use 3-col secondary row + full-width CTA on mobile');
  assert.ok(mgrDash.includes('col-span-3 w-full sm:w-auto min-h-[40px]'), 'New Lead CTA spans full width underneath on mobile');
  assert.ok(mgrDash.includes('grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4'), '4-stage pipeline uses compact 2-column mobile grid');
  assert.ok(mgrDash.includes('grid grid-cols-2 lg:grid-cols-4 gap-3'), 'Secondary status cards use 2-column mobile grid');
  assert.ok(mgrDash.includes('hidden md:table'), 'Sales Team desktop table kept visible on >= md');
  assert.ok(mgrDash.includes('data-testid="team-workload-mobile-cards"'), 'Sales Team renders mobile Agent Workload Cards below md');
  assert.ok(mgrDash.includes('mobileStagePills={true}'), 'ManagerDashboardPage enables single-line horizontal follow-up stage pills on mobile');

  const pillsHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(SalesFollowUpManager, {
        schedule: EMPTY_SCHEDULE,
        viewerRole: 'MANAGER',
        classificationMode: 'manager_activity',
        mobileStagePills: true,
        onRefresh: () => {},
      })
    )
  );
  assert.ok(
    pillsHtml.includes('flex overflow-x-auto no-scrollbar gap-2 pb-1 whitespace-nowrap'),
    '7 stage filter pills use horizontally scrollable single-line container on mobile'
  );
});

test('LeadQualificationMatrix & LeadsPage: Matrix buckets and Upload Date side-by-side layout', () => {
  const matrix = readClientSrc('features/sales-dashboard/components/LeadQualificationMatrix.tsx');
  const leads = readClientSrc('features/leads/LeadsPage.tsx');

  assert.ok(matrix.includes('grid grid-cols-2 sm:flex'), 'Matrix counters use 2-column grid on mobile');
  assert.ok(matrix.includes('grid grid-cols-4 sm:flex sm:flex-wrap gap-2'), 'Matrix percentages use 4-col mobile bucket grid');

  assert.ok(leads.includes('w-full max-w-full min-w-0 overflow-x-hidden space-y-6'), 'LeadsPage root avoids horizontal overflow');
  assert.ok(leads.includes('grid grid-cols-2 sm:flex gap-2 w-full sm:w-auto min-w-0'), 'LeadsPage date inputs align side-by-side below Upload Date selector on mobile');
});
