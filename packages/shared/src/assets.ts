import type { Asset, AssetSource } from './types';

/**
 * Allowlist. The model may only pick from this table, and the rules engine
 * rejects anything else. Prices are mock until Pyth is wired in (step 4).
 */
const BASE_ASSETS: Asset[] = [
  // Stocks
  { id: 'nvda', symbol: 'NVDA', name: 'Nvidia', class: 'Stock', price: 182.4, change24h: 1.8, tags: ['ai', 'chips', 'semiconductors', 'data centers', 'gpu', 'tech'] },
  { id: 'msft', symbol: 'MSFT', name: 'Microsoft', class: 'Stock', price: 512.1, change24h: 0.6, tags: ['ai', 'cloud', 'software', 'tech'] },
  { id: 'googl', symbol: 'GOOGL', name: 'Alphabet', class: 'Stock', price: 241.3, change24h: -0.4, tags: ['ai', 'search', 'ads', 'tech', 'cloud'] },
  { id: 'tsm', symbol: 'TSM', name: 'TSMC', class: 'Stock', price: 238.9, change24h: 1.1, tags: ['chips', 'semiconductors', 'ai', 'taiwan'] },
  { id: 'tsla', symbol: 'TSLA', name: 'Tesla', class: 'Stock', price: 402.7, change24h: -2.3, tags: ['ev', 'electric cars', 'robots', 'self-driving', 'energy'] },
  { id: 'aapl', symbol: 'AAPL', name: 'Apple', class: 'Stock', price: 231.5, change24h: 0.2, tags: ['consumer', 'phones', 'tech'] },
  { id: 'ccj', symbol: 'CCJ', name: 'Cameco', class: 'Stock', price: 78.2, change24h: 2.9, tags: ['nuclear', 'uranium', 'energy', 'power'] },
  { id: 'vst', symbol: 'VST', name: 'Vistra', class: 'Stock', price: 164.0, change24h: 1.4, tags: ['power', 'energy', 'data centers', 'nuclear', 'electricity'] },
  { id: 'lly', symbol: 'LLY', name: 'Eli Lilly', class: 'Stock', price: 811.6, change24h: 0.9, tags: ['health', 'weight loss', 'glp-1', 'pharma', 'ozempic'] },
  { id: 'nvo', symbol: 'NVO', name: 'Novo Nordisk', class: 'Stock', price: 61.3, change24h: -1.2, tags: ['health', 'weight loss', 'glp-1', 'pharma', 'ozempic'] },
  { id: 'spy', symbol: 'SPY', name: 'S&P 500', class: 'Stock', price: 652.8, change24h: 0.3, tags: ['market', 'index', 'broad', 'us', 'economy'] },
  { id: 'coin', symbol: 'COIN', name: 'Coinbase', class: 'Stock', price: 318.4, change24h: 3.6, tags: ['bitcoin', 'crypto', 'fintech'] },

  // Crypto
  { id: 'btc', symbol: 'BTC', name: 'Bitcoin', class: 'Crypto', price: 104210, change24h: 2.1, tags: ['bitcoin', 'crypto', 'digital gold', 'inflation', 'halving'] },
  { id: 'eth', symbol: 'ETH', name: 'Ethereum', class: 'Crypto', price: 3890, change24h: 1.5, tags: ['ethereum', 'crypto', 'defi'] },
  { id: 'sol', symbol: 'SOL', name: 'Solana', class: 'Crypto', price: 196.2, change24h: 4.2, tags: ['solana', 'crypto', 'payments', 'memecoins'] },

  // Commodities
  { id: 'gold', symbol: 'GOLD', name: 'Gold', class: 'Commodity', price: 3412, change24h: 0.4, tags: ['gold', 'inflation', 'safe haven', 'recession', 'dollar', 'war'] },
  { id: 'silver', symbol: 'SLVR', name: 'Silver', class: 'Commodity', price: 41.2, change24h: 1.1, tags: ['silver', 'inflation', 'solar', 'metals'] },
  { id: 'oil', symbol: 'OIL', name: 'Crude oil', class: 'Commodity', price: 71.8, change24h: -0.8, tags: ['oil', 'energy', 'war', 'middle east', 'inflation'] },
  { id: 'copper', symbol: 'COPR', name: 'Copper', class: 'Commodity', price: 4.92, change24h: 0.7, tags: ['copper', 'ev', 'electricity', 'power', 'china', 'metals'] },

  // Currencies
  { id: 'eur', symbol: 'EUR', name: 'Euro', class: 'Currency', price: 1.12, change24h: 0.1, tags: ['euro', 'europe', 'dollar', 'rates'] },
  { id: 'jpy', symbol: 'JPY', name: 'Japanese yen', class: 'Currency', price: 0.0068, change24h: -0.2, tags: ['yen', 'japan', 'rates', 'dollar'] },
  { id: 'usd', symbol: 'USD', name: 'US dollar (cash)', class: 'Currency', price: 1, change24h: 0, tags: ['cash', 'dollar', 'safe', 'recession', 'rates'] },

  // Predictions (priced 0-1, pays $1 if it happens)
  { id: 'pm-fed-cut', symbol: 'FEDCUT', name: 'Fed cuts rates by March', class: 'Prediction', price: 0.62, change24h: 3.0, tags: ['rates', 'fed', 'recession', 'inflation', 'economy'] },
  { id: 'pm-recession', symbol: 'RECESS', name: 'US recession in 2027', class: 'Prediction', price: 0.28, change24h: -1.5, tags: ['recession', 'economy', 'jobs'] },
  { id: 'pm-agi-lab', symbol: 'AIRACE', name: 'New top AI model before July', class: 'Prediction', price: 0.71, change24h: 0.8, tags: ['ai', 'models', 'tech'] },
  { id: 'pm-btc-150k', symbol: 'BTC150', name: 'Bitcoin above $150k in 2027', class: 'Prediction', price: 0.34, change24h: 2.4, tags: ['bitcoin', 'crypto'] },
  { id: 'pm-ev-share', symbol: 'EV30', name: 'EVs pass 30% of global car sales', class: 'Prediction', price: 0.45, change24h: 0.5, tags: ['ev', 'electric cars', 'china'] },
];

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const USDC_MINT = USDC;

/**
 * Live data sources. Pyth feed ids from hermes.pyth.network/v2/price_feeds;
 * Solana mints from Jupiter's verified token list (xStocks for US shares).
 * No mint = priced live but not tradeable yet (no liquid Solana version).
 */
const SOURCES: Record<string, AssetSource> = {
  nvda: { pythId: 'b1073854ed24cbc755dc527418f52b7d271f6cc967bbf8d8129112b18860a593', mint: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh', decimals: 8 },
  msft: { pythId: 'd0ca23c1cc005e004ccf1db5bf76aeb6a49218f43dac3d4b275e92de12ded4d1', mint: 'XspzcW1PRtgf6Wj92HCiZdjzKCyFekVD8P5Ueh3dRMX', decimals: 8 },
  googl: { pythId: '5a48c03e9b9cb337801073ed9d166817473697efff0d138874e0f6a33d6d5aa6', mint: 'XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN', decimals: 8 },
  tsm: { pythId: 'e722560a66e4ab00522ef20a38fa2ba5d1b41f1c5404723ed895d202a7af7cc4', mint: 'XsafvsGtzFqqHgTnA3aPC83EAMkacU5mcGtcSayhpVV', decimals: 8 },
  tsla: { pythId: '16dad506d7db8da01c87581c87ca897a012a153557d4d578c3b9c9e1bc0632f1', mint: 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB', decimals: 8 },
  aapl: { pythId: '49f6b65cb1de6b10eaf75e7c03ca029c306d0357e91b5311b175084a5ad55688', mint: 'XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp', decimals: 8 },
  ccj: { pythId: '8c92b96bf7ec66766d7400f91eee36370df38ec751ec48933396760f8c73cc78' },
  vst: { pythId: '665d46c8142ca4486ebcdcfc0bbb913dee5255e0be63b6f971933620a7f69045' },
  lly: { pythId: '70dcf5fd56553d0023693e4b590336a8c9bcfd0d98dd9f093b1f697820d98325', mint: 'Xsnuv4omNoHozR6EEW5mXkw8Nrny5rB3jVfLqi6gKMH', decimals: 8 },
  nvo: { pythId: '8dde322496e031d942b9eee8ca769d618cd2e69b18196644369379f5a1e7c23d', mint: 'XsfAzPzYrYjd4Dpa9BU3cusBsvWfVB9gBcyGC87S57n', decimals: 8 },
  spy: { pythId: '19e09bb805456ada3979a7d1cbb4b6d63babc3a0f8e8a9509f68afa5c4c11cd5', mint: 'XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W', decimals: 8 },
  coin: { pythId: 'fee33f2a978bf32dd6b662b65ba8083c6773b494f8401194ec1870c640860245', mint: 'Xs7ZdzSHLU9ftNJsii5fCeJhoRWSC32SQGzGQtePxNu', decimals: 8 },
  btc: { pythId: 'e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43', mint: 'cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij', decimals: 8 },
  eth: { pythId: 'ff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874634fd0ace', mint: '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs', decimals: 8 },
  sol: { pythId: 'ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d', mint: 'So11111111111111111111111111111111111111112', decimals: 9 },
  gold: { pythId: '765d2ba906dbc32ca17cc11f5310a89e9ee1f6420508c63861f2f8ba4ee34bb2', mint: 'AymATz4TCL9sWNEEV9Kvyz45CHVhDZ6kUgjTJPzLpU9P', decimals: 6 },
  silver: { pythId: 'f2fb02c32b055c805e7238d628e5e9dadef274376114eb1f012337cabe93871e' },
  oil: { pythId: 'f2464139c45f26097e0173b03207c4a490dbd8bf1b72dfbf064eeb832c7c2933' },
  copper: { pythId: '4073f4c331bf7920a3887536093b57c78ea535e88ac09c761e5b949221c33414' },
  eur: { pythId: 'a995d00bb36a63cef7fd2c287dc105fc8f3d93779f062f09551b0af3e81ec30b', mint: 'HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr', decimals: 6 },
  jpy: { pythId: 'ef2c98c804ba503c6a707e38be4dfbb16683775f195b091252bf24693042fd52', pythInvert: true },
  usd: { fixedPrice: 1, mint: USDC, decimals: 6 },
};

export const ASSETS: Asset[] = BASE_ASSETS.map((a) => (SOURCES[a.id] ? { ...a, source: SOURCES[a.id] } : a));

/**
 * The static ASSETS used to back predictions with made-up markets for mocks.
 * The real allowlist uses live Polymarket markets instead (see the API).
 */
export const STATIC_INVESTABLE = ASSETS.filter((a) => a.class !== 'Prediction');

/**
 * What baskets may hold today: assets Jupiter can actually buy on Solana.
 * Price-only assets (no mint) and prediction markets are excluded until
 * they can be traded.
 */
export const TRADEABLE = STATIC_INVESTABLE.filter((a) => Boolean(a.source?.mint));

// Assets learned at runtime (live Polymarket predictions in a portfolio).
const registry = new Map<string, Asset>();
export function registerAssets(list: Asset[] | undefined): void {
  for (const a of list ?? []) registry.set(a.id, a);
}

export const assetById = (id: string): Asset | undefined => ASSETS.find((a) => a.id === id) ?? registry.get(id);

/** Prediction markets learned at runtime (so their live odds can be fetched). */
export const registeredPredictionIds = (): string[] => [...registry.values()].filter((a) => a.class === 'Prediction').map((a) => a.id);

/** The search_assets tool backs onto this. */
export function searchAssets(query: string, limit = 8, pool: Asset[] = ASSETS): Asset[] {
  const words = query.toLowerCase().split(/[^a-z0-9-]+/).filter((w) => w.length > 1);
  const scored = pool.map((a) => {
    const hay = [a.name.toLowerCase(), a.symbol.toLowerCase(), ...a.tags];
    let score = 0;
    for (const w of words) for (const h of hay) if (h === w) score += 3; else if (h.includes(w) || (w.length > 3 && w.includes(h))) score += 1;
    return { a, score };
  });
  return scored.filter((s) => s.score > 0).sort((x, y) => y.score - x.score).slice(0, limit).map((s) => s.a);
}
