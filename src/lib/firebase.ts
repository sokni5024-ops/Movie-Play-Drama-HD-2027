import { initializeApp } from 'firebase/app';
import { browserLocalPersistence, getAuth, GoogleAuthProvider, setPersistence } from 'firebase/auth';
import {
  doc,
  enableNetwork,
  getDocFromServer,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import appletConfig from '../../firebase-applet-config.json';

interface ResolvedFirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId?: string;
}

function isRealEnvValue(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  if (/^(YOUR_|MY_|REPLACE_|ENTER_|PLACEHOLDER)/i.test(trimmed)) return false;
  return true;
}

const envApiKey = import.meta.env.VITE_FIREBASE_API_KEY;
const envProjectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
const envAppId = import.meta.env.VITE_FIREBASE_APP_ID;

const hasVercelEnvConfig = Boolean(
  isRealEnvValue(envApiKey) &&
    envApiKey.startsWith('AIza') &&
    isRealEnvValue(envProjectId) &&
    isRealEnvValue(envAppId) &&
    envAppId.includes(':web:')
);

const firebaseConfig: ResolvedFirebaseConfig = hasVercelEnvConfig
  ? {
      apiKey: envApiKey.trim(),
      authDomain: isRealEnvValue(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN)
        ? import.meta.env.VITE_FIREBASE_AUTH_DOMAIN.trim()
        : `${envProjectId.trim()}.firebaseapp.com`,
      projectId: envProjectId.trim(),
      storageBucket: isRealEnvValue(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET)
        ? import.meta.env.VITE_FIREBASE_STORAGE_BUCKET.trim()
        : `${envProjectId.trim()}.firebasestorage.app`,
      messagingSenderId: isRealEnvValue(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID)
        ? import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID.trim()
        : '',
      appId: envAppId.trim(),
      firestoreDatabaseId: isRealEnvValue(import.meta.env.VITE_FIREBASE_DATABASE_ID)
        ? import.meta.env.VITE_FIREBASE_DATABASE_ID.trim()
        : undefined,
    }
  : {
      apiKey: appletConfig.apiKey,
      authDomain: appletConfig.authDomain,
      projectId: appletConfig.projectId,
      storageBucket: appletConfig.storageBucket,
      messagingSenderId: appletConfig.messagingSenderId,
      appId: appletConfig.appId,
      firestoreDatabaseId: appletConfig.firestoreDatabaseId || undefined,
    };

export const FIREBASE_CONFIG_SOURCE: 'env' | 'applet-config' = hasVercelEnvConfig
  ? 'env'
  : 'applet-config';
export const ACTIVE_FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const ACTIVE_FIRESTORE_DATABASE_ID = firebaseConfig.firestoreDatabaseId || '(default)';

const app = initializeApp(firebaseConfig);

function createResilientFirestore(): Firestore {
  const dbId = firebaseConfig.firestoreDatabaseId;
  const transportSettings = {
    experimentalAutoDetectLongPolling: true,
    experimentalLongPollingOptions: { timeoutSeconds: 20 },
  };
  try {
    const persistentSettings = {
      ...transportSettings,
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    };
    return dbId
      ? initializeFirestore(app, persistentSettings, dbId)
      : initializeFirestore(app, persistentSettings);
  } catch {
    // Fallback to memory cache if IndexedDB is blocked (e.g. private browsing / strict iframe)
    return dbId
      ? initializeFirestore(app, transportSettings, dbId)
      : initializeFirestore(app, transportSettings);
  }
}

export const db = createResilientFirestore();
if (typeof window !== 'undefined') {
  const reconnectFirestore = () => {
    void enableNetwork(db).catch(() => {
      // Ignore transient network toggle errors
    });
  };
  window.addEventListener('online', reconnectFirestore);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && navigator.onLine !== false) {
      reconnectFirestore();
    }
  });
}
export const auth = getAuth(app);
void setPersistence(auth, browserLocalPersistence).catch(() => {
  // Fallback cleanly if storage is restricted in private browsing
});
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function probeConnectionOnce(): Promise<'ok' | 'offline' | 'error'> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return 'ok';
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('the client is offline') || msg.includes('unavailable')) {
      return 'offline';
    }
    // Permission denied or not-found proves Firestore backend is reachable and config is valid
    return 'ok';
  }
}

export async function testConnection(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  const first = await probeConnectionOnce();
  if (first === 'ok') return true;

  // Retry once after giving auto-detect long-polling a moment to finish its handshake
  await new Promise((resolve) => setTimeout(resolve, 1800));
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  await enableNetwork(db).catch(() => {});
  const retry = await probeConnectionOnce();
  if (retry === 'ok') return true;

  console.error('Please check your Firebase configuration.');
  return false;
}

if (typeof window !== 'undefined') {
  window.setTimeout(() => {
    void testConnection();
  }, 600);
} else {
  void testConnection();
}

