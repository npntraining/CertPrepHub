import { initializeApp, getApps } from 'firebase/app';
import { getAuth, GoogleAuthProvider, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getFunctions, connectFunctionsEmulator } from 'firebase/functions';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

const useEmulator = import.meta.env.VITE_USE_FIREBASE_EMULATOR === 'true';

export const isSparkMode = import.meta.env.VITE_FIREBASE_SPARK_MODE === 'true';

export const isFirebaseConfigured = Boolean(
  (firebaseConfig.apiKey && firebaseConfig.projectId) || useEmulator
);

let app = null;
let auth = null;
let db = null;
let functions = null;
let googleProvider = null;

if (isFirebaseConfigured) {
  const effectiveConfig = useEmulator && !firebaseConfig.projectId
    ? {
        apiKey: 'demo-emulator-api-key',
        authDomain: 'localhost',
        projectId: 'demo-exam-platform',
        appId: '1:000000000000:web:demo',
      }
    : firebaseConfig;

  app = getApps().length > 0 ? getApps()[0] : initializeApp(effectiveConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  functions = getFunctions(app, import.meta.env.VITE_FIREBASE_FUNCTIONS_REGION || 'us-central1');
  googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: 'select_account' });

  const appCheckSiteKey = import.meta.env.VITE_FIREBASE_APP_CHECK_SITE_KEY;
  if (typeof window !== 'undefined' && appCheckSiteKey && !useEmulator) {
    initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(appCheckSiteKey),
      isTokenAutoRefreshEnabled: true,
    });
  }

  if (useEmulator && !window.__FIREBASE_EMULATORS_CONNECTED__) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    connectFunctionsEmulator(functions, '127.0.0.1', 5001);
    window.__FIREBASE_EMULATORS_CONNECTED__ = true;
  }
}

export { app, auth, db, functions, googleProvider, useEmulator };
