import { assetById, type AutopilotSettings, type Holding, type Take } from '@called-it/shared';
import { mockGenerate, themeTitle } from './mockAi';
import { aboutAsset, anchorPrice, dailyPrices, rangePrices } from './assetInfo';
import { SAMPLE_ENTRIES } from './perf';
import { SAMPLE_PEOPLE, makerRecord } from './rewards';

export const DEFAULT_AUTOPILOT: AutopilotSettings = {
  enabled: true,
  askBeforeBigMoves: true,
  askEveryChange: false,
  maxMovePct: 10,
  neverBuy: [],
  pauseOnDropPct: 8,
  capHoldings: true,
  alertOnChallenge: true,
};

export const IDEA_CHIPS = [
  'AI keeps eating the world',
  'Nuclear is back',
  'Gold beats the dollar',
  'Rate cuts are coming',
  'Weight-loss drugs go mainstream',
  'Bitcoin hits new highs',
  'EVs cross the tipping point',
];

export const WELCOME_EXAMPLES = [
  { text: 'AI needs way more power than people think', gain: 18.4 },
  { text: 'Gold beats the dollar this year', gain: 9.2 },
  { text: 'Weight-loss drugs go mainstream', gain: 12.7 },
];

/** Seeded random walk so charts look the same on every reload. */
export function walk(seed: number, n: number, start: number, drift: number, vol = 0.018): number[] {
  let x = seed;
  const rand = () => ((x = (x * 9301 + 49297) % 233280) / 233280);
  const out = [start];
  for (let i = 1; i < n; i++) out.push(out[i - 1] * (1 + drift / n + (rand() - 0.5) * vol * 2));
  return out;
}

function daysAgo(d: number): string {
  return new Date(Date.now() - d * 86400000).toISOString();
}

function hoursAgo(h: number): string {
  return new Date(Date.now() - h * 3600000).toISOString();
}
function daysAhead(d: number): string {
  return new Date(Date.now() + d * 86400000).toISOString();
}

export type SampleSpec = Omit<Take, 'portfolio' | 'autopilot' | 'history' | 'valueUsd'> & {
  horizon: Take['portfolio']['horizon'];
  risk: Take['portfolio']['risk'];
  lead: string;
  title?: string;
  thesis?: string;
  falsifier?: string;
  autopilot?: AutopilotSettings;
} & ({ drift: number; seed: number; days: number } | { history: number[] });

/** A sample call: its portfolio from the call's words, a daily history, and entry prices that add up. */
export function make(p: SampleSpec): Take {
  const history = 'history' in p ? p.history : walk(p.seed, p.days, p.investedUsd, p.drift);
  const seed = 'seed' in p ? p.seed : p.id.length * 31 + p.investedUsd;
  const { horizon, risk, lead, title, thesis, falsifier, autopilot, ...all } = p;
  const rest = Object.fromEntries(Object.entries(all).filter(([k]) => !['drift', 'seed', 'days', 'history'].includes(k))) as Omit<Take, 'portfolio' | 'autopilot' | 'history' | 'valueUsd'>;
  const generated = mockGenerate(p.text, horizon, risk);
  // Two calls on one theme would share the generator's words; their own thesis keeps them apart.
  const portfolio = { ...generated, title: title ?? themeTitle(p.text), ...(thesis && { thesis }), ...(falsifier && { falsifier }) };
  // Put the most obvious play first, so its logo stands for the take.
  const holdings = portfolio.holdings.filter((h) => h.assetId !== lead);
  const top = portfolio.holdings.find((h) => h.assetId === lead) ?? { ...holdings.shift()!, assetId: lead, reason: assetById(lead) ? aboutAsset(assetById(lead)!) : '' };
  const lineup = [top, ...holdings];
  // A call made in the last two days bought at its assets' prices then (read off their charts),
  // and is worth what those holdings are worth now.
  const young = youngEntry(p.id, p.createdAt, lineup);
  if (young) {
    const move = lineup.reduce((t, h) => t + (h.weight / 100) * (young.prices[h.assetId] ? assetById(h.assetId)!.price / young.prices[h.assetId] - 1 : 0), 0);
    const end = p.investedUsd * (1 + move);
    const last = history[history.length - 1];
    const tilted = history.map((v, i) => v * (1 + (end / last - 1) * (i / Math.max(1, history.length - 1))));
    const spy = young.prices.spy ? (assetById('spy')!.price / young.prices.spy - 1) * 100 : rest.marketPct;
    return { ...rest, marketPct: spy, portfolio: { ...portfolio, holdings: lineup }, autopilot: autopilot ?? DEFAULT_AUTOPILOT, history: tilted, valueUsd: end, entry: young };
  }
  const valueUsd = history[history.length - 1];
  return { ...rest, portfolio: { ...portfolio, holdings: lineup }, autopilot: autopilot ?? DEFAULT_AUTOPILOT, history, valueUsd, entry: sampleEntry(p.id, seed, p.createdAt, lineup, valueUsd / p.investedUsd - 1, rest.marketPct) };
}

/** Entry prices for a call made under two days ago, from the same charts the asset pages draw (demo only). */
function youngEntry(id: string, at: string, holdings: Holding[]): Take['entry'] | null {
  const hours = (Date.now() - Date.parse(at)) / 3_600_000;
  if (!(hours >= 0 && hours < 48)) return null;
  const prices: Record<string, number> = {};
  const now: Record<string, number> = {};
  for (const h of [...holdings, { assetId: 'spy' } as Holding]) {
    const a = assetById(h.assetId);
    if (!a || h.assetId === 'usd') continue;
    now[a.id] = a.price;
    if (hours <= 24) {
      // The 1D chart: 48 points over the past day, today's price last.
      const day = rangePrices(a, '1D');
      prices[a.id] = day[Math.max(0, Math.round(day.length - 1 - (hours / 24) * (day.length - 1)))];
    } else {
      const d = dailyPrices(a);
      const y1 = d[d.length - 2];
      const y2 = d[d.length - 3];
      prices[a.id] = y1 + (y2 - y1) * (hours / 24 - 1);
    }
  }
  SAMPLE_ENTRIES.set(id, now);
  return { at, prices };
}

/**
 * Entry prices for a sample call, backed out from today's asset prices so each holding
 * has its own move since the call was made and the moves add up to the call's own change.
 * Demo data only: sample calls never reach the real app.
 */
export function sampleEntry(id: string, seed: number, at: string, holdings: Holding[], callMove: number, marketPct?: number, /** A backed call's source entry: the copy's legs move in the same proportions, so both hold the same weights today. */ like?: Record<string, number>): Take['entry'] {
  let x = seed * 7919 + 17;
  const rand = () => ((x = (x * 9301 + 49297) % 233280) / 233280);
  const spy = assetById('spy');
  // The S&P leg moves with the market (one entry price per asset); the other legs make up the rest.
  const market = spy && marketPct !== undefined ? marketPct / 100 : undefined;
  const legs = holdings.filter((h) => h.assetId !== 'usd' && assetById(h.assetId));
  const fixed = legs.filter((h) => h.assetId === 'spy' && market !== undefined);
  const free = legs.filter((h) => !fixed.includes(h));
  const target = callMove - fixed.reduce((s, h) => s + (h.weight / 100) * market!, 0);
  const w = free.reduce((s, h) => s + h.weight / 100, 0) || 1;
  // A spread of moves around the call's own, then shifted so the weighted sum matches it.
  const base = free.map(() => (rand() - 0.45) * 0.5);
  const shift = (target - free.reduce((s, h, i) => s + (h.weight / 100) * base[i], 0)) / w;
  const prices: Record<string, number> = {};
  const now: Record<string, number> = {};
  if (like && legs.every((h) => like[h.assetId])) {
    const src = (h: Holding) => assetById(h.assetId)!.price / like[h.assetId];
    // Scaled so the weighted moves still add up to the copy's own.
    const k = (callMove + legs.reduce((s, h) => s + h.weight / 100, 0)) / legs.reduce((s, h) => s + (h.weight / 100) * src(h), 0);
    legs.forEach((h) => {
      now[h.assetId] = assetById(h.assetId)!.price;
      prices[h.assetId] = now[h.assetId] / (k * src(h));
    });
    SAMPLE_ENTRIES.set(id, now);
    for (const [k, p] of Object.entries(prices)) anchorPrice(k, at, p);
    return { at, prices };
  }
  free.forEach((h, i) => {
    const move = Math.max(-0.85, base[i] + shift);
    now[h.assetId] = assetById(h.assetId)!.price;
    prices[h.assetId] = now[h.assetId] / (1 + move);
  });
  if (spy) now.spy = spy.price;
  if (spy && market !== undefined) prices.spy = spy.price / (1 + market);
  SAMPLE_ENTRIES.set(id, now);
  // The asset charts pass through what this call paid.
  for (const [k, p] of Object.entries(prices)) anchorPrice(k, at, p);
  return { at, prices };
}

export const TRENDING: Take[] = [
  make({ id: 't1', lead: 'ccj', authorHandle: 'mayar_', authorName: 'Maya R.', text: 'AI data centers will need a nuclear renaissance', investedUsd: 1000, createdAt: daysAgo(62), resolvesAt: daysAhead(303), status: 'live', copies: 1284, horizon: '1yr', risk: 'Balanced', drift: 0.21, seed: 7, days: 60, marketPct: 4.1, updates: [
    { at: daysAgo(30), text: 'Two more hyperscalers signed nuclear power deals this month. Staying in.' },
    { at: hoursAgo(5), text: 'Cameco dipped on the uranium price, but long-term contracts are still rising. Not selling.' },
  ] }),
  make({ id: 't2', lead: 'pm-fed-cut', authorHandle: 'devonk', authorName: 'Devon K.', text: 'Fed cuts rates before March and gold rips', investedUsd: 500, createdAt: daysAgo(21), resolvesAt: daysAhead(69), status: 'live', copies: 642, horizon: '3mo', risk: 'Bold', drift: 0.09, seed: 21, days: 21, marketPct: 1.6, updates: [
    { at: hoursAgo(20), text: 'Inflation came in soft. Odds of a cut before March went up.' },
  ] }),
  make({ id: 't3', lead: 'nvo', authorHandle: '0xpriya', authorName: 'Priya S.', text: 'Weight-loss drugs are the next iPhone', investedUsd: 750, createdAt: daysAgo(95), resolvesAt: daysAhead(270), status: 'live', copies: 418, horizon: '1yr', risk: 'Steady', drift: 0.12, seed: 4, days: 90, marketPct: 6.2 }),
  make({ id: 't4', lead: 'btc', authorHandle: 'samo', authorName: 'Sam O.', text: 'Bitcoin becomes a normal part of every portfolio', investedUsd: 2000, createdAt: daysAgo(40), resolvesAt: daysAhead(690), status: 'live', copies: 2210, horizon: '2yr', risk: 'Bold', drift: 0.27, seed: 13, days: 40, marketPct: 3.3, updates: [
    { at: daysAgo(2), text: 'Another pension fund added a Bitcoin ETF. This is the slow part of the call, and it’s working.' },
  ] }),
  make({ id: 't5', title: 'Chips Stay Scarce', lead: 'nvda', authorHandle: 'mayar_', authorName: 'Maya R.', text: 'AI chip demand stays ahead of supply through 2027', thesis: 'Chipmakers can’t build fast enough. Through 2027, AI chip orders keep outrunning factory output, so prices and margins stay high.', falsifier: 'Chip lead times fall under 12 weeks, or a big cloud company cancels orders.', investedUsd: 800, createdAt: hoursAgo(9), resolvesAt: daysAhead(380), status: 'live', copies: 211, horizon: '1yr', risk: 'Balanced', drift: 0.04, seed: 31, days: 6, marketPct: 2.2 }),
  make({ id: 't6', lead: 'gold', authorHandle: 'kofi.a', authorName: 'Kofi A.', text: 'Gold hits a new record before summer', investedUsd: 600, createdAt: daysAgo(12), resolvesAt: daysAhead(170), status: 'live', copies: 905, horizon: '6mo', risk: 'Steady', drift: 0.11, seed: 17, days: 12, marketPct: 1.1, updates: [
    { at: hoursAgo(3), text: 'Central banks bought more gold again last month. Adding a little silver.' },
  ] }),
  make({ id: 't7', title: 'Robotaxis Everywhere', lead: 'tsla', authorHandle: 'rina.w', authorName: 'Rina W.', text: 'Robotaxis are in ten US cities by next year', investedUsd: 450, createdAt: daysAgo(4), resolvesAt: daysAhead(360), status: 'live', copies: 133, horizon: '1yr', risk: 'Balanced', drift: -0.05, seed: 23, days: 4, marketPct: -2.4 }),
  make({ id: 't8', lead: 'eth', authorHandle: 'samo', authorName: 'Sam O.', text: 'Stablecoins replace card payments', investedUsd: 1200, createdAt: daysAgo(2), resolvesAt: daysAhead(500), status: 'live', copies: 377, horizon: '2yr', risk: 'Balanced', drift: 0.03, seed: 41, days: 3, marketPct: 1.8 }),
  make({ id: 't9', title: 'The Weight-Loss Pill', lead: 'lly', authorHandle: '0xpriya', authorName: 'Priya S.', text: 'A weight-loss pill gets approved this year', investedUsd: 500, createdAt: hoursAgo(26), resolvesAt: daysAhead(300), status: 'live', copies: 96, horizon: '1yr', risk: 'Steady', drift: 0.02, seed: 9, days: 2, marketPct: 0.9 }),
  make({ id: 't10', title: 'The Copper Squeeze', lead: 'copper', authorHandle: 'noor', authorName: 'Noor H.', text: 'Copper runs short as the grid gets rebuilt', investedUsd: 350, createdAt: daysAgo(30), resolvesAt: daysAhead(330), status: 'live', copies: 288, horizon: '1yr', risk: 'Balanced', drift: 0.08, seed: 27, days: 30, marketPct: 0.6 }),
];

export const RESOLVED: Take[] = [
  make({ id: 'r1', lead: 'nvda', authorHandle: 'leo.m', authorName: 'Leo M.', text: 'Chip stocks outrun the market this half', investedUsd: 400, createdAt: daysAgo(190), resolvesAt: daysAgo(8), status: 'called', copies: 389, horizon: '6mo', risk: 'Bold', drift: 0.34, seed: 3, days: 60, marketPct: 8.8 }),
  make({ id: 'r2', lead: 'oil', authorHandle: 'anapark', authorName: 'Ana P.', text: 'Oil spikes above $100 this winter', investedUsd: 300, createdAt: daysAgo(100), resolvesAt: daysAgo(10), status: 'missed', copies: 97, horizon: '3mo', risk: 'Bold', drift: -0.16, seed: 11, days: 60, marketPct: 3.9 }),
  make({ id: 'r3', lead: 'gold', title: 'Gold Over Stocks', authorHandle: 'kofi.a', authorName: 'Kofi A.', text: 'Gold beats the stock market this quarter', investedUsd: 500, createdAt: daysAgo(104), resolvesAt: daysAgo(14), status: 'missed', copies: 212, horizon: '3mo', risk: 'Steady', drift: 0.04, seed: 19, days: 60, marketPct: 12.6 }),
];

/**
 * Calls people made before, so a maker's record ("Called 7 of 9") can be read call by call.
 * Each idea has one fixed outcome, so the same title never shows two different results.
 */
const PAST_WON: { text: string; lead: string; title: string }[] = [
  { text: 'Cloud spending picks back up this year', lead: 'msft', title: 'Cloud Comes Back' },
  { text: 'Gold holds up through the rate cuts', lead: 'gold', title: 'Gold Holds' },
  { text: 'Bitcoin beats stocks after the halving', lead: 'btc', title: 'Halving Rally' },
  { text: 'Chipmakers rally on new AI orders', lead: 'nvda', title: 'Orders Pour In' },
  { text: 'Uranium prices keep climbing', lead: 'ccj', title: 'Uranium Climbs' },
  { text: 'Weight-loss drug sales double', lead: 'lly', title: 'Sales Double' },
  { text: 'Big tech beats the market again', lead: 'aapl', title: 'Big Tech Again' },
  { text: 'Power demand outruns supply', lead: 'vst', title: 'Grid Strain' },
  { text: 'Chip shortages come back', lead: 'tsm', title: 'Short on Chips' },
];
const PAST_MISSED: { text: string; lead: string; title: string }[] = [
  { text: 'Oil stays under $80 all summer', lead: 'oil', title: 'Cheap Summer Oil' },
  { text: 'EV sales stall this year', lead: 'tsla', title: 'EVs Stall' },
  { text: 'Silver outruns gold this quarter', lead: 'silver', title: 'Silver’s Turn' },
  { text: 'Ether flips Bitcoin this year', lead: 'eth', title: 'The Flippening' },
];

const RUNS: { horizon: Take['portfolio']['horizon']; days: number }[] = [
  { horizon: '6mo', days: 182 },
  { horizon: '1yr', days: 365 },
  { horizon: '3mo', days: 91 },
  { horizon: '6mo', days: 182 },
  { horizon: '2yr', days: 730 },
  { horizon: '1yr', days: 365 },
];

function pastCalls(): Take[] {
  const out: Take[] = [];
  SAMPLE_PEOPLE.forEach((handle, h) => {
    const r = makerRecord(handle);
    const have = RESOLVED.filter((t) => t.authorHandle === handle);
    const wins = Math.max(0, r.called - have.filter((t) => t.status === 'called').length);
    const losses = Math.max(0, r.missed - have.filter((t) => t.status === 'missed').length);
    // Interleave so misses aren't all at one end; newest first.
    const slots: boolean[] = [];
    for (let w = wins, l = losses; w + l > 0; ) {
      if (w > 0 && (l === 0 || (slots.length + h) % 3 !== 1)) { slots.push(true); w--; } else { slots.push(false); l--; }
    }
    let wi = 0;
    let li = 0;
    slots.forEach((won, i) => {
      const pool = won ? PAST_WON : PAST_MISSED;
      const k = won ? (h + wi++) % pool.length : (h + li++) % pool.length;
      const idea = pool[k];
      const ended = 30 + i * 70 + h * 5;
      // Calls run for the lengths people pick, not one fixed span.
      const run = RUNS[(h * 3 + i) % RUNS.length];
      out.push(make({
        id: `p-${handle}-${i}`, lead: idea.lead, title: idea.title, authorHandle: handle, authorName: r.name, text: idea.text,
        investedUsd: 300 + ((h + i) % 4) * 100, createdAt: daysAgo(ended + run.days), resolvesAt: daysAgo(ended),
        status: won ? 'called' : 'missed', copies: 40 + ((h * 37 + i * 53) % 400), horizon: run.horizon, risk: 'Balanced',
        // The outcome belongs to the idea: same title, same result for everyone.
        drift: won ? 0.24 : -0.12, seed: 50 + k * 7 + (won ? 0 : 100), days: 40, marketPct: won ? 4.5 : 6,
      }));
    });
  });
  return out;
}

/** Every sample settled call: the recent ones first, then the makers' older record. */
export const PAST: Take[] = pastCalls();
