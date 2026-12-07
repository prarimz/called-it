// Prediction markets through Jupiter's Prediction Market API (beta): Polymarket
// markets that can be bought on Solana with USDC. For now calls hold them on
// practice money, valued on live Yes odds; buying for real uses POST /orders
// (unsigned tx signed by the user's account) and is not wired up yet.
//
// Keyless access is 0.5 requests/s, so everything here is cached. Set
// JUPITER_API_KEY for higher limits.
import type { KV } from '../limits.js';
import { registerAssets, type Asset } from '../shared.js';

const BASE = 'https://api.jup.ag/prediction/v1';
const headers = (): Record<string, string> => ({
  Accept: 'application/json',
  ...(process.env.JUPITER_API_KEY ? { 'x-api-key': process.env.JUPITER_API_KEY } : {}),
});

/** Guard rails for what a call may hold. */
const MIN_EVENT_VOLUME_USD = 25_000;
const MIN_DAYS_LEFT = 7;
const ALLOWED_CATEGORIES = new Set(['economics', 'finance', 'tech', 'politics', 'crypto', 'climate & science', 'culture']);

interface JMarket {
  marketId: string;
  eventId?: string;
  title: string;
  status: string;
  closeTime?: number;
  pricing?: { buyYesPriceUsd?: number; sellYesPriceUsd?: number };
}
interface JEvent {
  eventId: string;
  category?: string;
  subcategory?: string;
  volumeUsd?: string | number;
  metadata: { title: string; closeTime?: string };
  markets?: JMarket[];
}

const micro = (n: number | undefined) => (typeof n === 'number' ? n / 1_000_000 : NaN);

/** Fair Yes price: middle of buy and sell when both exist. */
export function yesPrice(m: JMarket): number {
  const buy = micro(m.pricing?.buyYesPriceUsd);
  const sell = micro(m.pricing?.sellYesPriceUsd);
  return Number.isFinite(buy) && Number.isFinite(sell) && sell > 0 ? (buy + sell) / 2 : buy;
}

function toAssets(e: JEvent): Asset[] {
  if (!ALLOWED_CATEGORIES.has((e.category ?? '').toLowerCase())) return [];
  if (micro(Number(e.volumeUsd ?? 0)) < MIN_EVENT_VOLUME_USD) return [];
  const event = e.metadata.title.replace(/\?$/, '');
  const markets = e.markets ?? [];
  const out: Asset[] = [];
  for (const m of markets) {
    if (m.status !== 'open' || !m.closeTime) continue;
    if ((m.closeTime * 1000 - Date.now()) / 86_400_000 < MIN_DAYS_LEFT) continue;
    const yes = yesPrice(m);
    // Near-certain markets pay almost nothing; skip them.
    if (!(yes > 0.03 && yes < 0.97)) continue;
    // "Fed rate cut by..." + "July 2027 Meeting" reads as one sentence; others get a colon.
    const name = markets.length === 1 || /^yes$/i.test(m.title) ? event : /\.\.\.$|…$/.test(event) ? `${event.replace(/(\.\.\.|…)$/, '').trim()} ${m.title}` : `${event}: ${m.title}`;
    out.push({
      id: `jp-${m.marketId}`,
      symbol: 'YES',
      name,
      class: 'Prediction',
      price: yes,
      change24h: 0,
      tags: [...new Set([...name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2), (e.category ?? '').toLowerCase()])],
      source: { jupPrediction: { marketId: m.marketId, eventId: e.eventId, closeTime: new Date(m.closeTime * 1000).toISOString() } },
    });
  }
  return out;
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { headers: headers() });
  if (!res.ok) throw new Error(`jup prediction ${res.status} ${path}`);
  return (await res.json()) as T;
}

const searchMemo = new Map<string, { at: number; list: Asset[] }>();

/** Open markets matching a query, as assets a call can hold. Cached 5 minutes. */
export async function searchJupPredictions(query: string, limit = 8): Promise<Asset[]> {
  const key = query.trim().toLowerCase();
  const hit = searchMemo.get(key);
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit.list;
  const d = await getJson<{ data: JEvent[] }>(`/events/search?query=${encodeURIComponent(query)}&limit=10&includeMarkets=true`);
  const list = d.data.flatMap(toAssets).slice(0, limit);
  registerAssets(list);
  searchMemo.set(key, { at: Date.now(), list });
  return list;
}

const TRENDING_KEY = 'jp:trending:v3';

/** Trending open markets for browsing. KV-cached 10 minutes. Never throws. */
export async function trendingPredictions(store: KV): Promise<Asset[]> {
  try {
    const cached = await store.get(TRENDING_KEY);
    if (cached) {
      const list = JSON.parse(cached) as Asset[];
      registerAssets(list);
      return list;
    }
    const d = await getJson<{ data: JEvent[] }>(`/events?category=all&filter=trending&includeMarkets=true&sortBy=volume&sortDirection=desc&start=0&end=60`);
    // For browsing, at most two outcomes per event: the most uncertain ones.
    const list = d.data
      .flatMap((e) => toAssets(e).sort((x, y) => Math.abs(x.price - 0.5) - Math.abs(y.price - 0.5)).slice(0, 2))
      .slice(0, 60);
    if (list.length) await store.put(TRENDING_KEY, JSON.stringify(list), { expirationTtl: 600 });
    registerAssets(list);
    return list;
  } catch (e) {
    console.error('trending predictions', e);
    return [];
  }
}

const priceMemo = new Map<string, { at: number; price: number; settled?: 'yes' | 'no' }>();

/**
 * Live Yes price for held prediction ids ("jp-POLY-123"). Settled markets pay
 * $1 or $0. 60s cache per market; requests go one after another to respect the
 * keyless rate limit. Missing ones are simply left out.
 */
export async function predictionPrices(ids: string[]): Promise<Map<string, { price: number; settled?: 'yes' | 'no' }>> {
  const out = new Map<string, { price: number; settled?: 'yes' | 'no' }>();
  for (const id of [...new Set(ids)].slice(0, 10)) {
    if (!id.startsWith('jp-')) continue;
    const hit = priceMemo.get(id);
    if (hit && Date.now() - hit.at < 60_000) {
      out.set(id, hit);
      continue;
    }
    try {
      const m = await getJson<JMarket & { result?: 'yes' | 'no' | null }>(`/markets/${encodeURIComponent(id.slice(3))}`);
      const settled = m.result === 'yes' || m.result === 'no' ? m.result : undefined;
      const price = settled ? (settled === 'yes' ? 1 : 0) : yesPrice(m);
      if (Number.isFinite(price)) {
        const v = { at: Date.now(), price, settled };
        priceMemo.set(id, v);
        out.set(id, v);
      }
    } catch (e) {
      console.warn('prediction price', id, (e as Error).message);
    }
  }
  return out;
}
