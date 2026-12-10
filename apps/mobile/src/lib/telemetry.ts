import { Platform } from 'react-native';
import { API_URL } from './api';

/**
 * Usage events and error reports, sent to our own API (apps/api/src/telemetry.ts).
 * Anonymous: an event is just a name (and a route for screens); no user id, no content.
 * Events are batched and sent every 20 seconds or when the page is hidden.
 */
type Ev = { name: string; path?: string };
let queue: Ev[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

function send(path: string, body: unknown) {
  const url = `${API_URL}${path}`;
  const data = JSON.stringify(body);
  try {
    // sendBeacon survives the page closing; fall back to fetch.
    const nav = (globalThis as { navigator?: Navigator }).navigator;
    if (Platform.OS === 'web' && nav?.sendBeacon && nav.sendBeacon(url, new Blob([data], { type: 'application/json' }))) return;
    void fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: data, keepalive: true }).catch(() => {});
  } catch {
    // Telemetry never breaks the app.
  }
}

function flush() {
  timer = null;
  if (!queue.length) return;
  const events = queue.slice(0, 40);
  queue = queue.slice(40);
  send('/t/events', { events });
  if (queue.length) timer = setTimeout(flush, 1000);
}

/** Count something that happened, e.g. track('call_built'). */
export function track(name: string, path?: string) {
  queue.push(path ? { name, path } : { name });
  if (!timer) timer = setTimeout(flush, 20_000);
}

/** Report a crash or unexpected error. */
export function reportError(err: unknown, path?: string) {
  const e = err instanceof Error ? err : new Error(typeof err === 'string' ? err : 'Unknown error');
  send('/t/error', { message: e.message, stack: e.stack, path: path ?? currentPath() });
}

const currentPath = () => (Platform.OS === 'web' ? (globalThis as { location?: Location }).location?.pathname : undefined);

let installed = false;
/** Catch errors nothing else caught, and send queued events before the page goes away. */
export function installErrorReporting() {
  if (installed) return;
  installed = true;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.addEventListener('error', (ev) => reportError(ev.error ?? ev.message));
    window.addEventListener('unhandledrejection', (ev) => reportError(ev.reason));
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
    return;
  }
  const eu = (globalThis as { ErrorUtils?: { getGlobalHandler(): (e: unknown, fatal?: boolean) => void; setGlobalHandler(h: (e: unknown, fatal?: boolean) => void): void } }).ErrorUtils;
  if (eu) {
    const prev = eu.getGlobalHandler();
    eu.setGlobalHandler((e, fatal) => {
      reportError(e);
      prev(e, fatal);
    });
  }
}
