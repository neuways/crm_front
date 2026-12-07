import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AuthContext } from '../src/context/AuthContext.js';
import { NewEnquiryModal } from '../src/features/sales-dashboard/components/NewEnquiryModal.js';
import { NewLeadTable } from '../src/features/sales-dashboard/components/NewLeadTable.js';
import { mapEnquiryToNewLeadItem } from '../src/features/sales-dashboard/hooks/useSalesDashboard.js';
import { enquiryService } from '../src/services/enquiry.service.js';
import { api } from '../src/services/api.js';
import { NewLeadItem } from '../src/features/sales-dashboard/types/dashboard.types.js';
import { UserProfile } from '../src/types/auth.types.js';

const CLIENT_SRC = path.resolve(import.meta.dirname, '../src');

function readClientFile(relativePath: string): string {
  return fs.readFileSync(path.join(CLIENT_SRC, relativePath), 'utf8');
}

function makeAuthValue(role: 'ADMIN' | 'MANAGER' | 'SALES') {
  const user: UserProfile = {
    id: `user-${role.toLowerCase()}`,
    name: `${role} Tester`,
    email: `${role.toLowerCase()}@neuways.local`,
    role,
  };
  return {
    user,
    token: 'mock-token',
    isAuthenticated: true,
    isLoading: false,
    isInitializing: false,
    isDemoMode: false,
    login: async () => true,
    logout: () => {},
    enterDemoMode: () => {},
    exitDemoMode: () => {},
    refreshProfile: async () => {},
  };
}

function extractTextBetweenTags(htmlFragment: string): string {
  return htmlFragment
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

const SAMPLE_LEADS: NewLeadItem[] = [
  {
    id: 'lead-1',
    srNo: '01',
    name: 'Aarav Sharma',
    initials: 'AS',
    avatarColor: 'bg-blue-100 text-brand-primary',
    mobile: '987654••••',
    price: '₹85,00,000',
    remark: 'Callback at 5 PM',
    enquiryRemark: 'Prefer East facing unit',
    isMockData: false,
    projectName: 'Skyline Residences',
    assignedTo: { id: 'user-sales', name: 'Agent Rahul', role: 'SALES', managerName: 'Mgr Alpha' },
    status: 'ACTIVE',
    currentStage: 'FOLLOW_UP',
    lastFollowUpOutcome: 'CONNECTED',
    nextFollowUpDate: '2026-12-10T00:00:00.000Z',
    nextFollowUpTime: '11:30',
    createdAt: '2026-12-01T10:00:00.000Z',
  },
];

test('Task 1 SSR & Source: NewEnquiryModal replaces Alternate Contact with optional Remark textarea and preserves existing fields', () => {
  for (const role of ['ADMIN', 'MANAGER', 'SALES'] as const) {
    const html = renderToStaticMarkup(
      React.createElement(
        AuthContext.Provider,
        { value: makeAuthValue(role) as any },
        React.createElement(NewEnquiryModal, {
          isOpen: true,
          onClose: () => {},
          onEnquiryCreated: () => {},
          initialData: {
            name: 'Pre-filled Lead',
            remark: 'Saved remark from DB',
          },
        })
      )
    );

    assert.ok(!/Alternate Contact/i.test(html), `${role}: Alternate Contact must not appear in New Lead Enquiry form`);
    assert.ok(html.includes('id="enquiry-remark"'), `${role}: Remark textarea must render`);
    assert.ok(
      html.includes('placeholder="Enter any additional remarks or important information about this lead..."'),
      `${role}: Remark textarea must have exact placeholder`
    );
    assert.ok(html.includes('>Remark <span'), `${role}: Remark label must render`);
    assert.ok(html.includes('Saved remark from DB'), `${role}: initialData.remark must populate Remark textarea`);
    assert.ok(html.includes('id="enquiry-description"'), `${role}: Existing Initial Notes / Description field remains intact`);

    const textareaTagStart = html.indexOf('<textarea');
    const remarkIdx = html.indexOf('id="enquiry-remark"');
    const remarkTagEnd = html.indexOf('>', remarkIdx);
    const remarkOpenTag = html.slice(Math.max(textareaTagStart, remarkIdx - 40), remarkTagEnd + 1);
    assert.ok(!remarkOpenTag.includes('required'), `${role}: Remark textarea must remain optional`);
  }
});

test('Task 1 Profile & Export: LeadWorkflowPage displays & edits Remark without Alternate Contact, and export includes Remark', () => {
  const workflowSrc = readClientFile('features/sales-dashboard/LeadWorkflowPage.tsx');
  assert.ok(!workflowSrc.includes('Alternate Contact'), 'LeadWorkflowPage must remove Alternate Contact item');
  assert.ok(workflowSrc.includes('data-testid="lead-profile-remark-value"'), 'LeadWorkflowPage must render Remark value');
  assert.ok(workflowSrc.includes('data-testid="edit-lead-remark-btn"'), 'LeadWorkflowPage must allow authorized Remark edit');
  assert.ok(workflowSrc.includes('enquiryService.updateEnquiry'), 'LeadWorkflowPage must persist edited Remark via updateEnquiry');
  assert.ok(workflowSrc.includes("lead.remark || 'Not provided'"), 'Legacy leads without remark display Not provided safely');

  const csvSrc = readClientFile('utils/leadCsvExport.ts');
  assert.ok(csvSrc.includes("'Remark'"), 'CSV export utility includes Remark column');
  assert.ok(csvSrc.includes('lead.enquiryRemark'), 'CSV export outputs saved lead.enquiryRemark');

  const leadsPageSrc = readClientFile('features/leads/LeadsPage.tsx');
  assert.ok(leadsPageSrc.includes("'Remark'"), 'LeadsPage CSV export includes Remark column');

  const legacyMapped = mapEnquiryToNewLeadItem(
    {
      id: 'leg-1',
      name: 'Old Lead',
      mobile: '9876500001',
      normalizedMobile: '+919876500001',
      status: 'ACTIVE',
      isActive: true,
      createdAt: '2026-11-01T10:00:00.000Z',
      updatedAt: '2026-11-01T10:00:00.000Z',
      requirement: '2 BHK',
    },
    0
  );
  assert.equal(legacyMapped.enquiryRemark, undefined);
  assert.equal(legacyMapped.remark, '2 BHK');

  const withRemarkMapped = mapEnquiryToNewLeadItem(
    {
      id: 'new-1',
      name: 'New Lead',
      mobile: '9876500002',
      normalizedMobile: '+919876500002',
      status: 'ACTIVE',
      isActive: true,
      remark: 'Buyer prefers garden view',
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    },
    0
  );
  assert.equal(withRemarkMapped.enquiryRemark, 'Buyer prefers garden view');
  assert.equal(withRemarkMapped.remark, 'Buyer prefers garden view');
});

test('Task 1 & Task 2B Service Client: updateEnquiry and createdByMe query parameters work cleanly', async () => {
  const origPost = api.post.bind(api);
  const origPatch = api.patch.bind(api);
  const origGet = api.get.bind(api);

  const calls: Array<{ method: string; endpoint: string; body?: any }> = [];
  (api as any).post = async (endpoint: string, body: any) => {
    calls.push({ method: 'POST', endpoint, body });
    return { success: true, data: { enquiry: { id: 'e1', ...body } } };
  };
  (api as any).patch = async (endpoint: string, body: any) => {
    calls.push({ method: 'PATCH', endpoint, body });
    return { success: true, data: { enquiry: { id: 'e1', ...body } } };
  };
  (api as any).get = async (endpoint: string) => {
    calls.push({ method: 'GET', endpoint });
    return { success: true, data: { enquiries: [], pagination: { total: 0, page: 1, limit: 10, totalPages: 1, hasMore: false } } };
  };

  try {
    await enquiryService.createEnquiry({
      name: 'Riya',
      mobile: '9876543210',
      remark: 'Call on weekend',
    });
    await enquiryService.updateEnquiry('lead-123', { remark: 'Updated note' });
    await enquiryService.getEnquiries({ createdByMe: true, page: 1, limit: 10, search: 'riya' });

    assert.equal(calls[0].method, 'POST');
    assert.equal(calls[0].body.remark, 'Call on weekend');

    assert.equal(calls[1].method, 'PATCH');
    assert.equal(calls[1].endpoint, '/enquiries/lead-123');
    assert.equal(calls[1].body.remark, 'Updated note');

    assert.equal(calls[2].method, 'GET');
    assert.ok(calls[2].endpoint.includes('createdByMe=true'));
    assert.ok(calls[2].endpoint.includes('search=riya'));
  } finally {
    (api as any).post = origPost;
    (api as any).patch = origPatch;
    (api as any).get = origGet;
  }
});

test('Task 2A Fix SSR: NewLeadTable places Sr. No. first and Actions second across Admin, Manager, and Sales Agent dashboards with accurate pagination numbering', () => {
  for (const role of ['ADMIN', 'MANAGER', 'SALES'] as const) {
    const html = renderToStaticMarkup(
      React.createElement(
        AuthContext.Provider,
        { value: makeAuthValue(role) as any },
        React.createElement(NewLeadTable, {
          title: role === 'MANAGER' ? 'Assigned Leads' : 'New Leads',
          leads: SAMPLE_LEADS,
          hideAgentFilter: role === 'SALES',
          onFollowUpClick: () => {},
          onAssignLeadClick: role === 'SALES' ? undefined : () => {},
          onShowNotice: () => {},
        })
      )
    );

    assert.ok(html.includes('overflow-x-auto custom-scrollbar'), `${role}: table preserves horizontal scrolling`);
    assert.ok(html.includes('md:hidden divide-y'), `${role}: mobile responsive cards preserved`);

    const theadMatch = html.match(/<thead\b[^>]*>([\s\S]*?)<\/thead>/);
    assert.ok(theadMatch, `${role}: thead present`);
    const headers = Array.from(theadMatch[1].matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)).map((m) =>
      extractTextBetweenTags(m[1])
    );

    assert.deepEqual(
      headers,
      [
        'Sr. No.',
        'Actions',
        'Lead Details',
        'Mobile',
        'Current Stage',
        'Status',
        'Follow-up Outcome & Next Follow-up',
      ],
      `${role}: Exact 7-column order with Sr. No. first and Actions second mismatch`
    );

    const tbodyMatch = html.match(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/);
    assert.ok(tbodyMatch, `${role}: tbody present`);
    const cells = Array.from(tbodyMatch[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)).map((m) => m[1]);
    assert.equal(cells.length, 7);
    assert.equal(extractTextBetweenTags(cells[0]), '01', `${role}: 1st cell is Sr. No.`);
    assert.ok(cells[1].includes('Follow-up'), `${role}: 2nd cell contains Follow-up action`);
    if (role === 'SALES') {
      assert.ok(!cells[1].includes('Assign Lead'), 'Sales role does not show Assign Lead button');
    } else {
      assert.ok(cells[1].includes('Assign Lead'), `${role}: 2nd cell preserves Assign Lead action`);
    }
    assert.ok(extractTextBetweenTags(cells[2]).includes('Aarav Sharma'), `${role}: 3rd cell is Lead Details`);
    assert.ok(extractTextBetweenTags(cells[3]).includes('987654'), `${role}: 4th cell is Mobile`);
    assert.ok(extractTextBetweenTags(cells[4]).length > 0, `${role}: 5th cell is Current Stage`);
    assert.ok(extractTextBetweenTags(cells[5]).includes('ACTIVE'), `${role}: 6th cell is Status`);
    assert.ok(extractTextBetweenTags(cells[6]).length > 0, `${role}: 7th cell is Follow-up Outcome & Next Follow-up`);
  }

  // Verify Sr. No. increments accurately across pages (Page 2 of 10 per page starts at 11)
  const page2Html = renderToStaticMarkup(
    React.createElement(
      AuthContext.Provider,
      { value: makeAuthValue('MANAGER') as any },
      React.createElement(NewLeadTable, {
        title: "Manager's Leads",
        leads: SAMPLE_LEADS,
        onFollowUpClick: () => {},
        onAssignLeadClick: () => {},
        onShowNotice: () => {},
        serverPagination: {
          page: 2,
          limit: 10,
          total: 11,
          totalPages: 2,
          onPageChange: () => {},
        },
      })
    )
  );
  const page2Tbody = page2Html.match(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/);
  assert.ok(page2Tbody, 'Page 2 tbody present');
  const page2Cells = Array.from(page2Tbody[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)).map((m) => m[1]);
  assert.equal(extractTextBetweenTags(page2Cells[0]), '11', 'Page 2 Sr. No. must compute (2 - 1) * 10 + 1 = 11');
});

test("Task 2B Source: LeadsPage adds Manager's Leads tab before Assigned Leads for Manager only, keeping Assigned Leads untouched", () => {
  const leadsPageSrc = readClientFile('features/leads/LeadsPage.tsx');

  assert.ok(leadsPageSrc.includes("const isManagerRole = currentUser.role === 'MANAGER'"), "Scopes Manager's Leads strictly to MANAGER role");
  assert.ok(leadsPageSrc.includes('data-testid="tab-managers-leads"'), "Renders Manager's Leads tab button");
  assert.ok(leadsPageSrc.includes("isManagerRole && (") && leadsPageSrc.includes("Manager&apos;s Leads"), "Gates Manager's Leads strictly to Manager");

  const mgrTabPos = leadsPageSrc.indexOf('data-testid="tab-managers-leads"');
  const assignedTabPos = leadsPageSrc.indexOf("<span>{canAccessUnassigned ? 'Assigned Leads' : 'Active Pipeline'}</span>");
  const unassignedTabPos = leadsPageSrc.indexOf('<span>Unassigned Leads</span>');
  assert.ok(mgrTabPos > -1 && assignedTabPos > -1 && unassignedTabPos > -1, 'All required tabs exist');
  assert.ok(mgrTabPos < assignedTabPos, "Manager's Leads tab must appear BEFORE Assigned Leads");
  assert.ok(assignedTabPos < unassignedTabPos, 'Assigned Leads remains before Unassigned Leads');

  // Manager's Leads features: managerLeadsOnly, defensive scope guard, search, filters, pagination, export, authorized actions
  assert.ok(leadsPageSrc.includes('managerLeadsOnly: true'), "Manager's Leads fetches unassigned & Admin-assigned records via managerLeadsOnly: true");
  assert.ok(leadsPageSrc.includes('matchesManagerLeadScope'), "Manager's Leads enforces defensive ownership scope check");
  assert.ok(leadsPageSrc.includes('aria-label="Search Manager\'s Leads"'), "Manager's Leads includes search bar");
  assert.ok(leadsPageSrc.includes('onExport={handleExportManagerLeads}'), "Manager's Leads supports CSV export");
  assert.ok(leadsPageSrc.includes('managers-leads'), "Manager's Leads downloads dedicated managers-leads CSV");
  assert.ok(leadsPageSrc.includes('onAssignLeadClick={handleOpenManagerLeadAssign}'), "Manager's Leads supports authorized lead actions");

  // Assigned Leads preserved intact
  assert.ok(
    leadsPageSrc.includes("assignedOnly: true,\n          unassigned: false,"),
    'Assigned Leads query parameters remain untouched'
  );
  assert.ok(leadsPageSrc.includes('handleExportAssignedLeads'), 'Assigned Leads export preserved');

  // Admin & Manager Overview dashboards remain unmodified for LeadsPage tabs
  const adminDashSrc = readClientFile('features/admin/AdminDashboardPage.tsx');
  assert.ok(!adminDashSrc.includes("Manager's Leads"), 'AdminDashboardPage untouched');
});
