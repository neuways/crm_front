/* eslint-disable no-undef */
/**
 * Neuways CRM - Firebase Cloud Messaging Service Worker
 * Handles background & Lock Screen web push notifications and click-through navigation.
 * Uses only public Firebase Web App config passed via SW registration query params.
 */

const FIREBASE_SDK_VERSION = '13.4.0';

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

  const targetLink = resolveSafeInternalLink(event.notification.data);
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
              link: targetLink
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

const firebaseConfig = extractFirebaseConfigFromUrl();

if (firebaseConfig && typeof firebase !== 'undefined') {
  try {
    if (!firebase.apps || firebase.apps.length === 0) {
      firebase.initializeApp(firebaseConfig);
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
  } catch {
    // Prevent worker startup failure if messaging is unsupported
  }
}
