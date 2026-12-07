import assert from 'node:assert';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test('LeadQualification Journey Integration UI: Integrated directly across Admin, Manager, and Sales Dashboards without popups', () => {
  const tablePath = path.join(__dirname, '../src/features/sales-dashboard/components/LeadQualificationTable.tsx');
  const hookPath = path.join(__dirname, '../src/features/sales-dashboard/hooks/useLeadQualificationOverview.ts');
  const adminDashPath = path.join(__dirname, '../src/features/admin/AdminDashboardPage.tsx');
  const mgrDashPath = path.join(__dirname, '../src/features/manager/ManagerDashboardPage.tsx');
  const salesDashPath = path.join(__dirname, '../src/features/sales-dashboard/SalesDashboardPage.tsx');
  const servicePath = path.join(__dirname, '../src/services/enquiry.service.ts');

  const table = fs.readFileSync(tablePath, 'utf-8');
  const hook = fs.readFileSync(hookPath, 'utf-8');
  const adminDash = fs.readFileSync(adminDashPath, 'utf-8');
  const mgrDash = fs.readFileSync(mgrDashPath, 'utf-8');
  const salesDash = fs.readFileSync(salesDashPath, 'utf-8');
  const service = fs.readFileSync(servicePath, 'utf-8');

  // Shared API & Hook
  assert.ok(service.includes('/enquiries/qualification/journey-overview'), 'Service queries shared /qualification/journey-overview endpoint');
  assert.ok(hook.includes("['10%', '20%', '30%', '40%', '60%', '100%']"), 'Hook uses exact 6 follow-up journey percentages');
  assert.ok(hook.includes('nueways:followup-updated'), 'Hook syncs automatically when follow-up updates occur');

  // Zero popups / zero empty Pipeline Unpopulated banner
  assert.ok(!table.includes('QualifyLeadModal'), 'No BANT QualifyLeadModal popup in LeadQualificationTable');
  assert.ok(!table.includes('qualification-filter-modal'), 'No modal popup for filtered leads');
  assert.ok(!table.includes('Pipeline Unpopulated'), 'Never renders Pipeline Unpopulated empty banner');

  // Direct 6-stage table + inline drilldown + all required lead fields
  for (const token of [
    'Qualification Stage',
    'Lead Count',
    'Connected & Discussed',
    'Details Shared',
    'Meeting Planned',
    'Site Visit Planned / Meeting Done',
    'Site Visit Done',
    'Deal Done',
    'qual-stage-btn-',
    'qual-stage-label-btn-',
    'qualification-inline-stage-list',
    'qual-back-to-matrix-btn',
    'getLeadQualificationOverview',
    'item.assignedAgentName',
    'item.projectName',
    'item.currentInteractionOutcomeLabel',
    'Journey {journeyProgress}%',
    'item.lastActivity',
    'item.nextFollowUpDate',
    'Open Lead',
    '/admin/leads/${enquiryId}/workflow',
    '/manager/leads/${enquiryId}/workflow',
    '/sales/leads/${enquiryId}/workflow',
  ]) {
    assert.ok(table.includes(token), `LeadQualificationTable includes required element: ${token}`);
  }

  // Wired cleanly into all 3 dashboards with explicit role viewers
  assert.ok(
    adminDash.includes('<LeadQualificationTable') && adminDash.includes('viewerRole="ADMIN"'),
    'AdminDashboardPage mounts LeadQualificationTable with ADMIN scope'
  );
  assert.ok(
    mgrDash.includes('<LeadQualificationTable') && mgrDash.includes('viewerRole="MANAGER"'),
    'ManagerDashboardPage mounts LeadQualificationTable with MANAGER scope'
  );
  assert.ok(
    salesDash.includes('<LeadQualificationTable') && salesDash.includes('viewerRole="SALES"'),
    'SalesDashboardPage mounts LeadQualificationTable with SALES scope'
  );
});
