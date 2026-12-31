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
    hook.includes('["0%", "10%", "20%", "30%", "40%", "50%", "60%", "80%"]') ||
      hook.includes("['0%', '10%', '20%', '30%', '40%', '50%', '60%', '80%']"),
    'Hook uses exact 8 active matrix percentage columns (without 5%)'
  );
  assert.ok(
    !hook.includes('"5%"') && !hook.includes("'5%'"),
    'Hook must not include legacy 5% qualification column'
  );
  assert.ok(hook.includes('nueways:followup-updated'), 'Hook syncs automatically when follow-up updates occur');

  const matrixSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/sales-dashboard/components/LeadQualificationMatrix.tsx'),
    'utf-8'
  );
  const qualUtilSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/sales-dashboard/utils/qualificationMatrix.ts'),
    'utf-8'
  );
  const mmDashSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/marketing-manager/MarketingManagerDashboardPage.tsx'),
    'utf-8'
  );
  assert.ok(!matrixSrc.includes('QualifyLeadModal'), 'No BANT QualifyLeadModal popup in LeadQualificationMatrix');
  assert.ok(
    matrixSrc.includes("COLD: new Set([0, 10])") &&
      matrixSrc.includes("subtitle: 'New Lead · Connected & Discussed'"),
    'LeadQualificationMatrix uses current-stage Cold Leads mapping without 5%'
  );
  assert.ok(
    matrixSrc.includes('matrix-col-header-100') &&
      matrixSrc.includes('matrix-row-completed') &&
      matrixSrc.includes('matrix-cell-completed-100') &&
      matrixSrc.includes('matrix-cell-na-'),
    'LeadQualificationMatrix renders 100% Completed Deals row and subtle dash for non-applicable cells'
  );
  assert.ok(
    qualUtilSrc.includes("0: 'New Lead'") &&
      qualUtilSrc.includes("40: 'Meeting Done'") &&
      qualUtilSrc.includes("50: 'Site Visit Planned'") &&
      !qualUtilSrc.includes("5: 'Call Back Requested'"),
    'qualificationMatrix utility maps 0% New Lead, 40% Meeting Done, 50% Site Visit Planned with no 5% callback mapping'
  );
  assert.ok(
    qualUtilSrc.includes('const totalCold = coldByPct[0] + coldByPct[10];') &&
      qualUtilSrc.includes('const totalWarm = warmByPct[20] + warmByPct[30] + warmByPct[50];') &&
      qualUtilSrc.includes('const totalHot = hotByPct[40] + hotByPct[60] + hotByPct[80];') &&
      qualUtilSrc.includes('legacyUnmappedCount') &&
      matrixSrc.includes('qualification-matrix-legacy-warning'),
    'LeadQualificationMatrix derives headers strictly from visible cells and flags any legacy 5% backend payload'
  );
  assert.ok(
    qualUtilSrc.includes('isGenericFollowUpLabel') &&
      qualUtilSrc.includes('resolveAuthoritativeMatrixStageLabel') &&
      qualUtilSrc.includes("cleaned === 'follow up'") &&
      matrixSrc.includes('THEME_BY_CATEGORY[lead.category]') &&
      matrixSrc.includes('matrix-lead-stage-badge-') &&
      matrixSrc.includes('whitespace-normal break-words'),
    'LeadQualificationMatrix rejects generic Follow-up labels, uses per-lead category colors, and prevents mobile badge clipping'
  );
  const mmLeadsPageSrc = fs.readFileSync(
    path.join(__dirname, '../src/features/marketing-manager/MarketingManagerDashboardLeadsPage.tsx'),
    'utf-8'
  );
  assert.ok(
    mmLeadsPageSrc.includes('formatQualificationStageBadge') &&
      mmLeadsPageSrc.includes('getQualCategoryBadgeClasses') &&
      mmLeadsPageSrc.includes("metric === 'QUALIFICATION'"),
    'MarketingManagerDashboardLeadsPage renders percentage · current stage badge with Hot/Warm/Cold/Completed category colors'
  );
  assert.ok(
    mmDashSrc.includes('const QUAL_PERCENTAGES = [0, 10, 20, 30, 40, 50, 60, 80] as const;') &&
      mmDashSrc.includes('New Lead · Connected &amp; Discussed') &&
      mmDashSrc.includes('PRIMARY_QUAL_PCTS'),
    'MarketingManagerDashboardPage matches exact current-stage qualification matrix without 5%'
  );

  // Wired cleanly into all 3 dashboards without popups, using full live inventory (newLeadsPeriod splits Cold 0%/10% only)
  assert.ok(
    adminDash.includes('<LeadQualificationMatrix') &&
      adminDash.includes('useLeadQualificationOverview') &&
      adminDash.includes('newLeadsPeriod={selectedPeriod}') &&
      !adminDash.includes('overview={qualificationOverview}\n        period={selectedPeriod}'),
    'AdminDashboardPage mounts LeadQualificationMatrix over full live inventory with newLeadsPeriod={selectedPeriod}'
  );
  assert.ok(
    mgrDash.includes('<LeadQualificationMatrix') &&
      mgrDash.includes('useLeadQualificationOverview') &&
      mgrDash.includes('newLeadsPeriod={selectedPeriod}') &&
      !mgrDash.includes('overview={qualificationOverview}\n        period={selectedPeriod}'),
    'ManagerDashboardPage mounts LeadQualificationMatrix over full live inventory with newLeadsPeriod={selectedPeriod}'
  );
  assert.ok(
    salesDash.includes('<LeadQualificationMatrix') && salesDash.includes('useLeadQualificationOverview'),
    'SalesDashboardPage mounts LeadQualificationMatrix with SALES scope'
  );
  assert.ok(Boolean(table), 'Legacy LeadQualificationTable file kept intact');
});
