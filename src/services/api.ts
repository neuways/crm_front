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
const REFRESH_LEAD_WINDOW_MS = 60_000;

interface AuthSyncMessage {
  type: "TOKEN_REFRESHED" | "LOGOUT" | "LOGIN";
  token?: string | null;
  user?: UserProfile | null;
  refreshedAt?: number;
  senderId?: string;
}

type RefreshOutcome =
  | { status: "refreshed"; token: string | null; user?: UserProfile }
  | { status: "unauthorized" }
  | {
      status: "transient_error";
      statusCode: number;
      error: string;
      message: string;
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
    endpoint.includes("/auth/logout")
  );
};

class ApiClient {
  private onUnauthorizedHandler?: () => void;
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
  private inflightGets = new Map<string, Promise<ApiResponse<unknown>>>();
  private shortCache = new Map<string, CacheEntry<unknown>>();
  private refreshPromise: Promise<RefreshOutcome> | null = null;
  private lastRefreshTimestamp = 0;
  private lastRefreshedFromBroadcastAt = 0;
  private authChannel: BroadcastChannel | null = null;
  private readonly tabId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

  constructor() {
    this.initBroadcastChannel();
  }

  private initBroadcastChannel(): void {
    if (
      typeof window === "undefined" ||
      typeof BroadcastChannel === "undefined"
    ) {
      return;
    }

    try {
      this.authChannel = new BroadcastChannel(AUTH_SYNC_CHANNEL);
      this.authChannel.onmessage = (event: MessageEvent<AuthSyncMessage>) => {
        const msg = event?.data;
        if (!msg || msg.senderId === this.tabId) return;

        if (msg.type === "TOKEN_REFRESHED") {
          this.inMemoryToken = msg.token ?? null;
          this.lastRefreshedFromBroadcastAt = msg.refreshedAt || Date.now();
          this.lastRefreshTimestamp = this.lastRefreshedFromBroadcastAt;
          this.inflightGets.clear();
          this.onSessionRefreshedHandler?.(
            this.inMemoryToken,
            msg.user ?? undefined,
          );
        } else if (msg.type === "LOGIN") {
          this.inMemoryToken = msg.token ?? null;
          this.inflightGets.clear();
          this.shortCache.clear();
          this.onRemoteLoginHandler?.(this.inMemoryToken, msg.user);
        } else if (msg.type === "LOGOUT") {
          this.inMemoryToken = null;
          this.inflightGets.clear();
          this.shortCache.clear();
          this.onRemoteLogoutHandler?.();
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

  broadcastLogin(token: string | null, user: UserProfile): void {
    this.postAuthSync({ type: "LOGIN", token, user, refreshedAt: Date.now() });
  }

  broadcastLogout(): void {
    this.postAuthSync({ type: "LOGOUT" });
  }

  clearReadCache(): void {
    this.shortCache.clear();
    this.inflightGets.clear();
  }

  setToken(token: string | null): void {
    this.inMemoryToken = token;
    this.inflightGets.clear();
    this.shortCache.clear();
  }

  getToken(): string | null {
    return this.inMemoryToken;
  }

  setUnauthorizedHandler(handler: () => void): void {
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
    return (
      this.inMemoryToken ||
      (typeof localStorage !== "undefined"
        ? localStorage.getItem("nueways_auth_token")
        : null)
    );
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

  /**
   * Single-flight refresh coordinator across concurrent requests AND across browser tabs.
   * Ensures at most one POST /auth/refresh hits the backend when tokens near expiry or return 401.
   */
  async refreshSessionSingleFlight(
    staleTokenSnapshot?: string | null,
  ): Promise<RefreshOutcome> {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    const executeRefresh = async (): Promise<RefreshOutcome> => {
      const lockWaitStartedAt = Date.now();

      return this.runWithCrossTabLock<RefreshOutcome>(async () => {
        // Yield briefly so any BroadcastChannel message posted by the lock's previous holder is processed
        await Promise.resolve();

        if (
          this.inMemoryToken &&
          this.inMemoryToken !== staleTokenSnapshot &&
          this.lastRefreshedFromBroadcastAt >= lockWaitStartedAt - 1000 &&
          (decodeJwtExpMs(this.inMemoryToken) ?? 0) > Date.now()
        ) {
          return { status: "refreshed", token: this.inMemoryToken };
        }

        try {
          const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({}),
            credentials: "include",
          });

          let body: ParsedResponseBody = {};
          try {
            body = (await response.json()) as ParsedResponseBody;
          } catch {
            // Non-JSON response
          }

          if (!response.ok) {
            if (response.status === 401) {
              return { status: "unauthorized" };
            }

            if (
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
            };
          }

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
            };
          }

          const now = Date.now();
          this.inMemoryToken = nextToken;
          this.lastRefreshTimestamp = now;
          this.inflightGets.clear();
          this.shortCache.clear();
          this.onSessionRefreshedHandler?.(this.inMemoryToken, nextUser);
          this.postAuthSync({
            type: "TOKEN_REFRESHED",
            token: this.inMemoryToken,
            user: nextUser ?? null,
            refreshedAt: now,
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
          this.dispatchWindowEvent("nueways:network-offline", {
            statusCode: 0,
            error: err,
            endpoint: "/auth/refresh",
          });
          return {
            status: "transient_error",
            statusCode: 0,
            error: "Network Error",
            message:
              err instanceof Error
                ? err.message
                : "Unable to connect to Nueways backend server.",
          };
        }
      });
    };

    this.refreshPromise = executeRefresh()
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
        this.refreshPromise = null;
      });

    return this.refreshPromise;
  }

  private async ensureFreshTokenIfExpiring(endpoint: string): Promise<void> {
    if (
      isAuthBypassEndpoint(endpoint) ||
      endpoint.includes("/auth/me") ||
      endpoint.includes("/health")
    ) {
      return;
    }

    const token = this.inMemoryToken;
    if (!token) return;

    const expMs = decodeJwtExpMs(token);
    if (!expMs) return;

    const timeLeftMs = expMs - Date.now();
    if (
      timeLeftMs <= REFRESH_LEAD_WINDOW_MS &&
      Date.now() - this.lastRefreshTimestamp > 5000
    ) {
      await this.refreshSessionSingleFlight(token);
    }
  }

  private buildErrorResponse<T>(
    status: number,
    data: ParsedResponseBody,
    defaultNotFound?: string,
  ): ApiResponse<T> {
    return {
      success: false,
      statusCode: status,
      error:
        data?.error ||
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
      message: data?.message || `Request failed with HTTP status ${status}`,
      data: data?.data as T | undefined,
      isDuplicate: Boolean(data?.isDuplicate),
      duplicateType: data?.duplicateType,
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
    },
  ): Promise<ApiResponse<T>> {
    await this.ensureFreshTokenIfExpiring(endpoint);
    const tokenSnapshot = this.inMemoryToken;

    try {
      const response = await fetch(`${API_BASE_URL}${endpoint}`, buildInit());

      let data: ParsedResponseBody = {};
      try {
        data = (await response.json()) as ParsedResponseBody;
      } catch {
        // Non-JSON response
      }

      if (!response.ok) {
        if (response.status === 401 && !isAuthBypassEndpoint(endpoint)) {
          if (!options?.hasRetried && !endpoint.includes("/auth/me")) {
            const refreshOutcome =
              await this.refreshSessionSingleFlight(tokenSnapshot);

            if (refreshOutcome.status === "refreshed") {
              return this.performRequestWithRetry<T>(endpoint, buildInit, {
                ...options,
                hasRetried: true,
              });
            }

            if (refreshOutcome.status === "transient_error") {
              return {
                success: false,
                statusCode: refreshOutcome.statusCode,
                error: refreshOutcome.error,
                message: refreshOutcome.message,
              };
            }
          }

          if (!options?.hasRetried && !endpoint.includes("/auth/me")) {
            this.onUnauthorizedHandler?.();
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

      this.dispatchWindowEvent("nueways:network-online", { endpoint });

      return {
        success: data?.success !== false,
        statusCode: response.status,
        ...(data as Record<string, unknown>),
      } as ApiResponse<T>;
    } catch (err: unknown) {
      this.dispatchWindowEvent("nueways:network-offline", {
        statusCode: 0,
        error: err,
        endpoint,
      });
      return {
        success: false,
        statusCode: 0,
        error: "Network Error",
        message:
          err instanceof Error
            ? err.message
            : "Unable to connect to Nueways backend server.",
      };
    }
  }

  /**
   * Raw fetch helper with Bearer token + credentials + single-flight 401 refresh for binary downloads.
   */
  async authorizedFetch(
    endpoint: string,
    hasRetried = false,
  ): Promise<Response> {
    await this.ensureFreshTokenIfExpiring(endpoint);
    const tokenSnapshot = this.inMemoryToken;
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: "GET",
      headers: this.getHeaders(false),
      credentials: "include",
    });

    if (response.status === 401 && !hasRetried) {
      const outcome = await this.refreshSessionSingleFlight(tokenSnapshot);
      if (outcome.status === "refreshed") {
        return this.authorizedFetch(endpoint, true);
      }
      if (outcome.status === "unauthorized") {
        this.onUnauthorizedHandler?.();
      }
    }

    return response;
  }

  async get<T>(
    endpoint: string,
    options?: { cacheTtlMs?: number; signal?: AbortSignal },
  ): Promise<ApiResponse<T>> {
    const authScope = this.resolveCurrentToken() || "cookie";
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

    const requestPromise = this.performRequestWithRetry<T>(endpoint, () => ({
      method: "GET",
      headers: this.getHeaders(false),
      credentials: "include",
      ...(options?.signal ? { signal: options.signal } : {}),
    })).then((result) => {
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
  ): Promise<ApiResponse<T>> {
    const res = await this.performRequestWithRetry<T>(endpoint, () => ({
      method: "POST",
      headers: this.getHeaders(true),
      body: JSON.stringify(body),
      credentials: "include",
    }));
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
    const res = await this.performRequestWithRetry<T>(endpoint, () => ({
      method: "POST",
      headers: this.getHeaders(false),
      body: formData,
      credentials: "include",
    }));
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
