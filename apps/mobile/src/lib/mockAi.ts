import { aboutAsset } from './assetInfo';
import { ASSETS, RISK_PROFILE, RULES, assetById, searchAssets, toCappedWeights, validateBasket, type Asset, type Horizon, type Risk, type TakePortfolio } from '@called-it/shared';
import { periodWords } from './format';

const HORIZON_MONTHS: Record<Horizon, number> = { '3mo': 3, '6mo': 6, '1yr': 12, '2yr': 24 };

/**
 * Stand-in for POST /takes for offline demos (EXPO_PUBLIC_USE_MOCK_AI=1). Same output shape,
 * and it goes through the same rules engine the real endpoint will use.
 */

interface Theme {
  title: string;
  match: string[];
  thesis: (h: string) => string;
  falsifier: string;
  picks: string[];
}

const THEMES: Theme[] = [
  { title: 'The AI Build-Out', match: ['ai', 'chips', 'gpu', 'data center', 'nvidia'], thesis: (h) => `AI spending keeps climbing for the next ${h}. The companies selling the picks and shovels (chips, cloud, power) win first.`, falsifier: 'Big tech cuts its data-center budgets for two quarters in a row.', picks: ['nvda', 'tsm', 'msft', 'vst', 'pm-agi-lab'] },
  { title: 'Nuclear Is Back', match: ['nuclear', 'uranium', 'power', 'electricity', 'grid'], thesis: (h) => `Power is the new bottleneck. Over the next ${h}, demand from data centers and EVs pushes utilities back to nuclear.`, falsifier: 'Uranium prices fall below their 2024 lows, or new reactor approvals stall.', picks: ['ccj', 'vst', 'copper', 'nvda', 'spy'] },
  { title: 'Hard Money Hedge', match: ['gold', 'dollar', 'debt', 'safe haven', 'war'], thesis: (h) => `The dollar keeps losing ground. Over the next ${h}, hard assets hold value better than cash.`, falsifier: 'The dollar index climbs more than 8% from here and stays there.', picks: ['gold', 'silver', 'btc', 'eur', 'usd'] },
  { title: 'Rate Cut Rally', match: ['rate', 'rates', 'fed', 'cut', 'cuts', 'inflation'], thesis: (h) => `The Fed cuts sooner than people expect. Cheaper money lifts growth stocks and gold within ${h}.`, falsifier: 'Inflation prints above 3.5% two months running and the Fed holds.', picks: ['pm-fed-cut', 'spy', 'gold', 'msft', 'jpy'] },
  { title: 'Weight-Loss Goes Mainstream', match: ['weight', 'glp', 'ozempic', 'obesity', 'health'], thesis: (h) => `Weight-loss drugs go mainstream. Over the next ${h}, sales growth outruns what the market has priced in.`, falsifier: 'A major safety warning, or insurers refuse to cover the drugs.', picks: ['lly', 'nvo', 'spy', 'usd'] },
  { title: 'Bitcoin Goes Normal', match: ['bitcoin', 'btc', 'crypto', 'halving', 'ethereum', 'solana'], thesis: (h) => `Bitcoin becomes a normal part of portfolios. Big money keeps flowing in over the next ${h}.`, falsifier: 'Bitcoin drops below $70k and stays there for a month.', picks: ['btc', 'pm-btc-150k', 'eth', 'coin', 'sol'] },
  { title: 'EV Tipping Point', match: ['ev', 'electric', 'tesla', 'cars', 'self-driving', 'robot'], thesis: (h) => `Electric cars cross the tipping point. Within ${h}, the winners are the makers and the metals they need.`, falsifier: 'Global EV sales growth drops under 10% a year.', picks: ['tsla', 'copper', 'pm-ev-share', 'silver', 'spy'] },
  { title: 'Recession Shelter', match: ['recession', 'crash', 'slowdown', 'jobs', 'unemployment'], thesis: (h) => `The economy slows hard within ${h}. Safe assets and a bet on the downturn beat the broad market.`, falsifier: 'Unemployment stays under 4.2% and earnings keep growing.', picks: ['pm-recession', 'gold', 'usd', 'jpy', 'pm-fed-cut'] },
];

const SHAPE: Record<Risk, { count: number; decay: number; ballast: string[] }> = {
  Steady: { count: 5, decay: 0.9, ballast: ['spy', 'gold', 'usd'] },
  Balanced: { count: 4, decay: 0.78, ballast: ['spy', 'gold'] },
  Bold: { count: 4, decay: 0.62, ballast: [] },
};

/** Plain group names for the offline generator. The real AI names themes per take. */
const GROUPS: Record<Asset['class'], string> = {
  Stock: 'Direct plays',
  Crypto: 'Crypto',
  Commodity: 'Hard assets',
  Currency: 'Currencies',
  Prediction: 'Event bets',
};

const REASONS: Record<Asset['class'], (a: Asset) => string> = {
  Stock: (a) => `${a.name} is one of the most direct ways to own this call.`,
  Crypto: (a) => `${a.name} moves fastest when this call gains backers.`,
  Commodity: (a) => `${a.name} tends to rise when this plays out, and steadies the mix.`,
  Currency: (a) => `${a.name} adds stability and gives the agent room to buy dips.`,
  Prediction: (a) => `Pays out if "${a.name}" happens. A direct bet on the call.`,
};

export function mockGenerate(text: string, horizon: Horizon, risk: Risk, /** The period the call names, when it names one (months). */ months?: number): TakePortfolio {
  const ranked = rankThemes(text);
  const theme = ranked[0] ?? { t: THEMES[0], hits: 0 };
  const h = periodWords(months ?? HORIZON_MONTHS[horizon]);
  const shape = SHAPE[risk];

  // Blend picks from every matching theme, strongest first.
  const blended: string[] = [];
  for (let i = 0; i < 5; i++) for (const r of ranked) if (r.t.picks[i]) blended.push(r.t.picks[i]);
  let ids: string[] = ranked.length > 0 ? unique(blended) : searchAssets(text).map((a) => a.id);
  if (risk === 'Bold') ids.sort((a, b) => boldness(b) - boldness(a));
  if (risk === 'Steady') ids = ids.filter((id) => assetById(id)?.class !== 'Prediction');
  ids = unique([...ids.slice(0, shape.count - Math.min(shape.ballast.length, 1)), ...shape.ballast, ...ids, 'spy', 'gold', 'btc']).slice(0, shape.count);

  // At most one prediction market, in the smallest slot; dropped if it would
  // still pass the prediction cap (small baskets give every slot a big weight).
  const isPrediction = (id: string) => assetById(id)?.class === 'Prediction';
  // Cash is set by the risk level (the same reserve the New call screen promises), not ranked.
  const cash = RISK_PROFILE[risk].cashPct[0];
  ids = ids.filter((id) => id !== 'usd');
  ids = [...ids.filter((id) => !isPrediction(id)), ...ids.filter(isPrediction).slice(0, 1)];
  let weights = toCappedWeights(ids.map((_, i) => Math.pow(shape.decay, i)));
  if (isPrediction(ids[ids.length - 1]) && weights[weights.length - 1] * (100 - cash) / 100 > RULES.maxPredictionWeight) {
    ids = unique([...ids.filter((id) => !isPrediction(id)), 'spy', 'gold', 'btc']).slice(0, ids.length);
    weights = toCappedWeights(ids.map((_, i) => Math.pow(shape.decay, i)));
  }
  if (cash > 0) {
    // Scale the rest down to make room, keeping whole points that still add to 100.
    weights = weights.map((w) => Math.floor((w * (100 - cash)) / 100));
    weights[0] += 100 - cash - weights.reduce((a, b) => a + b, 0);
    ids = [...ids, 'usd'];
    weights = [...weights, cash];
  }
  const holdings = ids.map((assetId, i) => {
    const a = assetById(assetId)!;
    return { assetId, weight: weights[i], reason: a.class === 'Prediction' ? REASONS.Prediction(a) : aboutAsset(a), theme: assetId === 'usd' ? 'Cash' : GROUPS[a.class] };
  }).sort((a, b) => b.weight - a.weight);

  const check = validateBasket(holdings, ASSETS);
  if (!check.ok) throw new Error(check.errors.join('; '));

  return {
    // The title is always the call's own words; a theme only lends its thesis.
    title: headline(text),
    // "within year" reads "within a year"; "the next year" stays as it is.
    thesis: (theme.hits > 0 ? theme.t.thesis(h) : `This mix owns the companies and markets that move most if “${text.trim().replace(/\.$/, '')}” comes true within ${h}.`).replace(/\b(within|Within) year\b/, '$1 a year'),
    horizon,
    risk,
    falsifier: theme.hits > 0 ? theme.t.falsifier : 'The portfolio falls 20% while the market rises, a sign the call is not playing out.',
    holdings,
  };
}

/** Themes the words touch, strongest first. */
function rankThemes(text: string) {
  // Hyphens become spaces on both sides, so "weight-loss" matches "weight".
  const lower = ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
  // Whole-word (or plural) hits per theme, so "ev" never matches "every".
  return THEMES.map((t) => ({ t, hits: t.match.map((m) => m.replace(/-/g, ' ')).filter((m) => lower.includes(` ${m} `) || lower.includes(` ${m}s `)).length }))
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits);
}

/** A sample call's name: its theme's ("The AI Build-Out"), else its own words. */
export function themeTitle(text: string): string {
  return rankThemes(text)[0]?.t.title ?? headline(text);
}

function boldness(id: string): number {
  const cls = assetById(id)?.class;
  return cls === 'Crypto' || cls === 'Prediction' ? 2 : cls === 'Stock' ? 1 : 0;
}

function unique<T>(xs: T[]): T[] {
  return [...new Set(xs)];
}

/** Words a title can do without when it's too long: articles, "will", intensifiers. */
const FILLER = /^(the|a|an|will|would|major|big|biggest|many|most|some|all|very|really|finally|actually|long-term|short-term)$/i;
/** Verbs a call's claim usually turns on: the title keeps the words from here on. */
const VERB = /^(is|are|be|becomes?|beats?|breaks?|buys?|cross(es)?|crash(es)?|cuts?|doubles?|drops?|falls?|gets?|goes|go|grows?|hits?|keeps?|launch(es)?|lose|loses|makes?|needs?|outruns?|overtakes?|pass(es)?|reach(es)?|replaces?|returns?|rises?|sells?|signs?|spikes?|stays?|takes?|tops?|wins?)$/i;
/** Never the last word of a title ("Oil Spikes Above $100 This"). */
const TAIL = /^(this|that|the|a|an|of|to|in|on|by|for|and|or|with|next|than|as|at|is|are|will|get|gets|be|every|each|its|their|our|your|my)$/i;
/** Joining words a title keeps lower case. */
const MINOR = /^(a|an|the|and|or|but|of|in|on|at|to|for|by|with|as)$/i;
const TITLE_MAX = 37;

/**
 * A title from the call's own words: subject, verb and object, in Title Case, at most about
 * 37 characters. A leading period ("Within the next eighteen months") is the call's end, not
 * its subject. When it's too long: drop filler, then the subject's leading words (never the
 * verb), then cut at a word.
 */
export function headline(text: string): string {
  const body = text.trim()
    .replace(/^(within|over|in|by|before|during)\s+(the\s+)?(next\s+)?[\w-]+(\s+[\w-]+)?\s+(days?|weeks?|months?|years?)\s*,?\s*/i, '')
    .split(/[.;:!?…—]|,\s/)[0]
    .trim();
  let words = body.split(/\s+/).filter(Boolean);
  const fits = () => words.join(' ').length <= TITLE_MAX;
  if (!fits()) {
    words = words.filter((w) => !FILLER.test(w));
    // "power purchase agreements" are deals.
    words = words.join(' ').replace(/\b(power\s+)?purchase\s+agreements?\b|\bagreements?\b|\bcontracts?\b/gi, 'deals').split(' ');
  }
  const verb = words.findIndex((w, i) => i > 0 && VERB.test(w));
  while (!fits() && verb > 1 && words.findIndex((w, i) => i > 0 && VERB.test(w)) > 1) words.shift();
  while (!fits() && words.length > 2) words.pop();
  while (words.length > 2 && TAIL.test(words[words.length - 1])) words.pop();
  // Title Case, with short joining words lower and words typed with capitals (iPhone, US) as typed.
  return words.map((w, i) => (/[A-Z]/.test(w) || (i > 0 && MINOR.test(w)) ? w : w[0].toUpperCase() + w.slice(1))).join(' ');
}
