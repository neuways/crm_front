import React, { useState, useEffect, useCallback } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import {
  Bell,
  RefreshCw,
  AlertTriangle,
  ShieldCheck,
  CheckCircle2,
  Clock,
  UserPlus,
  Calendar,
  MapPin,
  MessageSquare,
  CheckCheck,
  ExternalLink,
  Check,
  Inbox,
  Phone,
  Building2,
  ChevronDown,
  ChevronUp,
  Copy,
  User,
  Layers,
  SlidersHorizontal,
  Send,
  Smartphone,
  AlarmClock,
  ClipboardList
} from 'lucide-react';
import { UserProfile } from '../../types/auth.types.js';
import { Button } from '../../components/ui/Button.js';
import { BackButton } from '../../components/ui/BackButton.js';
import { useSmartNavigation } from '../../context/NavigationHistoryContext.js';
import { api } from '../../services/api.js';
import { isFirebaseWebConfigured } from '../../config/firebase.js';
import { fcmService, PushEnvironmentInfo } from '../../services/fcm.service.js';
import { notificationService } from '../../services/notification.service.js';
import {
  NotificationDeviceSummary,
  NotificationItem,
  NotificationPreferenceData,
  UpdateNotificationPreferenceInput
} from '../../types/notification.types.js';
import { formatLeadSourceLabel } from '../../types/enquiry.types.js';

interface OutletContextType {
  currentUser: UserProfile;
  onShowPlaceholderNotice: (featureName: string) => void;
}

type TabType = 'ALL' | 'UNREAD' | 'SECURITY_ALERTS';

function formatDateTime(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    return d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  } catch {
    return dateStr;
  }
}

function getEventBadge(type: string) {
  switch (type) {
    case 'NEW_LEAD_ASSIGNED':
      return {
        label: 'New Lead',
        icon: <UserPlus className="w-3.5 h-3.5" />,
        className: 'bg-blue-50 text-blue-700 border-blue-200'
      };
    case 'RETURNING_CUSTOMER_RE_ENQUIRY':
      return {
        label: 'Returning Customer',
        icon: <UserPlus className="w-3.5 h-3.5" />,
        className: 'bg-emerald-50 text-emerald-800 border-emerald-300 font-bold'
      };
    case 'LEAD_ASSIGNED':
    case 'LEAD_REASSIGNED':
      return {
        label: 'Lead Assigned',
        icon: <UserPlus className="w-3.5 h-3.5" />,
        className: 'bg-sky-50 text-sky-700 border-sky-200'
      };
    case 'MEETING_SCHEDULED':
    case 'MEETING_CANCELLED':
      return {
        label: type === 'MEETING_CANCELLED' ? 'Meeting Cancelled' : 'Meeting',
        icon: <Calendar className="w-3.5 h-3.5" />,
        className: 'bg-purple-50 text-purple-700 border-purple-200'
      };
    case 'SITE_VISIT_SCHEDULED':
    case 'SITE_VISIT_CANCELLED':
    case 'SITE_VISIT_REQUESTED':
    case 'SITE_VISIT_APPROVAL_REQUIRED':
    case 'SITE_VISIT_CONFIRMED':
    case 'SITE_VISIT_COMPLETED':
      return {
        label: 'Site Visit',
        icon: <MapPin className="w-3.5 h-3.5" />,
        className: 'bg-amber-50 text-amber-700 border-amber-200'
      };
    case 'NEW_FOLLOW_UP':
    case 'FOLLOW_UP_REMINDER':
    case 'FOLLOW_UP_DUE':
    case 'CALLBACK_REMINDER':
    case 'MEETING_DUE':
    case 'SITE_VISIT_DUE':
    case 'TASK_ASSIGNED':
    case 'TASK_DEADLINE_APPROACHING':
      return {
        label: type.includes('DUE') ? 'Due Now' : 'Follow-up & Task',
        icon: <Clock className="w-3.5 h-3.5" />,
        className: 'bg-indigo-50 text-indigo-700 border-indigo-200'
      };
    case 'PERSONAL_REMINDER':
    case 'PERSONAL_REMINDER_DUE':
      return {
        label: 'Personal Reminder',
        icon: <AlarmClock className="w-3.5 h-3.5" />,
        className: 'bg-violet-50 text-violet-700 border-violet-200'
      };
    case 'TEST_NOTIFICATION':
      return {
        label: 'Push Test',
        icon: <Send className="w-3.5 h-3.5" />,
        className: 'bg-teal-50 text-teal-700 border-teal-200'
      };
    case 'DAILY_WORK_REPORT_REMINDER':
      return {
        label: 'Work Report Reminder',
        icon: <ClipboardList className="w-3.5 h-3.5" />,
        className: 'bg-amber-50 text-amber-700 border-amber-200'
      };
    case 'WORK_REPORT_SUBMITTED':
      return {
        label: 'Work Report',
        icon: <ClipboardList className="w-3.5 h-3.5" />,
        className: 'bg-emerald-50 text-emerald-700 border-emerald-200'
      };
    case 'WORKFLOW_UPDATE':
    case 'TASK_COMPLETED':
    case 'DEAL_COMPLETED':
      return {
        label: type === 'TASK_COMPLETED' ? 'Task Completed' : 'Workflow Update',
        icon: <CheckCircle2 className="w-3.5 h-3.5" />,
        className: 'bg-emerald-50 text-emerald-700 border-emerald-200'
      };
    case 'NEW_ACTIVITY':
      return {
        label: 'Activity',
        icon: <MessageSquare className="w-3.5 h-3.5" />,
        className: 'bg-slate-50 text-slate-700 border-slate-200'
      };
    case 'SYSTEM_ALERT':
    case 'FOLLOW_UP_OVERDUE':
    case 'TASK_OVERDUE':
    case 'SLA_BREACH':
    case 'MANAGER_ESCALATION':
    case 'DEAL_LOST':
    case 'LEAD_REJECTED':
      return {
        label:
          type === 'SLA_BREACH' || type === 'MANAGER_ESCALATION'
            ? 'SLA Escalation'
            : type === 'TASK_OVERDUE' || type === 'FOLLOW_UP_OVERDUE'
            ? 'Overdue Alert'
            : type === 'LEAD_REJECTED'
            ? 'Lead Rejected'
            : 'System Alert',
        icon: <AlertTriangle className="w-3.5 h-3.5" />,
        className: 'bg-red-50 text-red-700 border-red-200'
      };
    case 'DUPLICATE_ENQUIRY':
      return {
        label: 'Duplicate Enquiry',
        icon: <Copy className="w-3.5 h-3.5" />,
        className: 'bg-amber-50 text-amber-800 border-amber-300 font-bold'
      };
    default:
      return {
        label: 'Notification',
        icon: <Bell className="w-3.5 h-3.5" />,
        className: 'bg-blue-50 text-blue-700 border-blue-200'
      };
  }
}

export const NotificationsPage: React.FC = () => {
  const { currentUser } = useOutletContext<OutletContextType>();
  const navigate = useNavigate();
  const { getViewState, saveViewState } = useSmartNavigation();
  const restored = getViewState<{ activeTab?: TabType; page?: number }>('notifications-page');

  const [activeTab, setActiveTab] = useState<TabType>(() =>
    restored?.activeTab === 'UNREAD' ||
    (restored?.activeTab === 'SECURITY_ALERTS' && currentUser.role === 'ADMIN')
      ? restored.activeTab
      : 'ALL'
  );
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isMarkingAll, setIsMarkingAll] = useState<boolean>(false);
  const [page, setPage] = useState<number>(() => Math.max(1, Number(restored?.page) || 1));
  const [totalPages, setTotalPages] = useState<number>(1);
  const prevActiveTabRef = React.useRef<TabType>(activeTab);

  useEffect(() => {
    saveViewState('notifications-page', { activeTab, page });
  }, [saveViewState, activeTab, page]);

  // Admin Security alerts state
  const [alerts, setAlerts] = useState<any[]>([]);
  const [isAlertsLoading, setIsAlertsLoading] = useState<boolean>(false);

  // Expandable lead details state
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Push notification preferences state (on-demand collapsible panel)
  const [showPrefs, setShowPrefs] = useState<boolean>(false);
  const [preferences, setPreferences] = useState<NotificationPreferenceData | null>(null);
  const [isLoadingPrefs, setIsLoadingPrefs] = useState<boolean>(false);
  const [pushPermission, setPushPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    fcmService.getNotificationPermission()
  );
  const [isEnablingPush, setIsEnablingPush] = useState<boolean>(false);
  const [pushStatusHint, setPushStatusHint] = useState<string | null>(null);
  const [pushEnvInfo, setPushEnvInfo] = useState<PushEnvironmentInfo>(() =>
    fcmService.getPushEnvironmentInfo()
  );
  const [devices, setDevices] = useState<NotificationDeviceSummary[]>([]);
  const [backendFirebaseReady, setBackendFirebaseReady] = useState<boolean | null>(null);
  const [adminDiagnostics, setAdminDiagnostics] = useState<Record<string, unknown> | null>(null);
  const [isSendingTestPush, setIsSendingTestPush] = useState<boolean>(false);
  const [isSchedulingTestReminder, setIsSchedulingTestReminder] = useState<boolean>(false);
  const [isDisablingDevice, setIsDisablingDevice] = useState<boolean>(false);

  const toggleExpanded = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleCopyPhone = (phone: string, id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(phone);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Fetch in-app notifications
  const fetchNotifications = useCallback(async (targetPage = 1, unreadOnly = false) => {
    try {
      setIsLoading(true);
      const res = await notificationService.getNotifications({
        page: targetPage,
        limit: 20,
        unreadOnly
      });
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
      setTotalCount(res.pagination.total);
      setTotalPages(res.pagination.totalPages || 1);
      setPage(res.pagination.page || 1);
    } catch {
      setNotifications([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Fetch admin security alerts
  const fetchAlerts = useCallback(async () => {
    if (currentUser.role !== 'ADMIN') return;
    try {
      setIsAlertsLoading(true);
      const res = await api.get<{ alerts?: any[] }>('/alerts');
      const responseData = res.data as any;
      if (responseData?.success && Array.isArray(responseData?.data?.alerts)) {
        setAlerts(responseData.data.alerts);
      } else {
        setAlerts([]);
      }
    } catch {
      setAlerts([]);
    } finally {
      setIsAlertsLoading(false);
    }
  }, [currentUser.role]);

  useEffect(() => {
    const tabChanged = prevActiveTabRef.current !== activeTab;
    prevActiveTabRef.current = activeTab;
    const targetPage = tabChanged ? 1 : page;
    if (activeTab === 'SECURITY_ALERTS') {
      fetchAlerts();
    } else {
      fetchNotifications(targetPage, activeTab === 'UNREAD');
    }
  }, [activeTab, fetchNotifications, fetchAlerts]);

  // Load security alerts count on mount for Admin
  useEffect(() => {
    if (currentUser.role === 'ADMIN') {
      fetchAlerts();
    }
  }, [currentUser.role, fetchAlerts]);

  // Listen for global notification refresh events (e.g. from header dropdown)
  useEffect(() => {
    const handleNotificationRefresh = () => {
      if (activeTab === 'SECURITY_ALERTS') {
        fetchAlerts();
      } else {
        fetchNotifications(page, activeTab === 'UNREAD');
      }
    };
    window.addEventListener('crm:notification-refresh', handleNotificationRefresh);
    return () => {
      window.removeEventListener('crm:notification-refresh', handleNotificationRefresh);
    };
  }, [activeTab, fetchNotifications, fetchAlerts, page]);

  // Mark single notification as read
  const handleMarkAsRead = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      await notificationService.markAsRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      window.dispatchEvent(new CustomEvent('crm:notification-refresh'));
    } catch {
      // ignore
    }
  };

  // Mark all notifications as read
  const handleMarkAllAsRead = async () => {
    try {
      setIsMarkingAll(true);
      await notificationService.markAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
      window.dispatchEvent(new CustomEvent('crm:notification-refresh'));
    } catch {
      // ignore
    } finally {
      setIsMarkingAll(false);
    }
  };

  // Open related workflow or deal
  const handleItemClick = async (item: NotificationItem) => {
    if (!item.isRead) {
      await handleMarkAsRead(item.id);
    }
    if (item.link) {
      navigate(item.link);
    }
  };

  const handleRefresh = () => {
    if (activeTab === 'SECURITY_ALERTS') {
      fetchAlerts();
    } else {
      fetchNotifications(page, activeTab === 'UNREAD');
    }
  };

  const refreshPushDiagnostics = useCallback(async () => {
    setPushPermission(fcmService.getNotificationPermission());
    setPushEnvInfo(fcmService.getPushEnvironmentInfo());
    setIsLoadingPrefs(true);
    const [loadedPrefs, deviceRes, diagRes] = await Promise.all([
      notificationService.getPreferences(),
      notificationService.getDevices(),
      currentUser.role === 'ADMIN' ? notificationService.getDiagnostics() : Promise.resolve(null)
    ]);
    if (loadedPrefs) setPreferences(loadedPrefs);
    setDevices(deviceRes.devices);
    setBackendFirebaseReady(deviceRes.firebaseConfigured);
    setAdminDiagnostics(diagRes);
    setIsLoadingPrefs(false);
  }, [currentUser.role]);

  const handleTogglePrefsPanel = async () => {
    const nextOpen = !showPrefs;
    setShowPrefs(nextOpen);
    if (nextOpen) {
      await refreshPushDiagnostics();
    }
  };

  const handleEnableBrowserPush = async (forceRefresh = false) => {
    if (!currentUser?.id) return;
    setIsEnablingPush(true);
    setPushStatusHint(null);
    const result = await fcmService.syncAuthenticatedDevice(currentUser.id, {
      requestPermission: true,
      forceRefresh
    });
    await refreshPushDiagnostics();
    if (result.status === 'registered') {
      setPushStatusHint('Push notifications are registered and active on this device.');
    } else if (result.status === 'unconfigured') {
      setPushStatusHint('Firebase Web SDK keys (VITE_FIREBASE_*) are not configured yet.');
    } else if (result.status === 'denied') {
      setPushStatusHint('Notification permission is blocked in browser site settings.');
    } else if (result.reason) {
      setPushStatusHint(result.reason);
    }
    setIsEnablingPush(false);
  };

  const handleSendTestPush = async () => {
    setIsSendingTestPush(true);
    setPushStatusHint(null);
    const res = await notificationService.sendTestPush(pushEnvInfo.deviceId);
    setPushStatusHint(
      res.success
        ? `${res.message} While this tab stays open, an in-app alert shows; use "Test Reminder in 1 Minute" and minimize/lock to test OS lock-screen popup.`
        : res.message
    );
    setIsSendingTestPush(false);
    await refreshPushDiagnostics();
    await fetchNotifications(1, activeTab === 'UNREAD');
  };

  const handleScheduleOneMinReminder = async () => {
    setIsSchedulingTestReminder(true);
    setPushStatusHint(null);
    const res = await notificationService.scheduleTestReminder();
    setPushStatusHint(
      res.success
        ? '1-minute durable reminder scheduled! Keep notifications allowed and wait ~60s.'
        : res.message
    );
    setIsSchedulingTestReminder(false);
  };

  const handleDisableCurrentDevice = async () => {
    setIsDisablingDevice(true);
    setPushStatusHint(null);
    const ok = await fcmService.disableCurrentDevice();
    await refreshPushDiagnostics();
    setPushStatusHint(
      ok
        ? 'Push notifications disabled for this device.'
        : 'Cleared local device registration.'
    );
    setIsDisablingDevice(false);
  };

  const handleTogglePreferenceKey = async (
    key: Exclude<keyof UpdateNotificationPreferenceInput, 'defaultReminderOffsetMinutes'>
  ) => {
    if (!preferences) return;
    const nextValue = !preferences[key];
    setPreferences({ ...preferences, [key]: nextValue });
    const payload: Partial<
      Record<Exclude<keyof UpdateNotificationPreferenceInput, 'defaultReminderOffsetMinutes'>, boolean>
    > = {};
    payload[key] = nextValue;
    const updated = await notificationService.updatePreferences(payload);
    if (updated) {
      setPreferences(updated);
    }
  };

  const handleChangeReminderOffset = async (minutes: number) => {
    if (!preferences) return;
    setPreferences({ ...preferences, defaultReminderOffsetMinutes: minutes });
    const updated = await notificationService.updatePreferences({
      defaultReminderOffsetMinutes: minutes
    });
    if (updated) {
      setPreferences(updated);
    }
  };

  return (
    <div className="space-y-6 w-full max-w-full min-w-0 overflow-x-hidden">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
        <div>
          <BackButton className="mb-2" />
          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-brand-primary uppercase mb-1">
            <span>Neuways CRM</span>
            <span className="text-slate-300">/</span>
            <span>Notifications</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-content-primary tracking-tight">
            Notifications & Alerts
          </h1>
          <p className="text-xs sm:text-sm text-content-muted mt-1 max-w-2xl leading-relaxed">
            Database-backed workflow notifications, lead assignments, scheduled appointments, and system alerts.
          </p>
        </div>

        {/* Global Actions */}
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {activeTab !== 'SECURITY_ALERTS' && unreadCount > 0 && (
            <Button
              size="sm"
              variant="outline"
              icon={
                isMarkingAll ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCheck className="h-3.5 w-3.5" />
                )
              }
              onClick={handleMarkAllAsRead}
              disabled={isMarkingAll || isLoading}
              className="min-h-[40px] flex-1 sm:flex-initial justify-center"
            >
              Mark all as read
            </Button>
          )}

          <Button
            size="sm"
            variant="outline"
            icon={<SlidersHorizontal className="h-3.5 w-3.5" />}
            onClick={handleTogglePrefsPanel}
            className="min-h-[40px] flex-1 sm:flex-initial justify-center"
          >
            Push Settings
          </Button>

          <Button
            size="sm"
            variant="outline"
            icon={<RefreshCw className={`h-3.5 w-3.5 ${isLoading || isAlertsLoading ? 'animate-spin' : ''}`} />}
            onClick={handleRefresh}
            disabled={isLoading || isAlertsLoading}
            className="min-h-[40px] flex-1 sm:flex-initial justify-center"
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Collapsible Push Notification Settings & Diagnostics Panel */}
      {showPrefs && (
        <div className="bg-surface-card border border-edge rounded-xl p-4 sm:p-5 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-edge">
            <div>
              <h2 className="text-sm font-bold text-content-primary">
                Push Notification Settings &amp; Device Status
              </h2>
              <p className="text-xs text-content-muted mt-0.5">
                Configure 5-minute advance reminder timing, category alerts, and verify real device push delivery.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {pushPermission === 'granted' ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <Check className="w-3.5 h-3.5" />
                  Browser Push Allowed
                </span>
              ) : isFirebaseWebConfigured() && pushPermission !== 'unsupported' ? (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => void handleEnableBrowserPush(false)}
                  disabled={isEnablingPush || pushPermission === 'denied'}
                >
                  {isEnablingPush
                    ? 'Enabling...'
                    : pushPermission === 'denied'
                    ? 'Blocked in Browser'
                    : 'Enable Notifications'}
                </Button>
              ) : (
                <span className="text-xs font-medium text-content-muted">
                  {pushPermission === 'unsupported'
                    ? 'Push unavailable in this browser'
                    : 'Awaiting VITE_FIREBASE_* config'}
                </span>
              )}

              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleEnableBrowserPush(true)}
                disabled={isEnablingPush || pushPermission === 'denied' || pushPermission === 'unsupported'}
              >
                Retry Registration
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void refreshPushDiagnostics()}
                disabled={isLoadingPrefs}
              >
                Refresh Status
              </Button>
              <Button
                size="sm"
                variant="primary"
                icon={<Send className="w-3.5 h-3.5" />}
                onClick={() => void handleSendTestPush()}
                disabled={isSendingTestPush}
              >
                {isSendingTestPush ? 'Sending...' : 'Send Test Notification'}
              </Button>
              <Button
                size="sm"
                variant="outline"
                icon={<AlarmClock className="w-3.5 h-3.5" />}
                onClick={() => void handleScheduleOneMinReminder()}
                disabled={isSchedulingTestReminder}
              >
                {isSchedulingTestReminder ? 'Scheduling...' : 'Test Reminder in 1 Minute'}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleDisableCurrentDevice()}
                disabled={isDisablingDevice}
              >
                Disable This Device
              </Button>
            </div>
          </div>

          {pushStatusHint && (
            <div className="px-3 py-2 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900 font-medium">
              {pushStatusHint}
            </div>
          )}

          {/* Device & Environment Health Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            <div className="p-3 rounded-lg border border-edge bg-surface-subtle/50 space-y-0.5">
              <span className="text-content-muted font-medium">Current Device</span>
              <p className="font-bold text-content-primary truncate">{pushEnvInfo.deviceName}</p>
              <span className="text-[11px] text-content-muted">ID: {pushEnvInfo.deviceId.slice(0, 14)}...</span>
            </div>
            <div className="p-3 rounded-lg border border-edge bg-surface-subtle/50 space-y-0.5">
              <span className="text-content-muted font-medium">Web SDK &amp; Origin</span>
              <p className="font-bold text-content-primary">
                {pushEnvInfo.firebaseConfigured && pushEnvInfo.secureContext
                  ? 'Configured (HTTPS)'
                  : pushEnvInfo.secureContext
                  ? 'Missing Web Keys'
                  : 'HTTPS Required'}
              </p>
              <span className="text-[11px] text-content-muted">
                Backend Push: {backendFirebaseReady === null ? 'Checking...' : backendFirebaseReady ? 'Ready' : 'Not Configured'}
              </span>
            </div>
            <div className="p-3 rounded-lg border border-edge bg-surface-subtle/50 space-y-0.5">
              <span className="text-content-muted font-medium">Registered Devices</span>
              <p className="font-bold text-content-primary">
                {devices.filter((d) => d.isActive).length} Active ({devices.length} total)
              </p>
              <span className="text-[11px] text-content-muted">
                Permission: {String(pushPermission).toUpperCase()}
              </span>
            </div>
            <div className="p-3 rounded-lg border border-edge bg-surface-subtle/50 space-y-1">
              <label className="text-content-muted font-medium block">
                Advance Reminder Lead Time
              </label>
              <select
                value={preferences?.defaultReminderOffsetMinutes ?? 5}
                disabled={!preferences}
                onChange={(e) => void handleChangeReminderOffset(Number(e.target.value))}
                className="w-full px-2 py-1 rounded border border-edge bg-white text-xs font-semibold text-content-primary"
              >
                <option value={0}>At scheduled time</option>
                <option value={5}>5 minutes before (Default)</option>
                <option value={10}>10 minutes before</option>
                <option value={15}>15 minutes before</option>
                <option value={30}>30 minutes before</option>
                <option value={60}>1 hour before</option>
                <option value={1440}>1 day before</option>
              </select>
            </div>
          </div>

          {isLoadingPrefs ? (
            <p className="text-xs text-content-muted">Loading notification preferences...</p>
          ) : preferences ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {(
                [
                  ['pushEnabled', 'All Push Notifications'],
                  ['leadAssigned', 'Lead Assigned'],
                  ['leadReassigned', 'Lead Reassigned'],
                  ['followUpReminder', '5-Minute Advance Follow-ups'],
                  ['dueTimeReminder', 'Due-Time Instant Reminders'],
                  ['callbackReminder', 'Callback Reminders'],
                  ['taskReminder', 'Task Updates & Deadlines'],
                  ['taskOverdue', 'Overdue Task Alerts'],
                  ['siteVisit', 'Meetings & Site Visits'],
                  ['personalReminder', 'Personal Reminders'],
                  ['dealUpdates', 'Deal, Reject & Lost Updates'],
                  ['slaEscalation', 'Team Escalation & SLA Alerts']
                ] as Array<[
                  Exclude<keyof UpdateNotificationPreferenceInput, 'defaultReminderOffsetMinutes'>,
                  string
                ]>
              ).map(([prefKey, label]) => (
                <label
                  key={prefKey}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-edge bg-surface-subtle/50 cursor-pointer text-xs font-medium text-content-primary"
                >
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(preferences[prefKey])}
                    onChange={() => handleTogglePreferenceKey(prefKey)}
                    className="h-4 w-4 accent-brand-primary rounded"
                  />
                </label>
              ))}
            </div>
          ) : (
            <p className="text-xs text-content-muted">
              Unable to load saved preferences right now.
            </p>
          )}

          {devices.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-edge">
              <h3 className="text-xs font-bold text-content-primary uppercase tracking-wider flex items-center gap-1.5">
                <Smartphone className="h-3.5 w-3.5 text-brand-primary" />
                Registered Devices
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {devices.map((dev) => (
                  <div
                    key={dev.id}
                    className="px-3 py-2 rounded-lg border border-edge bg-white flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-content-primary truncate">
                        {dev.deviceName || dev.browser || dev.platform}
                        {dev.deviceId === pushEnvInfo.deviceId ? ' (This Device)' : ''}
                      </p>
                      <p className="text-[11px] text-content-muted truncate">
                        {dev.environment || 'unknown'}
                        {dev.origin ? ` • ${dev.origin}` : ' • legacy origin'}
                        {' • '}Last seen: {formatDateTime(dev.lastSeenAt)}
                        {dev.lastSuccessfulDeliveryAt
                          ? ` • Last delivered: ${formatDateTime(dev.lastSuccessfulDeliveryAt)}`
                          : ''}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        dev.isActive
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {dev.isActive ? 'ACTIVE' : 'INACTIVE'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {currentUser.role === 'ADMIN' && adminDiagnostics && (
            <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 text-xs space-y-1">
              <p className="font-bold text-slate-800">Admin Push Scheduler Diagnostics</p>
              <p className="text-slate-600">
                Scheduler: {adminDiagnostics.schedulerRunning ? 'Running' : 'Stopped'} • Poll:{' '}
                {String(Math.round(Number(adminDiagnostics.pollIntervalMs || 20000) / 1000))}s • Cycles:{' '}
                {String(adminDiagnostics.cyclesCompleted ?? 0)}
                {typeof (adminDiagnostics.queueStats as any)?.pendingJobs === 'number'
                  ? ` • Pending Jobs: ${(adminDiagnostics.queueStats as any).pendingJobs} • Failed Jobs: ${(adminDiagnostics.queueStats as any).failedJobs} • Sent 24h: ${(adminDiagnostics.queueStats as any).sentLast24h}`
                  : ''}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Filter Tabs */}
      <div className="border-b border-edge overflow-x-auto no-scrollbar">
        <nav className="flex space-x-4 sm:space-x-6 min-w-max">
          <button
            type="button"
            onClick={() => {
              setActiveTab('ALL');
              setPage(1);
            }}
            className={`py-3 px-1 border-b-2 font-semibold text-xs sm:text-sm flex items-center gap-2 transition-colors ${
              activeTab === 'ALL'
                ? 'border-brand-primary text-brand-primary'
                : 'border-transparent text-content-secondary hover:text-content-primary hover:border-slate-300'
            }`}
          >
            <span>All Notifications</span>
            {totalCount > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-surface-subtle border border-edge text-content-secondary">
                {totalCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('UNREAD');
              setPage(1);
            }}
            className={`py-3 px-1 border-b-2 font-semibold text-xs sm:text-sm flex items-center gap-2 transition-colors ${
              activeTab === 'UNREAD'
                ? 'border-brand-primary text-brand-primary'
                : 'border-transparent text-content-secondary hover:text-content-primary hover:border-slate-300'
            }`}
          >
            <span>Unread</span>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-100 text-brand-primary">
                {unreadCount}
              </span>
            )}
          </button>

          {currentUser.role === 'ADMIN' && (
            <button
              type="button"
              onClick={() => setActiveTab('SECURITY_ALERTS')}
              className={`py-3 px-1 border-b-2 font-semibold text-xs sm:text-sm flex items-center gap-2 transition-colors ${
                activeTab === 'SECURITY_ALERTS'
                  ? 'border-brand-primary text-brand-primary'
                  : 'border-transparent text-content-secondary hover:text-content-primary hover:border-slate-300'
              }`}
            >
              <ShieldCheck className="w-4 h-4 text-brand-primary" />
              <span>Admin Security Alerts</span>
              {alerts.length > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-50 text-red-700 border border-red-200">
                  {alerts.length}
                </span>
              )}
            </button>
          )}
        </nav>
      </div>

      {/* Main Tab Content */}
      {activeTab === 'SECURITY_ALERTS' && currentUser.role === 'ADMIN' ? (
        /* Admin Alerts Section */
        <div className="bg-surface-card border border-edge rounded-xl shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-edge flex items-center justify-between bg-surface-subtle/30">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-brand-primary" />
              <h2 className="text-sm font-bold text-content-primary">
                Administrative Security & Incident Alerts
              </h2>
            </div>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-brand-primary border border-blue-200">
              {alerts.length} Total
            </span>
          </div>

          {isAlertsLoading ? (
            <div className="py-12 text-center text-content-muted text-xs flex items-center justify-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin text-brand-primary" />
              <span>Checking system alerts...</span>
            </div>
          ) : alerts.length === 0 ? (
            <div className="py-12 text-center text-content-muted text-xs flex flex-col items-center gap-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-400" />
              <span className="font-semibold text-content-primary">All systems operating normally</span>
              <span>No open incident or security alerts recorded.</span>
            </div>
          ) : (
            <div className="divide-y divide-edge">
              {alerts.map((alert) => (
                <div
                  key={alert._id || alert.id}
                  className="p-4 flex items-start gap-3 hover:bg-surface-subtle/40 transition-colors"
                >
                  <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-content-primary truncate">
                        {alert.title}
                      </span>
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                          alert.severity === 'CRITICAL'
                            ? 'bg-red-50 text-status-danger border border-red-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {alert.severity}
                      </span>
                    </div>
                    <p className="text-xs text-content-secondary">{alert.message}</p>
                    <span className="text-[11px] text-content-muted flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {alert.createdAt ? new Date(alert.createdAt).toLocaleString() : 'N/A'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* In-App Notifications List (All Roles) */
        <div className="bg-surface-card border border-edge rounded-xl shadow-xs overflow-hidden">
          {isLoading ? (
            <div className="py-16 text-center text-content-muted text-xs flex flex-col items-center justify-center gap-2">
              <RefreshCw className="w-5 h-5 animate-spin text-brand-primary" />
              <span>Loading notifications...</span>
            </div>
          ) : notifications.length === 0 ? (
            <div className="py-16 text-center text-content-muted text-xs flex flex-col items-center justify-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-blue-50 text-brand-primary flex items-center justify-center border border-blue-100">
                <Inbox className="w-6 h-6 stroke-[1.5]" />
              </div>
              <div className="space-y-1 max-w-sm">
                <h3 className="text-sm font-bold text-content-primary">
                  {activeTab === 'UNREAD' ? 'No unread notifications' : 'No notifications yet'}
                </h3>
                <p className="text-xs text-content-muted leading-relaxed">
                  {activeTab === 'UNREAD'
                    ? 'You have caught up with all your notifications!'
                    : 'Real-time alerts for lead reassignments, meetings, site visits, and workflow milestones will appear here.'}
                </p>
                {activeTab === 'UNREAD' && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('ALL');
                      setPage(1);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand-primary hover:underline pt-2 focus:outline-none"
                  >
                    <span>View all notifications</span>
                    <span>&rarr;</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="divide-y divide-edge">
              {notifications.map((item) => {
                const badge = getEventBadge(item.type);
                const isAssignment =
                  item.type === 'NEW_LEAD_ASSIGNED' ||
                  item.type === 'LEAD_ASSIGNED' ||
                  item.type === 'LEAD_REASSIGNED';
                const isDuplicate = item.type === 'DUPLICATE_ENQUIRY';
                const isExpanded = expandedIds.has(item.id);
                const meta = (item.metadata || {}) as any;

                return (
                  <div
                    key={item.id}
                    onClick={() => handleItemClick(item)}
                    className={`p-4 sm:p-5 flex flex-col gap-3 cursor-pointer transition-colors ${
                      !item.isRead
                        ? isDuplicate ? 'bg-amber-50/30 hover:bg-amber-50/60' : 'bg-blue-50/30 hover:bg-blue-50/60'
                        : 'hover:bg-surface-subtle/50'
                    }`}
                  >
                    <div className="flex items-start gap-4">
                      {/* Event Icon */}
                      <div
                        className={`p-2 rounded-lg shrink-0 mt-0.5 border ${
                          !item.isRead
                            ? isDuplicate ? 'bg-amber-100/80 border-amber-300 text-amber-700' : 'bg-blue-100/70 border-blue-200 text-brand-primary'
                            : 'bg-surface-subtle border-edge text-content-secondary'
                        }`}
                      >
                        {badge.icon}
                      </div>

                      {/* Content */}
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`text-sm truncate ${
                                !item.isRead ? 'font-bold text-content-primary' : 'font-medium text-content-secondary'
                              }`}
                            >
                              {item.title}
                            </span>

                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </div>

                          <span className="text-xs text-content-muted whitespace-nowrap flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatDateTime(item.createdAt)}
                          </span>
                        </div>

                        <p className="text-xs text-content-secondary leading-relaxed">
                          {item.message}
                        </p>

                        {/* Meta context pills for non-assignment or summary */}
                        <div className="pt-1 flex flex-wrap items-center gap-2">
                          {item.relatedCustomerName && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded bg-surface-subtle border border-edge text-content-secondary">
                              <span>Lead:</span>
                              <span className="font-semibold text-content-primary">
                                {item.relatedCustomerName}
                              </span>
                            </span>
                          )}

                          {item.relatedStage && (
                            <span className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                              Stage: {item.relatedStage}
                            </span>
                          )}

                          {item.senderName && item.senderName !== 'System' && (
                            <span className="text-[11px] text-content-muted">
                              By: {item.senderName}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                        {!item.isRead && (
                          <button
                            type="button"
                            onClick={(e) => handleMarkAsRead(item.id, e)}
                            title="Mark as read"
                            className="p-1.5 rounded-lg text-content-muted hover:text-brand-primary hover:bg-surface-subtle border border-transparent hover:border-edge transition-colors"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        )}

                        {item.link && (
                          <span className="p-1.5 rounded-lg text-content-muted group-hover:text-brand-primary transition-colors">
                            <ExternalLink className="w-4 h-4" />
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Compact Lead Summary Bar for Assignment Notifications */}
                    {isAssignment && (
                      <div className="mt-1 p-2.5 rounded-lg bg-surface-subtle/80 border border-edge text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-3 flex-wrap">
                            <span className="font-bold text-content-primary">
                              {meta.customerName || item.relatedCustomerName || 'Lead'}
                            </span>
                            {meta.mobile && (
                              <div className="inline-flex items-center gap-1.5 text-content-secondary">
                                <a
                                  href={`tel:${meta.mobile}`}
                                  onClick={(e) => e.stopPropagation()}
                                  className="hover:underline flex items-center gap-1 text-brand-primary font-medium"
                                  title="Call"
                                >
                                  <Phone className="w-3.5 h-3.5" />
                                  <span>{meta.mobile}</span>
                                </a>
                                <button
                                  type="button"
                                  onClick={(e) => handleCopyPhone(meta.mobile, item.id, e)}
                                  className="p-1 rounded hover:bg-surface-subtle text-content-muted hover:text-content-primary transition-colors"
                                  title="Copy phone number"
                                >
                                  {copiedId === item.id ? (
                                    <Check className="w-3 h-3 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                </button>
                              </div>
                            )}
                            {meta.projectName && meta.projectName !== 'Not specified' && (
                              <span className="inline-flex items-center gap-1 text-content-secondary">
                                <Building2 className="w-3.5 h-3.5 text-amber-600" />
                                <span>{meta.projectName}</span>
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            {meta.budgetRange && meta.budgetRange !== 'Not specified' && (
                              <span className="text-emerald-700 font-semibold text-xs bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                {meta.budgetRange}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={(e) => toggleExpanded(item.id, e)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-primary hover:text-blue-700 px-2 py-1 rounded hover:bg-blue-50/60 transition-colors"
                            >
                              <span>{isExpanded ? 'Hide Details' : 'Show Lead Details'}</span>
                              {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Expanded Full Lead Details View (All 5 Categories) */}
                    {isAssignment && isExpanded && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="mt-1 p-4 rounded-xl bg-surface-subtle/50 border border-edge space-y-4 text-xs animate-in fade-in-50 duration-150"
                      >
                        {/* Category 1: Customer Information */}
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1.5 text-content-primary font-bold text-xs uppercase tracking-wider text-slate-500">
                            <User className="w-3.5 h-3.5 text-brand-primary" />
                            <span>1. Customer Information</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 p-3 rounded-lg bg-surface-card border border-edge">
                            <div>
                              <span className="text-[10px] text-content-muted block">Full Name</span>
                              <span className="font-semibold text-content-primary">{meta.customerName || item.relatedCustomerName || 'Not specified'}</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-content-muted block">Primary Phone</span>
                              <span className="font-semibold text-content-primary">{meta.mobile || 'Not specified'}</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-content-muted block">Alternate Phone</span>
                              <span className="text-content-secondary">{meta.alternateMobile || 'Not specified'}</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-content-muted block">Email Address</span>
                              <span className="text-content-secondary truncate block">{meta.email || 'Not specified'}</span>
                            </div>
                          </div>
                        </div>

                        {/* Category 2: Property Information */}
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1.5 text-content-primary font-bold text-xs uppercase tracking-wider text-slate-500">
                            <Building2 className="w-3.5 h-3.5 text-amber-600" />
                            <span>2. Property Information</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 p-3 rounded-lg bg-surface-card border border-edge">
                            <div>
                              <span className="text-[10px] text-content-muted block">Project Name</span>
                              <span className="font-semibold text-content-primary">{meta.projectName || 'Not specified'}</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-content-muted block">Property Type</span>
                              <span className="text-content-secondary">{meta.propertyType || 'Not specified'}</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-content-muted block">Configuration</span>
                              <span className="text-content-secondary">{meta.configuration || 'Not specified'}</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-content-muted block">Preferred Location</span>
                              <span className="text-content-secondary">{meta.preferredLocation || 'Not specified'}</span>
                            </div>
                          </div>
                        </div>

                        {/* Category 3: Budget & Requirement */}
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1.5 text-content-primary font-bold text-xs uppercase tracking-wider text-slate-500">
                            <Layers className="w-3.5 h-3.5 text-emerald-600" />
                            <span>3. Budget & Requirement Information</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-lg bg-surface-card border border-edge">
                            <div>
                              <span className="text-[10px] text-content-muted block">Budget Range</span>
                              <span className="font-bold text-emerald-700">{meta.budgetRange || 'Not specified'}</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-content-muted block">Requirement Details</span>
                              <span className="text-content-secondary line-clamp-2">{meta.requirement || 'Not specified'}</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-content-muted block">Remarks / Notes</span>
                              <span className="text-content-secondary line-clamp-2">{meta.remarks || 'None'}</span>
                            </div>
                          </div>
                        </div>

                        {/* Category 4: Enquiry Information */}
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1.5 text-content-primary font-bold text-xs uppercase tracking-wider text-slate-500">
                            <Clock className="w-3.5 h-3.5 text-indigo-600" />
                            <span>4. Enquiry Information</span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 p-3 rounded-lg bg-surface-card border border-edge">
                            <div>
                              <span className="text-[10px] text-content-muted block">Source</span>
                              <span className="text-content-secondary">{meta.enquirySource ? formatLeadSourceLabel(meta.enquirySource) : 'Direct / System'}</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-content-muted block">Contact Method</span>
                              <span className="text-content-secondary">{meta.preferredContactMethod || 'CALL'}</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-content-muted block">Contact Timing</span>
                              <span className="text-content-secondary">{meta.preferredContactTiming || 'Anytime'}</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-content-muted block">Enquiry Date</span>
                              <span className="text-content-secondary">{meta.enquiryDate ? formatDateTime(meta.enquiryDate) : formatDateTime(item.createdAt)}</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-content-muted block">Current Stage</span>
                              <span className="font-semibold text-content-primary">{meta.currentStage || item.relatedStage || 'FOLLOW_UP'}</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-content-muted block">Status</span>
                              <span className="inline-block px-1.5 py-0.2 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                {meta.status || 'ACTIVE'}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Category 5: Assignment Information */}
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1.5 text-content-primary font-bold text-xs uppercase tracking-wider text-slate-500">
                            <UserPlus className="w-3.5 h-3.5 text-blue-600" />
                            <span>5. Assignment Information</span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 p-3 rounded-lg bg-surface-card border border-edge">
                            <div>
                              <span className="text-[10px] text-content-muted block">Assigned By</span>
                              <span className="font-semibold text-content-primary">{meta.assignedBy || item.senderName || 'System'}</span>
                              {meta.assignedByRole && (
                                <span className="inline-block ml-1 text-[9px] font-bold px-1 rounded bg-slate-100 text-slate-600">
                                  {meta.assignedByRole}
                                </span>
                              )}
                            </div>
                            <div>
                              <span className="text-[10px] text-content-muted block">Assigned To</span>
                              <span className="font-semibold text-content-primary">{meta.assignedToName || 'You'}</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-content-muted block">Assignment Type</span>
                              <span className="text-content-secondary">{meta.assignmentType || (item.type === 'LEAD_REASSIGNED' ? 'REASSIGNMENT' : 'INITIAL_ASSIGNMENT')}</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-content-muted block">Assignment Time</span>
                              <span className="text-content-secondary">{meta.assignmentDate ? formatDateTime(meta.assignmentDate) : formatDateTime(item.createdAt)}</span>
                            </div>
                            <div>
                              <span className="text-[10px] text-content-muted block">Previous Assignee</span>
                              <span className="text-content-secondary">{meta.previousAssigneeName || 'None'}</span>
                            </div>
                          </div>
                        </div>

                        {/* Action Row */}
                        <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-t border-edge">
                          <span className="text-[11px] text-content-muted">
                            Complete lead record stored in CRM database.
                          </span>
                          <Button
                            size="sm"
                            variant="primary"
                            icon={<ExternalLink className="w-3.5 h-3.5" />}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleItemClick(item);
                            }}
                            className="min-h-[40px] w-full sm:w-auto justify-center"
                          >
                            View Full Lead Details
                          </Button>
                        </div>
                      </div>
                    )}

                    {/* Duplicate Enquiry Details Card */}
                    {isDuplicate && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="mt-1 p-4 rounded-xl bg-amber-50/60 border border-amber-200/80 space-y-3 text-xs animate-in fade-in-50 duration-150"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/60 pb-2">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-slate-900">
                              {meta.customerName || meta.existingLeadName || item.relatedCustomerName || 'Prospect'}
                            </span>
                            <span className="font-bold text-[10px] uppercase tracking-wider bg-amber-100 text-amber-900 px-2.5 py-0.5 rounded-full border border-amber-300">
                              {meta.matchType || (meta.matchReason === 'BOTH' ? 'Mobile & Email Match' : meta.matchReason === 'EMAIL' ? 'Email Match' : 'Mobile Match')}
                            </span>
                          </div>
                          <span className="text-[11px] text-amber-900/80 font-medium">
                            Detected: {meta.detectionDate ? formatDateTime(meta.detectionDate) : formatDateTime(item.createdAt)}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 p-3 rounded-lg bg-surface-card border border-amber-200/60">
                          <div>
                            <span className="text-[10px] text-content-muted block uppercase font-semibold">Prospect Name</span>
                            <span className="font-semibold text-content-primary">{meta.customerName || meta.existingLeadName || item.relatedCustomerName || 'Not specified'}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-content-muted block uppercase font-semibold">Match Type</span>
                            <span className="font-semibold text-amber-800">{meta.matchType || 'Duplicate Match'}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-content-muted block uppercase font-semibold">Existing Lead Reference</span>
                            <span className="font-semibold text-content-primary truncate block" title={meta.existingLeadId || item.relatedEnquiryId}>
                              {meta.existingLeadName || 'Lead'} (ID: {meta.existingLeadId ? `${meta.existingLeadId.slice(-6)}` : 'N/A'})
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-content-muted block uppercase font-semibold">Assigned Agent</span>
                            <span className="font-semibold text-content-primary">{meta.assignedAgentName || 'Unassigned'}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-content-muted block uppercase font-semibold">Submitted By</span>
                            <span className="font-semibold text-content-primary">{meta.submittedBy || item.senderName || 'System'}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-content-muted block uppercase font-semibold">Submission Source</span>
                            <span className="font-semibold text-content-primary">{meta.submissionSource || 'Manual Enquiry Form'}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-content-muted block uppercase font-semibold">Contact Details</span>
                            <span className="font-medium text-content-secondary">{meta.mobile || meta.email || 'N/A'}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-content-muted block uppercase font-semibold">Current Lead Stage</span>
                            <span className="font-semibold text-content-primary">{meta.currentStage || meta.status || 'ACTIVE'}</span>
                          </div>
                        </div>

                        {/* Action Row */}
                        <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-t border-amber-200/60">
                          <span className="text-[11px] text-amber-900/70">
                            A duplicate enquiry was prevented from creating a duplicate lead.
                          </span>
                          <Button
                            size="sm"
                            variant="primary"
                            icon={<ExternalLink className="w-3.5 h-3.5" />}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleItemClick(item);
                            }}
                            className="min-h-[40px] w-full sm:w-auto justify-center"
                          >
                            View Existing Lead
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="px-4 sm:px-5 py-3 border-t border-edge flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-surface-subtle/30 text-xs text-content-muted">
              <span>
                Page {page} of {totalPages}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1 || isLoading}
                  onClick={() => fetchNotifications(page - 1, activeTab === 'UNREAD')}
                  className="min-h-[40px]"
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= totalPages || isLoading}
                  onClick={() => fetchNotifications(page + 1, activeTab === 'UNREAD')}
                  className="min-h-[40px]"
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
