// One place to get live prices. Pyth when PYTH_API_KEY is set; otherwise
// Jupiter's free price feed for every asset that trades on Solana. Assets with
// neither keep their last known (static) price and are marked as such.
import { STATIC_INVESTABLE, type Asset } from '../shared.js';
import { getPythPrices, type LivePrice } from './pyth.js';

export type { LivePrice } from './pyth.js';

const TTL_MS = 30_000;
let cache: { at: number; prices: Map<string, LivePrice> } | null = null;

async function getJupiterPrices(assets: Asset[]): Promise<Map<string, LivePrice>> {
  const withMint = assets.filter((a) => a.source?.mint);
  const ids = [...new Set(withMint.map((a) => a.source!.mint!))].join(',');
  const res = await fetch(`https://lite-api.jup.ag/price/v3?ids=${ids}`);
  if (!res.ok) throw new Error(`Jupiter price ${res.status}`);
  // xStocks also carry the issuer's own share price (stockData). Thin pools can trade far off it, so prefer it.
  const body = (await res.json()) as Record<string, { usdPrice: number; priceChange24h?: number | null; stockData?: { price?: number } } | null>;
  const now = Math.floor(Date.now() / 1000);
  const out = new Map<string, LivePrice>();
  for (const a of assets) {
    if (a.source?.fixedPrice !== undefined) {
      out.set(a.id, { assetId: a.id, price: a.source.fixedPrice, change24h: 0, publishTime: now, stale: false, source: 'fixed' });
      continue;
    }
    const p = a.source?.mint ? body[a.source.mint] : null;
    const price = p?.stockData?.price && p.stockData.price > 0 ? p.stockData.price : p?.usdPrice;
    if (price) out.set(a.id, { assetId: a.id, price, change24h: p?.priceChange24h ?? null, publishTime: now, stale: false, source: 'jupiter' });
  }
  return out;
}

const extraCache = new Map<string, { at: number; price: LivePrice }>();

/** Live prices for assets outside the static table (e.g. xStocks), 30s cache, 50 per Jupiter call. */
export async function getExtraPrices(assets: Asset[]): Promise<Map<string, LivePrice>> {
  const out = new Map<string, LivePrice>();
  const need = assets.filter((a) => {
    const hit = extraCache.get(a.id);
    if (hit && Date.now() - hit.at < TTL_MS) {
      out.set(a.id, hit.price);
      return false;
    }
    return Boolean(a.source?.mint);
  });
  for (let i = 0; i < need.length; i += 50) {
    try {
      const got = await getJupiterPrices(need.slice(i, i + 50));
      for (const [id, p] of got) {
        out.set(id, p);
        extraCache.set(id, { at: Date.now(), price: p });
      }
    } catch (e) {
      console.warn('extra prices', (e as Error).message);
    }
  }
  return out;
}

/** Static prices plus the given extras, in one map. */
export async function getAllLivePrices(extra: Asset[]): Promise<Map<string, LivePrice>> {
  const [base, more] = await Promise.all([getLivePrices(), getExtraPrices(extra)]);
  return new Map([...base, ...more]);
}

export async function getLivePrices(assets: Asset[] = STATIC_INVESTABLE): Promise<Map<string, LivePrice>> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.prices;
  let prices: Map<string, LivePrice>;
  if (process.env.PYTH_API_KEY) {
    try {
      prices = await getPythPrices(assets);
    } catch (e) {
      console.warn('Pyth failed, falling back to Jupiter:', (e as Error).message);
      prices = await getJupiterPrices(assets);
    }
  } else {
    prices = await getJupiterPrices(assets);
  }
  cache = { at: Date.now(), prices };
  return prices;
}
