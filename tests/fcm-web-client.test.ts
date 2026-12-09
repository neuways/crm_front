import test, { after } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_ROOT = path.join(__dirname, '..');
const CLIENT_SRC = path.join(CLIENT_ROOT, 'src');

test('Firebase Client Env Placeholders: Defines required VITE_FIREBASE_* vars without hardcoded secrets', () => {
  const envExamplePath = path.join(CLIENT_ROOT, '.env.example');
  assert.ok(fs.existsSync(envExamplePath), '.env.example must exist');
  const content = fs.readFileSync(envExamplePath, 'utf-8');

  const requiredKeys = [
    'VITE_FIREBASE_API_KEY=',
    'VITE_FIREBASE_AUTH_DOMAIN=',
    'VITE_FIREBASE_PROJECT_ID=',
    'VITE_FIREBASE_STORAGE_BUCKET=',
    'VITE_FIREBASE_MESSAGING_SENDER_ID=',
    'VITE_FIREBASE_APP_ID=',
    'VITE_FIREBASE_VAPID_KEY='
  ];
  for (const key of requiredKeys) {
    assert.ok(content.includes(key), `Includes ${key} placeholder`);
  }

  assert.ok(!content.includes('PRIVATE KEY'), 'Never includes Admin SDK private key');
  assert.ok(!content.includes('firebase-service-account'), 'Never references backend service account file');
});

test('Firebase Web Config: Gracefully reports unconfigured state without throwing in Node/unconfigured browser', async () => {
  const {
    getFirebaseWebConfig,
    getFirebaseVapidKey,
    isFirebaseWebConfigured,
    getMissingFirebaseEnvKeys,
    getOrInitFirebaseApp,
    getFirebaseMessagingInstance
  } = await import('../src/config/firebase.js');

  assert.strictEqual(getFirebaseWebConfig(), null, 'Returns null when VITE_FIREBASE_* vars are unset');
  assert.strictEqual(getFirebaseVapidKey(), null, 'Returns null when VAPID key is unset');
  assert.strictEqual(isFirebaseWebConfigured(), false, 'Reports false when Firebase Web config is missing');
  assert.ok(
    getMissingFirebaseEnvKeys().includes('VITE_FIREBASE_VAPID_KEY'),
    'Lists missing VITE_FIREBASE_VAPID_KEY'
  );
  assert.strictEqual(await getOrInitFirebaseApp(), null, 'App initialization returns null safely in Node');
  assert.strictEqual(await getFirebaseMessagingInstance(), null, 'Messaging init returns null safely in Node');
});

test('Firebase Service Worker & PWA Manifest: Configures Lock Screen showNotification, icons, badge, and click action', async () => {
  const swPath = path.join(CLIENT_ROOT, 'public/firebase-messaging-sw.js');
  assert.ok(fs.existsSync(swPath), 'firebase-messaging-sw.js must exist in client/public');

  const manifestPath = path.join(CLIENT_ROOT, 'public/manifest.webmanifest');
  assert.ok(fs.existsSync(manifestPath), 'manifest.webmanifest must exist in client/public');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
  assert.strictEqual(manifest.display, 'standalone', 'Manifest uses standalone PWA display mode');
  assert.ok(
    fs.existsSync(path.join(CLIENT_ROOT, 'public/pwa-192x192.png')) &&
      fs.existsSync(path.join(CLIENT_ROOT, 'public/pwa-512x512.png')) &&
      fs.existsSync(path.join(CLIENT_ROOT, 'public/notification-badge.png')),
    'PWA icons and monochrome notification badge asset must exist'
  );

  const indexHtml = fs.readFileSync(path.join(CLIENT_ROOT, 'index.html'), 'utf-8');
  assert.ok(indexHtml.includes('manifest.webmanifest'), 'index.html links manifest.webmanifest');

  const content = fs.readFileSync(swPath, 'utf-8');
  assert.ok(content.includes('firebase-app-compat.js'), 'Imports Firebase compat app SDK');
  assert.ok(content.includes('firebase-messaging-compat.js'), 'Imports Firebase compat messaging SDK');
  assert.ok(content.includes('onBackgroundMessage'), 'Implements background push handler');
  assert.ok(content.includes('showNotification'), 'Displays OS notifications via SW showNotification()');
  assert.ok(content.includes('notificationclick'), 'Implements notification click handler');
  assert.ok(!content.includes('PRIVATE KEY'), 'Contains no private credentials');

  // Execute SW runtime in an isolated VM to verify Lock Screen showNotification + click routing
  const vm = await import('node:vm');
  let bgHandler: ((payload: any) => any) | null = null;
  let clickHandler: ((event: any) => void) | null = null;
  const shown: Array<{ title: string; opts: any }> = [];
  const postedToTabs: any[] = [];
  const openedWindows: string[] = [];
  let clientsOpen = true;

  const mockWindowClient = {
    url: 'https://crm.neuways.test/sales/dashboard',
    focus: async () => {},
    postMessage: (m: any) => postedToTabs.push(m)
  };

  const sandbox: any = {
    URL,
    importScripts: () => {},
    firebase: {
      apps: [],
      initializeApp: () => sandbox.firebase.apps.push({}),
      messaging: () => ({
        onBackgroundMessage: (cb: any) => {
          bgHandler = cb;
        }
      })
    },
    self: null
  };
  sandbox.self = {
    location: {
      origin: 'https://crm.neuways.test',
      href: 'https://crm.neuways.test/firebase-messaging-sw.js?apiKey=k&authDomain=d&projectId=p&messagingSenderId=m&appId=a'
    },
    skipWaiting: () => {},
    clients: {
      claim: async () => {},
      matchAll: async () => (clientsOpen ? [mockWindowClient] : []),
      openWindow: async (u: string) => openedWindows.push(u)
    },
    registration: {
      showNotification: async (title: string, opts: any) => {
        shown.push({ title, opts });
      }
    },
    addEventListener: (evt: string, cb: any) => {
      if (evt === 'notificationclick') clickHandler = cb;
    }
  };
  vm.runInNewContext(content, sandbox);

  assert.ok(bgHandler && clickHandler, 'SW binds both onBackgroundMessage and notificationclick');

  await bgHandler({
    data: {
      notificationId: 'notif-101',
      type: 'NEW_LEAD_ASSIGNED',
      priority: 'HIGH',
      title: 'New Lead Assigned',
      body: 'A new enquiry has been assigned to you.',
      icon: '/pwa-192x192.png',
      badge: '/notification-badge.png',
      link: '/sales/leads/lead-55/workflow',
      tag: 'NEW_LEAD_ASSIGNED_lead-55'
    }
  });

  assert.strictEqual(shown.length, 1, 'Background data-driven push calls showNotification()');
  assert.strictEqual(shown[0].title, 'New Lead Assigned');
  assert.strictEqual(shown[0].opts.icon, '/pwa-192x192.png');
  assert.strictEqual(shown[0].opts.badge, '/notification-badge.png');
  assert.strictEqual(shown[0].opts.renotify, true);
  assert.strictEqual(shown[0].opts.data.link, '/sales/leads/lead-55/workflow');
  assert.strictEqual(postedToTabs[0]?.type, 'CRM_PUSH_RECEIVED');

  let clickWait: Promise<unknown> | null = null;
  clickHandler({
    stopImmediatePropagation: () => {},
    notification: { close: () => {}, data: shown[0].opts.data },
    waitUntil: (p: Promise<unknown>) => {
      clickWait = p;
    }
  });
  await clickWait;
  assert.strictEqual(postedToTabs[1]?.type, 'FCM_NAVIGATE');
  assert.strictEqual(postedToTabs[1]?.link, '/sales/leads/lead-55/workflow');

  clientsOpen = false;
  clickHandler({
    stopImmediatePropagation: () => {},
    notification: { close: () => {}, data: shown[0].opts.data },
    waitUntil: (p: Promise<unknown>) => {
      clickWait = p;
    }
  });
  await clickWait;
  assert.strictEqual(
    openedWindows[0],
    'https://crm.neuways.test/sales/leads/lead-55/workflow',
    'Clicking notification when browser tab is closed opens exact CRM route'
  );
});

test('NotificationClientService: Registers, unregisters devices and manages notification preferences', async () => {
  const { notificationService } = await import('../src/services/notification.service.js');
  const { api } = await import('../src/services/api.js');

  const origPost = api.post;
  const origDelete = api.delete;
  const origGet = api.get;
  const origPatch = api.patch;

  const calls: Array<{ method: string; endpoint: string; body?: unknown }> = [];

  try {
    (api as any).post = async (endpoint: string, body: unknown) => {
      calls.push({ method: 'POST', endpoint, body });
      return { success: true, statusCode: 200, data: { device: { id: 'dev-1', isActive: true } } };
    };
    (api as any).delete = async (endpoint: string) => {
      calls.push({ method: 'DELETE', endpoint });
      return { success: true, statusCode: 200, data: { deactivatedCount: 1 } };
    };
    (api as any).get = async (endpoint: string) => {
      calls.push({ method: 'GET', endpoint });
      return {
        success: true,
        statusCode: 200,
        data: {
          preferences: {
            pushEnabled: true,
            leadAssigned: true,
            leadReassigned: true,
            followUpReminder: true,
            taskReminder: true,
            taskOverdue: true,
            siteVisit: true,
            dealUpdates: true,
            slaEscalation: true
          }
        }
      };
    };
    (api as any).patch = async (endpoint: string, body: unknown) => {
      calls.push({ method: 'PATCH', endpoint, body });
      return {
        success: true,
        statusCode: 200,
        data: {
          preferences: {
            pushEnabled: true,
            leadAssigned: false,
            leadReassigned: true,
            followUpReminder: true,
            taskReminder: true,
            taskOverdue: true,
            siteVisit: true,
            dealUpdates: true,
            slaEscalation: true
          }
        }
      };
    };

    const regOk = await notificationService.registerDeviceToken({
      token: 'web-fcm-token-12345',
      platform: 'web',
      deviceId: 'web-device-1',
      deviceName: 'Chrome on Windows'
    });
    assert.strictEqual(regOk, true, 'registerDeviceToken succeeds');

    const unregOk = await notificationService.unregisterDeviceToken({
      token: 'web-fcm-token-12345',
      deviceId: 'web-device-1'
    });
    assert.strictEqual(unregOk, true, 'unregisterDeviceToken succeeds');

    const prefs = await notificationService.getPreferences();
    assert.strictEqual(prefs?.pushEnabled, true, 'getPreferences parses preferences envelope');

    const updatedPrefs = await notificationService.updatePreferences({ leadAssigned: false });
    assert.strictEqual(updatedPrefs?.leadAssigned, false, 'updatePreferences returns updated preferences');

    assert.strictEqual(calls[0].endpoint, '/notifications/register-device');
    assert.ok(calls[1].endpoint.startsWith('/notifications/unregister-device?'));
    assert.strictEqual(calls[2].endpoint, '/notifications/preferences');
    assert.strictEqual(calls[3].endpoint, '/notifications/preferences');
  } finally {
    (api as any).post = origPost;
    (api as any).delete = origDelete;
    (api as any).get = origGet;
    (api as any).patch = origPatch;
  }
});

test('FCM Client Service & AuthContext: Safe lifecycle integration and logout token cleanup', async () => {
  const { fcmService } = await import('../src/services/fcm.service.js');

  const syncRes = await fcmService.syncAuthenticatedDevice('user-123');
  assert.ok(
    syncRes.status === 'unsupported' || syncRes.status === 'unconfigured',
    'Skips safely when browser push APIs or config are unavailable'
  );

  // Verify logout cleanup sends DELETE /notifications/unregister-device when a stored token exists
  const storageMap = new Map<string, string>([
    ['nueways_fcm_token', 'stored-web-token-999'],
    ['nueways_fcm_device_id', 'web-dev-999'],
    ['nueways_fcm_user_id', 'user-123']
  ]);

  const origWindow = (globalThis as any).window;
  const origFetch = globalThis.fetch;
  let capturedUrl = '';
  let capturedMethod = '';
  let capturedHeaders: Record<string, string> = {};

  (globalThis as any).window = {
    localStorage: {
      getItem: (k: string) => storageMap.get(k) ?? null,
      setItem: (k: string, v: string) => storageMap.set(k, v),
      removeItem: (k: string) => storageMap.delete(k)
    }
  };
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    capturedUrl = String(input);
    capturedMethod = init?.method || 'GET';
    capturedHeaders = (init?.headers as Record<string, string>) || {};
    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  };

  try {
    const cleanup = fcmService.cleanupOnLogout('active-bearer-jwt');
    assert.strictEqual(cleanup.deviceToken, 'stored-web-token-999');
    assert.strictEqual(cleanup.deviceId, 'web-dev-999');
    assert.strictEqual(capturedMethod, 'DELETE');
    assert.ok(capturedUrl.includes('/notifications/unregister-device?'));
    assert.ok(capturedUrl.includes('token=stored-web-token-999'));
    assert.strictEqual(capturedHeaders['Authorization'], 'Bearer active-bearer-jwt');
    assert.strictEqual(storageMap.has('nueways_fcm_token'), false, 'Clears cached FCM token on logout');
  } finally {
    globalThis.fetch = origFetch;
    if (origWindow === undefined) {
      delete (globalThis as any).window;
    } else {
      (globalThis as any).window = origWindow;
    }
  }

  const authCtxSrc = fs.readFileSync(path.join(CLIENT_SRC, 'context/AuthContext.tsx'), 'utf-8');
  assert.ok(authCtxSrc.includes('fcmService.syncAuthenticatedDevice'), 'AuthContext syncs FCM device on login/restore');
  assert.ok(authCtxSrc.includes('fcmService.cleanupOnLogout'), 'AuthContext unregisters FCM token on logout');
});

after(async () => {
  const { api } = await import('../src/services/api.js');
  (api as any).authChannel?.close?.();
});
