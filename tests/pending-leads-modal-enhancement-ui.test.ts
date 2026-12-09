/**
 * Neuways CRM - Pending Leads Modal Enhancement UI & Component Tests
 *
 * Covers Module 1, Module 2, Module 4, Module 7A, 7B, and 7D:
 * 1. Phone normalization edge cases (formatted domestic, (+91), trunk 0 after +91,
 *    00-prefix international, masked/invalid numbers, no duplicated country codes).
 * 2. LeadMobileContactActions popover SSR state (closed trigger vs Call tel: + official
 *    WhatsApp https://wa.me/ menu items, safe invalid handling, close-on-select, viewport clamp).
 * 3. Shared lead-list & Pending Leads modal integration across SalesFollowUpManager,
 *    FilteredPendingLeadsModal, FutureFollowUpLeadsModal, PendingFollowUpsPage,
 *    ManagerPendingFollowUpsPage, LeadQualificationTable, WorkloadRecordsDrilldown,
 *    and LeadWorkflowPage.
 * 4. Responsive layout markers in Pending Leads Modal (mobile cards md:hidden, desktop table hidden md:block,
 *    full-width primary Update Follow-up button, touch-friendly controls).
 * 5. Continuation from exact pending stage in QuickCallLogModal & FollowUpUpdateForm:
 *    - Lead at CONNECTED (10%) preserves saved context, outcome badge, 10% journey progress,
 *      existing scheduled follow-up, previous remark, stage locks, and previous activity history.
 *    - FollowUpUpdateForm defaults to nextEligibleOutcome (DETAILS_SHARED) when highestCompletedIndex >= 0
 *      without resetting to NO_ANSWER or restarting journey from zero.
 */

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { api } from '../src/services/api.js';
import { resolveLeadContactLinks } from '../src/utils/phone.js';
import { LeadMobileContactActions } from '../src/components/ui/LeadMobileContactActions.js';
import { QuickCallLogModal } from '../src/features/sales-dashboard/components/QuickCallLogModal.js';
import {
  SalesFollowUpManager,
  toQuickActionLeadItem,
} from '../src/features/sales-dashboard/components/SalesFollowUpManager.js';
import type { SalesFollowUpItem, SalesFollowUpScheduleData } from '../src/types/enquiry.types.js';
import type { NewLeadItem } from '../src/features/sales-dashboard/types/dashboard.types.js';

after(() => {
  (api as { authChannel?: BroadcastChannel | null }).authChannel?.close?.();
});

const CLIENT_SRC = path.resolve(import.meta.dirname, '../src');

function readClientFile(relPath: string): string {
  return fs.readFileSync(path.join(CLIENT_SRC, relPath), 'utf8');
}

test('Module 1 (Phone): Normalization handles edge formats without duplicating country codes or auto-opening', () => {
  const parenPlus = resolveLeadContactLinks('(+91) 98765-43210');
  assert.equal(parenPlus.isValid, true);
  assert.equal(parenPlus.telHref, 'tel:+919876543210');
  assert.equal(parenPlus.whatsappHref, 'https://wa.me/919876543210');

  const plus91Zero = resolveLeadContactLinks('+91 098765 43210');
  assert.equal(plus91Zero.isValid, true);
  assert.equal(plus91Zero.telHref, 'tel:+919876543210');
  assert.equal(plus91Zero.whatsappHref, 'https://wa.me/919876543210');

  const dblZeroIn = resolveLeadContactLinks('0091 09876543210');
  assert.equal(dblZeroIn.isValid, true);
  assert.equal(dblZeroIn.telHref, 'tel:+919876543210');
  assert.equal(dblZeroIn.whatsappHref, 'https://wa.me/919876543210');

  const intlUk = resolveLeadContactLinks('+44 (20) 7946-0958');
  assert.equal(intlUk.isValid, true);
  assert.equal(intlUk.telHref, 'tel:+442079460958');
  assert.equal(intlUk.whatsappHref, 'https://wa.me/442079460958');

  const intlUs = resolveLeadContactLinks('+1 415 555 2671');
  assert.equal(intlUs.isValid, true);
  assert.equal(intlUs.telHref, 'tel:+14155552671');
  assert.equal(intlUs.whatsappHref, 'https://wa.me/14155552671');

  for (const invalid of ['', '   ', null, undefined, '••••3210', '98765***10', '12345', 'NA']) {
    const res = resolveLeadContactLinks(invalid);
    assert.equal(res.isValid, false, `Expected invalid phone for: ${String(invalid)}`);
    assert.equal(res.telHref, null);
    assert.equal(res.whatsappHref, null);
  }
});

test('Module 1 (UI Popover): LeadMobileContactActions toggles compact Call & WhatsApp menu cleanly', () => {
  const closedHtml = renderToStaticMarkup(
    React.createElement(LeadMobileContactActions, {
      displayMobile: '+91 98765 43210',
      leadName: 'Aarav Mehta',
      defaultOpen: false,
    })
  );
  assert.ok(closedHtml.includes('data-testid="lead-mobile-contact-trigger"'));
  assert.ok(closedHtml.includes('+91 98765 43210'));
  assert.equal(closedHtml.includes('https://wa.me/'), false, 'Must not expose WhatsApp auto-launch when closed');
  assert.equal(closedHtml.includes('tel:+919876543210'), false, 'Popover stays closed until clicked');

  const openHtml = renderToStaticMarkup(
    React.createElement(LeadMobileContactActions, {
      displayMobile: '98765-43210',
      leadName: 'Aarav Mehta',
      defaultOpen: true,
    })
  );
  assert.ok(openHtml.includes('data-testid="lead-mobile-contact-popover"'));
  assert.ok(openHtml.includes('href="tel:+919876543210"'));
  assert.ok(openHtml.includes('href="https://wa.me/919876543210"'));
  assert.ok(openHtml.includes('Call'));
  assert.ok(openHtml.includes('WhatsApp'));

  const invalidOpenHtml = renderToStaticMarkup(
    React.createElement(LeadMobileContactActions, {
      displayMobile: '••••3210',
      leadName: 'Masked Lead',
      defaultOpen: true,
    })
  );
  assert.ok(invalidOpenHtml.includes('data-testid="lead-contact-unavailable"'));
  assert.equal(invalidOpenHtml.includes('https://wa.me/'), false);

  const popoverSrc = readClientFile('components/ui/LeadMobileContactActions.tsx');
  assert.ok(popoverSrc.includes('onClick={() => setIsOpen(false)}'), 'Menu closes after choosing Call or WhatsApp');
  assert.ok(popoverSrc.includes("maxWidth: 'calc(100vw - 24px)'"), 'Clamps popover inside small mobile screens');
  assert.ok(popoverSrc.includes('menuRef.current?.getBoundingClientRect()'), 'Measures popover bounds dynamically');
});

test('Module 1 & 4 (Modals & Shared Lists): Use LeadMobileContactActions & responsive mobile card layouts', () => {
  const salesFollowUpSrc = readClientFile('features/sales-dashboard/components/SalesFollowUpManager.tsx');
  assert.ok(salesFollowUpSrc.includes('<LeadMobileContactActions'), 'SalesFollowUpManager uses shared LeadMobileContactActions');
  assert.equal(salesFollowUpSrc.includes('href={`tel:${item.mobile}`}'), false, 'Removes direct tel link in Pending Leads modal');
  assert.ok(salesFollowUpSrc.includes('data-testid="followup-stage-modal-mobile-cards"'), 'Adds responsive mobile customer cards container');
  assert.ok(salesFollowUpSrc.includes('md:hidden'), 'Shows mobile customer cards below md');
  assert.ok(salesFollowUpSrc.includes('hidden md:block'), 'Shows desktop table at md and above');
  assert.ok(salesFollowUpSrc.includes('disabled={Boolean(item.isDoNotContact)}'), 'Disables Update Follow-up for DNC leads');

  const filteredModalSrc = readClientFile('features/manager/components/FilteredPendingLeadsModal.tsx');
  assert.ok(filteredModalSrc.includes('<LeadMobileContactActions'), 'FilteredPendingLeadsModal uses shared LeadMobileContactActions');
  assert.ok(filteredModalSrc.includes('item.scheduledDate'), 'Displays scheduled date on filtered pending leads');
  assert.ok(filteredModalSrc.includes('item.previousRemark'), 'Displays last remark on filtered pending leads');

  const futureModalSrc = readClientFile('features/follow-ups/components/FutureFollowUpLeadsModal.tsx');
  assert.ok(futureModalSrc.includes('<LeadMobileContactActions'), 'FutureFollowUpLeadsModal uses shared LeadMobileContactActions');
  assert.equal(futureModalSrc.includes('href={`tel:${item.mobile}`}'), false, 'Removes direct tel links in FutureFollowUpLeadsModal');

  for (const rel of [
    'features/follow-ups/PendingFollowUpsPage.tsx',
    'features/manager/ManagerPendingFollowUpsPage.tsx',
    'features/sales-dashboard/components/LeadQualificationTable.tsx',
    'features/manager/components/WorkloadRecordsDrilldown.tsx',
  ]) {
    const src = readClientFile(rel);
    assert.ok(src.includes('<LeadMobileContactActions'), `${rel} integrates shared LeadMobileContactActions`);
  }

  const workflowSrc = readClientFile('features/sales-dashboard/LeadWorkflowPage.tsx');
  assert.ok(workflowSrc.includes('resolveLeadContactLinks'), 'LeadWorkflowPage uses resolveLeadContactLinks normalization');
  assert.ok(workflowSrc.includes('contactLinks.telHref'), 'LeadWorkflowPage uses normalized Call href');
  assert.ok(workflowSrc.includes('contactLinks.whatsappHref'), 'LeadWorkflowPage uses normalized WhatsApp href');

  const pendingItem: SalesFollowUpItem = {
    enquiryId: 'enq-connected-10',
    taskId: 'task-overdue-1',
    customerName: 'Riya Kapoor',
    mobile: '9876543210',
    normalizedMobile: '+919876543210',
    projectName: 'Skyline Heights',
    preferredContactMethod: 'WHATSAPP',
    isDoNotContact: false,
    followUpDate: '2026-12-01',
    followUpTime: '10:30 AM',
    scheduledAt: '2026-12-01T05:00:00.000Z',
    bucket: 'PENDING',
    purpose: 'CALL',
    taskStatus: 'PENDING',
    currentStage: 'FOLLOW_UP',
    assignedAgentId: 'sales-1',
    assignedAgentName: 'Vikram Singh',
    journeyProgress: 10,
    journeyProgressStage: 'Connected & Discussed',
    journeyMilestones: [
      {
        key: 'CONNECTED',
        label: 'Connected & Discussed',
        percentage: 10,
        completedAt: '2026-11-30T10:00:00.000Z',
        completedByName: 'Vikram Singh',
      },
    ],
    lastFollowUpOutcome: 'CONNECTED',
    previousRemark: 'Customer liked 3BHK layout, asked for updated payment sheet',
    nextScheduledAction: 'Call • 2026-12-01 10:30 AM',
  };

  const quickLead = toQuickActionLeadItem(pendingItem, 0);
  assert.equal(quickLead.lastFollowUpOutcome, 'CONNECTED');
  assert.equal(quickLead.journeyProgress, 10);
  assert.equal(quickLead.preferredContactMethod, 'WHATSAPP');
  assert.equal(quickLead.normalizedMobile, '+919876543210');
  assert.equal(quickLead.journeyMilestones?.length, 1);

  const emptySchedule: SalesFollowUpScheduleData = {
    businessTimezone: 'Asia/Kolkata',
    evaluatedAt: '2026-12-09T10:00:00.000Z',
    counts: { pending: 1, today: 0, future: 0 },
    pending: [pendingItem],
    today: [],
    future: [],
  };

  const managerSummaryHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(SalesFollowUpManager, {
        schedule: emptySchedule,
        onRefresh: () => {},
      })
    )
  );
  assert.ok(managerSummaryHtml.includes('Pending Leads'));
});

test('Module 2 & 4 (Follow-up Continuation & Preservation): QuickCallLogModal + FollowUpUpdateForm preserve Connected (10%) context and never reset to NO_ANSWER', () => {
  const connectedLead: NewLeadItem = {
    id: 'enq-connected-10',
    srNo: '01',
    name: 'Riya Kapoor',
    initials: 'RK',
    avatarColor: 'bg-blue-100 text-brand-primary',
    mobile: '9876543210',
    rawMobile: '9876543210',
    normalizedMobile: '+919876543210',
    price: '90 Lakhs',
    remark: 'Customer liked 3BHK layout, asked for updated payment sheet',
    isMockData: true,
    currentStage: 'FOLLOW_UP',
    nextFollowUpDate: '2026-12-01',
    nextFollowUpTime: '10:30 AM',
    lastFollowUpOutcome: 'CONNECTED',
    journeyProgress: 10,
    journeyProgressStage: 'Connected & Discussed',
    journeyMilestones: [
      {
        key: 'CONNECTED',
        label: 'Connected & Discussed',
        percentage: 10,
        completedAt: '2026-11-30T10:00:00.000Z',
        completedByName: 'Vikram Singh',
      },
    ],
    projectName: 'Skyline Heights',
    preferredContactMethod: 'WHATSAPP',
  };

  const modalHtml = renderToStaticMarkup(
    React.createElement(QuickCallLogModal, {
      lead: connectedLead,
      taskId: 'task-overdue-1',
      isOpen: true,
      onClose: () => {},
      onLogged: () => {},
    })
  );

  assert.ok(modalHtml.includes('Riya Kapoor'), 'Displays customer name');
  assert.ok(modalHtml.includes('data-testid="lead-mobile-contact-trigger"'), 'Header mobile number uses interactive Call & WhatsApp trigger');
  assert.ok(modalHtml.includes('data-testid="quick-log-saved-context"'), 'Displays preserved saved context card');
  assert.ok(modalHtml.includes('data-testid="quick-log-previous-outcome-badge"'), 'Displays previous outcome badge');
  assert.ok(modalHtml.includes('Previous: Connected &amp; Discussed') || modalHtml.includes('Previous: Connected & Discussed'));
  assert.ok(modalHtml.includes('Journey 10%'), 'Preserves 10% journey progress');
  assert.ok(modalHtml.includes('2026-12-01'), 'Displays existing scheduled follow-up date');
  assert.ok(modalHtml.includes('10:30 AM'), 'Displays existing scheduled follow-up time');
  assert.ok(modalHtml.includes('Customer liked 3BHK layout'), 'Preserves previous remark');
  assert.ok(modalHtml.includes('data-testid="journey-stage-progress-pill"'), 'Displays stage lock counter');
  assert.ok(modalHtml.includes('1/8 stages completed'), 'Shows Connected milestone already completed');
  assert.ok(modalHtml.includes('Next: Details Shared'), 'Advances default recommendation to next stage Details Shared');
  assert.ok(modalHtml.includes('data-testid="quick-log-history-section"'), 'Includes Previous Activity History panel');
  assert.ok(modalHtml.includes('min-h-[40px]'), 'Uses touch-friendly controls');

  const formSrc = readClientFile('features/sales-dashboard/components/FollowUpUpdateForm.tsx');
  assert.ok(
    formSrc.includes('if (state.highestCompletedIndex >= 0 && state.nextEligibleOutcome)') &&
      formSrc.includes('return state.nextEligibleOutcome;'),
    'Defaults follow-up outcome to next eligible milestone instead of resetting to NO_ANSWER'
  );
  assert.ok(
    formSrc.includes('initializedSessionRef') && formSrc.includes('hasUserInteractedRef'),
    'Prevents async lead hydration from clearing typed user notes'
  );
  assert.equal(
    formSrc.includes("max-h-[78vh]"),
    false,
    'Avoids nested fixed height scroll container inside QuickCallLogModal'
  );
});
