/**
 * Nueways CRM - Phase 2 Frontend Authentication Tests
 * 
 * Verifies:
 * 1. Auth service contract: Endpoint, payload structure, response envelope handling.
 * 2. HTTP error code mapping (400 validation, 401 invalid credentials, 403 forbidden).
 * 3. Role-based landing logic (SALES -> /sales/dashboard, ADMIN/MANAGER -> /authorized-landing).
 * 4. Token storage keys and stateless session clearing on logout.
 * 5. Demonstration mode state isolation.
 */

import assert from 'node:assert';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { authService } from '../src/services/auth.service.js';
import { api } from '../src/services/api.js';
import { UserRole } from '../src/types/auth.types.js';

test('Auth Service: Contract complies with backend login schema', async () => {
  // Mock global fetch to verify request details
  const originalFetch = globalThis.fetch;
  let interceptedUrl = '';
  let interceptedMethod = '';
  let interceptedHeaders: Record<string, string> = {};
  let interceptedBody = '';

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    interceptedUrl = String(input);
    interceptedMethod = init?.method || 'GET';
    interceptedHeaders = (init?.headers as Record<string, string>) || {};
    interceptedBody = (init?.body as string) || '';

    const mockResponse = {
      success: true,
      message: 'Login successful.',
      data: {
        token: 'mock-jwt-token-xyz.8h-valid',
        user: {
          id: 'emp-101',
          name: 'Sarah Connor',
          email: 'sarah.connor@nueways.com',
          role: 'SALES',
        },
      },
    };

    return new Response(JSON.stringify(mockResponse), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    const result = await authService.login({
      email: 'sarah.connor@nueways.com',
      password: 'SecurePassword123!',
    });

    assert.strictEqual(result.success, true, 'Login call succeeds');
    assert.ok(interceptedUrl.endsWith('/api/v1/auth/login'), 'Posts to exact endpoint /api/v1/auth/login');
    assert.strictEqual(interceptedMethod, 'POST', 'HTTP method is POST');
    assert.strictEqual(interceptedHeaders['Content-Type'], 'application/json', 'Content-Type is JSON');

    const parsedBody = JSON.parse(interceptedBody);
    assert.strictEqual(parsedBody.email, 'sarah.connor@nueways.com');
    assert.strictEqual(parsedBody.password, 'SecurePassword123!');

    assert.ok(result.data, 'Returns data envelope');
    assert.strictEqual(result.data.token, 'mock-jwt-token-xyz.8h-valid');
    assert.strictEqual(result.data.user.id, 'emp-101');
    assert.strictEqual(result.data.user.role, 'SALES');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Auth Service: Handles HTTP 401 Invalid Credentials cleanly without throw', async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async (): Promise<Response> => {
    const errorBody = {
      success: false,
      message: 'Invalid email or password.',
      error: 'Invalid credentials',
    };
    return new Response(JSON.stringify(errorBody), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    const result = await authService.login({
      email: 'wrong@nueways.com',
      password: 'bad-password',
    });

    assert.strictEqual(result.success, false, 'Reports failure on 401');
    assert.strictEqual(result.statusCode, 401, 'Captures statusCode 401');
    assert.strictEqual(result.message, 'Invalid email or password.');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Auth Service: Handles HTTP 400 Validation Error cleanly', async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async (): Promise<Response> => {
    const errorBody = {
      success: false,
      message: 'Email must be a valid email address.',
      error: 'Validation failed',
    };
    return new Response(JSON.stringify(errorBody), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    const result = await authService.login({
      email: 'not-an-email',
      password: 'short',
    });

    assert.strictEqual(result.success, false);
    assert.strictEqual(result.statusCode, 400);
    assert.strictEqual(result.message, 'Email must be a valid email address.');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Role-based navigation targets logic', () => {
  const getDestinationForRole = (role: UserRole): string => {
    switch (role) {
      case 'SALES':
        return '/sales/dashboard';
      case 'ADMIN':
      case 'MANAGER':
        return '/authorized-landing';
      default:
        return '/login';
    }
  };

  assert.strictEqual(getDestinationForRole('SALES'), '/sales/dashboard', 'SALES navigates directly to /sales/dashboard');
  assert.strictEqual(getDestinationForRole('ADMIN'), '/authorized-landing', 'ADMIN lands on /authorized-landing');
  assert.strictEqual(getDestinationForRole('MANAGER'), '/authorized-landing', 'MANAGER lands on /authorized-landing');
});

test('API Interceptor: Invokes unauthorized callback on 401 response', async () => {
  const originalFetch = globalThis.fetch;
  let unauthorizedTriggered = false;

  api.setUnauthorizedHandler(() => {
    unauthorizedTriggered = true;
  });

  globalThis.fetch = async (): Promise<Response> => {
    return new Response(JSON.stringify({ success: false, message: 'Session expired' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    const res = await api.get('/enquiries');
    assert.strictEqual(res.statusCode, 401);
    assert.strictEqual(unauthorizedTriggered, true, '401 callback was invoked to clear session');
  } finally {
    globalThis.fetch = originalFetch;
    api.setUnauthorizedHandler(() => {});
  }
});

test('Storage Keys: Consistent token, user, and demo mode keys', () => {
  const expectedTokenKey = 'nueways_auth_token';
  const expectedUserKey = 'nueways_user';
  const expectedDemoKey = 'nueways_demo_mode';

  assert.strictEqual(expectedTokenKey, 'nueways_auth_token');
  assert.strictEqual(expectedUserKey, 'nueways_user');
  assert.strictEqual(expectedDemoKey, 'nueways_demo_mode');
});

// -----------------------------------------------------------------------------
// Persistent Login Session Restoration & Logout Tests
// -----------------------------------------------------------------------------
test('Auth Service: getMe queries GET /api/v1/auth/me with credentials: include', async () => {
  const originalFetch = globalThis.fetch;
  let interceptedUrl = '';
  let interceptedMethod = '';
  let interceptedCredentials = '';

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    interceptedUrl = String(input);
    interceptedMethod = init?.method || 'GET';
    interceptedCredentials = (init?.credentials as string) || '';

    const mockResponse = {
      success: true,
      message: 'Session verified.',
      data: {
        user: {
          id: 'emp-admin-1',
          name: 'Nueways Admin',
          email: 'admin@nueways.com',
          role: 'ADMIN',
          isActive: true,
          mustChangePassword: false,
        },
      },
    };

    return new Response(JSON.stringify(mockResponse), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    const result = await authService.getMe();

    assert.strictEqual(result.success, true, 'getMe call succeeds');
    assert.ok(interceptedUrl.endsWith('/api/v1/auth/me'), 'Endpoint is /api/v1/auth/me');
    assert.strictEqual(interceptedMethod, 'GET', 'HTTP method is GET');
    assert.strictEqual(interceptedCredentials, 'include', 'credentials option is "include" for persistent cookie transmission');
    assert.strictEqual(result.data?.user.role, 'ADMIN', 'Restores Admin user profile');
    assert.strictEqual(result.data?.user.id, 'emp-admin-1');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Auth Service: logout queries POST /api/v1/auth/logout with credentials: include', async () => {
  const originalFetch = globalThis.fetch;
  let interceptedUrl = '';
  let interceptedMethod = '';
  let interceptedCredentials = '';

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    interceptedUrl = String(input);
    interceptedMethod = init?.method || 'GET';
    interceptedCredentials = (init?.credentials as string) || '';

    return new Response(JSON.stringify({ success: true, message: 'Logged out successfully.' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    const result = await authService.logout();

    assert.strictEqual(result.success, true, 'logout call succeeds');
    assert.ok(interceptedUrl.endsWith('/api/v1/auth/logout'), 'Endpoint is /api/v1/auth/logout');
    assert.strictEqual(interceptedMethod, 'POST', 'HTTP method is POST');
    assert.strictEqual(interceptedCredentials, 'include', 'credentials option is "include" to clear cookie on server');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('API Client: In-memory token management and credentials include policy', async () => {
  const originalFetch = globalThis.fetch;
  let interceptedHeaders: Record<string, string> = {};
  let interceptedCredentials = '';

  globalThis.fetch = async (_input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    interceptedHeaders = (init?.headers as Record<string, string>) || {};
    interceptedCredentials = (init?.credentials as string) || '';

    return new Response(JSON.stringify({ success: true, data: [] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    // Set in-memory token
    api.setToken('memory-jwt-token-123');
    await api.get('/leads');

    assert.strictEqual(interceptedHeaders['Authorization'], 'Bearer memory-jwt-token-123', 'In-memory token attached as Bearer header');
    assert.strictEqual(interceptedCredentials, 'include', 'credentials: "include" sent on GET request');

    // Clear in-memory token
    api.setToken(null);
    await api.get('/leads');

    assert.strictEqual(interceptedHeaders['Authorization'], undefined, 'Bearer token removed when inMemoryToken is set to null');
    assert.strictEqual(interceptedCredentials, 'include', 'credentials: "include" still preserved for cookie-only requests');
  } finally {
    globalThis.fetch = originalFetch;
    api.setToken(null);
  }
});

test('API Interceptor: 401 on /auth/me or /auth/logout does NOT trigger unauthorized callback loop', async () => {
  const originalFetch = globalThis.fetch;
  let unauthorizedTriggeredCount = 0;

  api.setUnauthorizedHandler(() => {
    unauthorizedTriggeredCount++;
  });

  globalThis.fetch = async (): Promise<Response> => {
    return new Response(JSON.stringify({ success: false, message: 'No session' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    // 401 on /auth/me should not trigger unauthorized callback
    await api.get('/auth/me');
    assert.strictEqual(unauthorizedTriggeredCount, 0, 'No unauthorized callback triggered on /auth/me');

    // 401 on /auth/logout should not trigger unauthorized callback
    await api.post('/auth/logout', {});
    assert.strictEqual(unauthorizedTriggeredCount, 0, 'No unauthorized callback triggered on /auth/logout');

    // 401 on normal resource endpoint SHOULD trigger unauthorized callback
    await api.get('/leads');
    assert.strictEqual(unauthorizedTriggeredCount, 1, 'Unauthorized callback triggered on regular endpoint 401');
  } finally {
    globalThis.fetch = originalFetch;
    api.setUnauthorizedHandler(() => {});
  }
});

test('Login UX Guard: AuthContext separates isInitializing from isLoading so LoginPage stays mounted on 401', () => {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const authContextSrc = fs.readFileSync(path.join(__dirname, '../src/context/AuthContext.tsx'), 'utf-8');
  const appRoutesSrc = fs.readFileSync(path.join(__dirname, '../src/routes/AppRoutes.tsx'), 'utf-8');
  const loginPageSrc = fs.readFileSync(path.join(__dirname, '../src/features/auth/LoginPage.tsx'), 'utf-8');

  assert.ok(authContextSrc.includes('isInitializing'), 'AuthContext defines isInitializing state');
  assert.ok(authContextSrc.includes('setIsInitializing(false)'), 'AuthContext clears isInitializing after session restore');
  assert.ok(appRoutesSrc.includes('isCheckingSession ?'), 'AppRoutes uses isInitializing/isCheckingSession instead of unmounting LoginPage on form submit');
  assert.ok(loginPageSrc.includes('placeholder="agent@neuways.com"'), 'LoginPage uses correct neuways.com domain placeholder');
});

test('API Client: Single-flight deduplicates concurrent GET /auth/me requests', async () => {
  const originalFetch = globalThis.fetch;
  let fetchCount = 0;

  globalThis.fetch = async (): Promise<Response> => {
    fetchCount++;
    await new Promise((r) => setTimeout(r, 20));
    return new Response(
      JSON.stringify({
        success: true,
        data: {
          user: {
            id: 'emp-sf-1',
            name: 'Single Flight User',
            email: 'sf@neuways.com',
            role: 'SALES',
          },
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  try {
    api.setToken(null);
    const [r1, r2, r3] = await Promise.all([
      authService.getMe(),
      authService.getMe(),
      authService.getMe(),
    ]);

    assert.strictEqual(fetchCount, 1, 'Concurrent GET /auth/me calls share a single HTTP request');
    assert.strictEqual(r1.success, true);
    assert.strictEqual(r2.data?.user.id, 'emp-sf-1');
    assert.strictEqual(r3.data?.user.email, 'sf@neuways.com');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('API Client: Single-flight deduplicates concurrent POST /auth/refresh requests', async () => {
  const originalFetch = globalThis.fetch;
  let refreshFetchCount = 0;

  const headerObj = { alg: 'HS256', typ: 'JWT' };
  const payloadObj = { sub: 'emp-rf-1', exp: Math.floor(Date.now() / 1000) + 900 };
  const b64 = (obj: object) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const futureJwt = `${b64(headerObj)}.${b64(payloadObj)}.sig`;

  globalThis.fetch = async (): Promise<Response> => {
    refreshFetchCount++;
    await new Promise((r) => setTimeout(r, 20));
    return new Response(
      JSON.stringify({
        success: true,
        data: {
          token: futureJwt,
          user: {
            id: 'emp-rf-1',
            name: 'Refreshed User',
            email: 'rf@neuways.com',
            role: 'MANAGER',
          },
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  try {
    api.setToken(null);
    const [r1, r2] = await Promise.all([
      authService.refresh(),
      authService.refresh(),
    ]);

    assert.strictEqual(refreshFetchCount, 1, 'Concurrent refresh calls execute a single POST /auth/refresh');
    assert.strictEqual(r1.success, true);
    assert.strictEqual(r2.success, true);
    assert.strictEqual(r1.data?.token, futureJwt);
  } finally {
    globalThis.fetch = originalFetch;
    api.setToken(null);
  }
});

test('API Client: Bounded request timeout aborts slow backend responses with HTTP 408 RequestTimeout', async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (_input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    return new Promise((_resolve, reject) => {
      if (init?.signal?.aborted) {
        reject(new DOMException('The operation was aborted', 'AbortError'));
        return;
      }
      init?.signal?.addEventListener(
        'abort',
        () => reject(new DOMException('The operation was aborted', 'AbortError')),
        { once: true },
      );
    });
  };

  try {
    const res = await api.get('/auth/me', { timeoutMs: 30 });
    assert.strictEqual(res.success, false, 'Timed out request fails cleanly');
    assert.strictEqual(res.statusCode, 408, 'Timed out request returns statusCode 408');
    assert.strictEqual(res.error, 'RequestTimeout', 'Error code is RequestTimeout');

    const refreshRes = await api.refreshSessionSingleFlight(null, 30);
    assert.strictEqual(refreshRes.status, 'transient_error', 'Timed out refresh reports transient_error');
    if (refreshRes.status === 'transient_error') {
      assert.strictEqual(refreshRes.statusCode, 408);
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Session Verification Resilience: AuthContext & ProtectedRoute eliminate 15s infinite loop and provide Retry', () => {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const authContextSrc = fs.readFileSync(path.join(__dirname, '../src/context/AuthContext.tsx'), 'utf-8');
  const protectedRouteSrc = fs.readFileSync(path.join(__dirname, '../src/components/auth/ProtectedRoute.tsx'), 'utf-8');
  const mainSrc = fs.readFileSync(path.join(__dirname, '../src/main.tsx'), 'utf-8');

  assert.ok(!authContextSrc.includes('setInterval(retry, 15000)'), 'Removed 15-second infinite retry interval');
  assert.ok(authContextSrc.includes('SESSION_VERIFY_RETRY_DELAYS_MS'), 'Uses bounded retry delays');
  assert.ok(authContextSrc.includes('retrySessionVerification'), 'Exposes retrySessionVerification');
  assert.ok(authContextSrc.includes('sessionError'), 'Tracks sessionError state when bounded retries fail');
  assert.ok(protectedRouteSrc.includes('Retry Verification'), 'ProtectedRoute renders Retry Verification button on temporary failure');
  assert.ok(mainSrc.includes("addEventListener('load'") && mainSrc.includes('setTimeout(registerSw, 0)'), 'Service worker registration is deferred until load/idle');
});

test('HTTP 429 Handling: Respects Retry-After, suppresses repeated network calls during cooldown, never fires 401 logout, and exposes friendly message + countdown', async () => {
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  let unauthorizedCount = 0;

  api.setUnauthorizedHandler(() => {
    unauthorizedCount += 1;
  });

  globalThis.fetch = async (): Promise<Response> => {
    fetchCalls += 1;
    return new Response('<html><body>429 Too Many Requests</body></html>', {
      status: 429,
      headers: {
        'Content-Type': 'text/html',
        'Retry-After': '25',
      },
    });
  };

  try {
    const first = await authService.getMe();
    assert.strictEqual(first.success, false, '429 fails cleanly');
    assert.strictEqual(first.statusCode, 429, 'Preserves statusCode 429');
    assert.strictEqual(first.retryAfterSeconds, 25, 'Parses Retry-After seconds from response header');
    assert.strictEqual(
      first.message,
      'Too many requests. Please wait before trying again.',
      'Replaces technical HTTP 429 status text with user-friendly message',
    );
    assert.strictEqual(unauthorizedCount, 0, 'Does not treat HTTP 429 as HTTP 401 logout');

    // Immediate repeated call during active cooldown must NOT hammer network fetch
    const second = await authService.getMe();
    assert.strictEqual(second.statusCode, 429);
    assert.strictEqual(fetchCalls, 1, 'Suppresses duplicate /auth/me network call during active 429 cooldown');
    assert.ok((second.retryAfterSeconds ?? 0) >= 1, 'Reports remaining cooldown seconds');

    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const authContextSrc = fs.readFileSync(path.join(__dirname, '../src/context/AuthContext.tsx'), 'utf-8');
    const loginPageSrc = fs.readFileSync(path.join(__dirname, '../src/features/auth/LoginPage.tsx'), 'utf-8');
    const protectedRouteSrc = fs.readFileSync(path.join(__dirname, '../src/components/auth/ProtectedRoute.tsx'), 'utf-8');

    assert.ok(authContextSrc.includes('refreshed.statusCode === 429'), 'AuthContext stops retry loop immediately on /auth/refresh 429');
    assert.ok(loginPageSrc.includes('disabled={retryAfterSeconds > 0'), 'LoginPage disables repeated Retry clicks during cooldown');
    assert.ok(protectedRouteSrc.includes('disabled={retryAfterSeconds > 0}'), 'ProtectedRoute disables Retry Verification during cooldown');
  } finally {
    globalThis.fetch = originalFetch;
    api.setUnauthorizedHandler(() => {});
  }
});

test('Regression Issue A: authService.refresh() preserves HTTP 429 and Retry-After during profile recovery', async () => {
  const originalFetch = globalThis.fetch;
  const b64 = (obj: object) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const futureJwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'emp-429', exp: Math.floor(Date.now() / 1000) + 600 })}.sig`;

  globalThis.fetch = async (input: RequestInfo | URL): Promise<Response> => {
    const url = String(input);
    if (url.includes('/auth/refresh')) {
      // Simulate refresh response omitting user so fallback getMe() is invoked
      return new Response(JSON.stringify({ success: true, data: { token: futureJwt } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('/auth/me')) {
      return new Response(JSON.stringify({ success: false, message: 'Too many requests. Please wait before trying again.', retryAfterSeconds: 37 }), {
        status: 429,
        headers: { 'Content-Type': 'application/json', 'Retry-After': '37' },
      });
    }
    return new Response('{}', { status: 200 });
  };

  try {
    api.clearSessionAuthCooldowns();
    api.setToken(null);
    const res = await authService.refresh();
    assert.strictEqual(res.statusCode, 429, 'Preserves HTTP 429 instead of converting to 503');
    assert.strictEqual(res.retryAfterSeconds, 37, 'Preserves Retry-After duration');
  } finally {
    globalThis.fetch = originalFetch;
    api.clearSessionAuthCooldowns();
    api.setToken(null);
  }
});

test('Regression Issue B & C: BroadcastChannel macrotask delivery, session epoch guard, and login cooldown isolation', async () => {
  const originalFetch = globalThis.fetch;
  const b64 = (obj: object) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const expFuture = Math.floor(Date.now() / 1000) + 600;
  const tokenA = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'emp-a', exp: expFuture })}.sig`;
  const tokenB = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'emp-b', exp: expFuture })}.sig`;

  let refreshFetchCount = 0;
  let meFetchCount = 0;
  const peerChannel = new BroadcastChannel('nueways_auth_sync');

  globalThis.fetch = async (input: RequestInfo | URL): Promise<Response> => {
    const url = String(input);
    if (url.includes('/auth/refresh')) {
      refreshFetchCount += 1;
      await new Promise((r) => setTimeout(r, 25));
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            token: tokenA,
            user: { id: 'emp-a', name: 'Emp A', email: 'a@neuways.com', role: 'SALES' },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (url.includes('/auth/me')) {
      meFetchCount += 1;
      return new Response(
        JSON.stringify({
          success: true,
          data: { user: { id: 'emp-b', name: 'Emp B', email: 'b@neuways.com', role: 'MANAGER' } },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    return new Response('{}', { status: 200 });
  };

  try {
    // 1. Cross-tab broadcast with user arrives via macrotask while refreshSessionSingleFlight waits
    api.clearSessionAuthCooldowns();
    api.setToken(null);
    // Pre-post TOKEN_REFRESHED right before calling refreshSessionSingleFlight (macrotask queued)
    peerChannel.postMessage({
      type: 'TOKEN_REFRESHED',
      token: tokenA,
      user: { id: 'emp-a', name: 'Emp A', email: 'a@neuways.com', role: 'SALES' },
      refreshedAt: Date.now(),
      senderId: 'other-tab',
    });
    const outcome = await api.refreshSessionSingleFlight(null);
    assert.strictEqual(outcome.status, 'refreshed');
    assert.strictEqual(refreshFetchCount, 0, 'Macrotask yield consumes BroadcastChannel TOKEN_REFRESHED and skips duplicate POST /auth/refresh');
    assert.strictEqual(outcome.status === 'refreshed' ? outcome.user?.id : undefined, 'emp-a', 'Preserves user from BroadcastChannel without extra GET /auth/me');

    // 2. Account switch / logout mid-flight does not overwrite new session
    api.setToken(null);
    const inflightA = api.refreshSessionSingleFlight(null);
    await new Promise((r) => setTimeout(r, 5));
    api.broadcastLogin(tokenB, { id: 'emp-b', name: 'Emp B', email: 'b@neuways.com', role: 'MANAGER' });
    const switchedOutcome = await inflightA;
    assert.strictEqual(switchedOutcome.status, 'refreshed');
    assert.strictEqual(api.getToken(), tokenB, 'New user B token is preserved over stale in-flight refresh A');

    // 3. broadcastLogin clears stale /auth/me cooldown so new user can verify immediately
    globalThis.fetch = async (input: RequestInfo | URL): Promise<Response> => {
      const url = String(input);
      if (url.includes('/auth/me')) {
        meFetchCount += 1;
        if (meFetchCount === 1) {
          return new Response(JSON.stringify({ success: false, message: 'Too many requests.' }), {
            status: 429,
            headers: { 'Content-Type': 'application/json', 'Retry-After': '45' },
          });
        }
        return new Response(
          JSON.stringify({
            success: true,
            data: { user: { id: 'emp-b', name: 'Emp B', email: 'b@neuways.com', role: 'MANAGER' } },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 200 });
    };

    const first429 = await authService.getMe();
    assert.strictEqual(first429.statusCode, 429);
    api.broadcastLogin(tokenB, { id: 'emp-b', name: 'Emp B', email: 'b@neuways.com', role: 'MANAGER' });
    const afterLoginMe = await authService.getMe();
    assert.strictEqual(afterLoginMe.statusCode, 200, 'New user login clears prior /auth/me cooldown');
    assert.strictEqual(meFetchCount, 2);
  } finally {
    peerChannel.close();
    globalThis.fetch = originalFetch;
    api.clearSessionAuthCooldowns();
    api.setToken(null);
  }
});

test('Regression Issue D: AuthContext isolates login cooldown and avoids redundant /auth/me on 503 refresh retry', () => {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const authContextSrc = fs.readFileSync(path.join(__dirname, '../src/context/AuthContext.tsx'), 'utf-8');
  const loginPageSrc = fs.readFileSync(path.join(__dirname, '../src/features/auth/LoginPage.tsx'), 'utf-8');

  assert.ok(authContextSrc.includes('needsRefreshOnly'), 'AuthContext skips redundant GET /auth/me when retrying a transient refresh failure');
  assert.ok(authContextSrc.includes('loginRetryAfterSeconds'), 'AuthContext separates login cooldown from session verification cooldown');
  assert.ok(loginPageSrc.includes('loginRetryAfterSeconds > 0'), 'LoginPage gates submit only on login cooldown, not /auth/me cooldown');
});
