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

/** A seeded random walk that ends at today's price, so charts look the same on every visit. */
export function priceHistory(a: Asset, points: number, volPct: number, salt = ''): number[] {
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
  return out;
}

export const RANGES = [
  { key: '1D', points: 48, vol: 0.5 },
  { key: '1W', points: 56, vol: 1.2 },
  { key: '1M', points: 60, vol: 2.2 },
  { key: '1Y', points: 120, vol: 6 },
] as const;
export type RangeKey = (typeof RANGES)[number]['key'];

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
