import assert from 'node:assert';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CUSTOMER_JOURNEY_BREADCRUMB_MILESTONES,
  deriveCustomerJourneyView,
} from '../src/features/sales-dashboard/components/CustomerJourneyBreadcrumb.js';
import type { IEnquiry } from '../src/types/enquiry.types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function makeBaseLead(overrides: Partial<IEnquiry> = {}): IEnquiry {
  return {
    id: 'lead-1',
    name: 'Test Customer',
    mobile: '+919876543210',
    status: 'ACTIVE',
    isActive: true,
    currentStage: 'FOLLOW_UP',
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

test('CustomerJourneyBreadcrumb Component: Renders all 7 milestones between Enquiry Profile and Follow-up & Next Action', () => {
  const breadcrumbPath = path.join(
    __dirname,
    '../src/features/sales-dashboard/components/CustomerJourneyBreadcrumb.tsx'
  );
  const workflowPath = path.join(__dirname, '../src/features/sales-dashboard/LeadWorkflowPage.tsx');

  assert.ok(fs.existsSync(breadcrumbPath), 'CustomerJourneyBreadcrumb.tsx must exist');
  const breadcrumbSrc = fs.readFileSync(breadcrumbPath, 'utf-8');
  const workflowSrc = fs.readFileSync(workflowPath, 'utf-8');

  // Verify all 7 milestone labels and percentages
  assert.strictEqual(CUSTOMER_JOURNEY_BREADCRUMB_MILESTONES.length, 7, 'Defines 7 customer journey milestones');
  for (const label of [
    'Connected & Discussed',
    'Details Shared',
    'Meeting Planned',
    'Site Visit Planned',
    'Meeting Done',
    'Site Visit Done',
    'Deal Done',
  ]) {
    assert.ok(breadcrumbSrc.includes(label), `Displays milestone: ${label}`);
  }

  // Visual states & styling
  assert.ok(breadcrumbSrc.includes('bg-emerald-600') && breadcrumbSrc.includes('Check'), 'Completed steps use green with Check icon');
  assert.ok(breadcrumbSrc.includes('bg-blue-50') && breadcrumbSrc.includes('border-blue-400'), 'Current milestone uses blue highlight');
  assert.ok(breadcrumbSrc.includes('bg-slate-50') && breadcrumbSrc.includes('Upcoming'), 'Upcoming steps use grey styling');
  assert.ok(breadcrumbSrc.includes('journey-progress-bar-fill'), 'Includes connecting horizontal progress track');
  assert.ok(breadcrumbSrc.includes('lg:grid-cols-7'), 'Uses responsive desktop/mobile layout');
  assert.ok(breadcrumbSrc.includes('Commercial Activity Status: Negotiation'), 'Displays separate commercial Negotiation panel');
  assert.ok(breadcrumbSrc.includes("userRole === 'ADMIN'") && breadcrumbSrc.includes('admin-journey-correct-btn'), 'Strictly gates Admin Correction to ADMIN role with audit modal');

  // LeadWorkflowPage placement: Enquiry Profile -> CustomerJourneyBreadcrumb -> Follow-up & Next Action -> PreviousFollowUpHistorySection
  const profilePos = workflowSrc.indexOf('Enquiry Profile');
  const journeyPos = workflowSrc.indexOf('<CustomerJourneyBreadcrumb');
  const followUpPos = workflowSrc.indexOf('Follow-up &amp; Next Action');
  const historyPos = workflowSrc.indexOf('<PreviousFollowUpHistorySection');

  assert.ok(
    profilePos !== -1 &&
      journeyPos !== -1 &&
      followUpPos !== -1 &&
      historyPos !== -1 &&
      profilePos < journeyPos &&
      journeyPos < followUpPos &&
      followUpPos < historyPos,
    'LeadWorkflowPage renders CustomerJourneyBreadcrumb between Enquiry Profile and Follow-up & Next Action'
  );
});

test('CustomerJourneyBreadcrumb State Logic: Forward-only states, skipped steps, negotiation, and timestamps', () => {
  // Initial 0% -> first step is CURRENT (blue), rest UPCOMING (grey)
  const freshView = deriveCustomerJourneyView(makeBaseLead());
  assert.strictEqual(freshView.progressPercent, 0);
  assert.strictEqual(freshView.steps[0].state, 'CURRENT');
  assert.strictEqual(freshView.steps[1].state, 'UPCOMING');

  // After jumping from Meeting Planned (30%) directly to Site Visit Done (60%)
  const jumpedView = deriveCustomerJourneyView(
    makeBaseLead({
      journeyProgress: 60,
      journeyProgressStage: 'Site Visit Done',
      lastFollowUpOutcome: 'NEGOTIATION',
      negotiation: {
        quotedPrice: 9500000,
        customerOfferedPrice: 8800000,
        finalNegotiatedAmount: 9100000,
        paymentTerms: '20:80 CLP',
        remarks: 'Discussing discount',
      },
      journeyMilestones: [
        { key: 'CONNECTED', label: 'Connected & Discussed', percentage: 10, completedAt: '2026-12-01T10:00:00Z', completedByName: 'Rahul' },
        { key: 'DETAILS_SHARED', label: 'Details Shared', percentage: 20, completedAt: '2026-12-01T11:00:00Z', completedByName: 'Rahul' },
        { key: 'MEETING_SCHEDULED', label: 'Meeting Planned', percentage: 30, completedAt: '2026-12-01T12:00:00Z', completedByName: 'Rahul' },
        { key: 'SITE_VISIT_COMPLETED', label: 'Site Visit Done', percentage: 60, completedAt: '2026-12-02T15:00:00Z', completedByName: 'Vikram' },
      ],
    })
  );

  assert.strictEqual(jumpedView.progressPercent, 60);
  assert.strictEqual(jumpedView.steps[0].state, 'COMPLETED');
  assert.strictEqual(jumpedView.steps[1].state, 'COMPLETED');
  assert.strictEqual(jumpedView.steps[2].state, 'COMPLETED');
  assert.strictEqual(jumpedView.steps[3].state, 'SKIPPED', 'Unrequired Site Visit Planned stays optional/grey');
  assert.strictEqual(jumpedView.steps[4].state, 'SKIPPED', 'Unrequired Meeting Done stays optional/grey');
  assert.strictEqual(jumpedView.steps[5].state, 'COMPLETED', 'Site Visit Done stays completed');
  assert.strictEqual(jumpedView.steps[6].state, 'CURRENT', 'Deal Done highlighted as next milestone');
  assert.strictEqual(jumpedView.hasNegotiationStatus, true, 'Exposes Negotiation commercial status separately');

  // 100% Deal Done
  const doneView = deriveCustomerJourneyView(
    makeBaseLead({
      journeyProgress: 100,
      journeyProgressStage: 'Deal Done',
      currentStage: 'DEAL_DONE',
      journeyMilestones: [
        { key: 'CONNECTED', label: 'Connected & Discussed', percentage: 10, completedAt: '2026-12-01T10:00:00Z' },
        { key: 'SITE_VISIT_COMPLETED', label: 'Site Visit Done', percentage: 60, completedAt: '2026-12-02T15:00:00Z' },
        { key: 'DEAL_DONE', label: 'Deal Done', percentage: 100, completedAt: '2026-12-03T16:00:00Z' },
      ],
    })
  );
  assert.strictEqual(doneView.progressPercent, 100);
  assert.strictEqual(doneView.steps[6].state, 'COMPLETED');
  assert.strictEqual(doneView.nextMilestone, null);
});
