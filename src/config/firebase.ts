import type { FirebaseApp, FirebaseOptions } from 'firebase/app';
import type { Messaging } from 'firebase/messaging';

const PLACEHOLDER_PATTERN = /<[^>]+>/;

const readEnvValue = (key: keyof ImportMetaEnv): string => {
  if (typeof import.meta === 'undefined' || !import.meta.env) {
    return '';
  }
  const raw = import.meta.env[key];
  return typeof raw === 'string' ? raw.trim() : '';
};

const isUsableValue = (value: string): boolean => {
  return Boolean(value) && !PLACEHOLDER_PATTERN.test(value);
};

export interface FirebaseWebConfigResult {
  config: FirebaseOptions;
  vapidKey: string;
}

const REQUIRED_WEB_KEYS: Array<{ envKey: keyof ImportMetaEnv; configKey: keyof FirebaseOptions }> = [
  { envKey: 'VITE_FIREBASE_API_KEY', configKey: 'apiKey' },
  { envKey: 'VITE_FIREBASE_AUTH_DOMAIN', configKey: 'authDomain' },
  { envKey: 'VITE_FIREBASE_PROJECT_ID', configKey: 'projectId' },
  { envKey: 'VITE_FIREBASE_MESSAGING_SENDER_ID', configKey: 'messagingSenderId' },
  { envKey: 'VITE_FIREBASE_APP_ID', configKey: 'appId' }
];

export const getMissingFirebaseEnvKeys = (): string[] => {
  const missing: string[] = [];
  for (const { envKey } of REQUIRED_WEB_KEYS) {
    if (!isUsableValue(readEnvValue(envKey))) {
      missing.push(String(envKey));
    }
  }
  if (!isUsableValue(readEnvValue('VITE_FIREBASE_VAPID_KEY'))) {
    missing.push('VITE_FIREBASE_VAPID_KEY');
  }
  return missing;
};

export const getFirebaseWebConfig = (): FirebaseOptions | null => {
  const apiKey = readEnvValue('VITE_FIREBASE_API_KEY');
  const authDomain = readEnvValue('VITE_FIREBASE_AUTH_DOMAIN');
  const projectId = readEnvValue('VITE_FIREBASE_PROJECT_ID');
  const messagingSenderId = readEnvValue('VITE_FIREBASE_MESSAGING_SENDER_ID');
  const appId = readEnvValue('VITE_FIREBASE_APP_ID');

  if (
    !isUsableValue(apiKey) ||
    !isUsableValue(authDomain) ||
    !isUsableValue(projectId) ||
    !isUsableValue(messagingSenderId) ||
    !isUsableValue(appId)
  ) {
    return null;
  }

  const storageBucket = readEnvValue('VITE_FIREBASE_STORAGE_BUCKET');
  const measurementId = readEnvValue('VITE_FIREBASE_MEASUREMENT_ID');

  return {
    apiKey,
    authDomain,
    projectId,
    messagingSenderId,
    appId,
    ...(isUsableValue(storageBucket) ? { storageBucket } : {}),
    ...(isUsableValue(measurementId) ? { measurementId } : {})
  };
};

export const getFirebaseVapidKey = (): string | null => {
  const vapidKey = readEnvValue('VITE_FIREBASE_VAPID_KEY');
  return isUsableValue(vapidKey) ? vapidKey : null;
};

export const isFirebaseWebConfigured = (): boolean => {
  return Boolean(getFirebaseWebConfig() && getFirebaseVapidKey());
};

let firebaseAppInstance: FirebaseApp | null = null;
let firebaseMessagingInstance: Messaging | null = null;
let messagingInitPromise: Promise<Messaging | null> | null = null;

export const getOrInitFirebaseApp = async (): Promise<FirebaseApp | null> => {
  if (typeof window === 'undefined') {
    return null;
  }

  const config = getFirebaseWebConfig();
  if (!config) {
    return null;
  }

  if (firebaseAppInstance) {
    return firebaseAppInstance;
  }

  try {
    const { getApp, getApps, initializeApp } = await import('firebase/app');
    firebaseAppInstance = getApps().length > 0 ? getApp() : initializeApp(config);
    return firebaseAppInstance;
  } catch {
    return null;
  }
};

export const getFirebaseMessagingInstance = async (): Promise<Messaging | null> => {
  if (typeof window === 'undefined') {
    return null;
  }

  if (firebaseMessagingInstance) {
    return firebaseMessagingInstance;
  }

  if (messagingInitPromise) {
    return messagingInitPromise;
  }

  messagingInitPromise = (async () => {
    try {
      const app = await getOrInitFirebaseApp();
      if (!app) {
        return null;
      }

      const { getMessaging, isSupported } = await import('firebase/messaging');
      const supported = await isSupported().catch(() => false);
      if (!supported) {
        return null;
      }

      firebaseMessagingInstance = getMessaging(app);
      return firebaseMessagingInstance;
    } catch {
      return null;
    } finally {
      messagingInitPromise = null;
    }
  })();

  return messagingInitPromise;
};
