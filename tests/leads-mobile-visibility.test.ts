/**
 * Neuways CRM - Frontend Leads / Enquiries Mobile Visibility Regression Tests
 *
 * Verifies authorized mobile numbers render verbatim (preserving country codes
 * and formatting) without client-side masking, while keeping global masking
 * utilities and Admin-only Excel export / duplicate privacy intact.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mapEnquiryToNewLeadItem } from '../src/features/sales-dashboard/hooks/useSalesDashboard.js';
import { maskPhoneNumber } from '../src/utils/phone.js';
import type { IEnquiry } from '../src/types/enquiry.types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_SRC = path.join(__dirname, '../src');

const readSrc = (rel: string) => fs.readFileSync(path.join(CLIENT_SRC, rel), 'utf-8');

const makeEnquiry = (overrides: Partial<IEnquiry>): IEnquiry => ({
  id: 'enq-1',
  name: 'Test Prospect',
  mobile: '7838741234',
  normalizedMobile: '+917838741234',
  status: 'ACTIVE',
  isActive: true,
  currentStage: 'FOLLOW_UP',
  createdAt: '2026-12-20T06:00:00.000Z',
  updatedAt: '2026-12-20T06:00:00.000Z',
  ...overrides,
});

test('mapEnquiryToNewLeadItem preserves full 10-digit Indian mobile numbers without masking', () => {
  const row = mapEnquiryToNewLeadItem(makeEnquiry({ mobile: '7838741234' }), 0);
  assert.strictEqual(row.mobile, '7838741234');
  assert.strictEqual(row.rawMobile, '7838741234');
  assert.strictEqual(row.normalizedMobile, '+917838741234');
  assert.ok(!row.mobile.includes('•'), 'Must not mask authorized mobile with bullet dots');
});

test('mapEnquiryToNewLeadItem preserves country codes and existing formatting', () => {
  const indianFormatted = mapEnquiryToNewLeadItem(
    makeEnquiry({ mobile: '+91 98765 43210', normalizedMobile: '+919876543210' }),
    0,
  );
  assert.strictEqual(indianFormatted.mobile, '+91 98765 43210');

  const leadingZero = mapEnquiryToNewLeadItem(
    makeEnquiry({ mobile: '09876543210', normalizedMobile: '+919876543210' }),
    1,
  );
  assert.strictEqual(leadingZero.mobile, '09876543210');

  const international = mapEnquiryToNewLeadItem(
    makeEnquiry({ mobile: '+1 (415) 555-2671', normalizedMobile: '+14155552671' }),
    2,
  );
  assert.strictEqual(international.mobile, '+1 (415) 555-2671');
});

test('mapEnquiryToNewLeadItem does not reconstruct masked mobile strings from server', () => {
  const maskedFromServer = mapEnquiryToNewLeadItem(
    makeEnquiry({ mobile: '783874••••', normalizedMobile: undefined }),
    0,
  );
  assert.strictEqual(maskedFromServer.mobile, '783874••••');
  assert.strictEqual(maskedFromServer.rawMobile, '783874••••');
});

test('mapEnquiryToNewLeadItem falls back to normalizedMobile only when mobile is blank', () => {
  const row = mapEnquiryToNewLeadItem(
    makeEnquiry({ mobile: '   ', normalizedMobile: '+919811122233' }),
    0,
  );
  assert.strictEqual(row.mobile, '+919811122233');
  assert.strictEqual(row.rawMobile, undefined);
});

test('maskPhoneNumber utility remains intact for other modules', () => {
  assert.strictEqual(maskPhoneNumber('7838741234'), '783874••••');
});

test('Leads tables and mobile cards display authorized lead.mobile verbatim without masking', () => {
  const newLeadTable = readSrc('features/sales-dashboard/components/NewLeadTable.tsx');
  const displayMatches = newLeadTable.match(/displayMobile=\{lead\.mobile\}/g) || [];
  assert.ok(displayMatches.length >= 2, 'NewLeadTable passes displayMobile={lead.mobile} on both mobile cards and desktop table');
  assert.ok(!newLeadTable.includes('maskPhoneNumber'), 'NewLeadTable does not mask mobile numbers');

  const unassignedTable = readSrc('features/leads/components/UnassignedLeadTable.tsx');
  const unassignedMatches = unassignedTable.match(/displayMobile=\{lead\.mobile\}/g) || [];
  assert.ok(unassignedMatches.length >= 2, 'UnassignedLeadTable passes displayMobile={lead.mobile} on both mobile cards and desktop table');
  assert.ok(!unassignedTable.includes('maskPhoneNumber'), 'UnassignedLeadTable does not mask mobile numbers');

  const leadsPage = readSrc('features/leads/LeadsPage.tsx');
  assert.ok(!leadsPage.includes('maskPhoneNumber'), 'LeadsPage does not mask mobile numbers');
  assert.ok(leadsPage.includes('mapEnquiryToNewLeadItem'), 'LeadsPage uses shared mapper');

  const completedDeals = readSrc('features/sales-dashboard/CompletedDealsPage.tsx');
  assert.ok(completedDeals.includes('{deal.mobile}'), 'CompletedDealsPage displays full deal.mobile');

  const workflowPage = readSrc('features/sales-dashboard/LeadWorkflowPage.tsx');
  assert.ok(workflowPage.includes('lead?.mobile'), 'LeadWorkflowPage displays full lead.mobile');
});

test('Admin-only Excel export restriction remains intact alongside mobile visibility fix', () => {
  const newLeadTable = readSrc('features/sales-dashboard/components/NewLeadTable.tsx');
  assert.ok(newLeadTable.includes('{isAdmin && ('), 'Export All Leads button remains ADMIN-only');
});
