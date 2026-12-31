import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const readSrc = (rel: string) => fs.readFileSync(path.join(__dirname, '../src', rel), 'utf-8');

test('SalesDashboardPage requests newLeadsOnly: true and does not match on updatedAt', () => {
  const src = readSrc('features/sales-dashboard/SalesDashboardPage.tsx');
  assert.match(src, /newLeadsOnly:\s*true/);
  assert.ok(!src.includes('isWithinPeriod(lead.updatedAt'), 'Must not leak processed leads via updatedAt');
  assert.ok(src.includes('matchesDatePeriod(lead, selectedPeriod)'));
});

test('useSalesDashboard forwards opt-in newLeadsOnly to initial and remaining-page fetches and deduplicates addNewLead', () => {
  const src = readSrc('features/sales-dashboard/hooks/useSalesDashboard.ts');
  assert.ok(src.includes('newLeadsOnly?: boolean;'));
  assert.ok(src.includes('const newLeadsOnly = options?.newLeadsOnly ?? false;'));
  const occurrences = (src.match(/\.\.\.\(newLeadsOnly \? \{ newLeadsOnly: true \} : \{\}\)/g) || []).length;
  assert.equal(occurrences, 2, 'newLeadsOnly must be passed on both page 1 and remaining-pages fetches');
  assert.ok(src.includes('prev.filter((item) => item.id !== lead.id)'));
  assert.ok(src.includes('subscribeToFollowUpSyncEvents'));
});

test('LeadsPage preserves full active assigned list for Sales without passing newLeadsOnly', () => {
  const src = readSrc('features/leads/LeadsPage.tsx');
  const hookIdx = src.indexOf('useSalesDashboard({');
  assert.ok(hookIdx !== -1, 'LeadsPage uses useSalesDashboard');
  const hookBlock = src.slice(hookIdx, hookIdx + 350);
  assert.ok(!hookBlock.includes('newLeadsOnly'), 'LeadsPage must not restrict Sales Active Leads to newLeadsOnly');
});

test('FollowUpUpdateForm emits nueways:followup-updated strictly after successful API response', () => {
  const src = readSrc('features/sales-dashboard/components/FollowUpUpdateForm.tsx');
  const errGuardIdx = src.indexOf('if (!res.success)');
  const dispatchIdx = src.indexOf("new CustomEvent('nueways:followup-updated'");
  assert.ok(errGuardIdx !== -1 && dispatchIdx !== -1);
  assert.ok(dispatchIdx > errGuardIdx, 'Sync event must fire strictly after success guard');
});

test('Auto-syncing role views subscribe to follow-up sync events while MM Team Performance stays manual-refresh-only', () => {
  assert.ok(readSrc('features/admin/AdminDashboardPage.tsx').includes('nueways:followup-updated'));
  assert.ok(readSrc('features/manager/ManagerDashboardPage.tsx').includes('subscribeToFollowUpSyncEvents'));
  assert.ok(readSrc('features/marketing-manager/MarketingManagerDashboardPage.tsx').includes('subscribeToFollowUpSyncEvents'));
  assert.ok(readSrc('features/team-performance/TeamPerformancePage.tsx').includes('subscribeToFollowUpSyncEvents'));
  assert.ok(readSrc('features/team-performance/EmployeePerformanceDetailsPage.tsx').includes('subscribeToFollowUpSyncEvents'));

  // Approved business requirement: MarketingManagerTeamPerformancePage uses manual refresh only
  const mmTeamPerf = readSrc('features/marketing-manager/MarketingManagerTeamPerformancePage.tsx');
  assert.ok(
    mmTeamPerf.includes('void fetchMatrix(false)') && mmTeamPerf.includes('fetchMatrix(true)'),
    'MM Team Performance fetches initially/on filter changes and supports explicit manual refresh'
  );
  assert.ok(!mmTeamPerf.includes('subscribeToFollowUpSyncEvents'), 'MM Team Performance must not subscribe to follow-up sync events');
  assert.ok(!mmTeamPerf.includes('setInterval'), 'MM Team Performance must not poll automatically');
  assert.ok(!mmTeamPerf.includes('visibilitychange'), 'MM Team Performance must not auto-refresh on tab visibility change');
  assert.ok(!mmTeamPerf.includes("addEventListener('focus'") && !mmTeamPerf.includes('addEventListener("focus"'), 'MM Team Performance must not auto-refresh on browser focus');
  assert.ok(!mmTeamPerf.includes("addEventListener('online'") && !mmTeamPerf.includes('addEventListener("online"'), 'MM Team Performance must not auto-refresh on reconnect');
});
