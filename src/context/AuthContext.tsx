/**
 * Nueways CRM - Authentication Context & Provider
 *
 * Provides centralized session state, rotating refresh session recovery,
 * cross-tab login/logout synchronization, network-resilient session preservation,
 * and explicit demonstration mode toggles.
 */

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import {
  UserProfile,
  LoginCredentials,
  AuthContextType,
} from "../types/auth.types.js";
import { authService } from "../services/auth.service.js";
import { api } from "../services/api.js";
import { fcmService } from "../services/fcm.service.js";

export const AuthContext = createContext<AuthContextType | undefined>(
  undefined,
);

const TOKEN_KEY = "nueways_auth_token";
const USER_KEY = "nueways_user";
const DEMO_MODE_KEY = "nueways_demo_mode";
const SESSION_VERIFY_RETRY_DELAYS_MS = [1500, 3500] as const;

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);

  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => {
    return sessionStorage.getItem(DEMO_MODE_KEY) === "true";
  });

  const [isInitializing, setIsInitializing] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [cooldownUntilMs, setCooldownUntilMs] = useState<number | null>(null);
  const [retryAfterSeconds, setRetryAfterSeconds] = useState<number>(0);
  const [loginCooldownUntilMs, setLoginCooldownUntilMs] = useState<number | null>(null);
  const [loginRetryAfterSeconds, setLoginRetryAfterSeconds] = useState<number>(0);

  const userRef = useRef<UserProfile | null>(null);
  userRef.current = user;
  const lastRestoreUnauthAtRef = useRef<number>(0);
  const lastReconnectAttemptAtRef = useRef<number>(0);
  const pendingReverifyRef = useRef<boolean>(false);
  const restoreInFlight = useRef<Promise<void> | null>(null);
  const sessionGeneration = useRef(0);
  const retryOwner = useRef<{ generation: number; epoch: number } | null>(null);
  const autoRetryUsed = useRef(false);

  const startRateLimitCooldown = useCallback((seconds?: number) => {
    const safeSec =
      typeof seconds === "number" && Number.isFinite(seconds) && seconds > 0
        ? Math.min(3600, Math.ceil(seconds))
        : 15;
    const targetMs = Date.now() + safeSec * 1000;
    setCooldownUntilMs((prev) => (prev && prev > targetMs ? prev : targetMs));
    setRetryAfterSeconds((prev) => Math.max(prev, safeSec));
  }, []);

  const startLoginRateLimitCooldown = useCallback((seconds?: number) => {
    const safeSec =
      typeof seconds === "number" && Number.isFinite(seconds) && seconds > 0
        ? Math.min(3600, Math.ceil(seconds))
        : 15;
    const targetMs = Date.now() + safeSec * 1000;
    setLoginCooldownUntilMs((prev) => (prev && prev > targetMs ? prev : targetMs));
    setLoginRetryAfterSeconds((prev) => Math.max(prev, safeSec));
  }, []);

  const clearRateLimitCooldownState = useCallback(() => {
    setCooldownUntilMs(null);
    setRetryAfterSeconds(0);
  }, []);

  const clearLoginRateLimitCooldownState = useCallback(() => {
    setLoginCooldownUntilMs(null);
    setLoginRetryAfterSeconds(0);
  }, []);

  useEffect(() => {
    if (cooldownUntilMs === null) {
      setRetryAfterSeconds(0);
      return;
    }

    const updateRemaining = () => {
      const remMs = cooldownUntilMs - Date.now();
      if (remMs <= 0) {
        setCooldownUntilMs(null);
        setRetryAfterSeconds(0);
        return false;
      }
      setRetryAfterSeconds(Math.ceil(remMs / 1000));
      return true;
    };

    if (!updateRemaining()) return;
    const timer = setInterval(() => {
      if (!updateRemaining()) {
        clearInterval(timer);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownUntilMs]);

  useEffect(() => {
    if (loginCooldownUntilMs === null) {
      setLoginRetryAfterSeconds(0);
      return;
    }

    const updateRemaining = () => {
      const remMs = loginCooldownUntilMs - Date.now();
      if (remMs <= 0) {
        setLoginCooldownUntilMs(null);
        setLoginRetryAfterSeconds(0);
        return false;
      }
      setLoginRetryAfterSeconds(Math.ceil(remMs / 1000));
      return true;
    };

    if (!updateRemaining()) return;
    const timer = setInterval(() => {
      if (!updateRemaining()) {
        clearInterval(timer);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [loginCooldownUntilMs]);

  const clearClientSession = useCallback(
    (trigger: string = "unspecified") => {
      console.info("[CRM session]", {
        event: "session_cleared",
        trigger,
        ts: new Date().toISOString(),
      });
      sessionGeneration.current += 1;
      retryOwner.current = null;
      autoRetryUsed.current = false;
      clearRateLimitCooldownState();
      setIsInitializing(false);
      setSessionError(null);
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      sessionStorage.removeItem(DEMO_MODE_KEY);
      api.setToken(null);
      api.setCurrentUser(null);
      setToken(null);
      setUser(null);
      setIsDemoMode(false);
      pendingReverifyRef.current = false;
    },
    [clearRateLimitCooldownState],
  );

  // Centralized logout: Clears client-side session, unregisters FCM device token, and revokes server refresh session
  const logout = useCallback(() => {
    const capturedToken = api.getToken();
    const hadSession = Boolean(userRef.current || capturedToken);
    const deviceCleanupPayload = hadSession
      ? fcmService.cleanupOnLogout(capturedToken)
      : undefined;
    api.broadcastLogout();
    clearClientSession("explicit_logout");

    // Concurrently trigger backend logout to revoke refresh family & clear HttpOnly cookies
    if (hadSession) {
      authService.logout(deviceCleanupPayload).catch((err) => {
        console.error("Logout error clearing session cookie on server:", err);
      });
    }
  }, [clearClientSession]);

  const applyVerifiedUser = useCallback(
    (profile: UserProfile, nextToken?: string | null) => {
      const normalizedUser: UserProfile = {
        id: profile.id,
        name: profile.name,
        email: profile.email,
        phone: profile.phone ?? null,
        role: profile.role,
        isActive: profile.isActive ?? true,
        mustChangePassword: Boolean(profile.mustChangePassword),
        avatarUrl: profile.avatarUrl,
      };

      if (nextToken && nextToken !== api.getToken()) {
        api.setToken(nextToken);
        setToken(nextToken);
      } else if (nextToken) {
        setToken((prev) => (prev === nextToken ? prev : nextToken));
      }

      const existing = userRef.current;
      const isSameProfile =
        existing !== null &&
        existing.id === normalizedUser.id &&
        existing.name === normalizedUser.name &&
        existing.email === normalizedUser.email &&
        (existing.phone ?? null) === (normalizedUser.phone ?? null) &&
        existing.role === normalizedUser.role &&
        (existing.isActive ?? true) === (normalizedUser.isActive ?? true) &&
        Boolean(existing.mustChangePassword) ===
          Boolean(normalizedUser.mustChangePassword) &&
        existing.avatarUrl === normalizedUser.avatarUrl;

      if (isSameProfile && existing) {
        api.setCurrentUser(existing);
      } else {
        setUser(normalizedUser);
        userRef.current = normalizedUser;
        api.setCurrentUser(normalizedUser);
        localStorage.setItem(USER_KEY, JSON.stringify(normalizedUser));
      }
      // Never keep long-lived tokens in localStorage
      localStorage.removeItem(TOKEN_KEY);
      lastRestoreUnauthAtRef.current = 0;
      pendingReverifyRef.current = false;
      // API success clears its own endpoint. Preserve unrelated Retry-After windows.
      retryOwner.current = null;
      autoRetryUsed.current = false;
      clearRateLimitCooldownState();
      setSessionError(null);
      setIsInitializing(false);
    },
    [clearRateLimitCooldownState],
  );

  const restoreSession = useCallback((): Promise<void> => {
    if (restoreInFlight.current) return restoreInFlight.current;
    if (sessionStorage.getItem(DEMO_MODE_KEY) === "true") {
      setSessionError(null);
      setIsInitializing(false);
      return Promise.resolve();
    }
    // Prevent React StrictMode immediate double-probe right after a terminal unauthenticated check
    if (
      !userRef.current &&
      !pendingReverifyRef.current &&
      lastRestoreUnauthAtRef.current > 0 &&
      Date.now() - lastRestoreUnauthAtRef.current < 1500
    ) {
      setIsInitializing(false);
      return Promise.resolve();
    }

    const generation = sessionGeneration.current;
    const isCurrent = () => generation === sessionGeneration.current;

    // Start with /me. The API client enforces its own endpoint-specific cooldown
    // before sending /me or, only after a 401, attempting /refresh.
    retryOwner.current = null;
    setSessionError(null);
    if (!userRef.current) {
      setIsInitializing(true);
    }

    const stopWithTemporaryError = (
      message?: string,
      options?: { isRateLimit?: boolean; retryAfterSec?: number },
    ) => {
      if (!isCurrent()) return;
      if (options?.isRateLimit) {
        pendingReverifyRef.current = false;
        if (!userRef.current && !autoRetryUsed.current) {
          retryOwner.current = { generation, epoch: api.getAuthEpoch() };
        }
        startRateLimitCooldown(options.retryAfterSec);
        // Never log out an already-authenticated employee solely because of HTTP 429
        if (!userRef.current) {
          setUser(null);
        }
        setSessionError(
          message || "Too many requests. Please wait before trying again.",
        );
      } else {
        pendingReverifyRef.current = true;
        // Never grant protected access using an unverified cached profile.
        if (!userRef.current) {
          setUser(null);
        }
        setSessionError(
          message ||
            "Unable to verify your session because the server is unreachable or starting up. Please retry.",
        );
      }
      setIsInitializing(false);
    };

    const work = (async () => {
      let lastErrorMessage: string | undefined;
      let needsRefreshOnly = false;
      let useLegacyMeFlow = false;

      for (
        let attempt = 0;
        attempt <= SESSION_VERIFY_RETRY_DELAYS_MS.length;
        attempt++
      ) {
        if (!isCurrent()) return;

        try {
          if (!useLegacyMeFlow && !needsRefreshOnly) {
            const boot = await authService.bootstrapSession();
            if (!isCurrent()) return;

            if (boot.success && boot.data?.user && boot.data?.token) {
              applyVerifiedUser(boot.data.user, boot.data.token);
              return;
            }

            if (boot.statusCode === 404) {
              // Rolling deployment compatibility: backend predates POST /auth/session.
              useLegacyMeFlow = true;
            } else if (boot.statusCode === 429) {
              stopWithTemporaryError(boot.message, {
                isRateLimit: true,
                retryAfterSec: boot.retryAfterSeconds,
              });
              return;
            } else if (boot.statusCode === 401) {
              lastRestoreUnauthAtRef.current = Date.now();
              clearClientSession(
                `session_unauthorized:${boot.error || "Unauthorized"}`,
              );
              return;
            } else if (boot.statusCode === 403 || boot.statusCode === 400) {
              stopWithTemporaryError(boot.message || boot.error);
              return;
            } else {
              // Transient error (incl. 409 RefreshConflict, 408, 500, 502, 503, 504, 0)
              lastErrorMessage = boot.message || boot.error;
            }
          }

          if (useLegacyMeFlow && !needsRefreshOnly) {
            const res = await authService.getMe();
            if (!isCurrent()) return;

            if (res.success && res.data?.user) {
              applyVerifiedUser(res.data.user, api.getToken());
              return;
            }

            if (res.statusCode === 429) {
              stopWithTemporaryError(res.message, {
                isRateLimit: true,
                retryAfterSec: res.retryAfterSeconds,
              });
              return;
            }

            if (res.statusCode === 401) {
              needsRefreshOnly = true;
            } else if (
              res.statusCode === 400 ||
              res.statusCode === 403 ||
              res.statusCode === 404
            ) {
              // Never clear an otherwise valid session on non-authentication errors.
              stopWithTemporaryError(res.message || res.error);
              return;
            } else {
              lastErrorMessage = res.message || res.error;
            }
          }

          if (needsRefreshOnly) {
            const refreshed = await authService.refresh();
            if (!isCurrent()) return;

            if (refreshed.success && refreshed.data?.user) {
              applyVerifiedUser(refreshed.data.user, refreshed.data.token);
              return;
            }
            if (refreshed.statusCode === 429) {
              stopWithTemporaryError(refreshed.message, {
                isRateLimit: true,
                retryAfterSec: refreshed.retryAfterSeconds,
              });
              return;
            }
            if (refreshed.statusCode === 401) {
              lastRestoreUnauthAtRef.current = Date.now();
              clearClientSession(
                `refresh_unauthorized:${refreshed.error || "Unauthorized"}`,
              );
              return;
            }
            // Recoverable error (incl. 409 RefreshConflict, 5xx, 408, 0): preserve session
            lastErrorMessage = refreshed.message || refreshed.error;
          }
        } catch (err: unknown) {
          if (!isCurrent()) return;
          lastErrorMessage =
            err instanceof Error ? err.message : "Network connection error.";
        }

        const isOffline =
          typeof navigator !== "undefined" && navigator.onLine === false;
        if (isOffline || attempt >= SESSION_VERIFY_RETRY_DELAYS_MS.length) {
          break;
        }

        const baseDelay = SESSION_VERIFY_RETRY_DELAYS_MS[attempt];
        const jitter = Math.floor(Math.random() * 400);
        await new Promise((resolve) => setTimeout(resolve, baseDelay + jitter));
      }

      stopWithTemporaryError(lastErrorMessage);
    })();
    restoreInFlight.current = work.finally(() => {
      restoreInFlight.current = null;
    });
    return restoreInFlight.current;
  }, [applyVerifiedUser, clearClientSession, startRateLimitCooldown]);

  // One automatic probe after cooldown. A second 429 requires a manual retry.
  useEffect(() => {
    const owner = retryOwner.current;
    if (
      !owner ||
      cooldownUntilMs !== null ||
      isInitializing ||
      isLoading ||
      user ||
      isDemoMode ||
      !sessionError ||
      autoRetryUsed.current
    ) {
      return;
    }
    if (typeof window === "undefined") return;

    const retry = () => {
      if (
        retryOwner.current !== owner ||
        owner.generation !== sessionGeneration.current ||
        owner.epoch !== api.getAuthEpoch() ||
        userRef.current ||
        restoreInFlight.current
      ) {
        return;
      }
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        return;
      }
      const remainingMe = Math.max(
        api.getRateLimitCooldownSeconds("/auth/session"),
        api.getRateLimitCooldownSeconds("/auth/me"),
      );
      if (remainingMe > 0) {
        startRateLimitCooldown(remainingMe);
        return;
      }
      retryOwner.current = null;
      autoRetryUsed.current = true;
      console.info("[CRM session]", {
        event: "auto_retry_start",
        trigger: "cooldown_expired",
        ts: new Date().toISOString(),
      });
      void restoreSession();
    };
    const timer = window.setTimeout(retry, 100 + Math.floor(Math.random() * 250));
    window.addEventListener("online", retry);
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", retry);
    }
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", retry);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", retry);
      }
    };
  }, [
    cooldownUntilMs,
    isInitializing,
    isLoading,
    user,
    isDemoMode,
    sessionError,
    restoreSession,
    startRateLimitCooldown,
  ]);

  const retrySessionVerification = useCallback(async (): Promise<void> => {
    if (restoreInFlight.current) {
      return restoreInFlight.current;
    }
    autoRetryUsed.current = false;
    console.info("[CRM session]", {
      event: "manual_retry_start",
      trigger: "user_click",
      ts: new Date().toISOString(),
    });
    await restoreSession();
  }, [restoreSession]);

  // Wire single-flight refresh, genuine 401 unauthorized handling, and multi-tab sync
  // before triggering initial session restoration.
  useEffect(() => {
    api.setUnauthorizedHandler((ctx) => {
      if (ctx && ctx.authEpoch !== api.getAuthEpoch()) {
        return;
      }
      if (!userRef.current && !api.getToken()) {
        return;
      }
      clearClientSession("api_401_unauthorized");
    });
    api.setSessionRefreshedHandler((newToken, refreshedUser) => {
      if (newToken) {
        setToken(newToken);
      }
      if (refreshedUser) {
        applyVerifiedUser(refreshedUser, newToken);
      }
    });
    api.setRemoteLogoutHandler(() => {
      clearClientSession("cross_tab_logout");
    });
    api.setRemoteLoginHandler((nextToken, nextUser) => {
      if (nextUser) {
        sessionGeneration.current += 1;
        sessionStorage.removeItem(DEMO_MODE_KEY);
        setIsDemoMode(false);
        applyVerifiedUser(nextUser, nextToken);
      }
    });
  }, [applyVerifiedUser, clearClientSession]);

  useEffect(() => {
    void restoreSession();
  }, [restoreSession]);

  // Retry pending verification only on explicit reconnection events (never during active 429 cooldown).
  useEffect(() => {
    const retryOnReconnect = () => {
      const nowMs = Date.now();
      if (nowMs - lastReconnectAttemptAtRef.current < 1500) {
        return;
      }
      if (
        pendingReverifyRef.current &&
        !restoreInFlight.current &&
        api.getRateLimitCooldownSeconds("/auth/session") === 0 &&
        api.getRateLimitCooldownSeconds("/auth/me") === 0 &&
        (typeof navigator === "undefined" || navigator.onLine !== false)
      ) {
        lastReconnectAttemptAtRef.current = nowMs;
        void restoreSession();
      }
    };
    window.addEventListener("online", retryOnReconnect);
    window.addEventListener("nueways:reconnected", retryOnReconnect);
    return () => {
      window.removeEventListener("online", retryOnReconnect);
      window.removeEventListener("nueways:reconnected", retryOnReconnect);
    };
  }, [restoreSession]);

  // Listen to 403 PasswordChangeRequired interceptor: Enforce tamper-proof security state
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handlePasswordChangeRequired = () => {
      setUser((prev) => {
        if (!prev || prev.mustChangePassword) return prev;
        const updated = { ...prev, mustChangePassword: true };
        localStorage.setItem(USER_KEY, JSON.stringify(updated));
        return updated;
      });
    };

    window.addEventListener(
      "nueways:password-change-required",
      handlePasswordChangeRequired,
    );
    return () =>
      window.removeEventListener(
        "nueways:password-change-required",
        handlePasswordChangeRequired,
      );
  }, []);

  // Unified lifecycle recovery: resume token freshness on mobile screen unlock,
  // tab focus, bfcache restoration, and network reconnection, plus FCM refresh.
  useEffect(() => {
    if (isInitializing || isDemoMode || !user?.id) {
      return;
    }

    let cancelled = false;
    const startSync = () => {
      if (cancelled) return;
      void fcmService.syncAuthenticatedDevice(user.id, {
        requestPermission: false,
      });
    };

    let idleHandle: number | undefined;
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    const win =
      typeof window !== "undefined"
        ? (window as Window & {
            requestIdleCallback?: (
              cb: () => void,
              opts?: { timeout: number },
            ) => number;
            cancelIdleCallback?: (id: number) => void;
          })
        : undefined;

    if (win?.requestIdleCallback) {
      idleHandle = win.requestIdleCallback(startSync, { timeout: 1500 });
    } else {
      timeoutHandle = setTimeout(startSync, 150);
    }

    const handleResume = () => {
      if (cancelled) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      if (!restoreInFlight.current) {
        void api.checkAndRefreshOnResume();
      }
      void fcmService.refreshTokenIfNeeded(user.id);
    };

    const handlePageShow = () => {
      handleResume();
    };

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleResume);
    }
    if (typeof window !== "undefined") {
      window.addEventListener("focus", handleResume);
      window.addEventListener("pageshow", handlePageShow);
      window.addEventListener("online", handleResume);
    }

    return () => {
      cancelled = true;
      if (idleHandle !== undefined && win?.cancelIdleCallback) {
        win.cancelIdleCallback(idleHandle);
      }
      if (timeoutHandle !== undefined) {
        clearTimeout(timeoutHandle);
      }
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleResume);
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("focus", handleResume);
        window.removeEventListener("pageshow", handlePageShow);
        window.removeEventListener("online", handleResume);
      }
    };
  }, [user?.id, isDemoMode, isInitializing]);

  const login = async (
    credentials: LoginCredentials,
  ): Promise<{ success: boolean; error?: string; retryAfterSeconds?: number }> => {
    setIsLoading(true);
    try {
      const res = await authService.login(credentials);

      if (!res.success || !res.data) {
        if (res.statusCode === 429) {
          const waitSec = res.retryAfterSeconds ?? 15;
          startLoginRateLimitCooldown(waitSec);
          return {
            success: false,
            error:
              res.message ||
              "Too many requests. Please wait before trying again.",
            retryAfterSeconds: waitSec,
          };
        }
        return {
          success: false,
          error:
            res.message || res.error || "Invalid credentials or server error.",
        };
      }

      const receivedToken = res.data.token;
      const receivedUser: UserProfile = {
        id: res.data.user.id,
        name: res.data.user.name,
        email: res.data.user.email,
        phone: res.data.user.phone ?? null,
        role: res.data.user.role,
        isActive: true,
        mustChangePassword: Boolean(res.data.user.mustChangePassword),
      };

      sessionStorage.removeItem(DEMO_MODE_KEY);
      setIsDemoMode(false);
      sessionGeneration.current += 1;
      clearLoginRateLimitCooldownState();
      applyVerifiedUser(receivedUser, receivedToken);
      api.broadcastLogin(receivedToken, receivedUser);

      return { success: true };
    } catch (err: unknown) {
      return {
        success: false,
        error:
          err instanceof Error
            ? err.message
            : "An unexpected error occurred during login.",
      };
    } finally {
      setIsLoading(false);
    }
  };

  const clearMustChangePassword = useCallback(
    (newToken?: string, updatedUser?: UserProfile) => {
      if (newToken && updatedUser) {
        const normalized: UserProfile = {
          id: updatedUser.id,
          name: updatedUser.name,
          email: updatedUser.email,
          phone: updatedUser.phone ?? null,
          role: updatedUser.role,
          isActive: updatedUser.isActive ?? true,
          mustChangePassword: false,
          avatarUrl: updatedUser.avatarUrl,
        };
        sessionGeneration.current += 1;
        applyVerifiedUser(normalized, newToken);
        // Advance authEpoch and sync sibling tabs so stale pre-change tokens cannot overwrite this session
        api.broadcastLogin(newToken, normalized);
        return;
      }

      if (newToken) {
        api.setToken(newToken);
        setToken(newToken);
      }
      setUser((prev) => {
        if (!prev) return null;
        const updated = { ...prev, mustChangePassword: false };
        localStorage.setItem(USER_KEY, JSON.stringify(updated));
        return updated;
      });
    },
    [applyVerifiedUser],
  );

  const enterDemoMode = () => {
    sessionGeneration.current += 1;
    retryOwner.current = null;
    autoRetryUsed.current = false;
    clearRateLimitCooldownState();
    pendingReverifyRef.current = false;
    setSessionError(null);
    setIsInitializing(false);
    sessionStorage.setItem(DEMO_MODE_KEY, "true");
    setIsDemoMode(true);
    setUser({
      id: "demo-agent",
      name: "Demo Sales Agent",
      email: "sales.agent@neuways.local",
      role: "SALES",
      isActive: true,
    });
  };

  const exitDemoMode = () => {
    sessionGeneration.current += 1;
    retryOwner.current = null;
    autoRetryUsed.current = false;
    clearRateLimitCooldownState();
    pendingReverifyRef.current = false;
    setSessionError(null);
    sessionStorage.removeItem(DEMO_MODE_KEY);
    setIsDemoMode(false);
    setUser(null);
    setToken(null);
    api.setToken(null);
  };

  const isAuthenticated = Boolean(user);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated,
        isDemoMode,
        isInitializing,
        isLoading,
        sessionError,
        retryAfterSeconds,
        loginRetryAfterSeconds,
        retrySessionVerification,
        login,
        logout,
        clearMustChangePassword,
        enterDemoMode,
        exitDemoMode,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
