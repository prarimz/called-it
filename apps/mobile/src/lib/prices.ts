import type { Take } from '@called-it/shared';
import { API_URL } from './api';

/**
 * Live prices from the API (Jupiter / Pyth), cached for 15 seconds, and the
 * maths for valuing a take on them. A take made with `entry` prices is worth
 * investedUsd × Σ weight × (price now / price then); cash ('usd') stays flat.
 */
export const BENCHMARK = 'spy';

let cache: { at: number; prices: Record<string, number> } | null = null;

export async function fetchPrices(): Promise<Record<string, number> | null> {
  if (cache && Date.now() - cache.at < 15_000) return cache.prices;
  try {
    const res = await fetch(`${API_URL}/prices`);
    if (!res.ok) return cache?.prices ?? null;
    const data = (await res.json()) as { prices?: Record<string, { price: number; stale?: boolean }> };
    const prices: Record<string, number> = {};
    for (const [id, p] of Object.entries(data.prices ?? {})) if (p && Number.isFinite(p.price) && p.price > 0) prices[id] = p.price;
    cache = { at: Date.now(), prices };
    return prices;
  } catch {
    return cache?.prices ?? null;
  }
}

/** The prices a take needs: its holdings plus the market benchmark. */
export function pickPrices(all: Record<string, number>, t: Take): Record<string, number> {
  const out: Record<string, number> = {};
  for (const h of t.portfolio.holdings) if (all[h.assetId]) out[h.assetId] = all[h.assetId];
  if (all[BENCHMARK]) out[BENCHMARK] = all[BENCHMARK];
  return out;
}

/** Re-value a take on live prices. Null when it has no entry prices to compare against. */
export function valueOnPrices(t: Take, now: Record<string, number>): Take | null {
  const entry = t.entry?.prices;
  if (!entry || t.status !== 'live') return null;
  let factor = 0;
  let weights = 0;
  for (const h of t.portfolio.holdings) {
    const w = h.weight / 100;
    weights += w;
    const p0 = entry[h.assetId];
    const p1 = now[h.assetId];
    factor += h.assetId === 'usd' || !p0 || !p1 ? w : w * (p1 / p0);
  }
  if (weights <= 0) return null;
  const valueUsd = t.investedUsd * (factor / weights);
  const spy0 = entry[BENCHMARK];
  const spy1 = now[BENCHMARK];
  const marketPct = spy0 && spy1 ? ((spy1 - spy0) / spy0) * 100 : t.marketPct;
  const last = t.history[t.history.length - 1];
  const history = Math.abs(last - valueUsd) > 0.005 ? [...t.history, valueUsd].slice(-400) : t.history;
  return { ...t, valueUsd, marketPct, history };
}
