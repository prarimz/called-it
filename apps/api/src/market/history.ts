// Daily closing prices from Jupiter's chart API (same source unwind uses for
// candles). xStocks go back to their June 2025 launch; crypto further. Cached
// per asset in KV for 6 hours, since a daily series barely moves.
import type { KV } from '../limits.js';
import { assetById } from '../shared.js';

const JUP_CHARTS = 'https://datapi.jup.ag/v2/charts';
const DAY = 86_400_000;
const TTL_SECONDS = 6 * 3600;

/** [dayStartMs, close] pairs, oldest first. */
export type Series = [number, number][];

async function fetchDaily(mint: string): Promise<Series> {
  const to = Math.floor(Date.now() / 1000) * 1000;
  const res = await fetch(`${JUP_CHARTS}/${mint}?interval=1_DAY&to=${to}&candles=800&type=price`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`charts ${res.status}`);
  const d = (await res.json()) as { candles?: { time: number | string; close: number | string }[] };
  const out: Series = [];
  for (const c of d.candles ?? []) {
    const t = Number(c.time);
    const close = Number(c.close);
    if (!Number.isFinite(t) || !(close > 0)) continue;
    const ms = t > 1e12 ? t : t * 1000;
    out.push([Math.floor(ms / DAY) * DAY, close]);
  }
  return clean(out.sort((a, b) => a[0] - b[0]));
}

/**
 * Thin trading on tokenized stocks prints junk: TSM's first week on Jupiter
 * swings from $75 to $30,000, and later it flips between ~$400 and ~$800 for
 * days at a time. Drop the first 10 days after listing, then walk back from
 * today's close (the trusted one) and treat any one-day jump over 35% as a bad
 * print, carrying the last good price instead. Real stocks and the big coins
 * almost never move that much in a day.
 */
const MAX_DAY_MOVE = 0.35;
function clean(s: Series): Series {
  const trimmed = s.length > 60 ? s.slice(10) : s;
  const out: Series = new Array(trimmed.length);
  let ref = trimmed[trimmed.length - 1]?.[1];
  for (let i = trimmed.length - 1; i >= 0; i--) {
    const [t, close] = trimmed[i];
    if (Math.abs(close / ref - 1) <= MAX_DAY_MOVE) ref = close;
    out[i] = [t, ref];
  }
  return out;
}

/**
 * Daily series for an asset id, or null when it has no history (no mint, or
 * price-only). Cash ("usd") is flat at 1 and handled by the caller.
 */
export async function dailyHistory(id: string, store: KV): Promise<Series | null> {
  const mint = assetById(id)?.source?.mint;
  if (!mint || id === 'usd') return null;
  const key = `hist3:${id}`;
  const cached = await store.get(key);
  if (cached) return JSON.parse(cached) as Series;
  const series = await fetchDaily(mint);
  if (series.length) await store.put(key, JSON.stringify(series), { expirationTtl: TTL_SECONDS });
  return series;
}
