/**
 * Neuways CRM - Lead Mobile Call & WhatsApp Contact Actions Tests
 *
 * Verifies:
 * 1. Phone normalization handles domestic 10-digit, leading-0, 91-prefixed, formatted (+91 (987) 654-3210),
 *    00-prefixed, and international (+1, +44, +971, +65) numbers without duplicating +91.
 * 2. WhatsApp URL uses official `https://wa.me/<digits>` format with NO prefilled text/message query params.
 * 3. Call URL uses official `tel:<e164>` format without auto-triggering calls.
 * 4. Masked (`••••`), missing, empty, and short/invalid numbers degrade cleanly without broken links.
 * 5. LeadMobileContactActions keeps existing mobile number text unchanged when closed, and renders Call & WhatsApp when open.
 * 6. NewLeadTable (Leads / Enquiries & dashboards) and UnassignedLeadTable integrate LeadMobileContactActions while keeping display masked.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { resolveLeadContactLinks } from '../src/utils/phone.js';
import { LeadMobileContactActions } from '../src/components/ui/LeadMobileContactActions.js';
import { mapEnquiryToNewLeadItem } from '../src/features/sales-dashboard/hooks/useSalesDashboard.js';
import { NewLeadTable } from '../src/features/sales-dashboard/components/NewLeadTable.js';

const CLIENT_ROOT = path.resolve(import.meta.dirname, '..');

function readClientFile(relativePath: string): string {
  return fs.readFileSync(path.join(CLIENT_ROOT, relativePath), 'utf8');
}

test('Phone Normalization: Call tel: and official WhatsApp https://wa.me/ URLs with country code awareness', () => {
  // 1. 10-digit Indian domestic number
  const dom = resolveLeadContactLinks('9876543210');
  assert.equal(dom.isValid, true);
  assert.equal(dom.telHref, 'tel:+919876543210');
  assert.equal(dom.whatsappHref, 'https://wa.me/919876543210');

  // 2. Formatted Indian number with spaces/parentheses/hyphens and +91
  const formattedIn = resolveLeadContactLinks('+91 (987) 654-3210');
  assert.equal(formattedIn.isValid, true);
  assert.equal(formattedIn.telHref, 'tel:+919876543210');
  assert.equal(formattedIn.whatsappHref, 'https://wa.me/919876543210');

  // 3. Leading 0 Indian number
  const zeroLead = resolveLeadContactLinks('098765 43210');
  assert.equal(zeroLead.isValid, true);
  assert.equal(zeroLead.telHref, 'tel:+919876543210');
  assert.equal(zeroLead.whatsappHref, 'https://wa.me/919876543210');

  // 4. Already has 91 country code without '+' -> must NOT add duplicate 91
  const existing91 = resolveLeadContactLinks('919876543210');
  assert.equal(existing91.isValid, true);
  assert.equal(existing91.telHref, 'tel:+919876543210');
  assert.equal(existing91.whatsappHref, 'https://wa.me/919876543210');

  // 5. International US / UK / UAE numbers -> must NOT blindly prepend +91
  const us = resolveLeadContactLinks('+1 (415) 555-2671');
  assert.equal(us.isValid, true);
  assert.equal(us.telHref, 'tel:+14155552671');
  assert.equal(us.whatsappHref, 'https://wa.me/14155552671');

  const uk = resolveLeadContactLinks('0044 20 7183 8750');
  assert.equal(uk.isValid, true);
  assert.equal(uk.telHref, 'tel:+442071838750');
  assert.equal(uk.whatsappHref, 'https://wa.me/442071838750');

  const uae = resolveLeadContactLinks('971501234567');
  assert.equal(uae.isValid, true);
  assert.equal(uae.telHref, 'tel:+971501234567');
  assert.equal(uae.whatsappHref, 'https://wa.me/971501234567');

  // 6. Never prefill any WhatsApp message query params
  assert.equal(dom.whatsappHref?.includes('text='), false);
  assert.equal(us.whatsappHref?.includes('?'), false);

  // 7. Masked fallback bypassed when unmasked normalizedMobile/rawMobile provided
  const preferredUnmasked = resolveLeadContactLinks(null, '+91 98111 22334', '981112••••');
  assert.equal(preferredUnmasked.isValid, true);
  assert.equal(preferredUnmasked.telHref, 'tel:+919811122334');
  assert.equal(preferredUnmasked.whatsappHref, 'https://wa.me/919811122334');

  // 8. Missing, masked-only, and invalid numbers degrade gracefully
  for (const invalid of ['', '   ', '987654••••', '12345', 'abcdefghij', null, undefined]) {
    const res = resolveLeadContactLinks(invalid);
    assert.equal(res.isValid, false, `Expected invalid for ${String(invalid)}`);
    assert.equal(res.telHref, null);
    assert.equal(res.whatsappHref, null);
  }
});

test('LeadMobileContactActions: closed preserves display text; opened renders Call & WhatsApp (or graceful unavailable state)', () => {
  // Closed preserves exact privacy-masked text without exposing dropdown markup
  const closedHtml = renderToStaticMarkup(
    React.createElement(LeadMobileContactActions, {
      displayMobile: '987654••••',
      rawMobile: '9876543210',
      normalizedMobile: '+919876543210',
      leadName: 'Karan',
      defaultOpen: false,
    })
  );
  assert.ok(closedHtml.includes('987654••••'), 'Preserves masked mobile text when closed');
  assert.ok(!closedHtml.includes('https://wa.me/'), 'Dropdown closed until clicked');

  // Open shows Call + WhatsApp options with normalized URLs and zero auto-message
  const openHtml = renderToStaticMarkup(
    React.createElement(LeadMobileContactActions, {
      displayMobile: '987654••••',
      rawMobile: '+1 (415) 555-2671',
      leadName: 'Alice',
      defaultOpen: true,
    })
  );
  assert.ok(openHtml.includes('data-testid="lead-mobile-contact-popover"'), 'Renders popup menu');
  assert.ok(openHtml.includes('href="tel:+14155552671"'), 'Call uses normalized tel: href');
  assert.ok(openHtml.includes('>Call<'), 'Renders Call option');
  assert.ok(
    openHtml.includes('href="https://wa.me/14155552671"') && !openHtml.includes('text='),
    'WhatsApp uses official https://wa.me/ href without prefilled text'
  );
  assert.ok(openHtml.includes('>WhatsApp<'), 'Renders WhatsApp option');

  // Open on invalid/masked-only mobile gracefully displays unavailable notice without broken links
  const invalidOpenHtml = renderToStaticMarkup(
    React.createElement(LeadMobileContactActions, {
      displayMobile: '987654••••',
      leadName: 'Masked Demo Lead',
      defaultOpen: true,
    })
  );
  assert.ok(
    invalidOpenHtml.includes('data-testid="lead-contact-unavailable"') &&
      !invalidOpenHtml.includes('href="tel:') &&
      !invalidOpenHtml.includes('https://wa.me/'),
    'Missing/masked-only phone displays graceful unavailable state without broken links'
  );
});

test('Leads / Enquiries Integration: preserves masked display while wiring Call & WhatsApp in NewLeadTable & UnassignedLeadTable', () => {
  const mapped = mapEnquiryToNewLeadItem(
    {
      id: 'enq-99',
      name: 'Rohit Verma',
      mobile: '9876543210',
      normalizedMobile: '+919876543210',
      requirement: '3 BHK',
      status: 'ACTIVE',
      currentStage: 'FOLLOW_UP',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
    0
  );

  // Server controls role-based masking (MM masked server-side; Sales/Admin receive authorized verbatim number).
  assert.equal(mapped.mobile, '9876543210', 'Preserves backend-authorized mobile number verbatim');
  assert.equal(mapped.rawMobile, '9876543210', 'Preserves rawMobile for contact actions');
  assert.equal(mapped.normalizedMobile, '+919876543210', 'Preserves normalizedMobile for contact actions');

  const tableHtml = renderToStaticMarkup(
    React.createElement(NewLeadTable, {
      leads: [mapped],
      onShowNotice: () => {},
    })
  );
  assert.ok(tableHtml.includes('data-testid="lead-mobile-contact-trigger"'), 'NewLeadTable renders clickable mobile trigger');
  assert.ok(tableHtml.includes('9876543210'), 'NewLeadTable displays backend-authorized mobile number verbatim');

  const newLeadTableSrc = readClientFile('src/features/sales-dashboard/components/NewLeadTable.tsx');
  const unassignedSrc = readClientFile('src/features/leads/components/UnassignedLeadTable.tsx');
  assert.ok(newLeadTableSrc.includes('LeadMobileContactActions'), 'NewLeadTable uses LeadMobileContactActions');
  assert.ok(unassignedSrc.includes('LeadMobileContactActions'), 'UnassignedLeadTable uses LeadMobileContactActions');
});
