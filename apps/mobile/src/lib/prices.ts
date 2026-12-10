import { holdingCost, type Take } from '@called-it/shared';
import { API_URL } from './api';

/**
 * Live prices from the API (Jupiter / Pyth), cached for 15 seconds, and the
 * maths for valuing a take on them. A take made with `entry` prices is worth
 * investedUsd × Σ weight × (price now / price then); cash ('usd') stays flat.
 */
export const BENCHMARK = 'spy';

let cache: { at: number; key: string; prices: Record<string, number> } | null = null;

/** Live odds for prediction markets ("jp-...") the caller holds. */
export const heldPredictionIds = (takes: Take[]) => [...new Set(takes.flatMap((t) => t.portfolio.holdings.map((h) => h.assetId)).filter((id) => id.startsWith('jp-')))].sort();

export async function fetchPrices(predictionIds: string[] = []): Promise<Record<string, number> | null> {
  const ids = predictionIds.slice(0, 10).join(',');
  if (cache && cache.key === ids && Date.now() - cache.at < 15_000) return cache.prices;
  try {
    const res = await fetch(`${API_URL}/prices${ids ? `?ids=${encodeURIComponent(ids)}` : ''}`);
    if (!res.ok) return cache?.prices ?? null;
    const data = (await res.json()) as { prices?: Record<string, { price: number; stale?: boolean }> };
    const prices: Record<string, number> = {};
    for (const [id, p] of Object.entries(data.prices ?? {})) if (p && Number.isFinite(p.price) && p.price > 0) prices[id] = p.price;
    cache = { at: Date.now(), key: ids, prices };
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
  // After the agent rebalances, value is measured from its baseline (same as the server).
  const entry = t.baseline?.prices ?? t.entry?.prices;
  const startUsd = t.baseline?.valueUsd ?? t.investedUsd;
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
  // After money has moved between holdings, the call is worth what its holdings are worth.
  // After the agent rebalances, value is measured from its baseline (same as the server).
  const based = !t.baseline && t.side !== 'short' && t.portfolio.holdings.some((h) => h.basis !== undefined);
  const move = based
    ? t.portfolio.holdings.reduce((s, h) => s + holdingCost(h, t.investedUsd) * (h.assetId !== 'usd' && entry[h.assetId] && now[h.assetId] ? now[h.assetId] / entry[h.assetId] : 1), 0) / t.investedUsd
    : (startUsd / t.investedUsd) * (factor / weights);
  // A doubt gains what the call loses, and can't go below zero.
  const valueUsd = t.side === 'short' ? Math.max(0, t.investedUsd * (2 - move)) : t.investedUsd * move;
  const spy0 = t.entry?.prices[BENCHMARK] ?? entry[BENCHMARK];
  const spy1 = now[BENCHMARK];
  const marketPct = spy0 && spy1 ? ((spy1 - spy0) / spy0) * 100 : t.marketPct;
  const last = t.history[t.history.length - 1];
  const history = Math.abs(last - valueUsd) > 0.005 ? [...t.history, valueUsd].slice(-400) : t.history;
  return { ...t, valueUsd, marketPct, history };
}
