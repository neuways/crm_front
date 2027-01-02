/**
 * Phase 1 & Phase 2 — Frontend Persistent Session & Single-Round-Trip Bootstrap Tests
 *
 * Strictly isolated fetch mocks & static source guards. Zero production impact.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { api, AUTH_REQUEST_TIMEOUT_MS } from '../src/services/api.js';
import { authService } from '../src/services/auth.service.js';

const b64 = (obj: object) => Buffer.from(JSON.stringify(obj)).toString('base64url');
const makeJwt = (sub: string, offsetSec: number) =>
  `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, exp: Math.floor(Date.now() / 1000) + offsetSec })}.sig`;

test('PS-F01: bootstrapSession restores expired session via POST /auth/session in 1 call (zero /auth/me 401)', async () => {
  const origFetch = globalThis.fetch;
  const fresh = makeJwt('boot-u1', 900);
  const calls: string[] = [];

  api.clearSessionAuthCooldowns();
  api.setToken(null);

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push(url);
    assert.equal(init?.credentials, 'include', 'Must transmit HttpOnly cookies');
    assert.equal(init?.method, 'POST', 'Bootstrap uses POST for CSRF safety');
    return new Response(
      JSON.stringify({
        success: true,
        data: {
          token: fresh,
          renewed: true,
          user: { id: 'boot-u1', name: 'Emp', email: 'e@neuways.com', role: 'SALES' },
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  try {
    const res = await authService.bootstrapSession();
    assert.equal(res.success, true);
    assert.equal(res.data?.renewed, true);
    assert.equal(api.getToken(), fresh);
    assert.equal(calls.length, 1, 'Single round-trip restore only');
    assert.ok(calls[0].endsWith('/api/v1/auth/session'));
    assert.ok(!calls.some((c) => c.includes('/auth/me')), 'Must not fire /auth/me 401 first');
  } finally {
    globalThis.fetch = origFetch;
    api.setToken(null);
  }
});

test('PS-F02: Concurrent bootstrapSession calls deduplicate to strictly 1 network request', async () => {
  const origFetch = globalThis.fetch;
  const fresh = makeJwt('boot-sf', 900);
  let count = 0;

  api.clearSessionAuthCooldowns();
  api.setToken(null);

  globalThis.fetch = async () => {
    count += 1;
    await new Promise((r) => setTimeout(r, 20));
    return new Response(
      JSON.stringify({
        success: true,
        data: {
          token: fresh,
          renewed: false,
          user: { id: 'boot-sf', name: 'SF', email: 'sf@neuways.com', role: 'ADMIN' },
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  try {
    const [r1, r2, r3] = await Promise.all([
      authService.bootstrapSession(),
      authService.bootstrapSession(),
      authService.bootstrapSession(),
    ]);
    assert.equal(count, 1);
    assert.ok(r1.success && r2.success && r3.success);
  } finally {
    globalThis.fetch = origFetch;
    api.setToken(null);
  }
});

test('PS-F03: Rolling deploy 404 on /auth/session yields unsupported status cleanly without logout', async () => {
  const origFetch = globalThis.fetch;
  let unauthCalls = 0;
  api.setUnauthorizedHandler(() => { unauthCalls += 1; });
  api.clearSessionAuthCooldowns();
  api.setToken(null);

  globalThis.fetch = async () => new Response('Not Found', { status: 404 });

  try {
    const res = await authService.bootstrapSession();
    assert.equal(res.success, false);
    assert.equal(res.statusCode, 404);
    assert.equal(unauthCalls, 0);
  } finally {
    globalThis.fetch = origFetch;
    api.setUnauthorizedHandler(() => {});
  }
});

test('PS-F04: bootstrapSession preserves recoverable state on 408/409/429/500/502/503/504/network errors', async () => {
  const origFetch = globalThis.fetch;
  let unauthCalls = 0;
  api.setUnauthorizedHandler(() => { unauthCalls += 1; });

  try {
    for (const status of [408, 409, 429, 500, 502, 503, 504, 0]) {
      api.clearSessionAuthCooldowns();
      api.setToken(null);
      globalThis.fetch = async () => {
        if (status === 0) throw new TypeError('Failed to fetch');
        return new Response(
          JSON.stringify({ success: false, error: `E_${status}`, message: `Status ${status}` }),
          { status, headers: { 'Content-Type': 'application/json' } },
        );
      };
      const res = await authService.bootstrapSession();
      assert.equal(res.success, false);
      assert.equal(res.statusCode, status);
      assert.equal(unauthCalls, 0, `Status ${status} must never clear session`);
    }
  } finally {
    globalThis.fetch = origFetch;
    api.setUnauthorizedHandler(() => {});
    api.clearSessionAuthCooldowns();
  }
});

test('PS-F05: AUTH_REQUEST_TIMEOUT_MS gives cold-start headroom (30s) and dropped bootstrap retries reuse retryAttemptId', async () => {
  assert.equal(AUTH_REQUEST_TIMEOUT_MS, 30_000);
  const origFetch = globalThis.fetch;
  const ids: string[] = [];
  const fresh = makeJwt('boot-drop', 900);
  let call = 0;

  api.clearSessionAuthCooldowns();
  api.setToken(null);

  globalThis.fetch = async (_input, init) => {
    call += 1;
    const body = JSON.parse(String(init?.body || '{}')) as { retryAttemptId?: string };
    ids.push(body.retryAttemptId || '');
    if (call === 1) throw new TypeError('Failed to fetch');
    return new Response(
      JSON.stringify({
        success: true,
        data: { token: fresh, renewed: true, user: { id: 'boot-drop', name: 'D', email: 'd@neuways.com', role: 'SALES' } },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  try {
    const r1 = await authService.bootstrapSession();
    const r2 = await authService.bootstrapSession();
    assert.equal(r1.success, false);
    assert.equal(r2.success, true);
    assert.ok(ids[0].length >= 16);
    assert.equal(ids[0], ids[1], 'Dropped bootstrap retry must reuse same retryAttemptId');
  } finally {
    globalThis.fetch = origFetch;
    api.setToken(null);
  }
});

test('PS-F06: Static guards — delayed loader, profile identity memoization, rolling fallback, no refresh token in storage', () => {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const authCtx = fs.readFileSync(path.join(__dirname, '../src/context/AuthContext.tsx'), 'utf-8');
  const protectedRoute = fs.readFileSync(path.join(__dirname, '../src/components/auth/ProtectedRoute.tsx'), 'utf-8');
  const appRoutes = fs.readFileSync(path.join(__dirname, '../src/routes/AppRoutes.tsx'), 'utf-8');
  const apiSrc = fs.readFileSync(path.join(__dirname, '../src/services/api.ts'), 'utf-8');

  assert.ok(authCtx.includes('bootstrapSession()'), 'AuthContext uses single-round-trip bootstrap');
  assert.ok(authCtx.includes('useLegacyMeFlow'), 'AuthContext supports rolling-deploy 404 fallback');
  assert.ok(authCtx.includes('isSameProfile'), 'AuthContext avoids unnecessary user object churn on silent renewal');
  assert.ok(protectedRoute.includes('SessionVerificationSplash'), 'ProtectedRoute uses delayed splash loader');
  assert.ok(appRoutes.includes('SessionVerificationSplash'), 'AppRoutes reuses delayed splash loader');
  assert.ok(protectedRoute.includes('SPINNER_DELAY_MS'), 'Fast session checks avoid spinner flash');
  assert.ok(!apiSrc.includes('localStorage.setItem("nueways_refresh"'), 'Refresh token never stored in localStorage');
  assert.ok(!apiSrc.includes('sessionStorage.setItem("nueways_refresh"'), 'Refresh token never stored in sessionStorage');
  assert.ok(!apiSrc.includes('indexedDB'), 'Refresh token never stored in IndexedDB');
});
