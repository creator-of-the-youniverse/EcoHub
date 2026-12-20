/**
 * Firebase web config, resolved from build-time environment variables.
 *
 * No secrets are committed: copy `.env.example` to `.env.local` and fill in
 * the VITE_FIREBASE_* values from your Firebase console (Project settings ->
 * General -> Your apps -> Web app -> SDK setup and configuration).
 */

const env = import.meta.env;

export interface FirebaseWebConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket: string;
  messagingSenderId: string;
  measurementId: string;
  oAuthClientId: string;
  recaptchaSiteKey: string;
}

export const firebaseConfig: FirebaseWebConfig = {
  projectId: env.VITE_FIREBASE_PROJECT_ID ?? '',
  appId: env.VITE_FIREBASE_APP_ID ?? '',
  apiKey: env.VITE_FIREBASE_API_KEY ?? '',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN ?? '',
  firestoreDatabaseId: env.VITE_FIREBASE_FIRESTORE_DATABASE_ID ?? '(default)',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET ?? '',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '',
  measurementId: env.VITE_FIREBASE_MEASUREMENT_ID ?? '',
  oAuthClientId: env.VITE_FIREBASE_OAUTH_CLIENT_ID ?? '',
  recaptchaSiteKey: env.VITE_FIREBASE_RECAPTCHA_SITE_KEY ?? '',
};

const REQUIRED_KEYS: (keyof FirebaseWebConfig)[] = [
  'projectId',
  'appId',
  'apiKey',
  'authDomain',
  'storageBucket',
  'messagingSenderId',
];

export const missingFirebaseConfigKeys = REQUIRED_KEYS.filter(
  (key) => !firebaseConfig[key]
);

export const isFirebaseConfigured = missingFirebaseConfigKeys.length === 0;

if (!isFirebaseConfigured) {
  console.warn(
    `[firebase] Missing VITE_FIREBASE_* env vars: ${missingFirebaseConfigKeys
      .map((k) => `VITE_FIREBASE_${k.replace(/[A-Z]/g, (c) => `_${c}`).toUpperCase()}`)
      .join(', ')}. Copy .env.example to .env.local and fill in your Firebase web app config.`
  );
}

export default firebaseConfig;
