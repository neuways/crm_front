import type { UserRole } from '../../../types/auth.types.js';
import type { DailyWorkReportStatus } from '../../../types/daily-work-report.types.js';
import { DAILY_WORK_REPORT_SYNC_STORAGE_KEY } from '../../../services/enquiry.service.js';

export function getTodayIstDateKey(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const map: Record<string, string> = {};
    for (const p of parts) {
      if (p.type !== 'literal') map[p.type] = p.value;
    }
    return `${map.year}-${map.month}-${map.day}`;
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function formatRoleLabel(role: UserRole | string): string {
  switch (role) {
    case 'ADMIN':
      return 'Administrator';
    case 'MANAGER':
      return 'Sales Manager';
    case 'TEAM_LEADER':
      return 'Team Leader';
    case 'SALES':
      return 'Sales Agent';
    default:
      return String(role || 'Employee');
  }
}

export function formatIstDateLabel(dateKey?: string | null): string {
  if (!dateKey) return '--';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (!match) return dateKey;
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}

export function formatIstDateTimeLabel(isoStr?: string | null): string {
  if (!isoStr) return '--';
  const dt = new Date(isoStr);
  if (isNaN(dt.getTime())) return '--';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(dt);
}

export function computeConnectionRateSafe(
  connected: number | null | undefined,
  total: number | null | undefined,
): number {
  const c = typeof connected === 'number' && Number.isFinite(connected) ? connected : 0;
  const t = typeof total === 'number' && Number.isFinite(total) ? total : 0;
  if (t <= 0 || c <= 0) return 0;
  return Math.round((c / t) * 100 * 100) / 100;
}

export function getStatusBadgeProps(status: DailyWorkReportStatus): {
  label: string;
  variant: 'success' | 'warning' | 'danger';
} {
  if (status === 'SUBMITTED') {
    return { label: 'Submitted', variant: 'success' };
  }
  if (status === 'DRAFT') {
    return { label: 'Draft', variant: 'warning' };
  }
  return { label: 'Pending', variant: 'danger' };
}

export function getWorkflowBasePathForRole(role?: UserRole | string): string {
  if (role === 'ADMIN') return '/admin/leads';
  if (role === 'MANAGER') return '/manager/leads';
  if (role === 'TEAM_LEADER') return '/team-leader/leads';
  return '/sales/leads';
}

/**
 * Subscribes Daily Work Report views to lead creation / lead source mutation
 * events (same-tab and cross-tab), connectivity recovery, and tab visibility.
 */
export function subscribeToDailyWorkReportSync(onSync: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  let lastTrigger = -Infinity;
  const trigger = () => {
    const now = performance.now();
    if (now - lastTrigger < 400) return;
    lastTrigger = now;
    onSync();
  };

  const handleStorage = (event: StorageEvent) => {
    if (event.key === DAILY_WORK_REPORT_SYNC_STORAGE_KEY) {
      trigger();
    }
  };

  const handleVisibilityChange = () => {
    if (
      typeof document !== 'undefined' &&
      document.visibilityState === 'visible'
    ) {
      trigger();
    }
  };

  window.addEventListener('nueways:daily-work-report-refresh', trigger);
  window.addEventListener('nueways:reconnected', trigger);
  window.addEventListener('storage', handleStorage);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }

  return () => {
    window.removeEventListener('nueways:daily-work-report-refresh', trigger);
    window.removeEventListener('nueways:reconnected', trigger);
    window.removeEventListener('storage', handleStorage);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    }
  };
}
