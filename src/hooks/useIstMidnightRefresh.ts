import { useEffect, useRef } from 'react';

const IST_TIMEZONE = 'Asia/Kolkata';
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MIDNIGHT_BUFFER_MS = 1000;
const STALE_RESUME_MS = 60_000;
const MIN_EVENT_GAP_MS = 1000;

/**
 * Returns the YYYY-MM-DD calendar date key in Asia/Kolkata.
 */
export function getCurrentIstDateKey(now: Date = new Date()): string {
  const shifted = new Date(now.getTime() + IST_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Computes milliseconds remaining until the next 12:00 AM Asia/Kolkata boundary (+1s buffer).
 */
export function msUntilNextIstMidnight(now: Date = new Date()): number {
  const nowIstMs = now.getTime() + IST_OFFSET_MS;
  const msIntoDay = ((nowIstMs % DAY_MS) + DAY_MS) % DAY_MS;
  const remaining = DAY_MS - msIntoDay;
  return Math.max(MIDNIGHT_BUFFER_MS, remaining + MIDNIGHT_BUFFER_MS);
}

/**
 * Triggers a silent dashboard refresh:
 * - Automatically at 12:00 AM Asia/Kolkata (re-armed cleanly for each new day)
 * - When the tab becomes visible or regains focus after an IST date rollover or stale period (>60s)
 *
 * Debounced with strict timer & listener cleanup to avoid duplicate requests or HTTP 429 storms.
 * Does not touch auth, sessions, or tokens.
 */
export function useIstMidnightRefresh(
  onRefresh: () => void,
  options?: { enabled?: boolean; staleMs?: number; nextTransitionAt?: string | null },
): void {
  const enabled = options?.enabled ?? true;
  const staleMs = options?.staleMs ?? STALE_RESUME_MS;
  const nextTransitionAt = options?.nextTransitionAt ?? null;
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    let lastDateKey = getCurrentIstDateKey();
    let lastRefreshAt = Date.now();
    let boundaryTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    const trigger = () => {
      if (disposed) return;
      const nowMs = Date.now();
      if (nowMs - lastRefreshAt < MIN_EVENT_GAP_MS) return;
      lastRefreshAt = nowMs;
      lastDateKey = getCurrentIstDateKey(new Date(nowMs));
      onRefreshRef.current();
    };

    const scheduleNextBoundary = () => {
      if (disposed) return;
      if (boundaryTimer) clearTimeout(boundaryTimer);
      const midnightDelay = msUntilNextIstMidnight();
      let delayMs = midnightDelay;
      if (nextTransitionAt) {
        const targetMs = new Date(nextTransitionAt).getTime();
        if (Number.isFinite(targetMs)) {
          const untilTarget = targetMs - Date.now();
          if (untilTarget > 0 && untilTarget < delayMs) {
            delayMs = Math.max(MIDNIGHT_BUFFER_MS, untilTarget);
          }
        }
      }
      boundaryTimer = setTimeout(() => {
        trigger();
        scheduleNextBoundary();
      }, delayMs);
    };

    const checkResume = () => {
      if (disposed) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const nowDateKey = getCurrentIstDateKey();
      const elapsed = Date.now() - lastRefreshAt;
      if (nowDateKey !== lastDateKey || elapsed >= staleMs) {
        trigger();
        scheduleNextBoundary();
      }
    };

    scheduleNextBoundary();
    window.addEventListener('focus', checkResume);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', checkResume);
    }

    return () => {
      disposed = true;
      if (boundaryTimer) clearTimeout(boundaryTimer);
      window.removeEventListener('focus', checkResume);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', checkResume);
      }
    };
  }, [enabled, staleMs, nextTransitionAt]);
}

export { IST_TIMEZONE };
