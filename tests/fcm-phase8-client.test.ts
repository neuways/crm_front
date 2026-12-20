import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import test, { after } from 'node:test';
import vm from 'node:vm';

const clientRoot = path.resolve(import.meta.dirname, '..');

const runSwSandbox = (options: {
  clients: Array<{ url: string; focused: boolean; visibilityState: string; messages?: any[] }>;
  failRichShowNotification?: boolean;
}) => {
  const swCode = fs.readFileSync(path.join(clientRoot, 'public/firebase-messaging-sw.js'), 'utf8');
  const shown: Array<{ title: string; opts: any }> = [];
  const listeners = new Map<string, any>();

  const sandbox: any = {
    console,
    URL,
    Promise,
    Date,
    setTimeout,
    clearTimeout,
    indexedDB: undefined,
    importScripts: () => {},
    firebase: {
      apps: [],
      initializeApp: () => {},
      messaging: () => ({
        onBackgroundMessage: () => {}
      })
    },
    self: {
      location: { origin: 'https://neuwayscrm.vercel.app', href: 'https://neuwayscrm.vercel.app/firebase-messaging-sw.js' },
      skipWaiting: () => {},
      clients: {
        claim: async () => {},
        matchAll: async () =>
          options.clients.map((c) => ({
            ...c,
            focus: async () => {},
            postMessage: (msg: any) => {
              c.messages = c.messages || [];
              c.messages.push(msg);
            }
          })),
        openWindow: async () => {}
      },
      registration: {
        showNotification: async (title: string, opts: any) => {
          if (options.failRichShowNotification && opts?.actions) {
            throw new TypeError('Unsupported notification options on Safari');
          }
          shown.push({ title, opts });
        }
      },
      addEventListener: (name: string, fn: any) => {
        listeners.set(name, fn);
      }
    }
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(swCode, sandbox);
  return { listeners, shown };
};

test('SW cold-start push handler displays lock-screen notification when CRM is minimized or screen locked', async () => {
  const { listeners, shown } = runSwSandbox({
    clients: [{ url: 'https://neuwayscrm.vercel.app/notifications', focused: false, visibilityState: 'hidden' }]
  });
  const pushHandler = listeners.get('push');
  assert.ok(pushHandler, 'Push event listener must be synchronously registered');

  let waitPromise: Promise<unknown> | null = null;
  let stopped = false;
  pushHandler({
    data: {
      json: () => ({
        data: {
          notificationId: 'notif-1',
          type: 'NEW_ACTIVITY',
          title: 'Connected & Discussed · #D0AA80',
          body: 'Mohit Shah updated the lead. Next follow-up at 10:30 AM IST.',
          link: '/sales/leads/lead-1/workflow'
        }
      })
    },
    stopImmediatePropagation: () => {
      stopped = true;
    },
    waitUntil: (p: Promise<unknown>) => {
      waitPromise = p;
    }
  });
  assert.strictEqual(stopped, true, 'Deterministic SW push handler claims event immediately');
  await waitPromise;
  assert.strictEqual(shown.length, 1);
  assert.strictEqual(shown[0].opts.tag, 'crm_notif-1');
});

test('SW uses distinct tags for two different interactions on the same lead', async () => {
  const { listeners, shown } = runSwSandbox({ clients: [] });
  const pushHandler = listeners.get('push');

  for (const id of ['notif-a', 'notif-b']) {
    let p: Promise<unknown> | null = null;
    pushHandler({
      data: {
        json: () => ({
          data: {
            notificationId: id,
            title: `Update ${id} · #D0AA80`,
            body: 'Distinct interaction update'
          }
        })
      },
      stopImmediatePropagation: () => {},
      waitUntil: (pr: Promise<unknown>) => {
        p = pr;
      }
    });
    await p;
  }

  assert.strictEqual(shown.length, 2);
  assert.notStrictEqual(shown[0].opts.tag, shown[1].opts.tag, 'Separate events must never overwrite each other');
});

test('SW suppresses duplicate OS popup when user is actively focused on CRM tab', async () => {
  const activeTab = { url: 'https://neuwayscrm.vercel.app/sales/leads/1/workflow', focused: true, visibilityState: 'visible', messages: [] as any[] };
  const { listeners, shown } = runSwSandbox({ clients: [activeTab] });
  const pushHandler = listeners.get('push');

  let waitPromise: Promise<unknown> | null = null;
  pushHandler({
    data: {
      json: () => ({
        data: {
          notificationId: 'notif-focused',
          title: 'New Lead Assigned · #D0AA80',
          body: 'A new lead has been assigned to you.'
        }
      })
    },
    stopImmediatePropagation: () => {},
    waitUntil: (p: Promise<unknown>) => {
      waitPromise = p;
    }
  });
  await waitPromise;
  assert.strictEqual(shown.length, 0, 'Actively focused CRM tab relies on in-app toast instead of redundant OS popup');
  assert.strictEqual(activeTab.messages[0]?.type, 'CRM_PUSH_RECEIVED');
});

test('SW Safari/WebKit fallback preserves icon and notification data when actions are rejected', async () => {
  const { listeners, shown } = runSwSandbox({ clients: [], failRichShowNotification: true });
  const pushHandler = listeners.get('push');

  let waitPromise: Promise<unknown> | null = null;
  pushHandler({
    data: {
      json: () => ({
        data: {
          notificationId: 'notif-ios',
          title: 'Personal Reminder Due',
          body: 'Your personal reminder is due at 10:30 AM IST.'
        }
      })
    },
    stopImmediatePropagation: () => {},
    waitUntil: (p: Promise<unknown>) => {
      waitPromise = p;
    }
  });
  await waitPromise;
  assert.strictEqual(shown.length, 1);
  assert.strictEqual(shown[0].opts.icon, '/pwa-192x192.png');
  assert.strictEqual(shown[0].opts.actions, undefined);
});

test('disableCurrentDevice sets persistent opt-out flag respected across refresh and tab visibility', async () => {
  const storageMap = new Map<string, string>();
  storageMap.set('nueways_fcm_token', 'tok-123');
  storageMap.set('nueways_fcm_user_id', 'user-1');

  const origWindow = (globalThis as any).window;
  const origNavDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

  try {
    (globalThis as any).window = {
      isSecureContext: true,
      location: { hostname: 'neuwayscrm.vercel.app', origin: 'https://neuwayscrm.vercel.app' },
      Notification: { permission: 'granted' },
      localStorage: {
        getItem: (k: string) => storageMap.get(k) ?? null,
        setItem: (k: string, v: string) => { storageMap.set(k, v); },
        removeItem: (k: string) => { storageMap.delete(k); }
      },
      matchMedia: () => ({ matches: false })
    };
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      writable: true,
      value: {
        userAgent: 'Mozilla/5.0 Chrome',
        serviceWorker: { addEventListener: () => {} }
      }
    });

    const { fcmService } = await import('../src/services/fcm.service.js');
    const { notificationService } = await import('../src/services/notification.service.js');
    const origUnreg = notificationService.unregisterDeviceToken;
    notificationService.unregisterDeviceToken = async () => true;

    try {
      const ok = await fcmService.disableCurrentDevice();
      assert.strictEqual(ok, true);
      assert.strictEqual(fcmService.isDeviceOptedOut('user-1'), true);

      const silentSync = await fcmService.syncAuthenticatedDevice('user-1', { requestPermission: false });
      assert.strictEqual(silentSync.status, 'opted_out', 'Page refresh / silent sync MUST NOT re-enable disabled device');

      await fcmService.refreshTokenIfNeeded('user-1');
      assert.strictEqual(fcmService.isDeviceOptedOut('user-1'), true, 'Tab focus refresh must keep device disabled');
    } finally {
      notificationService.unregisterDeviceToken = origUnreg;
    }
  } finally {
    (globalThis as any).window = origWindow;
    if (origNavDesc) {
      Object.defineProperty(globalThis, 'navigator', origNavDesc);
    }
  }
});

after(async () => {
  const { api } = await import('../src/services/api.js');
  (api as any).authChannel?.close?.();
});
