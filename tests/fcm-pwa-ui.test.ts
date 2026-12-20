import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_ROOT = path.join(__dirname, '..');
const CLIENT_SRC = path.join(CLIENT_ROOT, 'src');

test('Vercel & SW Configuration: Excludes SW/manifest from HTML fallback and persists SW config in IndexedDB', () => {
  const vercelJson = JSON.parse(fs.readFileSync(path.join(CLIENT_ROOT, 'vercel.json'), 'utf-8'));
  const headers = JSON.stringify(vercelJson.headers || []);
  const rewrites = JSON.stringify(vercelJson.rewrites || []);

  assert.ok(headers.includes('Service-Worker-Allowed'), 'vercel.json must allow root SW scope');
  assert.ok(headers.includes('no-cache'), 'vercel.json must disable caching for SW');
  assert.ok(
    rewrites.includes('firebase-messaging-sw\\\\.js') && rewrites.includes('manifest\\\\.webmanifest'),
    'vercel.json SPA catch-all must exclude firebase-messaging-sw.js and manifest.webmanifest'
  );

  const swContent = fs.readFileSync(
    path.join(CLIENT_ROOT, 'public/firebase-messaging-sw.js'),
    'utf-8'
  );
  assert.ok(swContent.includes('neuways_fcm_sw_db'), 'SW persists config in IndexedDB across updates');
  assert.ok(swContent.includes('CRM_SET_FIREBASE_CONFIG'), 'SW accepts live config sync messages');
  assert.ok(swContent.includes('notificationclick'), 'SW handles notification click routing');
});

test('Push Onboarding Banner & Device Recovery: Supports Enable, Remind Later, Retry, and iOS Home Screen instructions', () => {
  const banner = fs.readFileSync(
    path.join(CLIENT_SRC, 'components/notifications/PushOnboardingBanner.tsx'),
    'utf-8'
  );
  assert.ok(banner.includes('Never miss a follow-up'), 'Renders clear onboarding headline');
  assert.ok(banner.includes('Enable Notifications'), 'Renders explicit Enable Notifications CTA');
  assert.ok(banner.includes('Remind Me Later'), 'Renders snooze option');
  assert.ok(banner.includes('Add to Home Screen'), 'Includes iPhone/iPad Home Screen guidance');
  assert.ok(banner.includes('Retry'), 'Provides Retry button on registration failure');

  const appLayout = fs.readFileSync(
    path.join(CLIENT_SRC, 'components/layout/AppLayout.tsx'),
    'utf-8'
  );
  assert.ok(appLayout.includes('PushOnboardingBanner'), 'Mounts PushOnboardingBanner in AppLayout');

  const loginPage = fs.readFileSync(
    path.join(CLIENT_SRC, 'features/auth/LoginPage.tsx'),
    'utf-8'
  );
  assert.ok(
    loginPage.includes('redirectState.search') && loginPage.includes('redirectState.hash'),
    'LoginPage preserves query parameters and hash on auth-expiration return redirect'
  );
});

test('Personal Reminders & Navigation: Exposed consistently for Admin, Manager, Team Leader, and Sales Agent', () => {
  const remindersPage = fs.readFileSync(
    path.join(CLIENT_SRC, 'features/reminders/PersonalRemindersPage.tsx'),
    'utf-8'
  );
  assert.ok(remindersPage.includes('export const PersonalRemindersPage'), 'Exports PersonalRemindersPage');
  assert.ok(remindersPage.includes('5 minutes before (Default)'), 'Defaults advance reminder to 5 minutes');
  assert.ok(remindersPage.includes('Set Reminder'), 'Provides Set Reminder action');

  const sidebar = fs.readFileSync(
    path.join(CLIENT_SRC, 'components/layout/AppSidebar.tsx'),
    'utf-8'
  );
  const matches = sidebar.match(/path:\s*"\/reminders"/g) || [];
  assert.strictEqual(matches.length, 4, 'All 4 role sidebars include /reminders');

  const routes = fs.readFileSync(path.join(CLIENT_SRC, 'routes/AppRoutes.tsx'), 'utf-8');
  assert.ok(routes.includes('path="reminders"'), 'AppRoutes mounts /reminders route');

  const header = fs.readFileSync(path.join(CLIENT_SRC, 'components/layout/AppHeader.tsx'), 'utf-8');
  assert.ok(header.includes('reminders: ["Personal Reminders"]'), 'AppHeader shows Personal Reminders breadcrumb');
});

test('Notifications Settings & Real Test Push UI: Includes status panel, test push, 1-min reminder, and offset control', () => {
  const notifPage = fs.readFileSync(
    path.join(CLIENT_SRC, 'features/notifications/NotificationsPage.tsx'),
    'utf-8'
  );
  assert.ok(notifPage.includes('Send Test Notification'), 'Includes real Test Push action');
  assert.ok(notifPage.includes('Test Reminder in 1 Minute'), 'Includes 1-minute scheduler test action');
  assert.ok(notifPage.includes('Disable This Device'), 'Includes device disable action');
  assert.ok(notifPage.includes('Retry Registration'), 'Includes registration retry action');
  assert.ok(notifPage.includes('defaultReminderOffsetMinutes'), 'Allows customizing reminder offset minutes');
  assert.ok(notifPage.includes('sendTestPush(pushEnvInfo.deviceId)'), 'Send Test Notification targets current deviceId');
  assert.ok(notifPage.includes('handleEnableBrowserPush(true)'), 'Retry Registration forces origin/token refresh');
});

test('Service Worker & Client FCM Regression: Background display, SW ack, origin refresh, and iOS/Desktop compatibility', () => {
  const swContent = fs.readFileSync(
    path.join(CLIENT_ROOT, 'public/firebase-messaging-sw.js'),
    'utf-8'
  );
  assert.ok(swContent.includes('handleCrmBackgroundPush'), 'SW executes background push handler');
  assert.ok(swContent.includes('displayCrmPush'), 'SW displays OS notification via showNotification');
  assert.ok(swContent.includes('acknowledgeSwDisplay'), 'SW sends best-effort DISPLAY_REQUESTED telemetry ack');
  assert.ok(swContent.includes('hasFocusedVisibleClient'), 'SW suppresses OS popup only when this device has a focused visible CRM tab');
  assert.ok(swContent.includes('stopImmediatePropagation()'), 'SW prevents duplicate Firebase compat popup');
  assert.ok(swContent.includes('crm_${data.notificationId}'), 'SW deduplicates by notification tag');

  const fcmService = fs.readFileSync(
    path.join(CLIENT_SRC, 'services/fcm.service.ts'),
    'utf-8'
  );
  assert.ok(fcmService.includes('nueways_fcm_origin'), 'Client tracks registered origin in localStorage');
  assert.ok(fcmService.includes('stored.origin === currentOrigin'), 'Client refreshes registration when origin metadata was missing or changed');
  assert.ok(fcmService.includes('isIosDevice') && fcmService.includes('isStandalonePwa'), 'Preserves iPhone/iPad PWA detection');
  assert.ok(fcmService.includes('host === "localhost" || host === "127.0.0.1"'), 'Preserves desktop localhost secure context detection');
});
