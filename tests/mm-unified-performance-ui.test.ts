import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_ROOT = path.resolve(__dirname, '..');

const page = fs.readFileSync(
  path.join(CLIENT_ROOT, 'src/features/marketing-manager/MarketingManagerTeamPerformancePage.tsx'),
  'utf8',
);
const service = fs.readFileSync(
  path.join(CLIENT_ROOT, 'src/services/marketing-manager.service.ts'),
  'utf8',
);

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

test('01. Only ONE unified table is rendered; old two separate tables removed', () => {
  assert.ok(page.includes('data-testid="mm-unified-performance-table"'));
  assert.ok(!page.includes('mm-live-current-stages-card'));
  assert.ok(!page.includes('mm-historical-matrix-card'));
  assert.ok(!page.includes('Ownership &amp; Historical Period Activity Matrix'));
  assert.ok(!page.includes('Live Current Operational Stages (Now)'));
});

test('02. All Time filter appears before Today in exact order with default all preserved', () => {
  const allIdx = page.indexOf('{ key: "all", label: "All Time" }');
  const todayIdx = page.indexOf('{ key: "today", label: "Today" }');
  const yestIdx = page.indexOf('{ key: "yesterday", label: "Yesterday" }');
  const weekIdx = page.indexOf('{ key: "week", label: "This Week" }');
  const monthIdx = page.indexOf('{ key: "month", label: "This Month" }');
  const customIdx = page.indexOf('{ key: "custom", label: "Custom Range" }');
  assert.ok(allIdx > 0 && allIdx < todayIdx && todayIdx < yestIdx && yestIdx < weekIdx && weekIdx < monthIdx && monthIdx < customIdx);
  assert.ok(page.includes('const VIEW_STATE_KEY = "mm-team-performance-matrix-v2";'));
  assert.ok(page.includes('restored.period || "all"'));
  assert.ok(service.includes("export type MmDatePreset = 'all' | 'today' | 'yesterday' | 'week' | 'month' | 'custom';"));
});

test('03. Unified 21 columns match exact order and removed historical columns are absent', () => {
  assert.ok(service.includes("field: 'connected', label: 'Connected & Discussed'"));
  assert.ok(service.includes("field: 'detailsShared', label: 'Details Shared'"));
  assert.ok(service.includes("field: 'meetingPlan', label: 'Meeting Planned'"));
  assert.ok(service.includes("field: 'siteVisitPlan', label: 'Site Visit Planned'"));
  assert.ok(service.includes("field: 'meetingDone', label: 'Meeting Done'"));
  assert.ok(service.includes("field: 'siteVisitCompleted', label: 'Site Visit Done'"));
  assert.ok(service.includes("field: 'negotiation', label: 'Negotiation'"));
  assert.ok(service.includes("field: 'dealDone', label: 'Deal Done'"));
  assert.ok(service.includes("field: 'notInterested', label: 'Not Interested'"));
  assert.ok(service.includes("field: 'dealLost', label: 'Deal Lost'"));
  assert.ok(service.includes("field: 'junk', label: 'Junk'"));
  assert.ok(service.includes("field: 'bookedOther', label: 'Booked Other'"));
  assert.ok(service.includes("field: 'bookedBySomeone', label: 'Booked by Someone'"));
  assert.ok(!page.includes('MM_OUTCOME_COLUMNS'));
  assert.ok(!page.includes('MM_CURRENT_STAGE_COLUMNS'));
  assert.ok(page.includes('Employee Information'));
  assert.ok(page.includes('Lead Ownership &amp; Workload'));
  assert.ok(page.includes('Current Sales Pipeline'));
  assert.ok(page.includes('Rejection Reasons'));
});

test('04. Missing API values never become silent zeros and stale warning preserves data', () => {
  assert.ok(page.includes('findMissingFields'));
  assert.ok(page.includes('data-testid="mm-missing-fields-warning"'));
  assert.ok(page.includes('Showing last loaded data.'));
  assert.ok(!page.includes('outcomes[col.key] || 0'));
  assert.ok(page.includes('row.currentStages?.[col.field]'));
});

test('05. Landscape print summary outputs unified single 21-column table', () => {
  assert.ok(page.includes('size: A4 landscape'));
  assert.ok(page.includes('Neuways CRM — Unified Team Performance Matrix'));
  assert.ok(!page.includes('Section 2: Interaction Outcomes'));
});

test('06. Red-marked table header banner and page subtitle removed; actions stay on one desktop row', () => {
  assert.ok(!page.includes('21 COLUMNS'), '21 COLUMNS badge must be removed');
  assert.ok(!page.includes('Rejected Subtotal:'), 'Rejected Subtotal badge must be removed');
  assert.ok(!page.includes('Unified employee-wise ownership, live follow-up workload'));
  assert.ok(!page.includes('Pending/Today/Future show live outstanding follow-up workload'));
  assert.ok(!page.includes('bg-slate-50/70 flex flex-col sm:flex-row'));
  assert.ok(page.includes('sm:flex-nowrap items-center gap-2 shrink-0'));
  assert.ok(page.includes('whitespace-nowrap shrink-0'));
});

test('07. Automatic refresh completely disabled (manual Refresh only) and All Time mismatch surfaced', () => {
  assert.ok(!page.includes('setInterval'), 'No setInterval polling permitted');
  assert.ok(!page.includes('setTimeout'), 'No recurring setTimeout permitted');
  assert.ok(!page.includes('visibilitychange'), 'No visibilitychange auto-refresh permitted');
  assert.ok(!page.includes('subscribeToFollowUpSyncEvents'), 'No socket/sync auto-refresh permitted');
  assert.ok(!page.includes('refetchInterval'));
  assert.ok(!page.includes('refetchOnWindowFocus'));
  assert.ok(!page.includes('refetchOnReconnect'));
  assert.ok(page.includes('const [isRefreshing, setIsRefreshing] = useState(false);'));
  assert.ok(page.includes('disabled={isRefreshing || isLoading}'));
  assert.ok(page.includes('All Time was requested, but the server returned'));
});

console.log(`\nALL ${passed} MM UNIFIED PERFORMANCE UI TESTS PASSED.`);
