import React, { useEffect, useState } from 'react';
import { Bell, Smartphone, AlertCircle, RefreshCw, X, CheckCircle2, Info } from 'lucide-react';
import { Button } from '../ui/Button.js';
import { fcmService, PushEnvironmentInfo } from '../../services/fcm.service.js';

const REMIND_LATER_STORAGE_KEY = 'neuways_push_banner_snoozed_until';
const SNOOZE_DURATION_MS = 24 * 60 * 60 * 1000;

interface PushOnboardingBannerProps {
  userId?: string;
}

export const PushOnboardingBanner: React.FC<PushOnboardingBannerProps> = ({ userId }) => {
  const [envInfo, setEnvInfo] = useState<PushEnvironmentInfo>(() =>
    fcmService.getPushEnvironmentInfo()
  );
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      const raw = window.localStorage.getItem(REMIND_LATER_STORAGE_KEY);
      if (!raw) return false;
      const until = Number(raw);
      return Number.isFinite(until) && until > Date.now();
    } catch {
      return false;
    }
  });
  const [isEnabling, setIsEnabling] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showDeniedHelp, setShowDeniedHelp] = useState(false);

  const refreshEnv = () => {
    setEnvInfo(fcmService.getPushEnvironmentInfo());
  };

  useEffect(() => {
    refreshEnv();
  }, [userId]);

  if (!userId || userId === 'demo-agent') {
    return null;
  }

  // Already granted and stored cleanly on this user/device, or manually opted out
  const stored = fcmService.getStoredDeviceRegistration();
  const isAlreadyRegistered =
    envInfo.permission === 'granted' &&
    Boolean(stored.token) &&
    stored.userId === userId &&
    !errorMsg;

  if ((isAlreadyRegistered || fcmService.isDeviceOptedOut(userId)) && !successMsg) {
    return null;
  }

  if (dismissed && !errorMsg && !successMsg) {
    return null;
  }

  if (successMsg) {
    return (
      <div className="mx-3 sm:mx-6 lg:mx-8 mt-3 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-emerald-800 text-xs sm:text-sm font-medium">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
        <button
          type="button"
          onClick={() => setSuccessMsg(null)}
          className="text-emerald-700 hover:text-emerald-900 p-1 rounded"
          aria-label="Close confirmation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  // iPhone / iPad Safari outside installed Home Screen Web App
  if (envInfo.iosNeedsHomeScreenInstall) {
    return (
      <div className="mx-3 sm:mx-6 lg:mx-8 mt-3 bg-sky-50 border border-sky-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Smartphone className="h-4 w-4 text-sky-600 shrink-0 mt-0.5" />
          <div className="text-xs text-sky-950 space-y-0.5">
            <p className="font-bold">Install Neuways CRM on your iPhone/iPad for push reminders</p>
            <p className="text-sky-800 leading-relaxed">
              Tap the Safari <span className="font-semibold">Share</span> icon and select{' '}
              <span className="font-semibold">Add to Home Screen</span>, then reopen the app from your Home Screen and tap Enable Notifications.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            try {
              window.localStorage.setItem(
                REMIND_LATER_STORAGE_KEY,
                String(Date.now() + SNOOZE_DURATION_MS)
              );
            } catch {
              // ignore
            }
            setDismissed(true);
          }}
          className="text-xs font-semibold text-sky-700 hover:text-sky-900 self-end sm:self-center shrink-0 min-h-[36px] px-2"
        >
          Remind Me Later
        </button>
      </div>
    );
  }

  if (!envInfo.supported || !envInfo.secureContext || !envInfo.firebaseConfigured) {
    return null;
  }

  const handleEnable = async () => {
    setIsEnabling(true);
    setErrorMsg(null);
    const result = await fcmService.syncAuthenticatedDevice(userId, {
      requestPermission: true
    });
    refreshEnv();
    setIsEnabling(false);

    if (result.status === 'registered') {
      setSuccessMsg(
        'Push notifications enabled! You will receive lead assignments, 5-minute reminders, meetings, and personal alerts on this device.'
      );
      window.setTimeout(() => setSuccessMsg(null), 6000);
    } else if (result.status === 'denied') {
      setShowDeniedHelp(true);
      setErrorMsg(
        'Notifications are blocked in your browser site settings. Follow the instructions below to allow them.'
      );
    } else {
      setErrorMsg(
        result.reason || 'Failed to register this device for push notifications. Please retry.'
      );
    }
  };

  const handleRemindLater = () => {
    try {
      window.localStorage.setItem(
        REMIND_LATER_STORAGE_KEY,
        String(Date.now() + SNOOZE_DURATION_MS)
      );
    } catch {
      // ignore
    }
    setDismissed(true);
  };

  if (envInfo.permission === 'denied') {
    return (
      <div className="mx-3 sm:mx-6 lg:mx-8 mt-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-950">
              <p className="font-bold">Push notifications are blocked in {envInfo.browser}</p>
              <p className="text-amber-800 mt-0.5">
                Open your browser&apos;s site lock/tune icon next to the URL, change{' '}
                <span className="font-semibold">Notifications</span> to{' '}
                <span className="font-semibold">Allow</span>, and tap Re-check Status.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                refreshEnv();
                if (fcmService.getNotificationPermission() === 'granted') {
                  void handleEnable();
                }
              }}
              className="min-h-[36px]"
            >
              Re-check Status
            </Button>
            <button
              type="button"
              onClick={handleRemindLater}
              className="text-xs font-medium text-amber-800 hover:text-amber-950 px-2 min-h-[36px]"
            >
              Dismiss
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-3 sm:mx-6 lg:mx-8 mt-3 bg-gradient-to-r from-blue-50 via-indigo-50/70 to-white border border-blue-200 rounded-xl px-4 py-3.5 shadow-sm">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-brand-primary/10 text-brand-primary flex items-center justify-center shrink-0">
            <Bell className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-content-primary">Never miss a follow-up</h3>
            <p className="text-xs text-content-secondary mt-0.5 leading-relaxed">
              Enable notifications to receive lead assignments, 5-minute advance customer follow-ups, meetings, site visits, and reminders on time.
            </p>
            {errorMsg && (
              <div className="mt-2 flex items-start gap-1.5 text-xs text-red-700 font-medium">
                <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}
            {showDeniedHelp && (
              <p className="mt-1 text-[11px] text-amber-800">
                Android/Desktop Chrome: Site settings &rarr; Notifications &rarr; Allow &rarr; Reload.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {errorMsg ? (
            <Button
              size="sm"
              variant="primary"
              onClick={handleEnable}
              disabled={isEnabling}
              icon={<RefreshCw className={`h-3.5 w-3.5 ${isEnabling ? 'animate-spin' : ''}`} />}
              className="min-h-[40px] flex-1 sm:flex-initial justify-center"
            >
              {isEnabling ? 'Retrying...' : 'Retry'}
            </Button>
          ) : (
            <Button
              size="sm"
              variant="primary"
              onClick={handleEnable}
              disabled={isEnabling}
              icon={<Bell className="h-3.5 w-3.5" />}
              className="min-h-[40px] flex-1 sm:flex-initial justify-center"
            >
              {isEnabling ? 'Enabling...' : 'Enable Notifications'}
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={handleRemindLater}
            disabled={isEnabling}
            className="min-h-[40px] flex-1 sm:flex-initial justify-center"
          >
            Remind Me Later
          </Button>
        </div>
      </div>
    </div>
  );
};
