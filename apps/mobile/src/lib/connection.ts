import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { DEMO_CONTENT } from './demo';

/**
 * Whether the numbers on screen are current. Offline: the device lost its connection.
 * Stale: it's online but the last price fetch failed (real builds; the demo's prices are
 * samples and never fetched). `asOf` is when prices were last known good.
 */
export interface Connection {
  online: boolean;
  stale: boolean;
  asOf: number;
}

let state: Connection = { online: true, stale: false, asOf: Date.now() };
const listeners = new Set<() => void>();
const set = (next: Partial<Connection>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};

if (Platform.OS === 'web' && typeof window !== 'undefined') {
  if (globalThis.navigator?.onLine === false) state = { ...state, online: false };
  // Prices were good up to the moment the connection went.
  window.addEventListener('offline', () => set({ online: false, asOf: state.stale ? state.asOf : Date.now() }));
  window.addEventListener('online', () => set({ online: true, asOf: Date.now() }));
}

/** Called after each price fetch: a success moves "as of" to now, a failure leaves it where it was. */
export function reportPrices(ok: boolean) {
  if (ok) set({ stale: false, asOf: Date.now() });
  else if (!DEMO_CONTENT && !state.stale) set({ stale: true });
}

export function useConnection(): Connection {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
}
