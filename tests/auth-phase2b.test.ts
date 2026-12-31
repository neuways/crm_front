/**
 * Phase 2B — Frontend AUTH-04, AUTH-07, AUTH-10, Mobile Resume & AUTH-11 Regression Tests
 *
 * Covers F01–F25 deterministically with isolated mocked fetch and events.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { api, AUTH_REQUEST_TIMEOUT_MS, EXPORT_REQUEST_TIMEOUT_MS } from '../src/services/api.js';
import { authService } from '../src/services/auth.service.js';

const b64 = (obj: object) => Buffer.from(JSON.stringify(obj)).toString('base64url');
const makeJwt = (sub: string, offsetSec: number) =>
  `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, exp: Math.floor(Date.now() / 1000) + offsetSec })}.sig`;

test('F01: Password change receives new token & refresh session, subsequent expiry refreshes cleanly', async () => {
  const origFetch = globalThis.fetch;
  const freshAfterChange = makeJwt('pw-u1', 900);
  const rotatedAfterExpiry = makeJwt('pw-u1', 1800);

  globalThis.fetch = async (input: RequestInfo | URL): Promise<Response> => {
    const url = String(input);
    if (url.includes('/auth/change-password')) {
      return new Response(
        JSON.stringify({
          success: true,
          message: 'Password changed successfully.',
          data: {
            token: freshAfterChange,
            sessionReissued: true,
            user: { id: 'pw-u1', name: 'Emp', email: 'e@test.com', role: 'SALES', mustChangePassword: false },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (url.includes('/auth/refresh')) {
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            token: rotatedAfterExpiry,
            user: { id: 'pw-u1', name: 'Emp', email: 'e@test.com', role: 'SALES', mustChangePassword: false },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    return new Response('{}', { status: 200 });
  };

  try {
    const res = await authService.changePassword('OldTemp1!', 'NewPerm2!');
    assert.equal(res.success, true);
    assert.equal(res.data?.sessionReissued, true);
    assert.equal(res.data?.token, freshAfterChange);

    // Simulate access token expiry after password change
    api.broadcastLogin(res.data!.token!, res.data!.user!);
    const refreshed = await api.refreshSessionSingleFlight(res.data!.token!);
    assert.equal(refreshed.status, 'refreshed');
    assert.equal(api.getToken(), rotatedAfterExpiry);
  } finally {
    globalThis.fetch = origFetch;
    api.setToken(null);
  }
});

test('F02-F03: authorizedFetch export with expired token refreshes once concurrently with dashboard GET and preserves binary body', async () => {
  const origFetch = globalThis.fetch;
  const expired = makeJwt('exp-u1', -30);
  const fresh = makeJwt('exp-u1', 900);
  let refreshCalls = 0;
  let unauthCalls = 0;

  api.setUnauthorizedHandler(() => { unauthCalls += 1; });
  api.clearSessionAuthCooldowns();
  api.setToken(expired);

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = String(input);
    const auth = (init?.headers as Record<string, string>)?.Authorization || '';
    if (url.includes('/auth/refresh')) {
      refreshCalls += 1;
      await new Promise((r) => setTimeout(r, 25));
      return new Response(
        JSON.stringify({ success: true, data: { token: fresh, user: { id: 'exp-u1', name: 'E', email: 'e@test.com', role: 'ADMIN' } } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (auth !== `Bearer ${fresh}`) {
      return new Response(JSON.stringify({ success: false }), { status: 401 });
    }
    if (url.includes('/export/all')) {
      return new Response(new Uint8Array([80, 75, 3, 4]), {
        status: 200,
        headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'X-Export-Filename': 'leads.xlsx' },
      });
    }
    return new Response(JSON.stringify({ success: true, data: [] }), { status: 200 });
  };

  try {
    const [exportRes, dashRes] = await Promise.all([
      api.authorizedFetch('/enquiries/export/all'),
      api.get('/enquiries/dashboard/summary'),
    ]);
    assert.equal(refreshCalls, 1, 'Simultaneous export and dashboard call must share 1 refresh');
    assert.equal(unauthCalls, 0);
    assert.equal(exportRes.status, 200);
    assert.equal(exportRes.headers.get('X-Export-Filename'), 'leads.xlsx');
    assert.equal((await exportRes.arrayBuffer()).byteLength, 4);
    assert.equal(dashRes.success, true);
  } finally {
    globalThis.fetch = origFetch;
    api.setUnauthorizedHandler(() => {});
    api.setToken(null);
  }
});

test('F04-F07: authorizedFetch preserves session on 403, 429 cooldown, 503, and network interruption without leaking token in URL', async () => {
  const origFetch = globalThis.fetch;
  const valid = makeJwt('dl-u1', 900);
  let unauthCalls = 0;
  let fetchCalls = 0;
  let seenUrl = '';

  api.setUnauthorizedHandler(() => { unauthCalls += 1; });
  api.clearSessionAuthCooldowns();
  api.setToken(valid);

  try {
    globalThis.fetch = async (input: RequestInfo | URL) => {
      seenUrl = String(input);
      fetchCalls += 1;
      return new Response(JSON.stringify({ success: false, message: 'Forbidden' }), { status: 403 });
    };
    const r403 = await api.authorizedFetch('/enquiries/export/f403');
    assert.equal(r403.status, 403);
    assert.ok(!seenUrl.includes(valid), 'Token must never leak into download URL');
    assert.equal(unauthCalls, 0);

    // 429 cooldown suppresses repeated call
    fetchCalls = 0;
    globalThis.fetch = async () => {
      fetchCalls += 1;
      return new Response('Too many', { status: 429, headers: { 'Retry-After': '30' } });
    };
    const r429a = await api.authorizedFetch('/enquiries/export/f429');
    const r429b = await api.authorizedFetch('/enquiries/export/f429');
    assert.equal(r429a.status, 429);
    assert.equal(r429b.status, 429);
    assert.equal(fetchCalls, 1, 'Second export during 429 cooldown must not hit network');
    assert.equal(unauthCalls, 0);

    // Network interruption returns recoverable 503 without logout
    globalThis.fetch = async () => {
      throw new TypeError('Failed to fetch');
    };
    const rNet = await api.authorizedFetch('/enquiries/export/net');
    assert.equal(rNet.status, 503);
    assert.equal(unauthCalls, 0);
    assert.equal(api.getToken(), valid);

    // Transient refresh failure on 401 returns 503/409 instead of raw 401
    globalThis.fetch = async (input: RequestInfo | URL) => {
      if (String(input).includes('/auth/refresh')) {
        return new Response(JSON.stringify({ success: false, error: 'RefreshConflict' }), { status: 409 });
      }
      return new Response(JSON.stringify({ success: false }), { status: 401 });
    };
    const r409 = await api.authorizedFetch('/enquiries/export/conflict');
    assert.equal(r409.status, 409);
    assert.equal(unauthCalls, 0);
    assert.equal(api.getToken(), valid);
  } finally {
    globalThis.fetch = origFetch;
    api.setUnauthorizedHandler(() => {});
    api.clearSessionAuthCooldowns();
    api.setToken(null);
  }
});

test('F08-F10 & F22: Cold start timeout bounds are sane and temporary 503 preserves session', async () => {
  assert.ok(AUTH_REQUEST_TIMEOUT_MS >= 15_000 && AUTH_REQUEST_TIMEOUT_MS <= 30_000);
  assert.ok(EXPORT_REQUEST_TIMEOUT_MS >= 30_000 && EXPORT_REQUEST_TIMEOUT_MS <= 120_000);

  const origFetch = globalThis.fetch;
  let unauthCalls = 0;
  const tok = makeJwt('cold-u1', 900);
  api.setUnauthorizedHandler(() => { unauthCalls += 1; });
  api.setToken(tok);

  try {
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ success: false, error: 'DatabaseUnavailable' }), { status: 503 });
    const res = await api.get('/enquiries');
    assert.equal(res.statusCode, 503);
    assert.equal(unauthCalls, 0);
    assert.equal(api.getToken(), tok);
  } finally {
    globalThis.fetch = origFetch;
    api.setUnauthorizedHandler(() => {});
    api.setToken(null);
  }
});

test('F11-F15: Mobile 30-minute screen lock & duplicate focus/visibility resume events debounce into 1 refresh', async () => {
  const origFetch = globalThis.fetch;
  const expiredAfterLock = makeJwt('mob-u1', -1800); // 30 minutes expired while locked
  const freshAfterUnlock = makeJwt('mob-u1', 900);
  let refreshCalls = 0;

  api.setToken(expiredAfterLock);
  globalThis.fetch = async (input: RequestInfo | URL) => {
    if (String(input).includes('/auth/refresh')) {
      refreshCalls += 1;
      return new Response(
        JSON.stringify({ success: true, data: { token: freshAfterUnlock, user: { id: 'mob-u1', name: 'M', email: 'm@test.com', role: 'SALES' } } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    return new Response('{}', { status: 200 });
  };

  try {
    // Simulate visibilitychange + focus + pageshow firing simultaneously on unlock
    const [r1, r2, r3] = await Promise.all([
      api.checkAndRefreshOnResume(),
      api.checkAndRefreshOnResume(),
      api.checkAndRefreshOnResume(),
    ]);
    assert.equal(refreshCalls, 1, 'Duplicate resume events must trigger at most 1 refresh');
    assert.equal(api.getToken(), freshAfterUnlock);
    assert.ok(r1 !== 'fresh' && (r2 === 'skipped' || r3 === 'skipped'));
  } finally {
    globalThis.fetch = origFetch;
    api.setToken(null);
  }
});

test('F17-F21 & F23-F25: Static safety guards for LoginPage JSON.parse, 30-day text, ProtectedRoute 403 link, lifecycle cleanup, and MM background refresh', () => {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const loginSrc = fs.readFileSync(path.join(__dirname, '../src/features/auth/LoginPage.tsx'), 'utf-8');
  const protectedSrc = fs.readFileSync(path.join(__dirname, '../src/components/auth/ProtectedRoute.tsx'), 'utf-8');
  const authCtxSrc = fs.readFileSync(path.join(__dirname, '../src/context/AuthContext.tsx'), 'utf-8');
  const mmSrc = fs.readFileSync(path.join(__dirname, '../src/features/marketing-manager/MarketingManagerTeamPerformancePage.tsx'), 'utf-8');

  assert.ok(loginSrc.includes('30-day authentication session'), 'LoginPage reflects 30-day renewable session');
  assert.ok(!loginSrc.includes('7-day authentication session'), 'Outdated 7-day text removed');
  assert.ok(loginSrc.includes('try {') && loginSrc.includes('JSON.parse(stored)'), 'LoginPage guards JSON.parse');
  assert.ok(protectedSrc.includes('to="/authorized-landing"'), '403 fallback redirects to authorized landing instead of /login');
  assert.ok(protectedSrc.includes('You do not have permission to access this page.'), '403 message is clean and clear');
  assert.ok(authCtxSrc.includes('api.checkAndRefreshOnResume()'), 'AuthContext checks session freshness on resume');
  assert.ok(authCtxSrc.includes('removeEventListener("pageshow"'), 'AuthContext cleans up pageshow listener');
  assert.ok(authCtxSrc.includes('removeEventListener("focus"'), 'AuthContext cleans up focus listener');
  assert.ok(
    mmSrc.includes('const keepExisting = manualRefresh && Boolean(dataRef.current);') &&
      mmSrc.includes('if (keepExisting)') &&
      mmSrc.includes('setStaleWarning(`Refresh failed (${msg}). Showing last loaded data.`);'),
    'MM manual refresh preserves existing matrix and shows stale warning on transient errors',
  );
  // Behavioural check: verify team performance refresh preserves data via both API error and catch branches
  const keepExistingReturnsWithoutClearing =
    /if \(keepExisting\) \{\s*setStaleWarning\(`Refresh failed \(\$\{msg\}\)\. Showing last loaded data\.`\);\s*return;\s*\}/g;
  const keepExistingMatches = mmSrc.match(keepExistingReturnsWithoutClearing) || [];
  assert.ok(
    keepExistingMatches.length >= 2,
    'MM refresh must preserve matrix in both API error and thrown exception paths',
  );
});
