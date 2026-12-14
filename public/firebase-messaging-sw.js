/* eslint-disable no-undef */
/**
 * Neuways CRM - Firebase Cloud Messaging Service Worker
 * Handles background & Lock Screen web push notifications and click-through navigation.
 * Uses only public Firebase Web App config passed via SW registration query params.
 */

const FIREBASE_SDK_VERSION = '13.4.0';
const CONFIG_DB_NAME = 'neuways_fcm_sw_db';
const CONFIG_STORE_NAME = 'settings';
const CONFIG_KEY = 'firebaseConfig';
let messagingInitialized = false;

const openConfigDb = () =>
  new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    const request = indexedDB.open(CONFIG_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(CONFIG_STORE_NAME)) {
        db.createObjectStore(CONFIG_STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const saveConfigToIndexedDb = async (config) => {
  if (!config || !config.apiKey || !config.projectId || !config.appId) return;
  try {
    const db = await openConfigDb();
    if (!db) return;
    await new Promise((resolve, reject) => {
      const tx = db.transaction(CONFIG_STORE_NAME, 'readwrite');
      tx.objectStore(CONFIG_STORE_NAME).put(config, CONFIG_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Best-effort config cache
  }
};

const loadConfigFromIndexedDb = async () => {
  try {
    const db = await openConfigDb();
    if (!db) return null;
    return await new Promise((resolve) => {
      const tx = db.transaction(CONFIG_STORE_NAME, 'readonly');
      const req = tx.objectStore(CONFIG_STORE_NAME).get(CONFIG_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
};

const resolveSafeInternalLink = (data) => {
  const candidate =
    (data && typeof data.link === 'string' && data.link) ||
    (data && data.FCM_MSG && data.FCM_MSG.data && data.FCM_MSG.data.link) ||
    (data && data.FCM_MSG && data.FCM_MSG.fcmOptions && data.FCM_MSG.fcmOptions.link) ||
    '/notifications';

  if (typeof candidate === 'string' && candidate.startsWith('/')) {
    return candidate;
  }
  return '/notifications';
};

// Activate updated Service Workers promptly so mobile Chrome picks up fixes quickly
self.addEventListener('install', () => {
  if (typeof self.skipWaiting === 'function') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  if (self.clients && typeof self.clients.claim === 'function') {
    event.waitUntil(self.clients.claim());
  }
});

// Register notificationclick BEFORE Firebase compat import so custom click routing handles
// both backend data-driven notifications and Firebase Console notification payloads cleanly.
self.addEventListener('notificationclick', (event) => {
  if (typeof event.stopImmediatePropagation === 'function') {
    event.stopImmediatePropagation();
  }
  event.notification.close();

  const data = event.notification.data || {};
  const targetLink = resolveSafeInternalLink(data);
  const notificationId =
    (data && typeof data.notificationId === 'string' && data.notificationId) || '';
  const targetUrl = new URL(targetLink, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(async (windowClients) => {
        for (const client of windowClients) {
          if (client.url.startsWith(self.location.origin) && 'focus' in client) {
            await client.focus();
            client.postMessage({
              type: 'FCM_NAVIGATE',
              link: targetLink,
              notificationId
            });
            return;
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});

try {
  importScripts(
    `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/firebase-app-compat.js`,
    `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/firebase-messaging-compat.js`
  );
} catch {
  // Network/offline guard: SW registration retries automatically when online
}

const extractFirebaseConfigFromUrl = () => {
  try {
    const params = new URL(self.location.href).searchParams;
    const apiKey = params.get('apiKey') || '';
    const authDomain = params.get('authDomain') || '';
    const projectId = params.get('projectId') || '';
    const storageBucket = params.get('storageBucket') || '';
    const messagingSenderId = params.get('messagingSenderId') || '';
    const appId = params.get('appId') || '';

    if (!apiKey || !authDomain || !projectId || !messagingSenderId || !appId) {
      return null;
    }

    return {
      apiKey,
      authDomain,
      projectId,
      messagingSenderId,
      appId,
      ...(storageBucket ? { storageBucket } : {})
    };
  } catch {
    return null;
  }
};

const notifyOpenTabsToRefresh = async (payload) => {
  try {
    const clientList = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true
    });
    for (const client of clientList) {
      client.postMessage({
        type: 'CRM_PUSH_RECEIVED',
        payload
      });
    }
  } catch {
    // Ignore client broadcast errors
  }
};

const buildSystemNotificationOptions = (payload) => {
  const data = (payload && payload.data) || {};
  const notif = (payload && payload.notification) || {};
  const priority = data.priority || 'NORMAL';
  const isUrgentOrHigh = priority === 'HIGH' || priority === 'URGENT';
  const targetLink = resolveSafeInternalLink(data);
  const parsedTimestamp = data.timestamp ? Date.parse(data.timestamp) : NaN;

  return {
    title: notif.title || data.title || 'Neuways CRM',
    options: {
      body: notif.body || data.body || 'You have a new CRM notification.',
      icon: data.icon || '/pwa-192x192.png',
      badge: data.badge || '/notification-badge.png',
      tag: data.tag || (data.notificationId ? `crm_${data.notificationId}` : 'crm_notification'),
      renotify: true,
      requireInteraction: priority === 'URGENT',
      vibrate: isUrgentOrHigh ? [200, 100, 200] : [150],
      timestamp: Number.isFinite(parsedTimestamp) ? parsedTimestamp : Date.now(),
      data: {
        link: targetLink,
        notificationId: data.notificationId || '',
        type: data.type || ''
      },
      actions: [
        {
          action: 'open',
          title: 'Open CRM'
        }
      ]
    }
  };
};

const initFirebaseMessaging = (config) => {
  if (messagingInitialized || !config || typeof firebase === 'undefined') {
    return;
  }
  try {
    if (!firebase.apps || firebase.apps.length === 0) {
      firebase.initializeApp(config);
    }

    const messaging = firebase.messaging();
    messaging.onBackgroundMessage((payload) => {
      const refreshTask = notifyOpenTabsToRefresh(payload);

      // If an external sender (e.g. Firebase Console) included top-level `notification`,
      // Firebase SDK already displays it before calling onBackgroundMessage.
      if (!payload || payload.notification) {
        return refreshTask;
      }

      const { title, options } = buildSystemNotificationOptions(payload);
      return Promise.all([
        refreshTask,
        self.registration.showNotification(title, options)
      ]);
    });
    messagingInitialized = true;
  } catch {
    // Prevent worker startup failure if messaging is unsupported
  }
};

self.addEventListener('message', (event) => {
  const data = event && event.data;
  if (data && data.type === 'CRM_SET_FIREBASE_CONFIG' && data.config) {
    saveConfigToIndexedDb(data.config).then(() => initFirebaseMessaging(data.config));
  }
});

const urlFirebaseConfig = extractFirebaseConfigFromUrl();

if (urlFirebaseConfig) {
  saveConfigToIndexedDb(urlFirebaseConfig);
  initFirebaseMessaging(urlFirebaseConfig);
} else {
  loadConfigFromIndexedDb().then((cachedConfig) => {
    if (cachedConfig) {
      initFirebaseMessaging(cachedConfig);
    }
  });
}
