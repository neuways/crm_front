/**
 * Neuways CRM - Pure Smart Navigation History & Role Route Utilities
 *
 * Framework-agnostic navigation stack, route validation, role authorization,
 * and per-user page state persistence helpers.
 *
 * Guarantees:
 * - Strictly internal CRM paths only (blocks external URLs, javascript:, data:, etc.)
 * - Never navigates back to /login or /authorized-landing
 * - Role-aware route authorization preventing cross-role history access
 * - Per-user storage isolation (wipes history & view state on logout or user switch)
 * - Deduplicates consecutive entries and updates same-path query updates in place
 * - Prevents navigation loops and handles direct URL / refresh / deep links safely
 */

export type NavUserRole = 'ADMIN' | 'MANAGER' | 'TEAM_LEADER' | 'SALES' | 'MARKETING_MANAGER' | string | undefined | null;

export interface NavigationEntry {
  /** Canonical path including search and hash, e.g. /leads?tab=active&page=3 */
  key: string;
  /** Normalized pathname without trailing slash, e.g. /leads */
  basePath: string;
  pathname: string;
  search: string;
  hash: string;
  /** Last recorded vertical scroll offset for this entry */
  scrollY: number;
  timestamp: number;
}

export interface BackTargetResolution {
  target: string;
  isFallback: boolean;
  scrollY: number;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const HISTORY_STORAGE_PREFIX = 'neuways_nav_history_v1:';
const PAGE_STATE_STORAGE_PREFIX = 'neuways_nav_state_v1:';
const MAX_STACK_SIZE = 50;

const OVERVIEW_PATHS = new Set<string>([
  '/',
  '/dashboard',
  '/admin/dashboard',
  '/admin/overview',
  '/manager/dashboard',
  '/manager/overview',
  '/team-leader/dashboard',
  '/team-leader/overview',
  '/sales/dashboard',
  '/marketing-manager/dashboard',
]);

const NON_BACK_TARGET_PATHS = new Set<string>([
  '/login',
  '/authorized-landing',
]);

/**
 * Resolves the authorized Overview dashboard route for a given role.
 * Matches AppRoutes.tsx mappings exactly — no new URLs invented.
 */
export function getOverviewRouteForRole(role?: NavUserRole): string {
  if (role === 'ADMIN') return '/admin/dashboard';
  if (role === 'MANAGER') return '/manager/dashboard';
  if (role === 'TEAM_LEADER') return '/team-leader/dashboard';
  if (role === 'MARKETING_MANAGER') return '/marketing-manager/dashboard';
  return '/sales/dashboard';
}

/**
 * Normalizes a pathname by collapsing repeated leading slashes and trimming
 * trailing slashes (except for root '/').
 */
export function normalizeBasePath(pathname: string): string {
  if (!pathname || typeof pathname !== 'string') return '/';
  const pathOnly = pathname.split(/[?#]/)[0].trim();
  if (!pathOnly.startsWith('/')) return `/${pathOnly}`;
  const cleaned = pathOnly.replace(/\/+$/, '');
  return cleaned || '/';
}

/**
 * Builds the canonical full internal route key from pathname, search, and hash.
 */
export function normalizeRouteKey(pathname: string, search = '', hash = ''): string {
  const basePath = normalizeBasePath(pathname);
  const normSearch = search && search !== '?' ? (search.startsWith('?') ? search : `?${search}`) : '';
  const normHash = hash && hash !== '#' ? (hash.startsWith('#') ? hash : `#${hash}`) : '';
  return `${basePath}${normSearch}${normHash}`;
}

/**
 * Returns true if the pathname corresponds to a role Overview / dashboard landing route.
 */
export function isOverviewRoute(pathname: string): boolean {
  return OVERVIEW_PATHS.has(normalizeBasePath(pathname));
}

/**
 * Validates that a target path is a safe internal CRM route (rejects external URLs,
 * protocol-relative URLs, dangerous schemes, and empty values).
 */
export function isInternalCrmPath(rawPath: string | null | undefined): boolean {
  if (!rawPath || typeof rawPath !== 'string') return false;
  const trimmed = rawPath.trim();
  if (!trimmed.startsWith('/')) return false;
  // Reject protocol-relative URLs (//evil.com) and backslash tricks (/\evil.com)
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return false;
  // Reject embedded control chars or schemes
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return false;
  const pathOnly = trimmed.split(/[?#]/)[0];
  if (pathOnly.includes(':')) return false;
  return true;
}

/**
 * Checks whether a given internal path is valid and authorized for the user's role
 * according to AppRoutes.tsx role guards.
 */
export function isRouteAuthorizedForRole(rawPath: string, role?: NavUserRole): boolean {
  if (!isInternalCrmPath(rawPath)) return false;
  const basePath = normalizeBasePath(rawPath);

  if (NON_BACK_TARGET_PATHS.has(basePath)) return false;
  if (!role) return false;

  // Shared legacy redirect routes allowing ADMIN & MANAGER
  if (basePath === '/admin/assign-leads' || basePath === '/manager/assign-leads') {
    return role === 'ADMIN' || role === 'MANAGER';
  }

  if (basePath === '/marketing-manager' || basePath.startsWith('/marketing-manager/')) {
    return role === 'MARKETING_MANAGER';
  }
  if (role === 'MARKETING_MANAGER') {
    return false;
  }

  if (basePath === '/admin' || basePath.startsWith('/admin/')) {
    return role === 'ADMIN';
  }
  if (basePath === '/manager' || basePath.startsWith('/manager/')) {
    return role === 'MANAGER';
  }
  if (basePath === '/team-leader' || basePath.startsWith('/team-leader/')) {
    return role === 'TEAM_LEADER';
  }

  // Sales-only routes defined in AppRoutes.tsx
  if (
    basePath === '/sales/my-performance' ||
    basePath === '/sales/follow-ups/pending' ||
    basePath === '/sales/daily-work-report'
  ) {
    return role === 'SALES';
  }

  return true;
}

function getSafeStorage(provided?: StorageLike | null): StorageLike | null {
  if (provided !== undefined) return provided;
  if (typeof window !== 'undefined' && window.sessionStorage) {
    return window.sessionStorage;
  }
  return null;
}

function sanitizeEntries(raw: unknown, role?: NavUserRole): NavigationEntry[] {
  if (!Array.isArray(raw)) return [];
  const result: NavigationEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Partial<NavigationEntry>;
    if (typeof candidate.pathname !== 'string') continue;
    const search = typeof candidate.search === 'string' ? candidate.search : '';
    const hash = typeof candidate.hash === 'string' ? candidate.hash : '';
    const key = normalizeRouteKey(candidate.pathname, search, hash);
    if (!isRouteAuthorizedForRole(key, role)) continue;
    const basePath = normalizeBasePath(candidate.pathname);
    const scrollY =
      typeof candidate.scrollY === 'number' && Number.isFinite(candidate.scrollY) && candidate.scrollY >= 0
        ? candidate.scrollY
        : 0;
    const timestamp =
      typeof candidate.timestamp === 'number' && Number.isFinite(candidate.timestamp)
        ? candidate.timestamp
        : Date.now();
    // Deduplicate consecutive identical basePath entries keeping the latest
    const top = result[result.length - 1];
    if (top && top.basePath === basePath) {
      result[result.length - 1] = { key, basePath, pathname: basePath, search, hash, scrollY, timestamp };
    } else {
      result.push({ key, basePath, pathname: basePath, search, hash, scrollY, timestamp });
    }
  }
  return result.slice(-MAX_STACK_SIZE);
}

/**
 * Pure, testable navigation history stack strictly isolated per authenticated userId.
 */
export class NavigationStack {
  private entries: NavigationEntry[] = [];
  private activeUserId: string | null = null;
  private pendingBackTargetKey: string | null = null;
  private storage: StorageLike | null;

  constructor(storage?: StorageLike | null) {
    this.storage = getSafeStorage(storage);
  }

  public getUserId(): string | null {
    return this.activeUserId;
  }

  public getEntries(): readonly NavigationEntry[] {
    return this.entries;
  }

  public bindUser(userId: string | null | undefined, role?: NavUserRole): void {
    const normalizedId = typeof userId === 'string' && userId.trim() ? userId.trim() : null;
    if (normalizedId === this.activeUserId) {
      return;
    }

    // Always wipe previous user's state on logout or user switch
    const previousUserId = this.activeUserId;
    if (previousUserId) {
      this.removePersistedForUser(previousUserId);
    }

    this.entries = [];
    this.pendingBackTargetKey = null;
    this.activeUserId = normalizedId;

    if (normalizedId) {
      this.hydrate(normalizedId, role);
    }
  }

  public clear(clearPersisted = true): void {
    if (clearPersisted && this.activeUserId) {
      this.removePersistedForUser(this.activeUserId);
    }
    this.entries = [];
    this.pendingBackTargetKey = null;
    this.activeUserId = null;
  }

  public record(
    location: { pathname: string; search?: string; hash?: string },
    options: {
      navigationType?: 'PUSH' | 'REPLACE' | 'POP' | string;
      userId: string | null | undefined;
      role?: NavUserRole;
    }
  ): void {
    const normalizedId =
      typeof options.userId === 'string' && options.userId.trim() ? options.userId.trim() : null;

    if (!normalizedId) {
      this.clear(true);
      return;
    }

    if (normalizedId !== this.activeUserId) {
      this.bindUser(normalizedId, options.role);
    }

    const search = location.search || '';
    const hash = location.hash || '';
    const key = normalizeRouteKey(location.pathname, search, hash);
    const basePath = normalizeBasePath(location.pathname);

    if (!isRouteAuthorizedForRole(key, options.role)) {
      return;
    }

    const top = this.entries[this.entries.length - 1];

    // If this navigation was initiated by our smart Back button, consume the marker without re-pushing
    if (this.pendingBackTargetKey !== null) {
      const expected = this.pendingBackTargetKey;
      this.pendingBackTargetKey = null;
      if (key === expected || (top && top.basePath === basePath)) {
        if (top && top.basePath === basePath) {
          this.entries[this.entries.length - 1] = {
            ...top,
            key,
            pathname: basePath,
            search,
            hash,
            timestamp: Date.now(),
          };
          this.persist();
        }
        return;
      }
    }

    // Handle browser native Back/Forward (POP) by reconciling against the existing stack
    if (options.navigationType === 'POP' && this.entries.length > 0) {
      for (let i = this.entries.length - 1; i >= 0; i -= 1) {
        if (this.entries[i].basePath === basePath) {
          this.entries = this.entries.slice(0, i + 1);
          this.entries[i] = {
            ...this.entries[i],
            key,
            pathname: basePath,
            search,
            hash,
            timestamp: Date.now(),
          };
          this.persist();
          return;
        }
      }
    }

    // Prevent duplicate history entries on REPLACE, identical route, or same-page query/tab/filter updates
    if (top && (options.navigationType === 'REPLACE' || top.basePath === basePath || top.key === key)) {
      const preserveScroll = top.basePath === basePath ? top.scrollY : 0;
      this.entries[this.entries.length - 1] = {
        key,
        basePath,
        pathname: basePath,
        search,
        hash,
        scrollY: preserveScroll,
        timestamp: Date.now(),
      };
      this.persist();
      return;
    }

    // Standard forward navigation to a new internal page
    this.entries.push({
      key,
      basePath,
      pathname: basePath,
      search,
      hash,
      scrollY: 0,
      timestamp: Date.now(),
    });

    if (this.entries.length > MAX_STACK_SIZE) {
      this.entries = this.entries.slice(-MAX_STACK_SIZE);
    }

    this.persist();
  }

  public saveScroll(pathname: string, scrollY: number): void {
    if (!this.activeUserId) return;
    if (typeof scrollY !== 'number' || !Number.isFinite(scrollY) || scrollY < 0) return;
    const basePath = normalizeBasePath(pathname);
    const top = this.entries[this.entries.length - 1];
    if (top && top.basePath === basePath) {
      top.scrollY = Math.round(scrollY);
      this.persist();
    }
  }

  private findPreviousIndex(currentPathname: string, role?: NavUserRole): number {
    const currentBase = normalizeBasePath(currentPathname);
    for (let i = this.entries.length - 2; i >= 0; i -= 1) {
      const candidate = this.entries[i];
      if (!candidate) continue;
      if (candidate.basePath === currentBase) continue;
      if (!isRouteAuthorizedForRole(candidate.key, role)) continue;
      return i;
    }
    return -1;
  }

  public resolveBackTarget(
    currentPathname: string,
    role?: NavUserRole,
    explicitFallback?: string
  ): BackTargetResolution {
    const prevIdx = this.findPreviousIndex(currentPathname, role);
    if (prevIdx >= 0) {
      const prev = this.entries[prevIdx];
      return {
        target: prev.key,
        isFallback: false,
        scrollY: prev.scrollY,
      };
    }

    const overview = getOverviewRouteForRole(role);
    const safeFallback =
      explicitFallback && isRouteAuthorizedForRole(explicitFallback, role)
        ? normalizeRouteKey(explicitFallback.split(/[?#]/)[0], explicitFallback.includes('?') ? explicitFallback.slice(explicitFallback.indexOf('?')).split('#')[0] : '', explicitFallback.includes('#') ? explicitFallback.slice(explicitFallback.indexOf('#')) : '')
        : overview;

    return {
      target: safeFallback,
      isFallback: true,
      scrollY: 0,
    };
  }

  public popToBackTarget(
    currentPathname: string,
    role?: NavUserRole,
    explicitFallback?: string
  ): BackTargetResolution {
    const prevIdx = this.findPreviousIndex(currentPathname, role);
    if (prevIdx >= 0) {
      const targetEntry = this.entries[prevIdx];
      this.entries = this.entries.slice(0, prevIdx + 1);
      this.pendingBackTargetKey = targetEntry.key;
      this.persist();
      return {
        target: targetEntry.key,
        isFallback: false,
        scrollY: targetEntry.scrollY,
      };
    }

    const fallbackResolution = this.resolveBackTarget(currentPathname, role, explicitFallback);
    const fallbackBase = normalizeBasePath(fallbackResolution.target);
    this.entries = [
      {
        key: fallbackResolution.target,
        basePath: fallbackBase,
        pathname: fallbackBase,
        search: fallbackResolution.target.includes('?')
          ? fallbackResolution.target.slice(fallbackResolution.target.indexOf('?')).split('#')[0]
          : '',
        hash: fallbackResolution.target.includes('#')
          ? fallbackResolution.target.slice(fallbackResolution.target.indexOf('#'))
          : '',
        scrollY: 0,
        timestamp: Date.now(),
      },
    ];
    this.pendingBackTargetKey = fallbackResolution.target;
    this.persist();
    return fallbackResolution;
  }

  public canGoBack(currentPathname: string, role?: NavUserRole): boolean {
    return this.findPreviousIndex(currentPathname, role) >= 0;
  }

  private hydrate(userId: string, role?: NavUserRole): void {
    const storage = getSafeStorage(this.storage);
    if (!storage) return;
    try {
      const raw = storage.getItem(`${HISTORY_STORAGE_PREFIX}${userId}`);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { userId?: string; entries?: unknown };
      if (!parsed || parsed.userId !== userId) {
        storage.removeItem(`${HISTORY_STORAGE_PREFIX}${userId}`);
        return;
      }
      this.entries = sanitizeEntries(parsed.entries, role);
    } catch {
      this.entries = [];
    }
  }

  private persist(): void {
    const storage = getSafeStorage(this.storage);
    if (!storage || !this.activeUserId) return;
    try {
      storage.setItem(
        `${HISTORY_STORAGE_PREFIX}${this.activeUserId}`,
        JSON.stringify({
          userId: this.activeUserId,
          entries: this.entries,
        })
      );
    } catch {
      // Ignore storage quota errors gracefully
    }
  }

  private removePersistedForUser(userId: string): void {
    const storage = getSafeStorage(this.storage);
    if (!storage) return;
    try {
      storage.removeItem(`${HISTORY_STORAGE_PREFIX}${userId}`);
    } catch {
      // Ignore storage errors
    }
  }
}

// ---------------------------------------------------------------------------
// Per-User View State Persistence (Filters, Search, Tabs, Pagination)
// ---------------------------------------------------------------------------

function getStateStorageKey(userId: string): string {
  return `${PAGE_STATE_STORAGE_PREFIX}${userId}`;
}

export function savePageViewState<T>(
  userId: string | null | undefined,
  viewKey: string,
  state: T,
  storageOverride?: StorageLike | null
): void {
  const storage = getSafeStorage(storageOverride);
  const normalizedId = typeof userId === 'string' && userId.trim() ? userId.trim() : null;
  if (!storage || !normalizedId || !viewKey) return;
  try {
    const raw = storage.getItem(getStateStorageKey(normalizedId));
    const bucket: Record<string, unknown> = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    bucket[viewKey] = state;
    storage.setItem(getStateStorageKey(normalizedId), JSON.stringify(bucket));
  } catch {
    // Ignore storage errors gracefully
  }
}

export function loadPageViewState<T>(
  userId: string | null | undefined,
  viewKey: string,
  storageOverride?: StorageLike | null
): T | null {
  const storage = getSafeStorage(storageOverride);
  const normalizedId = typeof userId === 'string' && userId.trim() ? userId.trim() : null;
  if (!storage || !normalizedId || !viewKey) return null;
  try {
    const raw = storage.getItem(getStateStorageKey(normalizedId));
    if (!raw) return null;
    const bucket = JSON.parse(raw) as Record<string, unknown>;
    if (!bucket || typeof bucket !== 'object' || !(viewKey in bucket)) return null;
    return bucket[viewKey] as T;
  } catch {
    return null;
  }
}

export function clearPageViewState(
  userId: string | null | undefined,
  viewKey?: string,
  storageOverride?: StorageLike | null
): void {
  const storage = getSafeStorage(storageOverride);
  const normalizedId = typeof userId === 'string' && userId.trim() ? userId.trim() : null;
  if (!storage || !normalizedId) return;
  try {
    if (!viewKey) {
      storage.removeItem(getStateStorageKey(normalizedId));
      return;
    }
    const raw = storage.getItem(getStateStorageKey(normalizedId));
    if (!raw) return;
    const bucket = JSON.parse(raw) as Record<string, unknown>;
    if (bucket && typeof bucket === 'object') {
      delete bucket[viewKey];
      storage.setItem(getStateStorageKey(normalizedId), JSON.stringify(bucket));
    }
  } catch {
    // Ignore storage errors gracefully
  }
}

export function clearAllNavigationData(
  userId?: string | null,
  storageOverride?: StorageLike | null
): void {
  const storage = getSafeStorage(storageOverride);
  if (!storage) return;
  try {
    if (userId && userId.trim()) {
      const id = userId.trim();
      storage.removeItem(`${HISTORY_STORAGE_PREFIX}${id}`);
      storage.removeItem(`${PAGE_STATE_STORAGE_PREFIX}${id}`);
    }
    // Also remove any orphaned keys from previous sessions in sessionStorage
    if (typeof window !== 'undefined' && window.sessionStorage && !storageOverride) {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.sessionStorage.length; i += 1) {
        const k = window.sessionStorage.key(i);
        if (
          k &&
          (k.startsWith(HISTORY_STORAGE_PREFIX) || k.startsWith(PAGE_STATE_STORAGE_PREFIX))
        ) {
          keysToRemove.push(k);
        }
      }
      for (const k of keysToRemove) {
        window.sessionStorage.removeItem(k);
      }
    }
  } catch {
    // Ignore storage errors
  }
}
