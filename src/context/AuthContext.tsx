/**
 * Nueways CRM - Authentication Context & Provider
 *
 * Provides centralized session state, rotating refresh session recovery,
 * cross-tab login/logout synchronization, network-resilient session preservation,
 * and explicit demonstration mode toggles.
 */

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { UserProfile, LoginCredentials, AuthContextType } from '../types/auth.types.js';
import { authService } from '../services/auth.service.js';
import { api } from '../services/api.js';
import { fcmService } from '../services/fcm.service.js';

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

const TOKEN_KEY = 'nueways_auth_token';
const USER_KEY = 'nueways_user';
const DEMO_MODE_KEY = 'nueways_demo_mode';

const isTransientStatus = (statusCode?: number): boolean => {
  return statusCode === 0 || statusCode === 500 || statusCode === 502 || statusCode === 503 || statusCode === 504;
};

const readStoredUser = (): UserProfile | null => {
  try {
    const stored = localStorage.getItem(USER_KEY);
    return stored ? (JSON.parse(stored) as UserProfile) : null;
  } catch {
    return null;
  }
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(() => readStoredUser());

  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => {
    return sessionStorage.getItem(DEMO_MODE_KEY) === 'true';
  });

  const [isInitializing, setIsInitializing] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const pendingReverifyRef = useRef<boolean>(false);

  const clearClientSession = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    sessionStorage.removeItem(DEMO_MODE_KEY);
    api.setToken(null);
    setToken(null);
    setUser(null);
    setIsDemoMode(false);
    pendingReverifyRef.current = false;
  }, []);

  // Centralized logout: Clears client-side session, unregisters FCM device token, and revokes server refresh session
  const logout = useCallback(() => {
    const capturedToken = api.getToken();
    const deviceCleanupPayload = fcmService.cleanupOnLogout(capturedToken);
    clearClientSession();
    api.broadcastLogout();

    // Concurrently trigger backend logout to revoke refresh family & clear HttpOnly cookies
    authService.logout(deviceCleanupPayload).catch((err) => {
      console.error('Logout error clearing session cookie on server:', err);
    });
  }, [clearClientSession]);

  const applyVerifiedUser = useCallback((profile: UserProfile, nextToken?: string | null) => {
    const normalizedUser: UserProfile = {
      id: profile.id,
      name: profile.name,
      email: profile.email,
      phone: profile.phone ?? null,
      role: profile.role,
      isActive: profile.isActive ?? true,
      mustChangePassword: Boolean(profile.mustChangePassword),
      avatarUrl: profile.avatarUrl
    };

    if (nextToken) {
      api.setToken(nextToken);
      setToken(nextToken);
    }

    setUser(normalizedUser);
    localStorage.setItem(USER_KEY, JSON.stringify(normalizedUser));
    // Never keep long-lived tokens in localStorage
    localStorage.removeItem(TOKEN_KEY);
    pendingReverifyRef.current = false;
  }, []);

  const restoreSession = useCallback(async (isInitialBoot = false) => {
    if (sessionStorage.getItem(DEMO_MODE_KEY) === 'true') {
      if (isInitialBoot) setIsInitializing(false);
      return;
    }

    const cachedUser = readStoredUser();

    try {
      const res = await authService.getMe();

      if (res.success && res.data?.user) {
        applyVerifiedUser(res.data.user);
        return;
      }

      // Access token expired or missing: attempt silent refresh via HttpOnly refresh cookie before logging out
      if (res.statusCode === 401) {
        const refreshRes = await authService.refresh();
        if (refreshRes.success && refreshRes.data?.user) {
          applyVerifiedUser(refreshRes.data.user, refreshRes.data.token);
          return;
        }

        if (isTransientStatus(refreshRes.statusCode)) {
          if (cachedUser) {
            pendingReverifyRef.current = true;
            if (typeof window !== 'undefined') {
              window.dispatchEvent(
                new CustomEvent('nueways:network-offline', {
                  detail: { statusCode: refreshRes.statusCode, endpoint: '/auth/refresh' }
                })
              );
            }
          } else {
            clearClientSession();
          }
          return;
        }

        clearClientSession();
        return;
      }

      // Temporary outage / backend restart (500/502/503/network 0): preserve cached session instead of forcing logout
      if (isTransientStatus(res.statusCode)) {
        if (cachedUser) {
          pendingReverifyRef.current = true;
          if (typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('nueways:network-offline', {
                detail: { statusCode: res.statusCode, endpoint: '/auth/me' }
              })
            );
          }
        } else {
          clearClientSession();
        }
        return;
      }

      clearClientSession();
    } catch {
      if (cachedUser) {
        pendingReverifyRef.current = true;
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('nueways:network-offline', { detail: { statusCode: 0, endpoint: '/auth/me' } })
          );
        }
      } else {
        clearClientSession();
      }
    } finally {
      if (isInitialBoot) {
        setIsInitializing(false);
      }
    }
  }, [applyVerifiedUser, clearClientSession]);

  // Restore session on application startup via HttpOnly cookies
  useEffect(() => {
    let isMounted = true;
    restoreSession(true).finally(() => {
      if (isMounted) {
        setIsInitializing(false);
      }
    });
    return () => {
      isMounted = false;
    };
  }, [restoreSession]);

  // Re-verify session seamlessly once backend/network recovers from a transient outage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleReconnected = () => {
      if (pendingReverifyRef.current) {
        restoreSession(false);
      }
    };
    window.addEventListener('nueways:reconnected', handleReconnected);
    return () => window.removeEventListener('nueways:reconnected', handleReconnected);
  }, [restoreSession]);

  // Wire single-flight refresh, genuine 401 unauthorized handling, and multi-tab sync
  useEffect(() => {
    api.setUnauthorizedHandler(() => {
      logout();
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
      clearClientSession();
    });
    api.setRemoteLoginHandler((nextToken, nextUser) => {
      if (nextUser) {
        sessionStorage.removeItem(DEMO_MODE_KEY);
        setIsDemoMode(false);
        applyVerifiedUser(nextUser, nextToken);
      }
    });
  }, [applyVerifiedUser, clearClientSession, logout]);

  // Listen to 403 PasswordChangeRequired interceptor: Enforce tamper-proof security state
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handlePasswordChangeRequired = () => {
      setUser((prev) => {
        if (!prev || prev.mustChangePassword) return prev;
        const updated = { ...prev, mustChangePassword: true };
        localStorage.setItem(USER_KEY, JSON.stringify(updated));
        return updated;
      });
    };

    window.addEventListener('nueways:password-change-required', handlePasswordChangeRequired);
    return () => window.removeEventListener('nueways:password-change-required', handlePasswordChangeRequired);
  }, []);

  // Synchronize Firebase Web Push registration & token refresh for active non-demo sessions
  useEffect(() => {
    if (isInitializing || isDemoMode || !user?.id) {
      return;
    }

    void fcmService.syncAuthenticatedDevice(user.id, { requestPermission: false });

    if (typeof document === 'undefined') {
      return;
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void fcmService.refreshTokenIfNeeded(user.id);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [user?.id, isDemoMode, isInitializing]);

  const login = async (credentials: LoginCredentials): Promise<{ success: boolean; error?: string }> => {
    setIsLoading(true);
    try {
      const res = await authService.login(credentials);

      if (!res.success || !res.data) {
        return {
          success: false,
          error: res.message || res.error || 'Invalid credentials or server error.'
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
        mustChangePassword: Boolean(res.data.user.mustChangePassword)
      };

      sessionStorage.removeItem(DEMO_MODE_KEY);
      setIsDemoMode(false);
      applyVerifiedUser(receivedUser, receivedToken);
      api.broadcastLogin(receivedToken, receivedUser);

      return { success: true };
    } catch (err: unknown) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'An unexpected error occurred during login.'
      };
    } finally {
      setIsLoading(false);
    }
  };

  const loginWithGoogle = async (idToken: string): Promise<{ success: boolean; error?: string }> => {
    setIsLoading(true);
    try {
      const res = await authService.loginWithGoogle(idToken);

      if (!res.success || !res.data) {
        return {
          success: false,
          error: res.message || res.error || 'Google authentication failed.'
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
        mustChangePassword: Boolean(res.data.user.mustChangePassword)
      };

      sessionStorage.removeItem(DEMO_MODE_KEY);
      setIsDemoMode(false);
      applyVerifiedUser(receivedUser, receivedToken);
      api.broadcastLogin(receivedToken, receivedUser);

      return { success: true };
    } catch (err: unknown) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'An unexpected error occurred during Google authentication.'
      };
    } finally {
      setIsLoading(false);
    }
  };

  const clearMustChangePassword = useCallback((newToken?: string) => {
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
  }, []);

  const enterDemoMode = () => {
    sessionStorage.setItem(DEMO_MODE_KEY, 'true');
    setIsDemoMode(true);
    setUser({
      id: 'demo-agent',
      name: 'Demo Sales Agent',
      email: 'sales.agent@neuways.local',
      role: 'SALES',
      isActive: true
    });
  };

  const exitDemoMode = () => {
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
        login,
        loginWithGoogle,
        logout,
        clearMustChangePassword,
        enterDemoMode,
        exitDemoMode
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
