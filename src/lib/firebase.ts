import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  inMemoryPersistence,
  setPersistence,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  isSameOriginAuthProxyActive,
  resolveFirebaseAuthDomain,
} from './auth-helpers';

const useSameOriginProxy =
  typeof import.meta !== 'undefined' &&
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_FIREBASE_SAME_ORIGIN_AUTH_PROXY === 'true';

const runtimeLoc = typeof window !== 'undefined' ? window.location : null;

export const effectiveAuthDomain = resolveFirebaseAuthDomain({
  protocol: runtimeLoc?.protocol,
  host: runtimeLoc?.host,
  hostname: runtimeLoc?.hostname,
  fallbackAuthDomain: firebaseConfig.authDomain,
  useSameOriginProxy,
});

export const usingSameOriginAuthProxy = isSameOriginAuthProxyActive({
  protocol: runtimeLoc?.protocol,
  host: runtimeLoc?.host,
  hostname: runtimeLoc?.hostname,
  resolvedAuthDomain: effectiveAuthDomain,
});

const effectiveConfig = {
  ...firebaseConfig,
  authDomain: effectiveAuthDomain,
};

export const app = initializeApp(effectiveConfig);
export const auth = getAuth(app);

export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.addScope('email');
googleAuthProvider.addScope('profile');
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

let persistenceReadyPromise: Promise<void> | null = null;

/**
 * Ensures Firebase Auth persistence is configured with a graceful fallback chain
 * (local -> session -> in-memory) so restricted iframes and Safari private mode
 * never fail silently before popup or redirect login.
 */
export function ensureAuthPersistence(): Promise<void> {
  if (persistenceReadyPromise) return persistenceReadyPromise;
  persistenceReadyPromise = (async () => {
    try {
      await setPersistence(auth, browserLocalPersistence);
    } catch {
      try {
        await setPersistence(auth, browserSessionPersistence);
      } catch {
        try {
          await setPersistence(auth, inMemoryPersistence);
        } catch {
          // Ignore persistence errors; Firebase keeps default memory state
        }
      }
    }
  })();
  return persistenceReadyPromise;
}
