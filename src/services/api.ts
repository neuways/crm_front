/**
 * Nueways CRM - Central HTTP API Client
 *
 * Provides type-safe request execution, single-flight transparent access token refresh,
 * cross-tab session synchronization, short-TTL read caching for static metadata,
 * and network resilience error handling without false logouts.
 */

import { ApiResponse } from "../types/enquiry.types.js";
import { UserProfile } from "../types/auth.types.js";

export const API_BASE_URL =
  (typeof import.meta !== "undefined" &&
    (import.meta.env?.VITE_API_BASE_URL || import.meta.env?.VITE_API_URL)) ||
  "/api/v1";

const AUTH_SYNC_CHANNEL = "nueways_auth_sync";
const REFRESH_ATTEMPT_STORAGE_KEY = "nueways_refresh_attempt";
const REFRESH_ATTEMPT_TTL_MS = 5 * 60_000;
const REFRESH_LEAD_WINDOW_MS = 60_000;
export const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;
export const AUTH_REQUEST_TIMEOUT_MS = 30_000;
export const UPLOAD_REQUEST_TIMEOUT_MS = 60_000;
export const EXPORT_REQUEST_TIMEOUT_MS = 60_000;
const RESUME_REFRESH_DEBOUNCE_MS = 2_000;

interface RequestExecutionSignal {
  signal: AbortSignal;
  didTimeout: () => boolean;
  wasExternallyAborted: () => boolean;
  cleanup: () => void;
}

const createBoundedAbortSignal = (
  timeoutMs: number,
  externalSignal?: AbortSignal,
): RequestExecutionSignal => {
  const controller = new AbortController();
  let timedOut = false;
  let externallyAborted = Boolean(externalSignal?.aborted);

  const onExternalAbort = () => {
    externallyAborted = true;
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  const effectiveTimeout =
    Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_REQUEST_TIMEOUT_MS;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error("RequestTimeout"));
  }, effectiveTimeout);

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    wasExternallyAborted: () => externallyAborted && !timedOut,
    cleanup: () => {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener("abort", onExternalAbort);
      }
    },
  };
};

const isAbortError = (err: unknown): boolean => {
  return (
    Boolean(err) &&
    typeof err === "object" &&
    ((err as { name?: string }).name === "AbortError" ||
      (err as { message?: string }).message === "RequestTimeout")
  );
};

export const RATE_LIMIT_FRIENDLY_MESSAGE =
  "Too many requests. Please wait before trying again.";
const DEFAULT_RATE_LIMIT_COOLDOWN_SEC = 15;
const MAX_RATE_LIMIT_COOLDOWN_SEC = 120;

export const parseRetryAfterSeconds = (
  headers?: Headers | null,
  bodyRetryAfterSeconds?: unknown,
): number | undefined => {
  if (
    typeof bodyRetryAfterSeconds === "number" &&
    Number.isFinite(bodyRetryAfterSeconds) &&
    bodyRetryAfterSeconds > 0
  ) {
    return Math.min(3600, Math.max(1, Math.ceil(bodyRetryAfterSeconds)));
  }

  const rawHeader = headers?.get?.("Retry-After") || headers?.get?.("retry-after");
  if (!rawHeader) return undefined;
  const trimmed = rawHeader.trim();
  if (!trimmed) return undefined;

  if (/^\d+$/.test(trimmed)) {
    const secs = parseInt(trimmed, 10);
    return Number.isFinite(secs) && secs > 0
      ? Math.min(3600, Math.max(1, secs))
      : undefined;
  }

  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    const diffSec = Math.ceil((dateMs - Date.now()) / 1000);
    return diffSec > 0 ? Math.min(3600, diffSec) : 1;
  }
  return undefined;
};

interface AuthSyncMessage {
  type: "TOKEN_REFRESHED" | "LOGOUT" | "LOGIN" | "RATE_LIMIT_COOLDOWN";
  token?: string | null;
  user?: UserProfile | null;
  userId?: string | null;
  refreshedAt?: number;
  cooldownKey?: string;
  cooldownUntilMs?: number;
  sentAt?: number;
  eventSeq?: number;
  eventId?: string;
  sessionId?: string | null;
  senderId?: string;
}

export type RefreshOutcome =
  | { status: "refreshed"; token: string | null; user?: UserProfile }
  | { status: "unauthorized"; errorCode?: string; requestId?: string }
  | {
      status: "transient_error";
      statusCode: number;
      error: string;
      message: string;
      retryAfterSeconds?: number;
      requestId?: string;
    };

export type BootstrapOutcome =
  | { status: "authenticated"; token: string; user: UserProfile; renewed: boolean }
  | { status: "unsupported" }
  | { status: "unauthorized"; errorCode?: string; requestId?: string }
  | {
      status: "transient_error";
      statusCode: number;
      error: string;
      message: string;
      retryAfterSeconds?: number;
      requestId?: string;
    };

interface ParsedResponseBody {
  success?: boolean;
  error?: string;
  message?: string;
  data?: Record<string, unknown>;
  isDuplicate?: boolean;
  duplicateType?: ApiResponse<unknown>["duplicateType"];
  isRedFlag?: boolean;
  previousEnquiry?: ApiResponse<unknown>["previousEnquiry"];
  [key: string]: unknown;
}

interface CacheEntry<T> {
  expiresAt: number;
  value: ApiResponse<T>;
}

const decodeJwtExpMs = (token: string): number | null => {
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  try {
    const base64Url = parts[1];
    const base64 = base64Url
      .replace(/-/g, "+")
      .replace(/_/g, "/")
      .padEnd(Math.ceil(base64Url.length / 4) * 4, "=");
    const jsonStr = typeof atob === "function" ? atob(base64) : "";
    if (!jsonStr) return null;

    const payload = JSON.parse(jsonStr) as { exp?: unknown };
    return typeof payload.exp === "number" && Number.isFinite(payload.exp)
      ? payload.exp * 1000
      : null;
  } catch {
    return null;
  }
};

const isAuthBypassEndpoint = (endpoint: string): boolean => {
  return (
    endpoint.includes("/auth/login") ||
    endpoint.includes("/auth/refresh") ||
    endpoint.includes("/auth/session") ||
    endpoint.includes("/auth/logout")
  );
};

class ApiClient {
  private onUnauthorizedHandler?: (context?: {
    authEpoch: number;
    tokenSnapshot: string | null;
  }) => void;
  private onSessionRefreshedHandler?: (
    token: string | null,
    user?: UserProfile,
  ) => void;
  private onRemoteLogoutHandler?: () => void;
  private onRemoteLoginHandler?: (
    token: string | null,
    user?: UserProfile | null,
  ) => void;

  private inMemoryToken: string | null = null;
  private inMemoryUser: UserProfile | null = null;
  private authEpoch = 0;
  private tokenGeneration = 0;
  private inflightGets = new Map<string, Promise<ApiResponse<unknown>>>();
  private shortCache = new Map<string, CacheEntry<unknown>>();
  private rateLimitCooldownUntil = new Map<string, number>();
  private rateLimitHitCounts = new Map<string, number>();
  private refreshPromise: Promise<RefreshOutcome> | null = null;
  private refreshPromiseEpoch = -1;
  private lastRefreshTimestamp = 0;
  private lastRefreshedFromBroadcastAt = 0;
  private lastRefreshEpoch = -1;
  private lastResumeCheckAt = 0;
  private lastLoginAt = 0;
  private lastLogoutAt = 0;
  private lastLifecycleAt = 0;
  private lastLifecycleSeq = 0;
  private lastLifecycleType: "LOGIN" | "LOGOUT" | null = null;
  private localEventSeq = 0;
  private eventIdCounter = 0;
  private activeSessionId: string | null = null;
  private lastLoggedOutSessionId: string | null = null;
  private seenAuthEventIds = new Set<string>();
  private needsSessionRevalidation = false;
  private pendingRotationAttempt: { id: string; createdAt: number } | null = null;
  private authChannel: BroadcastChannel | null = null;
  private readonly tabId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

  constructor() {
    this.initBroadcastChannel();
  }

  private initBroadcastChannel(): void {
    if (typeof BroadcastChannel === "undefined") {
      return;
    }

    try {
      this.authChannel = new BroadcastChannel(AUTH_SYNC_CHANNEL);
      (this.authChannel as unknown as { unref?: () => void }).unref?.();
      this.authChannel.onmessage = (event: MessageEvent<AuthSyncMessage>) => {
        const msg = event?.data;
        if (!msg || msg.senderId === this.tabId) return;

        if (msg.type === "TOKEN_REFRESHED") {
          if (this.rememberEventId(msg.eventId)) return;
          const incomingExp = msg.token ? decodeJwtExpMs(msg.token) : null;
          if (incomingExp !== null && incomingExp <= Date.now()) {
            return;
          }
          const refreshAt =
            typeof msg.refreshedAt === "number" ? msg.refreshedAt : undefined;
          if (
            this.lastLogoutAt > 0 &&
            (refreshAt === undefined || refreshAt <= this.lastLogoutAt)
          ) {
            return;
          }
          if (
            this.lastLoginAt > 0 &&
            typeof refreshAt === "number" &&
            refreshAt < this.lastLoginAt
          ) {
            return;
          }
          if (
            msg.sessionId &&
            this.lastLoggedOutSessionId &&
            msg.sessionId === this.lastLoggedOutSessionId
          ) {
            return;
          }
          if (
            msg.sessionId &&
            this.activeSessionId &&
            msg.sessionId !== this.activeSessionId
          ) {
            return;
          }
          if (
            this.inMemoryUser?.id &&
            msg.user?.id &&
            msg.user.id !== this.inMemoryUser.id
          ) {
            return;
          }
          this.inMemoryToken = msg.token ?? null;
          this.tokenGeneration += 1;
          if (msg.user) {
            this.inMemoryUser = msg.user;
          }
          if (msg.sessionId && !this.activeSessionId) {
            this.activeSessionId = msg.sessionId;
          }
          this.lastRefreshedFromBroadcastAt = refreshAt || Date.now();
          this.lastRefreshTimestamp = this.lastRefreshedFromBroadcastAt;
          this.lastRefreshEpoch = this.authEpoch;
          this.inflightGets.clear();
          this.onSessionRefreshedHandler?.(
            this.inMemoryToken,
            msg.user ?? undefined,
          );
        } else if (msg.type === "LOGIN") {
          if (this.rememberEventId(msg.eventId)) return;
          if (
            this.activeSessionId &&
            msg.sessionId &&
            msg.sessionId === this.activeSessionId &&
            this.inMemoryToken === (msg.token ?? null)
          ) {
            return;
          }
          const eventAt =
            typeof msg.sentAt === "number"
              ? msg.sentAt
              : typeof msg.refreshedAt === "number"
                ? msg.refreshedAt
                : undefined;
          const order = this.compareLifecycleOrder(eventAt, msg.eventSeq);
          if (order !== "newer") {
            if (order === "ambiguous") {
              this.needsSessionRevalidation = true;
            }
            return;
          }
          const acceptedAt = eventAt ?? Date.now();
          this.lastLifecycleAt = acceptedAt;
          this.lastLifecycleSeq =
            typeof msg.eventSeq === "number"
              ? Math.max(this.lastLifecycleSeq, msg.eventSeq)
              : this.lastLifecycleSeq;
          this.localEventSeq = Math.max(this.localEventSeq, this.lastLifecycleSeq);
          this.lastLifecycleType = "LOGIN";
          this.lastLoginAt = acceptedAt;
          this.lastLogoutAt = 0;
          this.activeSessionId = msg.sessionId ?? null;
          this.lastLoggedOutSessionId = null;
          this.needsSessionRevalidation = false;
          this.authEpoch += 1;
          this.inMemoryToken = msg.token ?? null;
          this.tokenGeneration += 1;
          this.inMemoryUser = msg.user ?? null;
          this.refreshPromise = null;
          this.refreshPromiseEpoch = -1;
          this.bootstrapPromise = null;
          this.bootstrapPromiseEpoch = -1;
          this.lastRefreshTimestamp = 0;
          this.lastRefreshedFromBroadcastAt = 0;
          this.lastRefreshEpoch = -1;
          this.clearSessionAuthCooldowns();
          this.inflightGets.clear();
          this.shortCache.clear();
          this.onRemoteLoginHandler?.(this.inMemoryToken, msg.user);
        } else if (msg.type === "LOGOUT") {
          if (this.rememberEventId(msg.eventId)) return;
          if (
            this.lastLifecycleType === "LOGOUT" &&
            !this.inMemoryToken &&
            !this.inMemoryUser &&
            (!msg.sessionId || msg.sessionId === this.lastLoggedOutSessionId)
          ) {
            return;
          }
          if (
            msg.sessionId &&
            this.activeSessionId &&
            msg.sessionId !== this.activeSessionId
          ) {
            return;
          }
          if (
            msg.userId &&
            this.inMemoryUser?.id &&
            msg.userId !== this.inMemoryUser.id
          ) {
            this.logSessionEvent("cross_tab_logout_ignored", {
              requestId: this.createCorrelationId(),
              errorCode: "UserIdMismatch",
              source: "broadcast",
              trigger: "broadcast_logout",
            });
            return;
          }
          this.logSessionEvent("cross_tab_logout", {
            requestId: this.createCorrelationId(),
            source: "broadcast",
            trigger: "broadcast_logout",
          });
          const eventAt =
            typeof msg.sentAt === "number" ? msg.sentAt : undefined;
          const order = this.compareLifecycleOrder(eventAt, msg.eventSeq);
          if (order !== "newer") {
            if (order === "ambiguous") {
              this.needsSessionRevalidation = true;
            }
            return;
          }
          const acceptedAt = eventAt ?? Date.now();
          this.lastLifecycleAt = acceptedAt;
          this.lastLifecycleSeq =
            typeof msg.eventSeq === "number"
              ? Math.max(this.lastLifecycleSeq, msg.eventSeq)
              : this.lastLifecycleSeq;
          this.localEventSeq = Math.max(this.localEventSeq, this.lastLifecycleSeq);
          this.lastLifecycleType = "LOGOUT";
          this.lastLogoutAt = acceptedAt;
          this.lastLoggedOutSessionId =
            msg.sessionId ?? this.activeSessionId ?? null;
          this.activeSessionId = null;
          this.needsSessionRevalidation = false;
          this.clearPendingRotationAttempt();
          this.authEpoch += 1;
          this.inMemoryToken = null;
          this.tokenGeneration += 1;
          this.inMemoryUser = null;
          this.refreshPromise = null;
          this.refreshPromiseEpoch = -1;
          this.bootstrapPromise = null;
          this.bootstrapPromiseEpoch = -1;
          this.lastRefreshTimestamp = 0;
          this.lastRefreshedFromBroadcastAt = 0;
          this.lastRefreshEpoch = -1;
          this.clearSessionAuthCooldowns();
          this.inflightGets.clear();
          this.shortCache.clear();
          this.onRemoteLogoutHandler?.();
        } else if (
          msg.type === "RATE_LIMIT_COOLDOWN" &&
          typeof msg.cooldownKey === "string" &&
          msg.cooldownKey.startsWith("/") &&
          typeof msg.cooldownUntilMs === "number"
        ) {
          if (
            msg.sessionId &&
            this.activeSessionId &&
            msg.sessionId !== this.activeSessionId
          ) {
            return;
          }
          if (
            msg.sessionId &&
            this.lastLoggedOutSessionId &&
            msg.sessionId === this.lastLoggedOutSessionId
          ) {
            return;
          }
          if (
            this.lastLogoutAt > 0 &&
            typeof msg.sentAt === "number" &&
            msg.sentAt <= this.lastLogoutAt
          ) {
            return;
          }
          if (
            this.lastLoginAt > 0 &&
            typeof msg.sentAt === "number" &&
            msg.sentAt < this.lastLoginAt
          ) {
            return;
          }
          const nowMs = Date.now();
          const maxAllowedUntilMs = nowMs + 3600 * 1000;
          if (msg.cooldownUntilMs > nowMs) {
            const boundedUntilMs = Math.min(msg.cooldownUntilMs, maxAllowedUntilMs);
            const existingUntil = this.rateLimitCooldownUntil.get(msg.cooldownKey) || 0;
            if (boundedUntilMs > existingUntil) {
              if (
            msg.cooldownKey === "/auth/me" ||
            msg.cooldownKey === "/auth/refresh" ||
            msg.cooldownKey === "/auth/session"
          ) {
                this.logSessionEvent("rate_limit_broadcast", {
                  path: msg.cooldownKey,
                  status: 429,
                  retryAfterSeconds: Math.max(1, Math.ceil((boundedUntilMs - nowMs) / 1000)),
                  source: "broadcast",
                });
              }
              this.rateLimitCooldownUntil.set(msg.cooldownKey, boundedUntilMs);
            }
          }
        }
      };
    } catch {
      this.authChannel = null;
    }
  }

  private postAuthSync(msg: Omit<AuthSyncMessage, "senderId">): void {
    if (!this.authChannel) return;
    try {
      this.authChannel.postMessage({ ...msg, senderId: this.tabId });
    } catch {
      // Ignore BroadcastChannel serialization errors cleanly
    }
  }

  private logSessionEvent(
    event: string,
    detail: {
      path?: string;
      status?: number;
      retryAfterSeconds?: number;
      source?: "local" | "network" | "broadcast";
      trigger?: string;
      errorCode?: string;
      requestId?: string;
    },
  ): void {
    const safePayload = {
      event,
      ...(detail.requestId ? { requestId: detail.requestId } : {}),
      ...(detail.path ? { path: this.normalizeCooldownKey(detail.path) } : {}),
      ...(detail.status !== undefined ? { status: detail.status } : {}),
      ...(detail.errorCode ? { errorCode: detail.errorCode } : {}),
      ...(detail.retryAfterSeconds !== undefined
        ? { retryAfterSeconds: detail.retryAfterSeconds }
        : {}),
      ...(detail.source ? { source: detail.source } : {}),
      ...(detail.trigger ? { trigger: detail.trigger } : {}),
      ts: new Date().toISOString(),
    };
    if (
      event === "rate_limit_network" ||
      event === "rate_limit_local" ||
      event === "rate_limit_broadcast" ||
      event === "refresh_conflict" ||
      event === "refresh_timeout" ||
      event === "refresh_unauthorized" ||
      event === "refresh_server_error" ||
      event === "network_error" ||
      event === "cross_tab_logout"
    ) {
      console.warn("[CRM session]", safePayload);
    } else {
      console.info("[CRM session]", safePayload);
    }
  }

  private createCorrelationId(): string {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }

  private getOrCreatePendingRotationAttempt(): string {
    const now = Date.now();
    if (
      this.pendingRotationAttempt &&
      now - this.pendingRotationAttempt.createdAt <= REFRESH_ATTEMPT_TTL_MS
    ) {
      return this.pendingRotationAttempt.id;
    }

    try {
      if (typeof window !== "undefined" && window.sessionStorage) {
        const raw = window.sessionStorage.getItem(REFRESH_ATTEMPT_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as { id?: unknown; createdAt?: unknown };
          if (
            typeof parsed?.id === "string" &&
            /^[A-Za-z0-9._-]{16,128}$/.test(parsed.id) &&
            typeof parsed?.createdAt === "number" &&
            now - parsed.createdAt <= REFRESH_ATTEMPT_TTL_MS
          ) {
            this.pendingRotationAttempt = { id: parsed.id, createdAt: parsed.createdAt };
            return parsed.id;
          }
        }
      }
    } catch {
      // Ignore storage access errors
    }

    const id =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? `rt-${crypto.randomUUID()}`
        : `rt-${now.toString(36)}-${Math.random().toString(36).slice(2, 14)}-${Math.random().toString(36).slice(2, 10)}`;
    this.pendingRotationAttempt = { id, createdAt: now };
    return id;
  }

  private persistPendingRotationAttempt(): void {
    if (!this.pendingRotationAttempt) return;
    try {
      if (typeof window !== "undefined" && window.sessionStorage) {
        window.sessionStorage.setItem(
          REFRESH_ATTEMPT_STORAGE_KEY,
          JSON.stringify(this.pendingRotationAttempt),
        );
      }
    } catch {
      // Ignore storage errors (private mode / SSR)
    }
  }

  private clearPendingRotationAttempt(): void {
    this.pendingRotationAttempt = null;
    try {
      if (typeof window !== "undefined" && window.sessionStorage) {
        window.sessionStorage.removeItem(REFRESH_ATTEMPT_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }

  private createEventId(): string {
    return `${this.tabId}-${++this.eventIdCounter}-${Math.random().toString(36).slice(2, 8)}`;
  }

  private createSessionId(): string {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  }

  private rememberEventId(eventId?: string): boolean {
    if (!eventId || typeof eventId !== "string") return false;
    if (this.seenAuthEventIds.has(eventId)) return true;
    this.seenAuthEventIds.add(eventId);
    if (this.seenAuthEventIds.size > 200) {
      const oldest = this.seenAuthEventIds.values().next().value;
      if (oldest) this.seenAuthEventIds.delete(oldest);
    }
    return false;
  }

  private nextEventStamp(): { sentAt: number; eventSeq: number; eventId: string } {
    const sentAt = Math.max(Date.now(), this.lastLifecycleAt);
    this.localEventSeq = Math.max(this.localEventSeq, this.lastLifecycleSeq) + 1;
    return {
      sentAt,
      eventSeq: this.localEventSeq,
      eventId: this.createEventId(),
    };
  }

  private compareLifecycleOrder(
    incomingAt: number | undefined,
    incomingSeq: number | undefined,
  ): "newer" | "older" | "ambiguous" {
    if (this.lastLifecycleAt === 0 && this.lastLifecycleSeq === 0) {
      return "newer";
    }
    if (typeof incomingAt !== "number" || !Number.isFinite(incomingAt)) {
      return "ambiguous";
    }
    if (incomingAt < this.lastLifecycleAt) {
      return "older";
    }
    if (incomingAt > this.lastLifecycleAt) {
      return "newer";
    }
    if (typeof incomingSeq === "number" && Number.isFinite(incomingSeq)) {
      if (incomingSeq > this.lastLifecycleSeq) return "newer";
      if (incomingSeq < this.lastLifecycleSeq) return "older";
    }
    return "ambiguous";
  }

  broadcastLogin(token: string | null, user: UserProfile): void {
    const { sentAt, eventSeq, eventId } = this.nextEventStamp();
    const sessionId = this.createSessionId();
    this.rememberEventId(eventId);
    this.lastLifecycleAt = sentAt;
    this.lastLifecycleSeq = eventSeq;
    this.lastLifecycleType = "LOGIN";
    this.lastLoginAt = sentAt;
    this.lastLogoutAt = 0;
    this.activeSessionId = sessionId;
    this.lastLoggedOutSessionId = null;
    this.needsSessionRevalidation = false;
    this.clearPendingRotationAttempt();
    this.authEpoch += 1;
    this.inMemoryToken = token;
    this.tokenGeneration += 1;
    this.inMemoryUser = user;
    this.refreshPromise = null;
    this.refreshPromiseEpoch = -1;
    this.bootstrapPromise = null;
    this.bootstrapPromiseEpoch = -1;
    this.lastRefreshTimestamp = 0;
    this.lastRefreshedFromBroadcastAt = 0;
    this.lastRefreshEpoch = -1;
    this.clearSessionAuthCooldowns();
    this.inflightGets.clear();
    this.shortCache.clear();
    this.postAuthSync({
      type: "LOGIN",
      token,
      user,
      userId: user?.id ?? null,
      refreshedAt: sentAt,
      sentAt,
      eventSeq,
      eventId,
      sessionId,
    });
  }

  broadcastLogout(): void {
    const { sentAt, eventSeq, eventId } = this.nextEventStamp();
    const sessionId = this.activeSessionId;
    const userId = this.inMemoryUser?.id ?? null;
    this.rememberEventId(eventId);
    this.lastLifecycleAt = sentAt;
    this.lastLifecycleSeq = eventSeq;
    this.lastLifecycleType = "LOGOUT";
    this.lastLogoutAt = sentAt;
    this.lastLoggedOutSessionId = sessionId;
    this.activeSessionId = null;
    this.needsSessionRevalidation = false;
    this.clearPendingRotationAttempt();
    this.authEpoch += 1;
    this.inMemoryToken = null;
    this.tokenGeneration += 1;
    this.inMemoryUser = null;
    this.refreshPromise = null;
    this.refreshPromiseEpoch = -1;
    this.bootstrapPromise = null;
    this.bootstrapPromiseEpoch = -1;
    this.lastRefreshTimestamp = 0;
    this.lastRefreshedFromBroadcastAt = 0;
    this.lastRefreshEpoch = -1;
    this.clearSessionAuthCooldowns();
    this.inflightGets.clear();
    this.shortCache.clear();
    this.postAuthSync({
      type: "LOGOUT",
      userId,
      sentAt,
      eventSeq,
      eventId,
      sessionId,
    });
  }

  clearSessionAuthCooldowns(): void {
    this.rateLimitCooldownUntil.delete("/auth/me");
    this.rateLimitCooldownUntil.delete("/auth/refresh");
    this.rateLimitCooldownUntil.delete("/auth/session");
    this.rateLimitHitCounts.delete("/auth/me");
    this.rateLimitHitCounts.delete("/auth/refresh");
    this.rateLimitHitCounts.delete("/auth/session");
  }

  clearReadCache(): void {
    this.shortCache.clear();
    this.inflightGets.clear();
  }

  private normalizeCooldownKey(endpoint: string): string {
    const clean = endpoint.split("?")[0];
    if (clean.includes("/auth/me")) return "/auth/me";
    if (clean.includes("/auth/refresh")) return "/auth/refresh";
    if (clean.includes("/auth/session")) return "/auth/session";
    if (clean.includes("/auth/login")) return "/auth/login";
    return clean;
  }

  getRateLimitCooldownSeconds(endpoint: string): number {
    const key = this.normalizeCooldownKey(endpoint);
    const until = this.rateLimitCooldownUntil.get(key) || 0;
    const remainingMs = until - Date.now();
    if (remainingMs <= 0) {
      if (until > 0) {
        this.rateLimitCooldownUntil.delete(key);
        this.rateLimitHitCounts.delete(key);
      }
      return 0;
    }
    return Math.max(1, Math.ceil(remainingMs / 1000));
  }

  private recordRateLimitCooldown(
    endpoint: string,
    explicitRetryAfterSec?: number,
  ): number {
    const key = this.normalizeCooldownKey(endpoint);
    // Reset backoff escalation if any prior cooldown already expired
    const existingUntil = this.rateLimitCooldownUntil.get(key) || 0;
    if (existingUntil <= Date.now()) {
      this.rateLimitHitCounts.delete(key);
    }
    const prevHits = this.rateLimitHitCounts.get(key) || 0;
    const waitSec =
      explicitRetryAfterSec !== undefined
        ? explicitRetryAfterSec
        : Math.min(
            MAX_RATE_LIMIT_COOLDOWN_SEC,
            DEFAULT_RATE_LIMIT_COOLDOWN_SEC * Math.pow(2, Math.min(3, prevHits)),
          );
    this.rateLimitHitCounts.set(key, prevHits + 1);
    const nowMs = Date.now();
    const untilMs = nowMs + waitSec * 1000;
    if (
      key === "/auth/me" ||
      key === "/auth/refresh" ||
      key === "/auth/session"
    ) {
      this.logSessionEvent("rate_limit_network", {
        path: key,
        status: 429,
        retryAfterSeconds: waitSec,
        source: "network",
      });
    }
    this.rateLimitCooldownUntil.set(key, untilMs);
    this.postAuthSync({
      type: "RATE_LIMIT_COOLDOWN",
      cooldownKey: key,
      cooldownUntilMs: untilMs,
      sentAt: nowMs,
      sessionId: this.activeSessionId,
    });
    return waitSec;
  }

  private clearRateLimitCooldown(endpoint: string): void {
    const key = this.normalizeCooldownKey(endpoint);
    this.rateLimitCooldownUntil.delete(key);
    this.rateLimitHitCounts.delete(key);
  }

  setToken(token: string | null): void {
    const tokenChanged = this.inMemoryToken !== token;
    this.inMemoryToken = token;
    this.tokenGeneration += 1;
    if (!token) {
      this.inMemoryUser = null;
      this.activeSessionId = null;
    }
    if (tokenChanged) {
      this.lastRefreshTimestamp = 0;
      this.lastRefreshedFromBroadcastAt = 0;
      this.lastRefreshEpoch = -1;
    }
    this.inflightGets.clear();
    this.shortCache.clear();
  }

  setCurrentUser(user: UserProfile | null): void {
    this.inMemoryUser = user;
  }

  getToken(): string | null {
    return this.inMemoryToken;
  }

  getAuthEpoch(): number {
    return this.authEpoch;
  }

  setUnauthorizedHandler(
    handler: (context?: {
      authEpoch: number;
      tokenSnapshot: string | null;
    }) => void,
  ): void {
    this.onUnauthorizedHandler = handler;
  }

  setSessionRefreshedHandler(
    handler: (token: string | null, user?: UserProfile) => void,
  ): void {
    this.onSessionRefreshedHandler = handler;
  }

  setRemoteLogoutHandler(handler: () => void): void {
    this.onRemoteLogoutHandler = handler;
  }

  setRemoteLoginHandler(
    handler: (token: string | null, user?: UserProfile | null) => void,
  ): void {
    this.onRemoteLoginHandler = handler;
  }

  private resolveCurrentToken(): string | null {
    return this.inMemoryToken;
  }

  private getHeaders(includeJsonContentType = true): Record<string, string> {
    const headers: Record<string, string> = {};
    if (includeJsonContentType) {
      headers["Content-Type"] = "application/json";
    }

    const token = this.resolveCurrentToken();
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    return headers;
  }

  private dispatchWindowEvent(
    eventName: string,
    detail?: Record<string, unknown>,
  ): void {
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        detail
          ? new CustomEvent(eventName, { detail })
          : new CustomEvent(eventName),
      );
    }
  }

  private async runWithCrossTabLock<T>(fn: () => Promise<T>): Promise<T> {
    if (
      typeof navigator !== "undefined" &&
      navigator.locks &&
      typeof navigator.locks.request === "function"
    ) {
      return navigator.locks.request("nueways_auth_refresh_lock", fn);
    }
    return fn();
  }

  private bootstrapPromise: Promise<BootstrapOutcome> | null = null;
  private bootstrapPromiseEpoch = -1;

  /**
   * Single-round-trip persistent session restoration via POST /auth/session.
   * Coordinates across concurrent calls and browser tabs (Web Locks + BroadcastChannel).
   * Returns "unsupported" on HTTP 404 so rolling deployments fall back smoothly to /auth/me -> /auth/refresh.
   */
  async bootstrapSessionSingleFlight(
    timeoutMs: number = AUTH_REQUEST_TIMEOUT_MS,
  ): Promise<BootstrapOutcome> {
    const startEpoch = this.authEpoch;
    if (this.bootstrapPromise && this.bootstrapPromiseEpoch === startEpoch) {
      return this.bootstrapPromise;
    }

    const executeBootstrap = async (): Promise<BootstrapOutcome> => {
      const lockWaitStartedAt = Date.now();
      return this.runWithCrossTabLock<BootstrapOutcome>(async () => {
        // Yield briefly so any TOKEN_REFRESHED broadcast from the previous lock holder arrives.
        await new Promise<void>((resolve) => setTimeout(resolve, 20));

        if (this.authEpoch !== startEpoch) {
          if (
            this.inMemoryToken &&
            this.inMemoryUser &&
            (decodeJwtExpMs(this.inMemoryToken) ?? 0) > Date.now()
          ) {
            return {
              status: "authenticated",
              token: this.inMemoryToken,
              user: this.inMemoryUser,
              renewed: false,
            };
          }
          return {
            status: "transient_error",
            statusCode: 0,
            error: "SessionChanged",
            message: "Session changed while restoring authentication.",
          };
        }

        // If another tab just renewed/verified and broadcast a fresh token + user, reuse it with ZERO network call!
        const currentExpMs = this.inMemoryToken
          ? decodeJwtExpMs(this.inMemoryToken)
          : null;
        if (
          this.inMemoryToken &&
          this.inMemoryUser &&
          currentExpMs !== null &&
          currentExpMs > Date.now() &&
          this.lastRefreshEpoch === startEpoch &&
          this.lastRefreshedFromBroadcastAt >= lockWaitStartedAt - 1000
        ) {
          return {
            status: "authenticated",
            token: this.inMemoryToken,
            user: this.inMemoryUser,
            renewed: false,
          };
        }

        const cooldownSec =
          this.getRateLimitCooldownSeconds("/auth/session") ||
          this.getRateLimitCooldownSeconds("/auth/refresh");
        if (cooldownSec > 0) {
          this.logSessionEvent("rate_limit_local", {
            path: "/auth/session",
            status: 429,
            retryAfterSeconds: cooldownSec,
            source: "local",
          });
          return {
            status: "transient_error",
            statusCode: 429,
            error: "TooManyRequests",
            message: RATE_LIMIT_FRIENDLY_MESSAGE,
            retryAfterSeconds: cooldownSec,
          };
        }

        const requestId = this.createCorrelationId();
        const retryAttemptId = this.getOrCreatePendingRotationAttempt();
        this.persistPendingRotationAttempt();
        const bounded = createBoundedAbortSignal(timeoutMs);

        try {
          const headers = this.getHeaders(true);
          const response = await fetch(`${API_BASE_URL}/auth/session`, {
            method: "POST",
            headers,
            body: JSON.stringify({ retryAttemptId }),
            credentials: "include",
            signal: bounded.signal,
          });

          if (response.status === 404) {
            this.clearPendingRotationAttempt();
            return { status: "unsupported" };
          }

          let body: ParsedResponseBody = {};
          try {
            body = (await response.json()) as ParsedResponseBody;
          } catch {
            // Non-JSON response
          }

          if (this.authEpoch !== startEpoch) {
            if (
              this.inMemoryToken &&
              this.inMemoryUser &&
              (decodeJwtExpMs(this.inMemoryToken) ?? 0) > Date.now()
            ) {
              return {
                status: "authenticated",
                token: this.inMemoryToken,
                user: this.inMemoryUser,
                renewed: false,
              };
            }
            return {
              status: "transient_error",
              statusCode: 0,
              error: "SessionChanged",
              message: "Session changed while restoring authentication.",
              requestId,
            };
          }

          if (!response.ok) {
            if (response.status === 401) {
              this.clearPendingRotationAttempt();
              const errorCode =
                typeof body.error === "string" && body.error.trim()
                  ? body.error.trim()
                  : "Unauthorized";
              this.logSessionEvent("refresh_unauthorized", {
                requestId,
                path: "/auth/session",
                status: 401,
                errorCode,
                source: "network",
                trigger: "bootstrap_rejected",
              });
              return { status: "unauthorized", errorCode, requestId };
            }

            if (response.status === 429) {
              const parsedRetrySec = parseRetryAfterSeconds(
                response.headers,
                body.retryAfterSeconds,
              );
              const waitSec = this.recordRateLimitCooldown("/auth/session", parsedRetrySec);
              return {
                status: "transient_error",
                statusCode: 429,
                error: "TooManyRequests",
                message: RATE_LIMIT_FRIENDLY_MESSAGE,
                retryAfterSeconds: waitSec,
                requestId,
              };
            }

            if (response.status === 409) {
              this.logSessionEvent("refresh_conflict", {
                requestId,
                path: "/auth/session",
                status: 409,
                errorCode: body.error || "RefreshConflict",
                source: "network",
                trigger: "concurrent_rotation",
              });
              return {
                status: "transient_error",
                statusCode: 409,
                error: body.error || "RefreshConflict",
                message:
                  body.message ||
                  "A concurrent session refresh is already in progress. Please retry shortly.",
                requestId,
              };
            }

            if (
              response.status === 408 ||
              response.status === 502 ||
              response.status === 503 ||
              response.status === 504
            ) {
              this.dispatchWindowEvent("nueways:network-offline", {
                statusCode: response.status,
                endpoint: "/auth/session",
              });
            }

            return {
              status: "transient_error",
              statusCode: response.status === 403 ? 503 : response.status,
              error:
                body.error ||
                (response.status === 503 ? "DatabaseUnavailable" : "HTTP Error"),
              message:
                body.message ||
                `Session verification failed with HTTP status ${response.status}`,
              requestId,
            };
          }

          this.clearPendingRotationAttempt();
          this.clearRateLimitCooldown("/auth/session");
          this.clearRateLimitCooldown("/auth/refresh");

          const payloadData = body.data as
            | { token?: string; user?: UserProfile; renewed?: boolean }
            | undefined;
          const nextToken =
            typeof payloadData?.token === "string" ? payloadData.token : null;
          const nextUser = payloadData?.user;
          const renewed = Boolean(payloadData?.renewed);

          if (
            body.success !== true ||
            !nextToken ||
            !nextUser ||
            (decodeJwtExpMs(nextToken) ?? 0) <= Date.now()
          ) {
            return {
              status: "transient_error",
              statusCode: 503,
              error: "SessionRecoveryIncomplete",
              message: "Session bootstrap did not contain a valid access token or profile.",
              requestId,
            };
          }

          const now = Date.now();
          this.inMemoryToken = nextToken;
          this.tokenGeneration += 1;
          this.inMemoryUser = nextUser;
          this.lastRefreshTimestamp = now;
          this.lastRefreshEpoch = this.authEpoch;
          if (renewed) {
            this.inflightGets.clear();
            this.shortCache.clear();
            this.onSessionRefreshedHandler?.(this.inMemoryToken, nextUser);
            this.postAuthSync({
              type: "TOKEN_REFRESHED",
              token: this.inMemoryToken,
              user: nextUser,
              userId: nextUser.id,
              refreshedAt: now,
              eventId: this.createEventId(),
              sessionId: this.activeSessionId,
            });
          }
          this.dispatchWindowEvent("nueways:network-online", {
            endpoint: "/auth/session",
          });

          return {
            status: "authenticated",
            token: nextToken,
            user: nextUser,
            renewed,
          };
        } catch (err: unknown) {
          if (this.authEpoch !== startEpoch) {
            if (
              this.inMemoryToken &&
              this.inMemoryUser &&
              (decodeJwtExpMs(this.inMemoryToken) ?? 0) > Date.now()
            ) {
              return {
                status: "authenticated",
                token: this.inMemoryToken,
                user: this.inMemoryUser,
                renewed: false,
              };
            }
            return {
              status: "transient_error",
              statusCode: 0,
              error: "SessionChanged",
              message: "Session changed while restoring authentication.",
              requestId,
            };
          }
          const timedOut = bounded.didTimeout() || isAbortError(err);
          this.logSessionEvent(timedOut ? "refresh_timeout" : "network_error", {
            requestId,
            path: "/auth/session",
            status: timedOut ? 408 : 0,
            errorCode: timedOut ? "RequestTimeout" : "NetworkError",
            source: "network",
            trigger: timedOut ? "bootstrap_timeout" : "network_failure",
          });
          this.dispatchWindowEvent("nueways:network-offline", {
            statusCode: timedOut ? 408 : 0,
            error: err,
            endpoint: "/auth/session",
          });
          return {
            status: "transient_error",
            statusCode: timedOut ? 408 : 0,
            error: timedOut ? "RequestTimeout" : "Network Error",
            message: timedOut
              ? "Session verification timed out waiting for server response. Please retry."
              : err instanceof Error
                ? err.message
                : "Unable to connect to Nueways backend server.",
            requestId,
          };
        } finally {
          bounded.cleanup();
        }
      });
    };

    this.bootstrapPromiseEpoch = startEpoch;
    const work: Promise<BootstrapOutcome> = executeBootstrap()
      .catch(
        (err: unknown): BootstrapOutcome => ({
          status: "transient_error",
          statusCode: 503,
          error: "SessionRecoveryIncomplete",
          message:
            err instanceof Error
              ? err.message
              : "Session verification coordination failed.",
        }),
      )
      .finally(() => {
        if (this.bootstrapPromise === work) {
          this.bootstrapPromise = null;
          this.bootstrapPromiseEpoch = -1;
        }
      });
    this.bootstrapPromise = work;
    return work;
  }

  /**
   * Single-flight refresh coordinator across concurrent requests AND across browser tabs.
   * Ensures at most one POST /auth/refresh hits the backend when tokens near expiry or return 401.
   */
  async refreshSessionSingleFlight(
    staleTokenSnapshot?: string | null,
    timeoutMs: number = AUTH_REQUEST_TIMEOUT_MS,
  ): Promise<RefreshOutcome> {
    const startEpoch = this.authEpoch;
    if (this.refreshPromise && this.refreshPromiseEpoch === startEpoch) {
      return this.refreshPromise;
    }

    const executeRefresh = async (): Promise<RefreshOutcome> => {
      const lockWaitStartedAt = Date.now();

      return this.runWithCrossTabLock<RefreshOutcome>(async () => {
        // Yield across macrotask/IPC turn so BroadcastChannel TOKEN_REFRESHED from a prior lock holder is processed.
        await new Promise<void>((resolve) => setTimeout(resolve, 20));

        if (this.authEpoch !== startEpoch) {
          if (
            this.inMemoryToken &&
            (decodeJwtExpMs(this.inMemoryToken) ?? 0) > Date.now()
          ) {
            return {
              status: "refreshed",
              token: this.inMemoryToken,
              user: this.inMemoryUser ?? undefined,
            };
          }
          return {
            status: "transient_error",
            statusCode: 0,
            error: "SessionChanged",
            message: "Session changed while refresh was pending.",
          };
        }

        const currentExpMs = this.inMemoryToken
          ? decodeJwtExpMs(this.inMemoryToken)
          : null;
        const hasFreshToken = Boolean(
          this.inMemoryToken &&
          this.inMemoryToken !== staleTokenSnapshot &&
          (currentExpMs === null || currentExpMs > Date.now()),
        );
        const recentlyRefreshed =
          this.lastRefreshEpoch === startEpoch &&
          ((this.lastRefreshedFromBroadcastAt > 0 &&
            this.lastRefreshedFromBroadcastAt >= lockWaitStartedAt - 1000) ||
            (this.lastRefreshTimestamp > 0 &&
              this.lastRefreshTimestamp >= lockWaitStartedAt - 1000));

        if (hasFreshToken && recentlyRefreshed) {
          return {
            status: "refreshed",
            token: this.inMemoryToken,
            user: this.inMemoryUser ?? undefined,
          };
        }

        const refreshCooldownSec = this.getRateLimitCooldownSeconds("/auth/refresh");
        if (refreshCooldownSec > 0) {
          this.logSessionEvent("rate_limit_local", {
            path: "/auth/refresh",
            status: 429,
            retryAfterSeconds: refreshCooldownSec,
            source: "local",
          });
          return {
            status: "transient_error",
            statusCode: 429,
            error: "TooManyRequests",
            message: RATE_LIMIT_FRIENDLY_MESSAGE,
            retryAfterSeconds: refreshCooldownSec,
          };
        }

        const requestId = this.createCorrelationId();
        const retryAttemptId = this.getOrCreatePendingRotationAttempt();
        // Persist while request is in flight so even a reload right after a dropped response can recover safely.
        this.persistPendingRotationAttempt();
        const bounded = createBoundedAbortSignal(timeoutMs);
        try {
          const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ retryAttemptId }),
            credentials: "include",
            signal: bounded.signal,
          });

          let body: ParsedResponseBody = {};
          try {
            body = (await response.json()) as ParsedResponseBody;
          } catch {
            // Non-JSON response
          }

          if (this.authEpoch !== startEpoch) {
            if (
              this.inMemoryToken &&
              (decodeJwtExpMs(this.inMemoryToken) ?? 0) > Date.now()
            ) {
              return {
                status: "refreshed",
                token: this.inMemoryToken,
                user: this.inMemoryUser ?? undefined,
              };
            }
            return {
              status: "transient_error",
              statusCode: 0,
              error: "SessionChanged",
              message: "Session changed while refresh was in flight.",
              requestId,
            };
          }

          if (!response.ok) {
            if (response.status === 401) {
              this.clearPendingRotationAttempt();
              const errorCode =
                typeof body.error === "string" && body.error.trim()
                  ? body.error.trim()
                  : "Unauthorized";
              this.logSessionEvent("refresh_unauthorized", {
                requestId,
                path: "/auth/refresh",
                status: 401,
                errorCode,
                source: "network",
                trigger: "refresh_rejected",
              });
              return { status: "unauthorized", errorCode, requestId };
            }

            if (response.status === 429) {
              const headerRetrySec = parseRetryAfterSeconds(
                response.headers,
                body.retryAfterSeconds,
              );
              const waitSec = this.recordRateLimitCooldown("/auth/refresh", headerRetrySec);
              return {
                status: "transient_error",
                statusCode: 429,
                error: "TooManyRequests",
                message: RATE_LIMIT_FRIENDLY_MESSAGE,
                retryAfterSeconds: waitSec,
                requestId,
              };
            }

            if (response.status === 409) {
              this.logSessionEvent("refresh_conflict", {
                requestId,
                path: "/auth/refresh",
                status: 409,
                errorCode: body.error || "RefreshConflict",
                source: "network",
                trigger: "concurrent_rotation",
              });
              return {
                status: "transient_error",
                statusCode: 409,
                error: body.error || "RefreshConflict",
                message:
                  body.message ||
                  "A concurrent session refresh is already in progress. Please retry shortly.",
                requestId,
              };
            }

            if (
              response.status === 500 ||
              response.status === 502 ||
              response.status === 503 ||
              response.status === 504 ||
              response.status === 408
            ) {
              this.logSessionEvent("refresh_server_error", {
                requestId,
                path: "/auth/refresh",
                status: response.status,
                errorCode:
                  body.error ||
                  (response.status === 503
                    ? "DatabaseUnavailable"
                    : response.status === 408
                      ? "RequestTimeout"
                      : `HTTP_${response.status}`),
                source: "network",
                trigger: "transient_http_error",
              });
            }

            if (
              response.status === 408 ||
              response.status === 502 ||
              response.status === 503 ||
              response.status === 504
            ) {
              this.dispatchWindowEvent("nueways:network-offline", {
                statusCode: response.status,
                endpoint: "/auth/refresh",
              });
            }

            return {
              status: "transient_error",
              statusCode: response.status === 403 ? 503 : response.status,
              error:
                body.error ||
                (response.status === 503
                  ? "DatabaseUnavailable"
                  : "HTTP Error"),
              message:
                body.message ||
                `Refresh failed with HTTP status ${response.status}`,
              requestId,
            };
          }

          this.clearPendingRotationAttempt();
          this.clearRateLimitCooldown("/auth/refresh");

          const payloadData = body.data as
            | { token?: string; user?: UserProfile }
            | undefined;
          const nextToken =
            typeof payloadData?.token === "string" ? payloadData.token : null;
          const nextUser = payloadData?.user;
          if (
            body.success !== true ||
            !nextToken ||
            (decodeJwtExpMs(nextToken) ?? 0) <= Date.now()
          ) {
            return {
              status: "transient_error",
              statusCode: 503,
              error: "SessionRecoveryIncomplete",
              message: "Refresh response did not contain a valid access token.",
              requestId,
            };
          }

          const now = Date.now();
          this.inMemoryToken = nextToken;
          this.tokenGeneration += 1;
          if (nextUser) {
            this.inMemoryUser = nextUser;
          }
          this.lastRefreshTimestamp = now;
          this.lastRefreshEpoch = this.authEpoch;
          this.inflightGets.clear();
          this.shortCache.clear();
          this.onSessionRefreshedHandler?.(this.inMemoryToken, nextUser);
          this.postAuthSync({
            type: "TOKEN_REFRESHED",
            token: this.inMemoryToken,
            user: nextUser ?? null,
            userId: nextUser?.id ?? this.inMemoryUser?.id ?? null,
            refreshedAt: now,
            eventId: this.createEventId(),
            sessionId: this.activeSessionId,
          });
          this.dispatchWindowEvent("nueways:network-online", {
            endpoint: "/auth/refresh",
          });

          return {
            status: "refreshed",
            token: this.inMemoryToken,
            user: nextUser,
          };
        } catch (err: unknown) {
          // Keep pendingRotationAttempt persisted so the retry can recover if the server committed R1 -> R2!
          if (this.authEpoch !== startEpoch) {
            if (
              this.inMemoryToken &&
              (decodeJwtExpMs(this.inMemoryToken) ?? 0) > Date.now()
            ) {
              return {
                status: "refreshed",
                token: this.inMemoryToken,
                user: this.inMemoryUser ?? undefined,
              };
            }
            return {
              status: "transient_error",
              statusCode: 0,
              error: "SessionChanged",
              message: "Session changed while refresh was in flight.",
              requestId,
            };
          }
          const timedOut = bounded.didTimeout() || isAbortError(err);
          this.logSessionEvent(timedOut ? "refresh_timeout" : "network_error", {
            requestId,
            path: "/auth/refresh",
            status: timedOut ? 408 : 0,
            errorCode: timedOut ? "RequestTimeout" : "NetworkError",
            source: "network",
            trigger: timedOut ? "refresh_timeout" : "network_failure",
          });
          this.dispatchWindowEvent("nueways:network-offline", {
            statusCode: timedOut ? 408 : 0,
            error: err,
            endpoint: "/auth/refresh",
          });
          return {
            status: "transient_error",
            statusCode: timedOut ? 408 : 0,
            error: timedOut ? "RequestTimeout" : "Network Error",
            message: timedOut
              ? "Session verification timed out waiting for server response. Please retry."
              : err instanceof Error
                ? err.message
                : "Unable to connect to Nueways backend server.",
            requestId,
          };
        } finally {
          bounded.cleanup();
        }
      });
    };

    this.refreshPromiseEpoch = startEpoch;
    const work: Promise<RefreshOutcome> = executeRefresh()
      .catch(
        (err: unknown): RefreshOutcome => ({
          status: "transient_error",
          statusCode: 503,
          error: "SessionRecoveryIncomplete",
          message:
            err instanceof Error
              ? err.message
              : "Session refresh coordination failed.",
        }),
      )
      .finally(() => {
        if (this.refreshPromise === work) {
          this.refreshPromise = null;
          this.refreshPromiseEpoch = -1;
        }
      });
    this.refreshPromise = work;

    return work;
  }

  private async ensureFreshTokenIfExpiring(
    endpoint: string,
    expectedEpoch: number = this.authEpoch,
  ): Promise<RefreshOutcome | null> {
    if (
      isAuthBypassEndpoint(endpoint) ||
      endpoint.includes("/auth/me") ||
      endpoint.includes("/health")
    ) {
      return null;
    }

    if (this.authEpoch !== expectedEpoch) {
      return null;
    }

    if (this.refreshPromise && this.refreshPromiseEpoch === expectedEpoch) {
      return this.refreshPromise;
    }

    const token = this.inMemoryToken;
    if (!token) return null;

    const expMs = decodeJwtExpMs(token);
    if (!expMs) return null;

    const timeLeftMs = expMs - Date.now();
    if (
      timeLeftMs <= REFRESH_LEAD_WINDOW_MS &&
      (this.lastRefreshEpoch !== expectedEpoch ||
        Date.now() - this.lastRefreshTimestamp > 5000)
    ) {
      return this.refreshSessionSingleFlight(token);
    }
    return null;
  }

  private buildErrorResponse<T>(
    status: number,
    data: ParsedResponseBody,
    defaultNotFound?: string,
    retryAfterSeconds?: number,
  ): ApiResponse<T> {
    const rawMsg = typeof data?.message === "string" ? data.message.trim() : "";
    const resolvedMessage =
      status === 429
        ? !rawMsg || /^request failed with http status 429$/i.test(rawMsg)
          ? RATE_LIMIT_FRIENDLY_MESSAGE
          : rawMsg
        : rawMsg || `Request failed with HTTP status ${status}`;

    return {
      success: false,
      statusCode: status,
      ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
      error:
        status === 429
          ? "TooManyRequests"
          : data?.error ||
            (status === 400
              ? "BadRequest"
              : status === 401
                ? "Unauthorized"
                : status === 403
                  ? "Forbidden"
                  : status === 404 && defaultNotFound
                    ? defaultNotFound
                    : status === 409
                      ? "Conflict"
                      : status === 503
                        ? "DatabaseUnavailable"
                        : "HTTP Error"),
      message: resolvedMessage,
      data: data?.data as T | undefined,
      isDuplicate: Boolean(data?.isDuplicate),
      duplicateType: data?.duplicateType,
      responseCode:
        (data?.responseCode as ApiResponse<T>["responseCode"]) ||
        ((data?.data as Record<string, unknown> | undefined)
          ?.responseCode as ApiResponse<T>["responseCode"]),
      requiresConfirmation: Boolean(
        data?.requiresConfirmation ||
          (data?.data as Record<string, unknown> | undefined)
            ?.requiresConfirmation,
      ),
      isDncRestricted: Boolean(
        data?.isDncRestricted ||
          (data?.data as Record<string, unknown> | undefined)?.isDncRestricted,
      ),
      hasActiveLead: Boolean(
        data?.hasActiveLead ||
          (data?.data as Record<string, unknown> | undefined)?.hasActiveLead,
      ),
      leadSummary:
        (data?.leadSummary as ApiResponse<T>["leadSummary"]) ||
        ((data?.data as Record<string, unknown> | undefined)
          ?.leadSummary as ApiResponse<T>["leadSummary"]),
      pendingDuplicate:
        (data?.pendingDuplicate as ApiResponse<T>["pendingDuplicate"]) ||
        ((data?.data as Record<string, unknown> | undefined)
          ?.pendingDuplicate as ApiResponse<T>["pendingDuplicate"]),
      crossFieldMatches:
        (data?.crossFieldMatches as ApiResponse<T>["crossFieldMatches"]) ||
        ((data?.data as Record<string, unknown> | undefined)
          ?.crossFieldMatches as ApiResponse<T>["crossFieldMatches"]),
      isRedFlag: Boolean(
        data?.isRedFlag ||
        (data?.data as { isRedFlag?: boolean } | undefined)?.isRedFlag,
      ),
      previousEnquiry:
        data?.previousEnquiry ||
        (
          data?.data as
            | { previousEnquiry?: ApiResponse<unknown>["previousEnquiry"] }
            | undefined
        )?.previousEnquiry,
    };
  }

  private async performRequestWithRetry<T>(
    endpoint: string,
    buildInit: () => RequestInit,
    options?: {
      notFoundLabel?: string;
      hasRetried?: boolean;
      timeoutMs?: number;
      signal?: AbortSignal;
    },
  ): Promise<ApiResponse<T>> {
    const cooldownKey = this.normalizeCooldownKey(endpoint);
    const activeCooldownSec = this.getRateLimitCooldownSeconds(endpoint);
    if (activeCooldownSec > 0) {
      if (cooldownKey === "/auth/me" || cooldownKey === "/auth/refresh") {
        this.logSessionEvent("rate_limit_local", {
          path: cooldownKey,
          status: 429,
          retryAfterSeconds: activeCooldownSec,
          source: "local",
        });
      }
      return this.buildErrorResponse<T>(
        429,
        { error: "TooManyRequests", message: RATE_LIMIT_FRIENDLY_MESSAGE },
        options?.notFoundLabel,
        activeCooldownSec,
      );
    }

    const startEpoch = this.authEpoch;
    const preRefreshTokenSnapshot = this.inMemoryToken;
    const preRefreshOutcome = await this.ensureFreshTokenIfExpiring(
      endpoint,
      startEpoch,
    );
    if (this.authEpoch !== startEpoch) {
      return {
        success: false,
        statusCode: 0,
        error: "SessionChanged",
        message: "Session changed while request was pending.",
      };
    }
    if (preRefreshOutcome?.status === "unauthorized") {
      if (
        !this.refreshPromise &&
        this.inMemoryToken === preRefreshTokenSnapshot
      ) {
        this.onUnauthorizedHandler?.({
          authEpoch: startEpoch,
          tokenSnapshot: preRefreshTokenSnapshot,
        });
      }
      return this.buildErrorResponse<T>(
        401,
        {
          error: preRefreshOutcome.errorCode || "Unauthorized",
          message: "Session has expired or been revoked.",
        },
        options?.notFoundLabel,
      );
    }
    if (preRefreshOutcome?.status === "transient_error") {
      const currentExpMs = this.inMemoryToken
        ? decodeJwtExpMs(this.inMemoryToken)
        : null;
      const tokenAlreadyExpired =
        currentExpMs !== null && currentExpMs <= Date.now();
      if (tokenAlreadyExpired) {
        return {
          success: false,
          statusCode: preRefreshOutcome.statusCode,
          ...(preRefreshOutcome.retryAfterSeconds !== undefined
            ? { retryAfterSeconds: preRefreshOutcome.retryAfterSeconds }
            : {}),
          error: preRefreshOutcome.error,
          message: preRefreshOutcome.message,
        };
      }
    }
    const tokenSnapshot = this.inMemoryToken;
    const startTokenGen = this.tokenGeneration;
    const defaultTimeout = endpoint.includes("/auth/")
      ? AUTH_REQUEST_TIMEOUT_MS
      : DEFAULT_REQUEST_TIMEOUT_MS;
    const timeoutMs = options?.timeoutMs ?? defaultTimeout;
    const baseInit = buildInit();
    const bounded = createBoundedAbortSignal(
      timeoutMs,
      options?.signal ?? (baseInit.signal as AbortSignal | undefined),
    );

    try {
      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        ...baseInit,
        signal: bounded.signal,
      });

      let data: ParsedResponseBody = {};
      try {
        data = (await response.json()) as ParsedResponseBody;
      } catch {
        // Non-JSON response
      }

      if (this.authEpoch !== startEpoch && !isAuthBypassEndpoint(endpoint)) {
        return {
          success: false,
          statusCode: 0,
          error: "SessionChanged",
          message: "Session changed while request was in flight.",
        };
      }

      if (!response.ok) {
        if (response.status === 429) {
          const parsedRetrySec = parseRetryAfterSeconds(
            response.headers,
            data?.retryAfterSeconds,
          );
          const waitSec = this.recordRateLimitCooldown(endpoint, parsedRetrySec);
          return this.buildErrorResponse<T>(
            429,
            data,
            options?.notFoundLabel,
            waitSec,
          );
        }

        if (response.status === 401 && !isAuthBypassEndpoint(endpoint)) {
          if (!options?.hasRetried && !endpoint.includes("/auth/me")) {
            const liveToken = this.inMemoryToken;
            const liveExpMs = liveToken ? decodeJwtExpMs(liveToken) : null;
            const authAdvanced =
              this.authEpoch === startEpoch &&
              Boolean(liveToken) &&
              liveToken !== tokenSnapshot &&
              this.tokenGeneration > startTokenGen &&
              (liveExpMs === null || liveExpMs > Date.now());

            if (authAdvanced) {
              return this.performRequestWithRetry<T>(endpoint, buildInit, {
                ...options,
                hasRetried: true,
              });
            }

            if (this.authEpoch !== startEpoch) {
              return this.buildErrorResponse<T>(
                response.status,
                data,
                options?.notFoundLabel,
              );
            }

            const refreshOutcome =
              await this.refreshSessionSingleFlight(tokenSnapshot);

            if (refreshOutcome.status === "refreshed") {
              if (this.authEpoch !== startEpoch) {
                return this.buildErrorResponse<T>(
                  response.status,
                  data,
                  options?.notFoundLabel,
                );
              }
              return this.performRequestWithRetry<T>(endpoint, buildInit, {
                ...options,
                hasRetried: true,
              });
            }

            if (refreshOutcome.status === "transient_error") {
              return {
                success: false,
                statusCode: refreshOutcome.statusCode,
                ...(refreshOutcome.retryAfterSeconds !== undefined
                  ? { retryAfterSeconds: refreshOutcome.retryAfterSeconds }
                  : {}),
                error: refreshOutcome.error,
                message: refreshOutcome.message,
              };
            }
          }

          if (
            !options?.hasRetried &&
            !endpoint.includes("/auth/me") &&
            this.authEpoch === startEpoch &&
            !this.refreshPromise &&
            this.inMemoryToken === tokenSnapshot
          ) {
            this.onUnauthorizedHandler?.({
              authEpoch: startEpoch,
              tokenSnapshot,
            });
          }
        } else if (
          response.status === 403 &&
          data?.error === "PasswordChangeRequired"
        ) {
          this.dispatchWindowEvent("nueways:password-change-required");
        } else if (
          response.status === 502 ||
          response.status === 503 ||
          response.status === 504
        ) {
          this.dispatchWindowEvent("nueways:network-offline", {
            statusCode: response.status,
            endpoint,
          });
        }

        return this.buildErrorResponse<T>(
          response.status,
          data,
          options?.notFoundLabel,
        );
      }

      this.clearRateLimitCooldown(endpoint);
      this.dispatchWindowEvent("nueways:network-online", { endpoint });

      return {
        success: data?.success !== false,
        statusCode: response.status,
        ...(data as Record<string, unknown>),
      } as ApiResponse<T>;
    } catch (err: unknown) {
      const timedOut = bounded.didTimeout();
      const externallyAborted = bounded.wasExternallyAborted();
      if (!externallyAborted) {
        this.dispatchWindowEvent("nueways:network-offline", {
          statusCode: timedOut ? 408 : 0,
          error: err,
          endpoint,
        });
      }
      if (timedOut) {
        return {
          success: false,
          statusCode: 408,
          error: "RequestTimeout",
          message:
            "Server response timed out. Please check your connection and retry.",
        };
      }
      return {
        success: false,
        statusCode: 0,
        error: externallyAborted ? "RequestAborted" : "Network Error",
        message:
          err instanceof Error
            ? err.message
            : "Unable to connect to Nueways backend server.",
      };
    } finally {
      bounded.cleanup();
    }
  }

  /**
   * Checks access token freshness after mobile screen unlock, tab focus,
   * bfcache restoration (pageshow), or network reconnection.
   * Debounces rapid duplicate lifecycle events and reuses single-flight refresh.
   */
  async checkAndRefreshOnResume(): Promise<RefreshOutcome | "fresh" | "skipped"> {
    const token = this.inMemoryToken;
    if (!token) return "skipped";
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return "skipped";
    }
    if (this.getRateLimitCooldownSeconds("/auth/refresh") > 0) {
      return "skipped";
    }
    const now = Date.now();
    if (now - this.lastResumeCheckAt < RESUME_REFRESH_DEBOUNCE_MS) {
      return "skipped";
    }
    this.lastResumeCheckAt = now;

    if (this.refreshPromise && this.refreshPromiseEpoch === this.authEpoch) {
      return this.refreshPromise;
    }

    const mustRevalidate = this.needsSessionRevalidation;
    if (mustRevalidate) {
      this.needsSessionRevalidation = false;
      return this.refreshSessionSingleFlight(token);
    }

    const expMs = decodeJwtExpMs(token);
    if (expMs !== null && expMs - now > REFRESH_LEAD_WINDOW_MS) {
      return "fresh";
    }

    return this.refreshSessionSingleFlight(token);
  }

  /**
   * Raw fetch helper with Bearer token + credentials + bounded timeout + 429 cooldown +
   * single-flight 401 refresh for binary downloads and Excel exports.
   * Never leaks tokens into URLs, never retries non-idempotent requests on network errors,
   * and preserves binary response bodies and filenames untouched.
   */
  async authorizedFetch(
    endpoint: string,
    initOrRetried?: RequestInit | boolean,
    hasRetriedArg = false,
  ): Promise<Response> {
    const isLegacyBool = typeof initOrRetried === "boolean";
    const init: RequestInit | undefined = isLegacyBool ? undefined : initOrRetried;
    const hasRetried = isLegacyBool ? initOrRetried : hasRetriedArg;
    const method = init?.method || "GET";
    const isFormDataBody =
      typeof FormData !== "undefined" && init?.body instanceof FormData;
    const hasJsonBody = Boolean(init?.body) && !isFormDataBody;

    const activeCooldownSec = this.getRateLimitCooldownSeconds(endpoint);
    if (activeCooldownSec > 0) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "TooManyRequests",
          message: RATE_LIMIT_FRIENDLY_MESSAGE,
          retryAfterSeconds: activeCooldownSec,
        }),
        {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            "Retry-After": String(activeCooldownSec),
          },
        },
      );
    }

    const startEpoch = this.authEpoch;
    const preRefreshTokenSnapshot = this.inMemoryToken;
    const preRefreshOutcome = await this.ensureFreshTokenIfExpiring(
      endpoint,
      startEpoch,
    );
    if (this.authEpoch !== startEpoch) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "SessionChanged",
          message: "Session changed while request was pending.",
        }),
        { status: 409, headers: { "Content-Type": "application/json" } },
      );
    }
    if (preRefreshOutcome?.status === "unauthorized") {
      if (
        !this.refreshPromise &&
        this.inMemoryToken === preRefreshTokenSnapshot
      ) {
        this.onUnauthorizedHandler?.({
          authEpoch: startEpoch,
          tokenSnapshot: preRefreshTokenSnapshot,
        });
      }
      return new Response(
        JSON.stringify({
          success: false,
          error: preRefreshOutcome.errorCode || "Unauthorized",
          message: "Session has expired or been revoked.",
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      );
    }
    if (preRefreshOutcome?.status === "transient_error") {
      const currentExpMs = this.inMemoryToken
        ? decodeJwtExpMs(this.inMemoryToken)
        : null;
      const tokenAlreadyExpired =
        currentExpMs !== null && currentExpMs <= Date.now();
      if (tokenAlreadyExpired) {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (preRefreshOutcome.retryAfterSeconds !== undefined) {
          headers["Retry-After"] = String(preRefreshOutcome.retryAfterSeconds);
        }
        return new Response(
          JSON.stringify({
            success: false,
            error: preRefreshOutcome.error,
            message: preRefreshOutcome.message,
            ...(preRefreshOutcome.retryAfterSeconds !== undefined
              ? { retryAfterSeconds: preRefreshOutcome.retryAfterSeconds }
              : {}),
          }),
          {
            status:
              preRefreshOutcome.statusCode >= 400 &&
              preRefreshOutcome.statusCode <= 599
                ? preRefreshOutcome.statusCode
                : 503,
            headers,
          },
        );
      }
    }
    const tokenSnapshot = this.inMemoryToken;
    const startTokenGen = this.tokenGeneration;
    const baseHeaders = this.getHeaders(hasJsonBody);
    const mergedHeaders: Record<string, string> = {
      ...baseHeaders,
      ...(init?.headers && !(init.headers instanceof Headers) && !Array.isArray(init.headers)
        ? (init.headers as Record<string, string>)
        : {}),
    };

    const bounded = createBoundedAbortSignal(
      EXPORT_REQUEST_TIMEOUT_MS,
      init?.signal as AbortSignal | undefined,
    );

    let response: Response;
    try {
      response = await fetch(`${API_BASE_URL}${endpoint}`, {
        ...init,
        method,
        headers: mergedHeaders,
        credentials: "include",
        signal: bounded.signal,
      });
    } catch (err: unknown) {
      const timedOut = bounded.didTimeout();
      const externallyAborted = bounded.wasExternallyAborted();
      if (!externallyAborted && this.authEpoch === startEpoch) {
        this.dispatchWindowEvent("nueways:network-offline", {
          statusCode: timedOut ? 408 : 0,
          error: err,
          endpoint,
        });
      }
      return new Response(
        JSON.stringify({
          success: false,
          error: timedOut
            ? "RequestTimeout"
            : externallyAborted
              ? "RequestAborted"
              : "Network Error",
          message: timedOut
            ? "Download timed out waiting for server response. Please retry."
            : externallyAborted
              ? "Download was cancelled."
              : "Connection interrupted. Please check your internet connection and try again.",
        }),
        {
          status: timedOut ? 408 : 503,
          headers: { "Content-Type": "application/json" },
        },
      );
    } finally {
      bounded.cleanup();
    }

    if (this.authEpoch !== startEpoch) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "SessionChanged",
          message: "Session changed while request was in flight.",
        }),
        { status: 409, headers: { "Content-Type": "application/json" } },
      );
    }

    if (response.status === 429) {
      const parsedRetrySec = parseRetryAfterSeconds(response.headers);
      this.recordRateLimitCooldown(endpoint, parsedRetrySec);
      return response;
    }

    if (
      response.status === 502 ||
      response.status === 503 ||
      response.status === 504
    ) {
      this.dispatchWindowEvent("nueways:network-offline", {
        statusCode: response.status,
        endpoint,
      });
      return response;
    }

    if (response.status === 401 && !hasRetried) {
      const liveToken = this.inMemoryToken;
      const liveExpMs = liveToken ? decodeJwtExpMs(liveToken) : null;
      if (
        this.authEpoch === startEpoch &&
        Boolean(liveToken) &&
        liveToken !== tokenSnapshot &&
        this.tokenGeneration > startTokenGen &&
        (liveExpMs === null || liveExpMs > Date.now())
      ) {
        return this.authorizedFetch(endpoint, init, true);
      }
      if (this.authEpoch !== startEpoch) {
        return new Response(
          JSON.stringify({
            success: false,
            error: "SessionChanged",
            message: "Session changed while request was in flight.",
          }),
          { status: 409, headers: { "Content-Type": "application/json" } },
        );
      }
      const outcome = await this.refreshSessionSingleFlight(tokenSnapshot);
      if (outcome.status === "refreshed" && this.authEpoch === startEpoch) {
        return this.authorizedFetch(endpoint, init, true);
      }
      if (outcome.status === "transient_error") {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (outcome.retryAfterSeconds !== undefined) {
          headers["Retry-After"] = String(outcome.retryAfterSeconds);
        }
        return new Response(
          JSON.stringify({
            success: false,
            error: outcome.error,
            message: outcome.message,
            ...(outcome.retryAfterSeconds !== undefined
              ? { retryAfterSeconds: outcome.retryAfterSeconds }
              : {}),
          }),
          {
            status:
              outcome.statusCode >= 400 && outcome.statusCode <= 599
                ? outcome.statusCode
                : 503,
            headers,
          },
        );
      }
      if (
        outcome.status === "unauthorized" &&
        this.authEpoch === startEpoch &&
        !this.refreshPromise &&
        this.inMemoryToken === tokenSnapshot
      ) {
        this.onUnauthorizedHandler?.({
          authEpoch: startEpoch,
          tokenSnapshot,
        });
      }
    }

    if (response.ok) {
      this.clearRateLimitCooldown(endpoint);
      this.dispatchWindowEvent("nueways:network-online", { endpoint });
    }

    return response;
  }

  async get<T>(
    endpoint: string,
    options?: { cacheTtlMs?: number; signal?: AbortSignal; timeoutMs?: number },
  ): Promise<ApiResponse<T>> {
    const authScope = `${this.authEpoch}::${this.resolveCurrentToken() || "cookie"}`;
    const requestKey = `${authScope}::${endpoint}`;

    if (options?.cacheTtlMs && options.cacheTtlMs > 0) {
      const cached = this.shortCache.get(requestKey);
      if (cached && cached.expiresAt > Date.now()) {
        return cached.value as ApiResponse<T>;
      }
    }

    if (!options?.signal) {
      const existing = this.inflightGets.get(requestKey);
      if (existing) {
        return existing as Promise<ApiResponse<T>>;
      }
    }

    const requestPromise = this.performRequestWithRetry<T>(
      endpoint,
      () => ({
        method: "GET",
        headers: this.getHeaders(false),
        credentials: "include",
      }),
      {
        signal: options?.signal,
        timeoutMs: options?.timeoutMs,
      },
    ).then((result) => {
      if (result.success && options?.cacheTtlMs && options.cacheTtlMs > 0) {
        this.shortCache.set(requestKey, {
          expiresAt: Date.now() + options.cacheTtlMs,
          value: result as ApiResponse<unknown>,
        });
      }
      return result;
    });

    if (!options?.signal) {
      this.inflightGets.set(
        requestKey,
        requestPromise as Promise<ApiResponse<unknown>>,
      );
      requestPromise.finally(() => {
        if (this.inflightGets.get(requestKey) === requestPromise) {
          this.inflightGets.delete(requestKey);
        }
      });
    }

    return requestPromise;
  }

  async post<T, B = unknown>(
    endpoint: string,
    body: B,
    options?: { signal?: AbortSignal; timeoutMs?: number },
  ): Promise<ApiResponse<T>> {
    const res = await this.performRequestWithRetry<T>(
      endpoint,
      () => ({
        method: "POST",
        headers: this.getHeaders(true),
        body: JSON.stringify(body),
        credentials: "include",
      }),
      {
        signal: options?.signal,
        timeoutMs: options?.timeoutMs,
      },
    );
    if (res.success && !endpoint.includes("/auth/")) {
      this.shortCache.clear();
      this.inflightGets.clear();
    }
    return res;
  }

  async postFormData<T>(
    endpoint: string,
    formData: FormData,
  ): Promise<ApiResponse<T>> {
    const res = await this.performRequestWithRetry<T>(
      endpoint,
      () => ({
        method: "POST",
        headers: this.getHeaders(false),
        body: formData,
        credentials: "include",
      }),
      { timeoutMs: UPLOAD_REQUEST_TIMEOUT_MS },
    );
    if (res.success) {
      this.shortCache.clear();
      this.inflightGets.clear();
    }
    return res;
  }

  async patch<T, B = unknown>(
    endpoint: string,
    body: B,
  ): Promise<ApiResponse<T>> {
    const res = await this.performRequestWithRetry<T>(endpoint, () => ({
      method: "PATCH",
      headers: this.getHeaders(true),
      body: JSON.stringify(body),
      credentials: "include",
    }));
    if (res.success) {
      this.shortCache.clear();
      this.inflightGets.clear();
    }
    return res;
  }

  async delete<T>(endpoint: string): Promise<ApiResponse<T>> {
    const res = await this.performRequestWithRetry<T>(
      endpoint,
      () => ({
        method: "DELETE",
        headers: this.getHeaders(false),
        credentials: "include",
      }),
      { notFoundLabel: "Not Found" },
    );
    if (res.success) {
      this.shortCache.clear();
      this.inflightGets.clear();
    }
    return res;
  }
}

export const api = new ApiClient();
