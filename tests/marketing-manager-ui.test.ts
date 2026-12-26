import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getOverviewRouteForRole,
  isRouteAuthorizedForRole,
} from '../src/utils/navigationHistory.js';
import {
  MM_DASHBOARD_STAGE_ROWS,
  MM_OUTCOME_COLUMNS,
} from '../src/services/marketing-manager.service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let passed = 0;
const check = (name: string, fn: () => void) => {
  fn();
  passed += 1;
  console.log(`  PASS: ${name}`);
};

console.log('\n=== Marketing Manager UI & Route Guard Tests ===\n');

check('Overview route resolves MARKETING_MANAGER to /marketing-manager/dashboard', () => {
  assert.equal(getOverviewRouteForRole('MARKETING_MANAGER'), '/marketing-manager/dashboard');
  assert.equal(getOverviewRouteForRole('ADMIN'), '/admin/dashboard');
  assert.equal(getOverviewRouteForRole('MANAGER'), '/manager/dashboard');
  assert.equal(getOverviewRouteForRole('TEAM_LEADER'), '/team-leader/dashboard');
  assert.equal(getOverviewRouteForRole('SALES'), '/sales/dashboard');
});

check('MARKETING_MANAGER is strictly restricted to /marketing-manager/* routes', () => {
  assert.equal(isRouteAuthorizedForRole('/marketing-manager/dashboard', 'MARKETING_MANAGER'), true);
  assert.equal(isRouteAuthorizedForRole('/marketing-manager/team-performance', 'MARKETING_MANAGER'), true);
  assert.equal(isRouteAuthorizedForRole('/marketing-manager/team-performance/stage', 'MARKETING_MANAGER'), true);
  assert.equal(isRouteAuthorizedForRole('/marketing-manager/unassigned-leads', 'MARKETING_MANAGER'), true);
  assert.equal(isRouteAuthorizedForRole('/marketing-manager/new-lead', 'MARKETING_MANAGER'), true);
  assert.equal(isRouteAuthorizedForRole('/marketing-manager/bulk-upload', 'MARKETING_MANAGER'), true);

  // Denied routes
  assert.equal(isRouteAuthorizedForRole('/admin/dashboard', 'MARKETING_MANAGER'), false);
  assert.equal(isRouteAuthorizedForRole('/admin/employees', 'MARKETING_MANAGER'), false);
  assert.equal(isRouteAuthorizedForRole('/admin/lead-automation', 'MARKETING_MANAGER'), false);
  assert.equal(isRouteAuthorizedForRole('/manager/dashboard', 'MARKETING_MANAGER'), false);
  assert.equal(isRouteAuthorizedForRole('/team-leader/dashboard', 'MARKETING_MANAGER'), false);
  assert.equal(isRouteAuthorizedForRole('/sales/dashboard', 'MARKETING_MANAGER'), false);
  assert.equal(isRouteAuthorizedForRole('/leads', 'MARKETING_MANAGER'), false);
  assert.equal(isRouteAuthorizedForRole('/duplicate-data', 'MARKETING_MANAGER'), false);
  assert.equal(isRouteAuthorizedForRole('/completed-deals', 'MARKETING_MANAGER'), false);
});

check('Other roles cannot enter /marketing-manager/* routes', () => {
  for (const r of ['ADMIN', 'MANAGER', 'TEAM_LEADER', 'SALES'] as const) {
    assert.equal(isRouteAuthorizedForRole('/marketing-manager/dashboard', r), false);
    assert.equal(isRouteAuthorizedForRole('/marketing-manager/team-performance', r), false);
  }
});

check('Team Performance Matrix contains all 15 canonical interaction outcomes (23 columns total)', () => {
  assert.equal(MM_OUTCOME_COLUMNS.length, 15);
  const expectedKeys = [
    'NO_ANSWER',
    'SWITCHED_OFF',
    'CALL_BACK_REQUESTED',
    'CONNECTED',
    'DETAILS_SHARED',
    'MEETING_SCHEDULED',
    'SITE_VISIT_PLANNED',
    'MEETING_DONE',
    'SITE_VISIT_COMPLETED',
    'NOT_INTERESTED',
    'JUNK',
    'DEAL_LOST',
    'NEGOTIATION',
    'DEAL_DONE',
    'BOOKED_OUTER_SIDE',
  ];
  assert.deepEqual(MM_OUTCOME_COLUMNS.map((c) => c.key), expectedKeys);
});

check('Dashboard Overview includes New / No Interaction + all 15 outcomes (16 rows + Total)', () => {
  assert.equal(MM_DASHBOARD_STAGE_ROWS.length, 16);
  assert.equal(MM_DASHBOARD_STAGE_ROWS[0].key, 'NEW_NO_INTERACTION');
  assert.equal(MM_DASHBOARD_STAGE_ROWS[0].label, 'New / No Interaction');
  assert.equal(isRouteAuthorizedForRole('/marketing-manager/dashboard/leads', 'MARKETING_MANAGER'), true);
  assert.equal(isRouteAuthorizedForRole('/marketing-manager/dashboard/leads', 'ADMIN'), false);
  assert.equal(isRouteAuthorizedForRole('/marketing-manager/dashboard/leads', 'SALES'), false);
});

check('Sidebar displays Marketing Manager role label and dashboard implements Admin-style sections A-G', () => {
  const sidebar = fs.readFileSync(path.join(__dirname, '../src/components/layout/AppSidebar.tsx'), 'utf-8');
  assert.ok(sidebar.includes('currentUser.role === "MARKETING_MANAGER"'));
  assert.ok(sidebar.includes('"Marketing Manager"'));

  const dash = fs.readFileSync(
    path.join(__dirname, '../src/features/marketing-manager/MarketingManagerDashboardPage.tsx'),
    'utf-8'
  );
  assert.ok(dash.includes('New Leads'));
  assert.ok(dash.includes('Pending Leads'));
  assert.ok(dash.includes("Today's Leads"));
  assert.ok(dash.includes('Future Leads'));
  assert.ok(dash.includes('Lead Qualification Matrix'));
  assert.ok(dash.includes('New Lead Enquiry'));
  assert.ok(dash.includes('Bulk Data Upload'));
  assert.ok(dash.includes('<NewEnquiryModal'));
  assert.equal(dash.includes('Lead Performance Overview'), false, 'Old combined table must be removed');
  assert.equal(dash.includes('Export All Leads'), false, 'Export All Leads must not appear');
  assert.equal(dash.includes('Available Unassigned Leads'), false, 'Old KPI card layout must be removed');
  assert.equal(isRouteAuthorizedForRole('/marketing-manager/dashboard/breakdown', 'MARKETING_MANAGER'), true);
  assert.equal(isRouteAuthorizedForRole('/marketing-manager/dashboard/breakdown', 'ADMIN'), false);
  assert.equal(isRouteAuthorizedForRole('/marketing-manager/dashboard/breakdown', 'SALES'), false);
});

check('Task 1 & 2: Add New Lead reuses NewEnquiryModal and Bulk Upload reuses BulkUploadPage safely', () => {
  const addLead = fs.readFileSync(
    path.join(__dirname, '../src/features/marketing-manager/MarketingManagerAddLeadPage.tsx'),
    'utf-8'
  );
  assert.ok(addLead.includes('<NewEnquiryModal'));

  const mmBulk = fs.readFileSync(
    path.join(__dirname, '../src/features/marketing-manager/MarketingManagerBulkUploadPage.tsx'),
    'utf-8'
  );
  assert.ok(mmBulk.includes('<BulkUploadPage'));

  const bulkPage = fs.readFileSync(
    path.join(__dirname, '../src/features/bulk-upload/BulkUploadPage.tsx'),
    'utf-8'
  );
  assert.ok(bulkPage.includes('marketingManagerService.uploadBulkFile'));
  assert.ok(bulkPage.includes('!isMarketingManager'));
  assert.equal(
    bulkPage.includes('Masked for privacy'),
    false,
    'Step 2 must show uploader own-file sample values instead of "Masked for privacy"'
  );
  // Regression for BulkUploadPage.tsx:1027 Cannot read properties of undefined (reading 'map')
  assert.ok(bulkPage.includes('Array.isArray(stagedData.previewRows)'), 'Must guard previewRows with Array.isArray');
  assert.ok(bulkPage.includes('Array.isArray(returnedPreviewRows)'), 'Must validate uploaded previewRows');
  assert.ok(
    bulkPage.includes('sample preview rows were missing from the server response'),
    'Must show an error instead of silently rendering Empty when totalRows > 0 and previewRows is missing/empty'
  );
  assert.ok(
    bulkPage.includes('Object.prototype.hasOwnProperty.call(r, header)'),
    'Must match preview row keys safely against detected headers'
  );
  assert.ok(bulkPage.includes('Array.isArray(headers) || headers.length === 0'), 'Must validate detectedHeaders');
  assert.ok(bulkPage.includes('Array.isArray(res.data.sampleValidatedRows)'), 'Must normalize sampleValidatedRows');
  assert.ok(bulkPage.includes('setStagedData(null)'), 'Must clear staged preview data after workflow transition');
  assert.ok(bulkPage.includes('setPreviewData(null)'), 'Must clear validated preview data after workflow transition');
  assert.equal(
    /localStorage\.setItem\([^)]*(stagedData|previewData)|sessionStorage\.setItem\([^)]*(stagedData|previewData)/.test(bulkPage),
    false,
    'Must never persist raw preview data in browser storage'
  );
});

check('Task 3: Team Performance Matrix removes Completed Follow-ups column cleanly (22 columns)', () => {
  const tp = fs.readFileSync(
    path.join(__dirname, '../src/features/marketing-manager/MarketingManagerTeamPerformancePage.tsx'),
    'utf-8'
  );
  assert.equal(tp.includes('Completed Follow-ups'), false, 'Completed Follow-ups header must be removed');
  assert.equal(tp.includes('COMPLETED_FOLLOW_UPS'), false, 'Completed Follow-ups cell/button must be removed');
  assert.ok(tp.includes('colSpan={22}'), 'Empty row colspan must be updated to 22');
  const futureIdx = tp.indexOf('Future Follow-ups');
  const outcomeIdx = tp.indexOf('MM_OUTCOME_COLUMNS.map', futureIdx);
  assert.ok(futureIdx > 0 && outcomeIdx > futureIdx, 'Future Follow-ups must precede No Answer directly');
});

console.log(`\nMarketing Manager UI Tests: ${passed} passed\n`);
