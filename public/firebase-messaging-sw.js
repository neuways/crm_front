/* eslint-disable no-undef */
/**
 * Neuways CRM - Firebase Cloud Messaging Service Worker
 * Handles background & Lock Screen web push notifications and click-through navigation.
 * Uses only public Firebase Web App config passed via SW registration query params.
 */

const FIREBASE_SDK_VERSION = "13.4.0";

const resolveSafeInternalLink = (data) => {
  const candidate =
    (data && typeof data.link === "string" && data.link) ||
    (data && data.FCM_MSG && data.FCM_MSG.data && data.FCM_MSG.data.link) ||
    (data &&
      data.FCM_MSG &&
      data.FCM_MSG.fcmOptions &&
      data.FCM_MSG.fcmOptions.link) ||
    "/notifications";

  if (
    typeof candidate === "string" &&
    candidate.startsWith("/") &&
    new URL(candidate, self.location.origin).origin === self.location.origin
  ) {
    return candidate;
  }
  return "/notifications";
};

// Activate updated Service Workers promptly so mobile Chrome picks up fixes quickly
self.addEventListener("install", () => {
  if (typeof self.skipWaiting === "function") {
    self.skipWaiting();
  }
});

self.addEventListener("activate", (event) => {
  if (self.clients && typeof self.clients.claim === "function") {
    event.waitUntil(self.clients.claim());
  }
});

// Register notificationclick BEFORE Firebase compat import so custom click routing handles
// both backend data-driven notifications and Firebase Console notification payloads cleanly.
self.addEventListener("notificationclick", (event) => {
  if (typeof event.stopImmediatePropagation === "function") {
    event.stopImmediatePropagation();
  }
  event.notification.close();

  const data = event.notification.data || {};
  const targetLink = resolveSafeInternalLink(data);
  const notificationId =
    data.notificationId || data.FCM_MSG?.data?.notificationId || "";
  const targetUrl = new URL(targetLink, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then(async (windowClients) => {
        for (const client of windowClients) {
          if (
            client.url.startsWith(self.location.origin) &&
            "focus" in client
          ) {
            await client.focus();
            client.postMessage({
              type: "FCM_NAVIGATE",
              link: targetLink,
              notificationId,
            });
            return;
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      }),
  );
});

// Deterministic push listener registered before Firebase compat import:
// handles cold-start delivery, locked/minimized mobile PWAs, and backgrounded desktop browsers cleanly
// while letting focused open CRM tabs show an in-app toast without redundant OS popups.
let messagingInitialized = false;
async function handleCrmBackgroundPush(payload) {
  let hasFocusedVisibleClient = false;
  try {
    const clientList = await self.clients.matchAll({
      type: "window",
      includeUncontrolled: true,
    });
    hasFocusedVisibleClient = clientList.some(
      (c) => Boolean(c.focused) && c.visibilityState === "visible",
    );
  } catch {
    hasFocusedVisibleClient = false;
  }

  if (hasFocusedVisibleClient) {
    await notifyOpenTabsToRefresh(payload);
    return;
  }
  await displayCrmPush(payload);
}

self.addEventListener("push", (event) => {
  if (!event.data) return;
  let payload;
  try {
    payload = event.data.json();
  } catch {
    return;
  }
  if (
    !payload ||
    (!payload.notification && !payload.data?.title && !payload.data?.body)
  ) {
    return;
  }

  const isDataDrivenCrmPush = Boolean(
    !payload.notification &&
      (payload.data?.notificationId || payload.data?.title || payload.data?.body),
  );
  if (messagingInitialized && !isDataDrivenCrmPush) {
    return;
  }

  event.stopImmediatePropagation();
  event.waitUntil(handleCrmBackgroundPush(payload));
});

try {
  importScripts(
    `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/firebase-app-compat.js`,
    `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/firebase-messaging-compat.js`,
  );
} catch {
  console.warn("[CRM push] SDK unavailable. Using native push fallback.");
}

const extractFirebaseConfigFromUrl = () => {
  try {
    const params = new URL(self.location.href).searchParams;
    const apiKey = params.get("apiKey") || "";
    const authDomain = params.get("authDomain") || "";
    const projectId = params.get("projectId") || "";
    const storageBucket = params.get("storageBucket") || "";
    const messagingSenderId = params.get("messagingSenderId") || "";
    const appId = params.get("appId") || "";

    if (!apiKey || !authDomain || !projectId || !messagingSenderId || !appId) {
      return null;
    }

    return {
      apiKey,
      authDomain,
      projectId,
      messagingSenderId,
      appId,
      ...(storageBucket ? { storageBucket } : {}),
    };
  } catch {
    return null;
  }
};

const notifyOpenTabsToRefresh = async (payload) => {
  try {
    const clientList = await self.clients.matchAll({
      type: "window",
      includeUncontrolled: true,
    });
    for (const client of clientList) {
      client.postMessage({
        type: "CRM_PUSH_RECEIVED",
        payload,
      });
    }
  } catch {
    // Ignore client broadcast errors
  }
};

const buildSystemNotificationOptions = (payload) => {
  const data = (payload && payload.data) || {};
  const notif = (payload && payload.notification) || {};
  const priority = data.priority || "NORMAL";
  const isUrgentOrHigh = priority === "HIGH" || priority === "URGENT";
  const targetLink = resolveSafeInternalLink(data);
  const parsedTimestamp = data.timestamp ? Date.parse(data.timestamp) : NaN;

  return {
    title: notif.title || data.title || "Neuways CRM",
    options: {
      body: notif.body || data.body || "You have a new CRM notification.",
      icon: data.icon || "/pwa-192x192.png",
      badge: data.badge || "/notification-badge.png",
      tag:
        (data.notificationId ? `crm_${data.notificationId}` : "") ||
        data.tag ||
        "crm_notification",
      renotify: true,
      requireInteraction: priority === "URGENT",
      vibrate: isUrgentOrHigh ? [200, 100, 200] : [150],
      timestamp: Number.isFinite(parsedTimestamp)
        ? parsedTimestamp
        : Date.now(),
      data: {
        link: targetLink,
        notificationId: data.notificationId || "",
        type: data.type || "",
      },
      actions: [
        {
          action: "open",
          title: "Open CRM",
        },
      ],
    },
  };
};

async function acknowledgeSwDisplay(notificationId, stage) {
  if (!notificationId || typeof fetch !== "function") return;
  try {
    await fetch(`/api/v1/notifications/${encodeURIComponent(notificationId)}/ack`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      keepalive: true,
      body: JSON.stringify({
        deliveryStage: stage || "DISPLAY_REQUESTED",
        platform: "web",
      }),
    });
  } catch {
    // Best-effort telemetry; never block or fail OS notification display
  }
}

async function displayCrmPush(payload) {
  const { title, options } = buildSystemNotificationOptions(payload);
  const notificationId = options?.data?.notificationId || "";
  const show = async () => {
    try {
      await self.registration.showNotification(title, options);
    } catch (error) {
      if (error?.name === "NotAllowedError") throw error;
      // Some browsers reject optional notification features.
      console.warn(
        "[CRM push] Retrying with basic display options.",
        error?.name,
      );
      await self.registration.showNotification(title, {
        body: options.body,
        icon: options.icon,
        tag: options.tag,
        data: options.data,
      });
    }
    if (notificationId) {
      void acknowledgeSwDisplay(notificationId, "DISPLAY_REQUESTED");
    }
  };
  await Promise.all([show(), notifyOpenTabsToRefresh(payload)]);
}

const CONFIG_DB_NAME = "neuways_fcm_sw_db";
const CONFIG_STORE_NAME = "settings";
const CONFIG_KEY = "firebaseConfig";

function openConfigDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(CONFIG_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(CONFIG_STORE_NAME))
        db.createObjectStore(CONFIG_STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function saveConfigToIndexedDb(config) {
  if (
    !config?.apiKey ||
    !config.projectId ||
    !config.appId ||
    typeof indexedDB === "undefined"
  )
    return;
  try {
    const db = await openConfigDb();
    const tx = db.transaction(CONFIG_STORE_NAME, "readwrite");
    tx.objectStore(CONFIG_STORE_NAME).put(config, CONFIG_KEY);
    db.close();
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onabort = reject;
    });
  } catch {
    console.warn("[CRM push] Configuration cache unavailable.");
  }
}

async function loadConfigFromIndexedDb() {
  if (typeof indexedDB === "undefined") return null;
  try {
    const db = await openConfigDb();
    const request = db
      .transaction(CONFIG_STORE_NAME, "readonly")
      .objectStore(CONFIG_STORE_NAME)
      .get(CONFIG_KEY);
    db.close();
    return await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = reject;
    });
  } catch {
    return null;
  }
}

function initFirebaseMessaging(config) {
  if (messagingInitialized || !config || typeof firebase === "undefined")
    return;
  try {
    if (!firebase.apps?.length) firebase.initializeApp(config);
    const messaging = firebase.messaging();
    messaging.onBackgroundMessage((payload) => {
      // Firebase already displays messages containing a notification block.
      if (!payload || payload.notification)
        return notifyOpenTabsToRefresh(payload);
      return displayCrmPush(payload);
    });
    messagingInitialized = true;
  } catch (error) {
    console.warn("[CRM push] Using native push fallback.", error?.name);
  }
}

self.addEventListener("message", (event) => {
  const data = event.data;
  if (data?.type === "CRM_PUSH_READY")
    return event.ports?.[0]?.postMessage(messagingInitialized);
  if (data?.type !== "CRM_SET_FIREBASE_CONFIG" || !data.config) return;
  initFirebaseMessaging(data.config);
  event.waitUntil(saveConfigToIndexedDb(data.config));
});

const urlFirebaseConfig = extractFirebaseConfigFromUrl();
if (urlFirebaseConfig) {
  initFirebaseMessaging(urlFirebaseConfig);
  void saveConfigToIndexedDb(urlFirebaseConfig);
} else {
  void loadConfigFromIndexedDb().then(initFirebaseMessaging);
}
