import { useEffect, useState, useSyncExternalStore, type ComponentType, type ReactNode } from 'react';
import type { Auth } from './authTypes';
import * as Mock from './authMock';

const DEMO = process.env.EXPO_PUBLIC_DEMO_AUTH === '1';

/**
 * Web sign-in. Privy (lib/authPrivy.tsx) and its wallet libraries are about
 * 2 MB, so they stay out of the first load and are fetched only when needed:
 * as soon as the app paints for someone with a Privy session or coming back
 * from Google, and otherwise when a sign-in sheet or screen opens
 * (`preloadAuth`) or a sign-in method is called. Demo builds never load it.
 */
type Bridge = ComponentType<{ publish: (auth: Auth) => void }>;
let wanted = false;
let live: Auth | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Starts fetching Privy, if it isn't already. Call when sign-in is about to be needed. */
export function preloadAuth() {
  if (DEMO || wanted) return;
  wanted = true;
  if (pending.error) pending = { ...pending, error: null };
  notify();
}

const publish = (auth: Auth) => {
  live = auth;
  notify();
};

/** Resolves once Privy has loaded and is ready; rejects after `ms` (offline, blocked script). */
function whenReady(ms = 20000): Promise<Auth> {
  preloadAuth();
  if (live?.ready) return Promise.resolve(live);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      stop();
      pending = { ...pending, error: 'Sign-in couldn’t load. Check your connection and try again.' };
      notify();
      reject(new Error('sign-in unavailable'));
    }, ms);
    const stop = subscribe(() => {
      if (!live?.ready) return;
      clearTimeout(timer);
      stop();
      resolve(live);
    });
  });
}

/** A Privy session on this device, or a Google redirect landing back here. */
function hasSession() {
  try {
    if (/[?&]privy_oauth_/.test(window.location.search)) return true;
    if (/(^|;\s*)privy-(session|token)=/.test(document.cookie)) return true;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) ?? '';
      if (k.startsWith('privy:') && /token/.test(k)) return true;
    }
  } catch {
    // Storage blocked: no session to restore.
  }
  return false;
}

// Before Privy loads: not ready (Send code stays disabled), and each method loads it first.
let pending: Auth = {
  real: true,
  ready: false,
  authenticated: false,
  error: null,
  sendEmailCode: async (address) => (await whenReady()).sendEmailCode(address),
  verifyEmailCode: async (code) => (await whenReady()).verifyEmailCode(code),
  oauth: async (provider) => (await whenReady()).oauth(provider),
  // Not loading means no Privy session in this tab; the caller still signs out of the app.
  logout: async () => {
    if (!wanted) return;
    try {
      await (await whenReady(8000)).logout();
    } catch {
      // Couldn't reach Privy; the app signs out anyway.
    }
  },
  getToken: async () => (live ? live.getToken() : null),
};

function LazyPrivyProvider({ children }: { children: ReactNode }) {
  const want = useSyncExternalStore(subscribe, () => wanted, () => false);
  const [Bridge, setBridge] = useState<Bridge | null>(null);
  // Returning session: load right after the first paint so it never delays Welcome or Home.
  useEffect(() => {
    if (hasSession()) preloadAuth();
  }, []);
  useEffect(() => {
    if (!want || Bridge) return;
    import('./authPrivy').then(
      (m) => setBridge(() => m.default),
      // Offline or blocked: let the next sign-in attempt try again.
      () => {
        wanted = false;
        notify();
      },
    );
  }, [want, Bridge]);
  return (
    <>
      {children}
      {/* Beside the app, not around it, so loading it never remounts a screen. */}
      {Bridge && <Bridge publish={publish} />}
    </>
  );
}

function useLazyAuth(): Auth {
  return useSyncExternalStore(subscribe, () => live ?? pending, () => pending);
}

export const AuthProvider = DEMO ? Mock.AuthProvider : LazyPrivyProvider;
export const useAuth: () => Auth = DEMO ? Mock.useAuth : useLazyAuth;
