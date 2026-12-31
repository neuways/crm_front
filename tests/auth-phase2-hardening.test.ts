/**
 * Phase 2 Hardening QA Suite — Frontend Session Resilience, Diagnostics,
 * Cross-Tab Identity, Pre-Refresh Outcome Handling, Dropped-Response RetryAttemptId,
 * Hidden-Tab Polling Optimization & All 5 CRM Roles
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { api } from '../src/services/api.js';
import { authService } from '../src/services/auth.service.js';
import { UserRole } from '../src/types/auth.types.js';

const b64 = (obj: object) => Buffer.from(JSON.stringify(obj)).toString('base64url');
const makeJwt = (sub: string, offsetSec: number) =>
  `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, exp: Math.floor(Date.now() / 1000) + offsetSec })}.sig`;

const ALL_ROLES: UserRole[] = [
  'ADMIN',
  'MANAGER',
  'TEAM_LEADER',
  'SALES',
  'MARKETING_MANAGER',
];

test('P2-F01: ensureFreshTokenIfExpiring propagates unauthorized outcome with ZERO duplicate /auth/refresh calls', async () => {
  const origFetch = globalThis.fetch;
  let refreshCalls = 0;
  let apiCalls = 0;
  let unauthCalls = 0;

  api.setUnauthorizedHandler(() => {
    unauthCalls += 1;
  });
  api.clearSessionAuthCooldowns();
  api.setToken(makeJwt('u-pre-unauth', -10));

  globalThis.fetch = async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/auth/refresh')) {
      refreshCalls += 1;
      return new Response(
        JSON.stringify({ success: false, error: 'RefreshRevoked', message: 'Revoked' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      );
    }
    apiCalls += 1;
    return new Response(JSON.stringify({ success: false }), { status: 401 });
  };

  try {
    const res = await api.get('/enquiries/dashboard');
    assert.equal(res.statusCode, 401);
    assert.equal(refreshCalls, 1, 'Must call /auth/refresh strictly once, not twice');
    assert.equal(apiCalls, 0, 'Must not send expired request after proactive refresh rejected session');
    assert.equal(unauthCalls, 1);
  } finally {
    globalThis.fetch = origFetch;
    api.setUnauthorizedHandler(() => {});
    api.setToken(null);
  }
});

test('P2-F02: Pre-refresh transient errors (408, 409, 429, 500, 502, 503, 504, network 0) preserve session with zero logout', async () => {
  const origFetch = globalThis.fetch;
  let unauthCalls = 0;
  api.setUnauthorizedHandler(() => {
    unauthCalls += 1;
  });

  try {
    for (const status of [408, 409, 429, 500, 502, 503, 504, 0]) {
      api.clearSessionAuthCooldowns();
      const expiredTok = makeJwt(`u-tr-${status}`, -5);
      api.setToken(expiredTok);
      let refreshCalls = 0;
      globalThis.fetch = async (input: RequestInfo | URL) => {
        if (String(input).includes('/auth/refresh')) {
          refreshCalls += 1;
          if (status === 0) throw new TypeError('Failed to fetch');
          return new Response(
            JSON.stringify({ success: false, error: `ERR_${status}`, message: `Status ${status}` }),
            { status, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      };
      const res = await api.get(`/leads?s=${status}`);
      assert.equal(res.success, false);
      assert.equal(refreshCalls, 1, `Status ${status}: must not double-refresh`);
      assert.equal(unauthCalls, 0, `Status ${status}: must NEVER trigger logout`);
      assert.equal(api.getToken(), expiredTok, `Status ${status}: token preserved for retry`);
    }
  } finally {
    globalThis.fetch = origFetch;
    api.setUnauthorizedHandler(() => {});
    api.clearSessionAuthCooldowns();
    api.setToken(null);
  }
});

test('P2-F03: Dropped refresh response reuses identical retryAttemptId until 200/401 clears it', async () => {
  const origFetch = globalThis.fetch;
  const seenAttemptIds: string[] = [];
  const freshTok = makeJwt('u-retry-id', 900);
  let callNum = 0;

  api.clearSessionAuthCooldowns();
  api.setToken(makeJwt('u-retry-id', -30));

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).includes('/auth/refresh')) {
      callNum += 1;
      const body = JSON.parse(String(init?.body || '{}')) as { retryAttemptId?: string };
      seenAttemptIds.push(body.retryAttemptId || '');
      if (callNum === 1) {
        throw new TypeError('Failed to fetch');
      }
      return new Response(
        JSON.stringify({
          success: true,
          data: { token: freshTok, user: { id: 'u-retry-id', name: 'R', email: 'r@test.com', role: 'SALES' } },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    return new Response('{}', { status: 200 });
  };

  try {
    const r1 = await api.refreshSessionSingleFlight();
    assert.equal(r1.status, 'transient_error');
    const r2 = await api.refreshSessionSingleFlight();
    assert.equal(r2.status, 'refreshed');
    assert.ok(seenAttemptIds[0].length >= 16);
    assert.equal(seenAttemptIds[0], seenAttemptIds[1], 'Retry after network drop MUST reuse same retryAttemptId');

    // After success, next refresh MUST generate a brand-new attemptId
    const r3 = await api.refreshSessionSingleFlight(freshTok);
    assert.equal(r3.status, 'refreshed');
    assert.notEqual(seenAttemptIds[2], seenAttemptIds[0], 'Successful refresh must clear old retryAttemptId');
  } finally {
    globalThis.fetch = origFetch;
    api.setToken(null);
  }
});

test('P2-F04: AuthService.refresh cross-tab profile fallback returning 401 yields 503 SessionVerificationIncomplete (no false logout)', async () => {
  const origFetch = globalThis.fetch;
  const freshNoUser = makeJwt('u-fallback', 900);
  api.clearSessionAuthCooldowns();
  api.setToken(makeJwt('u-fallback', -10));

  globalThis.fetch = async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/auth/refresh')) {
      // Simulate refresh returning token without user profile
      return new Response(JSON.stringify({ success: true, data: { token: freshNoUser } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('/auth/me')) {
      return new Response(JSON.stringify({ success: false, message: 'Temporary mismatch' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response('{}', { status: 200 });
  };

  try {
    const res = await authService.refresh();
    assert.equal(res.success, false);
    assert.equal(res.statusCode, 503, 'Must NOT treat immediate post-refresh /auth/me 401 as terminal logout');
    assert.equal(res.error, 'SessionVerificationIncomplete');
  } finally {
    globalThis.fetch = origFetch;
    api.setToken(null);
  }
});

test('P2-F05: All 5 CRM roles sustain 8-hour simulated workday (32 refreshes) with zero false logout', async () => {
  const origFetch = globalThis.fetch;
  let unauthCalls = 0;
  api.setUnauthorizedHandler(() => {
    unauthCalls += 1;
  });

  try {
    for (const role of ALL_ROLES) {
      const uid = `role-${role.toLowerCase()}`;
      let seq = 0;
      api.clearSessionAuthCooldowns();
      api.broadcastLogin(makeJwt(uid, -1), {
        id: uid,
        name: `${role} Emp`,
        email: `${role.toLowerCase()}@test.local`,
        role,
      });

      globalThis.fetch = async (input: RequestInfo | URL) => {
        if (String(input).includes('/auth/refresh')) {
          seq += 1;
          return new Response(
            JSON.stringify({
              success: true,
              data: {
                token: makeJwt(uid, 900),
                user: { id: uid, name: `${role} Emp`, email: `${role.toLowerCase()}@test.local`, role },
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(JSON.stringify({ success: true, data: { role } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      };

      for (let i = 0; i < 32; i++) {
        api.setToken(makeJwt(uid, -5));
        const res = await api.get(`/check-role/${role}/${i}`);
        assert.equal(res.success, true, `${role} refresh cycle ${i + 1}`);
      }
      assert.equal(seq, 32, `${role} completed all 32 15-minute refresh cycles`);
      assert.equal(unauthCalls, 0, `${role} experienced 0 false logouts`);
    }
  } finally {
    globalThis.fetch = origFetch;
    api.setUnauthorizedHandler(() => {});
    api.setToken(null);
  }
});

test('P2-F06: Hidden-tab notification polling, NetworkRecoveryBanner 504/408, and cross-tab LOGOUT userId guard', () => {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const bellSrc = fs.readFileSync(
    path.join(__dirname, '../src/components/layout/NotificationBellDropdown.tsx'),
    'utf-8',
  );
  const bannerSrc = fs.readFileSync(
    path.join(__dirname, '../src/components/layout/NetworkRecoveryBanner.tsx'),
    'utf-8',
  );
  const apiSrc = fs.readFileSync(path.join(__dirname, '../src/services/api.ts'), 'utf-8');

  assert.ok(bellSrc.includes("document.visibilityState === 'visible'"), 'Notification poll pauses in hidden tabs');
  assert.ok(bellSrc.includes("addEventListener('visibilitychange', handleVisibilityChange)"), 'Resumes on tab visible');
  assert.ok(bellSrc.includes("removeEventListener('visibilitychange', handleVisibilityChange)"), 'Cleans up listener');
  assert.ok(bannerSrc.includes('code === 504') && bannerSrc.includes('code === 408'), 'Banner handles 504 and 408');
  assert.ok(apiSrc.includes('msg.userId !== this.inMemoryUser.id'), 'Cross-tab LOGOUT validates userId identity');
  assert.ok(apiSrc.includes('cross_tab_logout'), 'Cross-tab logout logs sanitized diagnostic');
});
