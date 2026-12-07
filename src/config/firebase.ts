import { initializeApp, getApps } from "firebase/app";
import { getMessaging, getToken } from "firebase/messaging";

const env = import.meta.env;

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
  measurementId: env.VITE_FIREBASE_MEASUREMENT_ID,
};

export const VAPID_KEY = import.meta.env?.VITE_FIREBASE_VAPID_KEY || "";

export const DEFAULT_FCM_TOKEN = env?.VITE_FIREBASE_DEFAULT_FCM_TOKEN || "";

const app = !getApps().length ? initializeApp(firebaseConfig) : getApps()[0];

/** Registers public/firebase-messaging-sw.js, handing it the web config. */
const registerMessagingWorker = () => {
  const params = new URLSearchParams();
  const { apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId } =
    firebaseConfig;
  Object.entries({ apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId })
    .filter(([, value]) => value)
    .forEach(([key, value]) => params.set(key, String(value)));
  return navigator.serviceWorker.register(`/firebase-messaging-sw.js?${params}`, {
    scope: "/firebase-cloud-messaging-push-scope",
  });
};

const canUsePush = () =>
  typeof window !== "undefined" &&
  "Notification" in window &&
  "serviceWorker" in navigator &&
  Boolean(firebaseConfig.apiKey && firebaseConfig.messagingSenderId && VAPID_KEY);

export const getFcmToken = async (): Promise<string> => {
  try {
    if (canUsePush()) {
      const permission = await Notification.requestPermission();
      if (permission === "granted") {
        const messaging = getMessaging(app);
        const serviceWorkerRegistration = await registerMessagingWorker();
        const token = await getToken(messaging, {
          vapidKey: VAPID_KEY,
          serviceWorkerRegistration,
        });
        if (token) return token;
      }
    }
  } catch (err) {
    console.warn("FCM token generation fallback:", err);
  }
  return DEFAULT_FCM_TOKEN;
};
