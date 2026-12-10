import { useMemo } from 'react';
import type { TakeEvent } from '@called-it/shared';
import { useStore } from '@/state/store';
import { useAlerts } from './alerts';
import { mockActivity } from './mockActivity';

/**
 * Everything that happened on your calls, newest first: the agent's events (from the API
 * when signed in, a sample timeline in demo builds), when each call was made and funded,
 * and what you did on this device that the server doesn't log yet (double downs).
 * Activity and each call's History read from here.
 */
export function useCallEvents(): TakeEvent[] {
  const { takes, localEvents } = useStore();
  const alerts = useAlerts();
  return useMemo(() => {
    let base: TakeEvent[];
    if (!alerts.real) base = mockActivity(takes);
    else {
      const own = alerts.events.filter((e) => takes.some((t) => t.id === e.takeId));
      const made = takes.flatMap((t): TakeEvent[] => [
        { id: `${t.id}-c`, takeId: t.id, at: t.createdAt, type: 'take.created', text: t.text, copiedFromId: t.copiedFromId },
        { id: `${t.id}-i`, takeId: t.id, at: t.entry?.at ?? t.createdAt, type: 'take.invested', amountUsd: t.investedUsd, holdings: t.portfolio.holdings },
      ]);
      base = [...own, ...made];
    }
    const ids = new Set(takes.map((t) => t.id));
    const local = localEvents.filter((e) => ids.has(e.takeId));
    // The first "Put in" is what went in at the start, not including later double downs.
    const extra = (id: string) => local.reduce((s, e) => s + (e.takeId === id && e.type === 'take.invested' ? e.amountUsd : 0), 0);
    base = base.map((e) => (e.type === 'take.invested' && extra(e.takeId) ? { ...e, amountUsd: e.amountUsd - extra(e.takeId) } : e));
    return [...local, ...base].sort((a, b) => b.at.localeCompare(a.at));
  }, [alerts.real, alerts.events, takes, localEvents]);
}
