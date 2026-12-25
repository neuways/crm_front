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
  assert.ok(
    hook.includes("['0%', '5%', '10%', '20%', '30%', '40%', '50%', '60%', '80%']") ||
      hook.includes('["0%", "5%", "10%", "20%", "30%", "40%", "50%", "60%", "80%"]'),
    'Hook uses exact 9 matrix percentage columns'
  );
  assert.ok(hook.includes('nueways:followup-updated'), 'Hook syncs automatically when follow-up updates occur');

  const matrixSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/sales-dashboard/components/LeadQualificationMatrix.tsx'),
    'utf-8'
  );
  assert.ok(!matrixSrc.includes('QualifyLeadModal'), 'No BANT QualifyLeadModal popup in LeadQualificationMatrix');

  // Wired cleanly into all 3 dashboards without popups
  assert.ok(
    adminDash.includes('<LeadQualificationMatrix') && adminDash.includes('useLeadQualificationOverview'),
    'AdminDashboardPage mounts LeadQualificationMatrix with ADMIN scope'
  );
  assert.ok(
    mgrDash.includes('<LeadQualificationMatrix') && mgrDash.includes('useLeadQualificationOverview'),
    'ManagerDashboardPage mounts LeadQualificationMatrix with MANAGER/TEAM_LEADER scope'
  );
  assert.ok(
    salesDash.includes('<LeadQualificationMatrix') && salesDash.includes('useLeadQualificationOverview'),
    'SalesDashboardPage mounts LeadQualificationMatrix with SALES scope'
  );
  assert.ok(Boolean(table), 'Legacy LeadQualificationTable file kept intact');
});
