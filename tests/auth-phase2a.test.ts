/**
 * Phase 2A — Frontend AUTH-02, AUTH-03 & AUTH-06 Regression Tests
 *
 * Covers late 401 replay without duplicate refresh, 10 concurrent 401s -> 1 refresh,
 * 409 RefreshConflict handling, session-aware unauthorized handler, and AUTH-03 guards.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { api } from '../src/services/api.js';

const b64 = (obj: object) => Buffer.from(JSON.stringify(obj)).toString('base64url');
const makeJwt = (sub: string, offsetSec: number) =>
  `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, exp: Math.floor(Date.now() / 1000) + offsetSec })}.sig`;

test('F01 & F03: Ten simultaneous 401 responses in one tab trigger ONLY ONE refresh and resume with latest token', async () => {
  const origFetch = globalThis.fetch;
  const expired = makeJwt('u1', -30);
  const fresh = makeJwt('u1', 900);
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
        JSON.stringify({ success: true, data: { token: fresh, user: { id: 'u1', name: 'A', email: 'a@test.com', role: 'SALES' } } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (auth === `Bearer ${fresh}`) {
      return new Response(JSON.stringify({ success: true, data: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({ success: false, message: 'Expired' }), { status: 401, headers: { 'Content-Type': 'application/json' } });
  };

  try {
    const results = await Promise.all(Array.from({ length: 10 }, (_, i) => api.get(`/leads?p=${i}`)));
    assert.equal(refreshCalls, 1, 'Must trigger strictly 1 refresh for 10 simultaneous 401s');
    assert.equal(unauthCalls, 0);
    assert.ok(results.every((r) => r.success === true));
    assert.equal(api.getToken(), fresh);
  } finally {
    globalThis.fetch = origFetch;
    api.setUnauthorizedHandler(() => {});
    api.setToken(null);
  }
});

test('F02: Same-tab delayed 401 after successful refresh replays with fresh token and triggers ZERO extra refresh', async () => {
  const origFetch = globalThis.fetch;
  // Use a token outside the 60s pre-emptive refresh window so /slow actually goes in-flight
  // with the old token and returns a delayed 401 after /fast already refreshed.
  const oldToken = makeJwt('u2', 180);
  const fresh = makeJwt('u2', 900);
  let refreshCalls = 0;
  let releaseDelayed!: () => void;
  const delayedGate = new Promise<void>((r) => { releaseDelayed = r; });

  api.setUnauthorizedHandler(() => { assert.fail('Must never log out on late 401'); });
  api.clearSessionAuthCooldowns();
  api.setToken(oldToken);

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = String(input);
    const auth = (init?.headers as Record<string, string>)?.Authorization || '';
    if (url.includes('/auth/refresh')) {
      refreshCalls += 1;
      return new Response(
        JSON.stringify({ success: true, data: { token: fresh, user: { id: 'u2', name: 'B', email: 'b@test.com', role: 'MANAGER' } } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.includes('/slow') && auth === `Bearer ${oldToken}`) {
      await delayedGate;
      return new Response(JSON.stringify({ success: false }), { status: 401, headers: { 'Content-Type': 'application/json' } });
    }
    if (auth === `Bearer ${fresh}`) {
      return new Response(JSON.stringify({ success: true, data: { ok: true } }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({ success: false }), { status: 401, headers: { 'Content-Type': 'application/json' } });
  };

  try {
    const slowReq = api.get('/slow');
    const fastReq = api.get('/fast');
    const fastRes = await fastReq;
    assert.equal(fastRes.success, true);
    assert.equal(refreshCalls, 1);

    // Release delayed 401 carrying old expired token AFTER refresh already finished in same tab
    releaseDelayed();
    const slowRes = await slowReq;
    assert.equal(slowRes.success, true);
    assert.equal(refreshCalls, 1, 'Delayed 401 in same tab must NOT trigger a 2nd refresh');
  } finally {
    globalThis.fetch = origFetch;
    api.setUnauthorizedHandler(() => {});
    api.setToken(null);
  }
});

test('F05, F06, F08, F09, F10 & 409 RefreshConflict: Non-auth and recoverable failures NEVER fire logout', async () => {
  const origFetch = globalThis.fetch;
  let unauthCalls = 0;
  api.setUnauthorizedHandler(() => { unauthCalls += 1; });
  api.clearSessionAuthCooldowns();
  api.setToken(makeJwt('u3', 900));

  try {
    for (const status of [403, 404, 503]) {
      globalThis.fetch = async () =>
        new Response(JSON.stringify({ success: false, message: `err ${status}` }), {
          status,
          headers: { 'Content-Type': 'application/json' },
        });
      const res = await api.get(`/check-${status}`);
      assert.equal(res.statusCode, status);
      assert.equal(unauthCalls, 0, `HTTP ${status} must not log out`);
    }

    // 409 RefreshConflict on /auth/refresh must be transient_error (never unauthorized!)
    // Also confirm it actually calls /auth/refresh instead of inheriting a prior test's refresh timestamp.
    const activeU3 = makeJwt('u3', 900);
    let refreshConflictCalls = 0;
    api.setToken(activeU3);
    globalThis.fetch = async (input: RequestInfo | URL) => {
      if (String(input).includes('/auth/refresh')) refreshConflictCalls += 1;
      return new Response(JSON.stringify({ success: false, error: 'RefreshConflict', message: 'Busy' }), {
        status: 409,
        headers: { 'Content-Type': 'application/json' },
      });
    };
    const rf = await api.refreshSessionSingleFlight(activeU3);
    assert.equal(refreshConflictCalls, 1, '409 test must execute POST /auth/refresh without bypassing via stale state');
    assert.equal(rf.status, 'transient_error');
    if (rf.status === 'transient_error') assert.equal(rf.statusCode, 409);
    assert.equal(unauthCalls, 0);
    assert.equal(api.getToken(), activeU3, 'Active session token must remain intact on 409 RefreshConflict');

    // AbortError must not log out
    globalThis.fetch = async () => {
      throw new DOMException('Aborted', 'AbortError');
    };
    const ab = await api.get('/abort-test');
    assert.equal(ab.success, false);
    assert.equal(unauthCalls, 0);
  } finally {
    globalThis.fetch = origFetch;
    api.setUnauthorizedHandler(() => {});
    api.setToken(null);
  }
});

test('F12 & F13: Account switch / logout mid-flight prevents old 401 from wiping new user session', async () => {
  const origFetch = globalThis.fetch;
  const tokenA = makeJwt('userA', 180);
  const tokenB = makeJwt('userB', 900);
  let unauthCalls = 0;
  let releaseA!: () => void;
  const gateA = new Promise<void>((r) => { releaseA = r; });

  api.setUnauthorizedHandler(() => { unauthCalls += 1; });
  api.setToken(tokenA);

  globalThis.fetch = async (input: RequestInfo | URL): Promise<Response> => {
    const url = String(input);
    if (url.includes('/old-a')) {
      await gateA;
      return new Response(JSON.stringify({ success: false }), { status: 401, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({ success: false }), { status: 401, headers: { 'Content-Type': 'application/json' } });
  };

  try {
    const oldReq = api.get('/old-a');
    api.broadcastLogin(tokenB, { id: 'userB', name: 'B', email: 'b@test.com', role: 'ADMIN' });
    releaseA();
    await oldReq;
    assert.equal(unauthCalls, 0, 'User A delayed 401 must NEVER log out User B');
    assert.equal(api.getToken(), tokenB);
  } finally {
    globalThis.fetch = origFetch;
    api.setUnauthorizedHandler(() => {});
    api.setToken(null);
  }
});

test('Account Switch 1: User A request -> logout -> User B login -> delayed 401 never logs out User B', async () => {
  const origFetch = globalThis.fetch;
  const tokenA = makeJwt('userA', 180);
  const tokenB = makeJwt('userB', 900);
  let unauthCalls = 0;
  let releaseA!: () => void;
  const gateA = new Promise<void>((r) => { releaseA = r; });

  api.setUnauthorizedHandler(() => { unauthCalls += 1; });
  api.setToken(tokenA);

  globalThis.fetch = async (): Promise<Response> => {
    await gateA;
    return new Response(JSON.stringify({ success: false }), { status: 401, headers: { 'Content-Type': 'application/json' } });
  };

  try {
    const reqA = api.get('/a-data');
    await Promise.resolve();
    api.broadcastLogout();
    api.broadcastLogin(tokenB, { id: 'userB', name: 'B', email: 'b@test.com', role: 'ADMIN' });
    releaseA();
    const res = await reqA;
    assert.equal(res.success, false);
    assert.equal(unauthCalls, 0);
    assert.equal(api.getToken(), tokenB);
  } finally {
    globalThis.fetch = origFetch;
    api.setUnauthorizedHandler(() => {});
    api.setToken(null);
  }
});

test('Account Switch 2: User A refresh -> explicit logout -> old refresh succeeds without restoring session', async () => {
  const origFetch = globalThis.fetch;
  const tokenA = makeJwt('userA', 180);
  const freshA = makeJwt('userA', 900);
  let refreshedHandlerCalls = 0;
  let releaseRefresh!: () => void;
  const refreshGate = new Promise<void>((r) => { releaseRefresh = r; });

  api.setSessionRefreshedHandler(() => { refreshedHandlerCalls += 1; });
  api.setToken(tokenA);

  globalThis.fetch = async (): Promise<Response> => {
    await refreshGate;
    return new Response(
      JSON.stringify({ success: true, data: { token: freshA, user: { id: 'userA', name: 'A', email: 'a@test.com', role: 'SALES' } } }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  try {
    const refreshReq = api.refreshSessionSingleFlight(tokenA);
    await new Promise((r) => setTimeout(r, 35));
    api.broadcastLogout();
    releaseRefresh();
    const outcome = await refreshReq;
    assert.notEqual(outcome.status, 'refreshed');
    assert.equal(api.getToken(), null, 'Old refresh must NOT restore a logged-out session');
    assert.equal(refreshedHandlerCalls, 0);
  } finally {
    globalThis.fetch = origFetch;
    api.setSessionRefreshedHandler(() => {});
    api.setToken(null);
  }
});

test('Account Switch 3: User A refresh -> User B login -> old refresh fails 401 without logging out User B', async () => {
  const origFetch = globalThis.fetch;
  const tokenA = makeJwt('userA', 180);
  const tokenB = makeJwt('userB', 900);
  let unauthCalls = 0;
  let releaseRefresh!: () => void;
  const refreshGate = new Promise<void>((r) => { releaseRefresh = r; });

  api.setUnauthorizedHandler(() => { unauthCalls += 1; });
  api.setToken(tokenA);

  globalThis.fetch = async (): Promise<Response> => {
    await refreshGate;
    return new Response(JSON.stringify({ success: false, message: 'Revoked' }), { status: 401, headers: { 'Content-Type': 'application/json' } });
  };

  try {
    const refreshReq = api.refreshSessionSingleFlight(tokenA);
    await new Promise((r) => setTimeout(r, 35));
    api.broadcastLogin(tokenB, { id: 'userB', name: 'B', email: 'b@test.com', role: 'MANAGER' });
    releaseRefresh();
    const outcome = await refreshReq;
    assert.notEqual(outcome.status, 'unauthorized');
    assert.equal(unauthCalls, 0);
    assert.equal(api.getToken(), tokenB);
  } finally {
    globalThis.fetch = origFetch;
    api.setUnauthorizedHandler(() => {});
    api.setToken(null);
  }
});

test('Account Switch 4: User A delayed 200 response after User B login does NOT leak User A data', async () => {
  const origFetch = globalThis.fetch;
  const tokenA = makeJwt('userA', 180);
  const tokenB = makeJwt('userB', 900);
  let releaseA!: () => void;
  const gateA = new Promise<void>((r) => { releaseA = r; });
  const seenAuthHeaders: string[] = [];

  api.setToken(tokenA);
  globalThis.fetch = async (_input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    seenAuthHeaders.push((init?.headers as Record<string, string>)?.Authorization || '');
    await gateA;
    return new Response(JSON.stringify({ success: true, data: { secretOwner: 'userA' } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    const reqA = api.get<{ secretOwner: string }>('/profile-a');
    await Promise.resolve();
    api.broadcastLogin(tokenB, { id: 'userB', name: 'B', email: 'b@test.com', role: 'ADMIN' });
    releaseA();
    const res = await reqA;
    assert.equal(res.success, false, 'Stale User A 200 must be rejected after switch to User B');
    assert.equal(res.error, 'SessionChanged');
    assert.equal(res.data, undefined);
    assert.ok(seenAuthHeaders.every((h) => h !== `Bearer ${tokenB}`), 'User A request must never send User B token');
    assert.equal(api.getToken(), tokenB);
  } finally {
    globalThis.fetch = origFetch;
    api.setToken(null);
  }
});

test('Account Switch 5: Same user logout and re-login -> delayed old 401 does NOT log out new session', async () => {
  const origFetch = globalThis.fetch;
  const token1 = makeJwt('sameUser', 180);
  const token2 = makeJwt('sameUser', 900);
  let unauthCalls = 0;
  let releaseOld!: () => void;
  const oldGate = new Promise<void>((r) => { releaseOld = r; });

  api.setUnauthorizedHandler(() => { unauthCalls += 1; });
  api.setToken(token1);

  globalThis.fetch = async (): Promise<Response> => {
    await oldGate;
    return new Response(JSON.stringify({ success: false }), { status: 401, headers: { 'Content-Type': 'application/json' } });
  };

  try {
    const oldReq = api.get('/old-session');
    await Promise.resolve();
    api.broadcastLogout();
    api.broadcastLogin(token2, { id: 'sameUser', name: 'Same', email: 'same@test.com', role: 'SALES' });
    releaseOld();
    await oldReq;
    assert.equal(unauthCalls, 0);
    assert.equal(api.getToken(), token2);
  } finally {
    globalThis.fetch = origFetch;
    api.setUnauthorizedHandler(() => {});
    api.setToken(null);
  }
});

test('Account Switch 6: Same-session token rotation replays delayed 401 once with new token and zero extra refresh', async () => {
  const origFetch = globalThis.fetch;
  const oldToken = makeJwt('rotUser', 180);
  const rotatedToken = makeJwt('rotUser', 900);
  let refreshCalls = 0;
  let unauthCalls = 0;
  let releaseSlow!: () => void;
  const slowGate = new Promise<void>((r) => { releaseSlow = r; });

  api.setUnauthorizedHandler(() => { unauthCalls += 1; });
  api.setToken(oldToken);

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = String(input);
    const auth = (init?.headers as Record<string, string>)?.Authorization || '';
    if (url.includes('/auth/refresh')) {
      refreshCalls += 1;
      return new Response(
        JSON.stringify({ success: true, data: { token: rotatedToken, user: { id: 'rotUser', name: 'R', email: 'r@test.com', role: 'SALES' } } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.includes('/rot-slow') && auth === `Bearer ${oldToken}`) {
      await slowGate;
      return new Response(JSON.stringify({ success: false }), { status: 401, headers: { 'Content-Type': 'application/json' } });
    }
    if (auth === `Bearer ${rotatedToken}`) {
      return new Response(JSON.stringify({ success: true, data: { ok: true } }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({ success: false }), { status: 401, headers: { 'Content-Type': 'application/json' } });
  };

  try {
    const slow = api.get('/rot-slow');
    const trigger = await api.get('/rot-fast');
    assert.equal(trigger.success, true);
    assert.equal(refreshCalls, 1);

    releaseSlow();
    const slowRes = await slow;
    assert.equal(slowRes.success, true);
    assert.equal(refreshCalls, 1);
    assert.equal(unauthCalls, 0);
  } finally {
    globalThis.fetch = origFetch;
    api.setUnauthorizedHandler(() => {});
    api.setToken(null);
  }
});

test('Account Switch 7: Multiple stale background 401 requests after account switch cause zero logouts and zero stale refreshes', async () => {
  const origFetch = globalThis.fetch;
  const tokenA = makeJwt('userA', 180);
  const tokenB = makeJwt('userB', 900);
  let unauthCalls = 0;
  let refreshCalls = 0;
  let releaseAll!: () => void;
  const gate = new Promise<void>((r) => { releaseAll = r; });

  api.setUnauthorizedHandler(() => { unauthCalls += 1; });
  api.setToken(tokenA);

  globalThis.fetch = async (input: RequestInfo | URL): Promise<Response> => {
    if (String(input).includes('/auth/refresh')) {
      refreshCalls += 1;
      return new Response(JSON.stringify({ success: false }), { status: 401, headers: { 'Content-Type': 'application/json' } });
    }
    await gate;
    return new Response(JSON.stringify({ success: false }), { status: 401, headers: { 'Content-Type': 'application/json' } });
  };

  try {
    const pending = Array.from({ length: 5 }, (_, i) => api.get(`/bg-a-${i}`));
    await Promise.resolve();
    api.broadcastLogin(tokenB, { id: 'userB', name: 'B', email: 'b@test.com', role: 'ADMIN' });
    releaseAll();
    const results = await Promise.all(pending);
    assert.ok(results.every((r) => !r.success));
    assert.equal(refreshCalls, 0, 'Stale background 401s must not trigger refresh after account switch');
    assert.equal(unauthCalls, 0);
    assert.equal(api.getToken(), tokenB);
  } finally {
    globalThis.fetch = origFetch;
    api.setUnauthorizedHandler(() => {});
    api.setToken(null);
  }
});

test('AUTH-03 static guard: AuthContext preserves session on non-401 /auth/me errors and checks epoch in unauthorized handler', () => {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const src = fs.readFileSync(path.join(__dirname, '../src/context/AuthContext.tsx'), 'utf-8');
  assert.ok(src.includes('res.statusCode === 403'), 'AuthContext explicitly guards 403 on /auth/me');
  assert.ok(src.includes('res.statusCode === 404'), 'AuthContext explicitly guards 404 on /auth/me');
  assert.ok(src.includes('ctx.authEpoch !== api.getAuthEpoch()'), 'Unauthorized handler verifies authEpoch');
  assert.ok(src.includes('hadSession'), 'Logout is idempotent');
});
