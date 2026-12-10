import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { assetById, describeEvent, type Take, type TakeEvent } from '@called-it/shared';
import { wantsNotify } from './prefs';
import { isSignedInSync, loadAgentEvents, loadAgentStatus, type AgentStatus } from './sync';

/** describeEvent in the app's words: backing a call is "back", not "copy". The shared text also feeds the API, so it stays as is. */
export function eventText(e: TakeEvent, name: (assetId: string) => string, take?: Take): string {
  if (e.type === 'take.created' && take?.side === 'short') return 'You doubted this call';
  if (e.type === 'take.created' && e.copiedFromId) return 'You backed this call';
  if (e.type === 'take.invested' && e.id.includes(':dd:')) return `You doubled down: +$${e.amountUsd.toLocaleString('en-US')}`;
  if (e.type === 'take.copied') return `@${e.byUserHandle} backed your call`;
  if (e.type === 'rebalance.approval_requested') return `Waiting for your OK: move ${e.movePct.toFixed(0)}%`;
  return describeEvent(e, name);
}

/**
 * The agent's events for the signed-in user, shared by Activity, the tab bar and the
 * sidebar. Polls the API every minute while the app is open, counts what you haven't
 * seen, and (web, with your permission) shows a browser notification for new ones.
 * Demo/offline: `real` is false and Activity falls back to its sample timeline.
 */
interface AlertState {
  real: boolean;
  events: TakeEvent[];
  pending: ReadonlySet<string>;
  seenAt: string | null;
  /** The agent's last/next check and log per call. */
  status: Record<string, AgentStatus>;
}

const SEEN_KEY = 'foresia.alertsSeenAt';
const POLL_MS = 60_000;

const storage = {
  get: (k: string) => {
    try {
      return Platform.OS === 'web' ? globalThis.localStorage?.getItem(k) ?? null : null;
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      if (Platform.OS === 'web') globalThis.localStorage?.setItem(k, v);
    } catch {
      // ignore
    }
  },
};

let state: AlertState = { real: false, events: [], pending: new Set(), seenAt: storage.get(SEEN_KEY), status: {} };
let loadedOnce = false;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

const emit = (next: Partial<AlertState>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};

export async function refreshAlerts(): Promise<void> {
  if (!isSignedInSync()) {
    if (state.real) emit({ real: false, events: [], pending: new Set(), status: {} });
    return;
  }
  const [r, st] = await Promise.all([loadAgentEvents(), loadAgentStatus()]);
  if (!r) return;
  // Notify only for events that arrived while the app was open, not the backlog.
  if (loadedOnce) {
    const known = new Set(state.events.map((e) => e.id));
    for (const e of r.events) if (!known.has(e.id) && wantsNotify(e.type)) showNotification(e);
  }
  loadedOnce = true;
  emit({ real: true, events: r.events, pending: new Set(r.pending), status: st ? Object.fromEntries(st.map((x) => [x.takeId, x])) : state.status });
}

/** Activity was opened at `at` (now by default): what came before it is read. */
export function markAlertsSeen(at = new Date().toISOString()) {
  storage.set(SEEN_KEY, at);
  emit({ seenAt: at });
}

function subscribe(l: () => void) {
  listeners.add(l);
  if (!timer) {
    void refreshAlerts();
    timer = setInterval(() => void refreshAlerts(), POLL_MS);
  }
  return () => {
    listeners.delete(l);
    if (!listeners.size && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

export function useAlerts() {
  const s = useSyncExternalStore(subscribe, () => state, () => state);
  const unread = s.real ? s.events.filter((e) => wantsNotify(e.type) && (!s.seenAt || e.at > s.seenAt)).length : 0;
  return { ...s, unread };
}

// Browser notifications (web only). The user turns them on from Activity.
type Perm = 'default' | 'granted' | 'denied' | 'unsupported';
const NotificationApi = (): { permission: string; requestPermission(): Promise<string>; new (title: string, opts?: { body?: string; tag?: string }): unknown } | undefined =>
  Platform.OS === 'web' ? (globalThis as unknown as { Notification?: never }).Notification : undefined;

export function notificationPermission(): Perm {
  const N = NotificationApi();
  return N ? (N.permission as Perm) : 'unsupported';
}

export async function askForNotifications(): Promise<Perm> {
  const N = NotificationApi();
  if (!N) return 'unsupported';
  try {
    return (await N.requestPermission()) as Perm;
  } catch {
    return notificationPermission();
  }
}

function showNotification(e: TakeEvent) {
  const N = NotificationApi();
  if (!N || N.permission !== 'granted') return;
  try {
    new N('Foresia', { body: eventText(e, (id) => assetById(id)?.name ?? id), tag: e.id });
  } catch {
    // Some browsers only allow notifications from a service worker; skip quietly.
  }
}
