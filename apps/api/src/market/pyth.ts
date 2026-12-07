// Live prices from Pyth's Hermes REST API. Since Aug 2026 Hermes needs an
// API key (PYTH_API_KEY, from Pyth Terminal) sent as a Bearer token.
import { STATIC_INVESTABLE, type Asset } from '../shared.js';

const HERMES = 'https://hermes.pyth.network';

export interface LivePrice {
  assetId: string;
  price: number;
  /** Percent change vs ~24h ago; null if the old price wasn't available. */
  change24h: number | null;
  /** Unix seconds of the Pyth update. */
  publishTime: number;
  /** True when the market is closed and the price is from its last session. */
  stale: boolean;
  source: 'pyth' | 'jupiter' | 'fixed';
}

interface HermesParsed {
  id: string;
  price: { price: string; expo: number; publish_time: number };
}

const toNumber = (p: HermesParsed['price']) => Number(p.price) * 10 ** p.expo;

async function fetchParsed(url: string): Promise<HermesParsed[]> {
  const res = await fetch(url, { headers: { accept: 'application/json', authorization: `Bearer ${process.env.PYTH_API_KEY}` } });
  if (!res.ok) throw new Error(`Pyth ${res.status}`);
  const body = (await res.json()) as { parsed?: HermesParsed[] };
  return body.parsed ?? [];
}

function idsQuery(ids: string[]) {
  return ids.map((id) => `ids[]=${id}`).join('&');
}

/** Latest prices for every asset with a Pyth feed. Requires PYTH_API_KEY. */
export async function getPythPrices(assets: Asset[] = STATIC_INVESTABLE): Promise<Map<string, LivePrice>> {
  const withFeed = assets.filter((a) => a.source?.pythId);
  const ids = withFeed.map((a) => a.source!.pythId!);
  const dayAgo = Math.floor(Date.now() / 1000) - 24 * 3600;

  const [latest, old] = await Promise.all([
    fetchParsed(`${HERMES}/v2/updates/price/latest?${idsQuery(ids)}&parsed=true&ignore_invalid_price_ids=true`),
    // Older prices are best-effort: a failure only costs us the 24h change.
    fetchParsed(`${HERMES}/v2/updates/price/${dayAgo}?${idsQuery(ids)}&parsed=true&ignore_invalid_price_ids=true`).catch(() => []),
  ]);

  const byFeed = new Map(latest.map((p) => [p.id.replace(/^0x/, ''), p]));
  const oldByFeed = new Map(old.map((p) => [p.id.replace(/^0x/, ''), p]));
  const now = Date.now() / 1000;
  const prices = new Map<string, LivePrice>();

  for (const a of assets) {
    if (a.source?.fixedPrice !== undefined) {
      prices.set(a.id, { assetId: a.id, price: a.source.fixedPrice, change24h: 0, publishTime: Math.floor(now), stale: false, source: 'fixed' });
      continue;
    }
    const feed = a.source?.pythId;
    const p = feed ? byFeed.get(feed) : undefined;
    if (!p) continue;
    const inv = a.source?.pythInvert;
    const price = inv ? 1 / toNumber(p.price) : toNumber(p.price);
    const o = oldByFeed.get(feed!);
    const oldPrice = o ? (inv ? 1 / toNumber(o.price) : toNumber(o.price)) : null;
    prices.set(a.id, {
      assetId: a.id,
      price,
      change24h: oldPrice ? ((price - oldPrice) / oldPrice) * 100 : null,
      publishTime: p.price.publish_time,
      // Stocks and FX stop updating outside market hours.
      stale: now - p.price.publish_time > 15 * 60,
      source: 'pyth',
    });
  }

  return prices;
}
