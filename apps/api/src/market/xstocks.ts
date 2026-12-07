// Every liquid xStock (tokenized US stock or ETF on Solana) from Jupiter's
// verified token list. Jupiter lists ~1,500 xStocks, but most barely trade, so
// only ones with real holders and a live price make it in. Refreshed daily and
// cached in KV; the curated table in packages/shared keeps its own entries.
import type { KV } from '../limits.js';
import { ASSETS, registerAssets, type Asset } from '../shared.js';

const VERIFIED = 'https://lite-api.jup.ag/tokens/v2/tag?query=verified';
const KEY = 'xstocks:v2';
/** Leveraged, inverse and volatility funds: not for belief baskets. */
const EXCLUDE = /\b([0-9](\.[0-9])?x|ultra(pro)?|inverse|bear|bull|short|leveraged|volatility|vix)\b/i;
const TTL_SECONDS = 24 * 3600;
const MIN_HOLDERS = 50;

interface JupToken {
  id: string;
  name: string;
  symbol: string;
  decimals: number;
  icon?: string;
  tags?: string[];
  holderCount?: number;
  usdPrice?: number;
  stats24h?: { priceChange?: number };
}

const STOP = new Set(['inc', 'corp', 'corporation', 'co', 'ltd', 'plc', 'the', 'group', 'holdings', 'company', 'class', 'and', 'xstock', 'sa', 'ag', 'nv', 'se']);

/** "NVDAx" -> "nvda", "ADM.GBx" -> "adm-gb". */
const baseId = (symbol: string) => symbol.replace(/x$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');

function toAsset(t: JupToken): Asset {
  const name = t.name.replace(/\s*xStock\s*$/i, '').trim();
  const ticker = t.symbol.replace(/x$/, '');
  const words = name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !STOP.has(w));
  const etf = /\betf\b|\btrust\b|\bindex\b|\bfund\b/i.test(name);
  return {
    id: baseId(t.symbol),
    symbol: ticker,
    name,
    class: 'Stock',
    price: t.usdPrice ?? 0,
    change24h: t.stats24h?.priceChange ?? 0,
    tags: [...new Set([ticker.toLowerCase(), ...words, ...(etf ? ['etf', 'fund'] : ['stock'])])],
    logo: t.icon,
    source: { mint: t.id, decimals: t.decimals },
  };
}

let memo: { at: number; list: Asset[] } | null = null;

/** Liquid xStocks not already in the curated table. Never throws; [] on failure. */
export async function getXStocks(store: KV): Promise<Asset[]> {
  if (memo && Date.now() - memo.at < 10 * 60_000) return memo.list;
  let list: Asset[] | null = null;
  try {
    const cached = await store.get(KEY);
    if (cached) list = JSON.parse(cached) as Asset[];
  } catch {
    // fall through to a fresh fetch
  }
  if (!list) {
    try {
      const res = await fetch(VERIFIED, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`tokens ${res.status}`);
      const tokens = (await res.json()) as JupToken[];
      const curatedMints = new Set(ASSETS.map((a) => a.source?.mint).filter(Boolean));
      const curatedIds = new Set(ASSETS.map((a) => a.id));
      const seen = new Set<string>();
      list = tokens
        .filter((t) => (t.tags ?? []).includes('xstocks') || t.id.startsWith('Xs'))
        .filter((t) => (t.holderCount ?? 0) >= MIN_HOLDERS && (t.usdPrice ?? 0) > 0)
        .filter((t) => !curatedMints.has(t.id) && !EXCLUDE.test(t.name))
        .sort((a, b) => (b.holderCount ?? 0) - (a.holderCount ?? 0))
        .map(toAsset)
        .filter((a) => {
          if (curatedIds.has(a.id) || seen.has(a.id)) return false;
          seen.add(a.id);
          return true;
        });
      if (list.length) await store.put(KEY, JSON.stringify(list), { expirationTtl: TTL_SECONDS });
    } catch (e) {
      console.error('xstocks', e);
      list = memo?.list ?? [];
    }
  }
  registerAssets(list);
  memo = { at: Date.now(), list };
  return list;
}
