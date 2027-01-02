import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { enquiryService } from "../../../services/enquiry.service.js";
import { LeadQualificationOverviewData } from "../../../types/enquiry.types.js";
import {
  DashboardPeriod,
  LeadQualificationMatrix,
} from "../types/dashboard.types.js";

export interface UseLeadQualificationOverviewOptions {
  enabled?: boolean;
  isDemoMode?: boolean;
  pageSize?: number;
  period?: DashboardPeriod;
  newLeadsPeriod?: DashboardPeriod;
}

const DEFAULT_MATRIX: LeadQualificationMatrix = {
  title: "Lead Qualification",
  subtitle:
    "Real-time current stage qualification distribution (0%–100%)",
  percentages: ["0%", "10%", "20%", "30%", "40%", "50%", "60%", "80%"],
  hotRow: { values: [0, 0, 0, 0, 0, 0, 0, 0] },
  warmRow: { values: [0, 0, 0, 0, 0, 0, 0, 0] },
  coldRow: { values: [0, 0, 0, 0, 0, 0, 0, 0] },
  possRow: { values: [0, 0, 0, 0, 0, 0, 0, 0] },
  isPopulated: false,
  totalActiveLeads: 0,
  scoredLeadsCount: 0,
  unscoredLeadsCount: 0,
  hotCount: 0,
  warmCount: 0,
  coldCount: 0,
  completedDealsCount: 0,
  possCount: 0,
  scoredPercentage: 0,
  leads: [],
};

export const FOLLOW_UP_SYNC_STORAGE_KEY = "nueways:followup-qualification-sync";
export const VISIBLE_SYNC_INTERVAL_MS = 120000;
export const SYNC_EVENT_COALESCE_MS = 350;
export const SYNC_STALE_RESUME_MS = 60000;

/**
 * Subscribes a dashboard hook or page to follow-up save notifications (same-tab and cross-tab),
 * connectivity restores, window focus/visibility changes, and visible periodic fallback refreshes.
 * - Coalesces bursts of simultaneous events into a single callback.
 * - Skips focus/visibility refetches unless data is stale (>= 60s since last sync).
 * - Suspends fallback polling while the tab is hidden.
 */
export function subscribeToFollowUpSyncEvents(onSync: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  let disposed = false;
  let lastSyncAt = Date.now();
  let coalesceTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingImmediate = false;

  const flush = () => {
    coalesceTimer = null;
    pendingImmediate = false;
    if (disposed) return;
    lastSyncAt = Date.now();
    onSync();
  };

  const scheduleSync = (immediate = false) => {
    if (disposed) return;
    if (immediate) pendingImmediate = true;
    if (coalesceTimer !== null) {
      if (pendingImmediate) {
        return;
      }
      return;
    }
    const nowMs = Date.now();
    const timerFn =
      typeof window.setTimeout === "function"
        ? window.setTimeout.bind(window)
        : setTimeout;
    // Allow synchronous test mocks that lack setTimeout to still execute cleanly
    if (typeof timerFn !== "function") {
      lastSyncAt = nowMs;
      onSync();
      return;
    }
    let flushedSync = false;
    const handle = timerFn(() => {
      flushedSync = true;
      flush();
    }, SYNC_EVENT_COALESCE_MS);
    if (!flushedSync) {
      coalesceTimer = handle;
    }
  };

  const handleEventSync = () => {
    scheduleSync(true);
  };

  const resume = () => {
    if (disposed) return;
    const nowMs = Date.now();
    if (nowMs - lastSyncAt < SYNC_STALE_RESUME_MS) return;
    scheduleSync(false);
  };

  const handleVisibilityChange = () => {
    if (
      typeof document !== "undefined" &&
      document.visibilityState === "visible"
    ) {
      resume();
    }
  };

  const handleStorage = (event: StorageEvent) => {
    if (event.key === FOLLOW_UP_SYNC_STORAGE_KEY) {
      scheduleSync(true);
    }
  };

  window.addEventListener("nueways:reconnected", handleEventSync);
  window.addEventListener("nueways:followup-updated", handleEventSync);
  window.addEventListener("focus", resume);
  window.addEventListener("storage", handleStorage);
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", handleVisibilityChange);
  }

  const intervalId = window.setInterval(() => {
    if (
      typeof document === "undefined" ||
      document.visibilityState === "visible"
    ) {
      lastSyncAt = Date.now();
      onSync();
    }
  }, VISIBLE_SYNC_INTERVAL_MS);

  return () => {
    disposed = true;
    if (coalesceTimer !== null) {
      const clearFn =
        typeof window.clearTimeout === "function"
          ? window.clearTimeout.bind(window)
          : clearTimeout;
      if (typeof clearFn === "function") clearFn(coalesceTimer);
      coalesceTimer = null;
    }
    window.removeEventListener("nueways:reconnected", handleEventSync);
    window.removeEventListener("nueways:followup-updated", handleEventSync);
    window.removeEventListener("focus", resume);
    window.removeEventListener("storage", handleStorage);
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    }
    window.clearInterval(intervalId);
  };
}

export function useLeadQualificationOverview(
  options?: UseLeadQualificationOverviewOptions,
) {
  const enabled = options?.enabled ?? true;
  const isDemoMode = options?.isDemoMode ?? false;
  const pageSize = options?.pageSize ?? 20;
  const period = options?.period;
  const newLeadsPeriod = options?.newLeadsPeriod;

  const [overview, setOverview] =
    useState<LeadQualificationOverviewData | null>(null);
  const [page, setPage] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(enabled && !isDemoMode);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const seqRef = useRef<number>(0);
  const activeFgCountRef = useRef<number>(0);
  const activeBgCountRef = useRef<number>(0);
  const prevPeriodRef = useRef<DashboardPeriod | undefined>(period);

  const fetchOverview = useCallback(
    async (targetPage: number = page, fetchOpts?: { silent?: boolean }) => {
      if (!enabled || isDemoMode) {
        setIsLoading(false);
        setIsRefreshing(false);
        return;
      }
      const seq = ++seqRef.current;
      const isForeground = !fetchOpts?.silent;
      if (isForeground) {
        activeFgCountRef.current += 1;
        setIsLoading(true);
        setError(null);
      } else {
        activeBgCountRef.current += 1;
        setIsRefreshing(true);
      }
      try {
        const res = await enquiryService.getLeadQualificationOverview({
          page: targetPage,
          limit: pageSize,
          ...(period ? { period } : {}),
          ...(newLeadsPeriod ? { newLeadsPeriod } : {}),
        });
        if (seq !== seqRef.current) return;
        if (res.success && res.data) {
          setOverview(res.data);
          setPage(res.data.pagination.page);
          setError(null);
          setRefreshError(null);
          setLastUpdatedAt(Date.now());
        } else {
          const msg =
            res.message || "Failed to load Lead Qualification distribution.";
          if (!fetchOpts?.silent) {
            setOverview(null);
            setError(msg);
          } else {
            setRefreshError(msg);
          }
        }
      } catch (err: unknown) {
        if (seq !== seqRef.current) return;
        const msg =
          err instanceof Error
            ? err.message
            : "Unable to load Lead Qualification distribution.";
        if (!fetchOpts?.silent) {
          setOverview(null);
          setError(msg);
        } else {
          setRefreshError(msg);
        }
      } finally {
        if (isForeground) {
          activeFgCountRef.current = Math.max(0, activeFgCountRef.current - 1);
          if (activeFgCountRef.current === 0) {
            setIsLoading(false);
          }
        } else {
          activeBgCountRef.current = Math.max(0, activeBgCountRef.current - 1);
          if (activeBgCountRef.current === 0) {
            setIsRefreshing(false);
          }
        }
      }
    },
    [enabled, isDemoMode, page, pageSize, period, newLeadsPeriod],
  );

  useEffect(() => {
    if (prevPeriodRef.current !== period) {
      prevPeriodRef.current = period;
      setOverview(null);
      setError(null);
      setIsLoading(enabled && !isDemoMode);
      if (page !== 1) {
        setPage(1);
        return;
      }
    }
    void fetchOverview(page);
  }, [fetchOverview, page, period, enabled, isDemoMode]);

  useEffect(() => {
    if (!enabled || isDemoMode) return;
    return subscribeToFollowUpSyncEvents(() => {
      void fetchOverview(page, { silent: true });
    });
  }, [enabled, isDemoMode, fetchOverview, page]);

  const matrix = useMemo<LeadQualificationMatrix>(() => {
    if (!overview) return DEFAULT_MATRIX;
    const warmCount = overview.matrixWarmCount ?? 0;
    const coldCount = overview.matrixColdCount ?? 0;
    const hotCount = overview.matrixHotCount ?? overview.hotCount ?? 0;
    const completedDealsCount = overview.completedDealsCount ?? 0;
    const totalProgressed =
      overview.matrixTotalLeads ?? overview.progressedLeadsCount;
    return {
      title: "Lead Qualification",
      subtitle:
        "Real-time current stage qualification distribution (0%–100%)",
      percentages: (overview.matrixPercentages ||
        overview.percentages) as unknown as LeadQualificationMatrix["percentages"],
      hotRow: overview.matrixHotRow || overview.hotRow,
      warmRow: overview.matrixWarmRow || {
        values: [0, 0, 0, 0, 0, 0, 0, 0],
      },
      coldRow: overview.matrixColdRow || {
        values: [0, 0, 0, 0, 0, 0, 0, 0],
      },
      possRow: overview.matrixPossRow || overview.possRow,
      isPopulated: overview.isPopulated,
      totalActiveLeads: overview.totalActiveLeads,
      scoredLeadsCount: totalProgressed,
      unscoredLeadsCount: Math.max(
        0,
        overview.totalActiveLeads - totalProgressed,
      ),
      hotCount,
      warmCount,
      coldCount,
      completedDealsCount,
      possCount: warmCount + coldCount,
      scoredPercentage:
        overview.totalActiveLeads > 0
          ? Math.round((totalProgressed / overview.totalActiveLeads) * 100)
          : 0,
      leads: overview.prospects.map((p) => ({
        id: p.enquiryId,
        name: p.customerName,
        currentStage: p.currentStage,
        priority: p.priority,
        readinessScore: p.journeyProgress,
        scoreLabel: p.scoreLabel || p.journeyProgressLabel,
        calculatedScore: p.calculatedScore ?? p.journeyProgress,
        budgetStatus: p.budgetStatus,
        timeline: p.timeline,
        decisionMaker: p.decisionMaker,
        needClarity: p.needClarity,
        notes: p.qualificationNotes,
        journeyProgress: p.journeyProgress,
        journeyProgressStage: p.journeyProgressStage,
      })),
    };
  }, [overview]);

  const refresh = useCallback(
    (opts?: { silent?: boolean }) => fetchOverview(page, opts),
    [fetchOverview, page],
  );

  return {
    overview,
    matrix,
    page,
    setPage,
    isLoading,
    isRefreshing,
    error,
    refreshError,
    lastUpdatedAt,
    refresh,
  };
}
