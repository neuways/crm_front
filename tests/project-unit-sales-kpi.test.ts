import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_PROJECT_OPTIONS,
  DEFAULT_UNIT_TYPE_OPTIONS,
} from '../src/services/property-mapping.service.js';
import {
  buildDetailUpdate,
  detailLabels,
  hasDetailChanges,
} from '../src/features/sales-dashboard/utils/leadDetailEdit.js';
import { extractCountsFromOverview } from '../src/features/sales-dashboard/utils/qualificationMatrix.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const readSrc = (rel: string) =>
  fs.readFileSync(path.join(__dirname, '../src', rel), 'utf-8');

let passed = 0;
const check = (name: string, fn: () => void) => {
  fn();
  passed += 1;
  console.log(`  PASS: ${name}`);
};

console.log('\n=== Project / Unit Type Dropdown & Sales KPI Cards Tests ===\n');

check('01. Exact 8 default project options and 11 default unit type options exported', () => {
  assert.deepEqual(Array.from(DEFAULT_PROJECT_OPTIONS), [
    'RG Pleiaddes',
    'Saya South X',
    'The Core Mall',
    'Globel Business City',
    'Jain X',
    'Grandthum Cyber City',
    'TRG The Mall',
    'Rudra Place',
  ]);
  assert.deepEqual(Array.from(DEFAULT_UNIT_TYPE_OPTIONS), [
    '1 BHK',
    '2 BHK',
    '2 BHK + 2 Toilet',
    '3 BHK + 2 Toilet',
    '3 BHK + 3 Toilet',
    '3 BHK + Study',
    '3 BHK + Servant',
    '4 BHK',
    '4 BHK + Study',
    'Studio Apartment',
    '5 BHK',
  ]);
});

check('02. SearchableCatalogueSelect supports search, keyboard nav, error/retry, custom inline save & anti-double-submit', () => {
  const src = readSrc('components/ui/SearchableCatalogueSelect.tsx');
  assert.ok(src.includes('role="listbox"'));
  assert.ok(src.includes('ArrowDown') && src.includes('ArrowUp') && src.includes('Escape'));
  assert.ok(src.includes('Retry'));
  assert.ok(src.includes('disabled={isSavingCustom}'));
  assert.ok(src.includes('Add &quot;'));
  assert.ok(src.includes('Cancel'));
});

check('03. NewEnquiryModal wires searchable Interested Project & Unit Type with custom creation for all 5 roles', () => {
  const src = readSrc('features/sales-dashboard/components/NewEnquiryModal.tsx');
  assert.ok(src.includes('label="Interested Project"'));
  assert.ok(src.includes('placeholder="Search or select project"'));
  assert.ok(src.includes('addActionLabel="+ Add Custom Project"'));
  assert.ok(src.includes('label="Unit Type"'));
  assert.ok(src.includes('placeholder="Select unit type"'));
  assert.ok(src.includes('addActionLabel="+ Add Custom Unit Type"'));
  assert.ok(src.includes('unitType: payload.unitType'));
  assert.ok(src.includes('void loadProjectOptions();'));
  assert.ok(src.includes('void loadUnitTypeOptions();'));
  assert.ok(src.includes('Requirement / Spec'), 'Unrelated requirement field must remain preserved separately');
});

check('04. LeadWorkflowPage & leadDetailEdit support viewing and editing projectName & unitType', () => {
  assert.equal(detailLabels.projectName, 'Interested Project');
  assert.equal(detailLabels.unitType, 'Unit Type');
  const upd = buildDetailUpdate({ field: 'unitType', value: '  3 BHK + Study  ', maximum: '' });
  assert.deepEqual(upd, { unitType: '3 BHK + Study' });
  assert.equal(
    hasDetailChanges(
      {
        name: 'Test',
        email: '',
        source: '',
        projectName: 'Saya South X',
        unitType: '2 BHK',
        requirement: '',
        budgetMin: undefined,
        budgetMax: undefined,
        preferredContactTiming: '',
        preferredLocation: '',
      },
      upd,
    ),
    true,
  );
  const wf = readSrc('features/sales-dashboard/LeadWorkflowPage.tsx');
  assert.ok(wf.includes('workflow-project-select'));
  assert.ok(wf.includes('workflow-unit-type-select'));
  assert.ok(wf.includes('lead.unitType'));
});

check('05. Six clickable KPI cards exist ONLY on SalesDashboardPage (exact order, colors, routes, never Admin/Manager/MM)', () => {
  const sales = readSrc('features/sales-dashboard/SalesDashboardPage.tsx');
  assert.ok(sales.includes('data-testid="sales-kpi-cards"'));
  assert.ok(sales.includes('grid-cols-2 md:grid-cols-3 xl:grid-cols-6'));

  // Exact card order
  const orderedKeys = [
    'key: "NEW"',
    'key: "PENDING"',
    'key: "TODAY"',
    'key: "FUTURE"',
    'key: "MEETING_PLAN"',
    'key: "SITE_VISIT_PLAN"',
  ];
  let prevIdx = -1;
  for (const k of orderedKeys) {
    const idx = sales.indexOf(k);
    assert.ok(idx > prevIdx, `KPI card ${k} must appear in exact approved order`);
    prevIdx = idx;
  }

  for (const label of [
    'New Leads',
    'Pending Follow-ups',
    "Today's Follow-ups",
    'Future Follow-ups',
    'Meeting Planned',
    'Site Visit Planned',
  ]) {
    assert.ok(sales.includes(label), `Missing KPI label: ${label}`);
  }
  assert.ok(sales.includes('Meetings scheduled'));
  assert.ok(sales.includes('Site visits scheduled'));
  assert.ok(
    sales.includes('UserPlus') &&
      sales.includes('ClockAlert') &&
      sales.includes('Calendar') &&
      sales.includes('CalendarCheck') &&
      sales.includes('CalendarClock') &&
      sales.includes('MapPin'),
  );
  assert.ok(
    sales.includes('bg-purple-50/70') &&
      sales.includes('bg-rose-50/70') &&
      sales.includes('bg-blue-50/70') &&
      sales.includes('bg-emerald-50/70') &&
      sales.includes('bg-amber-50/70') &&
      sales.includes('bg-teal-50/70'),
  );
  assert.ok(sales.includes('extractCountsFromOverview(qualificationOverview)'));
  assert.ok(sales.includes('qualCounts.byCell.WARM[30]'));
  assert.ok(sales.includes('qualCounts.byCell.WARM[50]'));
  assert.ok(sales.includes('/sales/leads?stage=${target}'));
  assert.ok(sales.includes('? "—"'), 'Must show dash instead of fake zero on API error');
  assert.ok(!sales.includes('setInterval'), 'Must not introduce new polling intervals');

  for (const other of [
    'features/admin/AdminDashboardPage.tsx',
    'features/manager/ManagerDashboardPage.tsx',
    'features/marketing-manager/MarketingManagerDashboardPage.tsx',
  ]) {
    const content = readSrc(other);
    assert.equal(content.includes('sales-kpi-cards'), false, `${other} must NOT contain Sales-only KPI cards`);
  }
});

check('06. extractCountsFromOverview maps exact authoritative WARM 30% (MEETING_PLAN) and WARM 50% (SITE_VISIT_PLAN) without counting done/negotiation/deal done', () => {
  const counts = extractCountsFromOverview({
    businessTimezone: 'Asia/Kolkata',
    evaluatedAt: '2027-01-02T10:00:00.000Z',
    isPopulated: true,
    percentages: ['0%', '10%', '20%', '30%', '40%', '50%', '60%', '80%'],
    stages: [],
    hotRow: { values: [0, 0, 0, 0, 4, 0, 3, 2] },
    possRow: { values: [0, 0, 0, 0, 0, 0, 0, 0] },
    matrixPercentValues: [0, 10, 20, 30, 40, 50, 60, 80],
    matrixHotRow: { values: [0, 0, 0, 0, 4, 0, 3, 2] },   // Meeting Done=4, Site Visit Done=3, Negotiation=2
    matrixWarmRow: { values: [0, 0, 5, 7, 0, 6, 0, 0] },  // Details=5, Meeting Planned=7, Site Visit Planned=6
    matrixColdRow: { values: [2, 8, 0, 0, 0, 0, 0, 0] },  // New=2, Connected=8
    completedDealsCount: 9,
    totalActiveLeads: 37,
    progressedLeadsCount: 35,
    bantQualifiedCount: 0,
    hotCount: 9,
    possCount: 0,
    activeLeadOptions: [],
  } as any);

  assert.equal(counts.byCell.WARM[30], 7, 'Meeting Planned must equal WARM 30% (excludes Meeting Done=4, Neg=2, Deal Done=9)');
  assert.equal(counts.byCell.WARM[50], 6, 'Site Visit Planned must equal WARM 50% (excludes Site Visit Done=3, Neg=2, Deal Done=9)');
});

console.log(`\nProject / Unit / Sales KPI UI Suite: ${passed} passed, 0 failed\n`);
