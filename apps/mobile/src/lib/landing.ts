import { router, type Href } from 'expo-router';

const TABS = ['/home', '/discover', '/activity', '/profile'];

/** A `next` we'll follow: an in-app path only (no other sites, no bouncing back to sign-in). */
export function safeNext(next: unknown): string | null {
  if (typeof next !== 'string' || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return null;
  const path = next.split(/[?#]/)[0];
  if (path === '/' || path === '/join' || path === '/sign-in') return null;
  return next;
}

/** Where a just-signed-in user goes: where they were headed, else their first call if they have none, else Home. */
export function landingPath(hasCalls: boolean, next?: unknown): string {
  return safeNext(next) ?? (hasCalls ? '/home' : '/take/new');
}

// Google sign-in leaves the app and comes back; keep `next` for the round trip (web only).
const NEXT_KEY = 'foresia.next';
export function holdNext(next: string | null) {
  try {
    if (typeof sessionStorage === 'undefined') return;
    if (next) sessionStorage.setItem(NEXT_KEY, next);
    else sessionStorage.removeItem(NEXT_KEY);
  } catch {
    // Storage blocked: they land on the default screen instead.
  }
}
export function takeHeldNext(): string | null {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    const v = sessionStorage.getItem(NEXT_KEY);
    sessionStorage.removeItem(NEXT_KEY);
    return v;
  } catch {
    return null;
  }
}

/** One of the four tab screens (query ignored). */
export const isTab = (path: string) => TABS.includes(path.split(/[?#]/)[0]);

/** Go to a landing screen. Anything that isn't a tab opens over Home, so closing it lands there. */
export function goToLanding(path: string) {
  if (isTab(path)) {
    router.replace(path as Href);
    return;
  }
  router.replace('/home');
  router.push(path as Href);
}
