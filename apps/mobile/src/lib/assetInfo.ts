import { assetById, type Asset } from '@called-it/shared';

/**
 * What an asset page shows beyond the price: a short "about", a price history and news.
 * Price history and news are generated sample data until the API serves real ones;
 * the about lines are written by hand for the curated assets.
 */

/** Funds that hold many companies (an index, a trust) rather than one. */
export const isEtf = (a: Asset) => a.tags.includes('etf') || /\b(etf|trust|fund|index)\b/i.test(a.name) || a.id === 'spy';

/** The kind of thing a holding is, in plain words: "Stock", "ETF", "Crypto", "Gold"… */
export const assetKind = (a: Asset): string => (a.class === 'Stock' && isEtf(a) ? 'ETF' : a.class);

const ABOUT: Record<string, string> = {
  nvda: 'Makes the chips most AI models are trained on. Its data-center sales drive the business.',
  msft: 'Windows, Office and Azure, the cloud many AI companies run on. A big OpenAI partner.',
  googl: 'Google’s parent: search ads, YouTube, Google Cloud and the Gemini AI models.',
  tsm: 'Taiwan Semiconductor builds the chips that Nvidia, Apple and AMD design.',
  tsla: 'Electric cars and batteries, with big bets on self-driving and robotaxis.',
  aapl: 'iPhone, Mac and services like the App Store and iCloud.',
  ccj: 'One of the world’s largest uranium miners. Moves with demand for nuclear power.',
  vst: 'A US power company with a large nuclear fleet, selling electricity to data centers.',
  lly: 'Eli Lilly makes Zepbound and Mounjaro, leading weight-loss and diabetes drugs.',
  nvo: 'Novo Nordisk makes Ozempic and Wegovy, the drugs that started the weight-loss boom.',
  spy: 'Tracks the S&P 500: the 500 largest US companies in one holding.',
  coin: 'Coinbase, the largest US crypto exchange. Tends to move with crypto prices.',
  btc: 'The first and largest cryptocurrency, often called digital gold.',
  eth: 'Runs the Ethereum network, where most stablecoins and crypto apps live.',
  sol: 'Runs Solana, a fast, low-cost network for payments and trading.',
  gold: 'A classic safe haven. Tends to rise when rates fall or markets get nervous.',
  silver: 'Part precious metal, part industrial: used in solar panels and electronics.',
  oil: 'Crude oil. Moves with global demand, OPEC decisions and conflict.',
  copper: 'The metal of wiring and power grids. A bellwether for building and electrification.',
  eur: 'The euro against the US dollar.',
  jpy: 'The Japanese yen against the US dollar. Often rises when markets are scared.',
  usd: 'US dollars held as cash in a call.',
};

export function aboutAsset(a: Asset): string {
  if (ABOUT[a.id]) return ABOUT[a.id];
  if (a.class === 'Prediction') return 'A prediction market. The price is the chance it happens; a Yes pays $1 if it does.';
  if (a.class === 'Crypto') return `${a.name} (${a.symbol}), a cryptocurrency.`;
  return `${a.name} (${a.symbol}).`;
}

/**
 * A seeded random walk that ends at today's price, so charts look the same on every visit.
 * With `endPct` the walk starts exactly that far below today (1D: the day's own change),
 * so the line, the % under the price and the day's range all agree.
 */
export function priceHistory(a: Asset, points: number, volPct: number, salt = '', endPct?: number): number[] {
  let seed = 0;
  for (const ch of a.id + salt) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const drift = (a.change24h ?? 0) / 100 / Math.max(1, points / 4);
  const steps = Array.from({ length: points - 1 }, () => drift + (rand() - 0.5) * (volPct / 100));
  const out = [a.price];
  for (let i = steps.length - 1; i >= 0; i--) out.unshift(out[0] / (1 + steps[i]));
  if (endPct === undefined) return out;
  // Tilt the walk so it opens at price / (1 + endPct), keeping today's price as the last point.
  const open = a.price / (1 + endPct / 100);
  const k = open / out[0];
  return out.map((v, i) => v * (k + ((1 - k) * i) / (out.length - 1)));
}

const DAY = 86_400_000;
const YEARS5 = 1826;
/** Daily moves for the sample series, in %: how much each kind of asset swings in a day. */
const DAILY_VOL: Record<string, number> = { Crypto: 3.4, Commodity: 1.3, Currency: 0.4, Stock: 1.9 };

/** Prices demo calls bought at, by asset and days ago: the sample series passes through each. */
const anchors = new Map<string, Map<number, number>>();
const daily = new Map<string, number[]>();

/** A sample call bought `assetId` at `price` on `at`: its chart must agree (demo only). */
export function anchorPrice(assetId: string, at: string, price: number) {
  const ago = Math.round((Date.now() - Date.parse(at)) / DAY);
  if (ago < 2 || ago >= YEARS5) return;
  const m = anchors.get(assetId) ?? new Map<number, number>();
  // One price a day: the first call to buy it that day sets it.
  if (!m.has(ago)) m.set(ago, price);
  anchors.set(assetId, m);
  daily.delete(assetId);
}

/**
 * One sample close a day for five years (oldest first), ending at today's price. It opens
 * today at yesterday's close (today's change) and passes through every price a sample call
 * bought at, so a holding's return since called matches the asset's own chart.
 */
export function dailyPrices(a: Asset): number[] {
  const hit = daily.get(a.id);
  if (hit) return hit;
  let seed = 0;
  for (const ch of `${a.id}:daily`) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const vol = (DAILY_VOL[a.class] ?? 1.9) / 100;
  const out = new Array<number>(YEARS5);
  out[YEARS5 - 1] = a.price;
  for (let i = YEARS5 - 2; i >= 0; i--) out[i] = out[i + 1] / (1 + 0.0003 + (rand() - 0.5) * 2 * vol);
  // Bend the walk through the known points, smoothly (log-linear between them).
  const at = (ago: number) => out[YEARS5 - 1 - ago];
  const pts: [number, number][] = [[0, 0]];
  if (a.change24h) pts.push([1, Math.log(a.price / (1 + a.change24h / 100) / at(1))]);
  for (const [ago, p] of anchors.get(a.id) ?? []) pts.push([ago, Math.log(p / at(ago))]);
  pts.sort((x, y) => x[0] - y[0]);
  const fixed = out.map((v, i) => {
    const ago = YEARS5 - 1 - i;
    const j = pts.findIndex(([d]) => d >= ago);
    if (j === -1) return v * Math.exp(pts[pts.length - 1][1]);
    if (pts[j][0] === ago || j === 0) return v * Math.exp(pts[j][1]);
    const [d0, f0] = pts[j - 1];
    const [d1, f1] = pts[j];
    return v * Math.exp(f0 + ((f1 - f0) * (ago - d0)) / (d1 - d0));
  });
  daily.set(a.id, fixed);
  return fixed;
}

/** The sample chart for a range: today's intraday walk, or the daily closes over its days. */
export function rangePrices(a: Asset, key: RangeKey): number[] {
  const r = RANGES.find((x) => x.key === key)!;
  if (r.days === null) return priceHistory(a, r.points, r.vol, r.key, a.change24h);
  const d = dailyPrices(a).slice(-(r.days + 1));
  const n = Math.min(r.points, d.length);
  return Array.from({ length: n }, (_, i) => d[Math.round((i * (d.length - 1)) / (n - 1))]);
}

/** Chart ranges on the asset page: sample points and noise, days of real history, and the words under the price. */
export const RANGES = [
  { key: '1D', points: 48, vol: 0.5, days: null, label: 'Today' },
  { key: '1W', points: 56, vol: 1.2, days: 7, label: 'Past week' },
  { key: '1M', points: 60, vol: 2.2, days: 30, label: 'Past month' },
  { key: '3M', points: 90, vol: 3.2, days: 90, label: 'Past 3 months' },
  { key: '1Y', points: 120, vol: 6, days: 365, label: 'Past year' },
  { key: 'All', points: 160, vol: 9, days: 1825, label: 'Past 5 years' },
] as const;
export type RangeKey = (typeof RANGES)[number]['key'];

/**
 * Key statistics for an asset page: sample figures sized to each asset (demo only, until
 * the API serves them). Stocks: shares out, P/E, average volume, dividend yield. ETFs:
 * assets, expense ratio. Crypto: circulating supply and 24h volume.
 */
const STOCK_STATS: Record<string, { shares: number; pe: number | null; avgVol: number; div: number | null }> = {
  nvda: { shares: 24.4e9, pe: 52.1, avgVol: 180e6, div: 0.02 },
  msft: { shares: 7.43e9, pe: 37.6, avgVol: 21e6, div: 0.65 },
  googl: { shares: 12.1e9, pe: 25.8, avgVol: 32e6, div: 0.35 },
  tsm: { shares: 5.19e9, pe: 26.4, avgVol: 14e6, div: 1.15 },
  tsla: { shares: 3.22e9, pe: 210, avgVol: 105e6, div: null },
  aapl: { shares: 14.8e9, pe: 35.2, avgVol: 52e6, div: 0.45 },
  ccj: { shares: 0.435e9, pe: 82.4, avgVol: 5.4e6, div: 0.15 },
  vst: { shares: 0.338e9, pe: 26.9, avgVol: 6.8e6, div: 0.55 },
  lly: { shares: 0.898e9, pe: 52.7, avgVol: 3.6e6, div: 0.74 },
  nvo: { shares: 4.44e9, pe: 16.8, avgVol: 9.2e6, div: 2.6 },
  coin: { shares: 0.254e9, pe: 31.5, avgVol: 9.8e6, div: null },
};
const ETF_STATS: Record<string, { aum: number; expense: number; avgVol: number; div: number }> = {
  spy: { aum: 655e9, expense: 0.09, avgVol: 70e6, div: 1.1 },
};
const CRYPTO_STATS: Record<string, { supply: number; vol24: number }> = {
  btc: { supply: 19.95e6, vol24: 38e9 },
  eth: { supply: 120.7e6, vol24: 19e9 },
  sol: { supply: 541e6, vol24: 4.1e9 },
};

/** "$34.1B", "6.2M", "19.95M". */
export function big(n: number, dollars = true): string {
  const [v, u] = n >= 1e12 ? [n / 1e12, 'T'] : n >= 1e9 ? [n / 1e9, 'B'] : n >= 1e6 ? [n / 1e6, 'M'] : n >= 1e3 ? [n / 1e3, 'K'] : [n, ''];
  return `${dollars ? '$' : ''}${v >= 100 ? v.toFixed(0) : v.toFixed(v >= 10 ? 1 : 2)}${u}`;
}

export interface KeyStat {
  label: string;
  value: string;
}

/** The asset's key statistics, without the 52-week range (the page adds that from its own history). */
export function keyStats(a: Asset): KeyStat[] {
  const st = STOCK_STATS[a.id];
  // Today's volume runs with the size of today's move.
  const today = (avg: number) => avg * (0.85 + Math.min(0.6, Math.abs(a.change24h ?? 0) / 8));
  if (st) {
    return [
      { label: 'Market cap', value: big(st.shares * a.price) },
      { label: 'P/E ratio', value: st.pe === null ? '—' : st.pe.toFixed(1) },
      { label: 'Volume today', value: big(today(st.avgVol), false) },
      { label: 'Avg volume', value: big(st.avgVol, false) },
      { label: 'Dividend yield', value: st.div === null ? 'None' : `${st.div.toFixed(2)}%` },
    ];
  }
  const etf = ETF_STATS[a.id];
  if (etf) {
    return [
      { label: 'Fund assets', value: big(etf.aum) },
      { label: 'Expense ratio', value: `${etf.expense.toFixed(2)}%` },
      { label: 'Volume today', value: big(today(etf.avgVol), false) },
      { label: 'Dividend yield', value: `${etf.div.toFixed(2)}%` },
    ];
  }
  const c = CRYPTO_STATS[a.id];
  if (c) {
    return [
      { label: 'Market cap', value: big(c.supply * a.price) },
      { label: '24h volume', value: big(c.vol24) },
      { label: 'Circulating supply', value: `${big(c.supply, false)} ${a.symbol}` },
    ];
  }
  return [];
}

export interface NewsItem {
  title: string;
  source: string;
  hoursAgo: number;
  /** Bad news for someone holding it (sample sentiment, used by sample news reads). */
  bad?: boolean;
}

const NEWS: Record<string, NewsItem[]> = {
  oil: [
    { title: 'Oil supply rises as winter demand comes in soft', source: 'Commodities desk', hoursAgo: 7, bad: true },
  ],
  copper: [
    { title: 'Grid spending plans push copper orders higher', source: 'Commodities desk', hoursAgo: 11 },
  ],
  eth: [
    { title: 'Card networks start settling in stablecoins', source: 'Crypto desk', hoursAgo: 14 },
  ],
  'pm-fed-cut': [
    { title: 'Soft inflation raises the odds of an early rate cut', source: 'Markets desk', hoursAgo: 9 },
  ],
  nvda: [
    { title: 'Nvidia’s next chip sells out a year ahead, suppliers say', source: 'Market wire', hoursAgo: 3 },
    { title: 'Big cloud companies raise AI spending plans again', source: 'Tech desk', hoursAgo: 20 },
    { title: 'Chip export rules tighten for some countries', source: 'Policy desk', hoursAgo: 52, bad: true },
  ],
  ccj: [
    { title: 'Uranium contract prices hit a new high', source: 'Commodities desk', hoursAgo: 5 },
    { title: 'Two more tech firms sign deals for nuclear power', source: 'Energy desk', hoursAgo: 30 },
  ],
  vst: [
    { title: 'Power demand from data centers keeps rising in Texas', source: 'Energy desk', hoursAgo: 8 },
    { title: 'Utility signs a long-term supply deal with a cloud provider', source: 'Market wire', hoursAgo: 60 },
  ],
  btc: [
    { title: 'Bitcoin funds take in money for a fifth straight week', source: 'Crypto desk', hoursAgo: 4 },
    { title: 'Another pension fund adds a Bitcoin ETF', source: 'Market wire', hoursAgo: 40 },
  ],
  gold: [
    { title: 'Central banks bought more gold again last month', source: 'Commodities desk', hoursAgo: 6 },
    { title: 'Gold edges up as rate-cut bets grow', source: 'Market wire', hoursAgo: 26 },
  ],
  lly: [
    { title: 'Weight-loss pill results due in the spring', source: 'Health desk', hoursAgo: 12 },
    { title: 'More insurers start covering weight-loss drugs', source: 'Market wire', hoursAgo: 70 },
  ],
  nvo: [
    { title: 'Novo cuts prices for Wegovy in some markets', source: 'Health desk', hoursAgo: 15, bad: true },
    { title: 'Competition in weight-loss drugs heats up', source: 'Market wire', hoursAgo: 80, bad: true },
  ],
  tsla: [
    { title: 'Robotaxi service expands to two more cities', source: 'Tech desk', hoursAgo: 9 },
    { title: 'Car deliveries come in below forecasts', source: 'Market wire', hoursAgo: 48, bad: true },
  ],
};

/** Hand-written sample headlines for this asset, or none. */
export const sampleNewsFor = (id: string): NewsItem[] => NEWS[id] ?? [];

export function newsFor(a: Asset): NewsItem[] {
  if (NEWS[a.id]) return NEWS[a.id];
  return [
    { title: `${a.name} ${a.change24h >= 0 ? 'rises' : 'slips'} ${Math.abs(a.change24h ?? 0).toFixed(1)}% today`, source: 'Market wire', hoursAgo: 2 },
    { title: `What’s moving ${a.class === 'Crypto' ? 'crypto' : a.class === 'Stock' ? 'stocks' : 'markets'} this week`, source: 'Markets desk', hoursAgo: 28 },
  ];
}

/** A holding's name in rows and agent copy: plain "Cash" for the dollar reserve. */
export const holdingName = (id: string) => (id === 'usd' ? 'Cash' : assetById(id)?.name ?? id);
