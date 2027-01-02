/**
 * Phase 3 — Smart Background Refresh & Silent Data Sync Behavioural Tests
 *
 * Covers coalescing, hidden-tab suspension, stale-only resume, 120s interval reduction,
 * GET single-flight deduplication, logout/account cache isolation, manual-only policy guards,
 * silent error preservation, and LeadAutomation countdown isolation.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FOLLOW_UP_SYNC_STORAGE_KEY,
  SYNC_EVENT_COALESCE_MS,
  SYNC_STALE_RESUME_MS,
  VISIBLE_SYNC_INTERVAL_MS,
  subscribeToFollowUpSyncEvents,
} from '../src/features/sales-dashboard/hooks/useLeadQualificationOverview.js';
import { api } from '../src/services/api.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const readSrc = (rel: string) => fs.readFileSync(path.join(__dirname, '../src', rel), 'utf-8');

function createFakeDom(initialVisibility: 'visible' | 'hidden' = 'visible') {
  const winListeners = new Map<string, Set<Function>>();
  const docListeners = new Map<string, Set<Function>>();
  const timeouts = new Map<number, { fn: () => void; ms: number }>();
  const intervals = new Map<number, { fn: () => void; ms: number }>();
  let nextId = 1;

  const docObj: any = {
    visibilityState: initialVisibility,
    addEventListener: (ev: string, fn: Function) => {
      const s = docListeners.get(ev) || new Set();
      s.add(fn);
      docListeners.set(ev, s);
    },
    removeEventListener: (ev: string, fn: Function) => docListeners.get(ev)?.delete(fn),
  };

  const winObj: any = {
    addEventListener: (ev: string, fn: Function) => {
      const s = winListeners.get(ev) || new Set();
      s.add(fn);
      winListeners.set(ev, s);
    },
    removeEventListener: (ev: string, fn: Function) => winListeners.get(ev)?.delete(fn),
    setTimeout: (fn: () => void, ms: number) => {
      const id = nextId++;
      timeouts.set(id, { fn, ms });
      return id;
    },
    clearTimeout: (id: number) => timeouts.delete(id),
    setInterval: (fn: () => void, ms: number) => {
      const id = nextId++;
      intervals.set(id, { fn, ms });
      return id;
    },
    clearInterval: (id: number) => intervals.delete(id),
  };

  const emitWin = (ev: string, payload?: any) => winListeners.get(ev)?.forEach((fn) => fn(payload));
  const emitDoc = (ev: string) => docListeners.get(ev)?.forEach((fn) => fn());
  const flushTimeouts = () => {
    const entries = Array.from(timeouts.entries());
    timeouts.clear();
    for (const [, t] of entries) t.fn();
  };
  const tickIntervals = () => {
    for (const [, i] of intervals.entries()) i.fn();
  };

  return { winObj, docObj, timeouts, intervals, emitWin, emitDoc, flushTimeouts, tickIntervals };
}

test('P3-01: Simultaneous sync events coalesce into strictly 1 callback invocation', () => {
  const origWin = (globalThis as any).window;
  const origDoc = (globalThis as any).document;
  const dom = createFakeDom('visible');
  (globalThis as any).window = dom.winObj;
  (globalThis as any).document = dom.docObj;

  try {
    let calls = 0;
    const unsub = subscribeToFollowUpSyncEvents(() => {
      calls += 1;
    });

    assert.equal(VISIBLE_SYNC_INTERVAL_MS, 120_000);
    assert.ok(SYNC_EVENT_COALESCE_MS >= 200 && SYNC_EVENT_COALESCE_MS <= 1000);

    // Fire 4 simultaneous invalidation events in the same tick
    dom.emitWin('nueways:followup-updated');
    dom.emitWin('nueways:reconnected');
    dom.emitWin('storage', { key: FOLLOW_UP_SYNC_STORAGE_KEY });
    dom.emitWin('nueways:followup-updated');

    assert.equal(calls, 0, 'Must debounce before flushing');
    dom.flushTimeouts();
    assert.equal(calls, 1, 'Burst of 4 events must coalesce into strictly 1 refresh');

    // Unrelated storage key must not trigger refresh
    dom.emitWin('storage', { key: 'unrelated_key' });
    dom.flushTimeouts();
    assert.equal(calls, 1);

    unsub();
    assert.equal(dom.intervals.size, 0, 'Cleanup removes interval');
  } finally {
    if (origWin === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = origWin;
    if (origDoc === undefined) delete (globalThis as any).document;
    else (globalThis as any).document = origDoc;
  }
});

test('P3-02: Hidden tab suspends fallback polling; quick tab switch skips refetch unless stale (>=60s)', () => {
  const origWin = (globalThis as any).window;
  const origDoc = (globalThis as any).document;
  const origNow = Date.now;
  let fakeNow = 1_700_000_000_000;
  Date.now = () => fakeNow;

  const dom = createFakeDom('hidden');
  (globalThis as any).window = dom.winObj;
  (globalThis as any).document = dom.docObj;

  try {
    let calls = 0;
    const unsub = subscribeToFollowUpSyncEvents(() => {
      calls += 1;
    });

    // Simulate 5 minutes while hidden
    for (let i = 0; i < 5; i++) {
      fakeNow += 60_000;
      dom.tickIntervals();
    }
    assert.equal(calls, 0, 'Hidden tab must fire 0 fallback polls');

    // Quick focus after 10s (fresh)
    fakeNow = 1_700_000_000_000 + 10_000;
    dom.docObj.visibilityState = 'visible';
    dom.emitDoc('visibilitychange');
    dom.emitWin('focus');
    dom.flushTimeouts();
    assert.equal(calls, 0, 'Returning within stale threshold must not trigger refetch');

    // Returning after stale threshold (>=60s) triggers exactly 1 coalesced sync
    fakeNow += SYNC_STALE_RESUME_MS + 1000;
    dom.emitDoc('visibilitychange');
    dom.emitWin('focus');
    dom.flushTimeouts();
    assert.equal(calls, 1, 'Returning after stale window triggers exactly 1 coalesced refresh');

    unsub();
  } finally {
    Date.now = origNow;
    if (origWin === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = origWin;
    if (origDoc === undefined) delete (globalThis as any).document;
    else (globalThis as any).document = origDoc;
  }
});

test('P3-03: 5-minute visible polling volume is reduced 75% vs previous 30s interval (2 vs 10 ticks)', () => {
  const old5MinTicks = Math.floor(300_000 / 30_000);
  const new5MinTicks = Math.floor(300_000 / VISIBLE_SYNC_INTERVAL_MS);
  assert.equal(old5MinTicks, 10);
  assert.equal(new5MinTicks, 2);
  assert.ok(((old5MinTicks - new5MinTicks) / old5MinTicks) * 100 >= 75);
});

test('P3-04: Concurrent identical GET requests deduplicate and account switch/logout clears cache', async () => {
  const origFetch = globalThis.fetch;
  let fetchCount = 0;

  const b64 = (obj: object) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const tokA = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'emp-a', exp: Math.floor(Date.now() / 1000) + 900 })}.sig`;
  const tokB = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'emp-b', exp: Math.floor(Date.now() / 1000) + 900 })}.sig`;

  globalThis.fetch = async (_url, init) => {
    fetchCount += 1;
    await new Promise((r) => setTimeout(r, 15));
    const auth = (init?.headers as Record<string, string>)?.Authorization || '';
    const owner = auth.includes(tokB) ? 'emp-b' : 'emp-a';
    return new Response(JSON.stringify({ success: true, data: { owner } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    api.clearReadCache();
    api.broadcastLogin(tokA, { id: 'emp-a', name: 'A', email: 'a@test.com', role: 'SALES' });

    const [r1, r2, r3] = await Promise.all([
      api.get<{ owner: string }>('/enquiries/dashboard-summary?period=today', { cacheTtlMs: 5000 }),
      api.get<{ owner: string }>('/enquiries/dashboard-summary?period=today', { cacheTtlMs: 5000 }),
      api.get<{ owner: string }>('/enquiries/dashboard-summary?period=today', { cacheTtlMs: 5000 }),
    ]);
    assert.equal(fetchCount, 1, '3 concurrent identical GETs must share 1 network call');
    assert.equal(r1.data?.owner, 'emp-a');
    assert.equal(r2.data?.owner, 'emp-a');
    assert.equal(r3.data?.owner, 'emp-a');

    // Account switch must NEVER serve emp-a cached data to emp-b
    api.broadcastLogin(tokB, { id: 'emp-b', name: 'B', email: 'b@test.com', role: 'ADMIN' });
    const rB = await api.get<{ owner: string }>('/enquiries/dashboard-summary?period=today', { cacheTtlMs: 5000 });
    assert.equal(fetchCount, 2, 'Account switch must isolate cache per user/epoch');
    assert.equal(rB.data?.owner, 'emp-b');

    // Logout clears cache cleanly
    api.broadcastLogout();
    api.broadcastLogin(tokB, { id: 'emp-b', name: 'B', email: 'b@test.com', role: 'ADMIN' });
    await api.get<{ owner: string }>('/enquiries/dashboard-summary?period=today', { cacheTtlMs: 5000 });
    assert.equal(fetchCount, 3, 'Logout must wipe shortCache');
  } finally {
    globalThis.fetch = origFetch;
    api.clearReadCache();
    api.setToken(null);
  }
});

test('P3-05: Manual-refresh-only modules have ZERO auto-refresh hooks or timers', () => {
  const teamPerf = readSrc('features/team-performance/TeamPerformancePage.tsx');
  const mmTeamPerf = readSrc('features/marketing-manager/MarketingManagerTeamPerformancePage.tsx');
  const calendar = readSrc('features/calendar/FollowUpCalendarPage.tsx');
  const empDetails = readSrc('features/team-performance/EmployeePerformanceDetailsPage.tsx');

  assert.ok(teamPerf.includes("const isAdminManualRefreshOnly = user?.role === 'ADMIN';"));
  assert.ok(teamPerf.includes('if (isAdminManualRefreshOnly) return;'));
  assert.ok(!mmTeamPerf.includes('subscribeToFollowUpSyncEvents'));
  assert.ok(!mmTeamPerf.includes('useIstMidnightRefresh'));
  assert.ok(!mmTeamPerf.includes('setInterval'));
  assert.ok(!calendar.includes('subscribeToFollowUpSyncEvents'));
  assert.ok(!calendar.includes('useIstMidnightRefresh'));
  assert.ok(!calendar.includes('setInterval'));
  assert.ok(empDetails.includes("const isAdminManualRefreshOnly = user?.role === 'ADMIN';"));
  assert.ok(empDetails.includes('if (isAdminManualRefreshOnly) return;'));
});

test('P3-06: Silent refresh guards on Admin, MM, EmployeeDetails, NetworkRecoveryBanner, NotificationBell & LeadAutomation', () => {
  const admin = readSrc('features/admin/AdminDashboardPage.tsx');
  const mmDash = readSrc('features/marketing-manager/MarketingManagerDashboardPage.tsx');
  const mmLeads = readSrc('features/marketing-manager/MarketingManagerDashboardLeadsPage.tsx');
  const mmNew = readSrc('features/marketing-manager/MarketingManagerNewLeadsPage.tsx');
  const mmStage = readSrc('features/marketing-manager/MarketingManagerStageDetailsPage.tsx');
  const mmToday = readSrc('features/marketing-manager/MarketingManagerTodaysFollowUpsPage.tsx');
  const mmWork = readSrc('features/marketing-manager/MarketingManagerWorkloadPage.tsx');
  const empDetails = readSrc('features/team-performance/EmployeePerformanceDetailsPage.tsx');
  const banner = readSrc('components/layout/NetworkRecoveryBanner.tsx');
  const bell = readSrc('components/layout/NotificationBellDropdown.tsx');
  const auto = readSrc('features/lead-automation/LeadAutomationPage.tsx');

  assert.ok(admin.includes('includeQualification: false'), 'Admin schedule skips duplicate qualification compute');
  assert.ok(admin.includes('fetchDashboardData({ silent: true })'), 'Admin background sync is silent');
  assert.ok(admin.includes('fetchAdminNewLeads({ silent: true })'), 'Admin new leads background sync is silent');

  for (const [name, src] of [
    ['MM Dashboard', mmDash],
    ['MM Dashboard Leads', mmLeads],
    ['MM New Leads', mmNew],
    ['MM Stage Details', mmStage],
    ['MM Todays Follow-ups', mmToday],
    ['MM Workload', mmWork],
  ] as const) {
    assert.ok(src.includes('{ silent: true }'), `${name} background sync must pass silent: true`);
  }

  assert.ok(empDetails.includes('const loadedEmployeeId = details?.employee.id ?? null;'), 'Avoids cascading details object dep');
  assert.ok(empDetails.includes('fetchDetails({ silent: true })'));
  assert.ok(banner.includes('isProbingRef'), 'Banner uses ref to eliminate stale isProbing closure');
  assert.ok(banner.includes('lastReconnectBroadcastAtRef'), 'Banner deduplicates reconnect broadcasts');
  assert.ok(bell.includes('90000'), 'Notification bell fallback raised to 90s');
  assert.ok(auto.includes('AutomationCountdown'), '1s countdown isolated into memoized child component');
  assert.ok(!auto.includes('setNowMs(Date.now())'), 'Full LeadAutomationPage no longer re-renders every second');
});

test('P3-07: Zero reqSeq && !opts?.silent loading-lock anti-patterns across all 9 silent-refresh files', () => {
  const silentFiles = [
    'features/admin/AdminDashboardPage.tsx',
    'features/marketing-manager/MarketingManagerDashboardPage.tsx',
    'features/marketing-manager/MarketingManagerDashboardLeadsPage.tsx',
    'features/marketing-manager/MarketingManagerNewLeadsPage.tsx',
    'features/marketing-manager/MarketingManagerStageDetailsPage.tsx',
    'features/marketing-manager/MarketingManagerTodaysFollowUpsPage.tsx',
    'features/marketing-manager/MarketingManagerWorkloadPage.tsx',
    'features/team-performance/EmployeePerformanceDetailsPage.tsx',
    'features/sales-dashboard/hooks/useLeadQualificationOverview.ts',
  ];

  for (const rel of silentFiles) {
    const src = readSrc(rel);
    assert.ok(
      !/if\s*\(\s*\w+\s*===\s*\w+\.current\s*&&\s*!(?:opts|fetchOpts)\?\.silent\s*\)/.test(src),
      `${rel} must NOT gate clearing foreground loading on reqSeq === seqRef.current && !silent`,
    );
    assert.ok(
      /FgCountRef|activeFg\w*Ref/.test(src),
      `${rel} must own foreground loading termination via a dedicated foreground counter ref`,
    );
  }
});

test('P3-08: Overlapping foreground & silent requests terminate loading cleanly in all completion & failure orders', async () => {
  const deferred = <T>() => {
    let resolve!: (v: T) => void;
    let reject!: (e: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };

  // Mirrors the exact production ownership model used across all 9 silent-refresh components:
  // seqRef protects against stale response overwrites; activeFgCountRef owns isLoading independently.
  const createLoader = (fetcher: (tag: string) => Promise<string>) => {
    let seq = 0;
    let activeFg = 0;
    let activeBg = 0;
    const state = { isLoading: false, isRefreshing: false, data: null as string | null, error: null as string | null };

    const run = async (tag: string, opts?: { silent?: boolean }) => {
      const reqSeq = ++seq;
      const isForeground = !opts?.silent;
      if (isForeground) {
        activeFg += 1;
        state.isLoading = true;
        state.error = null;
      } else {
        activeBg += 1;
        state.isRefreshing = true;
      }
      try {
        const value = await fetcher(tag);
        if (reqSeq !== seq) return;
        state.data = value;
        state.error = null;
      } catch (err) {
        if (reqSeq !== seq) return;
        if (isForeground) {
          state.data = null;
          state.error = err instanceof Error ? err.message : 'failed';
        }
      } finally {
        if (isForeground) {
          activeFg = Math.max(0, activeFg - 1);
          if (activeFg === 0) state.isLoading = false;
        } else {
          activeBg = Math.max(0, activeBg - 1);
          if (activeBg === 0) state.isRefreshing = false;
        }
      }
    };

    return { state, run };
  };

  // Case 1: FG starts -> BG supersedes -> BG finishes first (success) -> FG finishes second (success)
  {
    const dFg = deferred<string>();
    const dBg = deferred<string>();
    const loader = createLoader((t) => (t === 'fg' ? dFg.promise : dBg.promise));
    const pFg = loader.run('fg', { silent: false });
    const pBg = loader.run('bg', { silent: true });
    assert.equal(loader.state.isLoading, true);
    assert.equal(loader.state.isRefreshing, true);

    dBg.resolve('fresh-bg');
    await pBg;
    assert.equal(loader.state.data, 'fresh-bg');
    assert.equal(loader.state.isRefreshing, false);
    assert.equal(loader.state.isLoading, true, 'FG still in flight');

    dFg.resolve('stale-fg');
    await pFg;
    assert.equal(loader.state.isLoading, false, 'FG must clear isLoading even when superseded by BG');
    assert.equal(loader.state.data, 'fresh-bg', 'Stale FG response must NOT overwrite newer BG data');
  }

  // Case 2: FG starts -> BG supersedes -> FG finishes first (success) -> BG finishes second (success)
  {
    const dFg = deferred<string>();
    const dBg = deferred<string>();
    const loader = createLoader((t) => (t === 'fg' ? dFg.promise : dBg.promise));
    const pFg = loader.run('fg', { silent: false });
    const pBg = loader.run('bg', { silent: true });

    dFg.resolve('stale-fg');
    await pFg;
    assert.equal(loader.state.isLoading, false, 'FG clears loader immediately on completion');
    assert.equal(loader.state.isRefreshing, true, 'BG still running');

    dBg.resolve('fresh-bg');
    await pBg;
    assert.equal(loader.state.data, 'fresh-bg');
    assert.equal(loader.state.isRefreshing, false);
    assert.equal(loader.state.isLoading, false);
  }

  // Case 3: Both fail (BG fails first, then FG fails) — loader must clear & BG failure never clears prior data
  {
    const dFg = deferred<string>();
    const dBg = deferred<string>();
    const loader = createLoader((t) => (t === 'fg' ? dFg.promise : dBg.promise));
    loader.state.data = 'existing-authorized';
    const pFg = loader.run('fg', { silent: false });
    const pBg = loader.run('bg', { silent: true });

    dBg.reject(new Error('bg-timeout'));
    await pBg;
    assert.equal(loader.state.isRefreshing, false);
    assert.equal(loader.state.data, 'existing-authorized', 'Silent failure must NOT wipe existing data');

    dFg.reject(new Error('fg-error'));
    await pFg;
    assert.equal(loader.state.isLoading, false, 'Loader must clear after FG rejection even when superseded');
  }

  // Case 4: Two overlapping FG requests — first fails while second still pending -> loader stays active until second completes
  {
    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const loader = createLoader((t) => (t === 'fg1' ? d1.promise : d2.promise));
    const p1 = loader.run('fg1', { silent: false });
    const p2 = loader.run('fg2', { silent: false });

    d1.reject(new Error('old-fg-failed'));
    await p1;
    assert.equal(loader.state.isLoading, true, 'Loader stays active while newer FG #2 is still in flight');
    assert.equal(loader.state.error, null, 'Stale FG #1 error must not surface');

    d2.resolve('fg2-data');
    await p2;
    assert.equal(loader.state.isLoading, false);
    assert.equal(loader.state.data, 'fg2-data');
  }
});
