import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test('Lead Qualification UI: Components exist and export proper React components', () => {
  const tablePath = path.join(
    __dirname,
    '../src/features/sales-dashboard/components/LeadQualificationTable.tsx'
  );
  assert.ok(fs.existsSync(tablePath), 'LeadQualificationTable.tsx exists');
  const tableContent = fs.readFileSync(tablePath, 'utf-8');
  assert.ok(
    tableContent.includes('export const LeadQualificationTable'),
    'LeadQualificationTable component is exported'
  );

  const modalPath = path.join(
    __dirname,
    '../src/features/sales-dashboard/components/QualifyLeadModal.tsx'
  );
  assert.ok(fs.existsSync(modalPath), 'QualifyLeadModal.tsx exists');
  const modalContent = fs.readFileSync(modalPath, 'utf-8');
  assert.ok(
    modalContent.includes('export const QualifyLeadModal'),
    'QualifyLeadModal component is exported'
  );
});

test('Lead Qualification UI: LeadQualificationTable renders direct 6-stage table without popups or Pipeline Unpopulated card', () => {
  const tablePath = path.join(
    __dirname,
    '../src/features/sales-dashboard/components/LeadQualificationTable.tsx'
  );
  const content = fs.readFileSync(tablePath, 'utf-8');

  // Popup and misleading empty state removed from LeadQualificationTable
  assert.ok(!content.includes('Pipeline Unpopulated'), 'Removes misleading Pipeline Unpopulated message');
  assert.ok(!content.includes('Lead Readiness Scoring Awaiting Configuration'), 'Removes Awaiting Configuration message');
  assert.ok(!content.includes('<QualifyLeadModal'), 'Removes QualifyLeadModal popup trigger from LeadQualificationTable');

  // Direct stage-wise table & inline filtered navigation
  assert.ok(content.includes('Qualification Stage'), 'Displays Qualification Stage column header');
  assert.ok(content.includes('Lead Count'), 'Displays Lead Count column header');
  assert.ok(content.includes('stageRows.map'), 'Maps across all 6 qualification stage rows');
  assert.ok(content.includes('qual-stage-btn-'), 'Makes stage lead counts clickable');
  assert.ok(content.includes('Back to Lead Qualification'), 'Provides inline Back to Lead Qualification navigation');
});

test('Lead Qualification UI: QualifyLeadModal implements BANT 4-dimension scoring', () => {
  const modalPath = path.join(
    __dirname,
    '../src/features/sales-dashboard/components/QualifyLeadModal.tsx'
  );
  const content = fs.readFileSync(modalPath, 'utf-8');

  // Budget dimension
  assert.ok(
    content.includes('VERIFIED_BUDGET') && content.includes('LOAN_PRE_APPROVED'),
    'Implements budget readiness options'
  );

  // Timeline dimension
  assert.ok(
    content.includes('IMMEDIATE') && content.includes('WITHIN_30_DAYS'),
    'Implements purchase timeline options'
  );

  // Authority dimension
  assert.ok(
    content.includes('SOLE_DECISION_MAKER') && content.includes('JOINT_DECISION_MAKER'),
    'Implements decision maker authority options'
  );

  // Need clarity dimension
  assert.ok(
    content.includes('SPECIFIC_UNIT_TYPE') && content.includes('GENERAL_REQUIREMENT'),
    'Implements requirement clarity options'
  );

  // Live score calculation
  assert.ok(
    content.includes('Calculated Readiness:'),
    'Displays real-time calculated score preview'
  );
  assert.ok(
    content.includes('enquiryService.qualifyLead'),
    'Persists scoring via enquiryService.qualifyLead'
  );
});

test('Lead Qualification UI: SalesDashboardPage mounts LeadQualificationMatrix with overview data', () => {
  const dashboardPath = path.join(
    __dirname,
    '../src/features/sales-dashboard/SalesDashboardPage.tsx'
  );
  const content = fs.readFileSync(dashboardPath, 'utf-8');
  assert.ok(
    content.includes('<LeadQualificationMatrix'),
    'SalesDashboardPage mounts LeadQualificationMatrix'
  );
  assert.ok(
    content.includes('overview={qualificationOverview}'),
    'Passes qualificationOverview to LeadQualificationMatrix for dynamic lead qualification'
  );
  assert.ok(
    content.includes('useLeadQualificationOverview'),
    'Refreshes qualification overview via shared hook'
  );
});
