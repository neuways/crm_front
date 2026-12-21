import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { AuthContext } from './AuthContext.js';
import {
  NavigationStack,
  clearAllNavigationData,
  clearPageViewState,
  getOverviewRouteForRole,
  loadPageViewState,
  normalizeBasePath,
  savePageViewState,
} from '../utils/navigationHistory.js';

export interface NavigationHistoryContextValue {
  goBack: (fallbackPath?: string) => void;
  canGoBack: boolean;
  getBackTarget: (fallbackPath?: string) => string;
  overviewRoute: string;
  userId: string | null;
  saveViewState: <T>(viewKey: string, state: T) => void;
  getViewState: <T>(viewKey: string) => T | null;
  clearViewState: (viewKey: string) => void;
}

const NavigationHistoryContext = createContext<NavigationHistoryContextValue | undefined>(
  undefined
);

export const NavigationHistoryProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const auth = useContext(AuthContext);
  const location = useLocation();
  const navigate = useNavigate();
  const navigationType = useNavigationType();

  const userId = auth?.user?.id ?? null;
  const role = auth?.user?.role ?? null;
  const isInitializing = auth?.isInitializing ?? false;

  const stackRef = useRef<NavigationStack | null>(null);
  if (!stackRef.current) {
    stackRef.current = new NavigationStack();
  }

  const prevUserIdRef = useRef<string | null | undefined>(undefined);
  const pendingScrollRestoreRef = useRef<{ basePath: string; scrollY: number } | null>(null);
  const currentPathnameRef = useRef<string>(location.pathname);

  useEffect(() => {
    currentPathnameRef.current = location.pathname;
  }, [location.pathname]);

  // Bind / clear navigation history and saved page state strictly on auth user changes
  useEffect(() => {
    if (isInitializing) return;

    const stack = stackRef.current!;
    const prevUserId = prevUserIdRef.current;

    if (!userId) {
      // User logged out or session cleared: wipe all stored navigation history & view state
      stack.clear(true);
      clearAllNavigationData(prevUserId ?? null);
      pendingScrollRestoreRef.current = null;
      prevUserIdRef.current = null;
      return;
    }

    if (prevUserId && prevUserId !== userId) {
      // Switched to a different user: wipe previous user's history & view state
      stack.clear(true);
      clearAllNavigationData(prevUserId);
      pendingScrollRestoreRef.current = null;
    }

    prevUserIdRef.current = userId;
    stack.bindUser(userId, role);
  }, [userId, role, isInitializing]);

  // Record every valid internal navigation step
  useLayoutEffect(() => {
    if (isInitializing || !userId) return;
    stackRef.current!.record(location, {
      navigationType,
      userId,
      role,
    });
  }, [location.pathname, location.search, location.hash, navigationType, userId, role, isInitializing]);

  // Track vertical scroll position for the active page so Back restores it accurately
  useEffect(() => {
    if (typeof window === 'undefined' || !userId) return;

    let rafId: number | null = null;
    const handleScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        // Do not overwrite saved target scroll while restoration is still pending for this path
        if (pendingScrollRestoreRef.current) return;
        stackRef.current!.saveScroll(currentPathnameRef.current, window.scrollY || 0);
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [userId]);

  // Restore scroll position after navigating back
  useEffect(() => {
    const pending = pendingScrollRestoreRef.current;
    if (!pending || typeof window === 'undefined') return;
    if (normalizeBasePath(location.pathname) !== pending.basePath) return;

    const targetY = pending.scrollY;
    let attempts = 0;
    const maxAttempts = 8;
    let timer: number | null = null;

    const applyScroll = () => {
      attempts += 1;
      window.scrollTo({ top: targetY, behavior: 'auto' });
      const reached = Math.abs((window.scrollY || 0) - targetY) <= 12;
      if (reached || attempts >= maxAttempts) {
        pendingScrollRestoreRef.current = null;
        return;
      }
      timer = window.setTimeout(applyScroll, 90);
    };

    const rafId = window.requestAnimationFrame(applyScroll);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (timer !== null) {
        window.clearTimeout(timer);
      }
    };
  }, [location.pathname, location.search]);

  const overviewRoute = useMemo(() => getOverviewRouteForRole(role), [role]);

  const goBack = useCallback(
    (fallbackPath?: string) => {
      if (!userId) {
        navigate('/login', { replace: true });
        return;
      }

      const stack = stackRef.current!;
      const resolution = stack.popToBackTarget(location.pathname, role, fallbackPath);

      if (!resolution.isFallback && resolution.scrollY > 0) {
        pendingScrollRestoreRef.current = {
          basePath: normalizeBasePath(resolution.target),
          scrollY: resolution.scrollY,
        };
      } else {
        pendingScrollRestoreRef.current = null;
      }

      // Replace the current entry when stepping back to prevent duplicate/looping history entries
      navigate(resolution.target, { replace: true });
    },
    [userId, role, location.pathname, navigate]
  );

  const getBackTarget = useCallback(
    (fallbackPath?: string) => {
      if (!userId) return overviewRoute;
      return stackRef.current!.resolveBackTarget(location.pathname, role, fallbackPath).target;
    },
    [userId, role, location.pathname, overviewRoute]
  );

  const saveViewState = useCallback(
    <T,>(viewKey: string, state: T) => {
      savePageViewState<T>(userId, viewKey, state);
    },
    [userId]
  );

  const getViewState = useCallback(
    <T,>(viewKey: string): T | null => {
      return loadPageViewState<T>(userId, viewKey);
    },
    [userId]
  );

  const clearViewState = useCallback(
    (viewKey: string) => {
      clearPageViewState(userId, viewKey);
    },
    [userId]
  );

  const canGoBack = userId ? stackRef.current!.canGoBack(location.pathname, role) : false;

  const value = useMemo<NavigationHistoryContextValue>(
    () => ({
      goBack,
      canGoBack,
      getBackTarget,
      overviewRoute,
      userId,
      saveViewState,
      getViewState,
      clearViewState,
    }),
    [goBack, canGoBack, getBackTarget, overviewRoute, userId, saveViewState, getViewState, clearViewState]
  );

  return (
    <NavigationHistoryContext.Provider value={value}>
      {children}
    </NavigationHistoryContext.Provider>
  );
};

export function useSmartNavigation(): NavigationHistoryContextValue {
  const ctx = useContext(NavigationHistoryContext);
  const navigate = useNavigate();
  const auth = useContext(AuthContext);

  if (ctx) return ctx;

  // Safe fallback if rendered in isolated tests without NavigationHistoryProvider
  const overviewRoute = getOverviewRouteForRole(auth?.user?.role);
  const userId = auth?.user?.id ?? null;
  return {
    goBack: (fallbackPath?: string) => {
      navigate(fallbackPath || overviewRoute, { replace: true });
    },
    canGoBack: false,
    getBackTarget: (fallbackPath?: string) => fallbackPath || overviewRoute,
    overviewRoute,
    userId,
    saveViewState: <T,>(viewKey: string, state: T) => savePageViewState<T>(userId, viewKey, state),
    getViewState: <T,>(viewKey: string) => loadPageViewState<T>(userId, viewKey),
    clearViewState: (viewKey: string) => clearPageViewState(userId, viewKey),
  };
}
