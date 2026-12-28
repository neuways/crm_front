import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const readSrc = (rel: string) => fs.readFileSync(path.join(__dirname, '../src', rel), 'utf-8');

test('MarketingManagerDashboardPage shows combined Team Follow-up Summary with dynamic backend counts and NO inline customer table', () => {
  const src = readSrc('features/marketing-manager/MarketingManagerDashboardPage.tsx');
  assert.ok(src.includes('getDashboardWorkloadSummary'), 'Dashboard must fetch combined Team Follow-up Summary');
  assert.ok(!src.includes('getDashboardNewLeads('), 'Dashboard must not fetch detailed inline lead rows');
  assert.ok(!src.includes('getDashboardWorkloadDetails('), 'Dashboard must not fetch inline workload detail rows');
  assert.ok(src.includes('Team Follow-up Summary'), 'Combined Team Follow-up Summary heading must render');
  assert.ok(src.includes('mm-team-followup-summary-section'), 'Combined summary section testid must exist');
  assert.ok(src.includes('Employee Name'), 'Employee Name column must exist');
  assert.ok(src.includes('New Leads'), 'New Leads column must exist');
  assert.ok(src.includes('Pending'), 'Pending column must exist');
  assert.ok(src.includes("Today&apos;s"), "Today's column must exist");
  assert.ok(src.includes('Future'), 'Future column must exist');
  assert.ok(
    src.includes('row.newLeadsCount') &&
      src.includes('row.pendingCount') &&
      src.includes('row.todayCount') &&
      src.includes('row.futureCount'),
    'All four employee row counts must use dynamic backend values',
  );
  assert.ok(
    src.includes('workloadSummary?.totals.newLeads') &&
      src.includes('workloadSummary?.totals.pending') &&
      src.includes('workloadSummary?.totals.today') &&
      src.includes('workloadSummary?.totals.future'),
    'Total row must use dynamic backend totals across all four categories',
  );
  assert.ok(src.includes('mm-workload-emp-'), 'Employee name must be clickable');
  for (const cat of ['NEW', 'PENDING', 'TODAY', 'FUTURE']) {
    assert.ok(
      src.includes(`mm-workload-\${row.employeeId}-${cat}`),
      `Employee ${cat} count must be clickable for dedicated page navigation`,
    );
    assert.ok(
      src.includes(`mm-workload-total-${cat}`),
      `Total row ${cat} count must support category navigation`,
    );
  }
  assert.ok(src.includes('persistState();'), 'Dashboard must persist filters & scrollY before navigating');
  assert.ok(src.includes('/marketing-manager/workload'), 'Must navigate to dedicated workload details route');
  assert.ok(
    src.includes('managerId') && src.includes('teamLeaderId') && src.includes('assignedTo'),
    'Existing hierarchy filters must be preserved on the dashboard and passed to workload APIs',
  );
  assert.ok(!src.includes('Next Follow-up Date'), 'Inline Next Follow-up table must be removed from dashboard');
  assert.ok(src.includes('subscribeToFollowUpSyncEvents'), 'Must stay subscribed to live follow-up sync events');
});

test('MarketingManagerWorkloadPage integrates getDashboardWorkloadDetails, registers route, masks PII, and strips follow-up fields for NEW', () => {
  const page = readSrc('features/marketing-manager/MarketingManagerWorkloadPage.tsx');
  const routes = readSrc('routes/AppRoutes.tsx');
  const svc = readSrc('services/marketing-manager.service.ts');

  assert.ok(svc.includes('getDashboardWorkloadSummary'), 'Service must expose getDashboardWorkloadSummary');
  assert.ok(svc.includes('getDashboardWorkloadDetails'), 'Service must expose getDashboardWorkloadDetails');
  assert.ok(svc.includes('/marketing-manager/dashboard/workload/summary'), 'Service must call workload summary endpoint');
  assert.ok(svc.includes('/marketing-manager/dashboard/workload'), 'Service must call workload details endpoint');

  assert.ok(routes.includes('path="marketing-manager/workload"'), 'AppRoutes must register /marketing-manager/workload');
  assert.ok(routes.includes('<MarketingManagerWorkloadPage />'), 'AppRoutes must mount MarketingManagerWorkloadPage');

  assert.ok(page.includes('getDashboardWorkloadDetails'), 'Workload page must call getDashboardWorkloadDetails');
  assert.ok(page.includes('BackButton fallbackPath="/marketing-manager/dashboard"'), 'Workload page must have BackButton to MM dashboard');
  assert.ok(page.includes('Lead Added Date &amp; Time'), 'NEW view must display Lead Added Date & Time column');
  assert.ok(page.includes('formatIstDateTime(r.createdAt)'), 'NEW view must render original createdAt in IST');
  assert.ok(page.includes("timeZone: 'Asia/Kolkata'") && page.includes('hour12: true'), 'Timestamps must use IST 12h AM/PM');
  assert.ok(
    page.includes("r.mobile || '**********'") && page.includes("r.email || '****'"),
    'Mobile and email masking must be preserved',
  );
  assert.ok(
    page.includes("activeType === 'NEW' ? (") &&
      !page.includes('nextFollowUpDate') &&
      !page.includes('nextFollowUpTime'),
    'NEW leads must never display next follow-up scheduling fields',
  );
  assert.ok(
    page.includes('managerId') && page.includes('teamLeaderId') && page.includes('assignedTo'),
    'Workload page must preserve hierarchy filters',
  );
});

test('MarketingManagerNewLeadsPage displays exact approved columns, createdAt IST 12h formatting, and NO follow-up columns', () => {
  const src = readSrc('features/marketing-manager/MarketingManagerNewLeadsPage.tsx');
  assert.ok(src.includes('BackButton fallbackPath="/marketing-manager/dashboard"'));
  assert.ok(src.includes('Lead Added Date &amp; Time'));
  assert.ok(src.includes('Enquiry ID'));
  assert.ok(src.includes('Lead Source'));
  assert.ok(src.includes('Assigned Employee'));
  assert.ok(src.includes('formatLeadCreatedAtIst(r.createdAt)'));
  assert.ok(src.includes("timeZone: 'Asia/Kolkata'"));
  assert.ok(src.includes('hour12: true'));
  assert.ok(!src.includes('nextFollowUpDate'), 'Must never reference nextFollowUpDate');
  assert.ok(!src.includes('nextFollowUpTime'), 'Must never reference nextFollowUpTime');
  assert.ok(!src.includes('lastFollowUpAt'), 'Must never reference lastFollowUpAt');
  assert.ok(!src.includes('r.updatedAt'), 'Must never reference updatedAt');
  assert.ok(!src.includes('r.assignedAt'), 'Must never reference assignedAt');
  assert.ok(!src.includes('Follow-up Outcome'), 'Must not render Follow-up Outcome column');
  assert.ok(!src.includes('Current Stage'), 'Must not render Current Stage column');
});

test('formatLeadCreatedAtIst formats original createdAt in Asia/Kolkata 12-hour AM/PM and returns em dash when missing', () => {
  const src = readSrc('features/marketing-manager/MarketingManagerNewLeadsPage.tsx');
  const fnMatch = src.match(/export const formatLeadCreatedAtIst = [\s\S]*?\n\};/);
  assert.ok(fnMatch, 'formatLeadCreatedAtIst helper must exist');
  const jsBody = fnMatch[0]
    .replace('export const formatLeadCreatedAtIst = (iso: string | null | undefined): string =>', 'return (iso) =>');
  const formatFn = new Function(jsBody)() as (iso: string | null | undefined) => string;

  assert.equal(formatFn('2026-12-28T05:00:00.000Z'), '28 Dec 2026, 10:30 AM');
  assert.equal(formatFn('2026-12-28T13:15:00.000Z'), '28 Dec 2026, 06:45 PM');
  assert.equal(formatFn(null), '—');
  assert.equal(formatFn(undefined), '—');
  assert.equal(formatFn(''), '—');
  assert.equal(formatFn('not-a-date'), '—');
});

test('AppRoutes registers /marketing-manager/new-leads for MARKETING_MANAGER without breaking /new-lead', () => {
  const routes = readSrc('routes/AppRoutes.tsx');
  assert.ok(routes.includes('path="marketing-manager/new-leads"'));
  assert.ok(routes.includes('<MarketingManagerNewLeadsPage />'));
  assert.ok(routes.includes('path="marketing-manager/new-lead"'));
});

test('marketing-manager.service.ts types remove follow-up fields from MmDashboardNewLeadRow and expose summary endpoint', () => {
  const svc = readSrc('services/marketing-manager.service.ts');
  assert.ok(svc.includes('/marketing-manager/dashboard/new-leads/summary'));
  const rowMatch = svc.match(/export interface MmDashboardNewLeadRow \{[\s\S]*?\n\}/);
  assert.ok(rowMatch, 'MmDashboardNewLeadRow interface must exist');
  assert.ok(rowMatch[0].includes('createdAt: string | null;'));
  assert.ok(!rowMatch[0].includes('nextFollowUpDateTime'));
  assert.ok(!rowMatch[0].includes('lastFollowUpOutcome'));
});
