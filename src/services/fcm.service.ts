import type {
  MessagePayload,
  Messaging,
  Unsubscribe,
} from "firebase/messaging";
import { API_BASE_URL, api } from "./api.js";
import { notificationService } from "./notification.service.js";
import {
  getFirebaseMessagingInstance,
  getFirebaseVapidKey,
  getFirebaseWebConfig,
  getMissingFirebaseEnvKeys,
  isFirebaseWebConfigured,
} from "../config/firebase.js";

const DEVICE_ID_STORAGE_KEY = "nueways_fcm_device_id";
const REGISTERED_TOKEN_STORAGE_KEY = "nueways_fcm_token";
const REGISTERED_USER_STORAGE_KEY = "nueways_fcm_user_id";
const REGISTERED_ORIGIN_STORAGE_KEY = "nueways_fcm_origin";
const OPT_OUT_STORAGE_KEY = "nueways_fcm_opt_out_user";
const OS_NOTIFY_DEDUP_STORAGE_KEY = "nueways_fcm_os_shown";
const TOKEN_REFRESH_THROTTLE_MS = 5 * 60 * 1000;

export interface PushEnvironmentInfo {
  supported: boolean;
  secureContext: boolean;
  firebaseConfigured: boolean;
  missingKeys: string[];
  permission: NotificationPermission | "unsupported";
  isIosDevice: boolean;
  isStandalonePwa: boolean;
  iosNeedsHomeScreenInstall: boolean;
  deviceId: string;
  deviceName: string;
  browser: string;
}

export type FcmSyncStatus =
  | "registered"
  | "opted_out"
  | "unconfigured"
  | "unsupported"
  | "permission_required"
  | "denied"
  | "failed";

export interface FcmSyncResult {
  status: FcmSyncStatus;
  token?: string;
  reason?: string;
}

export interface StoredDeviceRegistration {
  token: string | null;
  deviceId: string | null;
  userId: string | null;
  origin?: string | null;
}

const getSafeStorage = (): Storage | null => {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
};

export const getOrCreateBrowserDeviceId = (): string => {
  const storage = getSafeStorage();
  const existing = storage?.getItem(DEVICE_ID_STORAGE_KEY)?.trim();
  if (existing) {
    return existing;
  }

  const generated =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? `web-${crypto.randomUUID()}`
      : `web-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

  try {
    storage?.setItem(DEVICE_ID_STORAGE_KEY, generated);
  } catch {
    // Ignore storage write failures in private mode
  }
  return generated;
};

const detectBrowserLabel = (): string => {
  if (typeof navigator === "undefined" || !navigator.userAgent) {
    return "Web Browser";
  }
  const ua = navigator.userAgent;
  if (ua.includes("Edg/")) return "Microsoft Edge";
  if (ua.includes("OPR/") || ua.includes("Opera")) return "Opera";
  if (ua.includes("CriOS/")) return "Chrome iOS";
  if (ua.includes("FxiOS/")) return "Firefox iOS";
  if (ua.includes("Chrome/")) return "Google Chrome";
  if (ua.includes("Firefox/")) return "Mozilla Firefox";
  if (ua.includes("Safari/")) return "Safari";
  return "Web Browser";
};

const getBrowserDeviceName = (): string => {
  if (typeof navigator === "undefined" || !navigator.userAgent) {
    return "Neuways Web Client";
  }
  const ua = navigator.userAgent;
  const browser = detectBrowserLabel();

  const os = ua.includes("Windows")
    ? "Windows"
    : ua.includes("Mac OS")
      ? "macOS"
      : ua.includes("Android")
        ? "Android"
        : ua.includes("iPhone") || ua.includes("iPad")
          ? "iOS"
          : ua.includes("Linux")
            ? "Linux"
            : "Web";

  return `${browser} on ${os}`;
};

const buildServiceWorkerUrl = (): string | null => {
  const webConfig = getFirebaseWebConfig();
  if (!webConfig) {
    return null;
  }

  const params = new URLSearchParams();
  if (webConfig.apiKey) params.set("apiKey", String(webConfig.apiKey));
  if (webConfig.authDomain)
    params.set("authDomain", String(webConfig.authDomain));
  if (webConfig.projectId) params.set("projectId", String(webConfig.projectId));
  if (webConfig.storageBucket)
    params.set("storageBucket", String(webConfig.storageBucket));
  if (webConfig.messagingSenderId)
    params.set("messagingSenderId", String(webConfig.messagingSenderId));
  if (webConfig.appId) params.set("appId", String(webConfig.appId));

  return `/firebase-messaging-sw.js?${params.toString()}`;
};

// Shared root service worker for installation and authenticated push messaging.
let workerRegistration: Promise<ServiceWorkerRegistration> | null = null;

export const registerCrmServiceWorker =
  (): Promise<ServiceWorkerRegistration> => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
      return Promise.reject(new Error("Service workers unavailable"));
    }
    if (!workerRegistration) {
      workerRegistration = navigator.serviceWorker
        .register(buildServiceWorkerUrl() || "/firebase-messaging-sw.js", {
          scope: "/",
          updateViaCache: "none",
        })
        .catch((error) => {
          workerRegistration = null;
          throw error;
        });
    }
    return workerRegistration;
  };

class FcmClientService {
  private foregroundUnsubscribe: Unsubscribe | null = null;
  private swMessageHandlerBound = false;
  private lastRefreshCheckAt = 0;
  private inflightSync: Promise<FcmSyncResult> | null = null;
  private inflightSyncUserId: string | null = null;
  private registeredSessionKey: string | null = null;
  private recentToastIds = new Map<string, number>();

  isDeviceOptedOut(userId?: string | null): boolean {
    const storage = getSafeStorage();
    const optedOutVal = storage?.getItem(OPT_OUT_STORAGE_KEY)?.trim() || "";
    if (!optedOutVal) return false;
    if (optedOutVal === "global") return true;
    return userId ? optedOutVal === userId : true;
  }

  private setDeviceOptOut(userId?: string | null): void {
    const storage = getSafeStorage();
    try {
      storage?.setItem(OPT_OUT_STORAGE_KEY, userId ? userId.trim() : "global");
    } catch {
      // Ignore storage error
    }
  }

  clearDeviceOptOut(): void {
    const storage = getSafeStorage();
    try {
      storage?.removeItem(OPT_OUT_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
  }

  private acquireOsNotificationSlot(notificationId?: string | null): boolean {
    if (!notificationId) return true;
    const storage = getSafeStorage();
    const now = Date.now();
    try {
      if (storage) {
        const raw = storage.getItem(OS_NOTIFY_DEDUP_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as { id?: string; ts?: number };
          if (parsed?.id === notificationId && parsed.ts && now - parsed.ts < 20_000) {
            return false;
          }
        }
        storage.setItem(
          OS_NOTIFY_DEDUP_STORAGE_KEY,
          JSON.stringify({ id: notificationId, ts: now }),
        );
      }
    } catch {
      // Ignore storage failures
    }
    return true;
  }

  private async handleIncomingPush(
    payload: {
      notification?: { title?: string; body?: string };
      data?: Record<string, string>;
      fcmOptions?: { link?: string };
    },
    source: "foreground_sdk" | "service_worker",
  ): Promise<void> {
    if (typeof window === "undefined") return;

    window.dispatchEvent(new CustomEvent("crm:notification-refresh"));

    const data = payload?.data || {};
    const title = payload?.notification?.title || data.title || "Neuways CRM";
    const body = payload?.notification?.body || data.body || "";
    const rawLink = data.link || payload?.fcmOptions?.link || "/notifications";
    const link =
      typeof rawLink === "string" && rawLink.startsWith("/") ? rawLink : "/notifications";
    const notificationId = data.notificationId || null;

    if (notificationId) {
      const nowMs = Date.now();
      const lastSeenMs = this.recentToastIds.get(notificationId) || 0;
      if (nowMs - lastSeenMs < 15_000) {
        return;
      }
      this.recentToastIds.set(notificationId, nowMs);
      if (this.recentToastIds.size > 50) {
        const cutoff = nowMs - 60_000;
        for (const [k, ts] of this.recentToastIds.entries()) {
          if (ts < cutoff) this.recentToastIds.delete(k);
        }
      }
      void notificationService.acknowledgeDelivery(notificationId, "DEVICE_RECEIVED", {
        deviceId: getOrCreateBrowserDeviceId(),
        platform: "web",
      });
    }

    const isActivelyFocused =
      typeof document !== "undefined" &&
      document.visibilityState === "visible" &&
      (typeof document.hasFocus !== "function" || document.hasFocus());

    if (isActivelyFocused) {
      window.dispatchEvent(
        new CustomEvent("crm:push-toast", {
          detail: { title, body, link, notificationId },
        }),
      );
      return;
    }

    // Browser open behind another desktop app or minimized: trigger single OS notification
    if (
      source === "foreground_sdk" &&
      this.getNotificationPermission() === "granted" &&
      "serviceWorker" in navigator &&
      this.acquireOsNotificationSlot(notificationId)
    ) {
      try {
        const reg = await navigator.serviceWorker.ready;
        if (reg && typeof reg.showNotification === "function") {
          const osNotifyOptions: NotificationOptions & { renotify?: boolean } = {
            body: body || "You have a new CRM notification.",
            icon: data.icon || "/pwa-192x192.png",
            badge: data.badge || "/notification-badge.png",
            tag: (notificationId ? `crm_${notificationId}` : "") || data.tag || "crm_notification",
            renotify: true,
            data: { link, notificationId: notificationId || "", type: data.type || "" },
          };
          await reg.showNotification(title, osNotifyOptions);
          if (notificationId) {
            void notificationService.acknowledgeDelivery(notificationId, "DISPLAY_REQUESTED", {
              deviceId: getOrCreateBrowserDeviceId(),
              platform: "web",
            });
          }
        }
      } catch {
        // Fallback non-fatal if OS notification throttled
      }
    }
  }

  isSecurePushOrigin(): boolean {
    if (typeof window === "undefined") return false;
    if (window.isSecureContext) return true;
    const host = window.location?.hostname || "";
    return host === "localhost" || host === "127.0.0.1";
  }

  isBrowserPushSupported(): boolean {
    return (
      typeof window !== "undefined" &&
      typeof navigator !== "undefined" &&
      "Notification" in window &&
      "serviceWorker" in navigator
    );
  }

  getPushEnvironmentInfo(): PushEnvironmentInfo {
    const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
    const isIosDevice =
      /iPhone|iPad|iPod/i.test(ua) ||
      (typeof navigator !== "undefined" &&
        navigator.platform === "MacIntel" &&
        navigator.maxTouchPoints > 1);
    const navStandalone =
      typeof navigator !== "undefined" &&
      Boolean((navigator as { standalone?: boolean }).standalone);
    const displayStandalone =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(display-mode: standalone)").matches;
    const isStandalonePwa = navStandalone || displayStandalone;
    const permission = this.getNotificationPermission();

    return {
      supported: this.isBrowserPushSupported(),
      secureContext: this.isSecurePushOrigin(),
      firebaseConfigured: isFirebaseWebConfigured(),
      missingKeys: getMissingFirebaseEnvKeys(),
      permission,
      isIosDevice,
      isStandalonePwa,
      iosNeedsHomeScreenInstall: isIosDevice && !isStandalonePwa,
      deviceId: getOrCreateBrowserDeviceId(),
      deviceName: getBrowserDeviceName(),
      browser: detectBrowserLabel(),
    };
  }

  private pushConfigToServiceWorker(registration: ServiceWorkerRegistration): void {
    const config = getFirebaseWebConfig();
    if (!config) return;
    const targetWorker =
      registration.active || registration.waiting || registration.installing;
    if (targetWorker && typeof targetWorker.postMessage === "function") {
      targetWorker.postMessage({
        type: "CRM_SET_FIREBASE_CONFIG",
        config,
      });
    }
  }

  getNotificationPermission(): NotificationPermission | "unsupported" {
    if (!this.isSecurePushOrigin() || !this.isBrowserPushSupported()) {
      return "unsupported";
    }
    return window.Notification.permission;
  }

  getStoredDeviceRegistration(): StoredDeviceRegistration {
    const storage = getSafeStorage();
    return {
      token: storage?.getItem(REGISTERED_TOKEN_STORAGE_KEY)?.trim() || null,
      deviceId: storage?.getItem(DEVICE_ID_STORAGE_KEY)?.trim() || null,
      userId: storage?.getItem(REGISTERED_USER_STORAGE_KEY)?.trim() || null,
      origin: storage?.getItem(REGISTERED_ORIGIN_STORAGE_KEY)?.trim() || null,
    };
  }

  private saveRegisteredDeviceState(
    userId: string,
    token: string,
    origin?: string | null,
  ): void {
    const storage = getSafeStorage();
    try {
      storage?.setItem(REGISTERED_TOKEN_STORAGE_KEY, token);
      storage?.setItem(REGISTERED_USER_STORAGE_KEY, userId);
      if (origin) {
        storage?.setItem(REGISTERED_ORIGIN_STORAGE_KEY, origin);
      }
    } catch {
      // Ignore storage write failure
    }
    this.registeredSessionKey = `${userId}:${token}:${origin || ""}`;
  }

  private clearStoredTokenState(): void {
    const storage = getSafeStorage();
    try {
      storage?.removeItem(REGISTERED_TOKEN_STORAGE_KEY);
      storage?.removeItem(REGISTERED_USER_STORAGE_KEY);
      storage?.removeItem(REGISTERED_ORIGIN_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
    this.registeredSessionKey = null;
    this.lastRefreshCheckAt = 0;
  }

  private tearDownListeners(): void {
    if (this.foregroundUnsubscribe) {
      try {
        this.foregroundUnsubscribe();
      } catch {
        // Ignore unsubscribe error
      }
      this.foregroundUnsubscribe = null;
    }
  }

  private attachServiceWorkerMessageListener(): void {
    if (
      this.swMessageHandlerBound ||
      typeof window === "undefined" ||
      typeof navigator === "undefined" ||
      !("serviceWorker" in navigator)
    ) {
      return;
    }

    this.swMessageHandlerBound = true;
    navigator.serviceWorker.addEventListener(
      "message",
      (event: MessageEvent) => {
        const payload = event.data as {
          type?: string;
          link?: string;
          notificationId?: string;
          isFirebaseMessaging?: boolean;
          messageType?: string;
          fcmOptions?: { link?: string };
        } | null;

        if (!payload || typeof payload !== "object") {
          return;
        }

        if (payload.type === "CRM_PUSH_RECEIVED") {
          const swPayload = (payload as { payload?: { notification?: { title?: string; body?: string }; data?: Record<string, string>; fcmOptions?: { link?: string } } }).payload;
          if (swPayload) {
            void this.handleIncomingPush(swPayload, "service_worker");
          } else {
            window.dispatchEvent(new CustomEvent("crm:notification-refresh"));
          }
        } else if (
          payload.type === "FCM_NAVIGATE" &&
          typeof payload.link === "string"
        ) {
          if (payload.notificationId) {
            void notificationService.markAsClicked(payload.notificationId);
          }
          const cleanLink = payload.link.trim();
          if (cleanLink.startsWith("/")) {
            window.dispatchEvent(
              new CustomEvent("crm:navigate", { detail: { path: cleanLink } }),
            );
          }
        } else if (
          payload.isFirebaseMessaging &&
          payload.messageType === "notification-clicked" &&
          typeof payload.fcmOptions?.link === "string"
        ) {
          const cleanLink = payload.fcmOptions.link.trim();
          if (cleanLink.startsWith("/")) {
            window.dispatchEvent(
              new CustomEvent("crm:navigate", { detail: { path: cleanLink } }),
            );
          }
        }
      },
    );
  }

  private async setupForegroundListener(messaging: Messaging): Promise<void> {
    this.tearDownListeners();
    try {
      const { onMessage } = await import("firebase/messaging");
      this.foregroundUnsubscribe = onMessage(
        messaging,
        (payload: MessagePayload) => {
          void this.handleIncomingPush(payload as {
            notification?: { title?: string; body?: string };
            data?: Record<string, string>;
            fcmOptions?: { link?: string };
          }, "foreground_sdk");
        },
      );
    } catch {
      // Non-fatal if foreground messaging fails to bind
    }
  }

  /**
   * Registers/syncs this browser's FCM token for the authenticated CRM user.
   * Safe no-op when unconfigured, unsupported, or permission not yet granted.
   */
  async syncAuthenticatedDevice(
    userId: string,
    options?: { requestPermission?: boolean; forceRefresh?: boolean },
  ): Promise<FcmSyncResult> {
    if (!userId || userId === "demo-agent") {
      return {
        status: "unsupported",
        reason: "Demo or unauthenticated session",
      };
    }

    if (options?.requestPermission) {
      this.clearDeviceOptOut();
    } else if (this.isDeviceOptedOut(userId)) {
      return {
        status: "opted_out",
        reason: "Push notifications are disabled on this device. Enable anytime in Notifications settings.",
      };
    }

    if (!this.isSecurePushOrigin()) {
      return {
        status: "unsupported",
        reason: "HTTPS secure context is required for web push notifications",
      };
    }

    if (!this.isBrowserPushSupported()) {
      return {
        status: "unsupported",
        reason: "Push notifications unavailable in this environment",
      };
    }

    if (!isFirebaseWebConfigured()) {
      return {
        status: "unconfigured",
        reason: "Firebase Web SDK config variables not set",
      };
    }

    if (
      this.inflightSync &&
      this.inflightSyncUserId === userId &&
      !options?.requestPermission &&
      !options?.forceRefresh
    ) {
      return this.inflightSync;
    }

    const syncWork = (async (): Promise<FcmSyncResult> => {
      try {
        let permission = window.Notification.permission;
        if (permission === "default" && options?.requestPermission) {
          permission = await window.Notification.requestPermission();
        }

        if (permission === "denied") {
          return {
            status: "denied",
            reason: "Notification permission blocked in browser",
          };
        }
        if (permission !== "granted") {
          return {
            status: "permission_required",
            reason: "Awaiting notification permission",
          };
        }

        const swUrl = buildServiceWorkerUrl();
        const vapidKey = getFirebaseVapidKey();
        if (!swUrl || !vapidKey) {
          return { status: "unconfigured" };
        }

        this.attachServiceWorkerMessageListener();

        const registration = await registerCrmServiceWorker();
        await registration.update().catch(() => undefined);
        await navigator.serviceWorker.ready;
        this.pushConfigToServiceWorker(registration);

        const messaging = await getFirebaseMessagingInstance();
        if (!messaging) {
          return {
            status: "unsupported",
            reason: "Firebase Messaging unsupported in browser",
          };
        }

        await this.setupForegroundListener(messaging);

        const { getToken } = await import("firebase/messaging");
        const fcmToken = await getToken(messaging, {
          vapidKey,
          serviceWorkerRegistration: registration,
        });

        if (!fcmToken) {
          return {
            status: "failed",
            reason: "Firebase failed to return a registration token",
          };
        }

        const stored = this.getStoredDeviceRegistration();
        const currentOrigin =
          typeof window !== "undefined" ? window.location.origin : "";
        const sessionKey = `${userId}:${fcmToken}:${currentOrigin}`;
        const alreadyRegisteredForUser =
          !options?.forceRefresh &&
          stored.token === fcmToken &&
          stored.userId === userId &&
          Boolean(stored.origin) &&
          stored.origin === currentOrigin &&
          this.registeredSessionKey === sessionKey;

        if (!alreadyRegisteredForUser) {
          const deviceId = getOrCreateBrowserDeviceId();
          const deviceName = getBrowserDeviceName();
          const browser = detectBrowserLabel();
          const ok = await notificationService.registerDeviceToken({
            token: fcmToken,
            platform: "web",
            deviceId,
            deviceName,
            browser,
            origin: currentOrigin || undefined,
          });

          if (!ok) {
            return {
              status: "failed",
              reason: "Backend device registration failed",
            };
          }
          this.saveRegisteredDeviceState(userId, fcmToken, currentOrigin);
        }

        this.lastRefreshCheckAt = Date.now();
        return { status: "registered", token: fcmToken };
      } catch (err: unknown) {
        return {
          status: "failed",
          reason:
            err instanceof Error
              ? err.message
              : "Failed initializing web push notifications",
        };
      } finally {
        if (this.inflightSyncUserId === userId) {
          this.inflightSync = null;
          this.inflightSyncUserId = null;
        }
      }
    })();

    this.inflightSyncUserId = userId;
    this.inflightSync = syncWork;
    return syncWork;
  }

  /**
   * Throttled check on tab focus/visibility to catch rotated FCM tokens and re-register cleanly.
   */
  async refreshTokenIfNeeded(userId: string): Promise<void> {
    if (!userId || userId === "demo-agent") return;
    if (this.isDeviceOptedOut(userId)) return;
    if (this.getNotificationPermission() !== "granted") return;
    if (!isFirebaseWebConfigured()) return;

    const now = Date.now();
    if (now - this.lastRefreshCheckAt < TOKEN_REFRESH_THROTTLE_MS) {
      return;
    }

    await this.syncAuthenticatedDevice(userId, { requestPermission: false });
  }

  /**
   * Explicitly disables push notifications for this browser device while keeping user logged in.
   */
  async disableCurrentDevice(): Promise<boolean> {
    const stored = this.getStoredDeviceRegistration();
    this.setDeviceOptOut(stored.userId);
    const ok = await notificationService.unregisterDeviceToken({
      token: stored.token || undefined,
      deviceId: stored.deviceId || getOrCreateBrowserDeviceId(),
    });
    this.tearDownListeners();
    this.clearStoredTokenState();
    return ok;
  }

  /**
   * Unregisters the current browser's FCM token using a captured auth token before client state clears.
   * Returns captured device identifiers so POST /auth/logout can also perform backup cleanup.
   */
  cleanupOnLogout(capturedAccessToken?: string | null): {
    deviceToken?: string;
    deviceId?: string;
  } {
    const stored = this.getStoredDeviceRegistration();
    const deviceToken = stored.token || undefined;
    const deviceId = stored.deviceId || undefined;

    this.tearDownListeners();
    this.clearStoredTokenState();

    if (deviceToken || deviceId) {
      const tokenToUse =
        capturedAccessToken !== undefined
          ? capturedAccessToken
          : api.getToken();
      const params = new URLSearchParams();
      if (deviceToken) params.set("token", deviceToken);
      if (deviceId) params.set("deviceId", deviceId);

      if (typeof fetch === "function") {
        fetch(
          `${API_BASE_URL}/notifications/unregister-device?${params.toString()}`,
          {
            method: "DELETE",
            headers: {
              ...(tokenToUse ? { Authorization: `Bearer ${tokenToUse}` } : {}),
            },
            credentials: "include",
            keepalive: true,
          },
        ).catch(() => undefined);
      }

      // Also revoke local Firebase Web SDK token cache in background when configured
      if (this.isBrowserPushSupported() && isFirebaseWebConfigured()) {
        void getFirebaseMessagingInstance()
          .then(async (messaging) => {
            if (!messaging) return;
            const { deleteToken } = await import("firebase/messaging");
            await deleteToken(messaging).catch(() => undefined);
          })
          .catch(() => undefined);
      }
    }

    return {
      ...(deviceToken ? { deviceToken } : {}),
      ...(deviceId ? { deviceId } : {}),
    };
  }
}

export const fcmService = new FcmClientService();
