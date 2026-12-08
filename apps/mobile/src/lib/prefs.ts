import { useSyncExternalStore } from 'react';
import type { Horizon, Risk, TakeEventType } from '@called-it/shared';
import { NOTIFY_EVENTS } from '@called-it/shared';

/**
 * Preferences kept on this device until the API stores them (listed under "Waiting on
 * you" on the status page): which alerts to get, and the defaults for a new call.
 */
export type NotifyGroup = 'asks' | 'moves' | 'guards' | 'news' | 'settled' | 'backers';
export const NOTIFY_GROUPS: { key: NotifyGroup; label: string; hint: string; types: TakeEventType[] }[] = [
  { key: 'asks', label: 'The agent needs you', hint: 'A change over your limit waits for your yes', types: ['rebalance.approval_requested'] },
  { key: 'moves', label: 'The agent moves money', hint: 'Trades inside a call, or a pause', types: ['rebalance.executed', 'rebalance.failed', 'autopilot.paused'] },
  { key: 'guards', label: 'A guardrail kicks in', hint: 'Stop-loss, take-profit, gain lock', types: ['guard.hard_stop', 'guard.gain_lock', 'guard.take_profit', 'guard.stop_loss'] },
  { key: 'news', label: 'News goes against a call', hint: 'From the agent’s daily read', types: ['take.challenged'] },
  { key: 'settled', label: 'A call settles', hint: 'Called it or missed', types: ['take.resolved'] },
  { key: 'backers', label: 'Someone backs your call', hint: 'New backers on calls you made', types: ['take.copied'] },
];

export interface Prefs {
  notify: Record<NotifyGroup, boolean>;
  horizon: Horizon;
  risk: Risk;
}

const KEY = 'foresia.prefs';
const DEFAULTS: Prefs = {
  notify: { asks: true, moves: true, guards: true, news: true, settled: true, backers: true },
  horizon: '1yr',
  risk: 'Balanced',
};

function load(): Prefs {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    const v = raw ? (JSON.parse(raw) as Partial<Prefs>) : {};
    return {
      notify: { ...DEFAULTS.notify, ...(v.notify ?? {}) },
      horizon: (['3mo', '6mo', '1yr', '2yr'] as const).includes(v.horizon as Horizon) ? (v.horizon as Horizon) : DEFAULTS.horizon,
      risk: (['Steady', 'Balanced', 'Bold'] as const).includes(v.risk as Risk) ? (v.risk as Risk) : DEFAULTS.risk,
    };
  } catch {
    return DEFAULTS;
  }
}

let prefs = load();
const subs = new Set<() => void>();

export function getPrefs(): Prefs {
  return prefs;
}

export function setPrefs(patch: Partial<Prefs>) {
  prefs = { ...prefs, ...patch, notify: { ...prefs.notify, ...(patch.notify ?? {}) } };
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // Kept for this session only.
  }
  subs.forEach((f) => f());
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => prefs,
    () => prefs,
  );
}

/** Should this event type alert you (a browser notification and the unread count)? */
export function wantsNotify(type: TakeEventType): boolean {
  if (!NOTIFY_EVENTS.has(type)) return false;
  const g = NOTIFY_GROUPS.find((x) => x.types.includes(type));
  return g ? prefs.notify[g.key] : true;
}
